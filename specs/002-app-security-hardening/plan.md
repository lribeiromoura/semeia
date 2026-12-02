# Implementation Plan: Blindagem de Segurança e Integridade do Semeia

**Branch**: `002-app-security-hardening` | **Date**: 2026-12-02 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/002-app-security-hardening/spec.md`

## Summary

Esta entrega blinda integralmente o **Semeia** contra vulnerabilidades críticas de integridade, privacidade e abuso, introduz o **Controle de Acesso Híbrido** (lista de e-mails pré-autorizados + fila de aprovação manual gerenciada pelo proprietário no painel `/admin/aprovacoes`) e estabelece as **Premissas Essenciais de LGPD** (Política de Privacidade `/privacidade`, consentimento explícito versionado para dados pessoais e sensíveis de convicção religiosa, minimização e retenção mínima).

No banco PostgreSQL/Supabase, novas migrations aditivas isolam dados sensíveis de controle/consentimento em `public.account_access`, criam `public.preapproved_emails` e `public.rate_limit_buckets`, reforçam todas as políticas RLS com `public.is_approved_user()`, removem a escrita direta do cliente em `bible_chapter_cache` e `challenge_checkins`, adicionam FKs compostas para bloquear reações/comentários cruzados entre desafios, travam a edição de check-ins apenas a reflexão/versículo no mesmo dia civil, protegem contra remoção do último administrador de desafio, isolam o bucket `avatars` por grupos compartilhados e adotam CSPRNG (`pgcrypto`) para códigos de convite. Na camada Next.js App Router, introduzimos cliente administrativo estritamente `server-only`, rate limiting atômico via PostgreSQL, upload server-side com validação de *magic bytes* e remoção de EXIF/GPS via `sharp`, sanitização estrita de redirecionamentos, cabeçalhos HTTP de segurança em `next.config.ts` e fluxo seguro de alteração de senha.

## Technical Context

**Language/Version**: TypeScript 5.8 (`strict: true`), Node.js 22 LTS, PostgreSQL 15+ (PL/pgSQL)  
**Primary Dependencies**: Next.js 15 (App Router, última patch 15.x livre de CVEs), React 19, `@supabase/supabase-js`, `@supabase/ssr`, `zod`, `sharp` *(novo — validação real de imagem e remoção de metadados EXIF/GPS)*, `server-only` *(garantia em tempo de build de isolamento do cliente `service_role`)*, Tailwind CSS v4 + shadcn/ui `base-maia` (`@base-ui/react`, `lucide-react`, `sonner`)  
**Storage**: Supabase PostgreSQL (novas migrations aditivas em `supabase/migrations/`), Supabase Storage (buckets privados `checkin-photos` e `avatars` com escrita exclusivamente server-side e leitura via Signed URLs protegidas por RLS)  
**Testing**: Vitest (testes unitários de segurança: `sanitizeNextPath`, `validators`, `image-sanitizer`, `translation-allowlist`, `approval-policy`, `checkin-immutability` + regressão dos testes existentes de `scoring`, `streaks`, `scope-matcher`, `bible-adapter`) + verificação SQL/RLS (`supabase db reset` / testes de contorno) + validação visual mobile (`390x844`) e desktop (`1280x800`) claro/escuro  
**Target Platform**: Mobile-first Web / PWA (iOS Safari, Android Chrome) + Desktop responsivo (`>= 1024px`), compatível com Supabase Local (Docker CLI) e Supabase Cloud + deploy Node/Serverless (Vercel)  
**Performance Goals**: < 5ms overhead por verificação de rate limit no PostgreSQL; < 400ms sanitização/re-encode de imagem até 5 MB com `sharp`; zero regressão no tempo de leitura de capítulos cacheados (< 300ms)  
**Constraints**: RLS obrigatório em todas as tabelas (incluindo novas); zero exposição de `SUPABASE_SERVICE_ROLE_KEY` ao cliente; compatibilidade com Constituição v1.1.0 (sem dependência obrigatória de SMTP no MVP); 0 vulnerabilidades High/Critical em `npm audit --omit=dev`; 0 rastreadores externos de terceiros (LGPD)  
**Scale/Scope**: 3 novas tabelas (`account_access`, `preapproved_emails`, `rate_limit_buckets`), endurecimento das 10 tabelas existentes e 2 buckets de Storage, 10 novos Route Handlers (auth, uploads, admin, check-in patch, invite join), 10 Route Handlers existentes blindados e 3 novas telas mobile-first (`/aguardando-aprovacao`, `/admin/aprovacoes`, `/privacidade`)

## Constitution Check

*GATE: Evaluated against `.specify/memory/constitution.md` (v1.1.0) — pré-pesquisa e reavaliado pós-design (Phase 1).*

- [x] **Princípio I (Mobile-First & Hábito Sem Atrito)**: Amigos pré-autorizados entram sem espera; telas novas (`/aguardando-aprovacao`, `/admin/aprovacoes`, `/privacidade`) e edição same-day seguem o design system `base-maia` OKLCH mobile-first (`390x844` + desktop) com temas claro e escuro.
- [x] **Princípio II (Segurança by Design & RLS Rigoroso — NON-NEGOTIABLE)**: Eleva radicalmente o nível de conformidade — todas as tabelas novas e existentes com RLS exigindo `is_approved_user()`, escrita do cache bíblico e inserção de check-ins fechadas contra manipulação direta, FKs compostas anti-injeção cruzada, avatares restritos a grupos compartilhados e `SUPABASE_SERVICE_ROLE_KEY` isolada com `import "server-only"`.
- [x] **Princípio III (Abstração do Provedor da Bíblia)**: Mantém `/api/bible/...` + `BibleProvider` + cache, adicionando allowlist explícita de traduções e gravação server-only no cache.
- [x] **Princípio IV (Constância Estrita & Integridade Temporal)**: Reforçado com trigger `BEFORE UPDATE` em `challenge_checkins` bloqueando alterações retroativas e limitando edição de reflexão/versículo exclusivamente ao mesmo dia civil no fuso do desafio.
- [x] **Princípio V (Evolução Declarativa & Contratos Tipados)**: Todas as alterações de banco, triggers, FKs, políticas RLS e Storage versionadas em novas migrations aditivas em `supabase/migrations/`, com contratos Zod estritos em todas as fronteiras e TypeScript `strict: true`.
- [x] **Princípio VI (Qualidade Verificável & YAGNI)**: Evita infraestrutura especulativa (usa PostgreSQL existente para rate limiting em vez de Redis; mantém confirmação de e-mail/SMTP opcional no MVP; adia autoatendimento de exportação/exclusão LGPD para feature dedicada) e adiciona suíte automatizada de testes de segurança.

*Status*: **PASS** (pré e pós-design) — Nenhuma violação à Constituição.

## Project Structure

### Documentation (this feature)

```text
specs/002-app-security-hardening/
├── spec.md                           # Especificação funcional (7 User Stories, FR-001..FR-028, SC-001..SC-010)
├── research.md                       # Decisões arquiteturais de segurança, acesso híbrido e LGPD
├── plan.md                           # Este arquivo (plano de implementação e arquitetura)
├── data-model.md                     # Schema aditivo, triggers, matriz RLS e políticas de Storage
├── quickstart.md                     # Roteiro executável de validação ponta a ponta de segurança e LGPD
├── checklists/
│   └── requirements.md               # Checklist de qualidade da especificação (16/16 aprovados)
├── contracts/
│   ├── api-contracts.md              # Contratos de Route Handlers, Zod schemas, rate limits e headers HTTP
│   └── ui-security-flows.md          # Contrato de telas (/aguardando-aprovacao, /admin/aprovacoes, /privacidade, etc.)
└── tasks.md                          # Gerado na próxima etapa (/speckit-tasks)
```

### Source Code (repository root)

```text
semeia/
├── .env.example                                              # + SUPABASE_SERVICE_ROLE_KEY, PLATFORM_ADMIN_EMAILS, NEXT_PUBLIC_PRIVACY_CONTACT_EMAIL, NEXT_PUBLIC_PASSWORD_RECOVERY_ENABLED
├── next.config.ts                                            # Cabeçalhos HTTP de segurança (CSP, HSTS, X-Frame-Options, Referrer-Policy no-referrer em /invite/*)
├── package.json                                              # + sharp, server-only; patch de dependências (npm audit --omit=dev)
├── supabase/
│   ├── config.toml                                           # minimum_password_length = 8
│   └── migrations/
│       ├── 20261202000001_account_access_allowlist_and_rate_limit.sql   # Enum approval_status, account_access, preapproved_emails, rate_limit_buckets, backfill, triggers, helpers
│       ├── 20261202000002_integrity_triggers_and_composite_fks.sql      # CSPRNG invite codes, FKs compostas, check-in same-day guard, last-admin guard, timezone guard, search_path
│       └── 20261202000003_rls_and_storage_hardening.sql                 # Revogação de PUBLIC/anon, RLS com is_approved_user(), avatars por grupo, bloqueio de escrita direta no cache/checkins/storage
└── src/
    ├── middleware.ts                                         # Redirecionamento seguro (sem bypass /\), gate de approval_status -> /aguardando-aprovacao, proteção de /admin/*, /privacidade pública
    ├── lib/
    │   ├── supabase/
    │   │   ├── admin.ts                                      # [NOVO] Cliente service_role protegido por server-only
    │   │   ├── database.types.ts                             # Tipos atualizados (ApprovalStatus, AccountAccessRow, PreapprovedEmailRow)
    │   │   └── storage.ts                                    # Signed URLs + validação defensiva de caminhos
    │   ├── security/
    │   │   ├── access.ts                                     # [NOVO] Verificação de conta aprovada, sync de PLATFORM_ADMIN_EMAILS e guards de API
    │   │   ├── rate-limit.ts                                 # [NOVO] Wrapper de consume_rate_limit + extração segura de chave/IP + header Retry-After
    │   │   ├── image-sanitizer.ts                            # [NOVO] Validação de magic bytes + re-encode limpo via sharp sem EXIF/GPS
    │   │   └── privacy.ts                                    # [NOVO] Constante CURRENT_PRIVACY_POLICY_VERSION e metadados de contato LGPD
    │   ├── domain/
    │   │   └── validators.ts                                 # sanitizeNextPath endurecido, senha >= 8, máx. 30 capítulos/20 desafios + deduplicação, schemas auth/admin/checkin-patch/UUID
    │   ├── bible/
    │   │   ├── types.ts                                      # ALLOWED_TRANSLATION_CODES + isAllowedTranslationCode()
    │   │   └── service.ts                                    # Allowlist antes do fetch + escrita de cache via createAdminClient()
    │   └── api/
    │       └── responses.ts                                  # Helpers apiError/rateLimitError sem vazamento de erros crus
    ├── app/
    │   ├── privacidade/
    │   │   └── page.tsx                                      # [NOVO] Página pública de Política de Privacidade e premissas LGPD
    │   ├── aguardando-aprovacao/
    │   │   ├── page.tsx                                      # [NOVO] Tela de espera / conta bloqueada com verificação e logout
    │   │   └── ApprovalStatusClient.tsx                      # [NOVO] Ações "Verificar novamente" e "Sair"
    │   ├── (auth)/
    │   │   ├── login/page.tsx                                # Cadastro com nome + senha >= 8 + checkbox LGPD obrigatório + /api/auth/signup + erro neutro + link /privacidade + Esqueci senha opcional
    │   │   ├── onboarding/page.tsx                           # Upload de avatar via POST /api/uploads/avatar + bloqueio se não aprovado
    │   │   └── auth/callback/route.ts                        # Redirect seguro + checagem de aprovação
    │   ├── invite/[code]/
    │   │   ├── page.tsx                                      # Tela genérica para anônimos/pendentes; prévia apenas para aprovados
    │   │   └── InviteJoinClient.tsx                          # Chamada via POST /api/invites/join
    │   ├── (app)/
    │   │   ├── layout.tsx                                    # Gate de approval_status + prop isPlatformAdmin para AppShell
    │   │   ├── admin/aprovacoes/
    │   │   │   ├── page.tsx                                  # [NOVO] Painel exclusivo do administrador da plataforma
    │   │   │   └── AdminApprovalsClient.tsx                  # [NOVO] Abas Pendentes (>30d), Pré-autorizados e Usuários
    │   │   └── perfil/
    │   │       ├── page.tsx                                  # Passa isPlatformAdmin e link /privacidade
    │   │       └── ProfileFormClient.tsx                     # Upload via /api/uploads/avatar, cartão Alterar Senha, link /privacidade e atalho Admin
    │   └── api/
    │       ├── auth/
    │       │   ├── signup/route.ts                           # [NOVO] Cadastro rate-limited + consentimento LGPD + anti-enumeração
    │       │   └── change-password/route.ts                  # [NOVO] Alteração de senha com verificação da senha atual
    │       ├── uploads/
    │       │   ├── avatar/route.ts                           # [NOVO] Validação magic bytes + sharp EXIF strip + Storage server-side
    │       │   └── checkin-photo/route.ts                    # [NOVO] Validação membership + magic bytes + sharp EXIF strip + Storage server-side
    │       ├── invites/
    │       │   └── join/route.ts                             # [NOVO] Wrapper rate-limited + aprovado para join_challenge_by_invite
    │       ├── admin/
    │       │   ├── users/route.ts                            # [NOVO] Listagem da fila/usuários (admin plataforma)
    │       │   ├── users/[id]/route.ts                       # [NOVO] Aprovar/Recusar/Bloquear (PATCH) e Excluir pendente/recusado (DELETE)
    │       │   ├── preapproved-emails/route.ts               # [NOVO] Listar/Adicionar e-mails pré-autorizados
    │       │   └── preapproved-emails/[id]/route.ts          # [NOVO] Remover e-mail pré-autorizado
    │       ├── checkins/[id]/
    │       │   ├── route.ts                                  # [NOVO] PATCH same-day para reflexão e versículo destacado
    │       │   ├── comments/route.ts                         # Blindado (UUID, rate limit, contagem de linhas no DELETE, sem erros crus)
    │       │   └── reactions/route.ts                        # Blindado (UUID, rate limit, sem erros crus)
    │       ├── bible/chapters/[translation]/[book]/[chapter]/route.ts # Blindado (aprovado, rate limit, allowlist tradução, cache admin)
    │       ├── readings/route.ts                             # Blindado (aprovado, rate limit, deduplicação, máx. 30 caps / 20 desafios, photoPath ownership, cleanup órfão)
    │       └── challenges/
    │           ├── route.ts                                  # Blindado (aprovado, rate limit, sem erros crus)
    │           └── [id]/
    │               ├── route.ts                              # Blindado (UUID, contagem real de linhas no DELETE, tratamento de último admin)
    │               ├── feed/route.ts                         # Blindado (UUID, check membership, sanitização de limit/cursor)
    │               ├── leaderboard/route.ts                  # Blindado (UUID, aprovado)
    │               └── invite/regenerate/route.ts            # Blindado (UUID, rate limit, crypto.randomInt CSPRNG)
    ├── components/
    │   ├── checkin/CheckinPublishModal.tsx                   # Upload via POST /api/uploads/checkin-photo
    │   └── challenge/FeedList.tsx                            # Botão "Editar reflexão" apenas no mesmo dia civil do check-in
    └── tests/unit/
        ├── security-validators.test.ts                       # [NOVO] sanitizeNextPath (/\, //, esquemas), deduplicação, máx. 30 caps, allowlist traduções, UUID
        └── image-sanitizer.test.ts                           # [NOVO] Magic bytes, rejeição de arquivos disfarçados, remoção comprovada de EXIF/GPS
```

**Structure Decision**: Mantém a arquitetura monolítica full-stack já consolidada em `001-semeia-mvp` (Next.js App Router + Supabase migrations em `supabase/migrations/`), concentrando todos os primitives reutilizáveis de segurança em `src/lib/security/` e `src/lib/supabase/admin.ts` para garantir revisão centralizada e testes unitários isolados.

## Complexity Tracking

*Nenhuma violação à Constituição identificada — seção vazia intencionalmente.*
