import Link from "next/link";
import { redirect } from "next/navigation";
import { Clock, ShieldAlert, Sprout } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getAccountAccess } from "@/lib/security/access";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ApprovalStatusClient } from "./ApprovalStatusClient";

export const dynamic = "force-dynamic";

export default async function AguardandoAprovacaoPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const access = await getAccountAccess(supabase, user);
  if (access?.approval_status === "approved") {
    const targetPath = access.auto_joined_challenge_id
      ? `/desafios/${access.auto_joined_challenge_id}`
      : "/";

    const { data: profile } = await supabase
      .from("profiles")
      .select("onboarding_completed")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile?.onboarding_completed) {
      redirect(
        targetPath !== "/"
          ? `/onboarding?next=${encodeURIComponent(targetPath)}`
          : "/onboarding"
      );
    }

    redirect(targetPath);
  }

  const isPending = !access || access.approval_status === "pending";
  const hasPendingInvite = Boolean(access?.pending_invite_code);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
            <Sprout className="size-6" />
          </div>
          <span className="text-sm font-medium text-muted-foreground">
            Semeia · Acesso restrito a convidados
          </span>
        </div>

        <Card className="border-border/70 shadow-sm">
          <CardHeader className="space-y-3 text-center">
            <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-secondary text-primary">
              {isPending ? (
                <Clock className="size-6" />
              ) : (
                <ShieldAlert className="size-6 text-destructive" />
              )}
            </div>
            <CardTitle className="text-xl">
              {isPending
                ? "Cadastro recebido! Aguardando aprovação"
                : "Acesso não liberado no momento"}
            </CardTitle>
            <CardDescription className="text-sm leading-relaxed">
              {isPending
                ? hasPendingInvite
                  ? "O Semeia é uma comunidade privada entre amigos. Assim que o administrador aprovar seu cadastro, você será incluído automaticamente no desafio do convite."
                  : "O Semeia é uma comunidade privada entre amigos. Assim que o administrador liberar seu cadastro, você poderá entrar e participar dos desafios."
                : "Sua conta não possui liberação ativa para acessar o aplicativo no momento. Em caso de dúvida ou para exercer direitos previstos na LGPD, consulte nossa Política de Privacidade."}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <ApprovalStatusClient isPending={isPending} />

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
