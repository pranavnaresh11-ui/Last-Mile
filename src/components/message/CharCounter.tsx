import { cn } from "cn";

export type CounterTone = "ok" | "near" | "over";

/** Amber above 90% of the limit, red when over. Same rule as the Studio budget (features/studio/logic budgetTone). */
export function counterTone(used: number, limit: number | null, warnAt = 0.9): CounterTone {
  if (limit === null || limit <= 0) return "ok";
  if (used > limit) return "over";
  if (used > warnAt * limit) return "near";
  return "ok";
}

const TONE = {
  ok: { text: "text-ink", bar: "bg-steel", word: null },
  near: { text: "text-hazard", bar: "bg-hazard", word: "Close to the limit" },
  over: { text: "text-crimson", bar: "bg-crimson", word: "Over the limit" },
} as const;

/**
 * Character budget in Geist Mono: used / maximum, remaining, and a word when the limit is near or passed
 * (never color alone). Pass the server's CharCount values when you have them; `unit` follows the format
 * (characters, SMS segments, seconds).
 */
export function CharCounter({
  used,
  limit,
  unit = "characters",
  encoding,
  showBar = true,
  className,
}: {
  used: number;
  limit: number | null;
  unit?: string;
  /** "UCS2" adds the Unicode note: non-Latin scripts use more of the carrier budget. */
  encoding?: "GSM7" | "UCS2";
  showBar?: boolean;
  className?: string;
}) {
  const tone = counterTone(used, limit);
  const t = TONE[tone];
  const remaining = limit === null ? null : limit - used;
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  return (
    <div data-slot="char-counter" data-tone={tone} className={cn("space-y-1.5", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <p className={cn("mono text-xs", t.text)} aria-live="polite">
          <span className="text-sm font-medium">{used}</span>
          {limit !== null ? <span className="text-steel"> / {limit}</span> : null} <span className="text-steel">{unit}</span>
          {t.word ? <span className="ml-2 font-sans font-medium">{t.word}</span> : null}
        </p>
        {remaining !== null ? (
          <p className={cn("mono text-[0.6875rem]", remaining < 0 ? "text-crimson" : "text-steel")}>{remaining < 0 ? `${Math.abs(remaining)} over` : `${remaining} left`}</p>
        ) : null}
      </div>
      {showBar && limit !== null ? (
        <div role="meter" aria-label="Length budget" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={used} aria-valuetext={`${used} of ${limit} ${unit}`} className="h-1 w-full overflow-hidden rounded-full bg-well">
          <div className={cn("h-full rounded-full transition-[width] duration-base", t.bar)} style={{ width: `${pct}%` }} />
        </div>
      ) : null}
      {encoding ? (
        <p className="text-[0.6875rem] text-steel">
          Encoding <span className="mono text-ink">{encoding === "UCS2" ? "UCS-2" : "GSM-7"}</span>
          {encoding === "UCS2" ? " · Unicode text uses more of each message segment." : null}
        </p>
      ) : null}
    </div>
  );
}
