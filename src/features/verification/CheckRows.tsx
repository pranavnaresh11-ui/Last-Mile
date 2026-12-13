import type { CheckResult, CheckStatus } from "@/contracts";
import { cn } from "cn";
import { couldNotRun, groupChecks, rowWord } from "./logic";

// Status is carried by the word (never colour alone, 16.1); colour only tints that word and marks the rows that need attention.
const TONE: Record<CheckStatus, { word: string; row: string }> = {
  pass: { word: "text-lm-pass", row: "" },
  fail: { word: "text-lm-severity", row: "border-l-2 border-l-lm-severity bg-lm-severity/5" },
  warn: { word: "text-lm-warning", row: "border-l-2 border-l-lm-warning" },
  skip: { word: "text-muted-foreground", row: "" },
};
/** Skips that should have run (429, timeout, no key): distinct from passes, fails and "not requested". */
const COULD_NOT_RUN = { word: "text-lm-warning", row: "border-l-2 border-l-lm-warning bg-lm-warning/5" };

export function CheckRows({ checks, compact = false }: { checks: CheckResult[]; compact?: boolean }) {
  return (
    <div className="space-y-5">
      {groupChecks(checks).map((g) => (
        <section key={g.layer} aria-label={g.label} className="space-y-1.5">
          <h4 className="text-sm font-medium text-muted-foreground">{g.label}</h4>
          <ul className="divide-y divide-border rounded-md border border-border">
            {g.checks.map((c) => {
              const notRun = couldNotRun(c);
              const tone = notRun ? COULD_NOT_RUN : TONE[c.status];
              const hasDetail = !compact && c.detail && Object.keys(c.detail).length > 0;
              return (
                <li key={c.id} data-row-status={notRun ? "could_not_run" : c.status} className={cn("px-4 py-2.5 text-sm", tone.row)}>
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="font-medium">{c.label}</span>
                    <span className={cn("shrink-0 text-xs font-medium", tone.word)}>{rowWord(c)}</span>
                  </div>
                  <p className="text-muted-foreground">{c.reason}</p>
                  {hasDetail ? (
                    <details className="mt-1">
                      <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">Details</summary>
                      <pre className="mt-1 overflow-x-auto rounded bg-lm-raised p-2 text-xs whitespace-pre-wrap">{JSON.stringify(c.detail, null, 2)}</pre>
                    </details>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
