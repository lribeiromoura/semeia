---
description: "Lista de tarefas executáveis para implementação do Semeia MVP (alinhada ao shadcn/ui 2026 Base UI base-maia)"
---

# Tasks: Semeia MVP — Desafios Sociais de Leitura Bíblica

**Input**: Design documents from `/specs/001-semeia-mvp/`  
**Prerequisites**: `plan.md` (required), `spec.md` (required), `research.md`, `data-model.md`, `contracts/api-contracts.md`, `contracts/ui-design-system.md`, `quickstart.md`

**Tests**: Testes unitários obrigatórios para o núcleo de regras de domínio (Princípio VI da Constituição: `scoring`, `streaks`, `scope-matcher`, `bible-adapter`).

**Organization**: Tarefas agrupadas por User Story (`US1`..`US6`) em ordem de prioridade (`P1` → `P2` → `P3`) para entregas incrementais, independentemente testáveis e rastreáveis.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Pode ser executado em paralelo (arquivos distintos, sem dependência bloqueante)
- **[Story]**: User Story correspondente (`US1`..`US6`)
- Todos os caminhos são relativos à raiz do repositório (`semeia/`)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Inicialização do projeto Next.js 15 + React 19 + Tailwind CSS v4 (OKLCH) + shadcn/ui 2026 (`base-maia` / Base UI) + Vitest + Supabase CLI

- [X] T001 Inicializar projeto Next.js 15 (App Router, React 19, TypeScript `strict: true`, Tailwind CSS v4, ESLint) na raiz do repositório (`package.json`, `next.config.ts`, `tsconfig.json`, `src/app/globals.css`)
- [X] T002 [P] Instalar dependências base (`@supabase/supabase-js`, `@supabase/ssr`, `@base-ui/react`, `lucide-react`, `sonner`, `next-themes`, `zod`, `date-fns`, `@date-fns/tz`, `vitest`) e configurar scripts `typecheck`, `lint`, `test` em `package.json` e `vitest.config.ts`
- [X] T003 [P] Configurar `components.json` (`style: "base-maia"`, Tailwind v4 CSS-first, Lucide, RSC) e instalar componentes shadcn/ui 2026 (`button`, `button-group`, `badge`, `avatar`, `separator`, `hitbox`, `field`, `input`, `input-group`, `textarea`, `label`, `select`, `checkbox`, `switch`, `radio-group`, `drawer`, `dialog`, `sonner`, `alert`, `spinner`, `skeleton`, `empty`, `card`, `item`, `tabs`, `progress`, `dropdown-menu`, `scroll-area`) em `src/components/ui/` conforme `contracts/ui-design-system.md`
- [X] T004 [P] Definir tokens semânticos OKLCH da paleta Orgânica Editorial ("Semeia" — papel quente claro, carvão aconchegante escuro, primária verde-oliva, acento âmbar `--streak`, `--radius: 0.875rem`, `body { position: relative; }` e utilitários de `safe-area`) em `src/app/globals.css` conforme `contracts/ui-design-system.md`
- [X] T005 [P] Criar `.env.example`, `.gitignore` atualizado (incluindo `.env.local` e artefatos locais) e `supabase/config.toml` para Supabase Local

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Schema PostgreSQL versionado com RLS rigoroso e Storage, clientes Supabase SSR, catálogo bíblico, validadores Zod, Root Layout (`Plus Jakarta Sans` + `Lora`) e `ResponsiveModal` (Base UI `Drawer`/`Dialog`)

**⚠️ CRITICAL**: Nenhuma User Story deve iniciar antes da conclusão desta fase.

- [X] T006 Criar migration `supabase/migrations/20261201000001_profiles_and_catalog.sql` definindo enums (`challenge_type`, `scoring_mode`, `member_role`, `reading_source`, `reaction_type`), trigger `on_auth_user_created` e tabelas com todas as restrições canônicas de `data-model.md`: `profiles` (`profiles.id`, `profiles.display_name`, `profiles.avatar_path`, `profiles.preferred_translation`, `profiles.theme_preference`, `profiles.onboarding_completed`, `profiles.created_at`, `profiles.updated_at`), `reading_plan_templates` (`reading_plan_templates.id`, `reading_plan_templates.slug`, `reading_plan_templates.title`, `reading_plan_templates.description`, `reading_plan_templates.category`, `reading_plan_templates.total_days`, `reading_plan_templates.total_chapters`), `reading_plan_days` (`reading_plan_days.id`, `reading_plan_days.plan_id`, `reading_plan_days.day_number`, `reading_plan_days.label`, `reading_plan_days.references_json`) e `bible_chapter_cache` (`bible_chapter_cache.provider`, `bible_chapter_cache.translation_code`, `bible_chapter_cache.book_number`, `bible_chapter_cache.chapter_number`, `bible_chapter_cache.verses_json`, `bible_chapter_cache.fetched_at`)
- [X] T007 Criar migration `supabase/migrations/20261201000002_challenges_and_members.sql` definindo função geradora de convite, trigger de criador como `admin` e tabelas com as restrições canônicas de `data-model.md`: `challenges` (`challenges.id`, `challenges.created_by`, `challenges.title`, `challenges.description`, `challenges.challenge_type`, `challenges.scope_config`, `challenges.reading_plan_id`, `challenges.scoring_mode`, `challenges.scoring_config`, `challenges.daily_min_chapters`, `challenges.collective_goal_chapters`, `challenges.start_date`, `challenges.end_date`, `challenges.timezone`, `challenges.invite_code`, `challenges.created_at`, `challenges.updated_at`) e `challenge_members` (`challenge_members.challenge_id`, `challenge_members.user_id`, `challenge_members.role`, `challenge_members.joined_at`)
- [X] T008 Criar migration `supabase/migrations/20261201000003_readings_checkins_social.sql` definindo índices de feed/ranking e tabelas com as restrições canônicas de `data-model.md`: `reading_logs` (`reading_logs.id`, `reading_logs.user_id`, `reading_logs.chapters_json`, `reading_logs.chapters_count`, `reading_logs.translation_code`, `reading_logs.source`, `reading_logs.created_at`), `challenge_checkins` (`challenge_checkins.id`, `challenge_checkins.challenge_id`, `challenge_checkins.user_id`, `challenge_checkins.reading_log_id`, `challenge_checkins.checkin_date`, `challenge_checkins.matched_chapters_json`, `challenge_checkins.matched_chapters_count`, `challenge_checkins.highlighted_verse_ref`, `challenge_checkins.highlighted_verse_text`, `challenge_checkins.reflection`, `challenge_checkins.photo_path`, `challenge_checkins.created_at`), `checkin_reactions` (`checkin_reactions.id`, `checkin_reactions.checkin_id`, `checkin_reactions.challenge_id`, `checkin_reactions.user_id`, `checkin_reactions.reaction_type`, `checkin_reactions.created_at`) e `checkin_comments` (`checkin_comments.id`, `checkin_comments.checkin_id`, `checkin_comments.challenge_id`, `checkin_comments.user_id`, `checkin_comments.content`, `checkin_comments.created_at`)
- [X] T009 Criar migration `supabase/migrations/20261201000004_rls_and_rpc_functions.sql` com `is_challenge_member`, `is_challenge_admin` (`SECURITY DEFINER` com `SET search_path = public`), matriz completa de políticas RLS (`data-model.md` Seção 4) e RPCs `get_challenge_preview_by_invite` e `join_challenge_by_invite` (`contracts/api-contracts.md`)
- [X] T010 Criar migration `supabase/migrations/20261201000005_storage_buckets.sql` configurando buckets `checkin-photos` e `avatars` com limites de tamanho, MIME types e políticas RLS de Storage conforme `data-model.md` Seção 5
- [X] T011 [P] Criar catálogo canônico dos 66 livros em PT-BR (`src/lib/bible/catalog.ts`) e os 4 planos curados iniciais (`src/lib/bible/plans.ts` + `supabase/seed.sql` populando `reading_plan_templates` e `reading_plan_days`)
- [X] T012 [P] Implementar clientes Supabase SSR/Browser (`src/lib/supabase/client.ts`, `src/lib/supabase/server.ts`, `src/lib/supabase/database.types.ts`) e middleware de refresh de sessão (`src/middleware.ts`)
- [X] T013 [P] Implementar helpers de fuso horário estrito (`src/lib/domain/timezone.ts`) e schemas Zod compartilhados (`src/lib/domain/validators.ts`) validando campos restritos de `data-model.md` (`profiles.display_name`, `profiles.theme_preference`, `challenges.title`, `challenges.description`, `challenges.challenge_type`, `challenges.scope_config`, `challenges.scoring_mode`, `challenges.scoring_config`, `challenges.daily_min_chapters`, `challenges.collective_goal_chapters`, `challenges.start_date`, `challenges.end_date`, `reading_logs.chapters_json`, `reading_logs.source`, `challenge_checkins.reflection`, `checkin_reactions.reaction_type`, `checkin_comments.content`)
- [X] T014 [P] Configurar Root Layout em `src/app/layout.tsx` com `lang="pt-BR"`, fontes `next/font/google` (`Plus Jakarta Sans` em `--font-sans` e `Lora` em `--font-serif`), `ThemeProvider` (`next-themes`), `Sonner` `Toaster` e metadados mobile/Apple Web App conforme `contracts/ui-design-system.md`
- [X] T015 [P] Implementar hook `src/hooks/use-media-query.ts` e componente `src/components/ui/responsive-modal.tsx` combinando `Drawer` Base UI (`< 768px`, arraste vertical + `safe-area`) e `Dialog` Base UI (`>= 768px`) usando prop `render` conforme `contracts/ui-design-system.md`

**Checkpoint**: Banco versionado com RLS/Storage, catálogo bíblico, validadores Zod e fundação visual `base-maia` OKLCH + `ResponsiveModal` prontos.

---

## Phase 3: User Story 1 - Autenticação via Magic Link, Perfil e Entrada por Convite (Priority: P1) 🎯 MVP

**Goal**: Permitir login exclusivo e sem atrito via Magic Link preservando redirecionamento para `/invite/[code]`, onboarding rápido de perfil/tradução PT-BR e entrada em grupos privados.

**Independent Test**: Acessar `/invite/[code]` sem sessão, solicitar Magic Link, abrir e-mail no Mailpit, concluir onboarding (`nome` + tradução `NVI`), confirmar entrada no desafio e alterar tradução/tema em `/perfil`.

- [X] T016 [US1] Implementar tela de login exclusiva via Magic Link em `src/app/(auth)/login/page.tsx` usando componentes `base-maia` (`Card`, `Field`, `Input`, `Button`) preservando `?next=` com feedback de envio e reenvio via `Sonner`
- [X] T017 [US1] Implementar Route Handler de callback PKCE em `src/app/(auth)/auth/callback/route.ts` validando redirect relativo seguro (`next`) e redirecionando primeiro acesso conforme `profiles.onboarding_completed` (`data-model.md`) para `/onboarding`
- [X] T018 [US1] Implementar tela de onboarding de primeiro acesso em `src/app/(auth)/onboarding/page.tsx` atualizando `profiles.display_name`, `profiles.avatar_path`, `profiles.preferred_translation` e `profiles.onboarding_completed` (`data-model.md`)
- [X] T019 [US1] Implementar página pública/autenticada de convite em `src/app/invite/[code]/page.tsx` consumindo RPCs `get_challenge_preview_by_invite` e `join_challenge_by_invite` (`contracts/api-contracts.md`)
- [X] T020 [P] [US1] Implementar página de Perfil e Preferências em `src/app/(app)/perfil/page.tsx` permitindo editar `profiles.display_name`, upload no bucket `avatars` (`profiles.avatar_path`), `profiles.preferred_translation`, `profiles.theme_preference` (`data-model.md`) e logout

**Checkpoint**: Fluxo completo de autenticação Magic Link + onboarding + convite + perfil operacional e testável de forma independente.

---

## Phase 4: User Story 2 - Criação e Gestão de Desafios Privados com 6 Modalidades (Priority: P1) 🎯 MVP

**Goal**: Permitir criar desafios privados nas 6 modalidades com 3 regras de pontuação, gerar link/código de convite compartilhável e administrar o grupo.

**Independent Test**: Criar um desafio de cada uma das 6 modalidades, validar cálculo de escopo via testes unitários, compartilhar o link/código de convite, entrar com um 2º usuário e regenerar o código como admin.

### Tests for User Story 2 ⚠️

> **NOTE: Escreva estes testes PRIMEIRO e garanta que falhem antes da implementação**

- [X] T021 [P] [US2] Escrever testes unitários do motor de escopo das 6 modalidades (compatibilidade de capítulo, total do escopo, `% concluído` com capítulos únicos e próximo capítulo sugerido) em `src/tests/unit/scope-matcher.test.ts`

### Implementation for User Story 2

- [X] T022 [US2] Implementar motor puro `src/lib/domain/scope-matcher.ts` para todas as 6 modalidades alinhado a `challenges.challenge_type`, `challenges.scope_config` e `challenges.reading_plan_id` (`data-model.md`)
- [X] T023 [US2] Implementar `GET/POST /api/challenges` em `src/app/api/challenges/route.ts` validando todas as restrições de `challenges` (`data-model.md`) conforme `contracts/api-contracts.md`
- [X] T024 [P] [US2] Implementar `POST /api/challenges/[id]/invite/regenerate` em `src/app/api/challenges/[id]/invite/regenerate/route.ts` restrito a `challenge_members.role = 'admin'` regenerando `challenges.invite_code` (`data-model.md`)
- [X] T025 [US2] Construir wizard mobile-first de criação de desafio (`src/components/challenge/CreateChallengeWizard.tsx` e `src/app/(app)/desafios/novo/page.tsx`) usando `Field`, `RadioGroup`, `Select` e `Switch` (`base-maia`) cobrindo as 6 modalidades, seleção de livros/capítulos/planos, meta coletiva e 3 regras de pontuação
- [X] T026 [P] [US2] Construir listagem de desafios (`src/app/(app)/desafios/page.tsx` e `src/components/challenge/ChallengeCard.tsx`) com `Tabs` (Ativos / Futuros / Encerrados), estado `Empty` e entrada por código curto via `ResponsiveModal`
- [X] T027 [US2] Implementar página de configurações do desafio (`src/app/(app)/desafios/[id]/configuracoes/page.tsx`) e modal de compartilhamento de convite via `ResponsiveModal` (editar `challenges.title`/`challenges.description`, copiar/regenerar `challenges.invite_code`, remover membros ou sair do grupo)

**Checkpoint**: Criação, listagem, convite e administração das 6 modalidades de desafio totalmente funcionais.

---

## Phase 5: User Story 3 - Leitor da Bíblia Integrado via Endpoint + Check-in Flexível Multi-Desafio (Priority: P1) 🎯 MVP

**Goal**: Entregar o leitor bíblico editorial (`Lora` + `A-`/`A+` + barra flutuante de destaque) consumindo a API externa atrás de Adapter + cache e o fluxo de check-in flexível (no app ou Bíblia física) com publicação multi-desafio em até 3 toques.

**Independent Test**: Abrir `João 3` em `NVI` via `/api/bible/...`, ajustar `A-`/`A+`, destacar `João 3:16` pela barra flutuante, concluir leitura, publicar em 2 desafios compatíveis via `ResponsiveModal` com foto opcional e repetir o fluxo pelo atalho de leitura física.

### Tests for User Story 3 ⚠️

> **NOTE: Escreva estes testes PRIMEIRO e garanta que falhem antes da implementação**

- [X] T028 [P] [US3] Escrever testes unitários do sanitizador HTML e `BollsLifeProvider` (com mocks HTTP, erro de tradução indisponível e fallback) em `src/tests/unit/bible-adapter.test.ts`

### Implementation for User Story 3

- [X] T029 [P] [US3] Criar contratos de tipo da camada bíblica (`src/lib/bible/types.ts`) e sanitizador seguro de HTML dos versículos (`src/lib/bible/sanitizer.ts`)
- [X] T030 [US3] Implementar `BollsLifeProvider` (`src/lib/bible/providers/bolls-life.ts`), fallback configurável (`src/lib/bible/providers/fallback.ts`) e serviço orquestrador com cache em `bible_chapter_cache` (`bible_chapter_cache.provider`, `bible_chapter_cache.translation_code`, `bible_chapter_cache.book_number`, `bible_chapter_cache.chapter_number`, `bible_chapter_cache.verses_json` conforme `data-model.md`) em `src/lib/bible/service.ts`
- [X] T031 [US3] Implementar Route Handlers `src/app/api/bible/translations/route.ts` e `src/app/api/bible/chapters/[translation]/[book]/[chapter]/route.ts` conforme `contracts/api-contracts.md`
- [X] T032 [US3] Implementar `POST /api/readings` em `src/app/api/readings/route.ts` persistindo `reading_logs` (`reading_logs.chapters_json`, `reading_logs.chapters_count`, `reading_logs.translation_code`, `reading_logs.source`) e `challenge_checkins` (`challenge_checkins.checkin_date` estrito no fuso do desafio, `challenge_checkins.matched_chapters_json`, `challenge_checkins.matched_chapters_count`, `challenge_checkins.highlighted_verse_ref`, `challenge_checkins.highlighted_verse_text`, `challenge_checkins.reflection`, `challenge_checkins.photo_path` conforme `data-model.md` e `contracts/api-contracts.md`)
- [X] T033 [P] [US3] Implementar hook `src/hooks/use-reader-preferences.ts` persistindo escala de fonte `A-`/`A+` (`semeia:reader-font-scale`: `sm|md|lg|xl`) em `localStorage` conforme `contracts/ui-design-system.md`
- [X] T034 [US3] Construir seletor de livros/capítulos (`src/components/bible/BookPickerModal.tsx` via `ResponsiveModal` e `src/app/(app)/biblia/page.tsx`) e leitor bíblico editorial (`src/components/bible/BibleReader.tsx`, `src/components/bible/VerseFloatingBar.tsx` e `src/app/(app)/biblia/[book]/[chapter]/page.tsx`) com fonte `Lora` (`max-w-[65ch]`), números de versículo discretos, controles `A-`/`A+`, botões prev/next com `Hitbox`, troca de tradução, barra flutuante ("Anexar ao check-in" / "Copiar" / "Limpar") e fallback amigável em erro de API conforme `contracts/ui-design-system.md`
- [X] T035 [US3] Construir uploader de foto com validação/preview (`src/components/checkin/PhotoUploader.tsx` respeitando restrições do bucket `checkin-photos` em `data-model.md`) e fluxo de publicação multi-desafio (`src/components/checkin/CheckinPublishModal.tsx` via `ResponsiveModal`) com desafios compatíveis pré-selecionados, card de versículo em `Lora`, campo de reflexão (`challenge_checkins.reflection` conforme `data-model.md`) e upload opcional
- [X] T036 [P] [US3] Construir fluxo de registro rápido e leitura física (`src/components/checkin/QuickCheckinModal.tsx` e `src/components/checkin/PhysicalReadingForm.tsx` via `ResponsiveModal`) acionável pelo botão central `+`, CTA desktop ou fallback do leitor (`reading_logs.source = 'physical'`)

**Checkpoint**: Ciclo central do Semeia (Ler na Bíblia editorial ou física → Publicar Check-in Multi-Desafio em até 3 toques) 100% funcional.

---

## Phase 6: User Story 4 - Ranking Ao Vivo, Streak Estrito, Progresso e Medalhas (Priority: P2)

**Goal**: Calcular e exibir ranking determinístico para as 3 regras de pontuação, ofensiva estrita diária, progresso percentual do escopo, barra coletiva e medalhas de constância, com painel lateral contextual no desktop.

**Independent Test**: Validar via testes unitários e UI os cálculos de `active_days`, `chapters_read` e `bonus_points` (teto diário + bônus), quebra de streak ao pular 1 dia no fuso do desafio, desbloqueio de medalhas e exibição lateral no desktop (`>= 1024px`).

### Tests for User Story 4 ⚠️

> **NOTE: Escreva estes testes PRIMEIRO e garanta que falhem antes da implementação**

- [X] T037 [P] [US4] Escrever testes unitários completos das 3 regras de pontuação, teto diário, critérios de desempate e medalhas em `src/tests/unit/scoring.test.ts`
- [X] T038 [P] [US4] Escrever testes unitários de cálculo de streak estrito e virada de meia-noite entre fusos horários distintos em `src/tests/unit/timezone-streaks.test.ts`

### Implementation for User Story 4

- [X] T039 [US4] Implementar motor puro de pontuação, streaks e medalhas (`first_checkin`, `streak_3`, `streak_7`, `streak_14`, `streak_30`, `scope_50`, `scope_100`) em `src/lib/domain/scoring.ts` respeitando `challenges.scoring_mode`, `challenges.scoring_config`, `challenges.daily_min_chapters` e `challenges.collective_goal_chapters` (`data-model.md`)
- [X] T040 [US4] Implementar `GET /api/challenges/[id]/leaderboard` em `src/app/api/challenges/[id]/leaderboard/route.ts` conforme `contracts/api-contracts.md`
- [X] T041 [US4] Construir `LeaderboardPanel.tsx`, `StreakBadges.tsx` (com token OKLCH `--streak`), `CollectiveGoalBar.tsx` e `ChallengeDetailLayout.tsx` (`grid lg:grid-cols-[minmax(0,680px)_340px]` no desktop e `Tabs` no mobile conforme `contracts/ui-design-system.md`) em `src/components/challenge/` e integrar em `src/app/(app)/desafios/[id]/page.tsx`

**Checkpoint**: Gamificação, ranking nas 3 regras, streak estrito, medalhas e layout responsivo da tela de desafio concluídos.

---

## Phase 7: User Story 5 - Feed Social do Desafio: Reações Temáticas e Comentários (Priority: P2)

**Goal**: Exibir feed cronológico dos check-ins do grupo com card de versículo editorial (`Lora`), reflexão, foto via Signed URL, 4 reações temáticas otimistas com `Hitbox` e comentários em `ResponsiveModal`.

**Independent Test**: Publicar check-ins com 2 contas no mesmo grupo, alternar reações (`🙏`, `🔥`, `❤️`, `💡`) com feedback otimista, criar/excluir comentários e confirmar bloqueio por RLS para uma 3ª conta fora do grupo.

- [X] T042 [US5] Implementar `GET /api/challenges/[id]/feed` em `src/app/api/challenges/[id]/feed/route.ts` com paginação por cursor, Signed URLs temporárias para `challenge_checkins.photo_path`, contadores agregados de reações e contagem de comentários conforme `contracts/api-contracts.md`
- [X] T043 [P] [US5] Implementar toggle de reações temáticas em `src/app/api/checkins/[id]/reactions/route.ts` respeitando `checkin_reactions.reaction_type` e unicidade em `checkin_reactions` (`data-model.md`)
- [X] T044 [P] [US5] Implementar CRUD de comentários em `src/app/api/checkins/[id]/comments/route.ts` (listar, criar e excluir por autor ou admin) respeitando `checkin_comments.content` (`data-model.md`)
- [X] T045 [US5] Construir `FeedList.tsx` (cards `base-maia`, versículo destacado em `Lora`, badge `in_app`/`physical`, pills de reação otimistas com `Hitbox`) e `CommentsModal.tsx` (via `ResponsiveModal`) em `src/components/challenge/` e integrar na coluna principal de `src/app/(app)/desafios/[id]/page.tsx`

**Checkpoint**: Experiência social completa de feed, reações e comentários protegidos por RLS.

---

## Phase 8: User Story 6 - Histórico Pessoal, PWA e Experiência Mobile-First + Desktop (Priority: P3)

**Goal**: Consolidar o manifesto PWA instalável, o App Shell completo (Bottom Nav mobile com botão central `+` e Sidebar esquerda fixa no desktop com coluna focada `~680px`) e a aba Início com resumo do dia e histórico pessoal de leituras.

**Independent Test**: Validar `/manifest.webmanifest`, navegar pelas 4 abas + botão central `+` em mobile (`390x844`) e sidebar/coluna focada em desktop (`1280x800`) nos temas claro/escuro OKLCH, e reabrir capítulos pelo histórico pessoal.

- [X] T046 [P] [US6] Criar manifesto PWA dinâmico em `src/app/manifest.ts` e gerar ícones PWA (`192x192`, `512x512`, maskable) em `public/icons/`
- [X] T047 [US6] Construir shell autenticado em `src/app/(app)/layout.tsx`, `src/components/layout/AppShell.tsx`, `src/components/layout/BottomNav.tsx` (4 abas + botão central destacado `+` com `safe-area` e `Hitbox`), `src/components/layout/DesktopSidebar.tsx` (sidebar esquerda fixa `>= 1024px` + CTA "Registrar leitura" + coluna principal focada `~680px`) e `src/components/layout/ThemeToggle.tsx` conforme `contracts/ui-design-system.md`
- [X] T048 [US6] Implementar aba Início em `src/app/(app)/page.tsx` exibindo resumo diário dos desafios ativos, ofensivas com token `--streak`, atalhos "Continuar lendo" / "Registrar leitura física", medalhas acumuladas e histórico pessoal agrupado por data (`reading_logs`) com link direto para `/biblia/[book]/[chapter]`

**Checkpoint**: Experiência PWA mobile-first + desktop responsivo e visão longitudinal pessoal concluídas.

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: Revisão de qualidade visual `base-maia`, auditoria de segurança RLS/Storage e validação ponta a ponta do quickstart

- [X] T049 [P] Auditar todas as telas quanto a estados `Empty`, `Skeleton`/`Spinner`, uso exclusivo de tokens OKLCH sem cores hardcoded, prop `render` do Base UI (sem `asChild`), alvos `Hitbox` e mensagens amigáveis em `pt-BR` conforme `contracts/ui-design-system.md`
- [X] T050 Executar auditoria de RLS e Storage garantindo isolamento total entre grupos privados em todas as tabelas e buckets (`data-model.md` Seções 4 e 5)
- [X] T051 Executar suíte completa (`npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`) e validar todos os cenários visuais/E2E (mobile `390x844` e desktop `1280x800`, claro/escuro) de `specs/001-semeia-mvp/quickstart.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: Sem dependências — inicia imediatamente
- **Phase 2 (Foundational)**: Depende da Phase 1 — **bloqueia todas as User Stories (`US1`..`US6`)**
- **Phase 3 (`US1` - P1)**, **Phase 4 (`US2` - P1)** e **Phase 5 (`US3` - P1)**: Podem evoluir em sequência `US1 → US2 → US3` (ou em paralelo após Phase 2) formando o **MVP Core**
- **Phase 6 (`US4` - P2)** e **Phase 7 (`US5` - P2)**: Dependem dos check-ins de `US3`, podendo ser implementadas em paralelo entre si
- **Phase 8 (`US6` - P3)**: O App Shell (`T047`) pode ser antecipado logo após `US1` se desejado, e a aba Início (`T048`) consolida dados de `US2`, `US3` e `US4`
- **Phase 9 (Polish)**: Executa após a conclusão das User Stories desejadas

### Parallel Examples

**Phase 1 (Setup)**:
```text
T002 (dependências + Vitest) || T003 (components.json + shadcn base-maia) || T004 (tokens OKLCH globals.css) || T005 (.env + supabase/config.toml)
```

**Phase 2 (Foundational — após T006..T010 migrations)**:
```text
T011 (catálogo 66 livros + planos) || T012 (clientes Supabase + middleware) || T013 (timezone + Zod) || T014 (Root Layout + fontes) || T015 (useMediaQuery + ResponsiveModal)
```

**Phase 5 (`US3` — Leitor + Check-in)**:
```text
T028 (testes bible-adapter) || T029 (types + sanitizer) || T033 (use-reader-preferences A-/A+)
# Depois de T030-T032:
T034 (BookPickerModal + BibleReader + VerseFloatingBar) || T036 (QuickCheckinModal + PhysicalReadingForm)
```

**Phase 6 & 7 (`US4` + `US5` em paralelo após `US3`)**:
```text
T037 (scoring.test.ts) || T038 (timezone-streaks.test.ts) || T043 (reactions API) || T044 (comments API)
```

## Implementation Strategy

1. **MVP Mínimo Navegável (Fases 1 → 3)**: Setup + Banco/RLS + `base-maia` OKLCH + Magic Link + Onboarding + Convite (`US1`).
2. **Core do Produto (Fases 4 → 5)**: 6 modalidades de desafio (`US2`) + Leitor bíblico editorial (`Lora` + Adapter/Cache) + Check-in multi-desafio flexível (`US3`).
3. **Social & Gamificação (Fases 6 → 7)**: Ranking nas 3 regras + streaks estritos + medalhas (`US4`) + Feed com reações e comentários (`US5`).
4. **PWA & Acabamento (Fases 8 → 9)**: App Shell mobile/desktop completo + Histórico pessoal (`US6`) + Auditoria RLS/UI e validação final do `quickstart.md`.
