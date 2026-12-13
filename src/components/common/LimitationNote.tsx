import { Info } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "cn";

/** An honest caveat shown inside the flow, where the claim is made (AGENTS.md 7). */
export function LimitationNote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn("flex gap-2 text-sm text-muted-foreground", className)}>
      <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
