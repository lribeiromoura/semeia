"use client";

import * as React from "react";
import Link from "next/link";
import { RefreshCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function AuthenticatedAppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <Card className="my-6 border-border/80">
      <CardHeader className="items-center text-center space-y-3">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-secondary text-muted-foreground">
          <WifiOff className="size-6" />
        </div>
        <CardTitle className="text-lg">
          Não foi possível carregar esta tela
        </CardTitle>
        <CardDescription className="max-w-sm">
          Verifique sua conexão com a internet e tente novamente. A barra de
          navegação continua disponível caso queira acessar outra aba.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center justify-center gap-2.5">
        <Button type="button" onClick={() => reset()}>
          <RefreshCw className="size-4" />
          Tentar novamente
        </Button>
        <Button variant="outline" render={<Link href="/" />}>
          Voltar ao Início
        </Button>
      </CardContent>
    </Card>
  );
}
