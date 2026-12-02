# Research & Architectural Decisions: Blindagem de Segurança e Integridade do Semeia

**Feature**: `002-app-security-hardening`  
**Date**: 2026-12-02  
**Status**: Complete — All technical unknowns resolved

---

## 1. Cliente Privilegiado Server-Only e Proteção do Cache da Bíblia (FR-001, FR-017)

- **Decision**: Introduzir um módulo isolado `src/lib/supabase/admin.ts` protegido por guarda de runtime server-only (`import "server-only"` + verificação `typeof window !== "undefined"`) utilizando `SUPABASE_SERVICE_ROLE_KEY` (sem prefixo `NEXT_PUBLIC_`). Revogar `EXECUTE` da RPC `upsert_bible_chapter_cache` para `PUBLIC`, `anon` e `authenticated` (ou removê-la em favor de escrita direta via `service_role` dentro de `src/lib/bible/service.ts`).
- **Rationale**: Atualmente, qualquer usuário autenticado pode invocar `supabase.rpc('upsert_bible_chapter_cache', ...)` diretamente do navegador e envenenar capítulos bíblicos para todos os usuários. Mover a gravação do cache para `service_role` exclusivamente após resposta validada do `BibleProvider` elimina 100% o vetor de envenenamento mantendo leitura rápida via RLS (`bible_chapter_cache_select_authenticated` + `is_approved_user()`).
- **Alternatives considered**:
  - *Manter RPC com validação de hash*: Rejeitada porque o cliente ainda poderia fabricar payload válido de versículos falsos.
  - *Cache apenas em memória do Next.js*: Rejeitada porque não persiste entre cold starts serverless e aumenta pressão no provedor externo Bolls.life.

---

## 2. Integridade de Check-ins e Edição Restrita ao Mesmo Dia (FR-002, FR-003, FR-004, FR-007)

- **Decision**: Defesa em profundidade em duas camadas:
  1. **Remoção de `INSERT` direto pelo cliente em `challenge_checkins`**: todas as criações de check-in passam obrigatoriamente por `POST /api/readings`, que valida via Zod (deduplicação de capítulos, máximo de 30 capítulos únicos por envio e 20 desafios-alvo por requisição), executa `getMatchedChaptersForChallenge`, valida que `photoPath` pertence a `{challengeId}/{user.id}/...` e grava via cliente administrativo após confirmar que o usuário é membro aprovado.
  2. **Triggers SQL de integridade (`BEFORE INSERT` e `BEFORE UPDATE`) em `challenge_checkins`**:
     - `BEFORE INSERT`: valida titularidade de `reading_log_id` (`reading_logs.user_id = NEW.user_id`), consistência de `matched_chapters_count = jsonb_array_length(matched_chapters_json)` (`<= 30`), formato estrito de `photo_path` (`^<challenge_id>/<user_id>/[a-zA-Z0-9._-]+$` sem `..`), e calcula `NEW.checkin_date := (now() AT TIME ZONE v_timezone)::date` dentro de `[start_date, end_date]`.
     - `BEFORE UPDATE`: bloqueia qualquer alteração nas colunas imutáveis (`id`, `challenge_id`, `user_id`, `reading_log_id`, `checkin_date`, `matched_chapters_json`, `matched_chapters_count`, `photo_path`, `created_at`) e exige que `(now() AT TIME ZONE v_timezone)::date = OLD.checkin_date`, permitindo ao autor editar **exclusivamente** `reflection`, `highlighted_verse_ref` e `highlighted_verse_text` somente no mesmo dia civil do check-in (também exposto via `PATCH /api/checkins/[id]`).
- **Rationale**: Impede qualquer contorno via PostgREST direto (datas retroativas, forjamento de escopo/contagem, roubo de `reading_log_id` ou `photo_path` de terceiros) enquanto atende exatamente à regra de negócio clarificada (editar reflexão/versículo no mesmo dia civil).
- **Alternatives considered**:
  - *Manter `INSERT` direto pelo cliente replicando toda a lógica dos 7 tipos de escopo em PL/pgSQL*: Rejeitada por duplicar lógica complexa já testada em TypeScript (`scope-matcher.ts`) e aumentar risco de divergência.
  - *Bloquear `UPDATE` totalmente*: Rejeitada porque o proprietário escolheu permitir edição de reflexão e versículo destacado apenas no mesmo dia civil.

---

## 3. Isolamento Estrito de Grupos, Avatares e Interações Cruzadas (FR-005, FR-006, FR-007, FR-028)

- **Decision**:
  1. Adicionar constraint `UNIQUE (id, challenge_id)` em `challenge_checkins` e substituir a FK simples por FK composta `(checkin_id, challenge_id) REFERENCES public.challenge_checkins(id, challenge_id) ON DELETE CASCADE` em `checkin_reactions` e `checkin_comments`.
  2. Substituir a política `avatars_select_authenticated` no Storage por `avatars_select_self_or_shared_group`, exigindo `is_approved_user()` e que o primeiro segmento do caminho seja `auth.uid()::text` ou um UUID estrito que satisfaça `shares_challenge_with(uuid)`.
  3. Trocar a regex `^[0-9a-fA-F-]{36}$` em todas as políticas de `storage.objects` pela regex estrita de UUID `^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$` e adicionar `CHECK` de formato/titularidade em `profiles.avatar_path`.
  4. **Separação de tabela para dados sensíveis de controle e LGPD (`public.account_access`)**: manter `public.profiles` contendo apenas atributos exibíveis a amigos de desafio (`display_name`, `avatar_path`, `preferred_translation`, `theme_preference`, `onboarding_completed`), isolando `email`, `approval_status`, `is_platform_admin`, `privacy_policy_version` e `privacy_accepted_at` em `public.account_access` com RLS estrito (`user_id = auth.uid() OR is_platform_admin()`).
- **Rationale**: Se `email` ou metadados de consentimento ficassem em `public.profiles`, qualquer membro que compartilhasse um desafio poderia consultar `profiles` via PostgREST e ler o e-mail privado de colegas, violando `FR-028`. A tabela separada garante isolamento criptográfico/estrutural no banco.
- **Alternatives considered**:
  - *Usar column-level privileges (`GRANT SELECT (id, display_name, ...)`) em `profiles`*: Mais frágil com PostgREST/Supabase client (`select("*")`) e propenso a regressões em novas colunas.

---

## 4. Controle de Acesso Híbrido: Allowlist + Fila de Aprovação + Admin por Configuração (FR-020–FR-024, FR-027)

- **Decision**:
  1. Criar enum `public.approval_status ('pending', 'approved', 'rejected', 'blocked')` e tabelas `public.account_access` e `public.preapproved_emails` (e-mail sempre normalizado em `lower(trim(email))`).
  2. Atualizar o trigger `handle_new_user()` em `auth.users` para:
     - Criar `profiles` (com `display_name` vindo do cadastro) e `account_access`.
     - Verificar automaticamente se `lower(trim(NEW.email))` existe em `public.preapproved_emails` → se sim, `approval_status = 'approved'`; caso contrário, `'pending'`.
     - Registrar `privacy_policy_version` e `privacy_accepted_at` a partir dos metadados do cadastro controlado pelo servidor.
  3. Criar helpers `SECURITY DEFINER` com `SET search_path = public`:
     - `public.is_approved_user()`: verifica `approval_status = 'approved'` em `account_access`.
     - `public.is_platform_admin()`: verifica `is_platform_admin = true AND approval_status = 'approved'` em `account_access`.
  4. **Bootstrap seguro do proprietário (FR-024)**:
     - Variável de ambiente server-only `PLATFORM_ADMIN_EMAILS` (lista separada por vírgula). Uma função utilitária server-side (`syncPlatformAdminFromEnv`) executada no middleware/layout autenticado (ou login) promove automaticamente a conta cujo e-mail consta em `PLATFORM_ADMIN_EMAILS` (e garante `approval_status = 'approved'`).
     - A migration inicial também marca contas já existentes antes da ativação como `'approved'` para evitar bloqueio acidental em bancos já populados.
     - Nenhuma rota ou UI permite conceder ou revogar `is_platform_admin`.
  5. **Exigir `public.is_approved_user()` em todas as políticas RLS de domínio** e revogar `get_challenge_preview_by_invite` de `anon` (passando a exigir usuário autenticado e aprovado). Assim, `/invite/[code]` renderiza uma tela genérica segura para visitantes não logados ou pendentes (sem vazar título, descrição, datas ou contagem de membros) e só carrega a prévia após login + aprovação.
  6. **Painel `/admin/aprovacoes`**: acessível apenas para `is_platform_admin`, com abas/seções para:
     - *Pendentes* (destacando badge de alerta para solicitações > 30 dias), com ações **Aprovar**, **Recusar/Bloquear** e **Excluir definitivamente** (remove `auth.users` via `admin.auth.admin.deleteUser(id)` + cascata de `profiles`/`account_access`).
     - *Usuários* (aprovados/bloqueados), com ações **Bloquear** / **Reaprovar** (preservando histórico nos desafios) e bloqueio contra auto-bloqueio/auto-exclusão do admin.
     - *E-mails pré-autorizados*: adicionar um ou vários e-mails (aprovando automaticamente eventual conta `pending` correspondente) e remover e-mails.
- **Rationale**: Combina aprovação instantânea para amigos pré-cadastrados com triagem manual segura para desconhecidos, com defesa real em profundidade (Middleware + Route Handlers + RLS + Storage).
- **Alternatives considered**:
  - *Bloquear criação de conta no Supabase Auth usando Auth Hook externo*: Requer configuração adicional no dashboard Cloud e impede a fila manual de aprovação para amigos cujo e-mail você ainda não sabia.

---

## 5. Rate Limiting Compatível com Local e Serverless (FR-013)

- **Decision**: Implementar controle de taxa baseado em janela fixa/deslizante no próprio PostgreSQL (`public.rate_limit_buckets` + função `public.consume_rate_limit(p_key text, p_limit integer, p_window_seconds integer)` acessível exclusivamente a `service_role`), encapsulado em `src/lib/security/rate-limit.ts` com limpeza probabilística de buckets expirados.
- **Rationale**: Funciona de forma idêntica no Supabase Local (Docker), em servidor Node único e em deploy serverless multi-instância (Vercel) sem introduzir Redis ou novos serviços pagos (alinhado ao Princípio VI — YAGNI).
- **Alternatives considered**:
  - *`Map` em memória no Next.js*: Rejeitada porque perde estado entre cold starts e instâncias paralelas em produção serverless.
  - *Upstash Redis*: Rejeitada por adicionar dependência externa, credenciais e custo operacional desnecessários para a escala do MVP (dezenas a centenas de amigos).

---

## 6. Validação Real de Imagens e Remoção de EXIF/GPS (FR-015)

- **Decision**:
  1. Migrar uploads de avatares e fotos de check-in do upload direto cliente→Storage para Route Handlers dedicados (`POST /api/uploads/avatar` e `POST /api/uploads/checkin-photo`), revogando políticas de `INSERT`/`UPDATE` direto pelo cliente nos buckets `avatars` e `checkin-photos`.
  2. Validar assinatura binária (*magic bytes* para JPEG, PNG e WebP) + limite de bytes (2 MB avatar / 5 MB foto de check-in) antes de processar.
  3. Processar todas as imagens com **`sharp`** (`.rotate()` para corrigir orientação baseada no EXIF e re-encode limpo para WebP/JPEG/PNG **sem** `.withMetadata()`, removendo 100% de EXIF, GPS, XMP e comentários da câmera) e derivar nome/extensão exclusivamente no servidor (`{userId}/avatar.webp` ou `{challengeId}/{userId}/{uuid}.webp`).
- **Rationale**: Bloqueia arquivos disfarçados (extensão renomeada ou polyglots), elimina risco de vazamento de coordenadas GPS da casa dos participantes em fotos da Bíblia aberta e centraliza validação de caminho/tamanho/rate limit no servidor.
- **Alternatives considered**:
  - *Limpeza via `<canvas>` apenas no navegador*: Rejeitada porque um atacante pode enviar a imagem bruta diretamente ao Storage ignorando o front-end.

---

## 7. Redirecionamento Seguro, Cabeçalhos HTTP, Senhas e Erros (FR-008–FR-012, FR-014, FR-016, FR-018)

- **Decision**:
  1. **Sanitização estrita de `next`** (`src/lib/domain/validators.ts` + `src/middleware.ts`): aceitar apenas caminhos relativos começando com `/` único, rejeitando `//`, `/\`, `\`, caracteres de controle, `@` ou esquemas, validado via `new URL(candidate, "https://semeia.local")`.
  2. **Cabeçalhos HTTP de segurança em `next.config.ts`**: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Permissions-Policy`, `Strict-Transport-Security` (em produção), `Content-Security-Policy` restritiva (`frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `img-src`/`connect-src` restritos a `'self'` e origem do Supabase configurado), e `Referrer-Policy: no-referrer` especificamente em `/invite/:path*` (`strict-origin-when-cross-origin` nas demais rotas).
  3. **Allowlist explícita de traduções bíblicas (`FR-014`)**: validar contra `ALLOWED_TRANSLATION_CODES` em `src/lib/bible/types.ts` (após normalização de aliases conhecidos como `NVI -> NVT`) retornando `400 INVALID_TRANSLATION` para códigos desconhecidos antes de chamar o provedor externo.
  4. **Códigos de convite com CSPRNG (`FR-012`)**: `pgcrypto` (`extensions.gen_random_bytes`) em `public.generate_invite_code()` e `crypto.randomInt` no Route Handler de regeneração.
  5. **Cadastro via `POST /api/auth/signup` + Alteração de Senha (`FR-010`, `FR-018`)**:
     - Senha mínima de 8 caracteres (UI + Zod + `supabase/config.toml`).
     - Mensagens de erro padronizadas sem enumeração de e-mail e sem vazamento de erros crus do Postgres ou instruções de configuração do Supabase Auth.
     - Fluxo "Alterar senha" em `/perfil` exigindo confirmação da senha atual antes de atualizar.
     - Fluxo "Esqueci minha senha" em `/login` ativado automaticamente quando `NEXT_PUBLIC_PASSWORD_RECOVERY_ENABLED=true` (SMTP configurado em produção) e com mensagem amigável sem jargão técnico quando desativado.
  6. **Auditoria de dependências (`SC-006`)**: atualizar `next` e pacotes com vulnerabilidades High/Critical reportadas pelo `npm audit --omit=dev` durante a fase de implementação.
- **Rationale**: Fecha todos os vetores clássicos OWASP Web (Open Redirect, Clickjacking, Referrer Leak, Enumeration, Verbose Errors, Weak PRNG, Silent Unauthorized DELETE) com zero impacto negativo na experiência mobile-first.

---

## 8. Premissas de LGPD e Consentimento Auditável (FR-019, FR-025–FR-028)

- **Decision**:
  1. Criar rota pública `/privacidade` (incluída em `PUBLIC_PATHS` do middleware e linkada no `/login` e no `/perfil`) descrevendo em `pt-BR`: controlador e canal de contato (`NEXT_PUBLIC_PRIVACY_CONTACT_EMAIL`), inventário de dados (destacando o caráter de **dados pessoais sensíveis — convicção religiosa** conforme Art. 5º II e Art. 11 da LGPD), finalidade exclusiva, isolamento estrito por grupo (sem exposição de e-mail entre participantes), ausência de rastreadores de terceiros, remoção de GPS/EXIF, política de retenção/descarte (pendentes > 30 dias revisados/excluíveis) e direitos do titular (Art. 18).
  2. Definir constante `CURRENT_PRIVACY_POLICY_VERSION = "2026-12-01"`. Exigir checkbox obrigatório (desmarcado por padrão) no cadastro e gravar `privacy_policy_version` e `privacy_accepted_at` (timestamp do servidor) em `public.account_access`.
- **Rationale**: Atende integralmente às premissas essenciais de LGPD acordadas nas clarificações, com evidência auditável imutável do consentimento e transparência acessível a qualquer visitante ou membro.
