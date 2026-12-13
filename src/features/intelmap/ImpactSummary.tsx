"use client";

import Link from "next/link";
import { ArrowRight, ExternalLink } from "lucide-react";
import type { AlertDetail, ImpactResult } from "@/contracts";
import { ErrorState } from "@/components/common/ErrorState";
import { estimateLabel, formatCount } from "@/components/common/EstimateText";
import { LoadingLines } from "@/components/common/LoadingRows";
import { DetailList, DetailRow } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Skeleton } from "@/components/ui/skeleton";
import { FLAG_TEXT, householdsView, percent, tableUsedLabel } from "@/features/alert/labels";
import { absoluteTime } from "@/features/alerts/filter";
import { sharePercent, summarizeStatus, type Freshness, type LanguageRow } from "./logic";

/** The headline: estimated people the English and Spanish phone alerts may not reach, with its range. */
export function Headline({ impact, compact = false }: { impact: ImpactResult | undefined; compact?: boolean }) {
  if (!impact) {
    return (
      <div aria-busy="true" className="space-y-2">
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-3.5 w-56" />
      </div>
    );
  }
  if (impact.level === "none") return <p className="text-[0.8125rem] text-steel">Impact estimate not available for this area yet.</p>;
  const e = impact.totals.lepOtherThanSpanish;
  return (
    <div data-testid="map-headline">
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className={compact ? "tabular text-2xl leading-8 font-semibold tracking-[-0.02em] text-ink" : "tabular text-[2rem] leading-10 font-semibold tracking-[-0.025em] text-ink"}>
          {e.estimate < 100 ? `${formatCount(e.low)} to ${formatCount(e.high)}` : `≈ ${formatCount(e.estimate)}`}
        </span>
        <span className="text-xs text-steel">people (estimate)</span>
      </p>
      <p className="mono mt-0.5 text-[0.6875rem] text-steel">
        range {formatCount(e.low)} to {formatCount(e.high)} · 90% margin of error ±{formatCount(e.moe)}
      </p>
      <p className="mt-2 text-[0.8125rem] leading-5 text-steel">
        with potential language-access needs speak a language other than English or Spanish. Phone alerts are currently issued in English and Spanish.
      </p>
    </div>
  );
}

/** One stacked bar for everyone with potential language-access needs, with a labeled row per part (never color alone). */
function Breakdown({ impact }: { impact: ImpactResult }) {
  const t = impact.totals;
  const total = t.lepAll.estimate;
  const withTemplate = Math.max(0, t.lepOtherThanSpanish.estimate - t.lepNoFccTemplate.estimate);
  const parts = [
    { key: "es", label: "Spanish", note: "Carried by phone alerts", value: t.lepSpanish.estimate, text: estimateLabel(t.lepSpanish), swatch: "bg-neutral-step/70" },
    { key: "tpl", label: "Other languages with an FCC template", note: "Templates from June 2028", value: withTemplate, text: `≈ ${formatCount(withTemplate)}`, swatch: "bg-ink/70" },
    { key: "gap", label: "Languages with no FCC template", note: percent(impact.templateGapShare) ? `${percent(impact.templateGapShare)} of people who speak a language other than English or Spanish` : "No template planned", value: t.lepNoFccTemplate.estimate, text: estimateLabel(t.lepNoFccTemplate), swatch: "bg-hazard" },
  ];
  return (
    <section aria-labelledby="breakdown-h" className="space-y-2.5">
      <h3 id="breakdown-h" className="eyebrow">
        Potential language-access needs
      </h3>
      <p className="tabular text-[0.8125rem] text-ink">
        {estimateLabel(t.lepAll)} <span className="text-steel">of {estimateLabel(t.population5plus)} people 5 and older ({sharePercent(t.population5plus.estimate > 0 ? t.lepAll.estimate / t.population5plus.estimate : null)}) speak English less than &ldquo;very well&rdquo;.</span>
      </p>
      {total > 0 ? (
        <div className="flex h-2 gap-px overflow-hidden rounded-sm" aria-hidden>
          {parts.map((p) => (
            <span key={p.key} className={p.swatch} style={{ width: `${(p.value / total) * 100}%` }} />
          ))}
        </div>
      ) : null}
      <ul className="space-y-1.5">
        {parts.map((p) => (
          <li key={p.key} className="flex items-start gap-2 text-[0.8125rem]">
            <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-[2px] ${p.swatch}`} />
            <span className="min-w-0 flex-1">
              <span className="text-ink">{p.label}</span>
              <span className="block text-xs leading-4 text-steel">{p.note}</span>
            </span>
            <span className="mono shrink-0 text-right text-xs text-ink">{p.text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Priorities({ rows, hrefFor, onSeeAll }: { rows: LanguageRow[]; hrefFor: (row: LanguageRow) => string | null; onSeeAll: () => void }) {
  const ranked = rows.filter((r) => r.priority !== null);
  const top = ranked.slice(0, 3);
  // Languages Last Mile can draft are always shown, wherever they rank.
  const pinned = ranked.filter((r) => r.supported && !top.includes(r));
  const shown = [...top, ...pinned];
  if (shown.length === 0) return null;
  return (
    <section aria-labelledby="priorities-h" className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 id="priorities-h" className="eyebrow">
          Communication priorities
        </h3>
        <button type="button" onClick={onSeeAll} className="inline-flex items-center gap-1 text-xs text-steel hover:text-ink">
          All {rows.length} languages
          <ArrowRight aria-hidden className="size-3" />
        </button>
      </div>
      <ol className="divide-y divide-hairline rounded-lg border border-hairline">
        {shown.map((r) => {
          const href = hrefFor(r);
          const s = summarizeStatus(r.message);
          const body = (
            <>
              <span className="mono w-7 shrink-0 text-xs text-steel">#{r.priority}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[0.8125rem] font-medium text-ink">{r.name}</span>
                <span className="block text-xs leading-4 text-steel">
                  {FLAG_TEXT[r.flag]}
                  {r.supported ? " · " : ""}
                  {r.supported ? <StatusBadge status={s.status} variant="inline" className="align-middle">{s.text}</StatusBadge> : null}
                </span>
              </span>
              <span className="mono shrink-0 text-right text-xs text-ink">{r.people < 100 ? "under 100" : `≈ ${formatCount(r.people)}`}</span>
            </>
          );
          return (
            <li key={r.code}>
              {href ? (
                <Link href={href} className="flex items-center gap-2 px-3 py-2 outline-offset-[-2px] hover:bg-well/60">
                  {body}
                </Link>
              ) : (
                <div className="flex items-center gap-2 px-3 py-2">{body}</div>
              )}
            </li>
          );
        })}
      </ol>
      <p className="text-xs leading-4 text-steel">Priority is a rank, not a score: languages that phone alerts do not carry, ordered by estimated people.</p>
    </section>
  );
}

function WarningDetails({ alert, impact, freshness, expired }: { alert: AlertDetail; impact: ImpactResult | undefined; freshness: Freshness; expired: boolean }) {
  return (
    <section aria-labelledby="details-h" className="space-y-1">
      <h3 id="details-h" className="eyebrow">
        Warning details
      </h3>
      <DetailList>
        <DetailRow label="Hazard">
          {alert.event}
          {alert.isEmergencyTag ? " (emergency)" : ""}
        </DetailRow>
        <DetailRow label="Severity">
          {alert.severity} · {alert.urgency} · {alert.certainty}
        </DetailRow>
        <DetailRow label="Location">{alert.areaDesc}</DetailRow>
        <DetailRow label="Source">
          <a href={alert.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline decoration-hairline underline-offset-4 hover:decoration-signal">
            {alert.senderName}
            <ExternalLink aria-hidden className="size-3" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </DetailRow>
        <DetailRow label="Issued" mono>
          {absoluteTime(alert.effective ?? alert.sent) ?? "Not stated"}
        </DetailRow>
        <DetailRow label="Expires" mono>
          {absoluteTime(alert.expires) ?? "Not stated"}
          {expired ? <span className="ml-1.5 font-sans text-hazard">(passed)</span> : null}
        </DetailRow>
        <DetailRow label="Last update" mono>
          {absoluteTime(alert.sent) ?? "Not stated"}
          {alert.messageType !== "Alert" ? <span className="ml-1.5 font-sans text-steel">({alert.messageType.toLowerCase()})</span> : null}
        </DetailRow>
        <DetailRow label="Data freshness">
          <span className="inline-flex flex-col items-end gap-1">
            {freshness.kind === "stale" ? <StatusBadge status="stale">Stale{freshness.age ? `: ${freshness.age} old` : ""}</StatusBadge> : null}
            {freshness.kind === "offline" ? <StatusBadge status="offline" /> : null}
            {freshness.kind === "historical" ? <StatusBadge status="demo">DEMO DATA: historical replay</StatusBadge> : null}
            {freshness.kind === "live" ? <StatusBadge status="live">Live{freshness.age ? `: ${freshness.age} old` : ""}</StatusBadge> : null}
            <span className="text-xs leading-4 text-steel">{freshness.text}</span>
          </span>
        </DetailRow>
        {impact && impact.level !== "none" ? (
          <>
            <DetailRow label="Census units" mono>
              {formatCount(impact.unitsIntersected)} intersect · {formatCount(impact.polygonAreaKm2)} km²
            </DetailRow>
            <DetailRow label="Precision">{impact.level === "county" ? "Includes county-level estimates (lower precision)" : "Census tract level"}</DetailRow>
            <DetailRow label="Census data">{impact.dataVintage}</DetailRow>
          </>
        ) : null}
      </DetailList>
    </section>
  );
}

export function ImpactSummary({
  alert,
  impact,
  impactError,
  impactRequested,
  rows,
  hrefFor,
  freshness,
  expired,
  onSeeAllLanguages,
  showHeadline,
}: {
  alert: AlertDetail;
  impact: ImpactResult | undefined;
  impactError: unknown;
  impactRequested: boolean;
  rows: LanguageRow[];
  hrefFor: (row: LanguageRow) => string | null;
  freshness: Freshness;
  expired: boolean;
  onSeeAllLanguages: () => void;
  /** False on phones, where the headline is already shown above the map. */
  showHeadline: boolean;
}) {
  const hh = impact ? householdsView(impact) : null;
  return (
    <div className="space-y-6">
      {!impactRequested ? (
        <p className="text-[0.8125rem] text-steel">This alert has no map area, so no impact estimate is available.</p>
      ) : impactError ? (
        <ErrorState error={impactError} title="The impact estimate could not be loaded" />
      ) : (
        <>
          {showHeadline ? (
            <section aria-labelledby="headline-h">
              <h3 id="headline-h" className="eyebrow mb-1.5">
                Who this warning may not reach
              </h3>
              <Headline impact={impact} />
            </section>
          ) : null}
          {impact && impact.level !== "none" ? <Breakdown impact={impact} /> : impact ? null : <LoadingLines lines={4} />}
          {hh && hh.kind === "total" ? (
            <p className="text-[0.8125rem] leading-5 text-steel" data-testid="households">
              <span className="tabular text-ink">{hh.limited}</span> limited-English households, of <span className="tabular">{hh.total}</span> households in this area (all languages together).
            </p>
          ) : null}
          {impact && impact.level !== "none" ? <Priorities rows={rows} hrefFor={hrefFor} onSeeAll={onSeeAllLanguages} /> : null}
        </>
      )}
      <WarningDetails alert={alert} impact={impact} freshness={freshness} expired={expired} />
      {impact ? (
        <details className="group rounded-lg border border-hairline">
          <summary className="cursor-pointer list-none px-3 py-2 text-xs font-medium text-ink marker:hidden hover:bg-well/50">
            Method and limits <span className="mono text-steel">({impact.warnings.length + 2})</span>
          </summary>
          <ul className="space-y-2 border-t border-hairline px-3 py-2.5 text-xs leading-4 text-steel">
            <li>{impact.disclaimer}</li>
            <li>{tableUsedLabel(impact.tableUsed)}</li>
            {impact.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
