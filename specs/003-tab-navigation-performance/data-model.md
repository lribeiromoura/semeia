# Phase 1 Data Model: Otimização de Desempenho e Fluidez na Navegação entre Abas

**Feature**: `003-tab-navigation-performance` | **Date**: 2026-12-02

Esta entrega **não altera o schema lógico das tabelas de domínio** nem flexibiliza políticas RLS existentes. Ela introduz:
1. Um índice SQL declarativo adicional para suportar a consulta paralela da aba **Início** sem varredura completa.
2. Estruturas tipadas enxutas (*projections* / DTOs) para reduzir payload e eliminar consultas sequenciais.
3. Estruturas de cache efêmero estritamente delimitadas (cookie assinado de 45s, cache em memória por requisição, cache de URLs assinadas no servidor e cache LRU em memória de sessão para capítulos bíblicos no cliente).

---

## 1. Alteração Declarativa no Banco (PostgreSQL / Supabase)

**Migration prevista**: `supabase/migrations/20261202000005_navigation_performance_indexes.sql`

| Objeto | Tabela | Colunas | Finalidade |
|--------|--------|---------|------------|
| `idx_checkins_user_date` | `public.challenge_checkins` | `(user_id, checkin_date DESC)` | Acelerar a consulta paralela da aba **Início** que filtra `user_id = $1 AND checkin_date >= $yesterday` sem depender do resultado prévio de `challenge_members`. |
| `idx_challenge_members_challenge_joined` | `public.challenge_members` | `(challenge_id, joined_at ASC)` | Acelerar listagem ordenada de membros em detalhe/configurações do desafio. |

**Invariantes de Segurança (Princípio II & V)**:
- Nenhuma tabela nova é criada; todas as tabelas existentes permanecem com RLS obrigatório e políticas inalteradas (`is_approved_user()`, `is_challenge_member()`, `is_challenge_admin()`).
- A migration é idempotente (`CREATE INDEX IF NOT EXISTS`) e aplicável tanto no Supabase Local quanto no Supabase Cloud.

---

## 2. Entidades e Projeções em Memória / Transporte

### 2.1 `AccessContextCookiePayload` (Cookie Assinado `semeia_access_ctx`)

Cookie `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` (em produção), assinado com HMAC-SHA256 via WebCrypto API (`src/lib/security/access-cookie.ts`).

| Campo | Tipo | Regra de Validação |
|-------|------|--------------------|
| `v` | `1` | Versão do formato do cookie para evolução segura. |
| `uid` | `string` (UUID) | Deve coincidir exatamente com o `sub` do JWT autenticado na requisição atual. |
| `em` | `string` | E-mail normalizado do titular autenticado. |
| `th` | `string` | Fingerprint SHA-256 (128 bits, base64url) do `access_token` exato validado pelo Supabase Auth, impedindo reuso ou falsificação entre tokens. |
| `st` | `"approved"` | Apenas contas aprovadas são armazenadas no cookie; contas `pending`, `rejected` ou `blocked` nunca recebem cookie positivo. |
| `adm` | `boolean` | Indica se o usuário é administrador da plataforma (combinado com `PLATFORM_ADMIN_EMAILS`). |
| `exp` | `number` (Unix epoch em segundos) | Teto fixo de `now + 45` segundos (estritamente dentro da janela de 30–60s de `FR-003` e `FR-011`). |

**Transições de Estado**:
- **Miss / Expirado / Assinatura Inválida / `uid` Divergente**: descartar cookie → consultar `account_access` no PostgreSQL → se `approved`, emitir novo cookie com `exp = now + 45s`; caso contrário, expirar cookie (`maxAge = 0`).
- **Logout (`POST /api/auth/logout` ou `!user` no middleware)**: remover imediatamente (`maxAge = 0`).
- **Rotas `/api/*` (mutações e leituras protegidas)**: **ignoram completamente este cookie** e executam `requireApprovedUser()` / `requirePlatformAdmin()` contra o banco em tempo real.

---

### 2.2 `RequestAuthContext` & `RequestProfileSummary` (Escopo de Requisição via `React.cache()`)

Definidos em `src/lib/server/request-context.ts`, vivos exclusivamente durante uma única requisição HTTP no servidor (zero estado compartilhado entre usuários ou entre requisições).

**`RequestAuthContext`**:
| Campo | Tipo | Origem |
|-------|------|--------|
| `userId` | `string` | `sub` validado via `supabase.auth.getClaims()` (fallback seguro para `getUser()` quando necessário). |
| `email` | `string` | Claim `email` do token validado. |
| `approvalStatus` | `ApprovalStatus` | Cookie assinado `semeia_access_ctx` válido (para navegação) ou consulta live a `account_access`. |
| `isPlatformAdmin` | `boolean` | Flag verificada do contexto de acesso + env `PLATFORM_ADMIN_EMAILS`. |

**`RequestProfileSummary`**:
| Campo | Tipo | Origem |
|-------|------|--------|
| `id` | `string` | `profiles.id` |
| `display_name` | `string` | `profiles.display_name` |
| `avatar_path` | `string \| null` | `profiles.avatar_path` |
| `preferred_translation` | `string` | `profiles.preferred_translation` |
| `theme_preference` | `ThemePreference` | `profiles.theme_preference` |
| `onboarding_completed` | `boolean` | `profiles.onboarding_completed` |

**Relacionamento**:
- Compartilhado via `React.cache()` entre `src/app/(app)/layout.tsx` e qualquer `page.tsx` filha renderizada na mesma requisição, evitando consultar `auth` e `profiles` 2–3 vezes na mesma navegação (`FR-003`).

---

### 2.3 Projeções Enxutas por Aba Principal (`FR-005`)

#### A. Aba `Início` (`src/app/(app)/page.tsx`)
- **`HomeReadingLogProjection`**:
  - Campos selecionados: `id`, `chapters_json`, `chapters_count`, `translation_code`, `source`, `created_at` (limite 50, ordenado por `created_at DESC`).
- **`HomeChallengeMemberProjection`** (query única com relacionamento embutido `challenge_members → challenges!inner`):
  - Campos selecionados: `challenge_id`, `challenges(id, title, start_date, end_date, timezone, daily_min_chapters, created_at)`.
- **`HomeRecentCheckinProjection`**:
  - Campos selecionados: `challenge_id`, `checkin_date`, `matched_chapters_count`, filtrado por `user_id = auth.userId` e `checkin_date >= yesterdayIso` (cobre todos os fusos horários para "hoje" sem baixar histórico inteiro).

#### B. Aba `Desafios` (`src/app/(app)/desafios/page.tsx`)
- **`ChallengeSummaryItem`** (query única em `challenge_members` com `challenges!inner`):
  - Campos selecionados: `id`, `title`, `description`, `challenge_type`, `scoring_mode`, `daily_min_chapters`, `start_date`, `end_date`, `timezone`, `created_at`, mais `role` (`admin` | `member`) e `status` computado (`upcoming` | `active` | `ended`).
  - Omitidos da listagem inicial: `scope_config`, `scoring_config`, `reading_plan_id`, `collective_goal_chapters`, `invite_code`, `created_by`.

#### C. Aba `Bíblia` (`src/app/(app)/biblia/page.tsx`)
- **Catálogo Estático**: `BIBLE_BOOKS` (66 livros em memória estática, 0 consultas).
- **`BibleContinueContext`** (carregado em subcomponente assíncrono via `<Suspense>`):
  - `preferredTranslation` (via `getRequestProfile()`) + `lastLog.chapters_json` (1 linha de `reading_logs`, apenas coluna `chapters_json`).

#### D. Tela `Detalhe do Desafio` (`src/app/(app)/desafios/[id]/page.tsx`)
- **Rodada 1 (Paralela)**:
  1. `challenges` (dados do desafio `id`).
  2. `getRequestProfile()` (tradução preferida).
  3. `challenge_members` + `profiles(id, display_name, avatar_path)`.
  4. `feedRows` (21 check-ins mais recentes + `profiles` + `reading_logs(source, translation_code)`).
  5. `allCheckins` (somente colunas mínimas para `computeLeaderboard` e `suggestNextChapter`: `user_id`, `checkin_date`, `matched_chapters_json`, `highlighted_verse_ref`, `reflection`).
- **Rodada 2 (Paralela, única após Rodada 1)**:
  1. `checkin_reactions` para os `feedIds` (até 20).
  2. `checkin_comments` (`checkin_id` apenas) para os `feedIds` (até 20).
  3. `createSignedUrlsMap("avatars", memberAvatarPaths)` (pulando se vazio / aproveitando cache curto de URLs assinadas).
  4. `createSignedUrlsMap("checkin-photos", feedPhotoPaths)` (pulando se vazio / aproveitando cache curto de URLs assinadas).

---

### 2.4 Caches Efêmeros de Suporte

#### A. `SignedUrlCacheEntry` (Servidor — `src/lib/supabase/storage.ts`)
| Campo | Tipo | Regras |
|-------|------|--------|
| `key` | `string` | `${bucket}:${path}` |
| `signedUrl` | `string` | URL assinada gerada pelo Supabase Storage (validade 3600s). |
| `expiresAtMs` | `number` | `Date.now() + 10 * 60 * 1000` (TTL interno de 10 minutos, margem segura de 50 minutos antes da expiração real). |
| Limite de entradas | `max 500` | Evicção FIFO/LRU simples para uso controlado de memória. |

**Regra de Segurança Crítica**: `createSignedUrlsMap` só recebe `paths` já retornados por queries autenticadas protegidas por RLS (ou ownership validado). O cache nunca expõe caminhos a usuários não autorizados. Em novos uploads de avatar (`POST /api/uploads/avatar`), qualquer entrada antiga para o mesmo caminho é invalidada via `invalidateSignedUrlCache(bucket, path)`.

#### B. `BibleChapterCacheEntry` (Cliente — `src/lib/bible/client-cache.ts`)
| Campo | Tipo | Regras |
|-------|------|--------|
| `key` | `string` | `${translation}:${bookNumber}:${chapterNumber}` |
| `verses` | `BibleVerse[]` | Versículos retornados por `GET /api/bible/chapters/[translation]/[book]/[chapter]`. |
| `cachedAtMs` | `number` | Timestamp em memória de sessão (validade de 30 minutos na sessão). |
| Limite de entradas | `max 30` | Evicção LRU (remove o capítulo acessado há mais tempo). |

**Ciclo de Vida**: Vive apenas em memória RAM da aba do navegador (nunca em `localStorage`/`IndexedDB`, conforme Q4) e é limpo explicitamente via `clearBibleChapterMemoryCache()` no logout (`SC-007`).

#### C. `OptimisticNavState` (Cliente — `src/components/layout/NavigationProvider.tsx`)
| Campo | Tipo | Regras |
|-------|------|--------|
| `pendingHref` | `string \| null` | Rota de destino imediatamente marcada no clique/toque de um item de navegação. |
| `activeHref` | `string` | Derivado: `pendingHref ?? pathname`. |

**Transições de Estado**:
1. Usuário toca na aba `X` (com `X !== activeHref`) → `pendingHref = X` imediatamente (< 16ms).
2. Usuário toca rapidamente na aba `Y` antes de `X` concluir → `pendingHref = Y` sobrescreve imediatamente (`FR-010`).
3. `pathname` atualiza para a nova rota (ou navegação finaliza) → `pendingHref` retorna a `null` e o destaque acompanha `pathname`.
4. Fallback de segurança (timeout defensivo caso o usuário clique em algo cancelado ou haja erro) limpa `pendingHref` para evitar estado preso.
