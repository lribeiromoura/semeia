# Implementation Plan: Otimização de Desempenho e Fluidez na Navegação entre Abas

**Branch**: `003-tab-navigation-performance` | **Date**: 2026-12-02 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/003-tab-navigation-performance/spec.md`

## Summary

Eliminar a lentidão percebida na troca de abas principais (`Início`, `Desafios`, `Bíblia`, `Perfil` e `Aprovações`) e nas navegações derivadas (`Detalhe do Desafio` e `Leitor Bíblico`) do Semeia por meio de cinco pilares combinados:
1. **Feedback visual imediato (< 100ms)** com navegação otimista (`NavigationProvider` em `BottomNav` e `DesktopSidebar`), esqueletos dedicados (`loading.tsx`) em todas as rotas autenticadas e fronteira de erro amigável (`error.tsx`) preservando a barra de navegação.
2. **Eliminação da cascata de autenticação e aprovação** usando `supabase.auth.getClaims()` na camada de navegação, deduplicação intra-requisição com `React.cache()` (`getRequestAuth` e `getRequestProfile`), cookie `HttpOnly` assinado por HMAC-SHA256 de curta duração (`semeia_access_ctx`, TTL = 45s) para trocas rápidas de aba sem hits repetitivos em `account_access`, e otimização de `getAccountAccess()` para acionar `service_role` apenas quando necessário — mantendo validação live no banco e RLS intactos em todas as APIs e mutações.
3. **Reaproveitamento seguro de abas revisitadas (< 300ms)** configurando `experimental.staleTimes: { dynamic: 45, static: 45 }` em `next.config.ts` com aquecimento suave (*idle prefetch*) das abas principais, invalidação explícita (`router.refresh()` + `revalidatePath`) em todas as ações de alteração de dados, e limpeza integral no logout via `POST /api/auth/logout` + `window.location.assign("/login")`.
4. **Paralelização de consultas, projeções enxutas e streaming**: unificar consultas em 1 rodada paralela em `Início` e `Desafios` (com relacionamento embutido e índice SQL dedicado `idx_checkins_user_date`), renderizar os 66 livros da aba `Bíblia` imediatamente com `<Suspense>` apenas para o card de continuação, reduzir `Detalhe do Desafio` de 5 para 2 rodadas paralelas, e adicionar cache curto (10 min) no servidor para URLs assinadas já autorizadas via RLS.
5. **Leitor bíblico fluido sem violar o Adapter**: cache LRU em memória de sessão (máx. 30 capítulos, limpo no logout) com pré-carregamento discreto do próximo capítulo atrás de `/api/bible/chapters/[translation]/[book]/[chapter]`.

## Technical Context

**Language/Version**: TypeScript 5.8 (`strict: true`), React 19.1, Next.js 15.3.3 (App Router)

**Primary Dependencies**: `next` 15.3.3, `react` 19.1, `@supabase/ssr` 0.6.1, `@supabase/supabase-js` 2.49.4, `zod` 4.6.7, Tailwind CSS 4, shadcn/ui (`@base-ui/react`, `lucide-react`, `sonner`) — **zero novas dependências externas necessárias**

**Storage**: Supabase PostgreSQL (com RLS obrigatório) e Supabase Storage privado (`avatars`, `checkin-photos`); nova migration declarativa apenas de índices (`20261202000005_navigation_performance_indexes.sql`)

**Testing**: Vitest 3.1 (`npm run test`), ESLint (`npm run lint`), TypeScript (`npm run typecheck`), build de produção (`npm run build`) e validação ponta a ponta descrita em [quickstart.md](./quickstart.md)

**Target Platform**: Aplicação Web responsiva / PWA (mobile-first `390x844` e desktop `>= 1024px`, tema Claro e Escuro), navegadores modernos em redes 4G/Wi-Fi no Brasil

**Project Type**: Aplicação Web full-stack (Next.js App Router + Supabase)

**Performance Goals**:
- Feedback visual na troca de aba (destaque + esqueleto): `< 100ms` (100% — `SC-001`)
- Revisita a aba dentro da janela de 45s: `< 300ms` (p95 — `SC-002`)
- Primeiro carregamento de aba principal em rede padrão: `< 800ms` (p95 — `SC-003`)
- Abertura do detalhe de desafio ativo (até 50 membros / centenas de check-ins): `< 1,2s` (p95 — `SC-004`)
- Troca de sub-abas internas (`Ativos`/`Em breve`/`Encerrados`, `Feed`/`Ranking`/`Regras`): `< 100ms` (100% — `SC-005`)

**Constraints**:
- Zero degradação ou flexibilização de RLS, aprovação híbrida ou isolamento de grupos privados (`002-app-security-hardening`)
- Bloqueio imediato em qualquer API/mutação/consulta RLS protegida; propagação na navegação em no máximo 45–60s (`FR-011`, `SC-007`)
- Zero dados residuais entre contas após logout (`SC-007`)
- Modo offline fora do escopo desta entrega (apenas navegação online com fallback amigável em queda de rede — Q4)
- Zero rastreadores ou telemetria externa (conformidade LGPD)

**Scale/Scope**: 5 abas principais (`Início`, `Desafios`, `Bíblia`, `Perfil`, `Aprovações`), 2 rotas de detalhe críticas (`Detalhe do Desafio`, `Capítulo Bíblico`), 1 novo endpoint (`/api/auth/logout`), 1 migration de índices, 7 `loading.tsx`, 1 `error.tsx`, 11 pontos de invalidação de mutação.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Princípio da Constituição | Status Pré-Pesquisa | Status Pós-Design (Phase 1) | Verificação |
|---------------------------|---------------------|-----------------------------|-------------|
| **I. Experiência Mobile-First & Hábito Sem Atrito** | PASS | PASS | Reduz drasticamente o atrito na troca de abas na barra inferior mobile (`BottomNav`) e desktop (`DesktopSidebar`), garantindo feedback imediato (`< 100ms`), esqueletos coerentes e revisitas instantâneas em temas Claro e Escuro. |
| **II. Segurança by Design e RLS Rigoroso (NON-NEGOTIABLE)** | PASS | PASS | Nenhuma tabela sem RLS; políticas RLS (`is_approved_user`, `is_challenge_member`) inalteradas; `service_role` nunca exposto ao cliente; cookie `semeia_access_ctx` assinado via HMAC-SHA256 `HttpOnly` vinculado ao `uid` com TTL de 45s (< 60s), nunca confiado por rotas `/api/*` ou painel admin; logout limpa cookies + memória + router cache. |
| **III. Abstração de Provedor da Bíblia (Adapter + Cache)** | PASS | PASS | Todo texto bíblico continua passando exclusivamente por `/api/bible/chapters/[translation]/[book]/[chapter]` atrás do `BibleProvider` adapter; cache em memória no cliente apenas reaproveita respostas do próprio Route Handler e é limpo no logout. |
| **IV. Regra de Constância Estrita e Integridade Temporal** | PASS | PASS | Nenhuma alteração nas regras de streak, fuso horário, teto diário ou elegibilidade de escopo. A consulta filtrada de check-ins de hoje em `Início` usa margem de 1 dia (`yesterdayIso`) para cobrir todos os fusos antes da filtragem exata por `todayInTz`. |
| **V. Evolução Declarativa de Banco e Contratos Tipados** | PASS | PASS | Novos índices versionados em `supabase/migrations/20261202000005_navigation_performance_indexes.sql` (`CREATE INDEX IF NOT EXISTS`), compatíveis com Supabase Local e Cloud; projeções estritamente tipadas em TypeScript `strict`. |
| **VI. Qualidade Verificável e Simplicidade Pragmática (YAGNI)** | PASS | PASS | Zero novas bibliotecas externas; aproveita recursos nativos do Next.js 15.3, React 19 e WebCrypto; cobertura automatizada com testes unitários para cookie assinado, cache de URLs assinadas e cache LRU da Bíblia. |

**Gate Result**: **APPROVED** (nenhuma violação à Constituição).

## Project Structure

### Documentation (this feature)

```text
specs/003-tab-navigation-performance/
├── plan.md                                     # Este documento (/speckit-plan)
├── research.md                                 # Decisões arquiteturais e diagnóstico (Phase 0)
├── data-model.md                               # Projeções, caches efêmeros e migration de índices (Phase 1)
├── quickstart.md                               # Guia reproduzível de validação ponta a ponta (Phase 1)
├── contracts/
│   └── navigation-and-cache-contracts.md       # Contratos de navegação otimista, staleTimes, logout e cookies (Phase 1)
├── checklists/
│   └── requirements.md                         # Checklist de qualidade da especificação (16/16)
└── tasks.md                                    # Gerado pelo próximo passo (/speckit-tasks)
```

### Source Code (repository root)

```text
next.config.ts                                              # + experimental.staleTimes { dynamic: 45, static: 45 }

supabase/migrations/
└── 20261202000005_navigation_performance_indexes.sql       # Índices compostos (user_id, checkin_date DESC) e (challenge_id, joined_at)

src/
├── middleware.ts                                           # getClaims() + cookie assinado semeia_access_ctx (45s) + limpeza em !user
├── lib/
│   ├── security/
│   │   ├── access.ts                                       # Otimizar getAccountAccess() (RLS primeiro, admin sync só se necessário)
│   │   └── access-cookie.ts                                # [NEW] Assinatura/verificação HMAC-SHA256 WebCrypto para semeia_access_ctx
│   ├── server/
│   │   └── request-context.ts                              # [NEW] React.cache() getRequestAuth() + getRequestProfile()
│   ├── supabase/
│   │   └── storage.ts                                      # + Cache curto em memória (10 min) para URLs assinadas + invalidação
│   └── bible/
│       └── client-cache.ts                                 # [NEW] Cache LRU em memória de sessão (30 capítulos) + prefetch next + clear
├── components/
│   ├── layout/
│   │   ├── NavigationProvider.tsx                          # [NEW] Estado otimista de aba ativa + idle prefetch das abas principais
│   │   ├── AppShell.tsx                                    # Envolver com NavigationProvider
│   │   ├── BottomNav.tsx                                   # Usar destaque otimista + prefetch no toque
│   │   └── DesktopSidebar.tsx                              # Usar destaque otimista + prefetch no hover
│   ├── challenge/
│   │   ├── ChallengeCard.tsx                               # Aceitar projeção enxuta ChallengeSummaryItem
│   │   ├── FeedList.tsx                                    # + router.refresh() não bloqueante após edição/reação
│   │   └── CommentsModal.tsx                               # + router.refresh() não bloqueante após comentar/excluir
│   └── bible/
│       └── BibleReader.tsx                                 # Usar client-cache + pré-carregar capítulo seguinte
├── app/
│   ├── api/
│   │   ├── auth/logout/route.ts                            # [NEW] POST /api/auth/logout (signOut + limpar semeia_access_ctx)
│   │   ├── readings/route.ts                               # + revalidatePath após publicação
│   │   ├── challenges/route.ts                             # + revalidatePath após criação
│   │   ├── challenges/[id]/route.ts                        # + revalidatePath após edição/exclusão
│   │   ├── invites/join/route.ts                           # + revalidatePath após entrada
│   │   ├── uploads/avatar/route.ts                         # + invalidateSignedUrlCache após upload
│   │   ├── admin/users/[id]/route.ts                       # + revalidatePath("/admin/aprovacoes")
│   │   └── admin/preapproved-emails/route.ts               # + revalidatePath("/admin/aprovacoes")
│   ├── aguardando-aprovacao/
│   │   └── ApprovalStatusClient.tsx                        # Logout limpo via /api/auth/logout + window.location.assign("/login")
│   └── (app)/
│       ├── layout.tsx                                      # Usar getRequestAuth() + getRequestProfile() + signed URL cache
│       ├── loading.tsx                                     # [NEW] Esqueleto da aba Início
│       ├── error.tsx                                       # [NEW] Fronteira de erro amigável preservando AppShell
│       ├── page.tsx                                        # 1 rodada paralela + embedded join + filtro checkin_date >= yesterday
│       ├── desafios/
│       │   ├── loading.tsx                                 # [NEW] Esqueleto da aba Desafios
│       │   ├── page.tsx                                    # 1 query única com challenges!inner + projeção enxuta
│       │   ├── ChallengesListClient.tsx                    # Tipagem alinhada à projeção enxuta ChallengeSummaryItem
│       │   └── [id]/
│       │       ├── loading.tsx                             # [NEW] Esqueleto do Detalhe do Desafio (mobile + desktop)
│       │       └── page.tsx                                # 2 rodadas paralelas (juntando reactions/comments + signed URLs)
│       ├── biblia/
│       │   ├── loading.tsx                                 # [NEW] Esqueleto da aba Bíblia
│       │   ├── page.tsx                                    # Catálogo 66 livros imediato + <Suspense> para Continuar leitura
│       │   └── [book]/[chapter]/
│       │       ├── loading.tsx                             # [NEW] Esqueleto do Leitor Bíblico
│       │       └── page.tsx                                # Usar getRequestProfile() deduplicado
│       ├── perfil/
│       │   ├── loading.tsx                                 # [NEW] Esqueleto da aba Perfil
│       │   ├── page.tsx                                    # Usar getRequestAuth() + getRequestProfile() deduplicados
│       │   └── ProfileFormClient.tsx                       # + router.refresh() em tema + logout limpo (/api/auth/logout + clear cache + hard redirect)
│       └── admin/aprovacoes/
│           ├── loading.tsx                                 # [NEW] Esqueleto do painel Aprovações
│           ├── page.tsx                                    # Usar getRequestAuth() + live admin guard
│           └── AdminApprovalsClient.tsx                    # + router.refresh() após aprovar/bloquear/excluir/pré-autorizar
└── tests/unit/
    ├── access-cookie.test.ts                               # [NEW] Testes HMAC, expiração, uid mismatch, tamper rejection
    ├── storage-url-cache.test.ts                           # [NEW] Testes TTL, deduplicação, invalidação, caminhos vazios
    └── bible-client-cache.test.ts                          # [NEW] Testes LRU (30 itens), TTL, dedup em voo e clear no logout
```

**Structure Decision**: Mantém integralmente a estrutura única Next.js App Router existente sob `src/` e `supabase/migrations/`, adicionando apenas módulos coesos (`src/lib/security/access-cookie.ts`, `src/lib/server/request-context.ts`, `src/lib/bible/client-cache.ts`, `src/components/layout/NavigationProvider.tsx`), `loading.tsx`/`error.tsx` nas rotas autenticadas e a rota `POST /api/auth/logout`.

## Complexity Tracking

> Nenhuma violação à Constituição identificada — nenhuma entrada de justificativa de complexidade necessária.
