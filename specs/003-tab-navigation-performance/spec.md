# Feature Specification: Otimização de Desempenho e Fluidez na Navegação entre Abas

**Feature Branch**: `003-tab-navigation-performance`

**Created**: 2026-12-02

**Status**: Draft

**Input**: User description: "Estou achando muito lenta a troca das abas do projeto. Investigue como melhorar o desempenho da aplicação."

## Clarifications

### Session 2026-12-02

- Q: Quando o administrador da plataforma bloqueia ou revoga uma conta que já está conectada, qual comportamento de bloqueio deve equilibrar segurança e velocidade na troca de abas? → A: Bloqueio imediato em qualquer ação de alteração de dados ou novo carregamento de dados protegidos, permitindo reaproveitar a verificação de acesso da sessão por uma janela curta (até 30–60 segundos) durante trocas rápidas entre abas.
- Q: Ao voltar para uma aba já visitada há poucos segundos, como o aplicativo deve atualizar novidades publicadas por outros participantes nesse intervalo? → A: Reaproveitar a aba imediatamente por uma janela curta (30–60 segundos) sem recarregar do servidor; atualizar imediatamente após qualquer ação do próprio usuário e automaticamente após expirar a janela (ou ao abrir o detalhe do desafio/recarregar).
- Q: Quando o usuário toca em uma aba cujo conteúdo ainda precisa carregar do servidor, qual comportamento visual de transição deve ser exibido? → A: Destacar imediatamente a aba tocada e exibir um esqueleto de carregamento específico do layout da aba de destino sempre que os dados ainda estiverem sendo buscados.
- Q: Esta entrega de melhoria de desempenho deve incluir funcionamento offline ou focar exclusivamente em velocidade e fluidez com o dispositivo conectado? → A: Focar exclusivamente em desempenho e fluidez com conexão ativa (sem modo offline nesta entrega), exibindo aviso amigável com opção de tentar novamente em caso de queda de rede.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Troca Instantânea e Feedback Visual Imediato nas Abas Principais (Priority: P1)

Um participante autenticado navega livremente entre as abas principais do Semeia — **Início**, **Desafios**, **Bíblia** e **Perfil** (além de **Aprovações**, quando for administrador da plataforma) — tanto pela barra inferior no celular quanto pelo menu lateral no desktop. Ao tocar ou clicar em qualquer aba, o destaque da aba selecionada responde imediatamente e a área de conteúdo transita sem travamento perceptível: o usuário nunca fica diante da tela anterior congelada esperando o carregamento completo para perceber que o toque funcionou.

**Why this priority**: A troca entre as abas principais é a interação mais frequente de todo o aplicativo e impacta diretamente o princípio central de hábito diário sem atrito. Qualquer lentidão ou sensação de congelamento na navegação principal degrada a experiência inteira do produto.

**Independent Test**: Pode ser testado navegando sequencialmente entre todas as abas principais (`Início` → `Desafios` → `Bíblia` → `Perfil`) em celular e desktop, medindo o tempo de resposta visual do botão da aba, a exibição imediata de transição/esqueleto quando houver busca pendente e o tempo total até a exibição do conteúdo útil da aba.

**Acceptance Scenarios**:

1. **Given** um usuário autenticado e aprovado em qualquer aba principal do aplicativo, **When** ele toca ou clica em outra aba principal na navegação inferior ou lateral, **Then** a aba de destino é destacada visualmente de forma imediata e o conteúdo da tela transita prontamente sem aparentar travamento na tela anterior.
2. **Given** uma aba principal cujos dados ainda precisam ser buscados no primeiro acesso da sessão, **When** o usuário abre essa aba, **Then** o aplicativo exibe imediatamente a estrutura de carregamento (esqueleto de layout correspondente àquela seção) em vez de manter a aba anterior parada até o fim da busca.
3. **Given** um usuário acessando a aba **Bíblia** (índice de livros) pela primeira vez na sessão, **When** ele toca na aba **Bíblia**, **Then** o catálogo dos 66 livros e a estrutura da tela ficam disponíveis quase imediatamente, sem bloquear a visualização completa do índice aguardando dados secundários desnecessários.
4. **Given** um usuário navegando entre abas principais sob conexão comum de internet móvel ou banda larga, **When** o sistema valida a sessão e carrega os dados da aba de destino, **Then** verificações redundantes de identidade, permissão e perfil são eliminadas na mesma navegação, reduzindo drasticamente o tempo de espera até o conteúdo principal aparecer.

---

### User Story 2 - Revisitando Abas com Rapidez e Atualização Imediata Após Ações do Usuário (Priority: P1)

Durante uma sessão típica de uso, o participante alterna diversas vezes entre **Início**, **Desafios**, **Bíblia** e **Perfil** (por exemplo, consulta seus desafios, vai ler um capítulo na Bíblia, volta ao Início para ver sua ofensiva e retorna aos Desafios). Ao retornar a uma aba visitada recentemente, o conteúdo reaparece de forma praticamente instantânea, sem repetir longas esperas a cada clique. Ao mesmo tempo, sempre que o usuário realiza uma ação que altera dados — como registrar uma leitura ou check-in, criar ou entrar em um desafio, alterar seu nome/foto/tradução no perfil ou aprovar um cadastro — as abas impactadas refletem os dados atualizados logo na visita seguinte.

**Why this priority**: Grande parte da sensação de lentidão percebida em aplicativos de uso recorrente vem de recarregar do zero telas que o usuário acabou de ver segundos atrás. Acelerar revisitas sem sacrificar o frescor dos dados após ações do usuário entrega o maior ganho percebido no uso real.

**Independent Test**: Pode ser testado visitando todas as abas principais, alternando repetidamente entre elas para comprovar revisitas quase instantâneas, e em seguida realizando ações de escrita (registrar leitura/check-in, alterar tradução no perfil, criar um desafio) para verificar que os números, listas e preferências atualizados aparecem imediatamente ao voltar para as abas correspondentes.

**Acceptance Scenarios**:

1. **Given** um usuário que já visitou as abas **Início**, **Desafios**, **Bíblia** e **Perfil** na sessão atual, **When** ele alterna novamente entre essas abas sem ter feito alterações nesse intervalo, **Then** o conteúdo das abas revisitadas é exibido de forma praticamente instantânea, sem bloquear a tela em novos carregamentos demorados.
2. **Given** um usuário que acaba de concluir uma leitura ou publicar um check-in (pelo leitor da Bíblia ou pelo botão rápido `+`), **When** ele navega para **Início** ou para o desafio correspondente em **Desafios**, **Then** sua ofensiva, contagem de capítulos lidos, status de "Feito hoje" e histórico de leituras exibem a leitura recém-registrada sem exigir recarregamento manual da página.
3. **Given** um usuário que atualizou seu nome de exibição, foto de perfil ou tradução bíblica preferida na aba **Perfil**, **When** ele muda para **Início** ou **Bíblia**, **Then** o cabeçalho, a saudação, o avatar e a tradução exibida refletem imediatamente os novos valores salvos.
4. **Given** um usuário que criou um novo desafio, entrou em um desafio por convite ou saiu/excluiu um desafio, **When** ele acessa as abas **Desafios** e **Início**, **Then** a lista de desafios ativos, agendados e encerrados reflete exatamente o estado atual sem exibir desafios removidos nem omitir desafios recém-adicionados.

---

### User Story 3 - Abertura Ágil de Detalhes de Desafios, Sub-Abas e Capítulos Bíblicos (Priority: P2)

Além da barra principal de abas, o usuário navega frequentemente para dentro de um desafio específico (a partir de **Início** ou **Desafios**), alterna entre as sub-abas internas (`Ativos`, `Em breve`, `Encerrados` na lista de desafios; `Feed`, `Ranking` e `Regras` no detalhe do desafio no celular), abre capítulos no leitor bíblico e avança entre capítulos anterior e próximo. Essas transições ocorrem de forma fluida, com resposta imediata ao toque, carregamento enxuto dos dados necessários e exibição progressiva quando houver grande volume de registros ou fotos.

**Why this priority**: Depois da barra principal de abas, o detalhe do desafio e o leitor bíblico são as telas mais pesadas e mais acessadas do fluxo diário. Otimizá-las evita que o usuário sinta uma quebra brusca de velocidade ao sair de uma aba rápida e entrar em um desafio ou capítulo.

**Independent Test**: Pode ser testado abrindo um desafio com múltiplos participantes, check-ins e fotos a partir da aba **Desafios** ou **Início**, alternando entre as sub-abas internas, e abrindo capítulos consecutivos na aba **Bíblia**, medindo o tempo de abertura e a fluidez das transições.

**Acceptance Scenarios**:

1. **Given** um usuário na aba **Início** ou **Desafios**, **When** ele seleciona um desafio para abrir seus detalhes, **Then** a tela transita imediatamente exibindo um esqueleto coerente enquanto os dados carregam e apresenta o cabeçalho, o feed inicial e o ranking em tempo reduzido, mesmo em desafios com histórico extenso de check-ins.
2. **Given** um usuário dentro da aba **Desafios** ou dentro de um desafio no celular, **When** ele alterna entre as sub-abas internas (`Ativos` / `Em breve` / `Encerrados` ou `Feed` / `Ranking` / `Regras`), **Then** a troca ocorre instantaneamente sem novas esperas perceptíveis nem perda da posição de interação.
3. **Given** um usuário na aba **Bíblia** ou em um desafio tocando em "Ler capítulo", **When** ele abre um capítulo ou navega para o capítulo anterior/próximo no leitor, **Then** a estrutura do leitor aparece imediatamente e o texto do capítulo carrega rapidamente (especialmente para capítulos já visitados ou disponíveis em armazenamento temporário), sem etapas de espera desnecessárias antes de buscar o texto.
4. **Given** um desafio com vários check-ins contendo fotos e avatares de participantes, **When** o usuário abre o detalhe do desafio, **Then** o carregamento das informações principais do desafio não fica artificialmente atrasado por processamento sequencial desnecessário de imagens ou por busca integral de registros que não precisam ser transferidos para a tela.

---

### User Story 4 - Segurança, Privacidade e Consistência Preservadas nas Otimizações (Priority: P2)

Todas as melhorias de velocidade e reaproveitamento de dados respeitam rigorosamente o controle de acesso do Semeia. Nenhum participante vê informações de desafios privados dos quais não faz parte, nenhum dado de uma conta permanece visível após sair da conta no mesmo dispositivo, e contas bloqueadas ou com acesso revogado pelo administrador continuam impedidas de acessar dados protegidos ou realizar ações.

**Why this priority**: O desempenho jamais pode comprometer o isolamento de grupos privados, a aprovação obrigatória de contas nem a integridade de check-ins e pontuações já garantidos pelo aplicativo.

**Independent Test**: Pode ser testado saindo da Conta A e entrando na Conta B no mesmo navegador/dispositivo para verificar ausência total de resíduos visuais ou de dados da Conta A, além de revogar o acesso de uma conta ativa pelo painel de administração e confirmar que ela é bloqueada em ações protegidas e navegação subsequente.

**Acceptance Scenarios**:

1. **Given** um usuário autenticado que navegou por todas as abas do aplicativo, **When** ele sai da conta e outra pessoa faz login no mesmo dispositivo, **Then** nenhuma aba exibe dados, histórico de leituras, desafios ou avatar pertencentes ao usuário anterior.
2. **Given** um usuário cuja conta foi revogada ou bloqueada pelo administrador da plataforma, **When** esse usuário tenta navegar para áreas protegidas ou executar qualquer ação de leitura/escrita, **Then** o acesso continua sendo negado com redirecionamento para a tela de bloqueio/aprovação, sem que otimizações de desempenho permitam burlar a restrição.
3. **Given** um participante que foi removido de um desafio privado, **When** ele tenta acessar novamente aquele desafio ou visualizar sua lista de desafios, **Then** o sistema impede o acesso ao desafio privado e não exibe dados protegidos do grupo a partir de estados antigos.

---

### Edge Cases

- **Cliques rápidos e consecutivos em várias abas**: Se o usuário tocar rapidamente em `Desafios` → `Bíblia` → `Perfil` antes da primeira aba terminar de carregar, o sistema deve exibir exclusivamente a última aba escolhida (`Perfil`), sem sobrepor conteúdo atrasado de uma aba anterior nem deixar o indicador visual dessincronizado.
- **Conexão móvel lenta ou intermitente**: Se a rede estiver lenta durante uma troca de aba que exige busca no servidor, o aplicativo deve manter o destaque na aba escolhida e mostrar um estado de carregamento claro; se ocorrer falha de rede, deve apresentar uma mensagem amigável com opção de tentar novamente sem travar a barra de navegação.
- **Desafio com grande volume de histórico**: Em desafios com muitos meses de atividade, dezenas de membros ou centenas de check-ins, o cálculo do ranking e o carregamento do feed inicial não devem degradar a abertura da tela a ponto de parecer travada.
- **Alteração de preferências seguida de troca imediata de aba**: Se o usuário alterar o tema, nome ou tradução na aba `Perfil` e tocar imediatamente em `Bíblia` ou `Início`, o sistema não deve reverter visualmente para o valor anterior por conta de dados reaproveitados desatualizados.
- **Acesso direto por link profundo ou recarregamento completo**: Abrir diretamente uma URL interna (como `/desafios`, `/biblia`, `/perfil` ou `/desafios/[id]`) sem passar antes por outra aba deve continuar rápido, seguro e respeitando todas as regras de autenticação, aprovação e onboarding.
- **Usuário sem foto de perfil ou sem desafios ativos**: Abas com estados vazios ou usuário sem avatar não devem executar etapas desnecessárias de busca de mídias ou consultas dependentes vazias que adicionem latência à navegação.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: O sistema MUST fornecer feedback visual imediato ao toque/clique em qualquer aba principal (`Início`, `Desafios`, `Bíblia`, `Perfil` e `Aprovações`), atualizando o estado visual da navegação sem aguardar a conclusão do carregamento dos dados da tela de destino.
- **FR-002**: O sistema MUST exibir imediatamente um esqueleto de carregamento fiel ao layout da seção de destino sempre que a navegação para uma aba principal (`Início`, `Desafios`, `Bíblia`, `Perfil`, `Aprovações`), detalhe de desafio ou capítulo bíblico exigir espera de dados, evitando que a tela anterior permaneça congelada.
- **FR-003**: O sistema MUST eliminar verificações repetidas e sequenciais desnecessárias de identidade, status de aprovação e dados básicos de perfil dentro de uma mesma requisição de navegação entre abas, podendo reaproveitar a verificação de acesso da sessão por uma janela curta (até 30–60 segundos) durante trocas rápidas entre abas, mantendo validação imediata em qualquer ação de alteração de dados ou novo carregamento protegido.
- **FR-004**: O sistema MUST paralelizar buscas independentes de dados necessárias para compor cada aba e detalhe de tela, evitando encadeamentos sequenciais evitáveis que multipliquem o tempo de espera.
- **FR-005**: O sistema MUST transferir apenas os campos e recortes de dados estritamente necessários para a exibição inicial de cada aba (evitando carregar registros históricos completos, campos volumosos não exibidos ou consultas sem filtro temporal quando apenas o resumo do dia ou a primeira página é necessário).
- **FR-006**: O sistema MUST reaproveitar o conteúdo de abas visitadas recentemente durante uma janela curta de sessão (30 a 60 segundos) sem recarregar do servidor em revisitas dentro desse período, preparando antecipadamente transições frequentes entre abas principais e atualizando automaticamente após expirar a janela ou ao abrir diretamente o detalhe do desafio.
- **FR-007**: O sistema MUST invalidar ou atualizar prontamente os dados reaproveitados das abas impactadas sempre que o usuário concluir uma ação de alteração de dados (registrar leitura ou check-in, editar/excluir check-in, reagir, comentar, criar/editar/entrar/sair/excluir desafio, atualizar perfil ou aprovar/bloquear usuários).
- **FR-008**: O sistema MUST permitir que o conteúdo estático ou de baixa variação da aba **Bíblia** (como a estrutura dos 66 livros) seja apresentado de forma imediata, sem bloquear toda a tela aguardando consultas secundárias.
- **FR-009**: O sistema MUST manter a troca entre sub-abas internas (`Ativos`/`Em breve`/`Encerrados` em Desafios e `Feed`/`Ranking`/`Regras` no detalhe do desafio) imediata e sem recarregamento completo da tela.
- **FR-010**: O sistema MUST lidar de forma segura com trocas rápidas consecutivas de abas, garantindo que o conteúdo exibido corresponda sempre à última aba selecionada pelo usuário e que a navegação permaneça responsiva durante carregamentos em andamento.
- **FR-011**: O sistema MUST preservar integralmente todas as garantias de segurança, aprovação de contas, isolamento de desafios privados e privacidade de mídias, limpando qualquer estado temporário de sessão ao encerrar a sessão e garantindo que contas bloqueadas ou usuários removidos de desafios tenham qualquer ação de alteração ou novo carregamento de dados protegidos negado imediatamente, refletindo o bloqueio na navegação entre abas em no máximo 60 segundos.
- **FR-012**: O sistema MUST manter o carregamento de imagens (avatares e fotos de check-in) otimizado e sem etapas redundantes quando não houver mídia associada, evitando que a ausência ou o volume de mídias atrase o carregamento das informações textuais principais.

### Key Entities *(include if feature involves data)*

- **Contexto de Sessão e Acesso do Usuário**: Representa a identidade autenticada, o status de aprovação da conta, o papel de administrador da plataforma e preferências essenciais de exibição (nome, avatar e tradução preferida) reutilizadas de forma consistente entre as abas durante a navegação.
- **Visão de Aba Principal**: Representa o conjunto mínimo de informações necessário para apresentar cada seção principal (`Início`, `Desafios`, `Bíblia`, `Perfil` e `Aprovações`), com ciclo de vida claro de carregamento inicial, reaproveitamento temporário em revisitas e atualização após ações do usuário.
- **Resumo e Detalhe do Desafio**: Representa o recorte otimizado de informações de um desafio específico (resumo, progresso coletivo, ranking consolidado e primeira página do feed com interações), estruturado para evitar transferência excessiva de histórico bruto a cada abertura.
- **Contexto de Leitura Bíblica**: Representa o catálogo de livros, a sugestão de continuação de leitura e os capítulos recentemente acessados, permitindo abertura rápida do índice e transição fluida entre capítulos consecutivos.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Em 100% das trocas entre abas principais (`Início`, `Desafios`, `Bíblia`, `Perfil` e `Aprovações`), o usuário recebe feedback visual imediato (destaque da aba selecionada e transição/esqueleto de carregamento quando aplicável) em menos de 100 milissegundos após o toque ou clique.
- **SC-002**: Ao revisitar qualquer aba principal já acessada dentro da janela curta de reaproveitamento (30 a 60 segundos, sem alteração de dados pendente), o conteúdo completo da aba é exibido em menos de 300 milissegundos em 95% das navegações.
- **SC-003**: No primeiro acesso a cada aba principal em uma conexão padrão de internet (latência típica de rede residencial ou 4G), o conteúdo principal é exibido em menos de 800 milissegundos em 95% dos casos, representando uma redução perceptível de pelo menos 60% no tempo de espera em comparação ao comportamento anterior.
- **SC-004**: A abertura da tela de detalhe de um desafio ativo (com até 50 participantes e centenas de check-ins acumulados) exibe o conteúdo inicial utilizável em menos de 1,2 segundo em 95% dos casos sob conexão padrão.
- **SC-005**: A troca entre sub-abas internas (`Ativos`/`Em breve`/`Encerrados` e `Feed`/`Ranking`/`Regras`) conclui visualmente em menos de 100 milissegundos em 100% dos casos.
- **SC-006**: Em 100% das ações de escrita concluídas pelo usuário (check-in, alteração de perfil, criação/entrada em desafio), os dados atualizados são refletidos na próxima visita às abas afetadas sem necessidade de recarregar o aplicativo manualmente.
- **SC-007**: Em 100% dos testes de troca de conta no mesmo dispositivo, zero dados do usuário anterior permanecem visíveis; e em 100% dos testes de revogação/bloqueio de conta, qualquer ação de alteração ou novo carregamento de dados protegidos é negado imediatamente e a navegação entre abas reflete o bloqueio em no máximo 60 segundos.

## Assumptions

- O aplicativo continuará operando como aplicação web responsiva (mobile-first e desktop) acessada por navegadores modernos com suporte a navegação fluida entre telas.
- Modo offline (leitura ou navegação sem conexão à internet) está fora do escopo desta entrega; o foco exclusivo é velocidade e fluidez com o dispositivo conectado, apresentando aviso amigável com opção de tentar novamente em caso de falha ou queda de rede.
- O público-alvo utiliza o aplicativo majoritariamente em conexões móveis (4G/Wi-Fi doméstico no Brasil), onde múltiplas idas e vindas sequenciais ao servidor têm impacto perceptível elevado no tempo de resposta.
- As regras de negócio existentes — incluindo cálculo de pontuação, ofensiva diária estrita por fuso horário, aprovação obrigatória de cadastros, isolamento de grupos privados e privacidade (LGPD) — permanecem inalteradas; esta especificação foca exclusivamente em melhorar velocidade, responsividade e percepção de fluidez.
- Mudanças feitas por *outros* participantes em segundo plano (como um amigo publicando um novo check-in no desafio enquanto o usuário navega entre abas) não exigem atualização em tempo real instantânea (push); uma janela curta de atualização automática ou atualização ao entrar no desafio/recarregar é aceitável e esperada para o MVP.
- A medição de referência antes e depois das otimizações será verificada nos fluxos reais de navegação entre abas tanto no ambiente de desenvolvimento quanto em execução otimizada de produção, considerando latência realista de rede.
