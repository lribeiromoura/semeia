"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { Sprout } from "lucide-react";
import Link from "next/link";
import { QuickCheckinModal } from "@/components/checkin/QuickCheckinModal";
import { BottomNav } from "./BottomNav";
import { DesktopSidebar } from "./DesktopSidebar";
import {
  NavigationProvider,
  useOptimisticNavigation,
} from "./NavigationProvider";
import { ThemeToggle } from "./ThemeToggle";

interface AppShellProps {
  displayName: string;
  avatarUrl: string | null;
  preferredTranslation: string;
  isPlatformAdmin?: boolean;
  children: React.ReactNode;
}

function AppShellInner({
  displayName,
  avatarUrl,
  preferredTranslation,
  isPlatformAdmin = false,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const { beginNavigation } = useOptimisticNavigation();
  const [quickOpen, setQuickOpen] = React.useState(false);

  // Challenge detail screen expands cleanly on desktop to fit 680px feed + 340px side panel
  const isChallengeDetail =
    /^\/desafios\/[^/]+$/.test(pathname) && pathname !== "/desafios/novo";

  return (
    <div className="min-h-dvh bg-background">
      <DesktopSidebar
        displayName={displayName}
        avatarUrl={avatarUrl}
        preferredTranslation={preferredTranslation}
        isPlatformAdmin={isPlatformAdmin}
        onQuickCheckin={() => setQuickOpen(true)}
      />

      {/* Mobile Compact Header */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border/70 bg-background/95 px-4 backdrop-blur-md lg:hidden">
        <Link
          href="/"
          onClick={(e) => {
            if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
              beginNavigation("/");
            }
          }}
          className="flex items-center gap-2"
        >
          <span className="flex size-8 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Sprout className="size-4" />
          </span>
          <span className="text-base font-bold tracking-tight">Semeia</span>
        </Link>
        <ThemeToggle compact />
      </header>

      <main className="lg:pl-64">
        <div
          className={`mx-auto w-full px-4 py-6 pb-24 lg:py-8 lg:pb-12 ${
            isChallengeDetail ? "max-w-5xl" : "max-w-2xl"
          }`}
        >
          {children}
        </div>
      </main>

      <BottomNav onQuickCheckin={() => setQuickOpen(true)} />

      <QuickCheckinModal
        open={quickOpen}
        onOpenChange={setQuickOpen}
        preferredTranslation={preferredTranslation}
      />
    </div>
  );
}

export function AppShell(props: AppShellProps) {
  return (
    <NavigationProvider isPlatformAdmin={props.isPlatformAdmin}>
      <AppShellInner {...props} />
    </NavigationProvider>
  );
}
