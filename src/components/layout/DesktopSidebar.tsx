"use client";

import Link from "next/link";
import {
  BookOpen,
  Home,
  Plus,
  ShieldCheck,
  Sprout,
  Trophy,
  User,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  isNavRouteActive,
  useOptimisticNavigation,
} from "./NavigationProvider";
import { ThemeToggle } from "./ThemeToggle";

interface DesktopSidebarProps {
  displayName: string;
  avatarUrl: string | null;
  preferredTranslation: string;
  isPlatformAdmin?: boolean;
  onQuickCheckin: () => void;
}

const NAV_ITEMS = [
  { href: "/", label: "Início", icon: Home },
  { href: "/desafios", label: "Desafios", icon: Trophy },
  { href: "/biblia", label: "Bíblia", icon: BookOpen },
  { href: "/perfil", label: "Perfil", icon: User },
];

function isPrimaryClick(e: React.MouseEvent<HTMLAnchorElement>): boolean {
  return !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0;
}

export function DesktopSidebar({
  displayName,
  avatarUrl,
  preferredTranslation,
  isPlatformAdmin = false,
  onQuickCheckin,
}: DesktopSidebarProps) {
  const { activeHref, beginNavigation, prefetchRoute } =
    useOptimisticNavigation();

  return (
    <aside className="hidden lg:flex lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:w-64 lg:flex-col lg:border-r lg:border-border/80 lg:bg-card/60 lg:px-4 lg:py-6">
      <Link
        href="/"
        onMouseEnter={() => prefetchRoute("/")}
        onClick={(e) => {
          if (isPrimaryClick(e)) beginNavigation("/");
        }}
        className="flex items-center gap-2.5 px-2"
      >
        <div className="flex size-9 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
          <Sprout className="size-5" />
        </div>
        <div>
          <span className="text-lg font-bold tracking-tight">Semeia</span>
          <p className="text-[11px] text-muted-foreground leading-none">
            Leitura em comunidade
          </p>
        </div>
      </Link>

      <div className="mt-6">
        <Button
          type="button"
          size="lg"
          className="w-full"
          onClick={onQuickCheckin}
        >
          <Plus className="size-4" />
          Registrar leitura
        </Button>
      </div>

      <nav aria-label="Menu lateral" className="mt-6 flex-1 space-y-1">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = isNavRouteActive(activeHref, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              onMouseEnter={() => prefetchRoute(href)}
              onClick={(e) => {
                if (isPrimaryClick(e)) beginNavigation(href);
              }}
              className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
              }`}
            >
              <Icon className="size-4" />
              {label}
            </Link>
          );
        })}
        {isPlatformAdmin ? (
          <Link
            href="/admin/aprovacoes"
            aria-current={
              isNavRouteActive(activeHref, "/admin/aprovacoes")
                ? "page"
                : undefined
            }
            onMouseEnter={() => prefetchRoute("/admin/aprovacoes")}
            onClick={(e) => {
              if (isPrimaryClick(e)) beginNavigation("/admin/aprovacoes");
            }}
            className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
              isNavRouteActive(activeHref, "/admin/aprovacoes")
                ? "bg-accent text-accent-foreground"
                : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
            }`}
          >
            <ShieldCheck className="size-4" />
            Aprovações
          </Link>
        ) : null}
      </nav>

      <div className="space-y-3 pt-4">
        <Separator />
        <div className="flex items-center justify-between gap-2 px-1">
          <ThemeToggle />
        </div>
        <Link
          href="/perfil"
          onMouseEnter={() => prefetchRoute("/perfil")}
          onClick={(e) => {
            if (isPrimaryClick(e)) beginNavigation("/perfil");
          }}
          className="flex items-center gap-2.5 rounded-2xl p-2 transition-colors hover:bg-secondary/60"
        >
          <Avatar className="size-8">
            {avatarUrl ? (
              <AvatarImage src={avatarUrl} alt={displayName} />
            ) : null}
            <AvatarFallback>
              {displayName.slice(0, 1).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold">{displayName}</p>
            <p className="text-[11px] text-muted-foreground">
              Tradução: {preferredTranslation}
            </p>
          </div>
        </Link>
      </div>
    </aside>
  );
}
