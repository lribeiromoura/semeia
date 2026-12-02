# UI & Design System Contract: Semeia MVP

**Feature**: `001-semeia-mvp` | **Date**: 2026-12-01 | **Stack**: shadcn/ui (2026 / Base UI `base-maia`) + Tailwind CSS v4 (OKLCH)

Este contrato define a arquitetura visual, os tokens semânticos, o inventário de componentes `shadcn/ui`, os padrões de interação mobile/desktop e as regras do leitor bíblico a serem seguidos na implementação (`FR-008`, `FR-016`, `FR-017`, `FR-018`).

---

## 1. Configuração Base (`components.json`)

O projeto usa **shadcn/ui (CLI v4 / padrão 2026)** sobre **Base UI** (`@base-ui/react`) com estilo estrutural **`base-maia`** e Tailwind CSS v4 CSS-first:

```json
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "style": "base-maia",
  "rsc": true,
  "tsx": true,
  "tailwind": {
    "config": "",
    "css": "src/app/globals.css",
    "baseColor": "stone",
    "cssVariables": true,
    "prefix": ""
  },
  "iconLibrary": "lucide",
  "aliases": {
    "components": "@/components",
    "utils": "@/lib/utils",
    "ui": "@/components/ui",
    "lib": "@/lib",
    "hooks": "@/hooks"
  }
}
```

### Convenções Obrigatórias (Base UI + React 19)
- **Composição polimórfica**: usar a prop `render` do Base UI (ex.: `<DrawerTrigger render={<Button />} />`) em vez do legado `asChild` do Radix.
- **React 19**: componentes em `src/components/ui/` sem `forwardRef`, preservando atributos `data-slot="..."`.
- **Safari Mobile / Overlays**: `body { position: relative; }` em `src/app/globals.css` e suporte explícito a `env(safe-area-inset-bottom)` na navegação inferior e barras flutuantes.
- **Alvos de toque mobile**: usar o utilitário `Hitbox` em botões de ícone, reações rápidas e controles de capítulo para garantir área clicável mínima confortável (`>= 44x44px`) sem distorcer o layout visual.

---

## 2. Tokens Semânticos OKLCH — Paleta Orgânica Editorial ("Semeia")

Todos os componentes devem consumir exclusivamente variáveis semânticas Tailwind v4 (`@theme inline`), sem cores hardcoded (`bg-white`, `text-gray-500`).

### Tokens de Cor (`src/app/globals.css`)

| Token | Modo Claro (Papel Quente) | Modo Escuro (Carvão Aconchegante) | Uso Principal |
|---|---|---|---|
| `--background` | `oklch(0.978 0.008 85)` | `oklch(0.185 0.009 75)` | Fundo principal de páginas e leitor bíblico |
| `--foreground` | `oklch(0.225 0.014 75)` | `oklch(0.945 0.010 85)` | Texto principal e títulos |
| `--card` | `oklch(0.992 0.005 85)` | `oklch(0.225 0.011 75)` | Cards de feed, desafios e ranking |
| `--card-foreground` | `oklch(0.225 0.014 75)` | `oklch(0.945 0.010 85)` | Texto dentro de cards |
| `--popover` | `oklch(0.992 0.005 85)` | `oklch(0.235 0.011 75)` | Drawers, Dialogs, Popovers |
| `--primary` | `oklch(0.470 0.088 145)` | `oklch(0.690 0.095 145)` | Verde-oliva/sálvia Semeia (CTAs, aba ativa, CTA `+`) |
| `--primary-foreground` | `oklch(0.985 0.006 90)` | `oklch(0.175 0.014 145)` | Texto sobre `--primary` |
| `--secondary` | `oklch(0.942 0.014 90)` | `oklch(0.275 0.013 75)` | Chips, superfícies secundárias, badges sutis |
| `--secondary-foreground` | `oklch(0.280 0.018 80)` | `oklch(0.910 0.012 85)` | Texto sobre `--secondary` |
| `--muted` | `oklch(0.948 0.010 85)` | `oklch(0.260 0.010 75)` | Fundos discretos, skeletons, barras inativas |
| `--muted-foreground` | `oklch(0.500 0.015 75)` | `oklch(0.700 0.012 80)` | Metadados, horários, números de versículo |
| `--accent` | `oklch(0.935 0.032 145)` | `oklch(0.295 0.032 145)` | Hover sutil e destaque de versículo selecionado |
| `--accent-foreground` | `oklch(0.280 0.050 145)` | `oklch(0.920 0.030 145)` | Texto sobre `--accent` |
| `--streak` *(custom Semeia)* | `oklch(0.680 0.165 58)` | `oklch(0.750 0.155 62)` | Acento âmbar quente para ofensivas (`🔥`), medalhas e progresso de streak |
| `--streak-foreground` | `oklch(0.200 0.030 55)` | `oklch(0.170 0.025 55)` | Texto/ícone sobre `--streak` |
| `--destructive` | `oklch(0.560 0.195 25)` | `oklch(0.640 0.185 25)` | Remoção, erros e ações destrutivas |
| `--border` | `oklch(0.895 0.012 85)` | `oklch(0.310 0.012 75)` | Divisores e bordas suaves |
| `--ring` | `oklch(0.470 0.088 145)` | `oklch(0.690 0.095 145)` | Foco acessível (`focus-visible`) |

- **Raios de borda (estilo `base-maia`)**: `--radius: 0.875rem` (`14px`) para cards e sheets, `rounded-full` para pills de reação, badges de streak e botão central `+`.

---

## 3. Tipografia & Leitor Bíblico (`FR-008`)

- **UI Sans (`--font-sans`)**: `Plus Jakarta Sans` (via `next/font/google`, weights `400, 500, 600, 700`).
- **Leitura Editorial (`--font-serif`)**: `Lora` (via `next/font/google`, weights `400, 500, 600, italic`), aplicada ao corpo de texto dos capítulos bíblicos e aos cards de versículo destacado no feed.
- **Escala de fonte do leitor (`A-` / `A+`)**:
  - Persistida em `localStorage` sob chave `semeia:reader-font-scale` (valores: `'sm' | 'md' | 'lg' | 'xl'`, padrão `'md'`).
  - Tamanhos: `sm` (`1rem / 1.75`), `md` (`1.125rem / 1.85`), `lg` (`1.25rem / 1.9`), `xl` (`1.375rem / 1.95`).
  - Largura máxima da coluna de texto: `max-w-[65ch]` centralizada dentro da coluna principal (`~680px`).
- **Números de versículo**: sobrescrito discreto (`text-xs font-sans tabular-nums text-muted-foreground mr-1.5 select-none`).
- **Interação de destaque de versículo**:
  - Tocar em um ou mais versículos aplica destaque suave (`bg-accent/70 rounded-sm underline decoration-primary/40 decoration-dotted underline-offset-4`).
  - Enquanto houver `>= 1` versículo selecionado, exibe uma **barra flutuante inferior** acima da bottom nav (com `safe-area`) oferecendo:
    1. `"Anexar ao check-in"` (abre fluxo de check-in com a referência e texto já preenchidos)
    2. `"Copiar"` (copia texto + referência formatada + feedback `Sonner`)
    3. `"Limpar"` (limpa seleção)

---

## 4. App Shell Responsivo (`FR-017`, `FR-018`)

### Mobile (`< 1024px`)
- **Bottom Nav fixa** (`lg:hidden`, `pb-[env(safe-area-inset-bottom)]`, fundo translúcido com `backdrop-blur` e borda superior suave):
  - 5 posições simétricas:
    1. `Início` (`/`) — ícone `Home`
    2. `Desafios` (`/desafios`) — ícone `Trophy`
    3. **Botão central destacado `+`** — círculo elevado em `--primary` com ícone `Plus`, abre em 1 toque o `Drawer` de **Registro Rápido de Leitura / Check-in** (`source = 'physical'` ou atalho para continuar leitura no app)
    4. `Bíblia` (`/biblia`) — ícone `BookOpen`
    5. `Perfil` (`/perfil`) — ícone `User`
- **Respiro inferior**: conteúdo principal aplica `pb-24` para nunca ficar encoberto pela bottom nav ou barra flutuante do leitor.

### Desktop (`>= 1024px`)
- **Sidebar esquerda fixa** (`hidden lg:flex w-64 shrink-0 border-r`):
  - Logo/marca **Semeia** no topo
  - Botão CTA destacado **"Registrar leitura"** (`Plus`) no topo/meio da sidebar
  - 4 links principais (`Início`, `Desafios`, `Bíblia`, `Perfil`) com estado ativo claro
  - Rodapé da sidebar com alternador de tema (`ThemeToggle`) e resumo compacto do perfil
- **Coluna principal focada**:
  - Em `Início`, `Desafios` (lista), `Bíblia` e `Perfil`: coluna central confortável (`max-w-2xl` / `~680px`) centralizada na área útil.
  - Em **Detalhe do Desafio (`/desafios/[id]`)**: layout de 2 colunas no desktop (`grid lg:grid-cols-[minmax(0,680px)_340px] gap-6`):
    - **Coluna principal (`~680px`)**: cabeçalho do desafio + abas/feed cronológico de check-ins.
    - **Painel lateral contextual (`340px`, sticky)**: progresso coletivo (quando houver), ranking ao vivo compacto, ofensiva do usuário e resumo das regras/convite.
    - No mobile (`< 1024px`), Feed, Ranking e Regras alternam por `Tabs` limpas na coluna única.

---

## 5. Padrão Responsive Drawer/Dialog (`ResponsiveModal`)

Todos os fluxos secundários e contextuais usam o componente compartilhado `src/components/ui/responsive-modal.tsx`:
- **Mobile (`< 768px`)**: renderiza `Drawer` (Base UI Bottom Sheet com arraste vertical para fechar, `max-h-[90dvh]` com scroll interno e `pb-[env(safe-area-inset-bottom)]`).
- **Desktop (`>= 768px`)**: renderiza `Dialog` centralizado (Base UI modal com `max-w-lg`).

### Fluxos que usam `ResponsiveModal`:
1. **Check-in Multi-Desafio** (ao concluir capítulo no leitor ou via botão `+`)
2. **Registro de Leitura Física** (seleção de livro + capítulo(s) + desafios compatíveis)
3. **Comentários de Check-in** (lista cronológica + input de novo comentário)
4. **Seletor de Livro / Capítulo / Tradução** dentro do leitor bíblico
5. **Compartilhar Convite** (link copiável + código curto + resumo)

---

## 6. Inventário de Componentes `shadcn/ui` (MVP)

Instalados via CLI v4 (`npx shadcn@latest add ...`) usando o preset `base-maia`:
- **Base & Ações**: `button`, `button-group`, `badge`, `avatar`, `separator`, `hitbox`
- **Formulários**: `field`, `input`, `input-group`, `textarea`, `label`, `select`, `checkbox`, `switch`, `radio-group`
- **Overlays & Feedback**: `drawer`, `dialog`, `sonner`, `alert`, `spinner`, `skeleton`, `empty`
- **Navegação & Conteúdo**: `card`, `item`, `tabs`, `progress`, `dropdown-menu`, `scroll-area`
