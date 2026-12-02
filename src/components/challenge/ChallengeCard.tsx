import Link from "next/link";
import { Calendar, ChevronRight, Flame, Trophy } from "lucide-react";
import type { ChallengeType, ScoringMode } from "@/lib/supabase/database.types";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export interface ChallengeSummaryItem {
  id: string;
  title: string;
  description: string | null;
  challenge_type: ChallengeType;
  scoring_mode: ScoringMode;
  daily_min_chapters: number;
  start_date: string;
  end_date: string;
  timezone: string;
  created_at: string;
  role: string;
  status: "upcoming" | "active" | "ended";
}

export const CHALLENGE_TYPE_LABELS: Record<string, string> = {
  free_consistency: "Constância diária",
  whole_bible: "Bíblia inteira",
  testament: "Testamento",
  books: "Livro(s) específico(s)",
  chapters: "Capítulo(s) específico(s)",
  reading_plan: "Plano de leitura",
  collective_goal: "Meta coletiva",
};

export const SCORING_MODE_LABELS: Record<string, string> = {
  active_days: "Dias ativos",
  chapters_read: "Capítulos lidos",
  bonus_points: "Pontos com bônus",
};

interface ChallengeCardProps {
  challenge: Pick<
    ChallengeSummaryItem,
    | "id"
    | "title"
    | "description"
    | "challenge_type"
    | "scoring_mode"
    | "daily_min_chapters"
    | "start_date"
    | "end_date"
  > & {
    role?: string;
    status?: "upcoming" | "active" | "ended";
  };
}

export function ChallengeCard({ challenge }: ChallengeCardProps) {
  const statusBadge =
    challenge.status === "upcoming"
      ? { label: "Em breve", variant: "secondary" as const }
      : challenge.status === "ended"
        ? { label: "Encerrado", variant: "outline" as const }
        : { label: "Ativo", variant: "default" as const };

  return (
    <Link href={`/desafios/${challenge.id}`} className="block group">
      <Card className="transition-colors hover:border-primary/40">
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
                <Badge variant="secondary">
                  {CHALLENGE_TYPE_LABELS[challenge.challenge_type] ??
                    challenge.challenge_type}
                </Badge>
                {challenge.role === "admin" ? (
                  <Badge variant="outline">Admin</Badge>
                ) : null}
              </div>
              <CardTitle className="text-lg leading-snug group-hover:text-primary transition-colors">
                {challenge.title}
              </CardTitle>
              {challenge.description ? (
                <CardDescription className="line-clamp-2">
                  {challenge.description}
                </CardDescription>
              ) : null}
            </div>
            <ChevronRight className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
          </div>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Trophy className="size-3.5 text-streak" />
            {SCORING_MODE_LABELS[challenge.scoring_mode] ??
              challenge.scoring_mode}
          </span>
          <span className="inline-flex items-center gap-1">
            <Flame className="size-3.5 text-streak" />
            Mín. {challenge.daily_min_chapters}{" "}
            {challenge.daily_min_chapters === 1 ? "cap./dia" : "caps./dia"}
          </span>
          <span className="inline-flex items-center gap-1">
            <Calendar className="size-3.5" />
            {challenge.start_date.split("-").reverse().join("/")} –{" "}
            {challenge.end_date.split("-").reverse().join("/")}
          </span>
        </CardContent>
      </Card>
    </Link>
  );
}
