# Phase 0 Research: Otimização de Desempenho e Fluidez na Navegação entre Abas

**Feature**: `003-tab-navigation-performance` | **Date**: 2026-12-02

## Contexto do Diagnóstico no Código Atual

Auditoria direta da base de código do Semeia (`Next.js 15.3.3`, `React 19.1`, `@supabase/ssr 0.6.1`, `@supabase/supabase-js 2.49.4`) identificou quatro causas raiz acumuladas para a lentidão na troca de abas:

1. **Ausência total de `loading.tsx` e de estado otimista na barra de navegação**: Nenhuma rota em `src/app/(app)/` possui `loading.tsx`. Sem fronteira de carregamento, o Next.js 15 não realiza prefetch parcial da casca da rota, e `BottomNav`/`DesktopSidebar` só alteram o destaque da aba quando `usePathname()` muda após a conclusão integral do servidor.
2. **Cascata de verificações redundantes de autenticação e acesso**:
   - `src/middleware.ts` executa `supabase.auth.getUser()` (chamada remota ao Auth) seguido sequencialmente por consulta à tabela `account_access` em toda navegação e em prefetches RSC (além de disparar `getUser()` redundante até em rotas `/api/*`).
   - `src/app/(app)/layout.tsx` repete `getUser()`, depois chama `getAccountAccess()` (que em `src/lib/security/access.ts` cria `createAdminClient()` e consulta `account_access` via `service_role` em toda chamada), depois busca `profiles` e por fim gera URL assinada do avatar em série.
   - Cada `page.tsx` (`Início`, `Desafios`, `Bíblia`, `Perfil`, `Detalhe do Desafio`, `Capítulo`, `Aprovações`) chama `supabase.auth.getUser()` novamente e executa consultas sequenciais.
3. **Consultas sequenciais e transferência excessiva nas páginas**:
   - `Início` (`src/app/(app)/page.tsx`) encadeia 3 rodadas sequenciais e busca todos os `challenge_checkins` do usuário sem filtro de data apenas para calcular o total de hoje.
   - `Desafios` (`src/app/(app)/desafios/page.tsx`) faz 2 consultas sequenciais (`challenge_members` → `challenges SELECT *`) em vez de 1 única consulta com relacionamento embutido e colunas enxutas.
   - `Bíblia` (`src/app/(app)/biblia/page.tsx`) bloqueia a exibição dos 66 livros estáticos aguardando `getUser()`, `profiles` e `reading_logs`.
   - `Detalhe do Desafio` (`src/app/(app)/desafios/[id]/page.tsx`) executa até 5 rodadas sequenciais após o middleware (incluindo aguardar reações/comentários antes de assinar URLs de avatares e fotos).
4. **Client Router Cache zerado no Next.js 15**: Sem `experimental.staleTimes` em `next.config.ts`, rotas dinâmicas têm `dynamic: 0`, descartando a aba visitada assim que o usuário troca de aba e forçando recarregamento completo a cada revisita.

---

## Decisões Arquiteturais (Research Findings)

### 1. Reaproveitamento de Abas Revisitadas com `experimental.staleTimes` (Next.js 15.3)

- **Decision**: Configurar `experimental.staleTimes: { dynamic: 45, static: 45 }` em `next.config.ts`, combinado com `loading.tsx` em todas as abas/detalhes e aquecimento suave (*idle prefetch*) das abas principais após hidratação inicial, mais invalidação explícita (`router.refresh()`) em todas as ações de escrita.
- **Rationale**:
  - Verificado em `node_modules/next/dist/server/config-shared.d.ts`: no Next.js 15.3.3, `staleTimes.dynamic` governa revisitas a rotas dinâmicas (quando `<Link>` usa `prefetch` padrão) e `staleTimes.static` governa links com `prefetch={true}`.
  - Definir ambos em **45 segundos** atende exatamente à janela clarificada de **30–60 segundos** (`FR-006`, `SC-002`) e permanece abaixo do teto máximo de **60 segundos** para propagação de revogação na navegação (`FR-011`, `SC-007`).
  - No Next.js App Router, chamar `router.refresh()` após uma ação de escrita limpa imediatamente o Client Router Cache, garantindo `SC-006` sem precisar introduzir bibliotecas externas de cache (mantendo YAGNI conforme Princípio VI da Constituição).
- **Alternatives considered**:
  - *Reescrever todas as abas para Client Components com React Query/SWR*: Rejeitado porque aumentaria drasticamente a complexidade, duplicaria lógica de carregamento/SSR, aumentaria o bundle JS mobile e exigiria novos endpoints para cada aba (contrariando Princípio VI — Simplicidade Pragmática).
  - *Manter `staleTimes.dynamic = 0` e otimizar apenas o servidor*: Rejeitado porque mesmo um servidor rápido (300–500ms em 4G) não atinge revisitas < 300ms (`SC-002`) quando o cliente descarta a aba a cada troca.

### 2. Feedback Visual Imediato (< 100ms) com `NavigationContext` + `loading.tsx` + `error.tsx`

- **Decision**:
  - Criar arquivos `loading.tsx` dedicados e fiéis ao layout de cada seção: `(app)/loading.tsx`, `(app)/desafios/loading.tsx`, `(app)/desafios/[id]/loading.tsx`, `(app)/biblia/loading.tsx`, `(app)/biblia/[book]/[chapter]/loading.tsx`, `(app)/perfil/loading.tsx` e `(app)/admin/aprovacoes/loading.tsx`.
  - Criar um contexto leve de navegação otimista (`src/components/layout/NavigationProvider.tsx`) que registra `pendingHref` no clique/toque dos links de `BottomNav` e `DesktopSidebar` e limpa automaticamente quando `usePathname()` muda (ou via `useLinkStatus()` do `next/link` 15.3 como sinal complementar), destacando a aba tocada em < 16ms e garantindo que cliques rápidos consecutivos (`FR-010`) sempre exibam o último destino selecionado.
  - Adicionar `src/app/(app)/error.tsx` com mensagem amigável em português e botão "Tentar novamente" (`reset()`), preservando a barra de navegação funcional em quedas de rede (decisão Q4).
- **Rationale**: Atende diretamente `FR-001`, `FR-002`, `FR-010` e `SC-001` (< 100ms de resposta visual). Além disso, no Next.js 15, a existência de `loading.tsx` habilita o *Partial Prefetching* automático nos `<Link>`, trocando imediatamente para o esqueleto da rota de destino antes mesmo da resposta do servidor começar a chegar.
- **Alternatives considered**:
  - *Barra de progresso global no topo sem `loading.tsx`*: Rejeitado na clarificação Q3 — o usuário optou explicitamente por destaque imediato da aba + esqueleto fiel ao layout de destino.
  - *Atraso artificial de 150ms antes de mostrar esqueleto*: Rejeitado na clarificação Q3.

### 3. Eliminação da Cascata de Autenticação e Aprovação (`getClaims()` + Cookie Assinado Curto + `React.cache()`)

- **Decision**:
  1. **Verificação de JWT com `supabase.auth.getClaims()` na camada de navegação** (`middleware.ts` e `getRequestAuth()`): verificado em `@supabase/auth-js 2.49.4`, `getClaims()` valida assinaturas assimétricas localmente via JWKS em cache (zero round-trip ao Auth server) e faz fallback automático para validação remota quando o projeto usa segredo simétrico.
  2. **Cookie `HttpOnly` assinado por HMAC-SHA256 de curta duração (`semeia_access_ctx`, TTL = 45s)** gerenciado por `src/lib/security/access-cookie.ts` (WebCrypto API, compatível com Edge e Node):
     - Payload compacto: `{ uid, status, isAdmin, exp }` assinado com chave derivada server-only (`ACCESS_COOKIE_SECRET` ou derivação HMAC de `SUPABASE_SERVICE_ROLE_KEY`).
     - No `middleware.ts`, se o usuário autenticado possui `semeia_access_ctx` válido, não expirado e com `uid === user.id` e `status === "approved"`, a consulta repetitiva à tabela `account_access` é pulada (0 queries DB no middleware!).
     - Se o cookie estiver ausente, expirado (> 45s), inválido, com `uid` diferente ou com status diferente de `approved`, `middleware.ts` consulta `account_access` normalmente e atualiza ou remove o cookie.
     - Se `!user`, `middleware.ts` remove `semeia_access_ctx` imediatamente.
     - Em rotas `/api/*`, `middleware.ts` não consulta `account_access` e as rotas continuam executando `requireApprovedUser()` / `requirePlatformAdmin()` com validação live no banco (garantindo bloqueio **imediato** em qualquer escrita ou API protegida — Q1 / `FR-011` / `SC-007`).
     - Em toda consulta de dados feita pelas páginas (`profiles`, `challenges`, `reading_logs`, `challenge_checkins`), o PostgreSQL RLS continua exigindo `public.is_approved_user()` em tempo real no banco.
  3. **Deduplicação intra-requisição com `React.cache()`** (`src/lib/server/request-context.ts`):
     - `getRequestAuth()` e `getRequestProfile()` compartilham o resultado entre `layout.tsx` e `page.tsx` dentro da mesma requisição HTTP (eliminando chamadas duplicadas a `getUser()` e `profiles`).
  4. **Otimização de `getAccountAccess()` em `src/lib/security/access.ts`**:
     - Consultar primeiro `account_access` via cliente `supabase` do próprio usuário (1 query com RLS).
     - Acionar `syncPlatformAdminFromEnv()` (que usa `service_role`) **apenas** se a linha ainda não existir (`!row`) ou se o e-mail estiver em `PLATFORM_ADMIN_EMAILS` e precisar ser promovido/aprovado.
- **Rationale**: Reduz a sobrecarga de auth/acesso por navegação de **3–4 round-trips sequenciais** para **0–1 round-trip**, preservando 100% da postura de segurança do `002-app-security-hardening` (RLS intacto, APIs live, cookie assinado `HttpOnly` vinculado ao `uid` com TTL de 45s < 60s).
- **Alternatives considered**:
  - *Usar `supabase.auth.getSession()` no servidor*: Rejeitado por razões de segurança (não valida assinatura do JWT e viola as boas práticas oficiais do Supabase SSR).
  - *Armazenar `approval_status` em `app_metadata` do JWT*: Rejeitado como mecanismo único porque tokens de acesso duram até 1 hora, o que atrasaria revogações muito além do limite clarificado de 60 segundos (`FR-011`).
  - *Consultar `account_access` no banco em 100% das navegações*: Rejeitado na clarificação Q1 por manter latência extra em cada troca de aba.

### 4. Consultas Paralelizadas, Projeções Enxutas, Streaming na Bíblia e Índice SQL Dedicado

- **Decision**:
  - **Início (`src/app/(app)/page.tsx`)**: Unificar em 1 única rodada paralela (`Promise.all`): `getRequestProfile()` + `reading_logs` (apenas 6 colunas necessárias, limit 50) + `challenge_members` com relacionamento embutido `challenges!inner(...)` + `challenge_checkins` do usuário filtrados por `checkin_date >= yesterdayIso` (cobre todos os fusos para "hoje").
  - **Índice SQL declarativo**: Adicionar `supabase/migrations/20261202000005_navigation_performance_indexes.sql` criando `idx_checkins_user_date ON public.challenge_checkins (user_id, checkin_date DESC)` (e `idx_challenges_members_challenge_joined ON public.challenge_members (challenge_id, joined_at)` se benéfico), versionado conforme Princípio V da Constituição.
  - **Desafios (`src/app/(app)/desafios/page.tsx`)**: Substituir as 2 queries sequenciais por 1 única query em `challenge_members` com `challenges!inner(...)` selecionando apenas as colunas usadas por `ChallengeCard`.
  - **Bíblia Índice (`src/app/(app)/biblia/page.tsx`)**: Renderizar o cabeçalho e o catálogo estático dos 66 livros imediatamente, isolando apenas o card "Continuar de onde você parou" + tradução preferida em um subcomponente assíncrono envolvido por `<Suspense>` (`FR-008`).
  - **Detalhe do Desafio (`src/app/(app)/desafios/[id]/page.tsx`)**: Reduzir de 5 rodadas sequenciais para **2 rodadas paralelas**:
    - Rodada 1: `challenges`, `getRequestProfile()`, `challenge_members` (+ profiles), `feedRows` (21 itens), e `allCheckins` (com projeção mínima: `user_id, checkin_date, matched_chapters_json, highlighted_verse_ref, reflection`) em paralelo.
    - Rodada 2: `checkin_reactions`, `checkin_comments`, `createSignedUrlsMap("avatars", ...)` e `createSignedUrlsMap("checkin-photos", ...)` todos em paralelo em um único `Promise.all`!
  - **Cache curto em memória no servidor para URLs assinadas (`src/lib/supabase/storage.ts`)**: Cache LRU/TTL de 10 minutos (URL assinada dura 60 minutos) indexado por `${bucket}:${path}` — consultado **somente após** o caminho já ter sido autorizado por consulta RLS da requisição atual. Em upload de novo avatar ou foto, o caminho novo (ou invalidação explícita) garante frescor imediato.
- **Rationale**: Corta de 50% a 75% do número de round-trips de banco e Storage nas rotas mais usadas sem alterar regras de negócio, pontuação ou políticas RLS.
- **Alternatives considered**:
  - *Mover cálculo de leaderboard para materialized view no Postgres*: Rejeitado por complexidade desnecessária no MVP (Princípio VI) e risco de dessincronização com o fuso horário dinâmico e teto diário configurável; os testes unitários existentes de `scoring.ts` permanecem sendo a fonte única da verdade.

### 5. Aceleração do Leitor Bíblico Preservando o Princípio III (Adapter + Route Handler)

- **Decision**:
  - Manter todas as requisições de texto bíblico passando por `/api/bible/chapters/[translation]/[book]/[chapter]` (cumprindo integralmente o Princípio III da Constituição).
  - Adicionar um cache leve em memória de sessão no cliente (`src/lib/bible/client-cache.ts`, `Map` com limite LRU de 30 capítulos, limpo no logout) consumido por `BibleReader.tsx`, com pré-carregamento discreto em segundo plano do capítulo seguinte (`adjacent.next`) após a renderização do capítulo atual.
  - Em `src/app/(app)/biblia/[book]/[chapter]/page.tsx`, usar `getRequestProfile()` deduplicado para passar `initialTranslation` sem chamada duplicada a `getUser()`.
- **Rationale**: Avançar para o próximo capítulo ou voltar ao capítulo anterior durante a leitura diária torna-se instantâneo (< 50ms) sem acoplar o cliente ao provedor externo nem violar rate limits.
- **Alternatives considered**:
  - *Armazenar capítulos em `localStorage`/IndexedDB*: Rejeitado por estar fora do escopo (sem modo offline — Q4) e exigir gestão extra de limpeza entre contas.

### 6. Invalidação Completa após Mutações e Limpeza Total no Logout

- **Decision**:
  - Garantir `router.refresh()` após todas as ações de alteração de dados: `CheckinPublishModal`, `ProfileFormClient` (inclusive mudança de tema), `CreateChallengeWizard`, `InviteJoinClient`, `ChallengeSettingsClient`, `FeedList` (edição de reflexão e reações), `CommentsModal` (novo comentário/exclusão) e `AdminApprovalsClient` (aprovar, recusar, bloquear, excluir, gerenciar pré-autorizados).
  - Criar `POST /api/auth/logout` (`src/app/api/auth/logout/route.ts`) que executa `supabase.auth.signOut()` no servidor e remove o cookie `semeia_access_ctx` (`maxAge: 0`).
  - No cliente (`ProfileFormClient` e `ApprovalStatusClient`), ao sair da conta: chamar `POST /api/auth/logout` + `supabase.auth.signOut()`, limpar `clearBibleChapterMemoryCache()` e redirecionar com `window.location.assign("/login")` para zerar completamente o Next.js Client Router Cache e qualquer memória React da conta anterior (`SC-007`).
- **Rationale**: Fecha 100% dos riscos de dados desatualizados após ações do usuário (`FR-007`, `SC-006`) e elimina qualquer possibilidade de vazamento visual entre contas no mesmo dispositivo (`FR-011`, `SC-007`).
- **Alternatives considered**:
  - *Apenas `router.replace("/login")` no logout*: Rejeitado porque mantém a instância SPA e estruturas em memória vivas no navegador até um reload manual.

### 7. Instrumentação Leve de Verificação (Sem Telemetria Externa)

- **Decision**: Garantir conformidade com LGPD (zero rastreadores externos) e permitir validação objetiva de `SC-001`–`SC-005` por meio de testes unitários (para cache de cookie assinado, cache de URLs assinadas, cache LRU de capítulos bíblicos e otimizações de query/acesso) + guia de verificação prática com Chrome DevTools / Performance API em `quickstart.md` (tanto em `npm run dev` quanto em `npm run build && npm run start`).
- **Rationale**: Permite provar numericamente o ganho antes/depois sem adicionar dependências ou rastreamento de terceiros.
