"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { LogOut, RefreshCw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { clearBibleChapterMemoryCache } from "@/lib/bible/client-cache";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export function ApprovalStatusClient({ isPending }: { isPending: boolean }) {
  const router = useRouter();
  const [checking, setChecking] = React.useState(false);

  async function handleRefresh() {
    setChecking(true);
    try {
      router.refresh();
    } finally {
      setTimeout(() => setChecking(false), 500);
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
    <div className="space-y-2.5">
      {isPending ? (
        <Button
          type="button"
          size="lg"
          className="w-full"
          disabled={checking}
          onClick={handleRefresh}
        >
          {checking ? (
            <>
              <Spinner />
              Verificando...
            </>
          ) : (
            <>
              <RefreshCw className="size-4" />
              Verificar novamente
            </>
          )}
        </Button>
      ) : null}

      <Button
        type="button"
        variant="outline"
        size="lg"
        className="w-full"
        onClick={handleLogout}
      >
        <LogOut className="size-4" />
        Sair da conta
      </Button>
    </div>
  );
}
