import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Hitbox utility (shadcn/ui 2026 pattern):
 * Expands mobile tap/click target area without shifting visual layout.
 */
export function Hitbox({
  className,
  children,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="hitbox"
      className={cn(
        "relative inline-flex items-center justify-center [&>*]:relative [&>*]:z-10 before:pointer-events-auto before:absolute before:-inset-2 before:content-['']",
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}
