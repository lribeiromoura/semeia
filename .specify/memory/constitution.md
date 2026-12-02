# Semeia Constitution

## Core Principles

### I. Experiência Mobile-First & Hábito Sem Atrito
Toda tela, fluxo e interação do **Semeia** deve ser desenhada primeiro para uso móvel (PWA instalável com navegação inferior estilo GymRats), otimizada para uso com uma mão e leitura confortável da Bíblia (suporte nativo a tema claro e escuro, tipografia legível e carregamento rápido). O fluxo principal — abrir o app, ler um capítulo ou registrar uma leitura física e publicar o check-in nos desafios compatíveis — deve exigir o mínimo de toques possível.

### II. Segurança by Design e RLS Rigoroso (NON-NEGOTIABLE)
Nenhuma tabela de domínio no PostgreSQL/Supabase pode existir sem **Row Level Security (RLS)** habilitado e políticas explícitas de leitura/escrita. Dados de um desafio privado (feed, check-ins, fotos, reações, comentários, ranking e lista de membros) só podem ser acessados por participantes autenticados daquele desafio. Nenhuma chave privilegiada (`service_role`) pode vazar para o cliente; toda mutação crítica e cálculo de integridade (janela diária estrita, validação de escopo e pontuação) deve ser validado no servidor/banco.

### III. Abstração de Provedor da Bíblia (Adapter + Cache)
O consumo do texto bíblico externo deve sempre passar por Route Handlers do Next.js (`/api/bible/...`) atrás de uma interface de **Adapter** (`BibleProvider`). O cliente nunca deve acoplar-se diretamente a um endpoint externo específico. Capítulos buscados devem ser cacheados de forma responsável (evitando raspagem em massa e respeitando limites do provedor) para oferecer leitura instantânea e permitir troca de provedor sem impacto nas camadas de UI ou domínio.

### IV. Regra de Constância Estrita e Integridade Temporal
Check-ins de desafio seguem estritamente o dia civil atual no fuso horário configurado do desafio (padrão `America/Sao_Paulo`), sem check-in retroativo. Todos os cálculos de dia ativo, streak (ofensiva), teto diário e elegibilidade de escopo devem ser determinísticos, baseados em timestamp do servidor convertido para o fuso do desafio, garantindo ranking justo entre todos os participantes.

### V. Evolução Declarativa de Banco e Contratos Tipados
Toda alteração de schema, função SQL, trigger, política RLS ou bucket de Storage deve ser versionada em `supabase/migrations/` com suporte completo tanto ao **Supabase Local (CLI/Docker)** quanto ao **Supabase Cloud**. O código TypeScript deve operar em modo `strict`, com validação de entrada via `zod` nas fronteiras (Route Handlers / Server Actions) e tipos gerados/alinhados ao schema do Postgres.

### VI. Qualidade Verificável e Simplicidade Pragmática (YAGNI)
Regras de negócio críticas — cálculo de pontuação (Dias Ativos, Capítulos Lidos, Pontos com Bônus), cálculo de streak estrito por fuso, compatibilidade de capítulos com os 6 tipos de desafio e parser do Adapter da Bíblia — devem ter testes unitários automatizados antes ou junto da entrega. Evita-se complexidade especulativa fora do escopo do MVP (ex.: sem OAuth/senha além do Magic Link, sem chat em tempo real no MVP, sem microserviços).

## Technical & Stack Constraints

- **Framework**: Next.js (App Router) com React e TypeScript (`strict: true`).
- **Estilização & UI**: Tailwind CSS + shadcn/ui + suporte a temas Claro e Escuro + manifesto PWA.
- **Backend & Dados**: Supabase (PostgreSQL, Auth com E-mail e Senha, Storage privado/assinado para fotos de check-in e avatares, RLS).
- **Idioma**: Interface inteiramente em Português do Brasil (`pt-BR`); traduções da Bíblia selecionáveis pelo usuário (`NVI`, `ARA`, `ACF`, `NTLH` conforme disponibilidade do provedor) salvas no perfil.
- **Observabilidade e Resiliência**: Tratamento claro de erros de rede/provedor bíblico (fallback amigável permitindo registro manual de leitura caso a API externa esteja temporariamente indisponível).

## Development Workflow & Quality Gates

1. **Fluxo Spec-Driven Development**: Toda feature segue `constitution.md` → `spec.md` → `plan.md` (+ `data-model.md` e `contracts/`) → `tasks.md` → implementação incremental por User Story.
2. **Quality Gates antes de concluir cada User Story**:
   - `npm run lint` e `npm run typecheck` sem erros.
   - Testes unitários de regras de domínio (`scoring`, `streaks`, `scope-matcher`, `bible-adapter`) passando.
   - Migrations aplicáveis do zero (`supabase db reset` / validação SQL) com políticas RLS testadas.
   - Verificação visual mobile (`390x844`) e desktop em tema claro e escuro.
3. **Commits semânticos**: Commits pequenos e rastreáveis por fase/tarefa.

## Governance

Esta Constituição prevalece sobre decisões ad-hoc durante o planejamento e a implementação. Qualquer alteração de princípio arquitetural, flexibilização de RLS ou mudança de stack exige emenda explícita neste documento com atualização de versão e justificativa na seção de *Complexity Tracking* do `plan.md`.

**Version**: 1.1.0 | **Ratified**: 2026-12-01 | **Last Amended**: 2026-12-01 *(v1.1.0: Autenticação alterada de Magic Link para E-mail e Senha para eliminar dependência de SMTP/domínio próprio no MVP)*
