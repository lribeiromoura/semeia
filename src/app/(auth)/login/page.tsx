"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { Mail, Sparkles, CheckCircle2, Sprout } from "lucide-react";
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

function LoginForm() {
  const searchParams = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams.get("next"));
  const authError = searchParams.get("error");

  const [email, setEmail] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [sentTo, setSentTo] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      toast.error("Informe um e-mail válido.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const siteUrl =
        process.env.NEXT_PUBLIC_SITE_URL || window.location.origin;
      const callbackUrl = new URL("/auth/callback", siteUrl);
      if (nextPath && nextPath !== "/") {
        callbackUrl.searchParams.set("next", nextPath);
      }

      const { error } = await supabase.auth.signInWithOtp({
        email: trimmed,
        options: {
          emailRedirectTo: callbackUrl.toString(),
        },
      });

      if (error) {
        toast.error(error.message || "Não foi possível enviar o link mágico.");
        return;
      }

      setSentTo(trimmed);
      toast.success("Link mágico enviado! Verifique sua caixa de entrada.");
    } catch {
      toast.error("Erro inesperado ao enviar o link de acesso.");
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
            <CardTitle className="text-xl">Entrar com Link Mágico</CardTitle>
            <CardDescription>
              Sem senhas para decorar — enviaremos um link seguro direto para o
              seu e-mail.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {authError ? (
              <div className="rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                Não foi possível concluir seu acesso. Solicite um novo link
                mágico abaixo.
              </div>
            ) : null}

            {sentTo ? (
              <div className="space-y-4 rounded-2xl border border-primary/25 bg-accent/50 p-5 text-center">
                <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-primary/15 text-primary">
                  <CheckCircle2 className="size-6" />
                </div>
                <div className="space-y-1">
                  <p className="font-semibold text-foreground">
                    Confira seu e-mail
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Enviamos um link de acesso para{" "}
                    <span className="font-medium text-foreground">{sentTo}</span>.
                    Abra o link no mesmo navegador para continuar.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => setSentTo(null)}
                >
                  Usar outro e-mail ou reenviar
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <Field>
                  <FieldLabel htmlFor="email">Seu e-mail</FieldLabel>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    required
                    placeholder="voce@exemplo.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={loading}
                  />
                  <FieldDescription>
                    {nextPath.startsWith("/invite/")
                      ? "Após confirmar o link, você voltará direto para o convite do desafio."
                      : "Usamos seu e-mail apenas para autenticar sua conta."}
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
                      Enviando link...
                    </>
                  ) : (
                    <>
                      <Mail className="size-4" />
                      Enviar link mágico
                    </>
                  )}
                </Button>
              </form>
            )}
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
