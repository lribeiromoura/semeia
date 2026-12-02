"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound, Plus, Trophy } from "lucide-react";
import { toast } from "sonner";
import type { ChallengeRow } from "@/lib/supabase/database.types";
import { ChallengeCard } from "@/components/challenge/ChallengeCard";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ResponsiveModal } from "@/components/ui/responsive-modal";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type EnrichedChallenge = ChallengeRow & {
  role: string;
  status: "upcoming" | "active" | "ended";
};

export function ChallengesListClient({
  challenges,
}: {
  challenges: EnrichedChallenge[];
}) {
  const router = useRouter();
  const [joinOpen, setJoinOpen] = React.useState(false);
  const [inviteCode, setInviteCode] = React.useState("");

  const active = challenges.filter((c) => c.status === "active");
  const upcoming = challenges.filter((c) => c.status === "upcoming");
  const ended = challenges.filter((c) => c.status === "ended");

  function handleGoToInvite(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = inviteCode
      .trim()
      .replace(/^.*\/invite\//i, "")
      .toUpperCase();
    if (!cleaned) {
      toast.error("Informe um código de convite.");
      return;
    }
    setJoinOpen(false);
    router.push(`/invite/${cleaned}`);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Desafios</h1>
          <p className="text-sm text-muted-foreground">
            Seus grupos privados de leitura bíblica.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setJoinOpen(true)}
          >
            <KeyRound className="size-4" />
            Entrar com código
          </Button>
          <Button size="sm" render={<Link href="/desafios/novo" />}>
            <Plus className="size-4" />
            Criar
          </Button>
        </div>
      </div>

      <Tabs defaultValue="active">
        <TabsList className="w-full">
          <TabsTrigger value="active">Ativos ({active.length})</TabsTrigger>
          <TabsTrigger value="upcoming">
            Em breve ({upcoming.length})
          </TabsTrigger>
          <TabsTrigger value="ended">Encerrados ({ended.length})</TabsTrigger>
        </TabsList>

        {(
          [
            {
              key: "active",
              items: active,
              emptyTitle: "Nenhum desafio ativo",
              emptyDesc:
                "Crie um novo desafio para sua célula ou entre usando o código de um amigo.",
            },
            {
              key: "upcoming",
              items: upcoming,
              emptyTitle: "Nenhum desafio agendado",
              emptyDesc: "Desafios com data futura aparecerão aqui.",
            },
            {
              key: "ended",
              items: ended,
              emptyTitle: "Nenhum desafio encerrado",
              emptyDesc:
                "Quando um desafio chegar ao fim, o pódio final ficará salvo aqui.",
            },
          ] as const
        ).map((tab) => (
          <TabsContent key={tab.key} value={tab.key} className="mt-4 space-y-3">
            {tab.items.length === 0 ? (
              <Empty className="border border-dashed border-border rounded-3xl py-10">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Trophy className="size-5 text-primary" />
                  </EmptyMedia>
                  <EmptyTitle>{tab.emptyTitle}</EmptyTitle>
                  <EmptyDescription>{tab.emptyDesc}</EmptyDescription>
                </EmptyHeader>
                {tab.key === "active" ? (
                  <EmptyContent>
                    <div className="flex flex-wrap justify-center gap-2">
                      <Button render={<Link href="/desafios/novo" />}>
                        <Plus className="size-4" />
                        Criar desafio
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => setJoinOpen(true)}
                      >
                        Entrar com código
                      </Button>
                    </div>
                  </EmptyContent>
                ) : null}
              </Empty>
            ) : (
              tab.items.map((c) => <ChallengeCard key={c.id} challenge={c} />)
            )}
          </TabsContent>
        ))}
      </Tabs>

      <ResponsiveModal
        open={joinOpen}
        onOpenChange={setJoinOpen}
        title="Entrar por código de convite"
        description="Cole o código curto ou o link de convite recebido de um amigo."
      >
        <form onSubmit={handleGoToInvite} className="space-y-4">
          <Field>
            <FieldLabel htmlFor="invite-code-input">Código ou link</FieldLabel>
            <Input
              id="invite-code-input"
              placeholder="Ex.: SEMEIA26"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              autoFocus
            />
          </Field>
          <Button type="submit" className="w-full">
            Ver convite
          </Button>
        </form>
      </ResponsiveModal>
    </div>
  );
}
