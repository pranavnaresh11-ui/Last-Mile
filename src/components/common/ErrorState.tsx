import { TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { describeError } from "@/lib/client/api";
import { cn } from "cn";

/** A failed load or action. Crimson border, Blood Glow fill, and the reason in plain words. */
export function ErrorState({ error, title = "Something went wrong", action, className }: { error: unknown; title?: string; action?: ReactNode; className?: string }) {
  return (
    <div role="alert" className={cn("flex gap-3 rounded-xl border border-crimson/45 bg-glow px-4 py-3", className)}>
      <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-crimson" />
      <div className="min-w-0 space-y-1">
        <p className="text-[0.8125rem] font-medium text-ink">{title}</p>
        <p className="text-[0.8125rem] leading-5 text-steel">{describeError(error)}</p>
        {action ? <div className="pt-1">{action}</div> : null}
      </div>
    </div>
  );
}
