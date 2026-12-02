# Data Model & Security Schema: Blindagem de Segurança e Integridade do Semeia

**Feature**: `002-app-security-hardening`  
**Date**: 2026-12-02  
**Compatibility**: Additive SQL migrations in `supabase/migrations/` (Supabase Local CLI/Docker & Supabase Cloud PostgreSQL 15+)

---

## 1. New Enum & Tables

### 1.1 `public.approval_status` (Enum)
Valores: `'pending'`, `'approved'`, `'rejected'`, `'blocked'`.

**Transições válidas de estado**:
```text
(signup fora da allowlist) ──▶ pending
(signup na allowlist)      ──▶ approved
pending   ──▶ approved  (admin aprova ou adiciona e-mail na allowlist)
pending   ──▶ rejected  (admin recusa)
pending   ──▶ blocked   (admin bloqueia para impedir recadastro)
pending   ──▶ [DELETE]  (admin exclui definitivamente perfil + credencial)
rejected  ──▶ approved  (admin reaprova)
rejected  ──▶ blocked   (admin bloqueia)
rejected  ──▶ [DELETE]  (admin exclui definitivamente perfil + credencial)
approved  ──▶ blocked   (admin revoga acesso; histórico em desafios preservado)
blocked   ──▶ approved  (admin reaprova)
```
> **Invariante**: Contas com `is_platform_admin = true` nunca podem transicionar para `rejected`, `blocked` ou `[DELETE]` pela aplicação.

---

### 1.2 `public.account_access`
Isola metadados sensíveis de acesso, papel global e consentimento LGPD fora de `public.profiles` (garantindo `FR-028`: colegas de desafio nunca leem e-mail ou consentimento via PostgREST).

| Column | Type | Constraints | Notes |
| ------ | ---- | ----------- | ----- |
| `user_id` | `uuid` | `PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE` | 1:1 com `auth.users` e `profiles` |
| `email` | `text` | `NOT NULL CHECK (email = lower(trim(email)) AND char_length(email) > 3)` | Normalizado de `auth.users.email` |
| `approval_status` | `public.approval_status` | `NOT NULL DEFAULT 'pending'` | `'approved'` automático se e-mail estiver em `preapproved_emails` |
| `is_platform_admin` | `boolean` | `NOT NULL DEFAULT false` | Somente alterável via bootstrap server-side (`PLATFORM_ADMIN_EMAILS`) |
| `privacy_policy_version` | `text` | `NULL CHECK (privacy_policy_version IS NULL OR char_length(privacy_policy_version) <= 32)` | Ex.: `'2026-12-01'` |
| `privacy_accepted_at` | `timestamptz` | `NULL` | Timestamp server-side do consentimento explícito |
| `reviewed_by` | `uuid` | `NULL REFERENCES auth.users(id) ON DELETE SET NULL` | Admin que aprovou/recusou/bloqueou |
| `reviewed_at` | `timestamptz` | `NULL` | Data/hora da última revisão |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Data da solicitação/cadastro (base do alerta `> 30 dias`) |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Trigger `set_updated_at()` |

**Índices**:
- `idx_account_access_status_created ON public.account_access (approval_status, created_at ASC)`
- `idx_account_access_email ON public.account_access (email)`

**Backfill na migration**:
- Contas pré-existentes em `auth.users` antes da ativação desta migration são inseridas em `public.account_access` com `approval_status = 'approved'` para evitar trancamento acidental de usuários já ativos.

---

### 1.3 `public.preapproved_emails`
Lista de e-mails pré-autorizados pelo administrador da plataforma (allowlist híbrida).

| Column | Type | Constraints | Notes |
| ------ | ---- | ----------- | ----- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Identificador |
| `email` | `text` | `NOT NULL UNIQUE CHECK (email = lower(trim(email)) AND position('@' in email) > 1)` | Sempre normalizado |
| `note` | `text` | `NULL CHECK (note IS NULL OR char_length(note) <= 120)` | Rótulo opcional (ex.: nome do amigo) |
| `added_by` | `uuid` | `NULL REFERENCES auth.users(id) ON DELETE SET NULL` | Admin que incluiu |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Data de inclusão |

**Regra automática ao inserir em `preapproved_emails`**:
- Se já existir conta em `public.account_access` com `email = NEW.email` e `approval_status = 'pending'`, atualiza automaticamente para `approval_status = 'approved'`, `reviewed_by = NEW.added_by`, `reviewed_at = now()`.

---

### 1.4 `public.rate_limit_buckets`
Armazenamento leve de janelas de taxa no PostgreSQL (compatível com local e serverless sem Redis).

| Column | Type | Constraints | Notes |
| ------ | ---- | ----------- | ----- |
| `bucket_key` | `text` | `PRIMARY KEY` | Ex.: `invite_join:<user_id>` ou `auth_signup:<ip_hash>` |
| `window_start` | `timestamptz` | `NOT NULL` | Início da janela atual |
| `request_count` | `integer` | `NOT NULL DEFAULT 1 CHECK (request_count >= 1)` | Contador na janela |
| `expires_at` | `timestamptz` | `NOT NULL` | Para expurgo periódico |

**Índice**:
- `idx_rate_limit_buckets_expires ON public.rate_limit_buckets (expires_at)`

**RLS**: Habilitado com **zero políticas** para `anon`/`authenticated` (acessível exclusivamente via função `public.consume_rate_limit` atribuída somente a `service_role`).

---

## 2. Hardening of Existing Tables & Constraints

### 2.1 `public.profiles`
- Mantém **apenas** atributos exibíveis em grupos: `id`, `display_name`, `avatar_path`, `preferred_translation`, `theme_preference`, `onboarding_completed`, `created_at`, `updated_at`.
- **Novo CHECK**: `avatar_path IS NULL OR (avatar_path LIKE (id::text || '/%') AND avatar_path NOT LIKE '%..%' AND avatar_path ~ '^[0-9a-fA-F-]{36}/[a-zA-Z0-9._-]+$')`.

### 2.2 `public.challenges`
- `invite_code` default continua usando `public.generate_invite_code()`, agora reescrita com `extensions.gen_random_bytes(8)` (CSPRNG via `pgcrypto`) e `SET search_path = public, extensions`.
- **Novo Trigger `trg_challenges_guard_integrity` (`BEFORE INSERT OR UPDATE`)**:
  - Valida que `NEW.timezone` existe em `pg_timezone_names`.
  - Em `UPDATE`: impede alteração de `created_by` e `challenge_type` (`RAISE EXCEPTION`).

### 2.3 `public.challenge_members`
- **Novo Trigger `trg_challenge_members_guard_last_admin` (`BEFORE UPDATE OR DELETE`)**:
  - Em `UPDATE`: bloqueia alteração de `challenge_id` ou `user_id`.
  - Em `UPDATE` (quando `OLD.role = 'admin'` e `NEW.role <> 'admin'`) ou `DELETE` (quando `OLD.role = 'admin'` e o desafio ainda existe em `public.challenges`, evitando bloquear `ON DELETE CASCADE` da exclusão do desafio): verifica com lock na linha do desafio (`SELECT 1 FROM public.challenges WHERE id = OLD.challenge_id FOR UPDATE`) se ainda restará pelo menos 1 outro `admin`. Caso contrário, `RAISE EXCEPTION 'O desafio precisa manter pelo menos um administrador ativo.'`.

### 2.4 `public.reading_logs`
- **Novos CHECKs**:
  - `chapters_count = jsonb_array_length(chapters_json)`
  - `chapters_count BETWEEN 1 AND 30`

### 2.5 `public.challenge_checkins`
- **Nova constraint**: `UNIQUE (id, challenge_id)` (suporta FK composta das interações sociais).
- **Novos CHECKs**:
  - `matched_chapters_count = jsonb_array_length(matched_chapters_json)`
  - `matched_chapters_count BETWEEN 1 AND 30`
  - `photo_path IS NULL OR (photo_path LIKE (challenge_id::text || '/' || user_id::text || '/%') AND photo_path NOT LIKE '%..%' AND photo_path ~ '^[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}/[a-zA-Z0-9._-]+$')`
- **Trigger `trg_enforce_strict_checkin_date` (`BEFORE INSERT`) atualizado**:
  - Valida que `reading_logs` referenciado por `NEW.reading_log_id` pertence a `NEW.user_id`.
  - Valida que o desafio existe e calcula `v_today := (now() AT TIME ZONE v_timezone)::date`.
  - Valida que `v_today BETWEEN start_date AND end_date` e força `NEW.checkin_date := v_today`.
- **Novo Trigger `trg_guard_checkin_same_day_update` (`BEFORE UPDATE`)**:
  - Bloqueia alteração de qualquer coluna imutável: `id`, `challenge_id`, `user_id`, `reading_log_id`, `checkin_date`, `matched_chapters_json`, `matched_chapters_count`, `photo_path`, `created_at`.
  - Carrega `timezone` do desafio e verifica `(now() AT TIME ZONE v_timezone)::date = OLD.checkin_date`. Se diferente, `RAISE EXCEPTION 'Reflexão e versículo destacado só podem ser editados no mesmo dia do check-in.'`.

### 2.6 `public.checkin_reactions` e `public.checkin_comments`
- Substituir a FK isolada de `checkin_id` por FK composta:
  - `FOREIGN KEY (checkin_id, challenge_id) REFERENCES public.challenge_checkins(id, challenge_id) ON DELETE CASCADE`
- Garante fisicamente no banco que nenhuma reação ou comentário pode apontar para um check-in de outro desafio.

---

## 3. Hardened RLS & Function Privilege Matrix

### 3.1 Security Helper Functions (`SECURITY DEFINER`, `SET search_path = public`)
Todas as funções abaixo têm `REVOKE ALL ON FUNCTION ... FROM PUBLIC, anon`:

| Function | Executable By | Behavior |
| -------- | ------------- | -------- |
| `public.is_approved_user()` | `authenticated` | `EXISTS (SELECT 1 FROM public.account_access WHERE user_id = auth.uid() AND approval_status = 'approved')` |
| `public.is_platform_admin()` | `authenticated` | `EXISTS (SELECT 1 FROM public.account_access WHERE user_id = auth.uid() AND is_platform_admin = true AND approval_status = 'approved')` |
| `public.is_challenge_member(uuid)` | `authenticated` | `public.is_approved_user() AND EXISTS (... challenge_members ...)` |
| `public.is_challenge_admin(uuid)` | `authenticated` | `public.is_approved_user() AND EXISTS (... challenge_members ... role = 'admin')` |
| `public.shares_challenge_with(uuid)` | `authenticated` | `public.is_approved_user() AND EXISTS (... cm1 JOIN cm2 ...)` |
| `public.get_challenge_preview_by_invite(text)` | `authenticated` (**revogado de `anon`**) | Retorna `NULL` se `NOT public.is_approved_user()`; caso contrário retorna resumo do desafio |
| `public.join_challenge_by_invite(text)` | `authenticated` | Exige `auth.uid() IS NOT NULL AND public.is_approved_user()` antes de inserir em `challenge_members` |
| `public.upsert_bible_chapter_cache(...)` | **`service_role` apenas** (revogado de `PUBLIC`, `anon`, `authenticated`) | Somente o servidor grava cache após busca oficial |
| `public.consume_rate_limit(text, integer, integer)` | **`service_role` apenas** | Incrementa/verifica bucket atômico e retorna `{ allowed, remaining, retry_after_seconds }` |
| `public.generate_invite_code()` | `authenticated`, `service_role` | CSPRNG via `extensions.gen_random_bytes(8)` com `SET search_path = public, extensions` |
| `public.set_updated_at()` | trigger interno | Atualizada com `SET search_path = public` |

### 3.2 Table RLS Matrix (Resumo pós-blindagem)

| Table | `SELECT` | `INSERT` | `UPDATE` | `DELETE` |
| ----- | -------- | -------- | -------- | -------- |
| `profiles` | `id = auth.uid() OR shares_challenge_with(id) OR is_platform_admin()` | *(trigger only)* | `id = auth.uid() AND is_approved_user()` | *(cascade only)* |
| `account_access` | `user_id = auth.uid() OR is_platform_admin()` | *(trigger only)* | *(service_role only)* | *(cascade only)* |
| `preapproved_emails` | `is_platform_admin()` | *(service_role only)* | *(none)* | *(service_role only)* |
| `rate_limit_buckets` | *(none — service_role only)* | *(none)* | *(none)* | *(none)* |
| `reading_plan_templates` | `is_approved_user()` | *(none)* | *(none)* | *(none)* |
| `reading_plan_days` | `is_approved_user()` | *(none)* | *(none)* | *(none)* |
| `bible_chapter_cache` | `is_approved_user()` | *(service_role only)* | *(service_role only)* | *(none)* |
| `challenges` | `is_challenge_member(id)` | `is_approved_user() AND created_by = auth.uid()` | `is_challenge_admin(id)` *(trigger protege imutáveis)* | `is_challenge_admin(id)` |
| `challenge_members` | `is_challenge_member(challenge_id)` | *(RPC / trigger only)* | `is_challenge_admin(challenge_id)` *(trigger protege último admin)* | `is_approved_user() AND (user_id = auth.uid() OR is_challenge_admin(challenge_id))` *(trigger protege último admin)* |
| `reading_logs` | `is_approved_user() AND user_id = auth.uid()` | `is_approved_user() AND user_id = auth.uid()` | *(none)* | `is_approved_user() AND user_id = auth.uid()` |
| `challenge_checkins` | `is_challenge_member(challenge_id)` | **(removido do cliente — via `/api/readings` + `service_role`)** | `user_id = auth.uid() AND is_challenge_member(challenge_id)` *(trigger permite só reflexão/versículo no mesmo dia)* | `is_approved_user() AND (user_id = auth.uid() OR is_challenge_admin(challenge_id))` |
| `checkin_reactions` | `is_challenge_member(challenge_id)` | `user_id = auth.uid() AND is_challenge_member(challenge_id)` *(FK composta garante mesmo desafio)* | *(none)* | `is_approved_user() AND user_id = auth.uid()` |
| `checkin_comments` | `is_challenge_member(challenge_id)` | `user_id = auth.uid() AND is_challenge_member(challenge_id)` *(FK composta garante mesmo desafio)* | *(none)* | `is_approved_user() AND (user_id = auth.uid() OR is_challenge_admin(challenge_id))` |

### 3.3 Storage Policies (`storage.objects`)
- **Uploads diretos pelo cliente revogados**: políticas `INSERT`/`UPDATE` de `checkin-photos` e `avatars` para `authenticated` são removidas (uploads passam por `/api/uploads/avatar` e `/api/uploads/checkin-photo` via `service_role` após validação de magic bytes + remoção de EXIF/GPS com `sharp`).
- **`checkin-photos` SELECT**: `bucket_id = 'checkin-photos' AND is_approved_user() AND (storage.foldername(name))[1] ~ '<STRICT_UUID>' AND is_challenge_member(((storage.foldername(name))[1])::uuid)`.
- **`checkin-photos` DELETE**: `bucket_id = 'checkin-photos' AND is_approved_user() AND (storage.foldername(name))[1] ~ '<STRICT_UUID>' AND ((storage.foldername(name))[2] = auth.uid()::text OR is_challenge_admin(((storage.foldername(name))[1])::uuid))`.
- **`avatars` SELECT**: `bucket_id = 'avatars' AND is_approved_user() AND ((storage.foldername(name))[1] = auth.uid()::text OR ((storage.foldername(name))[1] ~ '<STRICT_UUID>' AND shares_challenge_with(((storage.foldername(name))[1])::uuid)))`.
- **`avatars` DELETE**: `bucket_id = 'avatars' AND is_approved_user() AND (storage.foldername(name))[1] = auth.uid()::text`.
