---

description: "Actionable, dependency-ordered tasks for 003-tab-navigation-performance"
---

# Tasks: Otimização de Desempenho e Fluidez na Navegação entre Abas

**Input**: Design documents from `/specs/003-tab-navigation-performance/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/navigation-and-cache-contracts.md`, `quickstart.md`

**Tests**: Unit tests are included for the new security/cache primitives (`access-cookie`, `storage-url-cache`, `bible-client-cache`) per `plan.md` and Semeia Constitution Principle VI.

**Organization**: Tasks are grouped by user story (`US1`–`US4`) to enable independent implementation and testing of each increment.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: User story label (`[US1]`, `[US2]`, `[US3]`, `[US4]`) — used strictly in User Story phases
- Every task includes exact repository file paths

---

## Phase 1: Setup (Shared Configuration & Database Indexes)

**Purpose**: Enable Next.js 15 Client Router Cache window and add declarative database indexes for parallelized queries.

- [X] T001 Configure `experimental.staleTimes` (`dynamic: 45, static: 45`) in `next.config.ts` per `specs/003-tab-navigation-performance/contracts/navigation-and-cache-contracts.md`
- [X] T002 [P] Create declarative SQL migration adding `idx_checkins_user_date` and `idx_challenge_members_challenge_joined` (per `specs/003-tab-navigation-performance/data-model.md`) in `supabase/migrations/20261202000005_navigation_performance_indexes.sql`

---

## Phase 2: Foundational (Auth Deduplication, Signed Access Cookie & Storage Cache)

**Purpose**: Core server/security infrastructure that eliminates the auth/access waterfall across every tab and detail screen.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T003 [P] Implement HMAC-SHA256 WebCrypto signed cookie helper (`semeia_access_ctx`) enforcing `AccessContextCookiePayload.v`, `AccessContextCookiePayload.uid`, `AccessContextCookiePayload.st`, `AccessContextCookiePayload.adm`, and `AccessContextCookiePayload.exp` from `specs/003-tab-navigation-performance/data-model.md` in `src/lib/security/access-cookie.ts`
- [X] T004 [P] Optimize `getAccountAccess()` in `src/lib/security/access.ts` to query `account_access` with the user's RLS Supabase client first and invoke `syncPlatformAdminFromEnv()` only when the row is missing or admin promotion is required
- [X] T005 [P] Add short-TTL in-memory server cache enforcing `SignedUrlCacheEntry.key`, `SignedUrlCacheEntry.signedUrl`, and `SignedUrlCacheEntry.expiresAtMs` from `specs/003-tab-navigation-performance/data-model.md` plus `invalidateSignedUrlCache()` in `src/lib/supabase/storage.ts`
- [X] T006 Implement request-scoped `React.cache()` helpers `getRequestAuth()` and `getRequestProfile()` providing `RequestAuthContext.userId`, `RequestAuthContext.email`, `RequestAuthContext.approvalStatus`, `RequestAuthContext.isPlatformAdmin`, `RequestProfileSummary.id`, `RequestProfileSummary.display_name`, `RequestProfileSummary.avatar_path`, `RequestProfileSummary.preferred_translation`, `RequestProfileSummary.theme_preference`, and `RequestProfileSummary.onboarding_completed` per `specs/003-tab-navigation-performance/data-model.md` in `src/lib/server/request-context.ts` (depends on T003, T004)
- [X] T007 Update `src/middleware.ts` to verify JWT claims via `supabase.auth.getClaims()`, reuse valid `semeia_access_ctx` cookies for approved navigation, refresh the cookie on live `account_access` checks, and immediately clear the cookie when unauthenticated or on `uid` mismatch (depends on T003)
- [X] T008 Refactor `src/app/(app)/layout.tsx` to use deduplicated `getRequestAuth()` and `getRequestProfile()`, remove redundant `service_role` access lookups, and skip signed URL requests when `avatar_path` is null (depends on T005, T006)

**Checkpoint**: Foundation ready — auth/approval waterfall eliminated while preserving full RLS and API security. User story phases can now proceed.

---

## Phase 3: User Story 1 - Troca Instantânea e Feedback Visual Imediato nas Abas Principais (Priority: P1) 🎯 MVP

**Goal**: Deliver `< 100ms` visual response on every primary tab tap/click (`Início`, `Desafios`, `Bíblia`, `Perfil`, `Aprovações`), dedicated layout skeletons (`loading.tsx`), friendly network error recovery (`error.tsx`), and single-round parallelized/streamed tab data loading.

**Independent Test**: Navigate sequentially across `Início` → `Desafios` → `Bíblia` → `Perfil` on mobile (`390x844`) and desktop (`1280x800`) in Claro and Escuro themes, confirming instant active-tab highlight (`< 100ms`), faithful route skeletons during network delay, instant 66-book rendering on `Bíblia`, and `< 800ms` first-visit completion without redundant auth/access round-trips.

### Implementation for User Story 1

- [X] T009 [P] [US1] Create optimistic navigation provider enforcing `OptimisticNavState.pendingHref` and `OptimisticNavState.activeHref` from `specs/003-tab-navigation-performance/data-model.md` with rapid-click last-target resolution and idle prefetch warm-up in `src/components/layout/NavigationProvider.tsx`
- [X] T010 [P] [US1] Create Início tab layout skeleton matching header, 3-card stats grid, quick actions, active challenges, and history in `src/app/(app)/loading.tsx`
- [X] T011 [P] [US1] Create Desafios tab layout skeleton matching header, tabs bar, and challenge cards in `src/app/(app)/desafios/loading.tsx`
- [X] T012 [P] [US1] Create Bíblia tab layout skeleton matching header, continue-reading card, and book grid in `src/app/(app)/biblia/loading.tsx`
- [X] T013 [P] [US1] Create Perfil tab layout skeleton matching header, profile card, and security card in `src/app/(app)/perfil/loading.tsx`
- [X] T014 [P] [US1] Create Aprovações tab layout skeleton matching admin header, tabs, and user request cards in `src/app/(app)/admin/aprovacoes/loading.tsx`
- [X] T015 [P] [US1] Create friendly network/route error boundary with Portuguese retry action preserving `AppShell` navigation in `src/app/(app)/error.tsx`
- [X] T016 [US1] Integrate `NavigationProvider` in `src/components/layout/AppShell.tsx` and update `src/components/layout/BottomNav.tsx` and `src/components/layout/DesktopSidebar.tsx` to render instant optimistic active-tab state and trigger intent prefetch on touch/hover (depends on T009)
- [X] T017 [P] [US1] Refactor `src/app/(app)/page.tsx` to execute a single parallel batch using `getRequestAuth()`, `getRequestProfile()`, `HomeReadingLogProjection`, `HomeChallengeMemberProjection` (`challenges!inner`), and `HomeRecentCheckinProjection` filtered by `checkin_date >= yesterdayIso` per `specs/003-tab-navigation-performance/data-model.md`
- [X] T018 [P] [US1] Update `src/components/challenge/ChallengeCard.tsx`, `src/app/(app)/desafios/ChallengesListClient.tsx`, and `src/app/(app)/desafios/page.tsx` to fetch challenges in a single `challenge_members` + `challenges!inner` query returning lean `ChallengeSummaryItem` fields per `specs/003-tab-navigation-performance/data-model.md`
- [X] T019 [P] [US1] Refactor `src/app/(app)/biblia/page.tsx` to render the static 66-book catalog immediately and stream `BibleContinueContext` (per `specs/003-tab-navigation-performance/data-model.md`) inside a `<Suspense>` boundary with a dedicated card skeleton
- [X] T020 [P] [US1] Refactor `src/app/(app)/perfil/page.tsx` and `src/app/(app)/admin/aprovacoes/page.tsx` to use deduplicated `getRequestAuth()` / `getRequestProfile()`, skipping avatar URL signing when `avatar_path` is null while preserving live admin authorization on `/admin/aprovacoes`

**Checkpoint**: User Story 1 (MVP) is complete and independently testable — all primary tabs provide instant visual feedback, skeletons, and lean parallel/streamed loading.

---

## Phase 4: User Story 2 - Revisitando Abas com Rapidez e Atualização Imediata Após Ações do Usuário (Priority: P1)

**Goal**: Ensure revisited tabs within the 45-second `staleTimes` window render in `< 300ms` AND every user write action immediately invalidates affected cached views so zero stale data appears on subsequent tab switches.

**Independent Test**: Visit all primary tabs, alternate rapidly (`Início` ↔ `Desafios` ↔ `Bíblia` ↔ `Perfil`) confirming `< 300ms` revisits, then perform each write action (publish reading/check-in, update profile name/avatar/translation/theme, create/join/leave/delete challenge, edit check-in, react/comment, approve/block user) and confirm updated values appear immediately upon switching tabs without manual reload.

### Implementation for User Story 2

- [X] T021 [P] [US2] Add `revalidatePath` invalidation calls for affected routes in `src/app/api/readings/route.ts`, `src/app/api/challenges/route.ts`, `src/app/api/challenges/[id]/route.ts`, and `src/app/api/invites/join/route.ts` per `specs/003-tab-navigation-performance/contracts/navigation-and-cache-contracts.md`
- [X] T022 [P] [US2] Add `revalidatePath("/admin/aprovacoes")` in `src/app/api/admin/users/[id]/route.ts` and `src/app/api/admin/preapproved-emails/route.ts`, and call `invalidateSignedUrlCache("avatars", path)` after avatar upload in `src/app/api/uploads/avatar/route.ts`
- [X] T023 [P] [US2] Add `router.refresh()` invalidation on theme changes in `src/app/(app)/perfil/ProfileFormClient.tsx` and after all user/preapproved-email mutations in `src/app/(app)/admin/aprovacoes/AdminApprovalsClient.tsx`
- [X] T024 [P] [US2] Add non-blocking `router.refresh()` invalidation after reflection edits and reaction toggles in `src/components/challenge/FeedList.tsx` (syncing state when `initialItems` updates) and after comment creation/deletion in `src/components/challenge/CommentsModal.tsx`

**Checkpoint**: User Stories 1 and 2 work together cleanly — fast revisits within 45s AND 100% immediate freshness after every user action.

---

## Phase 5: User Story 3 - Abertura Ágil de Detalhes de Desafios, Sub-Abas e Capítulos Bíblicos (Priority: P2)

**Goal**: Eliminate sequential waterfalls on Challenge Detail (`5 → 2` parallel batches), add layout skeletons for detail and Bible chapter routes, and accelerate consecutive chapter reading with a session-scoped client LRU cache behind `/api/bible/chapters/...`.

**Independent Test**: Open an active challenge with multiple members, check-ins, reactions, comments, and photos from `Desafios` or `Início`, verify immediate skeleton and `< 1.2s` render; switch internal tabs (`Ativos`/`Em breve`/`Encerrados`, `Feed`/`Ranking`/`Regras`) in `< 100ms`; open a Bible chapter and click `Próximo` → `Anterior` verifying instant cached transitions while keeping all chapter requests routed through `/api/bible/chapters/...`.

### Implementation for User Story 3

- [X] T025 [P] [US3] Create detail route layout skeletons in `src/app/(app)/desafios/[id]/loading.tsx` (banner + stats + mobile tabs / desktop 2-column skeleton) and `src/app/(app)/biblia/[book]/[chapter]/loading.tsx` (reader toolbar + chapter title + verse skeletons)
- [X] T026 [P] [US3] Refactor `src/app/(app)/desafios/[id]/page.tsx` from 5 sequential round-trips down to 2 parallel `Promise.all` batches (Batch 1: `challenges`, `getRequestProfile()`, `challenge_members`, `feedRows`, minimal `allCheckins`; Batch 2: `checkin_reactions`, `checkin_comments`, avatar signed URLs, and photo signed URLs together)
- [X] T027 [P] [US3] Implement session-scoped client LRU Bible chapter cache enforcing `BibleChapterCacheEntry.key`, `BibleChapterCacheEntry.verses`, and `BibleChapterCacheEntry.cachedAtMs` from `specs/003-tab-navigation-performance/data-model.md` with in-flight deduplication, `prefetchBibleChapter()`, and `clearBibleChapterMemoryCache()` in `src/lib/bible/client-cache.ts`
- [X] T028 [US3] Integrate `client-cache.ts` in `src/components/bible/BibleReader.tsx` for instant cached chapter reads and background `adjacent.next` prefetch via `/api/bible/chapters/[translation]/[book]/[chapter]`, and update `src/app/(app)/biblia/[book]/[chapter]/page.tsx` to use deduplicated `getRequestAuth()` / `getRequestProfile()` (depends on T027)

**Checkpoint**: User Story 3 is complete — Challenge Detail opening, sub-tab switching, and chapter-to-chapter Bible reading are fast and fluid.

---

## Phase 6: User Story 4 - Segurança, Privacidade e Consistência Preservadas nas Otimizações (Priority: P2)

**Goal**: Guarantee deterministic server-side and client-side session cleanup on logout (zero cross-account leakage) and verify via automated unit tests all security invariants of the signed access cookie, signed URL cache, and Bible memory cache.

**Independent Test**: Navigate all tabs and Bible chapters as Account A, log out, log in as Account B in the same browser and verify zero residual data from Account A; block Account B from admin panel and verify immediate denial on API actions plus navigation redirect within `<= 60s`; run `npm run test` confirming all new security/cache unit tests pass.

### Implementation & Tests for User Story 4

- [X] T029 [P] [US4] Implement `POST /api/auth/logout` route handler to run server-side `supabase.auth.signOut()` and expire `semeia_access_ctx` (`Max-Age=0`) per `specs/003-tab-navigation-performance/contracts/navigation-and-cache-contracts.md` in `src/app/api/auth/logout/route.ts`
- [X] T030 [US4] Update logout flows in `src/app/(app)/perfil/ProfileFormClient.tsx` and `src/app/aguardando-aprovacao/ApprovalStatusClient.tsx` to call `POST /api/auth/logout`, `supabase.auth.signOut()`, `clearBibleChapterMemoryCache()`, and hard navigation via `window.location.assign("/login")` (depends on T027, T029)
- [X] T031 [P] [US4] Create unit tests verifying HMAC signing, tamper rejection, expiration (`<= 45s`), `uid` mismatch, and non-approved status rejection for `AccessContextCookiePayload` in `src/tests/unit/access-cookie.test.ts`
- [X] T032 [P] [US4] Create unit tests verifying TTL expiry, path deduplication, `invalidateSignedUrlCache()`, and empty-path short-circuiting for `SignedUrlCacheEntry` in `src/tests/unit/storage-url-cache.test.ts`
- [X] T033 [P] [US4] Create unit tests verifying LRU eviction (30 chapters), TTL expiry, in-flight deduplication, and `clearBibleChapterMemoryCache()` reset for `BibleChapterCacheEntry` in `src/tests/unit/bible-client-cache.test.ts`

**Checkpoint**: User Story 4 is complete — logout wipes all cookies, Router Cache, and in-memory caches; security/cache primitives are unit-tested.

---

## Phase 7: Polish & Cross-Cutting Verification

**Purpose**: Final automated quality gates and end-to-end validation across mobile/desktop viewports and Claro/Escuro themes.

- [X] T034 Run `npm run lint`, `npm run typecheck`, `npm run test`, and `npm run build` from repository root and resolve any warnings or errors across all modified files in `src/` and `next.config.ts`
- [X] T035 Execute end-to-end verification scenarios (`Cenários A–F`, mobile `390x844` + desktop, Claro + Escuro themes) documented in `specs/003-tab-navigation-performance/quickstart.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: No dependencies — start immediately (`T001`, `T002` in parallel).
- **Phase 2 (Foundational)**: Depends on Phase 1 (`T003`, `T004`, `T005` run in parallel; then `T006` and `T007`; then `T008`) — **BLOCKS all User Stories**.
- **Phase 3 (US1 — P1 MVP)**: Starts right after Phase 2 completion.
- **Phase 4 (US2 — P1)**: Starts right after Phase 2 completion (can run in parallel with US1, except `ProfileFormClient.tsx` also touched in US4 `T030`).
- **Phase 5 (US3 — P2)**: Starts right after Phase 2 completion (independent of US1/US2).
- **Phase 6 (US4 — P2)**: `T029`, `T031`, `T032` can start right after Phase 2; `T030` and `T033` depend on `T027` (and `T030` touches `ProfileFormClient.tsx` after `T023`).
- **Phase 7 (Polish)**: Depends on Phases 3–6 completion.

### Parallel Opportunities

- **Setup**: `T001` and `T002` touch distinct files (`next.config.ts`, `supabase/migrations/...`).
- **Foundational**: `T003`, `T004`, and `T005` run in parallel (`access-cookie.ts`, `access.ts`, `storage.ts`); `T006` and `T007` run in parallel once `T003`/`T004` complete.
- **US1**: `T009`–`T015` (provider + 5 skeletons + error boundary) and `T017`–`T020` (4 independent tab pages) can all run in parallel!
- **US2**: All 4 tasks (`T021`–`T024`) touch completely distinct route/component files and run in parallel.
- **US3**: `T025`, `T026`, and `T027` run in parallel before `T028`.
- **US4**: `T029`, `T031`, `T032`, and `T033` run in parallel; `T030` runs after `T023`, `T027`, and `T029`.

---

## Parallel Example: User Story 1 (MVP)

```bash
# Batch 1 — Launch navigation provider, all 5 primary skeletons, error boundary, and tab query optimizations in parallel:
Task: "T009 [P] [US1] Create NavigationProvider in src/components/layout/NavigationProvider.tsx"
Task: "T010 [P] [US1] Create Início skeleton in src/app/(app)/loading.tsx"
Task: "T011 [P] [US1] Create Desafios skeleton in src/app/(app)/desafios/loading.tsx"
Task: "T012 [P] [US1] Create Bíblia skeleton in src/app/(app)/biblia/loading.tsx"
Task: "T013 [P] [US1] Create Perfil skeleton in src/app/(app)/perfil/loading.tsx"
Task: "T014 [P] [US1] Create Aprovações skeleton in src/app/(app)/admin/aprovacoes/loading.tsx"
Task: "T015 [P] [US1] Create friendly error boundary in src/app/(app)/error.tsx"
Task: "T017 [P] [US1] Optimize Início page in src/app/(app)/page.tsx"
Task: "T018 [P] [US1] Optimize Desafios page and ChallengeCard in src/app/(app)/desafios/page.tsx"
Task: "T019 [P] [US1] Add Suspense streaming to Bíblia page in src/app/(app)/biblia/page.tsx"
Task: "T020 [P] [US1] Deduplicate auth/profile in Perfil and Aprovações pages"

# Batch 2 — Wire NavigationProvider into AppShell, BottomNav, and DesktopSidebar:
Task: "T016 [US1] Wire NavigationProvider into AppShell, BottomNav, and DesktopSidebar"
```

---

## Implementation Strategy

### MVP First (Phase 1 + Phase 2 + User Story 1)

1. Complete **Phase 1 (Setup)** (`T001`–`T002`) and **Phase 2 (Foundational)** (`T003`–`T008`).
2. Complete **Phase 3 (User Story 1)** (`T009`–`T020`).
3. **STOP & VALIDATE**: Verify instant visual tab feedback (`< 100ms`), route skeletons, 66-book immediate display on `Bíblia`, and reduced DB/Auth round-trips across all 5 primary tabs.

### Incremental Delivery

1. **Increment 1 (MVP)**: Setup + Foundational + US1 (`T001`–`T020`) → Primary tab switching becomes immediately responsive and fast.
2. **Increment 2 (Revisits & Mutation Freshness)**: Add US2 (`T021`–`T024`) → Revisit speed `< 300ms` with guaranteed invalidation after every user action.
3. **Increment 3 (Detail & Bible Reader)**: Add US3 (`T025`–`T028`) → Fast Challenge Detail opening and instant consecutive Bible chapters.
4. **Increment 4 (Security Hardening & Tests)**: Add US4 (`T029`–`T033`) + Polish (`T034`–`T035`) → Clean logout wipe, verified security unit tests, and full production build verification.
