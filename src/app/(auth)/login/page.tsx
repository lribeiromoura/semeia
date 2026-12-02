"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, LogIn, ShieldCheck, Sparkles, Sprout, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import {
  extractInviteCodeFromPath,
  sanitizeNextPath,
} from "@/lib/domain/validators";
import { isPasswordRecoveryEnabled } from "@/lib/security/privacy";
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
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

function mapSafeLoginError(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower.includes("rate limit")) {
    return "Muitas tentativas em sequência. Aguarde um instante e tente novamente.";
  }
  if (lower.includes("email not confirmed")) {
    return "Confirme seu e-mail para concluir o acesso.";
  }
  return "E-mail ou senha incorretos.";
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams.get("next"));
  const authError = searchParams.get("error");
  const recoveryEnabled = isPasswordRecoveryEnabled();

  const [mode, setMode] = React.useState<"login" | "signup">("login");
  const [displayName, setDisplayName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [acceptPrivacy, setAcceptPrivacy] = React.useState(false);
  const [showRecoveryHint, setShowRecoveryHint] = React.useState(false);
  const [sendingReset, setSendingReset] = React.useState(false);
  const [loading, setLoading] = React.useState(false);

  async function redirectAfterAuth(userId: string) {
    const supabase = createClient();
    const [{ data: access }, { data: profile }] = await Promise.all([
      supabase
        .from("account_access")
        .select("approval_status, auto_joined_challenge_id")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("profiles")
        .select("onboarding_completed")
        .eq("id", userId)
        .maybeSingle(),
    ]);

    if (access && access.approval_status !== "approved") {
      router.replace("/aguardando-aprovacao");
      router.refresh();
      return;
    }

    const resolvedTarget =
      nextPath !== "/"
        ? nextPath
        : access?.auto_joined_challenge_id
          ? `/desafios/${access.auto_joined_challenge_id}`
          : "/";

    if (!profile?.onboarding_completed) {
      const target =
        resolvedTarget && resolvedTarget !== "/"
          ? `/onboarding?next=${encodeURIComponent(resolvedTarget)}`
          : "/onboarding";
      router.replace(target);
      router.refresh();
      return;
    }

    router.replace(resolvedTarget);
    router.refresh();
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      toast.error("Informe seu e-mail e senha.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (error || !data.user) {
        toast.error(mapSafeLoginError(error?.message ?? ""));
        return;
      }

      toast.success("Bem-vindo de volta!");
      await redirectAfterAuth(data.user.id);
    } catch {
      toast.error("Não foi possível entrar no momento. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = displayName.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (trimmedName.length < 2) {
      toast.error("Informe seu nome (mínimo 2 caracteres).");
      return;
    }
    if (!trimmedEmail) {
      toast.error("Informe um e-mail válido.");
      return;
    }
    if (password.length < 8) {
      toast.error("A senha deve ter pelo menos 8 caracteres.");
      return;
    }
    if (password !== confirmPassword) {
      toast.error("As senhas não coincidem.");
      return;
    }
    if (!acceptPrivacy) {
      toast.error(
        "Aceite a Política de Privacidade para concluir seu cadastro."
      );
      return;
    }

    setLoading(true);
    try {
      const inviteCode = extractInviteCodeFromPath(nextPath);
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: trimmedName,
          email: trimmedEmail,
          password,
          acceptPrivacy: true,
          inviteCode,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        toast.error(
          data.error?.message ||
            "Não foi possível concluir o cadastro. Verifique seus dados."
        );
        return;
      }

      if (data.hasSession) {
        if (data.approvalStatus === "approved") {
          toast.success(
            data.autoJoinedChallengeId
              ? "Conta liberada e participação no desafio confirmada!"
              : "Conta criada e liberada!"
          );
          const resolvedNext = data.autoJoinedChallengeId
            ? `/desafios/${data.autoJoinedChallengeId}`
            : nextPath;
          const target =
            resolvedNext && resolvedNext !== "/"
              ? `/onboarding?next=${encodeURIComponent(resolvedNext)}`
              : "/onboarding";
          router.replace(target);
          router.refresh();
          return;
        }

        toast.info(
          inviteCode
            ? "Cadastro recebido! Assim que aprovado, você entrará automaticamente no desafio."
            : "Cadastro recebido! Aguarde a aprovação do administrador."
        );
        router.replace("/aguardando-aprovacao");
        router.refresh();
        return;
      }

      toast.info(
        "Cadastro recebido! Confira seu e-mail se solicitado e entre pela aba Entrar."
      );
      setMode("login");
    } catch {
      toast.error("Erro inesperado ao criar conta.");
    } finally {
      setLoading(false);
    }
  }

  async function handlePasswordRecovery() {
    if (!recoveryEnabled) {
      setShowRecoveryHint((prev) => !prev);
      return;
    }
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      toast.error("Informe seu e-mail acima para recuperar a senha.");
      return;
    }
    setSendingReset(true);
    try {
      const supabase = createClient();
      await supabase.auth.resetPasswordForEmail(trimmedEmail, {
        redirectTo: `${window.location.origin}/auth/callback?next=/perfil`,
      });
      toast.success(
        "Se o e-mail estiver cadastrado, enviaremos instruções de redefinição."
      );
    } catch {
      toast.error("Não foi possível solicitar a recuperação agora.");
    } finally {
      setSendingReset(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="flex size-14 items-center justify-center rounded-3xl bg-primary text-primary-foreground shadow-sm">
            <Sprout className="size-7" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight">Semeia</h1>
          <p className="text-sm text-muted-foreground max-w-xs">
            Constância na Palavra em comunidade. Leia todo dia, registre seu
            check-in e caminhe com seus amigos.
          </p>
        </div>

        <Card className="border-border/70 shadow-sm">
          <CardHeader>
            <CardTitle className="text-xl">
              {mode === "login" ? "Entrar na sua conta" : "Criar nova conta"}
            </CardTitle>
            <CardDescription>
              {nextPath.startsWith("/invite/")
                ? "Entre ou crie sua conta para visualizar e aceitar o convite do desafio."
                : "Comunidade privada entre amigos. Acesse com seu e-mail e senha."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {authError ? (
              <div className="rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                Não foi possível concluir seu acesso. Entre com seu e-mail e
                senha abaixo.
              </div>
            ) : null}

            <Tabs
              value={mode}
              onValueChange={(v) => setMode(v as "login" | "signup")}
            >
              <TabsList className="w-full">
                <TabsTrigger value="login">Entrar</TabsTrigger>
                <TabsTrigger value="signup">Criar conta</TabsTrigger>
              </TabsList>

              <TabsContent value="login" className="mt-4">
                <form onSubmit={handleLogin} className="space-y-4">
                  <Field>
                    <FieldLabel htmlFor="login-email">E-mail</FieldLabel>
                    <Input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      required
                      placeholder="voce@exemplo.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      disabled={loading}
                    />
                  </Field>

                  <Field>
                    <div className="flex items-center justify-between">
                      <FieldLabel htmlFor="login-password">Senha</FieldLabel>
                      <button
                        type="button"
                        onClick={handlePasswordRecovery}
                        disabled={sendingReset}
                        className="text-xs font-medium text-primary hover:underline underline-offset-4"
                      >
                        {sendingReset ? "Enviando..." : "Esqueci minha senha"}
                      </button>
                    </div>
                    <Input
                      id="login-password"
                      type="password"
                      autoComplete="current-password"
                      required
                      minLength={8}
                      placeholder="Sua senha"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={loading}
                    />
                  </Field>

                  {showRecoveryHint && !recoveryEnabled ? (
                    <div className="rounded-2xl bg-secondary/60 px-3.5 py-2.5 text-xs text-muted-foreground leading-relaxed">
                      Esqueceu sua senha? Peça ajuda ao administrador do Semeia
                      para redefinir seu acesso com segurança.
                    </div>
                  ) : null}

                  <Button
                    type="submit"
                    size="lg"
                    className="w-full"
                    disabled={loading}
                  >
                    {loading ? (
                      <>
                        <Spinner />
                        Entrando...
                      </>
                    ) : (
                      <>
                        <LogIn className="size-4" />
                        Entrar
                      </>
                    )}
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="signup" className="mt-4">
                <form onSubmit={handleSignup} className="space-y-4">
                  <Field>
                    <FieldLabel htmlFor="signup-name">Seu nome</FieldLabel>
                    <Input
                      id="signup-name"
                      type="text"
                      autoComplete="name"
                      required
                      minLength={2}
                      maxLength={80}
                      placeholder="Ex.: Ana Silva"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      disabled={loading}
                    />
                    <FieldDescription>
                      Usado para identificação na aprovação do seu acesso e nos
                      desafios.
                    </FieldDescription>
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="signup-email">E-mail</FieldLabel>
                    <Input
                      id="signup-email"
                      type="email"
                      autoComplete="email"
                      required
                      placeholder="voce@exemplo.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      disabled={loading}
                    />
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="signup-password">Senha</FieldLabel>
                    <Input
                      id="signup-password"
                      type="password"
                      autoComplete="new-password"
                      required
                      minLength={8}
                      placeholder="Mínimo 8 caracteres"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={loading}
                    />
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="signup-confirm">
                      Confirmar senha
                    </FieldLabel>
                    <Input
                      id="signup-confirm"
                      type="password"
                      autoComplete="new-password"
                      required
                      minLength={8}
                      placeholder="Digite a senha novamente"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      disabled={loading}
                    />
                    <FieldDescription className="flex items-center gap-1">
                      <Lock className="size-3" />
                      Use pelo menos 8 caracteres para proteger sua conta.
                    </FieldDescription>
                  </Field>

                  <label className="flex items-start gap-2.5 rounded-2xl border border-border/80 bg-secondary/30 p-3 text-xs leading-relaxed text-muted-foreground cursor-pointer">
                    <Checkbox
                      checked={acceptPrivacy}
                      onCheckedChange={(checked) =>
                        setAcceptPrivacy(Boolean(checked))
                      }
                      className="mt-0.5"
                    />
                    <span>
                      Li e concordo com a{" "}
                      <Link
                        href="/privacidade"
                        className="font-medium text-foreground underline underline-offset-4 hover:text-primary"
                      >
                        Política de Privacidade (LGPD)
                      </Link>
                      , autorizando de forma expressa o tratamento dos meus
                      dados pessoais e das minhas leituras/reflexões bíblicas
                      exclusivamente para os desafios privados do Semeia.
                    </span>
                  </label>

                  <Button
                    type="submit"
                    size="lg"
                    className="w-full"
                    disabled={loading || !acceptPrivacy}
                  >
                    {loading ? (
                      <>
                        <Spinner />
                        Criando conta...
                      </>
                    ) : (
                      <>
                        <UserPlus className="size-4" />
                        Criar conta
                      </>
                    )}
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        <div className="flex flex-col items-center gap-2 text-xs text-muted-foreground">
          <p className="flex items-center justify-center gap-1.5">
            <Sparkles className="size-3.5 text-streak" />
            Experiência mobile-first PWA · Leitor bíblico integrado
          </p>
          <Link
            href="/privacidade"
            className="inline-flex items-center gap-1 underline underline-offset-4 hover:text-foreground"
          >
            <ShieldCheck className="size-3.5" />
            Política de Privacidade e LGPD
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center">
          <Spinner className="size-6" />
        </div>
      }
    >
      <LoginForm />
    </React.Suspense>
  );
}
