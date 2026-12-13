"use client";

import { Check, CircleCheck, CircleMinus, CircleX, Copy, ShieldCheck, TriangleAlert, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { Rate } from "@/contracts";
import { cn } from "cn";
import { ciText, countOf, pctOf } from "./format";
import { OUTCOME_LABEL, type CaseOutcome } from "./labModel";

/** Page-level tabs attached to the bottom edge of the header. Arrow keys move between tabs. */
export function TabStrip<T extends string>({ tabs, value, onChange, label }: { tabs: { value: T; label: string; count?: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  const move = (dir: 1 | -1) => {
    const i = tabs.findIndex((t) => t.value === value);
    const next = tabs[(i + dir + tabs.length) % tabs.length];
    if (next) {
      onChange(next.value);
      requestAnimationFrame(() => document.getElementById(`analytics-tab-${next.value}`)?.focus());
    }
  };
  return (
    <div
      role="tablist"
      aria-label={label}
      className="-mb-px flex max-w-full gap-5 overflow-x-auto"
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          move(1);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          move(-1);
        }
      }}
    >
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            id={`analytics-tab-${t.value}`}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={`analytics-panel-${t.value}`}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(t.value)}
            className={cn(
              "inline-flex h-9 shrink-0 items-center gap-1.5 border-b-2 text-[0.8125rem] font-medium whitespace-nowrap transition-colors duration-fast",
              active ? "border-signal text-ink" : "border-transparent text-steel hover:text-ink",
            )}
          >
            {t.label}
            {t.count ? <span className="mono text-[0.6875rem] text-steel">{t.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

type BarTone = "signal" | "steel" | "crimson" | "hazard";
const DOT: Record<BarTone, string> = { signal: "bg-signal", steel: "bg-steel", crimson: "bg-crimson", hazard: "bg-hazard" };
const BAND: Record<BarTone, string> = { signal: "bg-signal/30", steel: "bg-steel/30", crimson: "bg-crimson/35", hazard: "bg-hazard/30" };

/**
 * A rate on a 0 to 100% track: the dot is the measured rate, the band is its 95% Wilson interval.
 * Decorative (aria-hidden): the same numbers are always printed next to it.
 */
export function IntervalBar({ rate, tone = "signal", className }: { rate: Rate; tone?: BarTone; className?: string }) {
  const measured = rate.rate !== null && rate.ciLow !== null && rate.ciHigh !== null;
  return (
    <div aria-hidden className={cn("relative h-1.5 w-full rounded-full bg-well", className)}>
      {measured ? (
        <>
          <span className={cn("absolute inset-y-0 rounded-full", BAND[tone])} style={{ left: `${rate.ciLow! * 100}%`, width: `${Math.max(1, (rate.ciHigh! - rate.ciLow!) * 100)}%` }} />
          <span className={cn("absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-panel", DOT[tone])} style={{ left: `${rate.rate! * 100}%` }} />
        </>
      ) : null}
    </div>
  );
}

/** One measured rate in a table cell: percent, count, interval and the bar. n = 0 says "Not tested". */
export function RateCell({ rate, kind, tone }: { rate: Rate; kind: "good" | "bad"; tone: BarTone }) {
  if (rate.n === 0) return <span className="text-xs text-steel">Not tested</span>;
  return (
    <div className="min-w-[9.5rem] space-y-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="mono text-[0.8125rem] text-ink">{pctOf(rate.rate, kind)}</span>
        <span className="mono text-[0.6875rem] text-steel">{countOf(rate)}</span>
      </div>
      <IntervalBar rate={rate} tone={tone} />
      <p className="mono text-[0.6875rem] leading-3 text-steel">{ciText(rate)}</p>
    </div>
  );
}

const OUTCOME: Record<CaseOutcome, { Icon: LucideIcon; className: string }> = {
  missed: { Icon: CircleX, className: "text-crimson" },
  detected: { Icon: ShieldCheck, className: "text-ink" },
  false_positive: { Icon: TriangleAlert, className: "text-hazard" },
  clean_passed: { Icon: CircleCheck, className: "text-steel" },
  not_applicable: { Icon: CircleMinus, className: "text-steel" },
};

/** Outcome of one harness case: an icon and a word, never color alone. */
export function OutcomeTag({ outcome }: { outcome: CaseOutcome }) {
  const { Icon, className } = OUTCOME[outcome];
  return (
    <span data-outcome={outcome} className={cn("inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap", className)}>
      <Icon aria-hidden className="size-3.5" />
      {OUTCOME_LABEL[outcome]}
    </span>
  );
}

/** A shell command with a working copy button. */
export function CommandBlock({ command, label }: { command: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(command).then(
      () => {
        setCopied(true);
        toast.success("Command copied");
        window.setTimeout(() => setCopied(false), 2000);
      },
      () => toast.error("Could not copy. Select the text and copy it by hand."),
    );
  };
  return (
    <div className="flex items-stretch overflow-hidden rounded-lg border border-hairline bg-well">
      <pre aria-label={label} tabIndex={0} className="mono min-w-0 flex-1 overflow-x-auto px-3 py-2.5 text-xs leading-5 text-ink">
        <code>{command}</code>
      </pre>
      <button
        type="button"
        onClick={copy}
        className="inline-flex shrink-0 items-center gap-1.5 border-l border-hairline px-3 text-xs font-medium text-steel transition-colors duration-fast hover:bg-panel hover:text-ink"
      >
        {copied ? <Check aria-hidden className="size-3.5" /> : <Copy aria-hidden className="size-3.5" />}
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

/** A small neutral chip for facts such as "No FCC template". */
export function Chip({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "hazard" | "crimson" }) {
  return (
    <span
      className={cn(
        "inline-flex h-[1.125rem] shrink-0 items-center rounded-[4px] border px-1.5 text-[0.6875rem] font-medium whitespace-nowrap",
        tone === "neutral" && "border-hairline bg-well text-steel",
        tone === "hazard" && "border-hazard/40 bg-hazard/10 text-hazard",
        tone === "crimson" && "border-crimson/45 bg-glow text-crimson",
      )}
    >
      {children}
    </span>
  );
}

/** Row in a "what is not recorded" list: the label, the words "Not measured yet", and why. */
export function NotMeasuredRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-x-6 gap-y-1 px-4 py-3 sm:grid-cols-[14rem_9rem_1fr]">
      <dt className="text-[0.8125rem] text-ink">{label}</dt>
      <dd className="text-[0.8125rem] text-steel">Not measured yet</dd>
      <dd className="text-xs leading-5 text-steel">{children}</dd>
    </div>
  );
}
