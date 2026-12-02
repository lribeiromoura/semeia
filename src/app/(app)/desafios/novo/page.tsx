import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CreateChallengeWizard } from "@/components/challenge/CreateChallengeWizard";

export default function NovoDesafioPage() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2"
          render={<Link href="/desafios" />}
        >
          <ArrowLeft className="size-4" />
          Voltar para desafios
        </Button>
        <h1 className="text-2xl font-bold tracking-tight">Novo desafio</h1>
        <p className="text-sm text-muted-foreground">
          Configure as regras do grupo e gere o link de convite em segundos.
        </p>
      </header>

      <CreateChallengeWizard />
    </div>
  );
}
