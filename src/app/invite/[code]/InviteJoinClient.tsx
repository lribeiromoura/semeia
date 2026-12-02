"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

interface InviteJoinClientProps {
  code: string;
  challengeId: string;
  alreadyMember: boolean;
}

export function InviteJoinClient({
  code,
  challengeId,
  alreadyMember,
}: InviteJoinClientProps) {
  const router = useRouter();
  const [joining, setJoining] = React.useState(false);

  if (alreadyMember) {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-center gap-2 text-sm font-medium text-primary">
          <CheckCircle2 className="size-4" />
          Você já participa deste desafio
        </div>
        <Button
          size="lg"
          className="w-full"
          render={<Link href={`/desafios/${challengeId}`} />}
        >
          Abrir desafio
          <ArrowRight className="size-4" />
        </Button>
      </div>
    );
  }

  async function handleJoin() {
    setJoining(true);
    try {
      const res = await fetch("/api/invites/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });

      const data = await res.json();
      if (!res.ok || !data.challengeId) {
        toast.error(
          data.error?.message || "Não foi possível entrar no desafio."
        );
        return;
      }

      toast.success("Você entrou no desafio! Boa leitura!");
      router.push(`/desafios/${data.challengeId}`);
      router.refresh();
    } catch {
      toast.error("Erro inesperado ao confirmar entrada.");
    } finally {
      setJoining(false);
    }
  }

  return (
    <Button
      type="button"
      size="lg"
      className="w-full"
      disabled={joining}
      onClick={handleJoin}
    >
      {joining ? (
        <>
          <Spinner />
          Entrando no grupo...
        </>
      ) : (
        <>
          Confirmar participação
          <ArrowRight className="size-4" />
        </>
      )}
    </Button>
  );
}
