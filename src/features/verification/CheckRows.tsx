import { CircleCheck, CircleMinus, CircleSlash, CircleX, TriangleAlert } from "lucide-react";
import type { CheckResult, CheckStatus } from "@/contracts";
import { cn } from "cn";
import { couldNotRun, groupChecks, rowWord } from "./logic";

const ICON: Record<CheckStatus, { Icon: typeof CircleCheck; className: string }> = {
  pass: { Icon: CircleCheck, className: "text-lm-pass" },
  fail: { Icon: CircleX, className: "text-lm-severity" },
  warn: { Icon: TriangleAlert, className: "text-lm-warning" },
  skip: { Icon: CircleMinus, className: "text-muted-foreground" },
};
/** Skips that should have run (429, timeout, no key): distinct from passes, fails and "not requested". */
const COULD_NOT_RUN_ICON = { Icon: CircleSlash, className: "text-lm-warning" };

export function CheckRows({ checks, compact = false }: { checks: CheckResult[]; compact?: boolean }) {
  return (
    <div className="space-y-4">
      {groupChecks(checks).map((g) => (
        <section key={g.layer} aria-label={g.label} className="space-y-1">
          <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{g.label}</h4>
          <ul className="divide-y divide-border rounded-md border border-border">
            {g.checks.map((c) => {
              const notRun = couldNotRun(c);
              const { Icon, className } = notRun ? COULD_NOT_RUN_ICON : ICON[c.status];
              const hasDetail = !compact && c.detail && Object.keys(c.detail).length > 0;
              return (
                <li
                  key={c.id}
                  data-row-status={notRun ? "could_not_run" : c.status}
                  className={cn("px-3 py-2 text-sm", c.status === "fail" && "bg-lm-severity/5", notRun && "bg-lm-warning/5")}
                >
                  <div className="flex items-start gap-2">
                    <Icon aria-hidden className={cn("mt-0.5 size-4 shrink-0", className)} />
                    <div className="min-w-0 flex-1">
                      <p>
                        <span className="font-medium">{c.label}</span>{" "}
                        <span className={cn("text-xs font-semibold", className)}>{rowWord(c)}</span>
                      </p>
                      <p className="text-muted-foreground">{c.reason}</p>
                      {hasDetail ? (
                        <details className="mt-1">
                          <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">Details</summary>
                          <pre className="mt-1 overflow-x-auto rounded bg-lm-raised p-2 text-xs whitespace-pre-wrap">{JSON.stringify(c.detail, null, 2)}</pre>
                        </details>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
