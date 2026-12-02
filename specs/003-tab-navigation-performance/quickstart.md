# Quickstart & Validation Guide: Otimização de Desempenho na Navegação entre Abas

**Feature**: `003-tab-navigation-performance` | **Date**: 2026-12-02

Este guia descreve os comandos e cenários reproduzíveis para validar de ponta a ponta todos os critérios de aceitação (`US1`–`US4`) e metas mensuráveis (`SC-001`–`SC-007`) após a implementação.

Veja os detalhes dos contratos em [navigation-and-cache-contracts.md](./contracts/navigation-and-cache-contracts.md) e das projeções/índices em [data-model.md](./data-model.md).

---

## Pré-requisitos

1. Dependências instaladas e variáveis configuradas em `.env.local` (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `PLATFORM_ADMIN_EMAILS`).
2. Banco Supabase (local via CLI ou cloud) com a migration `20261202000005_navigation_performance_indexes.sql` aplicada.
3. Duas contas de teste aprovadas (**Conta A** e **Conta B**) e acesso à conta de administrador da plataforma para testar isolamento e revogação.

---

## 1. Quality Gates Automatizados

Execute na raiz do repositório:

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

**Resultado esperado**:
- `lint` e `typecheck` concluem com `0` erros.
- Todos os testes unitários existentes (`scoring`, `timezone-streaks`, `scope-matcher`, `bible-adapter`, `image-sanitizer`, `security-validators`) e novos testes de desempenho/segurança (`access-cookie`, `storage-url-cache`, `bible-client-cache`) passam 100%.
- `npm run build` gera o build de produção sem erros nem avisos de configuração do `next.config.ts`.

---

## 2. Subir o Aplicativo em Modo Otimizado (Produção Local)

> **Nota**: Medições de latência (`SC-001`–`SC-005`) devem ser validadas em execução de produção (`npm run start`), pois `npm run dev` compila rotas sob demanda no primeiro acesso.

```bash
npm run build && npm run start
```

Abra `http://localhost:3000` em uma janela do Chrome com DevTools aberto (`Network` + `Performance`, testando em viewport mobile `390x844` e desktop `1280x800`, nos temas Claro e Escuro).

---

## 3. Cenários de Validação Ponta a Ponta

### Cenário A — Feedback Visual Imediato e Primeiro Acesso (`US1`, `SC-001`, `SC-003`)
1. Faça login com a **Conta A** e aguarde a aba **Início** (`/`) carregar completamente.
2. Abra a aba **Network** do DevTools (opcionalmente simule rede **Fast 4G** ou **Slow 4G** para observar os esqueletos).
3. Toque em **Desafios** → **Bíblia** → **Perfil** → **Início**.
4. **Verifique**:
   - O destaque ativo na `BottomNav` / `DesktopSidebar` muda em `< 100ms` no instante do clique (`SC-001`).
   - Quando a rede está lenta ou no primeiro acesso frio, o esqueleto fiel ao layout da aba de destino aparece imediatamente (nunca fica congelado na aba anterior).
   - Na aba **Bíblia**, os 66 livros aparecem imediatamente mesmo antes do card "Continuar de onde você parou" finalizar (`FR-008`).
   - No modo de rede normal, o primeiro carregamento das abas principais conclui em `< 800ms` (`SC-003`) e não apresenta múltiplas chamadas redundantes a `/auth/v1/user` nem à tabela `account_access` durante trocas sucessivas.

### Cenário B — Revisitas Instantâneas e Cliques Rápidos Consecutivos (`US2`, `FR-006`, `FR-010`, `SC-002`)
1. Com todas as abas principais já visitadas nos últimos 30 segundos, alterne rapidamente: **Início** → **Desafios** → **Bíblia** → **Perfil** → **Início**.
2. **Verifique**:
   - Cada revisita exibe o conteúdo completo em `< 300ms` sem disparar nova cascata no servidor (`SC-002`).
3. Sob rede reduzida (**Slow 4G**), clique em sequência rápida em **Desafios** → **Bíblia** → **Perfil** em menos de 1 segundo.
4. **Verifique**:
   - A navegação permanece responsiva e termina exibindo exclusivamente **Perfil** com o indicador ativo em **Perfil** (`FR-010`).

### Cenário C — Frescor Imediato Após Ações do Usuário (`US2`, `FR-007`, `SC-006`)
1. Visite **Início**, **Desafios** e **Bíblia** (populando o cache de 45s).
2. Pelo botão central `+` (ou pelo leitor bíblico), publique uma nova leitura/check-in em um desafio ativo.
3. Volte imediatamente para **Início** e para **Desafios** / detalhe do desafio.
4. **Verifique**:
   - Contagem de capítulos, ofensiva, status "Feito hoje", histórico pessoal e feed do desafio exibem imediatamente a nova leitura sem precisar recarregar a página manualmente (`SC-006`).
5. Em **Perfil**, altere o nome de exibição e a tradução preferida, salve e clique imediatamente em **Início** e **Bíblia**.
6. **Verifique**:
   - Saudação, cabeçalho e tradução preferida refletem os valores novos imediatamente.

### Cenário D — Detalhe do Desafio, Sub-Abas e Leitor Bíblico (`US3`, `SC-004`, `SC-005`)
1. A partir de **Desafios**, clique em um desafio ativo com check-ins, reações, comentários e fotos.
2. **Verifique**:
   - O esqueleto do detalhe aparece imediatamente e o conteúdo útil carrega em `< 1,2s` (`SC-004`).
   - No mobile (`390x844`), alternar entre `Feed`, `Ranking` e `Regras` (e `Ativos` / `Em breve` / `Encerrados` em Desafios) responde em `< 100ms` (`SC-005`).
3. Abra um capítulo na **Bíblia**, aguarde o texto carregar e clique em **Próximo** e depois em **Anterior**.
4. **Verifique**:
   - O capítulo pré-carregado / revisitado aparece quase instantaneamente sem tela travada, mantendo todo o tráfego atrás de `/api/bible/chapters/...`.

### Cenário E — Segurança, Troca de Conta e Revogação de Acesso (`US4`, `FR-011`, `SC-007`)
1. Navegue por todas as abas com a **Conta A** (incluindo um capítulo na Bíblia e um desafio privado da Conta A).
2. Em **Perfil**, clique em **Sair da conta**.
3. **Verifique**:
   - O cookie `semeia_access_ctx` foi removido (Application → Cookies no DevTools).
   - Faça login com a **Conta B** na mesma janela e navegue por **Início**, **Desafios**, **Bíblia** e **Perfil**.
   - Zero dados, avatares, histórico ou desafios da Conta A aparecem (`SC-007`).
4. Em outra sessão/janela como **Administrador da Plataforma**, bloqueie a **Conta B** em `/admin/aprovacoes`.
5. Na sessão da **Conta B**:
   - Tente publicar um check-in ou alterar o perfil → **bloqueado imediatamente** com erro de acesso (`403` / redirecionamento).
   - Aguarde a expiração da janela curta (≤ 45–60s) e navegue entre abas → **redirecionado automaticamente** para `/aguardando-aprovacao` (`SC-007`).

### Cenário F — Queda de Rede e Recuperação (`Edge Case`, Q4)
1. No DevTools (`Network`), marque **Offline** e clique em uma aba não cacheada ou detalhe de desafio.
2. **Verifique**:
   - A barra de navegação continua utilizável e a fronteira de erro amigável (`error.tsx`) exibe mensagem clara em português com botão **Tentar novamente**.
3. Restaure a rede e clique em **Tentar novamente** → o conteúdo carrega normalmente.
