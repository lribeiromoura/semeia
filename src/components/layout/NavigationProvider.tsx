"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";

export interface OptimisticNavState {
  pendingHref: string | null;
  activeHref: string;
}

interface NavigationContextValue extends OptimisticNavState {
  beginNavigation: (href: string) => void;
  prefetchRoute: (href: string) => void;
}

const NavigationContext = React.createContext<NavigationContextValue | null>(
  null
);

const PRIMARY_TAB_ROUTES = ["/", "/desafios", "/biblia", "/perfil"] as const;
const PREFETCH_COOLDOWN_MS = 25_000;
const PENDING_FALLBACK_RESET_MS = 10_000;

export function isNavRouteActive(activeHref: string, href: string): boolean {
  if (href === "/") return activeHref === "/";
  return activeHref === href || activeHref.startsWith(`${href}/`);
}

interface NavigationProviderProps {
  isPlatformAdmin?: boolean;
  children: React.ReactNode;
}

export function NavigationProvider({
  isPlatformAdmin = false,
  children,
}: NavigationProviderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [pendingHref, setPendingHref] = React.useState<string | null>(null);
  const prefetchedAtRef = React.useRef<Map<string, number>>(new Map());
  const fallbackTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  // Clear optimistic pending state whenever the resolved pathname changes
  React.useEffect(() => {
    setPendingHref(null);
    if (fallbackTimerRef.current) {
      clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
  }, [pathname]);

  React.useEffect(() => {
    return () => {
      if (fallbackTimerRef.current) {
        clearTimeout(fallbackTimerRef.current);
      }
    };
  }, []);

  const prefetchRoute = React.useCallback(
    (href: string) => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        return;
      }
      const now = Date.now();
      const last = prefetchedAtRef.current.get(href) ?? 0;
      if (now - last < PREFETCH_COOLDOWN_MS) {
        return;
      }
      prefetchedAtRef.current.set(href, now);
      router.prefetch(href);
    },
    [router]
  );

  const beginNavigation = React.useCallback(
    (href: string) => {
      if (href === pathname) {
        setPendingHref(null);
        return;
      }

      // Last-write-wins for rapid consecutive tab taps
      setPendingHref(href);

      if (fallbackTimerRef.current) {
        clearTimeout(fallbackTimerRef.current);
      }
      fallbackTimerRef.current = setTimeout(() => {
        setPendingHref(null);
        fallbackTimerRef.current = null;
      }, PENDING_FALLBACK_RESET_MS);
    },
    [pathname]
  );

  // Gentle idle warm-up prefetch for sibling primary tabs after initial render
  React.useEffect(() => {
    const routes: string[] = [
      ...PRIMARY_TAB_ROUTES,
      ...(isPlatformAdmin ? ["/admin/aprovacoes"] : []),
    ].filter((route) => route !== pathname);

    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];

    const startWarmup = () => {
      if (cancelled) return;
      routes.forEach((route, index) => {
        const t = setTimeout(() => {
          if (!cancelled) {
            prefetchRoute(route);
          }
        }, index * 180);
        timers.push(t);
      });
    };

    let idleHandle: number | null = null;
    let fallbackDelay: ReturnType<typeof setTimeout> | null = null;

    if (typeof window !== "undefined" && "requestIdleCallback" in window) {
      idleHandle = window.requestIdleCallback(startWarmup, { timeout: 1500 });
    } else {
      fallbackDelay = setTimeout(startWarmup, 700);
    }

    return () => {
      cancelled = true;
      if (
        idleHandle !== null &&
        typeof window !== "undefined" &&
        "cancelIdleCallback" in window
      ) {
        window.cancelIdleCallback(idleHandle);
      }
      if (fallbackDelay) {
        clearTimeout(fallbackDelay);
      }
      timers.forEach(clearTimeout);
    };
  }, [pathname, isPlatformAdmin, prefetchRoute]);

  const activeHref = pendingHref ?? pathname;

  const value = React.useMemo<NavigationContextValue>(
    () => ({
      pendingHref,
      activeHref,
      beginNavigation,
      prefetchRoute,
    }),
    [pendingHref, activeHref, beginNavigation, prefetchRoute]
  );

  return (
    <NavigationContext.Provider value={value}>
      {children}
    </NavigationContext.Provider>
  );
}

export function useOptimisticNavigation(): NavigationContextValue {
  const ctx = React.useContext(NavigationContext);
  const pathname = usePathname();
  const router = useRouter();

  if (ctx) return ctx;

  return {
    pendingHref: null,
    activeHref: pathname,
    beginNavigation: () => {},
    prefetchRoute: (href: string) => router.prefetch(href),
  };
}
