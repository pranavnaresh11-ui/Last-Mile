import type { CharCount } from "@/contracts";
import { cn } from "cn";
import { budgetLabel, budgetRatio, budgetTone, UCS2_NOTE } from "./logic";

const TONE = {
  ok: { bar: "bg-lm-accent", text: "text-muted-foreground", word: "" },
  near: { bar: "bg-lm-warning", text: "text-lm-warning", word: "Close to the limit. " },
  over: { bar: "bg-lm-severity", text: "text-lm-severity font-semibold", word: "Over the limit. " },
} as const;

export function BudgetBar({ count }: { count: CharCount }) {
  const tone = budgetTone(count);
  const t = TONE[tone];
  const pct = Math.round(budgetRatio(count) * 100);
  return (
    <div className="space-y-1">
      <div
        role="meter"
        aria-label="Length budget"
        aria-valuemin={0}
        aria-valuemax={count.limit ?? 0}
        aria-valuenow={count.measured}
        aria-valuetext={budgetLabel(count)}
        className="h-2.5 w-full overflow-hidden rounded-full bg-muted"
      >
        <div className={cn("h-full rounded-full transition-[width]", t.bar)} style={{ width: `${pct}%` }} />
      </div>
      <p className={cn("tabular text-sm", t.text)} aria-live="polite">
        {t.word}
        {budgetLabel(count)}
      </p>
      <p className="tabular text-xs text-muted-foreground">
        {count.graphemes} characters · {count.words} words · {count.encoding === "UCS2" ? "Unicode (UCS-2)" : "GSM-7"} · {count.smsSegments ?? "?"} SMS
        segment{count.smsSegments === 1 ? "" : "s"}
      </p>
      {count.encoding === "UCS2" ? <p className="text-xs text-muted-foreground">{UCS2_NOTE}</p> : null}
    </div>
  );
}
