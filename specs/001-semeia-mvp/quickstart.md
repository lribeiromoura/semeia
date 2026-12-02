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
