"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Sprout, Upload } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { DEFAULT_PT_BR_TRANSLATIONS } from "@/lib/bible/types";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";

function OnboardingForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams.get("next"));

  const [displayName, setDisplayName] = React.useState("");
  const [translation, setTranslation] = React.useState("NVT");
  const [avatarFile, setAvatarFile] = React.useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    const supabase = createClient();

    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!active) return;
      if (!user) {
        router.replace("/login");
        return;
      }

      const [{ data: access }, { data: profile }] = await Promise.all([
        supabase
          .from("account_access")
          .select("approval_status")
          .eq("user_id", user.id)
          .maybeSingle(),
        supabase
          .from("profiles")
          .select("display_name")
          .eq("id", user.id)
          .maybeSingle(),
      ]);

      if (!active) return;
      if (access && access.approval_status !== "approved") {
        router.replace("/aguardando-aprovacao");
        return;
      }
      if (profile?.display_name) {
        setDisplayName(profile.display_name);
      }
    });

    return () => {
      active = false;
    };
  }, [router]);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("Use apenas imagens JPG, PNG ou WebP.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("A foto de perfil deve ter no máximo 2 MB.");
      return;
    }
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (trimmed.length < 2) {
      toast.error("Informe seu nome de exibição (mínimo 2 caracteres).");
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace("/login");
        return;
      }

      let avatarPath: string | null = null;
      if (avatarFile) {
        const formData = new FormData();
        formData.append("file", avatarFile);
        const uploadRes = await fetch("/api/uploads/avatar", {
          method: "POST",
          body: formData,
        });
        const uploadData = await uploadRes.json();
        if (!uploadRes.ok || !uploadData.path) {
          toast.error(
            uploadData.error?.message || "Não foi possível enviar sua foto."
          );
          return;
        }
        avatarPath = uploadData.path as string;
      }

      const { error } = await supabase
        .from("profiles")
        .update({
          display_name: trimmed,
          preferred_translation: translation,
          avatar_path: avatarPath,
          onboarding_completed: true,
        })
        .eq("id", user.id);

      if (error) {
        toast.error("Não foi possível salvar seu perfil. Tente novamente.");
        return;
      }

      toast.success("Bem-vindo ao Semeia!");
      router.replace(nextPath);
      router.refresh();
    } catch {
      toast.error("Erro inesperado ao concluir seu cadastro.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
            <Sprout className="size-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            Complete seu perfil
          </h1>
          <p className="text-sm text-muted-foreground">
            Leva menos de 30 segundos para personalizar sua leitura.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Como seus amigos vão te ver</CardTitle>
            <CardDescription>
              Você poderá alterar tudo isso depois na aba Perfil.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="flex items-center gap-4">
                <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-secondary text-lg font-semibold text-secondary-foreground">
                  {avatarPreview ? (
                    <img
                      src={avatarPreview}
                      alt="Prévia do avatar"
                      className="size-full object-cover"
                    />
                  ) : (
                    (displayName.trim()[0] || "S").toUpperCase()
                  )}
                </div>
                <label className="cursor-pointer">
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                  <span className="inline-flex h-9 items-center gap-2 rounded-full border border-border bg-secondary/50 px-4 text-sm font-medium hover:bg-secondary">
                    <Upload className="size-4" />
                    Foto opcional
                  </span>
                </label>
              </div>

              <Field>
                <FieldLabel htmlFor="displayName">Nome de exibição</FieldLabel>
                <Input
                  id="displayName"
                  required
                  maxLength={80}
                  placeholder="Ex.: Ana Silva"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </Field>

              <Field>
                <FieldLabel>Tradução bíblica preferida (PT-BR)</FieldLabel>
                <Select
                  value={translation}
                  onValueChange={(val) => {
                    if (val) setTranslation(val);
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Escolha uma tradução" />
                  </SelectTrigger>
                  <SelectContent>
                    {DEFAULT_PT_BR_TRANSLATIONS.map((t) => (
                      <SelectItem key={t.code} value={t.code}>
                        {t.code} — {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldDescription>
                  Será usada como padrão no leitor integrado da Bíblia.
                </FieldDescription>
              </Field>

              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={saving}
              >
                {saving ? (
                  <>
                    <Spinner />
                    Salvando...
                  </>
                ) : (
                  "Começar no Semeia"
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center">
          <Spinner className="size-6" />
        </div>
      }
    >
      <OnboardingForm />
    </React.Suspense>
  );
}
