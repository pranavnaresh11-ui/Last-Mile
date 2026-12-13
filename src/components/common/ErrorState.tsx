import { TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { describeError } from "@/lib/client/api";
import { cn } from "cn";

export function ErrorState({ error, title = "Something went wrong", action, className }: { error: unknown; title?: string; action?: ReactNode; className?: string }) {
  return (
    <div role="alert" className={cn("flex gap-3 rounded-lg border border-lm-severity/50 bg-lm-severity/10 px-4 py-3", className)}>
      <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-lm-severity" />
      <div className="space-y-1">
        <p className="font-medium">{title}</p>
        <p className="text-sm text-muted-foreground">{describeError(error)}</p>
        {action ? <div className="pt-1">{action}</div> : null}
      </div>
    </div>
  );
}
