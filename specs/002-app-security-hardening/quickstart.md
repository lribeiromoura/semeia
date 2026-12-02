# Quickstart & Security Validation Guide: Blindagem do Semeia

**Feature**: `002-app-security-hardening`  
**References**: [spec.md](./spec.md) · [data-model.md](./data-model.md) · [api-contracts.md](./contracts/api-contracts.md) · [ui-security-flows.md](./contracts/ui-security-flows.md)

---

## 1. Pré-requisitos e Variáveis de Ambiente

Configure em `.env.local` (baseado em `.env.example`):

- `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` (já existentes)
- `SUPABASE_SERVICE_ROLE_KEY` *(estritamente server-only — nunca prefixar com `NEXT_PUBLIC_`)*
- `PLATFORM_ADMIN_EMAILS` *(ex.: `seu-email@exemplo.com` — define o(s) proprietário(s) administradores da plataforma)*
- `NEXT_PUBLIC_PRIVACY_CONTACT_EMAIL` *(e-mail de contato exibido em `/privacidade` para pedidos LGPD)*
- `NEXT_PUBLIC_PASSWORD_RECOVERY_ENABLED=false` *(mudar para `true` apenas quando SMTP estiver configurado em produção)*

Aplicar migrations do zero em ambiente local (ou via Supabase Cloud):

```bash
supabase db reset
npm install
npm run lint
npm run typecheck
npm test
npm audit --omit=dev
```

---

## 2. Cenários de Validação Ponta a Ponta

### Cenário A — Controle de Acesso Híbrido e Privacidade de Convites (US3, FR-020–FR-024, SC-008)
1. Acesse `/login` com o e-mail configurado em `PLATFORM_ADMIN_EMAILS` → confirme que entra diretamente aprovado e enxerga o atalho para `/admin/aprovacoes`.
2. No painel `/admin/aprovacoes`, adicione `amigo-vip@exemplo.com` na aba **Pré-autorizados**.
3. Em janela anônima, acesse `/invite/<CODIGO_REAL>` sem estar logado → valide que exibe **apenas tela genérica** sem título, descrição, datas ou número de membros (e inspecione header `Referrer-Policy: no-referrer`).
4. Cadastre `amigo-vip@exemplo.com` (com nome, senha ≥ 8 chars e consentimento LGPD marcado) → valide aprovação imediata e redirecionamento para onboarding + prévia do convite.
5. Em outra janela anônima, cadastre `desconhecido@exemplo.com` → valide redirecionamento obrigatório para `/aguardando-aprovacao`.
6. Usando o token de `desconhecido@exemplo.com`, tente chamar `GET /api/bible/chapters/NVT/43/3`, `GET /api/challenges` e `POST /api/invites/join` (e consulta direta ao PostgREST) → valide `403` / 0 linhas em todos.
7. Volte ao painel `/admin/aprovacoes`:
   - Aprove `desconhecido@exemplo.com` → clique "Verificar novamente" na sessão dele e confirme liberação imediata.
   - Bloqueie o usuário → confirme bloqueio imediato preservando eventual histórico de check-ins em desafios.
   - Crie uma conta pendente extra e use **Excluir definitivamente** → confirme remoção tanto de `profiles`/`account_access` quanto de `auth.users`.
   - Confirme que não há botão de auto-bloqueio nem de promoção de co-administrador.

### Cenário B — Anti-Fraude de Check-ins e Cache Bíblico (US1, FR-001–FR-004, SC-001)
1. Com um usuário aprovado comum, tente invocar diretamente `supabase.rpc("upsert_bible_chapter_cache", ...)` → deve falhar por permissão negada.
2. Tente `INSERT` direto via PostgREST em `challenge_checkins` → deve falhar por política RLS.
3. Envie `POST /api/readings` com 10 cópias de `João 3` → valide que apenas **1** capítulo único é gravado e pontuado; envie 31 capítulos distintos → valide `400 VALIDATION_ERROR`.
4. Edite a reflexão de um check-in criado **hoje** via `PATCH /api/checkins/[id]` → deve retornar `200`.
5. Tente alterar `checkin_date`, `matched_chapters_count` ou editar reflexão de um check-in de **ontem** → deve retornar erro de integridade / `403 EDIT_WINDOW_EXPIRED`.

### Cenário C — Isolamento entre Grupos e Avatares (US2, FR-005–FR-008, FR-028, SC-002)
1. Com dois usuários aprovados sem nenhum desafio em comum (Usuário A e Usuário B):
   - Usuário A tenta gerar Signed URL / baixar o avatar de Usuário B → negado pelo Storage RLS.
   - Usuário A tenta consultar `account_access` ou `email` de Usuário B → negado (0 linhas).
   - Usuário A tenta inserir reação ou comentário passando `checkin_id` de B com `challenge_id` de A → bloqueado pela FK composta.
   - Usuário A tenta enviar `POST /api/readings` anexando `photoPath` de outro desafio ou de outro usuário → bloqueado com `400`.
   - Usuário não-admin tenta `DELETE /api/challenges/[id]` ou `DELETE /api/checkins/[id]/comments` de outro membro → deve retornar `403`/`404` (nunca `200 { deleted: true }`).

### Cenário D — Open Redirect, Senha, Rate Limiting, Uploads EXIF e Headers (US4, US5, US7, SC-003–SC-007)
1. Acesse `/login?next=/\evil.com` e `/login?next=//evil.com` → após login, confirme redirecionamento para `/`.
2. Teste `GET /api/bible/chapters/INVALIDA/43/3` → deve retornar `400 INVALID_TRANSLATION` sem acionar Bolls.life.
3. Envie um arquivo `.txt` renomeado para `.jpg` em `POST /api/uploads/avatar` → deve retornar `400 INVALID_IMAGE_FORMAT`.
4. Envie uma foto JPEG com tags GPS/EXIF em `POST /api/uploads/checkin-photo`, baixe o arquivo armazenado e valide ausência total de tags EXIF/GPS.
5. Dispare rajada acima do limite em `POST /api/invites/join` ou `POST /api/checkins/[id]/comments` → valide resposta `429 RATE_LIMITED` com cabeçalho `Retry-After`.
6. Inspecione os headers HTTP de `/` e `/invite/TESTE123` → valide `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy` e `Referrer-Policy: no-referrer` em `/invite/*`.

### Cenário E — Premissas de LGPD e Consentimento (US6, FR-025–FR-028, SC-010)
1. Acesse `/privacidade` sem login e também pelo link no `/perfil` → valide exibição clara em `pt-BR` dos dados coletados, caráter sensível (convicção religiosa), retenção e canal do controlador.
2. Tente cadastrar conta sem marcar o checkbox de consentimento LGPD → botão/API bloqueia o envio.
3. Após cadastrar com o checkbox marcado, confirme na tabela `account_access` o registro de `privacy_policy_version` e `privacy_accepted_at` preenchidos pelo servidor.
4. No feed/ranking/configurações de um desafio com dois amigos, inspecione a UI e as respostas JSON das APIs → confirme que nenhum e-mail ou metadado de consentimento de terceiros é retornado.
