# Quickstart: Semeia MVP

**Feature**: `001-semeia-mvp` | **Date**: 2026-12-01

Este guia descreve como executar o **Semeia** localmente após a implementação das tarefas em `tasks.md`.

## Pré-requisitos

- **Node.js 22+** e **npm**
- **Supabase CLI** (`brew install supabase/tap/supabase`) + **Docker** (para modo Supabase Local) **OU** uma conta gratuita no **Supabase Cloud**

## Opção A: Rodar com Supabase Local (Recomendado para desenvolvimento)

```bash
# 1. Instalar dependências do Next.js
npm install

# 2. Subir PostgreSQL, Auth (Magic Link com Mailpit local) e Storage
supabase start

# 3. Aplicar todas as migrations e seed (planos curados)
supabase db reset

# 4. Copiar variáveis de ambiente usando a URL e ANON_KEY exibidas pelo `supabase start`
cp .env.example .env.local

# 5. Iniciar a aplicação Next.js
npm run dev
```

- App: `http://localhost:3000`
- Caixa de e-mail local (Magic Links): `http://localhost:54324` (Mailpit/Inbucket do Supabase Local)
- Supabase Studio local: `http://localhost:54323`

## Opção B: Rodar com Supabase Cloud

1. Crie um projeto no [Supabase Dashboard](https://supabase.com/dashboard).
2. Em **Authentication → URL Configuration**, adicione `http://localhost:3000/auth/callback` em *Redirect URLs*.
3. Vincule e aplique as migrations versionadas:
   ```bash
   supabase link --project-ref <SEU_PROJECT_REF>
   supabase db push
   ```
4. Preencha `.env.local` com `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` e `NEXT_PUBLIC_SITE_URL=http://localhost:3000`.
5. Execute `npm run dev`.

## Variáveis de Ambiente (`.env.example`)

```bash
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=sua-anon-key
# Opcional: customização do provedor bíblico (padrão: bolls-life)
BIBLE_PROVIDER=bolls-life
BIBLE_PROVIDER_BASE_URL=https://bolls.life
```

## Verificação e Testes

```bash
npm run typecheck
npm run lint
npm run test
```

## Validação Visual e Fluxos End-to-End (Pós-Implementação)

1. **Auth + Onboarding + Convite (`US-1`)**: Acesse `/invite/<CODIGO>` sem sessão → solicite Magic Link → abra o e-mail no Mailpit (`http://localhost:54324`) → conclua onboarding (`nome`, tradução `NVI`) → valide redirecionamento automático ao convite e entrada no desafio.
2. **Design System `base-maia` + Temas OKLCH (`FR-016`)**: Alterne entre tema **Claro** (papel quente + verde-oliva + âmbar) e **Escuro** (carvão aconchegante) em viewports mobile (`390x844`) e desktop (`1280x800`), conferindo contraste e ausência de overflow horizontal.
3. **Navegação & Responsive Drawer/Dialog (`FR-017`, `FR-018`)**:
   - Mobile (`390x844`): verifique a Bottom Nav fixa com 4 abas + botão central `+`; toque em `+` e confirme abertura como **Bottom Sheet (`Drawer` Base UI)** com arraste para fechar.
   - Desktop (`1280x800`): verifique a **Sidebar esquerda fixa**, coluna central focada (`~680px`), painel lateral de ranking em `/desafios/[id]` e abertura de check-in/comentários como **`Dialog`** centralizado.
4. **Leitor Bíblico + Check-in Multi-Desafio (`US-3`, `FR-008`)**: Abra `/biblia/43/3` (`João 3`), teste o controle `A-`/`A+` (recarregue a página e valide persistência), toque em `João 3:16` para exibir a barra flutuante ("Anexar ao check-in" / "Copiar") e conclua a publicação em múltiplos desafios compatíveis (ver [api-contracts.md](./contracts/api-contracts.md) e [ui-design-system.md](./contracts/ui-design-system.md)).
5. **PWA Manifesto (`SC-006`)**: Abra `/manifest.webmanifest` e valide nome `Semeia`, ícones `192x192` e `512x512` e modo `standalone`.
