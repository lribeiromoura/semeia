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

## 6. PWA Mobile-First no Next.js App Router

- **Decisão**: Usar `src/app/manifest.ts` nativo do Next.js (gera `/manifest.webmanifest`), metadados Apple Web App (`appleWebApp: { capable: true }`), ícones PWA (`192x192`, `512x512`), `next-themes` (claro/escuro) e navegação inferior fixa em mobile (`md:hidden`) + barra lateral/topo em desktop (`hidden md:flex`).
- **Justificativa**: Oferece experiência instalável de app nativo sem a fragilidade de service workers customizados complexos no MVP.
