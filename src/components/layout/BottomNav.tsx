"use client";

import Link from "next/link";
import { BookOpen, Home, Plus, Trophy, User } from "lucide-react";
import { Hitbox } from "@/components/ui/hitbox";
import {
  isNavRouteActive,
  useOptimisticNavigation,
} from "./NavigationProvider";

interface BottomNavProps {
  onQuickCheckin: () => void;
}

const LEFT_ITEMS = [
  { href: "/", label: "Início", icon: Home },
  { href: "/desafios", label: "Desafios", icon: Trophy },
];

const RIGHT_ITEMS = [
  { href: "/biblia", label: "Bíblia", icon: BookOpen },
  { href: "/perfil", label: "Perfil", icon: User },
];

function isPrimaryClick(e: React.MouseEvent<HTMLAnchorElement>): boolean {
  return !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0;
}

export function BottomNav({ onQuickCheckin }: BottomNavProps) {
  const { activeHref, beginNavigation, prefetchRoute } =
    useOptimisticNavigation();

  return (
    <nav
      aria-label="Navegação principal"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border/80 bg-background/95 backdrop-blur-md pb-safe lg:hidden"
    >
      <div className="mx-auto grid h-16 max-w-lg grid-cols-5 items-center px-2">
        {LEFT_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = isNavRouteActive(activeHref, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              onTouchStart={() => prefetchRoute(href)}
              onMouseEnter={() => prefetchRoute(href)}
              onClick={(e) => {
                if (isPrimaryClick(e)) beginNavigation(href);
              }}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium transition-colors ${
                active
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className={`size-5 ${active ? "stroke-[2.25]" : ""}`} />
              <span>{label}</span>
            </Link>
          );
        })}

        {/* Central Highlighted Quick Check-in CTA (+) */}
        <div className="flex items-center justify-center">
          <Hitbox>
            <button
              type="button"
              aria-label="Registrar leitura rápida"
              onClick={onQuickCheckin}
              className="flex size-12 -translate-y-2 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md ring-4 ring-background transition-transform active:scale-95 hover:bg-primary/90"
            >
              <Plus className="size-6 stroke-[2.5]" />
            </button>
          </Hitbox>
        </div>

        {RIGHT_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = isNavRouteActive(activeHref, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              onTouchStart={() => prefetchRoute(href)}
              onMouseEnter={() => prefetchRoute(href)}
              onClick={(e) => {
                if (isPrimaryClick(e)) beginNavigation(href);
              }}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium transition-colors ${
                active
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className={`size-5 ${active ? "stroke-[2.25]" : ""}`} />
              <span>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
