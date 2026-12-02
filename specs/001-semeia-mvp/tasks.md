---
description: "Lista de tarefas executáveis para implementação do Semeia MVP"
---

# Tasks: Semeia MVP — Desafios Sociais de Leitura Bíblica

**Input**: Design documents from `/specs/001-semeia-mvp/`  
**Prerequisites**: `plan.md` (required), `spec.md` (required), `research.md`, `data-model.md`, `contracts/api-contracts.md`, `quickstart.md`

**Tests**: Testes unitários obrigatórios para o núcleo de regras de domínio (Princípio VI da Constituição: `scoring`, `streaks`, `scope-matcher`, `bible-adapter`).

**Organization**: Tarefas agrupadas por User Story para permitir entregas incrementais, testáveis e rastreáveis.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Pode ser executado em paralelo (arquivos distintos, sem dependência bloqueante)
- **[Story]**: User Story correspondente (`US1`..`US6`)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Inicialização do projeto Next.js + Tailwind CSS + shadcn/ui + Vitest + Supabase CLI

- [ ] T001 Inicializar projeto Next.js (App Router, TypeScript strict, Tailwind CSS, ESLint) na raiz do repositório (`package.json`, `next.config.ts`, `tsconfig.json`, `src/app/globals.css`)
- [ ] T002 [P] Configurar dependências base (`@supabase/supabase-js`, `@supabase/ssr`, `zod`, `next-themes`, `lucide-react`, `date-fns`, `@date-fns/tz`, `vitest`) e scripts `typecheck`, `lint`, `test` em `package.json` e `vitest.config.ts`
- [ ] T003 [P] Inicializar shadcn/ui e gerar componentes base (`button`, `card`, `input`, `textarea`, `dialog`, `sheet`, `tabs`, `badge`, `avatar`, `checkbox`, `select`, `switch`, `progress`, `sonner`) em `src/components/ui/`
- [ ] T004 [P] Criar `.env.example`, `.gitignore` atualizado (incluindo `.env.local` e artefatos locais) e configuração `supabase/config.toml` para Supabase Local

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Infraestrutura de banco de dados (migrations + RLS + Storage), clientes Supabase SSR, catálogo bíblico e validadores compartilhados

**⚠️ CRITICAL**: Nenhuma User Story deve iniciar antes da conclusão desta fase.

- [ ] T005 Criar migration `supabase/migrations/20261201000001_profiles_and_catalog.sql` com enums, `profiles`, trigger `on_auth_user_created`, `reading_plan_templates`, `reading_plan_days` e `bible_chapter_cache`
- [ ] T006 Criar migration `supabase/migrations/20261201000002_challenges_and_members.sql` com `challenges`, `challenge_members`, função de geração de `invite_code` e trigger que adiciona criador como `admin`
- [ ] T007 Criar migration `supabase/migrations/20261201000003_readings_checkins_social.sql` com `reading_logs`, `challenge_checkins`, `checkin_reactions`, `checkin_comments` e índices de feed/ranking
- [ ] T008 Criar migration `supabase/migrations/20261201000004_rls_and_rpc_functions.sql` com `is_challenge_member`, `is_challenge_admin`, políticas RLS completas em todas as tabelas e RPCs `get_challenge_preview_by_invite` e `join_challenge_by_invite`
- [ ] T009 Criar migration `supabase/migrations/20261201000005_storage_buckets.sql` configurando buckets `checkin-photos` (privado, 5MB, JPEG/PNG/WebP) e `avatars` com políticas de Storage
- [ ] T010 [P] Criar catálogo canônico dos 66 livros em PT-BR (`src/lib/bible/catalog.ts`) e os 4 planos curados (`src/lib/bible/plans.ts` + `supabase/seed.sql`)
- [ ] T011 [P] Implementar clientes Supabase (`src/lib/supabase/client.ts`, `src/lib/supabase/server.ts`, `src/lib/supabase/database.types.ts`) e middleware de refresh de sessão (`src/middleware.ts`)
- [ ] T012 [P] Implementar helpers de fuso horário estrito (`src/lib/domain/timezone.ts`) e schemas Zod compartilhados (`src/lib/domain/validators.ts`)
- [ ] T013 [P] Configurar Root Layout em `pt-BR` com `ThemeProvider` claro/escuro e `Toaster` em `src/app/layout.tsx`

**Checkpoint**: Banco versionado com RLS rigoroso, catálogo bíblico e base Next.js + Supabase prontos.

---

## Phase 3: User Story 1 - Autenticação via Magic Link, Perfil e Entrada por Convite (Priority: P1) 🎯 MVP

**Goal**: Permitir login sem atrito via Magic Link preservando redirecionamento para convites, onboarding rápido de perfil/tradução PT-BR e entrada em grupos privados por link/código.

**Independent Test**: Solicitar Magic Link acessando `/invite/[code]`, autenticar via callback, preencher nome + tradução `NVI` no onboarding, confirmar entrada no desafio e alterar tradução/tema em `/perfil`.

- [ ] T014 [US1] Implementar tela de login exclusiva via Magic Link em `src/app/(auth)/login/page.tsx` preservando parâmetro `?next=` (com feedback de e-mail enviado e reenvio)
- [ ] T015 [US1] Implementar Route Handler de callback PKCE em `src/app/(auth)/auth/callback/route.ts` validando redirect relativo seguro (`next`) e redirecionando novos usuários para `/onboarding`
- [ ] T016 [US1] Implementar tela de onboarding de primeiro acesso em `src/app/(auth)/onboarding/page.tsx` (nome de exibição, avatar opcional e tradução bíblica preferida em PT-BR)
- [ ] T017 [US1] Implementar página pública/autenticada de convite em `src/app/invite/[code]/page.tsx` usando `get_challenge_preview_by_invite` e ação de entrada via `join_challenge_by_invite`
- [ ] T018 [P] [US1] Implementar página de Perfil e Preferências em `src/app/(app)/perfil/page.tsx` (edição de nome, upload de avatar, tradução bíblica preferida, tema claro/escuro e logout)

**Checkpoint**: Fluxo completo de login via Magic Link + onboarding + convite funcionando de ponta a ponta.

---

## Phase 4: User Story 2 - Criação e Gestão de Desafios Privados com 6 Modalidades (Priority: P1) 🎯 MVP

**Goal**: Permitir criar desafios privados nas 6 modalidades com 3 regras de pontuação, gerar convite compartilhável e administrar o grupo.

**Independent Test**: Criar um desafio de cada uma das 6 modalidades, verificar geração do link/código de convite, entrar com outro usuário e testar regeneração de código e edição pelo admin.

### Tests for User Story 2 ⚠️

- [ ] T019 [P] [US2] Escrever testes unitários do motor de escopo das 6 modalidades em `src/tests/unit/scope-matcher.test.ts`

### Implementation for User Story 2

- [ ] T020 [US2] Implementar motor puro `src/lib/domain/scope-matcher.ts` (validação de compatibilidade de capítulo, total de capítulos do escopo, `% concluído` e sugestão de próximo capítulo para todas as 6 modalidades)
- [ ] T021 [US2] Implementar `GET/POST /api/challenges` em `src/app/api/challenges/route.ts` validando escopo, datas, regra de pontuação e retornando o desafio com `invite_code`
- [ ] T022 [P] [US2] Implementar `POST /api/challenges/[id]/invite/regenerate` em `src/app/api/challenges/[id]/invite/regenerate/route.ts` restrito a `admin`
- [ ] T023 [US2] Construir wizard mobile-first de criação de desafio (`src/components/challenge/CreateChallengeWizard.tsx` e `src/app/(app)/desafios/novo/page.tsx`) cobrindo as 6 modalidades, seleção de livros/capítulos/planos, meta coletiva e 3 regras de pontuação
- [ ] T024 [P] [US2] Construir listagem de desafios (`src/app/(app)/desafios/page.tsx` e `src/components/challenge/ChallengeCard.tsx`) com abas Ativos / Futuros / Encerrados + opção de entrar por código curto
- [ ] T025 [US2] Implementar página de configurações do desafio (`src/app/(app)/desafios/[id]/configuracoes/page.tsx`) para editar título/descrição, compartilhar/regenerar convite, gerenciar membros (admin) ou sair do desafio

**Checkpoint**: Criação, listagem, convite e gestão de desafios nas 6 modalidades totalmente funcionais.

---

## Phase 5: User Story 3 - Leitor da Bíblia Integrado via Endpoint + Check-in Flexível Multi-Desafio (Priority: P1) 🎯 MVP

**Goal**: Entregar o leitor bíblico consumindo a API externa atrás de Adapter + cache e o fluxo de check-in flexível (leitor no app ou Bíblia física) com publicação multi-desafio, versículo destaque, reflexão e foto opcional.

**Independent Test**: Abrir `João 3` em `NVI` via `/api/bible/...`, destacar `João 3:16`, concluir leitura, confirmar publicação em 2 desafios compatíveis com foto opcional, e repetir o fluxo pelo modal "Registrar leitura física".

### Tests for User Story 3 ⚠️

- [ ] T026 [P] [US3] Escrever testes unitários do sanitizador e `BollsLifeProvider` (com mocks HTTP e fallback) em `src/tests/unit/bible-adapter.test.ts`

### Implementation for User Story 3

- [ ] T027 [P] [US3] Criar tipos da camada bíblica (`src/lib/bible/types.ts`) e sanitizador de HTML dos versículos (`src/lib/bible/sanitizer.ts`)
- [ ] T028 [US3] Implementar `BollsLifeProvider` (`src/lib/bible/providers/bolls-life.ts`), fallback configurável (`src/lib/bible/providers/fallback.ts`) e serviço com cache em `bible_chapter_cache` (`src/lib/bible/service.ts`)
- [ ] T029 [US3] Implementar Route Handlers `src/app/api/bible/translations/route.ts` e `src/app/api/bible/chapters/[translation]/[book]/[chapter]/route.ts`
- [ ] T030 [US3] Implementar `POST /api/readings` em `src/app/api/readings/route.ts` criando `reading_logs` e publicando `challenge_checkins` nos desafios compatíveis com validação estrita da data civil no fuso de cada desafio (sem retroativos)
- [ ] T031 [US3] Construir seletor de livros/capítulos (`src/components/bible/BookPicker.tsx` e `src/app/(app)/biblia/page.tsx`) e leitor integrado (`src/components/bible/BibleReader.tsx` e `src/app/(app)/biblia/[book]/[chapter]/page.tsx`) com troca de tradução, destaque de versículo e navegação anterior/próximo
- [ ] T032 [US3] Construir componente de upload de foto com validação/preview (`src/components/checkin/PhotoUploader.tsx`) e modal de publicação multi-desafio (`src/components/checkin/CheckinPublishModal.tsx`) exibindo desafios compatíveis pré-selecionados
- [ ] T033 [P] [US3] Construir fluxo de registro de leitura na Bíblia física (`src/components/checkin/PhysicalReadingSheet.tsx`) reutilizando o mesmo modal/endpoint de publicação multi-desafio e servindo também de fallback quando a API bíblica falhar

**Checkpoint**: Ciclo principal do Semeia (Ler na Bíblia / Física → Publicar Check-in Multi-Desafio) 100% operacional.

---

## Phase 6: User Story 4 - Ranking Ao Vivo, Streak Estrito, Progresso e Medalhas (Priority: P2)

**Goal**: Calcular e exibir ranking justo para as 3 regras de pontuação, ofensiva estrita diária, progresso percentual do escopo, barra de meta coletiva e medalhas de constância.

**Independent Test**: Validar via testes unitários e interface os cálculos de `active_days`, `chapters_read`, `bonus_points` (com teto diário + bônus), quebra de streak ao pular 1 dia no fuso do desafio e barra coletiva.

### Tests for User Story 4 ⚠️

- [ ] T034 [P] [US4] Escrever testes unitários completos das 3 regras de pontuação, empates e medalhas em `src/tests/unit/scoring.test.ts`
- [ ] T035 [P] [US4] Escrever testes unitários de cálculo de streak estrito e virada de meia-noite em fusos diferentes em `src/tests/unit/timezone-streaks.test.ts`

### Implementation for User Story 4

- [ ] T036 [US4] Implementar motor puro de pontuação, streaks e medalhas (`streak_3`, `streak_7`, `streak_14`, `streak_30`, `scope_50`, `scope_100`, `first_checkin`) em `src/lib/domain/scoring.ts`
- [ ] T037 [US4] Implementar `GET /api/challenges/[id]/leaderboard` em `src/app/api/challenges/[id]/leaderboard/route.ts` agregando check-ins do desafio e retornando ranking + progresso coletivo + badges
- [ ] T038 [US4] Construir componentes `LeaderboardTable.tsx`, `StreakBadges.tsx` e `CollectiveGoalBar.tsx` em `src/components/challenge/` e integrar nas abas Ranking/Progresso de `src/app/(app)/desafios/[id]/page.tsx`

**Checkpoint**: Gamificação, ranking nas 3 regras, streak estrito e progresso coletivo/individual prontos.

---

## Phase 7: User Story 5 - Feed Social do Desafio: Reações Temáticas e Comentários (Priority: P2)

**Goal**: Exibir feed cronológico dos check-ins do grupo com versículo destacado, reflexão, foto assinada, reações temáticas (`🙏`, `🔥`, `❤️`, `💡`) e comentários.

**Independent Test**: Publicar check-ins com 2 contas no mesmo grupo, alternar reações com feedback otimista, criar/excluir comentários e verificar bloqueio por RLS para uma 3ª conta fora do grupo.

- [ ] T039 [US5] Implementar `GET /api/challenges/[id]/feed` em `src/app/api/challenges/[id]/feed/route.ts` com paginação por cursor, Signed URLs de fotos no Storage, contadores de reações e contagem de comentários
- [ ] T040 [P] [US5] Implementar toggle de reações temáticas em `src/app/api/checkins/[id]/reactions/route.ts`
- [ ] T041 [P] [US5] Implementar CRUD de comentários em `src/app/api/checkins/[id]/comments/route.ts` (listar, criar, excluir por autor ou admin)
- [ ] T042 [US5] Construir `FeedList.tsx`, cards de check-in com destaque de versículo/foto/reações otimistas e drawer/sheet de comentários em `src/components/challenge/` e integrar na aba Feed de `src/app/(app)/desafios/[id]/page.tsx`

**Checkpoint**: Experiência social completa dentro de cada desafio privado.

---

## Phase 8: User Story 6 - Histórico Pessoal, PWA e Experiência Mobile-First (Priority: P3)

**Goal**: Entregar a aba Início com resumo diário + histórico pessoal de leituras, shell PWA instalável com navegação inferior mobile e responsividade desktop.

**Independent Test**: Verificar `/manifest.webmanifest`, navegar pelas 4 abas em `390x844` e `1280x800` nos temas claro e escuro, e abrir capítulos anteriores a partir do histórico pessoal.

- [ ] T043 [P] [US6] Criar manifesto PWA em `src/app/manifest.ts` e ícones PWA (`192x192`, `512x512`) em `public/icons/`
- [ ] T044 [US6] Construir shell autenticado (`src/app/(app)/layout.tsx`, `src/components/layout/BottomNav.tsx`, `src/components/layout/DesktopSidebar.tsx`, `src/components/layout/ThemeToggle.tsx`) com as 4 abas (`Início`, `Desafios`, `Bíblia`, `Perfil`) e CTA rápido de check-in
- [ ] T045 [US6] Implementar aba Início em `src/app/(app)/page.tsx` exibindo status do dia nos desafios ativos, atalho "Continuar lendo" / "Registrar leitura física", medalhas conquistadas e histórico pessoal agrupado por data (`reading_logs`)

**Checkpoint**: Experiência completa mobile-first PWA e visão longitudinal pessoal concluídas.

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: Hardening de segurança, qualidade, verificação ponta a ponta e validação do quickstart

- [ ] T046 [P] Revisar e validar estados vazios (empty states), skeletons de carregamento e mensagens de erro amigáveis em `pt-BR` em todas as telas
- [ ] T047 Executar auditoria de RLS e Storage garantindo isolamento total entre grupos privados (testes de acesso negado para não-membros)
- [ ] T048 Executar suíte completa (`npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`) e validar o fluxo de setup do `specs/001-semeia-mvp/quickstart.md`

---

## Dependencies & Execution Order

- **Phase 1 (Setup)** → bloqueia **Phase 2 (Foundational)**
- **Phase 2 (Foundational)** → bloqueia todas as User Stories (**Phases 3–8**)
- **US1 (Auth + Convites)**, **US2 (Desafios 6 modalidades)** e **US3 (Leitor + Check-in Multi-Desafio)** compõem o núcleo **P1 (MVP mínimo funcional)**
- **US4 (Ranking + Streaks)** e **US5 (Feed + Reações + Comentários)** dependem dos check-ins de US3, mas podem avançar em paralelo entre si
- **US6 (Início + PWA Shell)** pode ter o shell antecipado durante US1/US2 e o histórico consolidado após US3
- **Phase 9 (Polish)** roda ao final de todas as User Stories

## Implementation Strategy

1. **MVP Core (Fases 1 → 5)**: Infraestrutura + Magic Link + 6 tipos de desafio + Leitor da Bíblia via endpoint + Check-in multi-desafio.
2. **Social & Gamificação (Fases 6 → 7)**: Ranking nas 3 regras + streaks estritos + medalhas + feed com reações e comentários.
3. **Polimento PWA (Fases 8 → 9)**: Histórico pessoal, manifesto PWA, hardening de RLS e validação final de build/testes.
