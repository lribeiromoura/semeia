# API & RPC Contracts: Semeia MVP

**Feature**: `001-semeia-mvp` | **Date**: 2026-12-01

Todos os endpoints autenticados utilizam sessão por cookie via `@supabase/ssr` e validam payload com `zod`. Erros seguem o formato padronizado:

```json
{
  "error": {
    "code": "STRING_CODE",
    "message": "Mensagem amigável em português"
  }
}
```

---

## 1. Bible API Proxy (Adapter + Cache)

### `GET /api/bible/translations`
Retorna as traduções em português suportadas pelo provedor ativo.

**Response `200 OK`**:
```json
{
  "provider": "bolls-life",
  "translations": [
    { "code": "NVI", "name": "Nova Versão Internacional", "language": "pt-BR" },
    { "code": "ARA", "name": "Almeida Revista e Atualizada", "language": "pt-BR" },
    { "code": "ACF", "name": "Almeida Corrigida Fiel", "language": "pt-BR" },
    { "code": "NTLH", "name": "Nova Tradução na Linguagem de Hoje", "language": "pt-BR" }
  ]
}
```

### `GET /api/bible/chapters/[translation]/[book]/[chapter]`
Busca um capítulo específico (livro `1..66`, capítulo `1..N`), consultando primeiro o cache (`bible_chapter_cache` + Next cache) e, em miss, o provedor externo configurado (`BollsLifeProvider` / fallback).

**Response `200 OK`**:
```json
{
  "provider": "bolls-life",
  "translation": "NVI",
  "book": {
    "number": 43,
    "name": "João",
    "abbrev": "Jo",
    "testament": "NT",
    "totalChapters": 21
  },
  "chapter": 3,
  "cached": true,
  "verses": [
    { "verse": 1, "text": "Havia um fariseu chamado Nicodemos..." },
    { "verse": 16, "text": "Porque Deus tanto amou o mundo..." }
  ]
}
```

**Erros**:
- `400 INVALID_REFERENCE`: livro fora de `1..66` ou capítulo excede o livro.
- `404 TRANSLATION_UNAVAILABLE`: tradução não disponível no provedor.
- `503 BIBLE_PROVIDER_UNAVAILABLE`: provedor externo indisponível (UI oferece atalho de leitura física).

---

## 2. Convites e Desafios (RPCs + Route Handlers)

### RPC `get_challenge_preview_by_invite(p_invite_code text)`
Chamável por qualquer visitante (ou autenticado) via página `/invite/[code]`.

**Response**:
```json
{
  "id": "uuid",
  "title": "Provérbios em 31 Dias",
  "description": "Um capítulo por dia com a célula",
  "challenge_type": "books",
  "scoring_mode": "active_days",
  "start_date": "2026-12-01",
  "end_date": "2026-12-31",
  "timezone": "America/Sao_Paulo",
  "member_count": 12,
  "already_member": false
}
```

### RPC `join_challenge_by_invite(p_invite_code text)`
Autenticado. Insere `auth.uid()` em `challenge_members` como `member` (idempotente se já for membro) e retorna `challenge_id`.

### `POST /api/challenges`
Cria novo desafio privado e adiciona o criador como `admin`.

**Request Body (Zod)**:
```json
{
  "title": "Provérbios em 31 Dias",
  "description": "Leitura diária da sabedoria",
  "challengeType": "books",
  "scopeConfig": { "kind": "books", "bookNumbers": [20] },
  "readingPlanId": null,
  "scoringMode": "bonus_points",
  "scoringConfig": {
    "pointsPerChapter": 10,
    "dailyChapterCap": 3,
    "streakBonus": 5,
    "reflectionBonus": 5
  },
  "dailyMinChapters": 1,
  "collectiveGoalChapters": 300,
  "startDate": "2026-12-01",
  "endDate": "2026-12-31",
  "timezone": "America/Sao_Paulo"
}
```

**Response `201 Created`**: retorna o objeto do desafio criado incluindo `invite_code`.

### `POST /api/challenges/[id]/invite/regenerate`
Restrito a `admin` do desafio. Gera novo `invite_code` único, invalidando o anterior imediatamente.

---

## 3. Leituras Pessoais e Check-in Multi-Desafio

### `POST /api/readings`
Cria 1 registro em `reading_logs` e publica `challenge_checkins` em todos os desafios selecionados pelo usuário que sejam válidos (membro ativo, desafio vigente na data civil estrita do servidor no fuso do desafio e ao menos 1 capítulo compatível com o escopo).

**Request Body (Zod)**:
```json
{
  "chapters": [
    { "book": 43, "chapter": 3 }
  ],
  "translationCode": "NVI",
  "source": "in_app",
  "targetChallenges": [
    {
      "challengeId": "uuid-1",
      "highlightedVerseRef": "João 3:16",
      "highlightedVerseText": "Porque Deus tanto amou o mundo...",
      "reflection": "Lembrete poderoso hoje de manhã!",
      "photoPath": "uuid-1/user-uuid/photo.webp"
    },
    {
      "challengeId": "uuid-2",
      "highlightedVerseRef": "João 3:16",
      "highlightedVerseText": "Porque Deus tanto amou o mundo...",
      "reflection": "Lembrete poderoso hoje de manhã!",
      "photoPath": null
    }
  ]
}
```

**Response `201 Created`**:
```json
{
  "readingLogId": "uuid",
  "publishedCheckins": [
    {
      "checkinId": "uuid",
      "challengeId": "uuid-1",
      "checkinDate": "2026-12-01",
      "matchedChaptersCount": 1
    }
  ],
  "skippedChallenges": [
    {
      "challengeId": "uuid-3",
      "reason": "OUTSIDE_CHALLENGE_PERIOD"
    }
  ]
}
```

> **Regra estrita de data**: Nenhum campo de data enviado pelo cliente é aceito. O servidor calcula `checkin_date` usando o relógio do servidor convertido para `challenge.timezone`.

---

## 4. Ranking, Feed e Interações Sociais

### `GET /api/challenges/[id]/leaderboard`
Restrito a membros do desafio. Retorna ranking ordenado conforme `scoring_mode`, progresso coletivo e medalhas de cada membro.

**Response `200 OK`**:
```json
{
  "challengeId": "uuid",
  "scoringMode": "active_days",
  "todayInChallengeTz": "2026-12-01",
  "collectiveProgress": {
    "currentChapters": 142,
    "targetChapters": 300,
    "percent": 47.3
  },
  "entries": [
    {
      "rank": 1,
      "userId": "uuid",
      "displayName": "Ana Silva",
      "avatarUrl": "https://...",
      "score": 12,
      "activeDays": 12,
      "totalChapters": 18,
      "uniqueScopeChapters": 15,
      "scopeTotalChapters": 31,
      "scopePercent": 48.4,
      "currentStreak": 7,
      "bestStreak": 7,
      "checkedInToday": true,
      "badges": ["first_checkin", "streak_3", "streak_7"]
    }
  ]
}
```

### `GET /api/challenges/[id]/feed?cursor=<iso_timestamp>&limit=20`
Restrito a membros do desafio. Retorna feed cronológico decrescente com signed URLs temporárias para `photo_path`, contadores agregados de reações, quais reações o usuário atual marcou e contagem/preview de comentários.

### `POST /api/checkins/[id]/reactions`
Alterna (toggle) uma reação temática (`amen` | `fire` | `heart` | `insight`) para o usuário autenticado.

**Request Body**: `{ "reactionType": "amen" }`  
**Response `200 OK`**: `{ "active": true, "counts": { "amen": 4, "fire": 2, "heart": 1, "insight": 0 } }`

### `GET /api/checkins/[id]/comments` & `POST /api/checkins/[id]/comments` & `DELETE /api/checkins/[id]/comments?commentId=...`
- `POST` body: `{ "content": "Amém! Esse capítulo falou muito comigo também." }` (1..300 chars).
- `DELETE`: permitido apenas para o autor do comentário ou `admin` do desafio.
