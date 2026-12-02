"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Hitbox } from "@/components/ui/hitbox";

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = mounted && resolvedTheme === "dark";

  return (
    <Hitbox>
      <Button
        type="button"
        variant="ghost"
        size={compact ? "icon-sm" : "sm"}
        aria-label={isDark ? "Mudar para tema claro" : "Mudar para tema escuro"}
        onClick={() => setTheme(isDark ? "light" : "dark")}
      >
        {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
        {!compact ? (
          <span>{isDark ? "Tema claro" : "Tema escuro"}</span>
        ) : null}
      </Button>
    </Hitbox>
  );
}
