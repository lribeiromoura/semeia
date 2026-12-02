"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, LogIn } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

interface InviteJoinClientProps {
  code: string;
  challengeId: string;
  isAuthenticated: boolean;
  alreadyMember: boolean;
}

export function InviteJoinClient({
  code,
  challengeId,
  isAuthenticated,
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

  if (!isAuthenticated) {
    return (
      <Button
        size="lg"
        className="w-full"
        render={<Link href={`/login?next=${encodeURIComponent(`/invite/${code}`)}`} />}
      >
        <LogIn className="size-4" />
        Entrar com Link Mágico para aceitar
      </Button>
    );
  }

  async function handleJoin() {
    setJoining(true);
    try {
      const supabase = createClient();
      const { data: joinedId, error } = await supabase.rpc(
        "join_challenge_by_invite",
        { p_invite_code: code }
      );

      if (error || !joinedId) {
        toast.error(error?.message || "Não foi possível entrar no desafio.");
        return;
      }

      toast.success("Você entrou no desafio! Boa leitura!");
      router.push(`/desafios/${joinedId}`);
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
