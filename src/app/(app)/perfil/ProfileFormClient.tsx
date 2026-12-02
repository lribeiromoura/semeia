"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { LogOut, Moon, Monitor, Sun, Upload } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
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
import { Field, FieldLabel } from "@/components/ui/field";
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
}

export function ProfileFormClient({
  profile,
  email,
  initialAvatarUrl,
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
        const ext = avatarFile.name.split(".").pop()?.toLowerCase() || "webp";
        const path = `${profile.id}/avatar.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from("avatars")
          .upload(path, avatarFile, { upsert: true });

        if (uploadError) {
          toast.error("Erro ao enviar a foto de perfil.");
          return;
        }
        avatarPath = path;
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
        toast.error(error.message || "Erro ao atualizar perfil.");
        return;
      }

      setTheme(themePref);
      toast.success("Preferências salvas!");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Dados pessoais</CardTitle>
          <CardDescription>{email}</CardDescription>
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
