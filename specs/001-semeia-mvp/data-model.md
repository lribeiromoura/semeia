# Data Model & RLS Architecture: Semeia MVP

**Feature**: `001-semeia-mvp` | **Date**: 2026-12-01

## 1. Visão Geral das Entidades

```text
auth.users (Supabase Auth - Magic Link)
   │ 1:1
   ▼
profiles
   ├── 1:N ──► reading_logs (histórico pessoal imutável de leituras)
   │                │ 1:N (multi-desafio)
   │                ▼
   ├── 1:N ──► challenge_members ◄── N:1 ── challenges
   │                                           ├── 1:N ──► challenge_checkins
   │                                           │              ├── 1:N ──► checkin_reactions
   │                                           │              └── 1:N ──► checkin_comments
   │                                           └── N:1 (opc.) ──► reading_plan_templates
   │                                                                  └── 1:N ──► reading_plan_days
   │
bible_chapter_cache (cache compartilhado de capítulos da API externa)
```

---

## 2. Enums PostgreSQL

```sql
CREATE TYPE public.challenge_type AS ENUM (
  'free_consistency',
  'whole_bible',
  'testament',
  'books',
  'chapters',
  'reading_plan',
  'collective_goal'
);

CREATE TYPE public.scoring_mode AS ENUM (
  'active_days',
  'chapters_read',
  'bonus_points'
);

CREATE TYPE public.member_role AS ENUM (
  'admin',
  'member'
);

CREATE TYPE public.reading_source AS ENUM (
  'in_app',
  'physical'
);

CREATE TYPE public.reaction_type AS ENUM (
  'amen',
  'fire',
  'heart',
  'insight'
);
```

---

## 3. Tabelas e Campos

### 3.1 `public.profiles`
Criada automaticamente via trigger `on_auth_user_created` ao primeiro login via Magic Link.

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `id` | `uuid` | PK, FK → `auth.users(id) ON DELETE CASCADE` | ID do usuário |
| `display_name` | `text` | `NOT NULL DEFAULT ''` | Nome exibido no feed e ranking |
| `avatar_path` | `text` | nullable | Caminho no bucket `avatars` |
| `preferred_translation` | `text` | `NOT NULL DEFAULT 'NVI'` | Código da tradução PT-BR preferida |
| `theme_preference` | `text` | `NOT NULL DEFAULT 'system'` | `'light' \| 'dark' \| 'system'` |
| `onboarding_completed` | `boolean` | `NOT NULL DEFAULT false` | Controla redirecionamento inicial |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Criação |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Última atualização |

### 3.2 `public.reading_plan_templates` e `public.reading_plan_days`
Catálogo curado dos planos temáticos e cronológicos (ex.: `ordem-cronologica-365`, `evangelhos-40`, `sabedoria-31`, `parabolas-milagres-21`).

**`reading_plan_templates`**:
- `id` (`uuid`, PK)
- `slug` (`text`, `UNIQUE NOT NULL`)
- `title` (`text`, `NOT NULL`)
- `description` (`text`, `NOT NULL`)
- `category` (`text`, `NOT NULL` — `'chronological' | 'thematic'`)
- `total_days` (`integer`, `NOT NULL`)
- `total_chapters` (`integer`, `NOT NULL`)
- `created_at` (`timestamptz`)

**`reading_plan_days`**:
- `id` (`uuid`, PK)
- `plan_id` (`uuid`, FK → `reading_plan_templates(id) ON DELETE CASCADE`)
- `day_number` (`integer`, `NOT NULL`)
- `label` (`text`, nullable — ex.: `"Criação e Queda"`)
- `references_json` (`jsonb`, `NOT NULL` — array de `{ "book": 1, "chapter": 1 }`)
- `UNIQUE (plan_id, day_number)`

### 3.3 `public.challenges`

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | ID do desafio |
| `created_by` | `uuid` | FK → `profiles(id)`, `NOT NULL` | Criador original |
| `title` | `text` | `NOT NULL`, `char_length <= 80` | Nome do desafio |
| `description` | `text` | nullable, `char_length <= 400` | Descrição e motivação |
| `challenge_type` | `public.challenge_type` | `NOT NULL` | Modalidade escolhida |
| `scope_config` | `jsonb` | `NOT NULL DEFAULT '{}'` | Configuração tipada do escopo |
| `reading_plan_id` | `uuid` | nullable, FK → `reading_plan_templates(id)` | Quando `challenge_type = 'reading_plan'` |
| `scoring_mode` | `public.scoring_mode` | `NOT NULL DEFAULT 'active_days'` | Regra do ranking |
| `scoring_config` | `jsonb` | `NOT NULL DEFAULT '{}'` | Parâmetros da pontuação (ver abaixo) |
| `daily_min_chapters` | `integer` | `NOT NULL DEFAULT 1`, `CHECK >= 1` | Mínimo diário para contar dia ativo/streak |
| `collective_goal_chapters` | `integer` | nullable, `CHECK > 0` | Obrigatório se `collective_goal`, opcional nos demais |
| `start_date` | `date` | `NOT NULL` | Data de início (no fuso do desafio) |
| `end_date` | `date` | `NOT NULL`, `CHECK (end_date >= start_date)` | Data de término |
| `timezone` | `text` | `NOT NULL DEFAULT 'America/Sao_Paulo'` | Fuso IANA do desafio |
| `invite_code` | `text` | `UNIQUE NOT NULL` | Código curto de convite (8 chars alfanuméricos sem ambiguidade) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Criação |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Atualização |

**Estrutura de `scope_config` (JSONB validado por Zod)**:
- `free_consistency`: `{ "kind": "free_consistency" }`
- `whole_bible`: `{ "kind": "whole_bible" }`
- `testament`: `{ "kind": "testament", "testament": "OT" | "NT" }`
- `books`: `{ "kind": "books", "bookNumbers": [43] }`
- `chapters`: `{ "kind": "chapters", "chapters": [{ "book": 19, "chapter": 23 }, { "book": 19, "chapter": 91 }] }`
- `reading_plan`: `{ "kind": "reading_plan", "planSlug": "evangelhos-40" }`
- `collective_goal`: `{ "kind": "collective_goal", "baseScope": "any" | "OT" | "NT" | "books", "bookNumbers": [] }`

**Estrutura de `scoring_config` (JSONB para `bonus_points`)**:
```json
{
  "pointsPerChapter": 10,
  "dailyChapterCap": 3,
  "streakBonus": 5,
  "reflectionBonus": 5
}
```

### 3.4 `public.challenge_members`

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `challenge_id` | `uuid` | PK parte 1, FK → `challenges(id) ON DELETE CASCADE` | Desafio |
| `user_id` | `uuid` | PK parte 2, FK → `profiles(id) ON DELETE CASCADE` | Membro |
| `role` | `public.member_role` | `NOT NULL DEFAULT 'member'` | `admin` ou `member` |
| `joined_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Data de entrada |

### 3.5 `public.reading_logs`
Registro pessoal da leitura realizada (desacoplado dos desafios, permitindo histórico pessoal + reuso multi-desafio).

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | ID da leitura |
| `user_id` | `uuid` | FK → `profiles(id) ON DELETE CASCADE`, `NOT NULL` | Autor |
| `chapters_json` | `jsonb` | `NOT NULL` | Array não-vazio de `{ "book": number, "chapter": number }` |
| `chapters_count` | `integer` | `NOT NULL`, `CHECK >= 1` | Quantidade de capítulos lidos neste registro |
| `translation_code` | `text` | `NOT NULL DEFAULT 'NVI'` | Tradução usada |
| `source` | `public.reading_source` | `NOT NULL` | `'in_app'` ou `'physical'` |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Timestamp real do servidor |

### 3.6 `public.challenge_checkins`
Publicação de uma leitura dentro de um desafio específico.

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | ID do check-in |
| `challenge_id` | `uuid` | FK → `challenges(id) ON DELETE CASCADE`, `NOT NULL` | Desafio |
| `user_id` | `uuid` | FK → `profiles(id) ON DELETE CASCADE`, `NOT NULL` | Participante |
| `reading_log_id` | `uuid` | FK → `reading_logs(id) ON DELETE CASCADE`, `NOT NULL` | Leitura de origem |
| `checkin_date` | `date` | `NOT NULL` | Data civil estrita no fuso do desafio (`(now() AT TIME ZONE timezone)::date`) |
| `matched_chapters_json` | `jsonb` | `NOT NULL` | Subconjunto de capítulos válidos para este desafio |
| `matched_chapters_count` | `integer` | `NOT NULL`, `CHECK >= 1` | Total de capítulos válidos contabilizados |
| `highlighted_verse_ref` | `text` | nullable | Ex.: `"João 3:16"` |
| `highlighted_verse_text` | `text` | nullable | Texto do versículo destacado |
| `reflection` | `text` | nullable, `char_length <= 500` | Reflexão curta |
| `photo_path` | `text` | nullable | Caminho no bucket privado `checkin-photos` (`{challenge_id}/{user_id}/{checkin_id}.webp`) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Timestamp de publicação |

**Constraints & Índices**:
- `UNIQUE (challenge_id, reading_log_id)` — impede publicar a mesma leitura duas vezes no mesmo desafio.
- `INDEX idx_checkins_challenge_created ON challenge_checkins (challenge_id, created_at DESC)` — acelera feed paginado.
- `INDEX idx_checkins_challenge_user_date ON challenge_checkins (challenge_id, user_id, checkin_date)` — acelera ranking e streak.

### 3.7 `public.checkin_reactions`

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | ID |
| `checkin_id` | `uuid` | FK → `challenge_checkins(id) ON DELETE CASCADE`, `NOT NULL` | Check-in alvo |
| `challenge_id` | `uuid` | FK → `challenges(id) ON DELETE CASCADE`, `NOT NULL` | Desnormalizado para RLS rápido sem joins profundos |
| `user_id` | `uuid` | FK → `profiles(id) ON DELETE CASCADE`, `NOT NULL` | Autor da reação |
| `reaction_type` | `public.reaction_type` | `NOT NULL` | `'amen' \| 'fire' \| 'heart' \| 'insight'` |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Criação |

- `UNIQUE (checkin_id, user_id, reaction_type)`

### 3.8 `public.checkin_comments`

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `id` | `uuid` | PK, `DEFAULT gen_random_uuid()` | ID |
| `checkin_id` | `uuid` | FK → `challenge_checkins(id) ON DELETE CASCADE`, `NOT NULL` | Check-in alvo |
| `challenge_id` | `uuid` | FK → `challenges(id) ON DELETE CASCADE`, `NOT NULL` | Desnormalizado para RLS rápido |
| `user_id` | `uuid` | FK → `profiles(id) ON DELETE CASCADE`, `NOT NULL` | Autor do comentário |
| `content` | `text` | `NOT NULL`, `char_length(trim(content)) BETWEEN 1 AND 300` | Texto do comentário |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Criação |

### 3.9 `public.bible_chapter_cache`

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `provider` | `text` | PK parte 1 | Ex.: `'bolls-life'` |
| `translation_code` | `text` | PK parte 2 | Ex.: `'NVI'` |
| `book_number` | `smallint` | PK parte 3, `CHECK BETWEEN 1 AND 66` | Livro 1..66 |
| `chapter_number` | `smallint` | PK parte 4, `CHECK >= 1` | Capítulo |
| `verses_json` | `jsonb` | `NOT NULL` | Array de `{ "verse": number, "text": string }` |
| `fetched_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Timestamp do cache |

---

## 4. Funções Auxiliares & Políticas RLS

### Funções `SECURITY DEFINER`
```sql
CREATE OR REPLACE FUNCTION public.is_challenge_member(p_challenge_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.challenge_members
    WHERE challenge_id = p_challenge_id
      AND user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_challenge_admin(p_challenge_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.challenge_members
    WHERE challenge_id = p_challenge_id
      AND user_id = auth.uid()
      AND role = 'admin'
  );
$$;
```

### Matriz de Políticas RLS

| Tabela | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| `profiles` | Próprio perfil OU perfis de usuários que compartilham algum desafio com `auth.uid()` | Via trigger de `auth.users` | Apenas `id = auth.uid()` | Negado |
| `reading_plan_templates` / `reading_plan_days` | Qualquer usuário autenticado | Negado (apenas migration/seed) | Negado | Negado |
| `challenges` | Apenas `is_challenge_member(id)` (preview de convite via RPC segura) | Usuário autenticado (`created_by = auth.uid()`) | Apenas `is_challenge_admin(id)` | Apenas `is_challenge_admin(id)` |
| `challenge_members` | Apenas `is_challenge_member(challenge_id)` | Via RPC `join_challenge_by_invite` ou trigger ao criar desafio | Apenas `is_challenge_admin(challenge_id)` | Próprio membro (sair) OU `is_challenge_admin(challenge_id)` |
| `reading_logs` | Apenas `user_id = auth.uid()` | Apenas `user_id = auth.uid()` | Negado (imutável) | Apenas `user_id = auth.uid()` |
| `challenge_checkins` | Apenas `is_challenge_member(challenge_id)` | `user_id = auth.uid()` AND `is_challenge_member(challenge_id)` (preferencialmente via RPC/server que calcula `checkin_date` estrito) | Apenas `user_id = auth.uid()` (somente `reflection` / `highlighted_verse_*`) | `user_id = auth.uid()` OU `is_challenge_admin(challenge_id)` |
| `checkin_reactions` | Apenas `is_challenge_member(challenge_id)` | `user_id = auth.uid()` AND `is_challenge_member(challenge_id)` | Negado | `user_id = auth.uid()` |
| `checkin_comments` | Apenas `is_challenge_member(challenge_id)` | `user_id = auth.uid()` AND `is_challenge_member(challenge_id)` | Negado | `user_id = auth.uid()` OU `is_challenge_admin(challenge_id)` |
| `bible_chapter_cache` | Qualquer usuário autenticado | Apenas servidor (Route Handler / função) | Apenas servidor | Negado |

---

## 5. Supabase Storage

- **Bucket `checkin-photos` (Privado)**:
  - Path padrão: `{challenge_id}/{user_id}/{filename}`.
  - `INSERT`: `auth.uid()` é membro de `challenge_id` (primeiro segmento do path) e `user_id = auth.uid()` (segundo segmento).
  - `SELECT`: `is_challenge_member(storage.foldername(name)[1]::uuid)` — fotos entregues via Signed URLs de curta duração no feed.
  - `DELETE`: autor ou admin do desafio.
  - Restrições: `file_size_limit = 5242880` (5 MB), `allowed_mime_types = ['image/jpeg', 'image/png', 'image/webp']`.
- **Bucket `avatars` (Privado ou Autenticado)**:
  - Path padrão: `{user_id}/avatar.{ext}`.
  - `INSERT/UPDATE/DELETE`: apenas `user_id = auth.uid()`.
  - `SELECT`: usuários autenticados.
