"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, LogOut, RefreshCw, Share2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { ChallengeRow } from "@/lib/supabase/database.types";
import { Badge } from "@/components/ui/badge";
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
import { ResponsiveModal } from "@/components/ui/responsive-modal";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";

interface MemberItem {
  userId: string;
  displayName: string;
  role: "admin" | "member";
}

interface ChallengeSettingsClientProps {
  challenge: ChallengeRow;
  currentUserId: string;
  isAdmin: boolean;
  members: MemberItem[];
}

export function ChallengeSettingsClient({
  challenge,
  currentUserId,
  isAdmin,
  members: initialMembers,
}: ChallengeSettingsClientProps) {
  const router = useRouter();
  const [title, setTitle] = React.useState(challenge.title);
  const [description, setDescription] = React.useState(
    challenge.description ?? ""
  );
  const [inviteCode, setInviteCode] = React.useState(challenge.invite_code);
  const [members, setMembers] = React.useState(initialMembers);
  const [saving, setSaving] = React.useState(false);
  const [regenerating, setRegenerating] = React.useState(false);
  const [shareOpen, setShareOpen] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  const inviteUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/invite/${inviteCode}`
      : `/invite/${inviteCode}`;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/challenges/${challenge.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description: description.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Erro ao atualizar desafio.");
        return;
      }
      toast.success("Desafio atualizado!");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleRegenerate() {
    setRegenerating(true);
    try {
      const res = await fetch(
        `/api/challenges/${challenge.id}/invite/regenerate`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Não foi possível regenerar.");
        return;
      }
      setInviteCode(data.inviteCode);
      toast.success("Novo código gerado! O link anterior foi invalidado.");
      router.refresh();
    } finally {
      setRegenerating(false);
    }
  }

  async function handleRemoveMember(targetUserId: string) {
    const res = await fetch(
      `/api/challenges/${challenge.id}?memberUserId=${encodeURIComponent(
        targetUserId
      )}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      toast.error("Não foi possível remover este participante.");
      return;
    }

    if (targetUserId === currentUserId) {
      toast.success("Você saiu do desafio.");
      router.push("/desafios");
      router.refresh();
      return;
    }

    setMembers((prev) => prev.filter((m) => m.userId !== targetUserId));
    toast.success("Participante removido.");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Convite do grupo</CardTitle>
          <CardDescription>
            Compartilhe o link para convidar amigos para este desafio privado.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between rounded-2xl bg-secondary/60 px-4 py-3">
            <div>
              <p className="text-xs text-muted-foreground">Código atual</p>
              <p className="font-mono text-lg font-bold tracking-wider">
                {inviteCode}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShareOpen(true)}
            >
              <Share2 className="size-4" />
              Compartilhar
            </Button>
          </div>

          {isAdmin ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={regenerating}
              onClick={handleRegenerate}
            >
              {regenerating ? (
                <Spinner />
              ) : (
                <RefreshCw className="size-4" />
              )}
              Regenerar código (invalida o anterior)
            </Button>
          ) : null}
        </CardContent>
      </Card>

      {isAdmin ? (
        <Card>
          <CardHeader>
            <CardTitle>Editar informações</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-4">
              <Field>
                <FieldLabel htmlFor="edit-title">Título</FieldLabel>
                <Input
                  id="edit-title"
                  value={title}
                  maxLength={80}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="edit-desc">Descrição</FieldLabel>
                <Textarea
                  id="edit-desc"
                  rows={3}
                  maxLength={400}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </Field>
              <Button type="submit" disabled={saving}>
                {saving ? <Spinner /> : "Salvar alterações"}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Participantes ({members.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {members.map((m) => (
            <div
              key={m.userId}
              className="flex items-center justify-between gap-3 rounded-2xl border border-border/60 px-3.5 py-2.5"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="truncate text-sm font-medium">
                  {m.displayName}
                </span>
                {m.role === "admin" ? (
                  <Badge variant="secondary">Admin</Badge>
                ) : null}
                {m.userId === currentUserId ? (
                  <Badge variant="outline">Você</Badge>
                ) : null}
              </div>

              {isAdmin && m.userId !== currentUserId ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remover ${m.displayName}`}
                  onClick={() => handleRemoveMember(m.userId)}
                >
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              ) : null}
            </div>
          ))}
        </CardContent>
      </Card>

      <Button
        type="button"
        variant="destructive"
        className="w-full"
        onClick={() => handleRemoveMember(currentUserId)}
      >
        <LogOut className="size-4" />
        Sair deste desafio
      </Button>

      <ResponsiveModal
        open={shareOpen}
        onOpenChange={setShareOpen}
        title="Compartilhar convite"
        description="Qualquer amigo com este link poderá entrar no desafio."
      >
        <div className="space-y-4">
          <div className="rounded-2xl bg-secondary/60 p-4 text-center space-y-1">
            <p className="text-xs text-muted-foreground">Código curto</p>
            <p className="font-mono text-2xl font-bold tracking-widest">
              {inviteCode}
            </p>
          </div>
          <Input readOnly value={inviteUrl} />
          <Button
            type="button"
            className="w-full"
            onClick={async () => {
              await navigator.clipboard.writeText(inviteUrl);
              setCopied(true);
              toast.success("Link de convite copiado!");
              setTimeout(() => setCopied(false), 2000);
            }}
          >
            {copied ? (
              <>
                <Check className="size-4" />
                Copiado!
              </>
            ) : (
              <>
                <Copy className="size-4" />
                Copiar link
              </>
            )}
          </Button>
        </div>
      </ResponsiveModal>
    </div>
  );
}
