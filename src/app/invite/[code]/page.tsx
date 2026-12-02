import Link from "next/link";
import { Calendar, Sprout, Trophy, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import type { InvitePreviewPayload } from "@/lib/supabase/database.types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { InviteJoinClient } from "./InviteJoinClient";

const CHALLENGE_TYPE_LABELS: Record<string, string> = {
  free_consistency: "Constância diária",
  whole_bible: "Bíblia inteira",
  testament: "Testamento",
  books: "Livro(s) específico(s)",
  chapters: "Capítulo(s) específico(s)",
  reading_plan: "Plano de leitura",
  collective_goal: "Meta coletiva",
};

const SCORING_MODE_LABELS: Record<string, string> = {
  active_days: "Dias ativos",
  chapters_read: "Capítulos lidos",
  bonus_points: "Pontos com bônus",
};

export default async function InvitePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const supabase = await createClient();

  const [{ data: authData }, { data: previewRaw }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.rpc("get_challenge_preview_by_invite", { p_invite_code: code }),
  ]);

  const preview = previewRaw as InvitePreviewPayload | null;

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
            <Sprout className="size-6" />
          </div>
          <span className="text-sm font-medium text-muted-foreground">
            Convite para desafio no Semeia
          </span>
        </div>

        {!preview ? (
          <Card>
            <CardHeader>
              <CardTitle>Convite inválido ou expirado</CardTitle>
              <CardDescription>
                O código <span className="font-mono font-semibold">{code}</span>{" "}
                não corresponde a nenhum desafio ativo. Peça um novo link ao
                administrador do grupo.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button className="w-full" render={<Link href="/" />}>
                Ir para o Semeia
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-border/70 shadow-sm">
            <CardHeader className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">
                  {CHALLENGE_TYPE_LABELS[preview.challenge_type] ??
                    preview.challenge_type}
                </Badge>
                <Badge variant="outline">
                  <Trophy className="mr-1 size-3 text-streak" />
                  {SCORING_MODE_LABELS[preview.scoring_mode] ??
                    preview.scoring_mode}
                </Badge>
              </div>
              <CardTitle className="text-2xl">{preview.title}</CardTitle>
              {preview.description ? (
                <CardDescription className="text-sm leading-relaxed">
                  {preview.description}
                </CardDescription>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-2 gap-3 rounded-2xl bg-secondary/50 p-3.5 text-sm">
                <div className="flex items-center gap-2">
                  <Users className="size-4 text-primary" />
                  <span>
                    <strong>{preview.member_count}</strong>{" "}
                    {preview.member_count === 1 ? "membro" : "membros"}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Calendar className="size-4 text-primary" />
                  <span>
                    {preview.start_date.split("-").reverse().join("/")} →{" "}
                    {preview.end_date.split("-").reverse().join("/")}
                  </span>
                </div>
              </div>

              <InviteJoinClient
                code={code.toUpperCase()}
                challengeId={preview.id}
                isAuthenticated={Boolean(authData.user)}
                alreadyMember={preview.already_member}
              />
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
