# Contracts: Navegação Otimista, Cache de Sessão e Invalidação

**Feature**: `003-tab-navigation-performance` | **Date**: 2026-12-02

Este documento define os contratos de interface (UI, rotas HTTP, cookies e invalidação de cache) para garantir troca rápida de abas, frescor após ações do usuário e preservação integral da segurança.

---

## 1. Contrato de Navegação Otimista & Estados de Carregamento (`FR-001`, `FR-002`, `FR-010`)

### 1.1 `NavigationProvider` + `BottomNav` + `DesktopSidebar`

- **Entrada**: clique ou toque em qualquer item primário (`/` Início, `/desafios` Desafios, `/biblia` Bíblia, `/perfil` Perfil, `/admin/aprovacoes` Aprovações).
- **Garantia de Resposta Visual (`SC-001`)**:
  - O destaque ativo (`text-primary` no `BottomNav`; `bg-accent text-accent-foreground` no `DesktopSidebar`) atualiza sincronamente no evento de clique/toque (`< 16ms`, muito abaixo da meta de `100ms`).
  - Se o destino clicado já corresponde à rota ativa atual, nenhum estado pendente é disparado.
  - Em cliques rápidos consecutivos (`A → B → C`), `pendingHref` reflete sempre o último destino (`C`); ao estabilizar `pathname`, o estado pendente é limpo.
- **Aquecimento Suave (*Idle Prefetch*)**:
  - Após a montagem inicial do `AppShell`, durante tempo ocioso do navegador (`requestIdleCallback` com fallback `setTimeout(..., 800)`), o cliente chama `router.prefetch()` de forma espaçada para as abas principais adjacentes (`/`, `/desafios`, `/biblia`, `/perfil`), evitando disputa com a renderização inicial da primeira página.
  - No `onMouseEnter` (desktop) ou `onTouchStart` (mobile) de qualquer aba principal, `router.prefetch(href)` pode ser reforçado sem bloquear a thread principal.

### 1.2 Fronteiras de `loading.tsx` e `error.tsx`

Cada seção abaixo DEVE expor um `loading.tsx` com esqueleto coerente (usando `@/components/ui/skeleton`), mantendo `AppShell` (header mobile, `BottomNav` e `DesktopSidebar`) montado e interativo durante o carregamento:

| Rota | Arquivo `loading.tsx` | Estrutura do Esqueleto |
|------|-----------------------|------------------------|
| `/` | `src/app/(app)/loading.tsx` | Cabeçalho + grid 3 cards de métricas + 2 botões de ação + lista de desafios ativos + cards de histórico |
| `/desafios` | `src/app/(app)/desafios/loading.tsx` | Cabeçalho + botões + barra de 3 abas + 3 cards de desafio |
| `/desafios/[id]` | `src/app/(app)/desafios/[id]/loading.tsx` | Banner do desafio + stats 3 colunas + layout responsivo (abas mobile / 2 colunas desktop 680px + 340px) |
| `/biblia` | `src/app/(app)/biblia/loading.tsx` | Cabeçalho + card "Continuar leitura" + grid de livros |
| `/biblia/[book]/[chapter]` | `src/app/(app)/biblia/[book]/[chapter]/loading.tsx` | Barra superior do leitor + título do capítulo + 10 linhas de versículos |
| `/perfil` | `src/app/(app)/perfil/loading.tsx` | Cabeçalho + card de avatar/formulário + card de segurança |
| `/admin/aprovacoes` | `src/app/(app)/admin/aprovacoes/loading.tsx` | Cabeçalho + barra de abas + cards de solicitações |

**Fronteira de Erro (`src/app/(app)/error.tsx`)**:
- Captura falhas de rede ou exceções transitórias ao trocar de aba sem travar `BottomNav` nem `DesktopSidebar`.
- Exibe mensagem amigável em português (`pt-BR`) sem detalhes internos de infraestrutura, com botão **"Tentar novamente"** (`reset()`) e link secundário para `/`.

---

## 2. Contrato de Cache do Roteador (`next.config.ts`) e Matriz de Invalidação (`FR-006`, `FR-007`, `SC-002`, `SC-006`)

### 2.1 Configuração de `experimental.staleTimes`

```ts
experimental: {
  staleTimes: {
    dynamic: 45,
    static: 45,
  },
}
```

- **Revisitas dentro de 45s** (sem mutação do usuário): atendidas diretamente do Client Router Cache (`< 100ms` típico, `< 300ms` p95 — `SC-002`).
- **Após 45s**: próxima navegação busca dados atualizados do servidor automaticamente (mantendo novidades de outros participantes razoavelmente frescas e respeitando o teto de 60s para propagação de bloqueio na navegação — `FR-006`, `FR-011`).

### 2.2 Matriz Obrigatória de Invalidação Após Ações de Escrita (`FR-007`, `SC-006`)

Toda ação de escrita abaixo DEVE invalidar o Client Router Cache (`router.refresh()`) no cliente (e, nas rotas HTTP mutáveis do servidor, acionar `revalidatePath` nas rotas afetadas):

| Ação do Usuário | Origem (Cliente) | Rota API / Operação | Invalidação Obrigatória |
|-----------------|------------------|---------------------|-------------------------|
| Registrar leitura / check-in | `CheckinPublishModal.tsx` | `POST /api/readings` | `router.refresh()` + `revalidatePath("/")`, `revalidatePath("/desafios")`, `revalidatePath("/biblia")`, `revalidatePath("/desafios/[id]")` |
| Editar reflexão/versículo do check-in | `FeedList.tsx` | `PATCH /api/checkins/[id]` | `router.refresh()` + `revalidatePath("/desafios/[id]")` |
| Alternar reação em check-in | `FeedList.tsx` | `POST /api/checkins/[id]/reactions` | Atualização otimista local + `router.refresh()` (não bloqueante) |
| Criar / excluir comentário | `CommentsModal.tsx` | `POST / DELETE /api/checkins/[id]/comments` | Atualização de contagem local + `router.refresh()` (não bloqueante) |
| Criar desafio | `CreateChallengeWizard.tsx` | `POST /api/challenges` | `router.push("/desafios/[id]")` + `router.refresh()` + `revalidatePath("/")`, `revalidatePath("/desafios")` |
| Entrar em desafio por convite | `InviteJoinClient.tsx` | `POST /api/invites/join` | `router.push("/desafios/[id]")` + `router.refresh()` + `revalidatePath("/")`, `revalidatePath("/desafios")` |
| Editar / sair / excluir desafio / gerenciar membros | `ChallengeSettingsClient.tsx` | `PATCH / DELETE /api/challenges/[id]` | `router.refresh()` (+ `router.push("/desafios")` ao sair/excluir) + `revalidatePath("/")`, `revalidatePath("/desafios")` |
| Atualizar nome, avatar ou tradução preferida | `ProfileFormClient.tsx` | `POST /api/uploads/avatar` + update `profiles` | `invalidateSignedUrlCache` no upload + `router.refresh()` |
| Alterar tema no perfil | `ProfileFormClient.tsx` | update `profiles.theme_preference` | `router.refresh()` (não bloqueante) |
| Aprovar / recusar / bloquear / excluir usuário ou pré-autorizados | `AdminApprovalsClient.tsx` | `PATCH / DELETE /api/admin/users/[id]`, `POST / DELETE /api/admin/preapproved-emails` | `router.refresh()` + `revalidatePath("/admin/aprovacoes")` |
| Sair da conta (Logout) | `ProfileFormClient.tsx`, `ApprovalStatusClient.tsx` | `POST /api/auth/logout` | Limpar cookie `semeia_access_ctx` + limpar cache em memória da Bíblia + `window.location.assign("/login")` |

---

## 3. Contrato do Endpoint `POST /api/auth/logout` (`FR-011`, `SC-007`)

### Request
- **Method**: `POST`
- **Path**: `/api/auth/logout`
- **Auth**: Opcional (idempotente — funciona mesmo se a sessão já tiver expirado).

### Response `200 OK`
```json
{
  "signedOut": true
}
```
- **Headers**: `Set-Cookie` removendo os cookies de sessão do Supabase (`supabase.auth.signOut()`) e expirando `semeia_access_ctx` (`Max-Age=0; Path=/; HttpOnly; SameSite=Lax`).
- **Garantia**: Mesmo em caso de erro parcial de rede no client-side `signOut()`, a chamada ao endpoint garante limpeza determinística do cookie assinado `HttpOnly` no servidor.

---

## 4. Contrato do Cookie Assinado `semeia_access_ctx` (`FR-003`, `FR-011`, `SC-007`)

- **Nome**: `semeia_access_ctx`
- **Formato**: `<base64url(JSON(payload))>.<base64url(HMAC_SHA256(payload, secret))>`
- **Secret**: `process.env.ACCESS_COOKIE_SECRET` ou, na ausência desta, chave derivada via HMAC-SHA256 de `process.env.SUPABASE_SERVICE_ROLE_KEY` com domínio fixo `"semeia:access-ctx:v1"`. Se nenhuma chave server-only estiver configurada, a leitura do cookie retorna `null` (fail-closed → consulta live no banco).
- **Atributos do Cookie**:
  - `httpOnly: true`
  - `sameSite: "lax"`
  - `secure: process.env.NODE_ENV === "production"`
  - `path: "/"`
  - `maxAge: 45`
- **Validação estrita (fail-closed)**:
  - Rejeita se assinatura HMAC falhar (comparação em tempo constante).
  - Rejeita se `v !== 1`, `st !== "approved"`, `uid !== authenticatedUserId`, ou `exp <= Math.floor(Date.now() / 1000)`.
  - Nunca é aceito por Route Handlers (`/api/*`) nem em telas de status/administração crítica (`/admin/aprovacoes`, `/aguardando-aprovacao`).

---

## 5. Contrato do Cache em Memória de Capítulos Bíblicos no Cliente (`FR-008`, `US3`)

- **Módulo**: `src/lib/bible/client-cache.ts`
- **Operações**:
  - `getCachedBibleChapter(translation, book, chapter): BibleVerse[] | null`
  - `setCachedBibleChapter(translation, book, chapter, verses): void` (evicção LRU acima de 30 entradas; TTL 30 min)
  - `prefetchBibleChapter(translation, book, chapter): void` (requisição `fetch` silenciosa via `/api/bible/chapters/[translation]/[book]/[chapter]` com deduplicação de requisições em voo — *in-flight deduplication* — ignorando erros silenciosamente)
  - `clearBibleChapterMemoryCache(): void` (chamado obrigatoriamente no logout)
- **Conformidade com Princípio III**: Todo tráfego continua passando exclusivamente por `/api/bible/chapters/[translation]/[book]/[chapter]`.
