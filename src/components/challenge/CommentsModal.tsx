"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ResponsiveModal } from "@/components/ui/responsive-modal";
import { Spinner } from "@/components/ui/spinner";

interface CommentItem {
  id: string;
  userId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  content: string;
  createdAt: string;
  canDelete: boolean;
}

interface CommentsModalProps {
  checkinId: string | null;
  onClose: () => void;
  onCountChange?: (checkinId: string, delta: number) => void;
}

export function CommentsModal({
  checkinId,
  onClose,
  onCountChange,
}: CommentsModalProps) {
  const router = useRouter();
  const [comments, setComments] = React.useState<CommentItem[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [content, setContent] = React.useState("");
  const [sending, setSending] = React.useState(false);

  React.useEffect(() => {
    if (!checkinId) return;
    let cancelled = false;
    setLoading(true);
    fetch(`/api/checkins/${checkinId}/comments`)
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled) setComments(data.comments ?? []);
      })
      .catch(() => {
        if (!cancelled) setComments([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [checkinId]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!checkinId) return;
    const trimmed = content.trim();
    if (!trimmed) return;

    setSending(true);
    try {
      const res = await fetch(`/api/checkins/${checkinId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Erro ao enviar comentário.");
        return;
      }
      setComments((prev) => [...prev, data.comment]);
      setContent("");
      onCountChange?.(checkinId, 1);
      router.refresh();
    } finally {
      setSending(false);
    }
  }

  async function handleDelete(commentId: string) {
    if (!checkinId) return;
    const res = await fetch(
      `/api/checkins/${checkinId}/comments?commentId=${encodeURIComponent(
        commentId
      )}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      toast.error("Não foi possível excluir o comentário.");
      return;
    }
    setComments((prev) => prev.filter((c) => c.id !== commentId));
    onCountChange?.(checkinId, -1);
    router.refresh();
  }

  return (
    <ResponsiveModal
      open={Boolean(checkinId)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Comentários"
      description="Envie uma palavra de encorajamento para este check-in."
      footer={
        <form onSubmit={handleSubmit} className="flex w-full items-center gap-2">
          <Input
            placeholder="Escreva um encorajamento..."
            maxLength={300}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            disabled={sending}
          />
          <Button
            type="submit"
            size="icon"
            disabled={sending || !content.trim()}
            aria-label="Enviar comentário"
          >
            {sending ? <Spinner /> : <Send className="size-4" />}
          </Button>
        </form>
      }
    >
      {loading ? (
        <div className="flex items-center justify-center py-8">
          <Spinner className="size-5" />
        </div>
      ) : comments.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          Seja o primeiro a comentar e encorajar esta leitura!
        </p>
      ) : (
        <div className="space-y-3">
          {comments.map((c) => (
            <div
              key={c.id}
              className="flex items-start justify-between gap-2.5 rounded-2xl bg-secondary/40 p-3"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <Avatar className="size-7 shrink-0 mt-0.5">
                  {c.authorAvatarUrl ? (
                    <AvatarImage src={c.authorAvatarUrl} alt={c.authorName} />
                  ) : null}
                  <AvatarFallback>
                    {c.authorName.slice(0, 1).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-semibold">{c.authorName}</p>
                  <p className="text-sm text-foreground break-words">
                    {c.content}
                  </p>
                </div>
              </div>
              {c.canDelete ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Excluir comentário"
                  onClick={() => handleDelete(c.id)}
                >
                  <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                </Button>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </ResponsiveModal>
  );
}
