# UI Security & Privacy Flows Contract

**Feature**: `002-app-security-hardening`  
**Design System**: Mantém 100% o contrato `base-maia` (Base UI + Tailwind CSS v4 OKLCH, papel quente claro / carvão aconchegante escuro, mobile-first `390x844` + desktop `>= 1024px`).

---

## 1. Tela de Cadastro (`/login` — Aba "Criar conta")
- **Novos campos obrigatórios**:
  - `Nome` (`min 2`, `max 80` caracteres) — identifica o solicitante na fila de aprovação.
  - `Senha` atualizada para mínimo de **8 caracteres** (`minLength={8}`, placeholder `"Mínimo 8 caracteres"`).
  - Checkbox obrigatório (desmarcado por padrão) com texto claro e destacado: *"Li e concordo com a [Política de Privacidade](/privacidade), autorizando o tratamento dos meus dados pessoais e das minhas leituras/reflexões bíblicas exclusivamente para uso nos desafios privados do Semeia."*
- **Link "Esqueci minha senha"** (aba "Entrar"):
  - Se `NEXT_PUBLIC_PASSWORD_RECOVERY_ENABLED === "true"`: abre fluxo de solicitação de redefinição por e-mail.
  - Caso contrário (MVP sem SMTP): exibe aviso amigável em linguagem simples (*"Esqueceu sua senha? Peça ajuda ao administrador do Semeia para redefinir seu acesso."*), sem qualquer menção técnica a Supabase ou configurações internas.
- **Submissão de cadastro**: chama `POST /api/auth/signup` (nunca expondo enumeração de e-mail nem erros crus).

## 2. Tela de Espera / Bloqueio (`/aguardando-aprovacao`)
- Rota acessível apenas para usuários autenticados com `approval_status !== 'approved'` (se aprovado, redireciona automaticamente para `/`).
- **Estado `pending`**: cartão centralizado mobile-first explicando *"Seu cadastro foi recebido! O Semeia é restrito a amigos aprovados — assim que o administrador liberar seu acesso, você poderá entrar."* Botões: **"Verificar novamente"** (recarrega status) e **"Sair da conta"**.
- **Estado `rejected` ou `blocked`**: mensagem neutra e respeitosa (*"Seu acesso ao Semeia não está liberado no momento."*), link para `/privacidade` (canal de contato) e botão **"Sair da conta"**.

## 3. Página de Convite Privado (`/invite/[code]`)
- **Visitante não autenticado**: exibe apenas cartão genérico *"Você recebeu um convite para um desafio no Semeia — entre ou crie sua conta para visualizar e participar"* com botão para `/login?next=/invite/[code]` (**sem** título, descrição, datas ou número de membros).
- **Usuário autenticado não aprovado**: redireciona/exibe estado de espera (`/aguardando-aprovacao`) sem revelar detalhes do desafio.
- **Usuário autenticado e aprovado**: exibe prévia completa do desafio e botão **"Confirmar participação"** (consumindo `POST /api/invites/join`).

## 4. Painel de Aprovações do Administrador (`/admin/aprovacoes`)
- Visível e acessível **exclusivamente** para `is_platform_admin = true` (link discreto "Aprovações" exibido no Perfil / Sidebar apenas para o administrador da plataforma; usuários comuns recebem `404`/`redirect`).
- **3 Abas mobile-first (`Tabs`)**:
  1. **Pendentes** *(badge com contagem)*: cartões mostrando Nome, E-mail, data da solicitação, badge de alerta âmbar **"+30 dias — revisar"** quando aplicável, e ações: **Aprovar**, **Bloquear** e **Excluir definitivamente** (com confirmação).
  2. **Pré-autorizados**: formulário simples para colar 1 ou vários e-mails (separados por vírgula ou quebra de linha) + observação opcional, e lista de e-mails pré-autorizados com botão remover.
  3. **Usuários**: lista de aprovados e bloqueados com filtro rápido e ação **Bloquear** / **Reaprovar** (botão desabilitado/oculto para o próprio administrador da plataforma; zero opção de promover co-administrador).

## 5. Política de Privacidade (`/privacidade`)
- Página pública (acessível sem login, linkada no rodapé de `/login` e na aba `/perfil`).
- Conteúdo editorial limpo em `pt-BR` cobrindo:
  1. Controlador e canal de contato para direitos do titular (LGPD Art. 18).
  2. Quais dados coletamos e reconhecimento explícito de **dados pessoais sensíveis** (leituras bíblicas e reflexões — LGPD Art. 5º, II e Art. 11).
  3. Finalidade exclusiva, isolamento por grupo privado (e-mail nunca visível a outros membros) e ausência de rastreadores publicitários de terceiros.
  4. Segurança das imagens (remoção automática de GPS/EXIF e links temporários).
  5. Retenção e descarte de dados (revisão/eliminação de cadastros pendentes > 30 dias e recusados).
  6. Versão atual e data da política (`v2026-12-01`).

## 6. Perfil (`/perfil`) e Edição Same-Day no Feed
- **Perfil**: adiciona cartão **"Segurança da conta"** com formulário "Alterar senha" (senha atual, nova senha ≥ 8 chars, confirmar nova senha), link para **Política de Privacidade (`/privacidade`)** e, apenas se `is_platform_admin`, atalho para **Painel de Aprovações (`/admin/aprovacoes`)**.
- **Feed do Desafio**: em check-ins do próprio usuário cujo `checkinDate === todayInChallengeTz`, exibe botão discreto **"Editar reflexão"** que abre `ResponsiveModal` para atualizar reflexão e versículo destacado via `PATCH /api/checkins/[id]`. Em dias anteriores, o botão não é exibido (e a API/trigger bloqueia qualquer tentativa).
