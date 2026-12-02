# Tasks: Blindagem de Segurança e Integridade do Semeia

**Input**: Design documents from `/specs/002-app-security-hardening/`  
**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/api-contracts.md](./contracts/api-contracts.md), [contracts/ui-security-flows.md](./contracts/ui-security-flows.md), [quickstart.md](./quickstart.md)

**Tests**: Incluídos conforme Constituição (Princípio VI) e premissas de validação automatizada em `spec.md` (`Vitest` para validadores, deduplicação, allowlist bíblica, sanitização de redirecionamentos e sanitização de imagens/EXIF).

**Organization**: Tarefas organizadas por fase e User Story (`US1`–`US7`) em ordem de prioridade (`P1 → P2 → P3`), permitindo execução incremental e validação independente em cada checkpoint.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Pode rodar em paralelo (arquivos distintos, sem dependência de tarefa incompleta)
- **[Story]**: User Story correspondente (`[US1]`..`[US7]`, omitido nas fases de Setup, Foundational e Polish)
- Todos os caminhos são relativos à raiz do repositório (`semeia/`)

---

## Phase 1: Setup (Shared Infrastructure & Environment)

**Purpose**: Instalar dependências de segurança/sanitização, preparar variáveis de ambiente e atualizar a configuração local de autenticação.

- [X] T001 Install `sharp` and `server-only` dependencies and patch high/critical production advisories in `package.json` and `package-lock.json`
- [X] T002 [P] Document `SUPABASE_SERVICE_ROLE_KEY`, `PLATFORM_ADMIN_EMAILS`, `NEXT_PUBLIC_PRIVACY_CONTACT_EMAIL`, and `NEXT_PUBLIC_PASSWORD_RECOVERY_ENABLED` in `.env.example`
- [X] T003 [P] Enforce `minimum_password_length = 8` for local Supabase Auth in `supabase/config.toml`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Criar a infraestrutura central de banco de dados (migrations de schema, triggers, RLS e Storage), cliente `service_role` isolado no servidor, helpers de acesso/rate-limit e tipos TypeScript que sustentam todas as User Stories.

**⚠️ CRITICAL**: Nenhuma User Story deve iniciar antes da conclusão desta fase.

- [X] T004 Create additive migration for `public.approval_status` enum, `public.account_access` (`data-model.md`: `account_access.user_id`, `account_access.email`, `account_access.approval_status`, `account_access.is_platform_admin`, `account_access.privacy_policy_version`, `account_access.privacy_accepted_at`, `account_access.reviewed_by`, `account_access.reviewed_at`, `account_access.created_at`, `account_access.updated_at`), `public.preapproved_emails` (`data-model.md`: `preapproved_emails.id`, `preapproved_emails.email`, `preapproved_emails.note`, `preapproved_emails.added_by`, `preapproved_emails.created_at`), `public.rate_limit_buckets` (`data-model.md`: `rate_limit_buckets.bucket_key`, `rate_limit_buckets.window_start`, `rate_limit_buckets.request_count`, `rate_limit_buckets.expires_at`), existing-user backfill, `handle_new_user()` allowlist/consent sync, auto-approve trigger on `preapproved_emails`, and `consume_rate_limit()` RPC in `supabase/migrations/20261202000001_account_access_allowlist_and_rate_limit.sql`
- [X] T005 Create additive migration for integrity constraints, CSPRNG `generate_invite_code()` (`data-model.md`: `challenges.invite_code`), `set_updated_at()` fixed `search_path`, `profiles.avatar_path` check (`data-model.md`: `profiles.avatar_path`), `challenges` integrity trigger (`data-model.md`: `challenges.timezone`, `challenges.created_by`, `challenges.challenge_type`), `challenge_members` last-admin guard (`data-model.md`: `challenge_members.challenge_id`, `challenge_members.user_id`, `challenge_members.role`), `reading_logs` bounds (`data-model.md`: `reading_logs.chapters_json`, `reading_logs.chapters_count`), `challenge_checkins` bounds, ownership/same-day update triggers and unique `(id, challenge_id)` (`data-model.md`: `challenge_checkins.id`, `challenge_checkins.challenge_id`, `challenge_checkins.user_id`, `challenge_checkins.reading_log_id`, `challenge_checkins.checkin_date`, `challenge_checkins.matched_chapters_json`, `challenge_checkins.matched_chapters_count`, `challenge_checkins.photo_path`, `challenge_checkins.created_at`, `challenge_checkins.reflection`, `challenge_checkins.highlighted_verse_ref`, `challenge_checkins.highlighted_verse_text`), and composite FKs on `checkin_reactions` and `checkin_comments` (`data-model.md`: `checkin_reactions.checkin_id`, `checkin_reactions.challenge_id`, `checkin_comments.checkin_id`, `checkin_comments.challenge_id`) in `supabase/migrations/20261202000002_integrity_triggers_and_composite_fks.sql`
- [X] T006 Create additive migration hardening all helper/RPC grants (`REVOKE ALL FROM PUBLIC, anon`), gating all domain RLS policies and invite RPCs with `is_approved_user()`, restricting `upsert_bible_chapter_cache` to `service_role`, removing direct client `INSERT` on `challenge_checkins`, tightening `avatars` SELECT to `shares_challenge_with`, tightening strict UUID regex, and revoking direct client Storage `INSERT`/`UPDATE` in `supabase/migrations/20261202000003_rls_and_storage_hardening.sql`
- [X] T007 [P] Implement server-only `createAdminClient()` guarded by `import "server-only"` and runtime browser check in `src/lib/supabase/admin.ts`
- [X] T008 [P] Update database TypeScript definitions with `ApprovalStatus`, `AccountAccessRow`, and `PreapprovedEmailRow` in `src/lib/supabase/database.types.ts`
- [X] T009 [P] Add standardized error helpers (`apiError`, `rateLimitError`, `forbiddenError`, `notApprovedError`) preventing raw Postgres/Auth message leaks in `src/lib/api/responses.ts`
- [X] T010 [P] Implement PostgreSQL-backed `consumeRateLimit()` helper and client IP/user key derivation in `src/lib/security/rate-limit.ts`
- [X] T011 [P] Define `CURRENT_PRIVACY_POLICY_VERSION` and LGPD privacy contact metadata helpers in `src/lib/security/privacy.ts`
- [X] T012 Implement `getAccountAccess()`, `syncPlatformAdminFromEnv()`, `requireApprovedUser()`, and `requirePlatformAdmin()` guards in `src/lib/security/access.ts` (depends on T007, T008, T009)

**Checkpoint**: Fundação de banco, RLS, `service_role` server-only, rate limiting e guards de acesso prontos — User Stories podem avançar.

---

## Phase 3: User Story 1 - Integridade do Texto Bíblico Compartilhado e Anti-Fraude nos Check-ins (Priority: P1) 🎯 MVP

**Goal**: Bloquear envenenamento do cache compartilhado da Bíblia, impedir fraude em check-ins (duplicação, excesso de capítulos, datas retroativas, escopo/leitura forjada) e suportar edição de reflexão/versículo exclusivamente no mesmo dia civil.

**Independent Test**: Confirmar que `upsert_bible_chapter_cache` falha para usuários autenticados, que `POST /api/readings` deduplica capítulos e bloqueia > 30 capítulos únicos ou > 20 desafios-alvo, que `PATCH /api/checkins/[id]` atualiza reflexão/versículo apenas no mesmo dia civil e rejeita dias anteriores ou campos imutáveis.

### Tests for User Story 1

- [X] T013 [P] [US1] Add unit tests for chapter deduplication, 30-chapter/20-challenge caps, same-day check-in patch schema, and strict UUID validation in `src/tests/unit/security-validators.test.ts`

### Implementation for User Story 1

- [X] T014 [US1] Update `createReadingSchema` with automatic chapter deduplication, max 30 unique chapters (`data-model.md`: `reading_logs.chapters_json`, `reading_logs.chapters_count`), max 20 target challenges, strict `photoPath` ownership helper, and add `updateCheckinSameDaySchema` (`data-model.md`: `challenge_checkins.reflection`, `challenge_checkins.highlighted_verse_ref`, `challenge_checkins.highlighted_verse_text`) in `src/lib/domain/validators.ts`
- [X] T015 [US1] Migrate Bible chapter cache writes from client-scoped RPC to server-only `createAdminClient()` upsert in `src/lib/bible/service.ts`
- [X] T016 [US1] Harden `POST /api/readings` to require approved user, apply rate limiting, deduplicate chapters, enforce 30-chapter/20-challenge limits, verify `photoPath` belongs to `{challengeId}/{user.id}/...` (`data-model.md`: `challenge_checkins.photo_path`), insert check-ins via `createAdminClient()` after scope/date validation (`data-model.md`: `challenge_checkins.matched_chapters_json`, `challenge_checkins.matched_chapters_count`, `challenge_checkins.checkin_date`), clean up orphaned photos on failure, and suppress raw Postgres errors in `src/app/api/readings/route.ts`
- [X] T017 [US1] Implement `PATCH /api/checkins/[id]` allowing only the author to edit `reflection`, `highlightedVerseRef`, and `highlightedVerseText` strictly on the same civil day in the challenge timezone (`403 EDIT_WINDOW_EXPIRED` otherwise) in `src/app/api/checkins/[id]/route.ts`
- [X] T018 [US1] Add same-day "Editar reflexão" action and `ResponsiveModal` editor (visible only when `checkinDate === todayInChallengeTz` for own check-ins) in `src/components/challenge/FeedList.tsx` and pass `todayInChallengeTz` from `src/components/challenge/ChallengeDetailLayout.tsx`

**Checkpoint**: User Story 1 completa — cache bíblico blindado, check-ins anti-fraude e edição same-day funcionando e testáveis de forma independente.

---

## Phase 4: User Story 2 - Isolamento Estrito de Grupos Privados, Fotos e Interações Sociais (Priority: P1)

**Goal**: Garantir isolamento total entre desafios privados em avatares, fotos, feed, comentários e reações, eliminando falsos positivos `200 OK` em exclusões não autorizadas e parâmetros malformados.

**Independent Test**: Com dois usuários em desafios diferentes, validar bloqueio de acesso a avatar sem grupo em comum, erro `403/404` real em `DELETE` não autorizado de desafio/membro/comentário, validação de UUID e rejeição de feed por não-membro.

### Implementation for User Story 2

- [X] T019 [P] [US2] Harden `createSignedUrlsMap` with defensive path sanitization against traversal (`..`) and empty segments in `src/lib/supabase/storage.ts`
- [X] T020 [P] [US2] Harden `GET /api/challenges/[id]/feed` with UUID validation, explicit membership verification (`404`), finite `limit` bounds, and ISO `cursor` validation in `src/app/api/challenges/[id]/feed/route.ts`
- [X] T021 [P] [US2] Harden `GET /api/challenges/[id]/leaderboard` with UUID validation and `requireApprovedUser()` guard in `src/app/api/challenges/[id]/leaderboard/route.ts`
- [X] T022 [P] [US2] Harden `DELETE` and `PATCH` in `src/app/api/challenges/[id]/route.ts` to validate UUIDs, check affected rows via `.select("id")` (returning `403`/`404` when 0 rows deleted), and return `409 LAST_ADMIN_CANNOT_LEAVE` when blocked by the last-admin trigger
- [X] T023 [P] [US2] Harden `GET`, `POST`, and `DELETE` in `src/app/api/checkins/[id]/comments/route.ts` to validate UUIDs (`id`, `commentId`), verify deleted rows via `.select("id")` (`403`/`404` when 0 rows affected), apply rate limiting, and suppress raw Postgres errors
- [X] T024 [P] [US2] Harden `POST /api/checkins/[id]/reactions` to validate UUID `id`, require approved user, apply rate limiting, and suppress raw Postgres errors in `src/app/api/checkins/[id]/reactions/route.ts`

**Checkpoint**: User Story 2 completa — isolamento entre grupos, mídias e respostas explícitas de permissão totalmente verificáveis.

---

## Phase 5: User Story 3 - Controle de Acesso Híbrido: E-mails Pré-Autorizados e Aprovação Manual de Cadastros (Priority: P1)

**Goal**: Restringir o aplicativo a amigos escolhidos pelo proprietário por meio de e-mails pré-autorizados (aprovação automática) + fila de aprovação manual com bloqueio total para pendentes/bloqueados, tela genérica de convite e painel `/admin/aprovacoes`.

**Independent Test**: Cadastrar e-mail pré-autorizado (entra imediatamente), cadastrar desconhecido (trava em `/aguardando-aprovacao` e recebe `403` em todas as APIs), acessar `/invite/[code]` anônimo (tela genérica sem detalhes do desafio), e operar aprovar/bloquear/excluir definitivo/allowlist no painel `/admin/aprovacoes`.

### Implementation for User Story 3

- [X] T025 [P] [US3] Implement `GET /api/admin/users` listing users from `account_access` + `profiles.display_name` with `stalePending` (> 30 days) flag for platform admins in `src/app/api/admin/users/route.ts`
- [X] T026 [P] [US3] Implement `PATCH /api/admin/users/[id]` (approve/reject/block preserving challenge history, blocking self/admin targets) and `DELETE /api/admin/users/[id]` (permanently deleting `pending`/`rejected` auth user + cascade per `data-model.md`: `account_access.approval_status`, `account_access.is_platform_admin`) in `src/app/api/admin/users/[id]/route.ts`
- [X] T027 [P] [US3] Implement `GET` and `POST /api/admin/preapproved-emails` normalizing emails (`data-model.md`: `preapproved_emails.email`, `preapproved_emails.note`), supporting batch input (1–50), and reporting auto-approved pending accounts in `src/app/api/admin/preapproved-emails/route.ts`
- [X] T028 [P] [US3] Implement `DELETE /api/admin/preapproved-emails/[id]` with UUID validation and `404` when missing in `src/app/api/admin/preapproved-emails/[id]/route.ts`
- [X] T029 [P] [US3] Implement `POST /api/invites/join` wrapper with rate limiting, `requireApprovedUser()`, code format validation, and safe error mapping in `src/app/api/invites/join/route.ts`
- [X] T030 [US3] Enforce `approval_status` routing (`pending`/`rejected`/`blocked` → `/aguardando-aprovacao`), `syncPlatformAdminFromEnv()`, `/admin/*` protection, and public `/privacidade` allowance in `src/middleware.ts` and `src/app/(app)/layout.tsx`
- [X] T031 [US3] Create waiting/blocked status page `/aguardando-aprovacao` with "Verificar novamente", privacy contact link, and logout actions in `src/app/aguardando-aprovacao/page.tsx` and `src/app/aguardando-aprovacao/ApprovalStatusClient.tsx`
- [X] T032 [US3] Update `/invite/[code]` to show a generic invitation card without disclosing challenge title, description, dates, or member count for unauthenticated or non-approved users, and switch join button to `POST /api/invites/join` in `src/app/invite/[code]/page.tsx` and `src/app/invite/[code]/InviteJoinClient.tsx`
- [X] T033 [US3] Guard `/onboarding` so non-approved users are redirected to `/aguardando-aprovacao` in `src/app/(auth)/onboarding/page.tsx`
- [X] T034 [US3] Build mobile-first platform admin panel `/admin/aprovacoes` (tabs: Pendentes com alerta > 30 dias + Aprovar/Bloquear/Excluir definitivo, Pré-autorizados, Usuários) in `src/app/(app)/admin/aprovacoes/page.tsx` and `src/app/(app)/admin/aprovacoes/AdminApprovalsClient.tsx`
- [X] T035 [US3] Expose discrete "Aprovações" navigation shortcut exclusively when `isPlatformAdmin === true` in `src/app/(app)/perfil/page.tsx`, `src/app/(app)/perfil/ProfileFormClient.tsx`, and `src/components/layout/DesktopSidebar.tsx` (passing `isPlatformAdmin` via `src/components/layout/AppShell.tsx`)

**Checkpoint**: Todos os requisitos P1 (`US1`, `US2`, `US3`) completos — app blindado em integridade, isolamento e acesso exclusivo a amigos!

---

## Phase 6: User Story 4 - Proteção de Autenticação, Redirecionamentos e Governança de Desafios (Priority: P2)

**Goal**: Eliminar Open Redirect (`/\evil.com`), exigir senhas ≥ 8 caracteres com alteração segura de senha, eliminar enumeração de e-mail e vazamento de mensagens técnicas internas, e proteger a governança de desafios.

**Independent Test**: Testar `/login?next=/\evil.com` (redireciona para `/`), cadastro com senha < 8 chars (rejeitado), mensagens neutras sem menção a Supabase Auth, alteração de senha em `/perfil` exigindo senha atual, e bloqueio ao tentar remover último admin de desafio.

### Tests for User Story 4

- [X] T036 [P] [US4] Add unit tests for `sanitizeNextPath` (blocking `//`, `/\`, `\`, control chars, `@`, protocol schemes, while preserving `/invite/ABC12345`) and password/signup schemas in `src/tests/unit/security-validators.test.ts`

### Implementation for User Story 4

- [X] T037 [US4] Harden `sanitizeNextPath()` using strict relative path + `new URL(..., "https://semeia.local")` validation and add `signupSchema` (min 8 chars, `displayName`, `acceptPrivacy: z.literal(true)`) and `changePasswordSchema` in `src/lib/domain/validators.ts`, and reuse `sanitizeNextPath` in `src/middleware.ts` and `src/app/(auth)/auth/callback/route.ts`
- [X] T038 [US4] Implement `POST /api/auth/signup` with IP rate limiting, Zod validation, server-side `privacy_policy_version` + `privacy_accepted_at` stamping (`data-model.md`: `account_access.privacy_policy_version`, `account_access.privacy_accepted_at`), and anti-enumeration error handling in `src/app/api/auth/signup/route.ts`
- [X] T039 [P] [US4] Implement `POST /api/auth/change-password` with user rate limiting, current-password verification, and minimum 8-character policy in `src/app/api/auth/change-password/route.ts`
- [X] T040 [US4] Refactor `src/app/(auth)/login/page.tsx` to use `POST /api/auth/signup`, collect `displayName`, enforce `minLength={8}`, remove raw Supabase error leakage and internal config hints (`"desative 'Confirm email'..."`), and add conditional "Esqueci minha senha" flow gated by `NEXT_PUBLIC_PASSWORD_RECOVERY_ENABLED`
- [X] T041 [US4] Add "Segurança da conta" card (change password form calling `POST /api/auth/change-password`) and sanitize profile save error messages in `src/app/(app)/perfil/ProfileFormClient.tsx`
- [X] T042 [P] [US4] Harden `POST /api/challenges` to require approved user, apply rate limiting, and sanitize error responses in `src/app/api/challenges/route.ts`

**Checkpoint**: User Story 4 completa — redirecionamentos, autenticação, alteração de senha e governança de desafios blindados.

---

## Phase 7: User Story 5 - Prevenção de Abuso, Enumeração de Convites e Segurança no Envio de Imagens (Priority: P2)

**Goal**: Garantir códigos de convite criptograficamente imprevisíveis, allowlist estrita de traduções bíblicas, rate limiting nas rotas críticas e uploads de imagem exclusivamente server-side com validação de *magic bytes* e remoção de metadados EXIF/GPS.

**Independent Test**: Validar tradução inválida retornando `400`, arquivo `.txt` renomeado para `.jpg` retornando `400`, foto JPEG com GPS saindo limpa sem EXIF após upload, regeneração de convite usando CSPRNG e rajada de requisições retornando `429 RATE_LIMITED` com `Retry-After`.

### Tests for User Story 5

- [X] T043 [P] [US5] Add unit tests for magic-byte validation, disguised-file rejection, and confirmed EXIF/GPS metadata removal in `src/tests/unit/image-sanitizer.test.ts`
- [X] T044 [P] [US5] Add unit tests for strict `isAllowedTranslationCode()` allowlist rejection in `src/tests/unit/bible-adapter.test.ts`

### Implementation for User Story 5

- [X] T045 [P] [US5] Add `ALLOWED_TRANSLATION_CODES` and `isAllowedTranslationCode()` in `src/lib/bible/types.ts` and enforce allowlist + `requireApprovedUser()` + rate limiting in `src/app/api/bible/chapters/[translation]/[book]/[chapter]/route.ts`
- [X] T046 [P] [US5] Replace `Math.random()` with `crypto.randomInt()` (CSPRNG), validate UUID `id`, and apply rate limiting in `src/app/api/challenges/[id]/invite/regenerate/route.ts`
- [X] T047 [US5] Implement `validateImageMagicBytes()` and `sanitizeImageBuffer()` using `sharp` (`.rotate()` + clean WebP re-encode stripping 100% EXIF/GPS/XMP) in `src/lib/security/image-sanitizer.ts`
- [X] T048 [US5] Implement `POST /api/uploads/avatar` (approved user, rate limit, max 2 MB, `sanitizeImageBuffer`, server-derived `{userId}/avatar.webp` via `createAdminClient()`) in `src/app/api/uploads/avatar/route.ts` (depends on T047)
- [X] T049 [US5] Implement `POST /api/uploads/checkin-photo` (approved user, rate limit, active challenge membership check, max 5 MB, `sanitizeImageBuffer`, server-derived `{challengeId}/{userId}/{uuid}.webp` via `createAdminClient()`) in `src/app/api/uploads/checkin-photo/route.ts` (depends on T047)
- [X] T050 [US5] Migrate client uploads from direct Supabase Storage calls to `POST /api/uploads/checkin-photo` and `POST /api/uploads/avatar` in `src/components/checkin/CheckinPublishModal.tsx`, `src/app/(app)/perfil/ProfileFormClient.tsx`, and `src/app/(auth)/onboarding/page.tsx`

**Checkpoint**: User Story 5 completa — CSPRNG, allowlist de traduções, rate limiting e sanitização server-side de imagens sem EXIF/GPS operacionais.

---

## Phase 8: User Story 6 - Premissas de Privacidade e Conformidade Inicial com a LGPD (Priority: P2)

**Goal**: Garantir transparência sobre tratamento de dados pessoais e sensíveis (convicção religiosa — LGPD Art. 5º II e Art. 11), consentimento explícito obrigatório no cadastro e privacidade por padrão nos desafios.

**Independent Test**: Acessar `/privacidade` sem login e pelo Perfil, tentar cadastrar sem marcar checkbox de consentimento (bloqueado), verificar `privacy_policy_version` e `privacy_accepted_at` gravados em `account_access`, e confirmar que nenhuma tela/API de desafio expõe e-mail de terceiros.

### Implementation for User Story 6

- [X] T051 [P] [US6] Create public LGPD Privacy Policy page `/privacidade` detailing controller contact, sensitive religious-conviction data notice, group-only sharing, EXIF/GPS removal, retention/disposal (> 30d pending), zero third-party trackers, and Art. 18 rights in `src/app/privacidade/page.tsx`
- [X] T052 [US6] Add mandatory unchecked-by-default LGPD explicit consent checkbox (linking to `/privacidade`) to the signup form in `src/app/(auth)/login/page.tsx` and add a "Política de Privacidade (LGPD)" link in `src/app/(app)/perfil/ProfileFormClient.tsx`
- [X] T053 [US6] Audit and verify challenge pages and API responses (`src/app/(app)/desafios/[id]/page.tsx`, `src/app/(app)/desafios/[id]/configuracoes/page.tsx`, `src/app/api/challenges/[id]/feed/route.ts`, `src/app/api/challenges/[id]/leaderboard/route.ts`) to ensure only `display_name`, `avatar_path`, check-ins, and challenge interactions are returned (never `email` or consent metadata)

**Checkpoint**: User Story 6 completa — premissas essenciais de LGPD, consentimento auditável e minimização de dados verificáveis.

---

## Phase 9: User Story 7 - Blindagem de Navegação, Privacidade de Links e Higiene de Dependências (Priority: P3)

**Goal**: Aplicar cabeçalhos HTTP de segurança em todas as respostas (incluindo `Referrer-Policy: no-referrer` em `/invite/*`) e assegurar 0 vulnerabilidades High/Critical nas dependências de produção.

**Independent Test**: Inspecionar cabeçalhos HTTP em `/` e `/invite/TESTE123`, confirmar ausência de vazamento de segredos no bundle cliente e validar `npm audit --omit=dev` com 0 vulnerabilidades High/Critical.

### Implementation for User Story 7

- [X] T054 [US7] Configure `headers()` in `next.config.ts` with `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Permissions-Policy`, production `Strict-Transport-Security`, restrictive `Content-Security-Policy` scoped to `NEXT_PUBLIC_SUPABASE_URL`, default `Referrer-Policy: strict-origin-when-cross-origin`, and override `Referrer-Policy: no-referrer` on `/invite/:path*`
- [X] T055 [US7] Verify zero client bundle leakage of `SUPABASE_SERVICE_ROLE_KEY` / `PLATFORM_ADMIN_EMAILS` and zero high/critical production vulnerabilities via `npm run build` and `npm audit --omit=dev`

**Checkpoint**: User Story 7 completa — defesa em profundidade no navegador e higiene de dependências garantidas.

---

## Phase 10: Polish & Cross-Cutting Concerns

**Purpose**: Validação integrada, quality gates da Constituição e revisão final ponta a ponta segundo `quickstart.md`.

- [X] T056 Run full quality gates (`npm run lint`, `npm run typecheck`, `npm test`, `npm run build`) and fix any remaining warnings or strict TypeScript errors across `src/`
- [ ] T057 Verify additive SQL migrations apply cleanly from scratch (`supabase db reset` or SQL validation) and validate RLS isolation & triggers in `supabase/migrations/`
- [ ] T058 Execute end-to-end validation scenarios A–E from `specs/002-app-security-hardening/quickstart.md` (including mobile `390x844` and desktop `1280x800` visual checks in light/dark themes for `/aguardando-aprovacao`, `/admin/aprovacoes`, `/privacidade`, and `/login`)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Sem dependências — inicia imediatamente (`T001`–`T003`).
- **Foundational (Phase 2)**: Depende de Phase 1 — **BLOQUEIA** todas as User Stories (`T004`–`T012`).
  - Ordem interna obrigatória no banco: `T004 → T005 → T006`.
  - Utilitários paralelos: `T007`, `T008`, `T009`, `T010`, `T011` em paralelo → depois `T012`.
- **User Stories P1 (Phases 3, 4, 5)**: Todas dependem de Phase 2.
  - `US1` (Phase 3), `US2` (Phase 4) e `US3` (Phase 5) operam sobre arquivos amplamente distintos e podem avançar em paralelo ou em sequência `US1 → US2 → US3`.
- **User Stories P2 (Phases 6, 7, 8)**: Dependem de Phase 2.
  - `US4` (`T037`–`T040`) e `US6` (`T052`) tocam `src/app/(auth)/login/page.tsx` e `src/app/(app)/perfil/ProfileFormClient.tsx` — executar `T040`/`T041` antes de `T052` (ou integrar em sequência limpa).
  - `US5` (`T050`) também atualiza `ProfileFormClient.tsx` e `onboarding/page.tsx` — coordenar após `T033` e `T041`.
- **User Story P3 (Phase 9)**: Depende de Phase 1 (`T054` em `next.config.ts` é independente; `T055` valida o build completo).
- **Polish (Phase 10)**: Depende da conclusão de todas as User Stories desejadas.

### Parallel Opportunities

- **Setup**: `T002` e `T003` em paralelo com `T001`.
- **Foundational**: `T007`, `T008`, `T009`, `T010`, `T011` em paralelo após/junto com migrations `T004`–`T006`.
- **US2**: `T019`, `T020`, `T021`, `T022`, `T023`, `T024` são 100% paralelizáveis (6 arquivos distintos).
- **US3**: `T025`, `T026`, `T027`, `T028`, `T029` (5 Route Handlers independentes) em paralelo antes das páginas UI `T031`–`T035`.
- **US5**: `T043`, `T044`, `T045`, `T046` em paralelo enquanto `T047 → T048/T049 → T050` avança.

### Parallel Example: User Story 3 (Controle de Acesso Híbrido)

```bash
# Disparar em paralelo todos os endpoints administrativos e de convite seguro:
Task: "T025 [P] [US3] Implement GET /api/admin/users in src/app/api/admin/users/route.ts"
Task: "T026 [P] [US3] Implement PATCH/DELETE /api/admin/users/[id] in src/app/api/admin/users/[id]/route.ts"
Task: "T027 [P] [US3] Implement GET/POST /api/admin/preapproved-emails in src/app/api/admin/preapproved-emails/route.ts"
Task: "T028 [P] [US3] Implement DELETE /api/admin/preapproved-emails/[id] in src/app/api/admin/preapproved-emails/[id]/route.ts"
Task: "T029 [P] [US3] Implement POST /api/invites/join in src/app/api/invites/join/route.ts"
```

---

## Implementation Strategy

### MVP de Segurança Primeiro (Fases 1–5: P1 Completo)

1. Concluir **Phase 1 (Setup)** + **Phase 2 (Foundational)** — fecha todas as brechas críticas de banco/RLS/Storage na raiz.
2. Concluir **Phase 3 (US1)** — fecha cache poisoning e anti-cheat de check-ins + edição same-day.
3. Concluir **Phase 4 (US2)** — fecha isolamento de grupos/avatares e falsos `200` em `DELETE`.
4. Concluir **Phase 5 (US3)** — ativa controle híbrido de acesso (pré-autorizados + aprovação manual + convite genérico).
5. **STOP & VALIDATE**: Validar Cenários A, B e C de `quickstart.md`.

### Entrega Incremental Completa (Fases 6–10: P2 + P3 + Polish)

6. **Phase 6 (US4)** — Open Redirect, senha ≥ 8 + alteração de senha, erros limpos e governança.
7. **Phase 7 (US5)** — CSPRNG, allowlist de traduções, rate limiting e uploads server-side sem EXIF/GPS.
8. **Phase 8 (US6)** — `/privacidade`, consentimento LGPD versionado e auditoria de minimização.
9. **Phase 9 (US7)** — Headers HTTP em `next.config.ts` e auditoria `npm audit --omit=dev`.
10. **Phase 10 (Polish)** — Quality gates completos + validação visual mobile/desktop claro/escuro.
