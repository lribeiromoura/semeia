"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  KeyRound,
  LogOut,
  Monitor,
  Moon,
  ShieldCheck,
  Sun,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { clearBibleChapterMemoryCache } from "@/lib/bible/client-cache";
import {
  DEFAULT_PT_BR_TRANSLATIONS,
  normalizeTranslationCode,
} from "@/lib/bible/types";
import type { ProfileRow, ThemePreference } from "@/lib/supabase/database.types";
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
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";

interface ProfileFormClientProps {
  profile: ProfileRow;
  email: string;
  initialAvatarUrl: string | null;
  isPlatformAdmin?: boolean;
}

export function ProfileFormClient({
  profile,
  email,
  initialAvatarUrl,
  isPlatformAdmin = false,
}: ProfileFormClientProps) {
  const router = useRouter();
  const { setTheme } = useTheme();

  const [displayName, setDisplayName] = React.useState(profile.display_name);
  const [translation, setTranslation] = React.useState(() =>
    normalizeTranslationCode(profile.preferred_translation)
  );
  const [themePref, setThemePref] = React.useState<ThemePreference>(
    profile.theme_preference || "system"
  );
  const [avatarUrl, setAvatarUrl] = React.useState<string | null>(
    initialAvatarUrl
  );
  const [avatarFile, setAvatarFile] = React.useState<File | null>(null);
  const [saving, setSaving] = React.useState(false);

  // Change password state
  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmNewPassword, setConfirmNewPassword] = React.useState("");
  const [updatingPassword, setUpdatingPassword] = React.useState(false);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("Formato inválido. Use JPG, PNG ou WebP.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("O avatar deve ter no máximo 2 MB.");
      return;
    }
    setAvatarFile(file);
    setAvatarUrl(URL.createObjectURL(file));
  }

  async function handleThemeChange(next: ThemePreference) {
    setThemePref(next);
    setTheme(next);
    const supabase = createClient();
    await supabase
      .from("profiles")
      .update({ theme_preference: next })
      .eq("id", profile.id);
    router.refresh();
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (trimmed.length < 2) {
      toast.error("Informe seu nome de exibição.");
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      let avatarPath = profile.avatar_path;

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
            uploadData.error?.message || "Erro ao enviar a foto de perfil."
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
          theme_preference: themePref,
          avatar_path: avatarPath,
          onboarding_completed: true,
        })
        .eq("id", profile.id);

      if (error) {
        toast.error("Não foi possível atualizar seu perfil. Tente novamente.");
        return;
      }

      setAvatarFile(null);
      setTheme(themePref);
      toast.success("Preferências salvas!");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!currentPassword) {
      toast.error("Informe sua senha atual.");
      return;
    }
    if (newPassword.length < 8) {
      toast.error("A nova senha deve ter pelo menos 8 caracteres.");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      toast.error("A confirmação da nova senha não coincide.");
      return;
    }

    setUpdatingPassword(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(
          data.error?.message || "Não foi possível alterar sua senha."
        );
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      toast.success("Senha atualizada com sucesso!");
    } catch {
      toast.error("Erro inesperado ao atualizar senha.");
    } finally {
      setUpdatingPassword(false);
    }
  }

  async function handleLogout() {
    clearBibleChapterMemoryCache();
    try {
      await Promise.allSettled([
        fetch("/api/auth/logout", { method: "POST" }),
        createClient().auth.signOut(),
      ]);
    } finally {
      window.location.assign("/login");
    }
  }

  return (
    <div className="space-y-6">
      {isPlatformAdmin ? (
        <Card className="border-primary/30 bg-accent/25">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="size-4 text-primary" />
              Administração da plataforma
            </CardTitle>
            <CardDescription>
              Aprove novos cadastros, gerencie amigos pré-autorizados e controle
              o acesso ao Semeia.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              variant="default"
              className="w-full sm:w-auto"
              render={<Link href="/admin/aprovacoes" />}
            >
              <ShieldCheck className="size-4" />
              Abrir painel de aprovações
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Dados pessoais</CardTitle>
          <CardDescription>
            {email} · Seu e-mail nunca é exibido para outros participantes dos
            desafios.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-5">
            <div className="flex items-center gap-4">
              <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-secondary text-xl font-semibold text-secondary-foreground">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={displayName}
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
                  Alterar foto
                </span>
              </label>
            </div>

            <Field>
              <FieldLabel htmlFor="profile-name">Nome de exibição</FieldLabel>
              <Input
                id="profile-name"
                value={displayName}
                maxLength={80}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />
            </Field>

            <Field>
              <FieldLabel>Tradução bíblica preferida</FieldLabel>
              <Select
                value={translation}
                onValueChange={(v) => {
                  if (v) setTranslation(v);
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DEFAULT_PT_BR_TRANSLATIONS.map((t) => (
                    <SelectItem key={t.code} value={t.code}>
                      {t.code} — {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Button type="submit" disabled={saving}>
              {saving ? (
                <>
                  <Spinner />
                  Salvando...
                </>
              ) : (
                "Salvar alterações"
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="size-4 text-primary" />
            Segurança da conta
          </CardTitle>
          <CardDescription>
            Atualize sua senha periodicamente. Use pelo menos 8 caracteres.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleChangePassword} className="space-y-4">
            <Field>
              <FieldLabel htmlFor="current-password">Senha atual</FieldLabel>
              <Input
                id="current-password"
                type="password"
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                disabled={updatingPassword}
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="new-password">Nova senha</FieldLabel>
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                placeholder="Mínimo 8 caracteres"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                disabled={updatingPassword}
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="confirm-new-password">
                Confirmar nova senha
              </FieldLabel>
              <Input
                id="confirm-new-password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                disabled={updatingPassword}
              />
              <FieldDescription>
                A nova senha deve ser diferente da senha atual.
              </FieldDescription>
            </Field>

            <Button type="submit" variant="outline" disabled={updatingPassword}>
              {updatingPassword ? (
                <>
                  <Spinner />
                  Atualizando...
                </>
              ) : (
                "Alterar senha"
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Aparência</CardTitle>
          <CardDescription>
            Paleta papel quente (claro) e carvão aconchegante (escuro).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { value: "light", label: "Claro", icon: Sun },
                { value: "dark", label: "Escuro", icon: Moon },
                { value: "system", label: "Sistema", icon: Monitor },
              ] as const
            ).map(({ value, label, icon: Icon }) => (
              <Button
                key={value}
                type="button"
                variant={themePref === value ? "default" : "outline"}
                onClick={() => handleThemeChange(value)}
                className="w-full"
              >
                <Icon className="size-4" />
                {label}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="size-4 text-primary" />
            Privacidade e LGPD
          </CardTitle>
          <CardDescription>
            Saiba como protegemos seus dados pessoais, leituras bíblicas, fotos
            e como exercer seus direitos previstos na LGPD.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            variant="outline"
            render={<Link href="/privacidade" />}
          >
            Ler Política de Privacidade
          </Button>
        </CardContent>
      </Card>

      <Separator />

      <Button
        type="button"
        variant="destructive"
        className="w-full"
        onClick={handleLogout}
      >
        <LogOut className="size-4" />
        Sair da conta
      </Button>
    </div>
  );
}
