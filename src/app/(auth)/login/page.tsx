"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, LogIn, Sparkles, Sprout, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { sanitizeNextPath } from "@/lib/domain/validators";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

function mapAuthErrorMessage(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "E-mail ou senha incorretos.";
  }
  if (lower.includes("user already registered")) {
    return "Este e-mail já possui conta. Use a aba Entrar.";
  }
  if (lower.includes("email not confirmed")) {
    return "Confirme seu e-mail antes de entrar (ou desative 'Confirm email' no Supabase Auth).";
  }
  if (lower.includes("password should be at least")) {
    return "A senha deve ter pelo menos 6 caracteres.";
  }
  if (lower.includes("rate limit")) {
    return "Muitas tentativas em sequência. Aguarde um instante e tente novamente.";
  }
  return raw || "Não foi possível autenticar. Tente novamente.";
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams.get("next"));
  const authError = searchParams.get("error");

  const [mode, setMode] = React.useState<"login" | "signup">("login");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [loading, setLoading] = React.useState(false);

  async function redirectAfterAuth(userId: string) {
    const supabase = createClient();
    const { data: profile } = await supabase
      .from("profiles")
      .select("onboarding_completed")
      .eq("id", userId)
      .maybeSingle();

    if (!profile?.onboarding_completed) {
      const target =
        nextPath && nextPath !== "/"
          ? `/onboarding?next=${encodeURIComponent(nextPath)}`
          : "/onboarding";
      router.replace(target);
      router.refresh();
      return;
    }

    router.replace(nextPath);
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
        toast.error(mapAuthErrorMessage(error?.message ?? ""));
        return;
      }

      toast.success("Bem-vindo de volta!");
      await redirectAfterAuth(data.user.id);
    } catch {
      toast.error("Erro inesperado ao entrar.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      toast.error("Informe um e-mail válido.");
      return;
    }
    if (password.length < 6) {
      toast.error("A senha deve ter pelo menos 6 caracteres.");
      return;
    }
    if (password !== confirmPassword) {
      toast.error("As senhas não coincidem.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
      });

      if (error) {
        toast.error(mapAuthErrorMessage(error.message));
        return;
      }

      if (data.session && data.user) {
        toast.success("Conta criada com sucesso!");
        await redirectAfterAuth(data.user.id);
        return;
      }

      // Fallback caso "Confirm email" ainda esteja ligado no Supabase
      toast.info(
        "Conta criada! Confira seu e-mail para confirmar o cadastro e depois faça login."
      );
      setMode("login");
    } catch {
      toast.error("Erro inesperado ao criar conta.");
    } finally {
      setLoading(false);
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
                ? "Entre ou crie sua conta para confirmar sua participação no desafio."
                : "Acesse com seu e-mail e senha em poucos segundos."}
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
                    <FieldLabel htmlFor="login-password">Senha</FieldLabel>
                    <Input
                      id="login-password"
                      type="password"
                      autoComplete="current-password"
                      required
                      minLength={6}
                      placeholder="Sua senha"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={loading}
                    />
                  </Field>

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
                      minLength={6}
                      placeholder="Mínimo 6 caracteres"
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
                      minLength={6}
                      placeholder="Digite a senha novamente"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      disabled={loading}
                    />
                    <FieldDescription className="flex items-center gap-1">
                      <Lock className="size-3" />
                      Sua senha é protegida pelo Supabase Auth.
                    </FieldDescription>
                  </Field>

                  <Button
                    type="submit"
                    size="lg"
                    className="w-full"
                    disabled={loading}
                  >
                    {loading ? (
                      <>
                        <Spinner />
                        Criando conta...
                      </>
                    ) : (
                      <>
                        <UserPlus className="size-4" />
                        Criar conta e entrar
                      </>
                    )}
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <Sparkles className="size-3.5 text-streak" />
          Experiência mobile-first PWA · Leitor bíblico integrado
        </p>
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
