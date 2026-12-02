"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { BIBLE_BOOKS, type ChapterRef } from "@/lib/bible/catalog";
import { CURATED_PLANS } from "@/lib/bible/plans";
import type { ChallengeType, ScoringMode } from "@/lib/supabase/database.types";
import type { ScopeConfig } from "@/lib/domain/validators";
import { DEFAULT_TIMEZONE, getCivilDateInTimezone } from "@/lib/domain/timezone";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

const MODALITIES: {
  value: ChallengeType;
  label: string;
  description: string;
}[] = [
  {
    value: "free_consistency",
    label: "Constância diária (leitura livre)",
    description: "Qualquer capítulo da Bíblia conta para manter a ofensiva diária.",
  },
  {
    value: "whole_bible",
    label: "Bíblia inteira",
    description: "Percorra os 66 livros (1.189 capítulos) acompanhando o % concluído.",
  },
  {
    value: "testament",
    label: "Antigo ou Novo Testamento",
    description: "Foco completo no Antigo (929 caps.) ou Novo Testamento (260 caps.).",
  },
  {
    value: "books",
    label: "Livro(s) específico(s)",
    description: "Escolha um ou mais livros (ex.: Evangelho de João, Provérbios).",
  },
  {
    value: "chapters",
    label: "Capítulo(s) específico(s)",
    description: "Monte uma lista exata de capítulos selecionados para o grupo.",
  },
  {
    value: "reading_plan",
    label: "Plano temático ou cronológico",
    description: "Use um dos planos curados prontos em português.",
  },
  {
    value: "collective_goal",
    label: "Meta coletiva do grupo",
    description: "Todos os participantes somam capítulos rumo a um alvo compartilhado.",
  },
];

function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function CreateChallengeWizard() {
  const router = useRouter();
  const today = React.useMemo(
    () => getCivilDateInTimezone(new Date(), DEFAULT_TIMEZONE),
    []
  );

  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [challengeType, setChallengeType] =
    React.useState<ChallengeType>("free_consistency");

  // Scope specifics
  const [testament, setTestament] = React.useState<"OT" | "NT">("NT");
  const [selectedBooks, setSelectedBooks] = React.useState<number[]>([43]);
  const [selectedChapters, setSelectedChapters] = React.useState<ChapterRef[]>([
    { book: 19, chapter: 23 },
    { book: 19, chapter: 91 },
  ]);
  const [chapterDraftBook, setChapterDraftBook] = React.useState("43");
  const [chapterDraftNum, setChapterDraftNum] = React.useState("3");
  const [planSlug, setPlanSlug] = React.useState(CURATED_PLANS[1].slug);
  const [collectiveBaseScope, setCollectiveBaseScope] = React.useState<
    "any" | "OT" | "NT" | "books"
  >("any");

  // Scoring & period
  const [scoringMode, setScoringMode] =
    React.useState<ScoringMode>("active_days");
  const [dailyMinChapters, setDailyMinChapters] = React.useState(1);
  const [pointsPerChapter, setPointsPerChapter] = React.useState(10);
  const [dailyChapterCap, setDailyChapterCap] = React.useState(3);
  const [streakBonus, setStreakBonus] = React.useState(5);
  const [reflectionBonus, setReflectionBonus] = React.useState(5);

  const [enableCollectiveGoal, setEnableCollectiveGoal] = React.useState(false);
  const [collectiveGoalChapters, setCollectiveGoalChapters] =
    React.useState(100);

  const [startDate, setStartDate] = React.useState(today);
  const [endDate, setEndDate] = React.useState(() => addDaysIso(today, 30));
  const [timezone, setTimezone] = React.useState(DEFAULT_TIMEZONE);

  const [submitting, setSubmitting] = React.useState(false);
  const [createdChallenge, setCreatedChallenge] = React.useState<{
    id: string;
    title: string;
    invite_code: string;
  } | null>(null);
  const [copied, setCopied] = React.useState(false);

  function toggleBook(bookNum: number) {
    setSelectedBooks((prev) =>
      prev.includes(bookNum)
        ? prev.filter((n) => n !== bookNum)
        : [...prev, bookNum].sort((a, b) => a - b)
    );
  }

  function handleAddChapter() {
    const b = Number(chapterDraftBook);
    const ch = Number(chapterDraftNum);
    const book = BIBLE_BOOKS.find((x) => x.number === b);
    if (!book || !Number.isInteger(ch) || ch < 1 || ch > book.totalChapters) {
      toast.error("Informe um capítulo válido para este livro.");
      return;
    }
    if (selectedChapters.some((item) => item.book === b && item.chapter === ch)) {
      return;
    }
    setSelectedChapters((prev) => [...prev, { book: b, chapter: ch }]);
  }

  function buildScopeConfig(): ScopeConfig {
    switch (challengeType) {
      case "free_consistency":
        return { kind: "free_consistency" };
      case "whole_bible":
        return { kind: "whole_bible" };
      case "testament":
        return { kind: "testament", testament };
      case "books":
        return { kind: "books", bookNumbers: selectedBooks };
      case "chapters":
        return { kind: "chapters", chapters: selectedChapters };
      case "reading_plan":
        return { kind: "reading_plan", planSlug };
      case "collective_goal":
        return {
          kind: "collective_goal",
          baseScope: collectiveBaseScope,
          bookNumbers:
            collectiveBaseScope === "books" ? selectedBooks : undefined,
        };
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (
      (challengeType === "books" ||
        (challengeType === "collective_goal" &&
          collectiveBaseScope === "books")) &&
      selectedBooks.length === 0
    ) {
      toast.error("Selecione pelo menos 1 livro bíblico.");
      return;
    }

    if (challengeType === "chapters" && selectedChapters.length === 0) {
      toast.error("Adicione pelo menos 1 capítulo ao escopo.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/challenges", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description: description.trim() || null,
          challengeType,
          scopeConfig: buildScopeConfig(),
          scoringMode,
          scoringConfig:
            scoringMode === "bonus_points"
              ? {
                  pointsPerChapter,
                  dailyChapterCap,
                  streakBonus,
                  reflectionBonus,
                }
              : {},
          dailyMinChapters,
          collectiveGoalChapters:
            challengeType === "collective_goal" || enableCollectiveGoal
              ? collectiveGoalChapters
              : null,
          startDate,
          endDate,
          timezone,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        toast.error(data.error?.message || "Erro ao criar desafio.");
        return;
      }

      setCreatedChallenge(data.challenge);
      toast.success("Desafio criado com sucesso!");
    } catch {
      toast.error("Falha de comunicação ao criar desafio.");
    } finally {
      setSubmitting(false);
    }
  }

  if (createdChallenge) {
    const inviteUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}/invite/${createdChallenge.invite_code}`
        : `/invite/${createdChallenge.invite_code}`;

    return (
      <Card className="border-primary/30">
        <CardHeader className="text-center space-y-2">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-primary/15 text-primary">
            <Sparkles className="size-6" />
          </div>
          <CardTitle className="text-2xl">{createdChallenge.title}</CardTitle>
          <CardDescription>
            Seu desafio privado está pronto! Compartilhe o link ou código curto
            no WhatsApp com seus amigos.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-2xl bg-secondary/60 p-4 text-center space-y-1">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">
              Código de convite
            </p>
            <p className="font-mono text-2xl font-bold tracking-widest">
              {createdChallenge.invite_code}
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={async () => {
              await navigator.clipboard.writeText(inviteUrl);
              setCopied(true);
              toast.success("Link de convite copiado!");
              setTimeout(() => setCopied(false), 2000);
            }}
          >
            {copied ? (
              <>
                <Check className="size-4 text-primary" />
                Link copiado!
              </>
            ) : (
              <>
                <Copy className="size-4" />
                Copiar link de convite
              </>
            )}
          </Button>

          <Button
            type="button"
            size="lg"
            className="w-full"
            onClick={() => {
              router.push(`/desafios/${createdChallenge.id}`);
              router.refresh();
            }}
          >
            Ir para o desafio
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>1. Informações básicas</CardTitle>
          <CardDescription>
            Dê um nome inspirador e defina o período do grupo.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Field>
            <FieldLabel htmlFor="ch-title">Nome do desafio</FieldLabel>
            <Input
              id="ch-title"
              required
              maxLength={80}
              placeholder="Ex.: Provérbios em 31 Dias — Célula"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>

          <Field>
            <FieldLabel htmlFor="ch-desc">Descrição (opcional)</FieldLabel>
            <Textarea
              id="ch-desc"
              maxLength={400}
              rows={3}
              placeholder="Qual é o propósito ou combinado do grupo?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="ch-start">Data de início</FieldLabel>
              <Input
                id="ch-start"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="ch-end">Data de término</FieldLabel>
              <Input
                id="ch-end"
                type="date"
                required
                min={startDate}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </Field>
          </div>

          <Field>
            <FieldLabel>Fuso horário do desafio</FieldLabel>
            <Select
              value={timezone}
              onValueChange={(v) => {
                if (v) setTimezone(v);
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="America/Sao_Paulo">
                  Brasília / São Paulo (America/Sao_Paulo)
                </SelectItem>
                <SelectItem value="America/Manaus">
                  Manaus (America/Manaus)
                </SelectItem>
                <SelectItem value="America/Fortaleza">
                  Fortaleza (America/Fortaleza)
                </SelectItem>
                <SelectItem value="Europe/Lisbon">
                  Lisboa (Europe/Lisbon)
                </SelectItem>
                <SelectItem value="America/New_York">
                  Nova York (America/New_York)
                </SelectItem>
              </SelectContent>
            </Select>
            <FieldDescription>
              Todos os check-ins seguem estritamente o dia civil neste fuso.
            </FieldDescription>
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>2. Modalidade do desafio</CardTitle>
          <CardDescription>
            Escolha quais leituras serão válidas neste grupo.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <RadioGroup
            value={challengeType}
            onValueChange={(val) => setChallengeType(val as ChallengeType)}
          >
            {MODALITIES.map((m) => (
              <label
                key={m.value}
                className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border/80 p-3.5 transition-colors hover:bg-secondary/40 has-data-checked:border-primary has-data-checked:bg-accent/35"
              >
                <RadioGroupItem value={m.value} className="mt-0.5" />
                <div className="space-y-0.5">
                  <div className="text-sm font-medium">{m.label}</div>
                  <p className="text-xs text-muted-foreground">
                    {m.description}
                  </p>
                </div>
              </label>
            ))}
          </RadioGroup>

          {challengeType === "testament" ? (
            <div className="grid grid-cols-2 gap-2 pt-2">
              <Button
                type="button"
                variant={testament === "OT" ? "default" : "outline"}
                onClick={() => setTestament("OT")}
              >
                Antigo Testamento (39 livros)
              </Button>
              <Button
                type="button"
                variant={testament === "NT" ? "default" : "outline"}
                onClick={() => setTestament("NT")}
              >
                Novo Testamento (27 livros)
              </Button>
            </div>
          ) : null}

          {challengeType === "collective_goal" ? (
            <div className="space-y-3 rounded-2xl bg-secondary/40 p-4">
              <Field>
                <FieldLabel htmlFor="cg-target">
                  Meta coletiva de capítulos do grupo
                </FieldLabel>
                <Input
                  id="cg-target"
                  type="number"
                  min={1}
                  required
                  value={collectiveGoalChapters}
                  onChange={(e) =>
                    setCollectiveGoalChapters(Math.max(1, Number(e.target.value)))
                  }
                />
              </Field>
              <Field>
                <FieldLabel>Quais leituras contam para a meta?</FieldLabel>
                <Select
                  value={collectiveBaseScope}
                  onValueChange={(v) => {
                    if (v)
                      setCollectiveBaseScope(
                        v as "any" | "OT" | "NT" | "books"
                      );
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="any">Qualquer capítulo da Bíblia</SelectItem>
                    <SelectItem value="OT">Apenas Antigo Testamento</SelectItem>
                    <SelectItem value="NT">Apenas Novo Testamento</SelectItem>
                    <SelectItem value="books">Livros específicos</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>
          ) : null}

          {challengeType === "books" ||
          (challengeType === "collective_goal" &&
            collectiveBaseScope === "books") ? (
            <div className="space-y-2 pt-2">
              <p className="text-xs font-medium text-muted-foreground">
                Livros selecionados: {selectedBooks.length}
              </p>
              <div className="grid max-h-56 grid-cols-2 gap-2 overflow-y-auto rounded-2xl border border-border p-3 sm:grid-cols-3">
                {BIBLE_BOOKS.map((b) => {
                  const checked = selectedBooks.includes(b.number);
                  return (
                    <label
                      key={b.number}
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-secondary/60"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => toggleBook(b.number)}
                      />
                      <span className="truncate">{b.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          ) : null}

          {challengeType === "chapters" ? (
            <div className="space-y-3 pt-2">
              <div className="flex flex-wrap gap-2">
                <Select
                  value={chapterDraftBook}
                  onValueChange={(v) => {
                    if (v) setChapterDraftBook(v);
                  }}
                >
                  <SelectTrigger className="flex-1 min-w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BIBLE_BOOKS.map((b) => (
                      <SelectItem key={b.number} value={String(b.number)}>
                        {b.name} ({b.totalChapters})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  type="number"
                  min={1}
                  className="w-24"
                  value={chapterDraftNum}
                  onChange={(e) => setChapterDraftNum(e.target.value)}
                  placeholder="Cap."
                />
                <Button type="button" variant="secondary" onClick={handleAddChapter}>
                  <Plus className="size-4" />
                  Adicionar
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {selectedChapters.map((item) => {
                  const book = BIBLE_BOOKS.find((b) => b.number === item.book);
                  return (
                    <span
                      key={`${item.book}:${item.chapter}`}
                      className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-medium"
                    >
                      {book?.name} {item.chapter}
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedChapters((prev) =>
                            prev.filter(
                              (x) =>
                                !(x.book === item.book && x.chapter === item.chapter)
                            )
                          )
                        }
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </span>
                  );
                })}
              </div>
            </div>
          ) : null}

          {challengeType === "reading_plan" ? (
            <div className="space-y-2 pt-2">
              <FieldLabel>Plano curado em português</FieldLabel>
              <RadioGroup value={planSlug} onValueChange={setPlanSlug}>
                {CURATED_PLANS.map((plan) => (
                  <label
                    key={plan.slug}
                    className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border/80 p-3 hover:bg-secondary/40"
                  >
                    <RadioGroupItem value={plan.slug} className="mt-0.5" />
                    <div className="space-y-0.5">
                      <div className="text-sm font-medium">
                        {plan.title}{" "}
                        <span className="text-xs font-normal text-muted-foreground">
                          ({plan.totalDays} dias · {plan.totalChapters} caps.)
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {plan.description}
                      </p>
                    </div>
                  </label>
                ))}
              </RadioGroup>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>3. Pontuação e meta diária</CardTitle>
          <CardDescription>
            Defina como o ranking do grupo será calculado.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <RadioGroup
            value={scoringMode}
            onValueChange={(v) => setScoringMode(v as ScoringMode)}
          >
            <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border/80 p-3.5">
              <RadioGroupItem value="active_days" className="mt-0.5" />
              <div>
                <div className="text-sm font-medium">Dias ativos</div>
                <p className="text-xs text-muted-foreground">
                  1 ponto por dia em que o participante atingir a meta mínima diária.
                </p>
              </div>
            </label>
            <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border/80 p-3.5">
              <RadioGroupItem value="chapters_read" className="mt-0.5" />
              <div>
                <div className="text-sm font-medium">Capítulos lidos</div>
                <p className="text-xs text-muted-foreground">
                  Soma total de capítulos válidos lidos durante o período.
                </p>
              </div>
            </label>
            <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border/80 p-3.5">
              <RadioGroupItem value="bonus_points" className="mt-0.5" />
              <div>
                <div className="text-sm font-medium">Pontos com bônus</div>
                <p className="text-xs text-muted-foreground">
                  Pontos por capítulo com teto diário + bônus de ofensiva + bônus por reflexão/versículo.
                </p>
              </div>
            </label>
          </RadioGroup>

          <Field>
            <FieldLabel htmlFor="daily-min">
              Meta mínima diária (capítulos/dia para contar dia ativo e streak)
            </FieldLabel>
            <Input
              id="daily-min"
              type="number"
              min={1}
              max={50}
              value={dailyMinChapters}
              onChange={(e) =>
                setDailyMinChapters(Math.max(1, Number(e.target.value)))
              }
            />
          </Field>

          {scoringMode === "bonus_points" ? (
            <div className="grid grid-cols-2 gap-3 rounded-2xl bg-secondary/40 p-4">
              <Field>
                <FieldLabel htmlFor="pts-ch">Pts / capítulo</FieldLabel>
                <Input
                  id="pts-ch"
                  type="number"
                  min={1}
                  value={pointsPerChapter}
                  onChange={(e) => setPointsPerChapter(Number(e.target.value))}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="pts-cap">Teto diário (caps.)</FieldLabel>
                <Input
                  id="pts-cap"
                  type="number"
                  min={1}
                  value={dailyChapterCap}
                  onChange={(e) => setDailyChapterCap(Number(e.target.value))}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="pts-streak">Bônus de streak</FieldLabel>
                <Input
                  id="pts-streak"
                  type="number"
                  min={0}
                  value={streakBonus}
                  onChange={(e) => setStreakBonus(Number(e.target.value))}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="pts-refl">Bônus reflexão/versículo</FieldLabel>
                <Input
                  id="pts-refl"
                  type="number"
                  min={0}
                  value={reflectionBonus}
                  onChange={(e) => setReflectionBonus(Number(e.target.value))}
                />
              </Field>
            </div>
          ) : null}

          {challengeType !== "collective_goal" ? (
            <div className="space-y-3 rounded-2xl border border-border/80 p-3.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">
                    Adicionar meta coletiva opcional
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Mostra uma barra compartilhada com o total de capítulos do grupo.
                  </p>
                </div>
                <Switch
                  checked={enableCollectiveGoal}
                  onCheckedChange={setEnableCollectiveGoal}
                />
              </div>
              {enableCollectiveGoal ? (
                <Input
                  type="number"
                  min={1}
                  value={collectiveGoalChapters}
                  onChange={(e) =>
                    setCollectiveGoalChapters(
                      Math.max(1, Number(e.target.value))
                    )
                  }
                  placeholder="Ex.: 300 capítulos"
                />
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Button type="submit" size="lg" className="w-full" disabled={submitting}>
        {submitting ? (
          <>
            <Spinner />
            Criando desafio...
          </>
        ) : (
          "Criar desafio privado"
        )}
      </Button>
    </form>
  );
}
