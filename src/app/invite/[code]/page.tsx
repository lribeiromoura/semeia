import Link from "next/link";
import { redirect } from "next/navigation";
import { Calendar, Lock, LogIn, Sprout, Trophy, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasAdminClientConfig } from "@/lib/supabase/admin";
import { getAccountAccess } from "@/lib/security/access";
import { INVITE_CODE_REGEX } from "@/lib/domain/validators";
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

export const dynamic = "force-dynamic";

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
  const normalizedCode = code.trim().toUpperCase();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // FR-022: Unauthenticated visitors NEVER see challenge title, description, dates, or member count.
  if (!user) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-10">
        <div className="w-full max-w-md space-y-6">
          <div className="flex flex-col items-center gap-2 text-center">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
              <Sprout className="size-6" />
            </div>
            <span className="text-sm font-medium text-muted-foreground">
              Convite privado · Semeia
            </span>
          </div>

          <Card className="border-border/70 shadow-sm">
            <CardHeader className="space-y-2 text-center">
              <div className="mx-auto flex size-11 items-center justify-center rounded-2xl bg-secondary text-primary">
                <Lock className="size-5" />
              </div>
              <CardTitle className="text-xl">
                Você recebeu um convite para o Semeia
              </CardTitle>
              <CardDescription className="text-sm leading-relaxed">
                Os detalhes do desafio são privados e visíveis apenas para
                membros autenticados e aprovados. Entre ou crie sua conta para
                continuar.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                size="lg"
                className="w-full"
                render={
                  <Link
                    href={`/login?next=${encodeURIComponent(
                      `/invite/${normalizedCode}`
                    )}`}
                  />
                }
              >
                <LogIn className="size-4" />
                Entrar ou criar conta
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                <Link
                  href="/privacidade"
                  className="underline underline-offset-4 hover:text-foreground"
                >
                  Política de Privacidade e LGPD
                </Link>
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  const access = await getAccountAccess(supabase, user);
  if (!access || access.approval_status !== "approved") {
    // Save pending invite code for automatic enrollment upon approval (zero challenge details disclosed)
    if (
      access?.approval_status === "pending" &&
      INVITE_CODE_REGEX.test(normalizedCode) &&
      hasAdminClientConfig()
    ) {
      const admin = createAdminClient();
      await admin
        .from("account_access")
        .update({ pending_invite_code: normalizedCode })
        .eq("user_id", user.id)
        .eq("approval_status", "pending");
    }
    redirect("/aguardando-aprovacao");
  }

  const { data: previewRaw } = await supabase.rpc(
    "get_challenge_preview_by_invite",
    { p_invite_code: normalizedCode }
  );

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
                Este link de convite não corresponde a nenhum desafio ativo.
                Peça um novo link ao administrador do grupo.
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
                code={normalizedCode}
                challengeId={preview.id}
                alreadyMember={preview.already_member}
              />
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
