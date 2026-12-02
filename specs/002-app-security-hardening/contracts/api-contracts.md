# API & Security Contracts: Blindagem de Segurança e Integridade do Semeia

**Feature**: `002-app-security-hardening`  
**Date**: 2026-12-02

---

## 1. Error Response & Anti-Leakage Contract (FR-008, FR-010, FR-013)

Todas as rotas retornam erros no envelope padronizado `{ error: { code, message } }` sem jamais expor mensagens brutas do PostgreSQL, Supabase Auth ou instruções internas de infraestrutura:

- `400 VALIDATION_ERROR`: erro de schema Zod (mensagens amigáveis em `pt-BR`).
- `401 UNAUTHORIZED`: sessão ausente ou expirada.
- `403 ACCOUNT_NOT_APPROVED`: usuário autenticado, porém `approval_status !== 'approved'`.
- `403 FORBIDDEN`: usuário aprovado sem permissão de recurso (ex.: não é admin do desafio ou da plataforma).
- `404 NOT_FOUND`: recurso inexistente ou fora do escopo do usuário (evita enumeração).
- `429 RATE_LIMITED`: limite de taxa atingido; inclui header `Retry-After: <seconds>`.

---

## 2. New Route Handlers

### 2.1 `POST /api/auth/signup` (FR-010, FR-013, FR-021, FR-026)
- **Auth**: Público (rate limited: `10 req / 15 min` por IP).
- **Request Body (Zod)**:
  ```json
  {
    "displayName": "Ana Silva",
    "email": "ana@exemplo.com",
    "password": "********",
    "acceptPrivacy": true
  }
  ```
  - `displayName`: `string().trim().min(2).max(80)`
  - `email`: `string().trim().email().max(254)`
  - `password`: `string().min(8).max(128)`
  - `acceptPrivacy`: `z.literal(true)`
- **Behavior**:
  1. Cria usuário via Supabase Auth passando `display_name`, `privacy_policy_version` (`CURRENT_PRIVACY_POLICY_VERSION`) e `privacy_accepted_at` (timestamp do servidor).
  2. Se e-mail já existir, retorna mensagem genérica sem confirmar a terceiros que o e-mail já possui conta (`200` ou `400` neutro conforme política de anti-enumeração, orientando a entrar caso já tenha conta).
  3. Trigger `handle_new_user` define `approval_status = 'approved'` se o e-mail estiver em `preapproved_emails` (ou `PLATFORM_ADMIN_EMAILS`), senão `'pending'`.
- **Response (`201`)**:
  ```json
  {
    "approvalStatus": "approved" | "pending",
    "requiresLogin": false
  }
  ```

### 2.2 `POST /api/auth/change-password` (FR-010, FR-018)
- **Auth**: Autenticado + aprovado (rate limited: `5 req / 15 min` por usuário).
- **Request Body (Zod)**:
  ```json
  {
    "currentPassword": "********",
    "newPassword": "********"
  }
  ```
  - `newPassword`: `string().min(8).max(128)` e diferente de `currentPassword`.
- **Behavior**: Verifica `currentPassword` antes de chamar `updateUser({ password: newPassword })`.
- **Response (`200`)**: `{ "updated": true }`.

### 2.3 `POST /api/uploads/avatar` e `POST /api/uploads/checkin-photo` (FR-007, FR-013, FR-015)
- **Auth**: Autenticado + aprovado (rate limited: `15 req / 5 min` por usuário).
- **Request**: `multipart/form-data`
  - `/api/uploads/avatar`: campo `file` (máx. 2 MB).
  - `/api/uploads/checkin-photo`: campos `file` (máx. 5 MB) e `challengeId` (UUID — valida membership ativa antes do upload).
- **Processing**:
  1. Valida magic bytes reais (JPEG, PNG ou WebP). Rejeita qualquer outro conteúdo com `400 INVALID_IMAGE_FORMAT`.
  2. Processa com `sharp` (`.rotate()` + re-encode limpo sem metadados EXIF/GPS, max dimensão razoável ex.: `512px` avatar / `1600px` foto de check-in, formato `image/webp`).
  3. Gera caminho seguro exclusivamente no servidor (`{userId}/avatar.webp` ou `{challengeId}/{userId}/{uuid}.webp`) e envia ao Storage via `service_role`.
- **Response (`201`)**:
  ```json
  {
    "path": "<challengeId>/<userId>/<uuid>.webp",
    "signedUrl": "https://..."
  }
  ```

### 2.4 `PATCH /api/checkins/[id]` (FR-003 — Edição restrita ao mesmo dia civil)
- **Auth**: Autenticado + aprovado + autor do check-in + membro do desafio (rate limited: `20 req / 5 min`).
- **Params**: `id` (UUID validado).
- **Request Body (Zod)**:
  ```json
  {
    "reflection": "Texto atualizado...",
    "highlightedVerseRef": "João 3:16",
    "highlightedVerseText": "Porque Deus amou o mundo..."
  }
  ```
- **Behavior**:
  - Atualiza **somente** `reflection`, `highlighted_verse_ref` e `highlighted_verse_text`.
  - Valida no servidor (e reforça via trigger `BEFORE UPDATE`) que `(now() AT TIME ZONE challenge.timezone)::date === checkin.checkin_date`.
  - Retorna `403 EDIT_WINDOW_EXPIRED` se for outro dia civil, ou `404` se não pertencer ao autor.
- **Response (`200`)**: `{ "checkin": { "id": "...", "reflection": "...", "highlightedVerseRef": "...", "highlightedVerseText": "..." } }`.

### 2.5 Platform Admin Endpoints (FR-020–FR-024, FR-027)
Todos exigem sessão autenticada + `is_platform_admin = true` (verificado no servidor contra `public.account_access`); retornam `403 FORBIDDEN` para qualquer outro usuário.

- **`GET /api/admin/users`**
  - Lista usuários (`pending`, `approved`, `rejected`, `blocked`) juntando `account_access` + `profiles.display_name`, ordenando pendentes mais antigos primeiro e incluindo flag `stalePending: boolean` (`created_at < now() - interval '30 days'`).
- **`PATCH /api/admin/users/[id]`**
  - Body: `{ "approvalStatus": "approved" | "rejected" | "blocked" }`
  - Recusa (`403`) se alvo for o próprio admin ou outro usuário com `is_platform_admin = true`.
  - Atualiza `approval_status`, `reviewed_by`, `reviewed_at`.
  - Ao bloquear, preserva integralmente `challenge_members`, `challenge_checkins` e histórico.
- **`DELETE /api/admin/users/[id]`**
  - Exclui definitivamente apenas contas em status `pending` ou `rejected` (nunca `approved` ativo nem `is_platform_admin`) removendo credencial em `auth.users` via `admin.auth.admin.deleteUser(id)` (cascata apaga `profiles` e `account_access`).
- **`GET /api/admin/preapproved-emails`**
  - Lista todos os e-mails em `public.preapproved_emails`.
- **`POST /api/admin/preapproved-emails`**
  - Body: `{ "emails": ["amigo1@exemplo.com", "amigo2@exemplo.com"], "note": "Célula" }` (aceita 1 a 50 e-mails por chamada).
  - Normaliza `lower(trim(email))`, insere com idempotência e aprova automaticamente qualquer conta `pending` existente com o mesmo e-mail.
  - Response (`201`): `{ "added": [...], "autoApprovedCount": 1 }`.
- **`DELETE /api/admin/preapproved-emails/[id]`**
  - Remove o e-mail da allowlist (retorna `404` se inexistente).

---

## 3. Hardened Existing Endpoints

| Endpoint | Security Hardening Applied |
| -------- | -------------------------- |
| `GET /api/bible/chapters/[translation]/[book]/[chapter]` | Exige `is_approved_user()`, aplica rate limit (`60/min`), valida `translation` contra `ALLOWED_TRANSLATION_CODES` antes do fetch externo (`400 INVALID_TRANSLATION`), grava cache via `service_role` (nunca RPC do cliente) |
| `POST /api/readings` | Exige `is_approved_user()`, aplica rate limit (`15/5min`), deduplica `chapters`, limita a máx. **30 capítulos únicos** e **20 desafios-alvo**, valida que `photoPath` corresponde estritamente a `{challengeId}/{user.id}/...`, insere `challenge_checkins` via `service_role` após validação completa, limpa foto órfã se falhar e remove mensagens brutas do Postgres |
| `POST /api/challenges` | Exige `is_approved_user()`, aplica rate limit (`10/10min`), remove mensagens brutas do Postgres |
| `PATCH /api/challenges/[id]` | Valida UUID `id`, exige `is_approved_user()`, mantém atualização estrita a `title`/`description` |
| `DELETE /api/challenges/[id]` | Valida UUID `id` e `memberUserId`, verifica linhas efetivamente deletadas com `.select("id")` — retorna `403`/`404` se 0 linhas afetadas (nunca `200` falso); trata erro de último admin com `409 LAST_ADMIN_CANNOT_LEAVE` |
| `GET /api/challenges/[id]/feed` | Valida UUID `id`, verifica membership explícita (`404` se não membro), sanitiza `limit` (`Number.isFinite`), valida `cursor` ISO timestamp |
| `GET /api/challenges/[id]/leaderboard` | Valida UUID `id`, exige `is_approved_user()` |
| `POST /api/challenges/[id]/invite/regenerate` | Valida UUID `id`, aplica rate limit (`10/10min`), usa `crypto.randomInt` (CSPRNG) |
| `POST /api/checkins/[id]/reactions` | Valida UUID `id`, aplica rate limit (`30/min`), remove erros crus |
| `GET/POST/DELETE /api/checkins/[id]/comments` | Valida UUIDs `id`/`commentId`, aplica rate limit (`30/min` no `POST`), verifica linhas deletadas com `.select("id")` no `DELETE` retornando `403`/`404` quando 0 linhas afetadas |
| `POST /api/invites/join` *(novo wrapper seguro para `join_challenge_by_invite`)* | Valida formato do código, aplica rate limit (`20/10min`), exige `is_approved_user()`, invoca RPC `join_challenge_by_invite` sem expor erros crus |

---

## 4. HTTP Security Headers Contract (`next.config.ts`, FR-016)

- **Todas as rotas (`/:path*`)**:
  - `X-Frame-Options: DENY`
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()`
  - `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` *(produção)*
  - `Content-Security-Policy`: `default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; img-src 'self' data: blob: <SUPABASE_ORIGIN>; connect-src 'self' <SUPABASE_ORIGIN>; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; font-src 'self' data:`
- **Rotas de convite (`/invite/:path*`)**:
  - Sobrescreve `Referrer-Policy: no-referrer` para garantir que códigos de convite nunca vazem no cabeçalho `Referer`.
