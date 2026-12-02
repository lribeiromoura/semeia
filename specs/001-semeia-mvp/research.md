# Research & Architectural Decisions: Semeia MVP

**Feature**: `001-semeia-mvp` | **Date**: 2026-12-01

## 1. Endpoint da Bíblia em Português (Adapter + Cache)

- **Decisão**: Utilizar a **Bolls.life API** (`https://bolls.life/get-text/{translation}/{book}/{chapter}/`) como provedor padrão atrás de uma interface `BibleProvider`, servida por Route Handlers do Next.js (`/api/bible/...`) com cache sob demanda em tabela PostgreSQL (`bible_chapter_cache`) + cache HTTP/Next.js.
- **Justificativa**:
  - Gratuita e sem necessidade de API key para começar localmente.
  - Indexa livros por número canônico (`1` = Gênesis até `66` = Apocalipse), eliminando ambiguidades de acentuação/abreviação entre traduções.
  - Possui catálogo dinâmico de idiomas/traduções (`https://bolls.life/static/bolls/app/views/languages.json`) com traduções em português (ex.: `NVI`, `ARA`, `ACF`, `NTLH`, `NAA` — validáveis em runtime).
  - Respeita a política de uso justo do mantenedor (nunca fazemos raspagem em massa; buscamos apenas capítulos solicitados por usuários reais e cacheamos o resultado).
- **Alternativas consideradas**:
  - *A Bíblia Digital (`abibliadigital.com.br`)*: Boa API brasileira, porém com histórico de instabilidade/rate-limit sem token pago; suportável como segundo adapter opcional se desejado no futuro.
  - *API.Bible (`scripture.api.bible`)*: Exige cadastro de API key e possui restrições comerciais para traduções modernas em PT-BR (NVI/ARA).
  - *Chamada direta do browser*: Rejeitada pela Constituição (Princípio III) por acoplar o cliente ao provedor, sofrer com CORS/rate-limit e impedir cache compartilhado.
- **Sanitização de texto**: O campo `text` da Bolls.life pode conter tags HTML leves (`<br/>`, `<i>`, `<S>...</S>` para Strong's em algumas versões). O adapter sanitizará o HTML para texto puro limpo antes de armazenar no cache e retornar ao frontend.

## 2. Row Level Security (RLS) sem Recursão em Grupos Privados

- **Decisão**: Criar funções `SECURITY DEFINER` mínimas e auditáveis (`public.is_challenge_member(uuid)` e `public.is_challenge_admin(uuid)`) no schema `public` com `SET search_path = public`, usadas nas políticas RLS de `challenges`, `challenge_members`, `challenge_checkins`, `checkin_reactions`, `checkin_comments` e Storage (`checkin-photos`).
- **Justificativa**: Políticas RLS em `challenge_members` que consultam a própria tabela `challenge_members` causam recursão infinita no PostgreSQL. Funções `SECURITY DEFINER` com `search_path` travado são o padrão recomendado pelo Supabase para controle de acesso baseado em associação a grupos.
- **Convites privados seguros**: Em vez de liberar `SELECT` público na tabela `challenges`, expomos duas funções RPC específicas:
  - `get_challenge_preview_by_invite(p_invite_code text)` — retorna apenas resumo seguro (título, descrição, modalidade, datas, contagem de membros) para a página `/invite/[code]`.
  - `join_challenge_by_invite(p_invite_code text)` — valida código e insere o `auth.uid()` em `challenge_members` de forma idempotente.

## 3. Regra Estrita de Fuso Horário, Dia Civil e Streak

- **Decisão**: O `checkin_date` (`date`) de todo `challenge_checkins` é calculado exclusivamente no servidor/banco via `(now() AT TIME ZONE challenge.timezone)::date` (padrão `America/Sao_Paulo`). O cliente nunca envia a data do check-in.
- **Justificativa**:
  - Elimina manipulação pelo relógio do dispositivo.
  - Garante regra estrita sem check-ins retroativos (conforme decisão de produto).
  - Garante que membros de um mesmo grupo compitam exatamente sob a mesma janela de 24h.
- **Cálculo de Streak**:
  - Um dia civil `D` conta como "dia cumprido" se a soma de capítulos válidos registrados naquele dia para o desafio for `>= daily_min_chapters`.
  - A ofensiva atual (`current_streak`) é o número de dias consecutivos terminando em `hoje` (se hoje já cumpriu) ou em `ontem` (se hoje ainda está em aberto — evitando zerar o streak antes de o dia terminar). Se o último dia cumprido for anterior a ontem, `current_streak = 0`.

## 4. Modelagem Unificada das 6 Modalidades de Desafio

- **Decisão**: Usar uma coluna `challenge_type` (enum) combinada com `scope_config` (`jsonb` validado por schema Zod) + tabelas normalizadas de templates de planos (`reading_plan_templates` e `reading_plan_days`) + campo opcional `collective_goal_chapters` em `challenges`.
- **Justificativa**:
  - Mantém o schema enxuto sem 6 tabelas separadas de desafio.
  - Permite que um mesmo motor puro (`scope-matcher.ts`) responda deterministicamente:
    1. Este capítulo `(bookNumber, chapterNumber)` é compatível com o desafio?
    2. Quantos capítulos totais o escopo possui (para `% concluído`)?
    3. Qual é o próximo capítulo sugerido para o usuário ler?

## 5. Autenticação Magic Link + Redirecionamento Pós-Convite

- **Decisão**: Usar `@supabase/ssr` com PKCE flow (`/auth/callback?next=...`) e `supabase.auth.signInWithOtp({ email, options: { emailRedirectTo } })`.
- **Justificativa**:
  - Magic Link exclusivo elimina telas de senha, reset de senha e setup OAuth no MVP.
  - O parâmetro `next` (validado contra open redirect — somente caminhos relativos começando com `/`) garante que um usuário clicando em `/invite/ABC123` retorne exatamente ao convite após autenticar.

## 6. Arquitetura de UI — shadcn/ui 2026 (Base UI + `base-maia` + Tailwind CSS v4 OKLCH)

- **Decisão**: Adotar **shadcn/ui (CLI v4 / padrão 2026)** configurado com `"style": "base-maia"` sobre primitivos **Base UI** (`@base-ui/react`), **Tailwind CSS v4** (CSS-first via `@import "tailwindcss"` e `@theme inline`, sem `tailwind.config.js`), tokens de cor em **OKLCH**, ícones **Lucide**, notificações via **Sonner** e utilitário **Hitbox** para alvos de toque mobile.
- **Justificativa**:
  - **Base UI como padrão 2026**: Em 2026 o shadcn/ui adotou Base UI como camada headless padrão para novos projetos; o componente `Drawer` (Bottom Sheet com gesto de arrastar) agora roda nativamente sobre Base UI, eliminando a dependência do legado `vaul` e entregando melhor comportamento em iOS Safari mobile e React 19 (sem `forwardRef`, com `data-slot` e prop `render` explícita em vez de `asChild`).
  - **Estilo estrutural `base-maia`**: Entrega cantos suaves, espaçamento generoso e linguagem visual acolhedora ideal para um app consumer de hábito diário (ao contrário de presets densos/técnicos como `mira` ou `lyra`).
  - **Micro-componentes oficiais 2026**: Uso de `Field`, `Item`, `Empty`, `Spinner`, `Input Group` e `Button Group` reduz boilerplate e padroniza formulários, listas de desafios/capítulos e estados vazios.
  - **CSS-first + OKLCH**: Contraste perceptualmente uniforme entre tema claro e escuro, fundamental para leitura diária prolongada da Bíblia.
- **Alternativas consideradas**:
  - *Radix UI (`radix-maia` / `new-york`)*: Ainda suportado, porém com manutenção mais lenta e dependência legada (`vaul`) para bottom sheets mobile.
  - *Estilos `nova` / `vega`*: Mais neutros ou compactos; `maia` comunica melhor o caráter orgânico e acolhedor do Semeia.

## 7. Identidade Visual ("Orgânico Editorial Semeia") & Tipografia do Leitor

- **Decisão**:
  - **Paleta OKLCH**:
    - **Tema Claro**: Fundo papel quente (*warm paper* off-white, evitando branco puro ofuscante), superfícies em areia/linho suave, texto principal em carvão profundo, primária **verde-oliva/sálvia** (remetendo a *Semeia* / crescimento) e acento **âmbar/terracota quente** para ofensivas (`🔥`), medalhas e progresso ativo.
    - **Tema Escuro**: Fundo carvão quente aconchegante (não preto `#000` agressivo), superfícies elevadas suaves, texto marfim legível, primária sálvia luminosa e acento âmbar balanceado.
  - **Pareamento Tipográfico (`next/font/google`)**:
    - **UI / Interface**: Sans-serif limpa e legível (`Plus Jakarta Sans` ou `Inter`) para navegação, cards, rankings e formulários.
    - **Leitor Bíblico**: Serifa editorial de alta legibilidade (`Lora` ou `Newsreader`) com números de versículo discretos em sobrescrito (`tabular-nums`), controle rápido `A-` / `A+` (4 níveis de escala salvos em `localStorage`) e barra flutuante de ações ao tocar versículos ("Anexar ao check-in" / "Copiar").
- **Justificativa**: Entrega conforto editorial de app nativo de leitura (referência YouVersion/Kindle) com energia social nos cards de desafio/ofensiva (referência GymRats), sem exigir tabelas extras no banco para marca-texto no MVP (YAGNI).
- **Alternativas consideradas**:
  - *Sans-serif única sem controle de fonte*: Reduziria conforto em capítulos longos.
  - *Estúdio completo de leitura (múltiplas famílias + marca-texto colorido no Postgres)*: Rejeitado no MVP por violar YAGNI.

## 8. Navegação Mobile-First, Responsive Drawer/Dialog e Layout Desktop (`>= 1024px`)

- **Decisão**:
  - **PWA & Safe Area**: `src/app/manifest.ts` nativo do Next.js (`/manifest.webmanifest`), metadados Apple Web App (`appleWebApp: { capable: true }`), ícones `192x192` e `512x512`, `next-themes` (`class`, suporte claro/escuro/sistema), `body { position: relative; }` (requisito Base UI/Safari) e utilitários de `env(safe-area-inset-bottom)`.
  - **Mobile (`< 1024px`)**: Barra inferior fixa (`BottomNav`) com 4 abas (`Início`, `Desafios`, `Bíblia`, `Perfil`) + **botão central destacado (`+`)** que abre em 1 toque o fluxo de registro rápido de leitura/check-in.
  - **Padrão Responsive Drawer/Dialog**: Componente wrapper `ResponsiveModal` (`useMediaQuery("(min-width: 768px)")`) que renderiza `Drawer` (Base UI Bottom Sheet) no mobile e `Dialog` (Base UI modal centralizado) no desktop para check-in multi-desafio, registro físico, comentários, seletores de livro/capítulo/tradução e filtros.
  - **Desktop (`>= 1024px`)**: A barra inferior é substituída por uma **sidebar esquerda fixa** (4 abas + CTA destacado "Registrar leitura" + alternador de tema). O conteúdo principal (feed, leitor bíblico, perfil) mantém **coluna central focada (`max-w-2xl` / ~680px)** para conforto de leitura, e a tela de detalhe do desafio (`/desafios/[id]`) aproveita a largura adicional com um **painel lateral contextual** exibindo ranking ao vivo, progresso coletivo e regras.
- **Justificativa**: Garante o critério `SC-003` (check-in em até 3 toques no celular), evita linhas de texto bíblico excessivamente longas no desktop e dispensa service workers customizados complexos no MVP.
- **Alternativas consideradas**:
  - *Páginas full-screen para cada fluxo*: Quebra o contexto de leitura e aumenta atrito no mobile.
  - *Dashboard widescreen multi-coluna em todas as telas*: Descaracteriza a ergonomia de leitura e o foco mobile-first.
