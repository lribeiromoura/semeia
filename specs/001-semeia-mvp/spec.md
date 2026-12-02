# Feature Specification: Semeia MVP — Desafios Sociais de Leitura Bíblica

**Feature Branch**: `001-semeia-mvp`

**Created**: 2026-12-01

**Status**: Draft

**Input**: User description: "Aplicativo estilo GymRats para leitura da Bíblia chamado Semeia, usando Next.js e Supabase, consumindo endpoint da Bíblia em português com leitor integrado + check-in flexível, grupos privados por convite, 6 tipos de desafio, regras de pontuação configuráveis, streak estrito no dia atual, interações sociais no feed, login por Magic Link e experiência mobile-first PWA."

## Clarifications

### Session 2026-12-01

- Q: Qual fundação de primitivos do shadcn/ui devemos padronizar para o Semeia (além de Tailwind CSS v4 com tokens OKLCH)? → A: Base UI + Tailwind CSS v4 (tokens OKLCH), com `Drawer` nativo para mobile, `Sonner`, utilitário `Hitbox` e componentes React 19 (`shadcn/ui` padrão 2026).
- Q: Qual estilo estrutural do `shadcn/create` e paleta de cores definem melhor a identidade visual do Semeia? → A: Estilo `Maia` com paleta Orgânica Editorial ("Semeia"): primária verde-oliva/sálvia, fundo papel quente no tema claro, carvão aconchegante no tema escuro e acento âmbar para ofensivas e medalhas.
- Q: Como devem funcionar a barra de navegação mobile, o atalho de check-in rápido e a abertura de fluxos secundários (check-in, comentários, seletor de livro/tradução)? → A: Bottom Nav fixa com 4 abas (`Início`, `Desafios`, `Bíblia`, `Perfil`) + botão central destacado "+" para registro rápido de leitura/check-in, e padrão Responsive Drawer/Dialog (`Drawer` nativo do Base UI como Bottom Sheet no mobile e `Dialog` centralizado no desktop) para fluxos secundários.
- Q: Qual nível de tipografia e controles o leitor integrado da Bíblia deve oferecer no MVP? → A: UI em sans-serif limpa e texto bíblico em serifa editorial legível, controle rápido de tamanho de fonte (`A-`/`A+` persistido localmente), números de versículo discretos e barra flutuante ao tocar versículos ("Anexar ao check-in" / "Copiar").
- Q: Como a interface deve se adaptar em telas desktop (`>= 1024px`), mantendo o foco mobile-first? → A: Sidebar esquerda fixa (substituindo a bottom nav, com as 4 abas + CTA "Registrar leitura" + alternador de tema), coluna principal focada (~680px) para feed/leitor e painel lateral contextual com ranking/resumo na tela do desafio.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Autenticação via Magic Link, Perfil e Entrada por Convite (Priority: P1)

Um novo usuário recebe um link de convite de um amigo pelo WhatsApp (`/invite/ABC123`) ou acessa o Semeia diretamente. Ele informa seu e-mail, recebe um Magic Link do Supabase Auth, clica no link e é autenticado automaticamente. Na primeira entrada, conclui um onboarding rápido (nome de exibição, foto de perfil opcional e tradução bíblica preferida em PT-BR). Se veio de um link de convite, é direcionado diretamente para confirmar a entrada no desafio.

**Why this priority**: É a porta de entrada obrigatória de todo o aplicativo e do loop viral de convites estilo GymRats. Sem autenticação + perfil + convite funcionando com zero atrito, nenhum desafio social funciona.

**Independent Test**: Pode ser testado integralmente enviando um Magic Link (via Inbucket/Mailpit no Supabase Local ou e-mail real), completando o onboarding, alternando tema claro/escuro e entrando em um desafio usando link ou código de convite.

**Acceptance Scenarios**:

1. **Given** um visitante não autenticado acessando `/invite/SEMEIA1`, **When** ele solicita um Magic Link e clica no link recebido por e-mail, **Then** o sistema autentica sua sessão, preserva o destino `/invite/SEMEIA1` e, após o onboarding de primeiro acesso (se aplicável), exibe o resumo do desafio para confirmar participação.
2. **Given** um usuário autenticado pela primeira vez sem perfil completo, **When** ele informa nome de exibição e escolhe sua tradução preferida (ex.: `NVI`), **Then** o perfil é salvo e ele passa a ver todas as leituras nessa tradução por padrão.
3. **Given** um usuário autenticado que acessa a aba de perfil, **When** ele altera sua tradução preferida (ex.: de `NVI` para `ARA`) ou alterna entre tema claro e escuro, **Then** a preferência persiste entre sessões e reflete imediatamente no leitor da Bíblia.

---

### User Story 2 - Criação e Gestão de Desafios Privados com 6 Modalidades (Priority: P1)

Um usuário cria um novo desafio privado para seus amigos ou célula escolhendo título, descrição, período (data de início e fim), fuso horário (padrão `America/Sao_Paulo`), modalidade de desafio entre os 6 tipos suportados, regra de pontuação e meta mínima diária. Ao finalizar, o desafio é criado com um link e código curto de convite prontos para compartilhar, e o criador assume papel de administrador do grupo.

**Why this priority**: Define toda a estrutura dos grupos privados e das 6 modalidades solicitadas (Constância Livre, Bíblia Inteira/Testamento, Livro(s), Capítulo(s), Planos Temáticos/Cronológicos e Meta Coletiva).

**Independent Test**: Pode ser testado criando um desafio de cada uma das 6 modalidades, validando a geração automática do escopo/plano, copiando o link de convite e verificando que um segundo usuário consegue entrar e visualizar as regras exatas do desafio.

**Acceptance Scenarios**:

1. **Given** um usuário autenticado na tela de criação de desafio, **When** ele escolhe qualquer uma das 6 modalidades (`Constância diária`, `Bíblia inteira / Testamento`, `Livro(s) específico(s)`, `Capítulo(s) específico(s)`, `Plano temático/cronológico` ou `Meta coletiva`) e define regra de pontuação (`Dias ativos`, `Capítulos lidos` ou `Pontos com bônus`), **Then** o desafio é criado, o criador entra automaticamente como `admin` e recebe link/código compartilhável.
2. **Given** um desafio do tipo `Meta coletiva` (ou um desafio com meta coletiva opcional configurada), **When** os participantes acessam o cabeçalho do desafio, **Then** visualizam tanto a barra de progresso coletiva do grupo quanto o ranking individual.
3. **Given** o administrador de um desafio, **When** ele edita título/descrição ou regenera o código de convite, **Then** o código anterior deixa de aceitar novas entradas e o novo link passa a valer imediatamente sem afetar membros atuais.

---

### User Story 3 - Leitor da Bíblia Integrado via Endpoint + Check-in Flexível Multi-Desafio (Priority: P1)

Um participante abre a aba **Bíblia** (ou clica em "Ler próximo capítulo" dentro de um desafio), escolhe livro e capítulo (na sua tradução PT-BR preferida) e lê o texto carregado via endpoint interno da Bíblia (`/api/bible/...`). Durante a leitura, pode tocar em um ou mais versículos para destacar. Ao clicar em "Concluir leitura", ou ao usar o atalho "Registrar leitura física", o app grava sua leitura pessoal e exibe uma lista com todos os desafios ativos compatíveis já marcados para confirmar em quais grupos deseja publicar o check-in — podendo incluir versículo destaque, reflexão curta e foto opcional (ex.: foto da Bíblia aberta).

**Why this priority**: É o coração do produto (leitura da Bíblia + ritual de check-in do GymRats) e resolve o requisito obrigatório de consumo do endpoint bíblico + aproveitamento em múltiplos desafios simultâneos.

**Independent Test**: Pode ser testado abrindo um capítulo no leitor (ex.: João 3 em `NVI`), destacando João 3:16, concluindo a leitura, confirmando publicação em 2 desafios compatíveis (ex.: "Leitura Livre" e "Evangelho de João") com foto opcional e verificando que ambos os feeds e rankings atualizam imediatamente.

**Acceptance Scenarios**:

1. **Given** um usuário autenticado no leitor da Bíblia com tradução `NVI`, **When** ele abre `João 3`, **Then** o app consome `/api/bible/chapters/NVI/43/3`, exibe os versículos formatados com opção de trocar tradução e permite navegar para o capítulo anterior/próximo.
2. **Given** um usuário participante de dois desafios ativos compatíveis com `João 3` (ex.: "Constância 30 dias" e "Evangelho de João") e um incompatível (ex.: "Provérbios em 31 dias"), **When** ele conclui a leitura de `João 3`, **Then** o painel de check-in (`Drawer` no mobile / `Dialog` no desktop) lista pré-selecionados apenas os dois desafios compatíveis, permite desmarcar qualquer um deles, anexar versículo destaque, reflexão e foto opcional, e publica o check-in somente nos selecionados.
3. **Given** um usuário que leu na Bíblia física, **When** ele abre "Registrar leitura", seleciona livro e capítulo(s) lidos e confirma, **Then** o fluxo de seleção de desafios compatíveis, reflexão, versículo e foto funciona de forma idêntica ao leitor integrado.
4. **Given** uma tentativa de check-in para data passada ou após o fim do desafio, **When** o usuário tenta submeter, **Then** o sistema bloqueia a operação (regra estrita do dia atual no fuso do desafio) e informa claramente o motivo.

---

### User Story 4 - Ranking Ao Vivo, Streak Estrito, Progresso e Medalhas (Priority: P2)

Os participantes acompanham sua posição no ranking do desafio de acordo com a regra escolhida pelo criador (`Dias ativos`, `Capítulos lidos` ou `Pontos com bônus`), além da sua ofensiva atual (streak estrito em dias consecutivos no fuso do desafio), maior ofensiva, progresso percentual do escopo (ex.: quantos capítulos de Provérbios já leu, ou progresso da meta coletiva) e medalhas de constância conquistadas.

**Why this priority**: É o motor de retenção e gamificação que transforma leitura solitária em hábito consistente e competição saudável.

**Independent Test**: Pode ser testado simulando check-ins de múltiplos usuários em cada uma das 3 regras de pontuação, validando empates por streak, teto diário no modo `Pontos com bônus`, quebra de streak ao pular um dia e desbloqueio de medalhas (3, 7, 14, 30 dias e conclusão).

**Acceptance Scenarios**:

1. **Given** um desafio com pontuação `Dias ativos` e meta mínima de 2 capítulos/dia, **When** um usuário lê 1 capítulo hoje, **Then** o progresso do dia mostra `1/2` sem ainda somar o ponto de dia ativo; ao registrar o 2º capítulo hoje, o sistema credita `+1` dia ativo e incrementa sua streak.
2. **Given** um desafio com pontuação `Pontos com bônus` (ex.: 10 pts/capítulo com teto de 3 capítulos/dia + 5 pts de bônus de streak + 5 pts por reflexão/versículo), **When** um usuário registra 5 capítulos no mesmo dia com reflexão, **Then** apenas os 3 primeiros capítulos pontuam no volume diário, acrescidos dos bônus configurados.
3. **Given** um usuário que fez check-in anteontem mas não ontem (no fuso do desafio), **When** o sistema calcula seu streak hoje antes do check-in, **Then** sua ofensiva atual é zerada (`0`), preservando sua `maior ofensiva` histórica.

---

### User Story 5 - Feed Social do Desafio: Reações Temáticas e Comentários (Priority: P2)

Dentro de cada desafio, os participantes navegam por um feed cronológico (mais recentes primeiro) com os check-ins do grupo mostrando autor, referência bíblica lida, badge de leitura no app ou física, versículo destacado em card estilizado, reflexão, foto (quando houver) e horário. Os membros podem reagir com 4 reações temáticas (`🙏 Amém`, `🔥 Ofensiva`, `❤️ Curti`, `💡 Edificante`) e trocar comentários de encorajamento.

**Why this priority**: Fecha o ciclo social do GymRats — ver amigos lendo e receber um "🙏 Amém" ou comentário é o principal gatilho de engajamento diário.

**Independent Test**: Pode ser testado publicando check-ins com dois usuários no mesmo grupo, alternando reações (adicionar/remover), criando e excluindo comentários próprios, e validando que usuários fora do grupo não conseguem ver nem interagir com o feed (RLS).

**Acceptance Scenarios**:

1. **Given** um membro visualizando um check-in no feed do desafio, **When** ele toca na reação `🙏 Amém`, **Then** o contador incrementa imediatamente com feedback otimista; ao tocar novamente, sua reação é removida.
2. **Given** um membro no detalhe/card de um check-in, **When** ele envia um comentário curto, **Then** o comentário aparece ordenado cronologicamente com nome/avatar do autor e opção de exclusão pelo próprio autor ou admin do desafio.
3. **Given** um usuário autenticado que NÃO é membro do desafio, **When** ele tenta consultar o feed, reações ou comentários via URL ou API do Supabase, **Then** o acesso é negado pelas políticas de RLS.

---

### User Story 6 - Histórico Pessoal, PWA e Experiência Mobile-First (Priority: P3)

Na aba **Início / Meu Progresso** e **Perfil**, o usuário visualiza seu calendário/histórico pessoal de leituras (`reading_logs`), seu total de capítulos lidos, suas medalhas acumuladas e seus desafios ativos/encerrados. O app oferece manifesto PWA, ícones, barra de navegação inferior fixa no mobile (`Início`, `Desafios`, botão central `+` de registro rápido, `Bíblia`, `Perfil`) com suporte a safe-area e layout responsivo adaptado para telas maiores.

**Why this priority**: Consolida a experiência de aplicativo nativo no celular e dá visão longitudinal do hábito pessoal mesmo entre desafios encerrados.

**Independent Test**: Pode ser testado inspecionando o manifesto PWA (`/manifest.webmanifest`), navegando por todas as 4 abas em viewport mobile (`390x844`) e desktop (`1280x800`) nos temas claro e escuro, e verificando o histórico de leituras concluídas.

**Acceptance Scenarios**:

1. **Given** um usuário acessando o Semeia no navegador mobile, **When** ele navega entre `Início`, `Desafios`, `Bíblia` e `Perfil`, **Then** a barra de navegação inferior permanece acessível com indicadores ativos claros e sem overflow horizontal.
2. **Given** um usuário que concluiu leituras em diferentes dias, **When** ele acessa seu histórico pessoal, **Then** visualiza os capítulos lidos agrupados por data, podendo reabrir qualquer capítulo diretamente no leitor.

---

### Edge Cases

- **Indisponibilidade da API externa da Bíblia**: Se o provedor bíblico externo retornar erro ou timeout para um capítulo não cacheado, o leitor exibe aviso claro com botão "Tentar novamente" e atalho "Registrar leitura da Bíblia física" para o usuário nunca perder sua ofensiva do dia.
- **Tradução solicitada indisponível no provedor**: Caso uma tradução específica não exista para determinado livro/capítulo no provedor ativo, o Adapter informa as traduções disponíveis e permite alternar com um toque.
- **Virada de meia-noite e fuso horário**: Um usuário viajando em outro fuso horário que participa de um desafio configurado em `America/Sao_Paulo` tem sua janela do dia calculada estritamente pelo fuso do desafio (exibido no detalhe do desafio).
- **Leitura repetida do mesmo capítulo no mesmo desafio**: Em desafios de escopo finito (`Bíblia inteira`, `Testamento`, `Livro(s)`, `Capítulo(s)`, `Plano`), reler o mesmo capítulo no mesmo desafio não duplica o percentual de progresso do escopo (conta capítulos únicos para `% concluído`), mas em `Constância diária` pode registrar leitura normal respeitando teto diário/dia ativo.
- **Desafio ainda não iniciado ou já encerrado**: Membros podem entrar por convite antes da data de início (status `upcoming`) e ver a contagem regressiva, mas check-ins só são aceitos enquanto `start_date <= hoje_no_fuso <= end_date`. Após `end_date`, o desafio entra em modo somente leitura exibindo o pódio final.
- **Upload de foto grande ou formato inválido**: Imagens de check-in devem aceitar apenas `image/jpeg`, `image/png` e `image/webp` com limite máximo de 5 MB (com compressão client-side opcional antes do upload).
- **Saída do desafio ou remoção de membro pelo admin**: O histórico do usuário em `reading_logs` permanece intacto; a remoção do desafio revoga imediatamente o acesso via RLS ao feed daquele grupo.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: O sistema MUST autenticar usuários via **E-mail e Senha** (entrar / criar conta) usando Supabase Auth, preservando a URL de retorno (especialmente links `/invite/[code]`) após o login/cadastro.
- **FR-002**: O sistema MUST exigir conclusão de perfil básico (nome de exibição e tradução bíblica preferida em PT-BR) no primeiro acesso autenticado e permitir edição posterior (incluindo avatar opcional).
- **FR-003**: O sistema MUST permitir criar desafios privados com título, descrição opcional, data de início, data de término, fuso horário (padrão `America/Sao_Paulo`), modalidade de desafio, regra de pontuação, meta mínima diária e meta coletiva opcional.
- **FR-004**: O sistema MUST suportar as **6 modalidades de desafio** no MVP:
  1. `free_consistency` (Constância diária / leitura livre);
  2. `whole_bible` / `testament` (Bíblia inteira, Antigo Testamento ou Novo Testamento);
  3. `books` (um ou mais livros específicos da Bíblia);
  4. `chapters` (lista ou intervalo de capítulos específicos);
  5. `reading_plan` (planos temáticos ou cronológicos pré-cadastrados com sequência diária/ordenada de capítulos);
  6. `collective_goal` (meta coletiva de capítulos somados por todos os membros do grupo).
- **FR-005**: O sistema MUST gerar um código curto único e link compartilhável (`/invite/[code]`) para cada desafio privado, permitindo ao administrador regenerar o código ou remover membros.
- **FR-006**: O sistema MUST suportar as **3 regras de pontuação** selecionáveis na criação do desafio:
  1. `active_days` (1 ponto por dia civil no fuso do desafio em que o membro atingiu a meta mínima diária);
  2. `chapters_read` (total de capítulos válidos lidos dentro do escopo e período do desafio);
  3. `bonus_points` (pontos por capítulo com teto diário configurável + bônus de streak + bônus por reflexão ou versículo destacado).
- **FR-007**: O sistema MUST fornecer um leitor integrado da Bíblia que consome um endpoint interno do Next.js (`/api/bible/...`) implementado com padrão **Adapter + cache** sobre uma API pública gratuita em português (padrão Bolls.life API, com suporte a seleção de traduções PT-BR como `NVI`, `ARA`, `ACF`, `NTLH` quando disponíveis).
- **FR-008**: O sistema MUST renderizar o texto bíblico em tipografia serifa editorial legível (contrastando com a UI em sans-serif), com números de versículo discretos, ajuste rápido de tamanho de fonte (`A-`/`A+` persistido localmente) e toque em um ou mais versículos exibindo barra flutuante de ações ("Anexar ao check-in" / "Copiar").
- **FR-009**: O sistema MUST permitir registrar leitura tanto ao concluir um capítulo no leitor integrado (`source = 'in_app'`) quanto manualmente para leitura na Bíblia física (`source = 'physical'`).
- **FR-010**: Ao registrar uma leitura pessoal (`reading_logs`), o sistema MUST identificar automaticamente todos os desafios ativos do usuário compatíveis com aquele livro/capítulo e apresentá-los pré-selecionados para confirmação antes de publicar os respectivos `challenge_checkins`.
- **FR-011**: Cada check-in publicado em um desafio MUST registrar as referências lidas e MAY incluir versículo destacado, reflexão curta (até 500 caracteres) e 1 foto opcional armazenada no Supabase Storage.
- **FR-012**: O sistema MUST aplicar **regra estrita de dia atual** (sem check-ins retroativos): todo check-in recebe `checkin_date` derivada do relógio do servidor convertido para o fuso horário do desafio, rejeitando envios fora da vigência do desafio (`start_date`..`end_date`).
- **FR-013**: O sistema MUST calcular e exibir o ranking do desafio (pontuação conforme regra configurada, streak atual, maior streak e progresso `%`), além da barra de progresso coletiva quando aplicável e medalhas de constância (`3`, `7`, `14`, `30` dias e conclusão do escopo).
- **FR-014**: O sistema MUST fornecer feed cronológico do desafio com reações rápidas toggleáveis (`🙏 Amém`, `🔥 Ofensiva`, `❤️ Curti`, `💡 Edificante`) e comentários por check-in.
- **FR-015**: O sistema MUST isolar dados de desafios privados com **Row Level Security (RLS)** no Supabase Postgres e acesso autenticado/assinado para fotos no Supabase Storage.
- **FR-016**: O sistema MUST oferecer interface inteiramente em `pt-BR`, responsiva com abordagem **mobile-first PWA** (manifesto web, navegação inferior no mobile) e alternância de tema claro e escuro, construída com **shadcn/ui (padrão 2026 sobre Base UI)** no estilo estrutural **`Maia`** (cantos suaves e bom respiro), **Tailwind CSS v4** com tokens de cor em **OKLCH** em paleta orgânica editorial (primária verde-oliva/sálvia, fundo papel quente no tema claro, carvão aconchegante no tema escuro e acento âmbar para ofensivas/medalhas), `Drawer` nativo (Base UI), notificações via `Sonner` e áreas de toque otimizadas com `Hitbox`.
- **FR-017**: A navegação mobile MUST exibir barra inferior fixa (respeitando `env(safe-area-inset-bottom)`) com as 4 abas principais (`Início`, `Desafios`, `Bíblia`, `Perfil`) e um botão central destacado (`+`) para abrir em 1 toque o fluxo de registro rápido de leitura/check-in; fluxos secundários (check-in multi-desafio, comentários, seletor de livro/capítulo/tradução e filtros) MUST adotar o padrão **Responsive Drawer/Dialog** (`Drawer` Bottom Sheet no mobile e `Dialog` centralizado no desktop).
- **FR-018**: Em viewports desktop (`>= 1024px`), a navegação MUST adaptar-se para uma sidebar esquerda fixa (com as 4 abas, CTA destacado "Registrar leitura" e alternador de tema), mantendo feed e leitor bíblico em coluna principal focada (`~680px` / largura confortável de leitura) e exibindo ranking/resumo em painel lateral contextual dentro da tela de desafio.

### Key Entities

- **Profile**: Perfil do usuário vinculado ao `auth.users` (nome de exibição, avatar, tradução bíblica preferida, tema preferido).
- **BibleCatalog & ReadingPlanTemplate**: Catálogo canônico dos 66 livros da Bíblia (número 1..66, abreviação, nome em PT-BR, testamento, total de capítulos) e templates curados de planos temáticos/cronológicos.
- **Challenge**: Grupo privado de desafio com configurações de período, fuso horário, modalidade (`challenge_type`), escopo (`scope_config`), regra de pontuação (`scoring_mode` + `scoring_config`), meta mínima diária, meta coletiva opcional e `invite_code`.
- **ChallengeMember**: Associação entre usuário e desafio (`role`: `admin` | `member`), data de entrada e estatísticas agregadas/derivadas.
- **ReadingLog**: Registro pessoal imutável da leitura de um usuário (livro, capítulo(s), tradução, origem `in_app` | `physical`, timestamp do servidor).
- **ChallengeCheckin**: Publicação de um check-in dentro de um desafio específico, referenciando um `ReadingLog`, data civil estrita (`checkin_date` no fuso do desafio), versículo destacado opcional, reflexão opcional, caminho da foto opcional e pontos calculados.
- **CheckinReaction**: Reação temática única por `(checkin_id, user_id, reaction_type)`.
- **CheckinComment**: Comentário de um membro em um `ChallengeCheckin`.
- **BibleChapterCache**: Cache de capítulos buscados do provedor externo para leitura rápida e redução de chamadas externas.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Um usuário convidado por link consegue autenticar via Magic Link, completar o perfil e entrar no desafio em menos de 90 segundos.
- **SC-002**: O carregamento de um capítulo no leitor da Bíblia ocorre em menos de 300 ms quando em cache (e menos de 1,5 s em cold fetch do provedor externo).
- **SC-003**: Um usuário participante de múltiplos desafios consegue concluir a leitura de um capítulo e publicar seu check-in em todos os desafios compatíveis em no máximo 3 toques.
- **SC-004**: 100% das 6 modalidades de desafio e 3 regras de pontuação produzem cálculos determinísticos e validados por testes unitários, sem discrepância entre fuso horário do cliente e do desafio.
- **SC-005**: 100% das tabelas de domínio possuem RLS ativo e validado, garantindo isolamento completo entre grupos privados.
- **SC-006**: A aplicação é instalável como PWA em dispositivos móveis e opera sem erros de layout em viewports de `360px` a `1440px` nos modos claro e escuro.

## Assumptions

- O usuário possui (ou criará) um ambiente Supabase Local via CLI/Docker ou projeto gratuito no Supabase Cloud para rodar as migrations em `supabase/migrations/`.
- Os 66 livros da Bíblia (cânon protestante padrão usado nas APIs PT-BR como Bolls.life) são a base do catálogo inicial, com seus respectivos totais de capítulos versionados em seed/constante tipada.
- O MVP incluirá um conjunto inicial de 4 planos curados em português (`Ordem Cronológica 365`, `Evangelhos em 40 dias`, `Sabedoria: Provérbios e Eclesiastes`, `Parábolas e Milagres de Jesus`) prontos para uso na modalidade de planos temáticos/cronológicos.
- Notificações push nativas (Web Push / e-mail diário) e áudio-bíblia ficam fora do escopo do MVP, sendo extensões naturais para v2.
