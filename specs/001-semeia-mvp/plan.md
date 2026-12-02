# Implementation Plan: Semeia MVP — Desafios Sociais de Leitura Bíblica

**Branch**: `001-semeia-mvp` | **Date**: 2026-12-01 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-semeia-mvp/spec.md`

## Summary

O **Semeia** é um aplicativo web mobile-first (PWA) estilo GymRats para desafios privados de leitura bíblica em grupo, construído com **Next.js (App Router + TypeScript)**, **Tailwind CSS + shadcn/ui** e **Supabase** (PostgreSQL com RLS rigoroso, Auth via Magic Link e Storage para fotos opcionais). A leitura da Bíblia é integrada ao aplicativo via Route Handlers (`/api/bible/...`) com padrão **Adapter + cache** consumindo inicialmente a Bolls.life API em português (`NVI`, `ARA`, `ACF`, `NTLH`). O MVP suporta 6 modalidades de desafio, 3 regras de pontuação configuráveis pelo criador, regra estrita de dia atual por fuso horário (`America/Sao_Paulo`), aproveitamento multi-desafio de uma mesma leitura, feed social com reações temáticas/comentários e ranking com streaks e medalhas.

## Technical Context

**Language/Version**: TypeScript 5.x (`strict: true`), Node.js 22 LTS  
**Primary Dependencies**: Next.js 15 (App Router), React 19, `@supabase/supabase-js`, `@supabase/ssr`, Tailwind CSS v4, shadcn/ui (Radix UI + Lucide Icons), `next-themes`, `zod`, `date-fns` + `@date-fns/tz`  
**Storage**: Supabase PostgreSQL (migrations SQL versionadas em `supabase/migrations/`), Supabase Storage (buckets privados `checkin-photos` e público/autenticado `avatars`)  
**Testing**: Vitest (testes unitários de regras de domínio: `scoring`, `streaks`, `scope-matcher`, `bible-adapter`) + Playwright/smoke checks para fluxos críticos  
**Target Platform**: Mobile-first Web / PWA (iOS Safari, Android Chrome) + Desktop responsivo  
**Project Type**: Full-stack Web Application (Next.js App Router + Supabase)  
**Performance Goals**: <300ms carregamento de capítulo cacheado; <1.5s cold fetch do provedor bíblico; UI responsiva com feedback otimista em reações e check-ins  
**Constraints**: RLS obrigatório em todas as tabelas; sem check-ins retroativos; interface 100% em `pt-BR`; login exclusivo por Magic Link no MVP; compatível com Supabase Local (CLI/Docker) e Supabase Cloud  
**Scale/Scope**: MVP para grupos privados (2 a 100 membros por desafio), 6 modalidades de desafio, 3 regras de pontuação, 66 livros bíblicos e 4 planos curados iniciais

## Constitution Check

*GATE: Evaluated against `.specify/memory/constitution.md` (v1.0.0).*

- [x] **Princípio I (Mobile-First & Hábito Sem Atrito)**: Layout PWA com bottom nav no mobile, tema claro/escuro e fluxo de check-in multi-desafio em até 3 toques.
- [x] **Princípio II (Segurança by Design & RLS Rigoroso)**: Todas as tabelas com RLS habilitado, funções `SECURITY DEFINER` com `search_path` travado e Storage protegido; `service_role` nunca exposto ao client.
- [x] **Princípio III (Abstração do Provedor da Bíblia)**: Interface `BibleProvider` + `BollsLifeProvider` + fallback + cache sob demanda em `bible_chapter_cache` atrás de `/api/bible/...`.
- [x] **Princípio IV (Constância Estrita & Integridade Temporal)**: `checkin_date` calculado no servidor/Postgres via `now() AT TIME ZONE challenge.timezone`; zero suporte a datas retroativas.
- [x] **Princípio V (Evolução Declarativa & Contratos Tipados)**: Migrations SQL em `supabase/migrations/`, `zod` em todas as entradas de API/actions, TypeScript `strict: true`.
- [x] **Princípio VI (Qualidade Verificável & YAGNI)**: Testes unitários dedicados para `scoring`, `streaks`, `scope-matcher` e `bible-adapter`; escopo enxuto sem OAuth/chat/push no MVP.

*Status*: **PASS** — Nenhuma violação da Constituição.

## Project Structure

### Documentation (this feature)

```text
specs/001-semeia-mvp/
├── spec.md              # Especificação funcional e User Stories (P1..P3)
├── research.md          # Decisões arquiteturais (Bible API, RLS, Timezone, PWA)
├── plan.md              # Este arquivo (arquitetura e estrutura do projeto)
├── data-model.md        # Schema PostgreSQL completo, índices, RLS e Storage
├── quickstart.md        # Passo a passo de ambiente local (Supabase CLI ou Cloud)
├── contracts/
│   └── api-contracts.md # Contratos de Route Handlers, RPCs e payloads Zod
└── tasks.md             # Lista ordenada e granular de tarefas executáveis
```

### Source Code (repository root)

```text
semeia/
├── supabase/
│   ├── config.toml                       # Configuração do Supabase Local CLI
│   ├── seed.sql                          # Seed opcional (catálogo bíblico + 4 planos curados)
│   └── migrations/
│       ├── 20261201000001_profiles_and_catalog.sql
│       ├── 20261201000002_challenges_and_members.sql
│       ├── 20261201000003_readings_checkins_social.sql
│       ├── 20261201000004_rls_and_rpc_functions.sql
│       └── 20261201000005_storage_buckets.sql
├── public/
│   └── icons/                            # Ícones PWA (192x192, 512x512, maskable)
├── src/
│   ├── middleware.ts                     # Refresh de sessão Supabase SSR + proteção de rotas
│   ├── app/
│   │   ├── layout.tsx                    # Root layout (pt-BR, ThemeProvider, Toaster)
│   │   ├── manifest.ts                   # Manifesto PWA dinâmico (/manifest.webmanifest)
│   │   ├── globals.css                   # Tailwind CSS v4 + design tokens claro/escuro
│   │   ├── (auth)/
│   │   │   ├── login/page.tsx            # Tela de Magic Link (preserva ?next=...)
│   │   │   ├── auth/callback/route.ts    # PKCE exchange + redirect seguro
│   │   │   └── onboarding/page.tsx       # Primeiro acesso: nome, avatar, tradução PT-BR
│   │   ├── invite/
│   │   │   └── [code]/page.tsx           # Preview seguro do convite + botão Entrar
│   │   ├── (app)/
│   │   │   ├── layout.tsx                # Shell autenticado (Bottom Nav mobile + Sidebar desktop)
│   │   │   ├── page.tsx                  # Aba Início: resumo do dia, streaks e histórico pessoal
│   │   │   ├── desafios/
│   │   │   │   ├── page.tsx              # Lista de desafios ativos/futuros/encerrados
│   │   │   │   ├── novo/page.tsx         # Wizard de criação (6 modalidades + 3 regras)
│   │   │   │   └── [id]/
│   │   │   │       ├── page.tsx          # Detalhe do desafio: Feed, Ranking, Progresso & Regras
│   │   │   │       └── configuracoes/page.tsx # Gestão admin (editar, regenerar convite, membros)
│   │   │   ├── biblia/
│   │   │   │   ├── page.tsx              # Seletor de livros/capítulos + continuar lendo
│   │   │   │   └── [book]/[chapter]/page.tsx # Leitor integrado + destaque + concluir leitura
│   │   │   └── perfil/page.tsx           # Edição de perfil, tradução, tema e logout
│   │   └── api/
│   │       ├── bible/
│   │       │   ├── translations/route.ts # Lista traduções PT-BR disponíveis
│   │       │   └── chapters/[translation]/[book]/[chapter]/route.ts # Adapter + Cache
│   │       ├── readings/route.ts         # Registrar reading_log + publicar check-ins multi-desafio
│   │       ├── challenges/
│   │       │   ├── route.ts              # Criar/listar desafios do usuário
│   │       │   └── [id]/
│   │       │       ├── leaderboard/route.ts # Ranking + streaks + medalhas + progresso
│   │       │       ├── feed/route.ts     # Feed paginado de check-ins com reações/comentários
│   │       │       └── invite/regenerate/route.ts # Regenerar código (admin)
│   │       └── checkins/
│   │           └── [id]/
│   │               ├── reactions/route.ts # Toggle de reação temática
│   │               └── comments/route.ts  # Listar/criar/excluir comentários
│   ├── components/
│   │   ├── ui/                           # Componentes shadcn/ui
│   │   ├── layout/                       # BottomNav, DesktopSidebar, ThemeToggle
│   │   ├── bible/                        # BibleReader, BookPicker, VerseHighlightSheet
│   │   ├── checkin/                      # CheckinPublishModal, PhysicalReadingSheet, PhotoUploader
│   │   └── challenge/                    # ChallengeCard, CreateChallengeWizard, FeedList, LeaderboardTable, StreakBadges, CollectiveGoalBar
│   ├── lib/
│   │   ├── supabase/
│   │   │   ├── client.ts                 # Browser Supabase client
│   │   │   ├── server.ts                 # Server Supabase client (cookies)
│   │   │   └── database.types.ts         # Tipos TS alinhados às migrations
│   │   ├── bible/
│   │   │   ├── catalog.ts                # 66 livros canônicos em PT-BR + total de capítulos
│   │   │   ├── plans.ts                  # Definição dos 4 planos curados iniciais
│   │   │   ├── types.ts                  # Interface BibleProvider, BibleChapter, BibleVerse
│   │   │   ├── sanitizer.ts              # Sanitização segura de HTML dos versículos
│   │   │   ├── providers/
│   │   │   │   ├── bolls-life.ts         # Implementação padrão Bolls.life API
│   │   │   │   └── fallback.ts           # Fallback / adapter configurável via env
│   │   │   └── service.ts                # Orquestração cache Postgres + Next cache + Adapter
│   │   ├── domain/
│   │   │   ├── timezone.ts               # Helpers de data civil estrita no fuso do desafio
│   │   │   ├── scope-matcher.ts          # Compatibilidade de capítulo + % escopo + próximo capítulo
│   │   │   ├── scoring.ts                # Motor puro das 3 regras de pontuação + streaks + medalhas
│   │   │   └── validators.ts             # Schemas Zod compartilhados
│   └── tests/
│       └── unit/
│           ├── bible-adapter.test.ts
│           ├── scope-matcher.test.ts
│           ├── scoring.test.ts
│           └── timezone-streaks.test.ts
├── next.config.ts
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

**Structure Decision**: Aplicação única full-stack Next.js (App Router) com migrations Supabase no diretório padrão `supabase/` na raiz. Essa estrutura minimiza atrito operacional, permite reutilizar schemas Zod e lógica pura de domínio entre UI e Route Handlers, e funciona perfeitamente com deploy em Vercel + Supabase Cloud ou desenvolvimento 100% local via `supabase start` + `npm run dev`.

## Complexity Tracking

Nenhuma violação da Constituição foi identificada. Toda a arquitetura permanece dentro de uma única aplicação Next.js + Supabase sem serviços adicionais.
