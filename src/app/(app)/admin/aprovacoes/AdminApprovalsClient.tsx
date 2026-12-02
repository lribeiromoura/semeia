"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Ban,
  Check,
  MailPlus,
  Shield,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import type { ApprovalStatus } from "@/lib/supabase/database.types";
import { Badge } from "@/components/ui/badge";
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
import { Textarea } from "@/components/ui/textarea";

export interface AdminUserItem {
  userId: string;
  displayName: string;
  email: string;
  approvalStatus: ApprovalStatus;
  isPlatformAdmin: boolean;
  privacyPolicyVersion: string | null;
  hasPendingInvite?: boolean;
  createdAt: string;
  stalePending: boolean;
}

export interface AdminPreapprovedItem {
  id: string;
  email: string;
  note: string | null;
  createdAt: string;
}

const STATUS_BADGE: Record<
  ApprovalStatus,
  { label: string; variant: "default" | "secondary" | "outline" | "destructive" }
> = {
  pending: { label: "Pendente", variant: "secondary" },
  approved: { label: "Aprovado", variant: "default" },
  rejected: { label: "Recusado", variant: "outline" },
  blocked: { label: "Bloqueado", variant: "destructive" },
};

function formatDatePt(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function AdminApprovalsClient({
  currentAdminId,
  initialUsers,
  initialPreapproved,
}: {
  currentAdminId: string;
  initialUsers: AdminUserItem[];
  initialPreapproved: AdminPreapprovedItem[];
}) {
  const router = useRouter();
  const [users, setUsers] = React.useState<AdminUserItem[]>(initialUsers);
  const [preapproved, setPreapproved] =
    React.useState<AdminPreapprovedItem[]>(initialPreapproved);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  React.useEffect(() => {
    setUsers(initialUsers);
  }, [initialUsers]);

  React.useEffect(() => {
    setPreapproved(initialPreapproved);
  }, [initialPreapproved]);

  const [emailsInput, setEmailsInput] = React.useState("");
  const [noteInput, setNoteInput] = React.useState("");
  const [addingEmails, setAddingEmails] = React.useState(false);

  const pendingUsers = users.filter(
    (u) => u.approvalStatus === "pending" || u.approvalStatus === "rejected"
  );
  const managedUsers = users.filter(
    (u) => u.approvalStatus === "approved" || u.approvalStatus === "blocked"
  );

  async function handleStatusChange(
    userId: string,
    nextStatus: "approved" | "rejected" | "blocked"
  ) {
    setBusyId(userId);
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approvalStatus: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Não foi possível atualizar status.");
        return;
      }

      setUsers((prev) =>
        prev.map((u) =>
          u.userId === userId
            ? { ...u, approvalStatus: nextStatus, stalePending: false }
            : u
        )
      );

      if (nextStatus === "approved") toast.success("Usuário aprovado!");
      else if (nextStatus === "blocked")
        toast.success("Usuário bloqueado (histórico nos desafios preservado).");
      else toast.success("Solicitação marcada como recusada.");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handlePermanentDelete(user: AdminUserItem) {
    const confirmed = window.confirm(
      `Excluir definitivamente o cadastro de ${user.displayName} (${user.email})? Esta ação apaga o perfil e a credencial e não pode ser desfeita.`
    );
    if (!confirmed) return;

    setBusyId(user.userId);
    try {
      const res = await fetch(`/api/admin/users/${user.userId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Não foi possível excluir o cadastro.");
        return;
      }

      setUsers((prev) => prev.filter((u) => u.userId !== user.userId));
      toast.success("Cadastro excluído definitivamente.");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleAddPreapproved(e: React.FormEvent) {
    e.preventDefault();
    const parsedEmails = emailsInput
      .split(/[\s,;]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    if (parsedEmails.length === 0) {
      toast.error("Informe pelo menos um endereço de e-mail.");
      return;
    }

    setAddingEmails(true);
    try {
      const res = await fetch("/api/admin/preapproved-emails", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          emails: parsedEmails,
          note: noteInput.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(
          data.error?.message || "Não foi possível adicionar e-mails."
        );
        return;
      }

      const added = (data.added ?? []) as {
        id: string;
        email: string;
        note: string | null;
        created_at: string;
      }[];

      if (added.length > 0) {
        setPreapproved((prev) => [
          ...added.map((a) => ({
            id: a.id,
            email: a.email,
            note: a.note,
            createdAt: a.created_at,
          })),
          ...prev,
        ]);
      }

      // Reflect any auto-approved pending users immediately in local state
      const addedSet = new Set(parsedEmails);
      setUsers((prev) =>
        prev.map((u) =>
          u.approvalStatus === "pending" && addedSet.has(u.email.toLowerCase())
            ? { ...u, approvalStatus: "approved", stalePending: false }
            : u
        )
      );

      setEmailsInput("");
      setNoteInput("");
      const autoCount = Number(data.autoApprovedCount ?? 0);
      toast.success(
        autoCount > 0
          ? `E-mails salvos e ${autoCount} cadastro(s) pendente(s) aprovado(s) automaticamente!`
          : "E-mail(s) pré-autorizado(s) salvo(s)!"
      );
      router.refresh();
    } finally {
      setAddingEmails(false);
    }
  }

  async function handleRemovePreapproved(id: string) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/preapproved-emails/${id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        toast.error("Não foi possível remover este e-mail.");
        return;
      }
      setPreapproved((prev) => prev.filter((item) => item.id !== id));
      toast.success("E-mail removido da lista de pré-autorizados.");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Tabs defaultValue="pending" className="space-y-4">
      <TabsList className="w-full">
        <TabsTrigger value="pending" className="gap-1.5">
          Fila
          {pendingUsers.length > 0 ? (
            <Badge variant="default" className="h-5 px-1.5 text-[11px]">
              {pendingUsers.length}
            </Badge>
          ) : null}
        </TabsTrigger>
        <TabsTrigger value="allowlist">
          Pré-autorizados ({preapproved.length})
        </TabsTrigger>
        <TabsTrigger value="users">
          Usuários ({managedUsers.length})
        </TabsTrigger>
      </TabsList>

      {/* Tab 1: Pending & Rejected Queue */}
      <TabsContent value="pending" className="space-y-3">
        {pendingUsers.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Nenhuma solicitação aguardando aprovação no momento.
            </CardContent>
          </Card>
        ) : (
          pendingUsers.map((u) => {
            const busy = busyId === u.userId;
            const meta = STATUS_BADGE[u.approvalStatus];
            return (
              <Card key={u.userId}>
                <CardContent className="space-y-3 pt-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate text-sm font-semibold">
                        {u.displayName}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {u.email}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Solicitado em {formatDatePt(u.createdAt)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                      {u.hasPendingInvite ? (
                        <Badge variant="outline">Veio por convite</Badge>
                      ) : null}
                      {u.stalePending ? (
                        <Badge
                          variant="outline"
                          className="border-streak/50 text-streak gap-1"
                        >
                          <AlertTriangle className="size-3" />
                          +30 dias (LGPD)
                        </Badge>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      disabled={busy}
                      onClick={() => handleStatusChange(u.userId, "approved")}
                    >
                      <Check className="size-3.5" />
                      Aprovar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => handleStatusChange(u.userId, "blocked")}
                    >
                      <Ban className="size-3.5" />
                      Bloquear
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={busy}
                      onClick={() => handlePermanentDelete(u)}
                    >
                      <Trash2 className="size-3.5" />
                      Excluir definitivamente
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </TabsContent>

      {/* Tab 2: Pre-approved Emails (Hybrid Allowlist) */}
      <TabsContent value="allowlist" className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Adicionar amigos pré-autorizados
            </CardTitle>
            <CardDescription>
              Quem se cadastrar com um e-mail desta lista entra imediatamente sem
              passar pela fila. Se já estiver pendente, é aprovado na hora.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAddPreapproved} className="space-y-4">
              <Field>
                <FieldLabel htmlFor="allowlist-emails">
                  E-mail(s) dos amigos
                </FieldLabel>
                <Textarea
                  id="allowlist-emails"
                  rows={3}
                  placeholder="amigo1@exemplo.com, amigo2@exemplo.com (um por linha ou separados por vírgula)"
                  value={emailsInput}
                  onChange={(e) => setEmailsInput(e.target.value)}
                  disabled={addingEmails}
                />
                <FieldDescription>
                  Até 50 e-mails por envio. Maiúsculas e espaços são normalizados
                  automaticamente.
                </FieldDescription>
              </Field>

              <Field>
                <FieldLabel htmlFor="allowlist-note">
                  Observação opcional
                </FieldLabel>
                <Input
                  id="allowlist-note"
                  maxLength={120}
                  placeholder="Ex.: Grupo da célula"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  disabled={addingEmails}
                />
              </Field>

              <Button type="submit" disabled={addingEmails}>
                {addingEmails ? (
                  <>
                    <Spinner />
                    Salvando...
                  </>
                ) : (
                  <>
                    <MailPlus className="size-4" />
                    Pré-autorizar e-mail(s)
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Lista atual ({preapproved.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {preapproved.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nenhum e-mail pré-autorizado cadastrado ainda.
              </p>
            ) : (
              preapproved.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-border/70 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{item.email}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.note ? `${item.note} · ` : ""}
                      Adicionado em {formatDatePt(item.createdAt)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Remover ${item.email}`}
                    disabled={busyId === item.id}
                    onClick={() => handleRemovePreapproved(item.id)}
                  >
                    <Trash2 className="size-4 text-muted-foreground" />
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </TabsContent>

      {/* Tab 3: Approved & Blocked Users */}
      <TabsContent value="users" className="space-y-3">
        {managedUsers.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              Nenhum usuário aprovado ou bloqueado ainda.
            </CardContent>
          </Card>
        ) : (
          managedUsers.map((u) => {
            const busy = busyId === u.userId;
            const meta = STATUS_BADGE[u.approvalStatus];
            const isProtected = u.userId === currentAdminId || u.isPlatformAdmin;

            return (
              <Card key={u.userId}>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-5">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-semibold">
                        {u.displayName}
                      </p>
                      {u.isPlatformAdmin ? (
                        <Badge variant="secondary" className="gap-1">
                          <Shield className="size-3" />
                          Admin
                        </Badge>
                      ) : null}
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {u.email}
                    </p>
                  </div>

                  {!isProtected ? (
                    u.approvalStatus === "approved" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => handleStatusChange(u.userId, "blocked")}
                      >
                        <Ban className="size-3.5" />
                        Bloquear acesso
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        disabled={busy}
                        onClick={() => handleStatusChange(u.userId, "approved")}
                      >
                        <UserCheck className="size-3.5" />
                        Reaprovar
                      </Button>
                    )
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <Users className="size-3.5" />
                      Protegido
                    </span>
                  )}
                </CardContent>
              </Card>
            );
          })
        )}
      </TabsContent>
    </Tabs>
  );
}
