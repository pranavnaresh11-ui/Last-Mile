"use client";

import Link from "next/link";
import { useQueries } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { Format } from "@/contracts";
import { COPY } from "@/contracts";
import { DemoBadge } from "@/components/common/DemoBadge";
import { ErrorState } from "@/components/common/ErrorState";
import { EstimateText, estimateLabel, formatCount } from "@/components/common/EstimateText";
import { LoadingRows } from "@/components/common/LoadingRows";
import { MetricStrip, MetricTile } from "@/components/common/MetricTile";
import { ModelName } from "@/components/common/ModelName";
import { Panel, PanelBody, PanelFooter, PanelHeader } from "@/components/common/Panel";
import { SegmentedControl } from "@/components/common/SegmentedControl";
import { StatusBadge } from "@/components/common/StatusBadge";
import { useAlerts, useImpact, useLanguages } from "@/hooks/api";
import { api } from "@/lib/client/api";
import { routes } from "@/lib/routes";
import { useDataModeStore } from "@/stores/dataMode";
import { cn } from "cn";
import { formatEt } from "./format";
import {
  FORMAT_LABEL,
  REPLAY_FORMATS,
  filterAlerts,
  hazardRows,
  needRows,
  replayCell,
  replayStory,
  replayTotals,
  severityCounts,
  type ReplayCell,
  type SeverityFilter,
} from "./incidentModel";
import { Chip, NotMeasuredRow } from "./parts";

/** The archived Hurricane Ida warning every demo flow uses (data/demo). */
export const REPLAY_ALERT_ID = "demo-ida-nyc-2021";

const SEVERITIES: SeverityFilter[] = ["all", "Extreme", "Severe", "Moderate", "Minor"];
const TOP_HAZARDS = 10;

function StatusCell({ cell }: { cell: ReplayCell }) {
  if (cell.status === "passed_automated") return <StatusBadge status="pass">{COPY.statusLabels.passed_automated}</StatusBadge>;
  if (cell.status === "needs_human") return <StatusBadge status="pending">{COPY.statusLabels.needs_human}</StatusBadge>;
  return <StatusBadge status="blocked">Blocked</StatusBadge>;
}

const list = (formats: Format[]) => formats.map((f) => FORMAT_LABEL[f].toLowerCase()).join(", ");

function LiveWarnings() {
  const alertsQ = useAlerts("live");
  const [severity, setSeverity] = useState<SeverityFilter>("all");
  const [showAll, setShowAll] = useState(false);
  const setMode = useDataModeStore((st) => st.setMode);
  const feedMode = alertsQ.data?.dataMode;
  const feedAt = alertsQ.data?.fetchedAt ?? null;
  // The top-bar badge follows the data on screen: this tab leads with the live feed (the replay below carries its own label).
  useEffect(() => {
    if (feedMode) setMode(feedMode, feedAt);
  }, [feedMode, feedAt, setMode]);
  const alerts = useMemo(() => alertsQ.data?.alerts ?? [], [alertsQ.data]);
  const counts = useMemo(() => severityCounts(alerts), [alerts]);
  const shown = useMemo(() => filterAlerts(alerts, severity), [alerts, severity]);
  const rows = useMemo(() => hazardRows(shown), [shown]);
  const max = Math.max(1, ...rows.map((r) => r.count));
  const state = alertsQ.isPending ? "loading" : alertsQ.isError ? "error" : "ready";
  const fetched = formatEt(alertsQ.data?.fetchedAt);

  return (
    <section aria-labelledby="live-h" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="live-h" className="text-sm font-semibold text-ink">Active warnings by hazard</h2>
            {alertsQ.data ? alertsQ.data.stale ? <StatusBadge status="stale">Stale data</StatusBadge> : <StatusBadge status="live">Live data</StatusBadge> : null}
          </div>
          <p className="text-xs text-steel">
            National Weather Service active alerts{fetched ? <>, fetched <span className="mono">{fetched}</span></> : null}. A count of what is active now, not a history.
          </p>
        </div>
        <SegmentedControl
          label="Severity"
          value={severity}
          onChange={setSeverity}
          options={SEVERITIES.map((s) => ({ value: s, label: s === "all" ? "All" : s, count: alertsQ.data ? counts[s] : undefined }))}
        />
      </div>

      <MetricStrip columns={4}>
        <MetricTile label="Active alerts" state={state} value={formatCount(shown.length)} detail={severity === "all" ? "All severities" : `Severity: ${severity}`} href={routes.incidents({ mode: "live" })} />
        <MetricTile label="Hazard types" state={state} value={rows.length} detail="Distinct NWS event names" />
        <MetricTile
          label="Emergency-tagged"
          state={state}
          value={shown.filter((a) => a.isEmergencyTag).length}
          tone={shown.some((a) => a.isEmergencyTag) ? "crimson" : "default"}
          detail="Flash Flood or Tornado Emergency"
        />
        <MetricTile label="With a drawn polygon" state={state} value={shown.filter((a) => a.geometrySource === "polygon").length} detail="The rest are issued for whole forecast zones" />
      </MetricStrip>

      <Panel aria-labelledby="hazard-h">
        <PanelHeader id="hazard-h" as="h3" title="Incidents by hazard" description={`${shown.length} active ${shown.length === 1 ? "alert" : "alerts"} in ${rows.length} hazard ${rows.length === 1 ? "type" : "types"}`} />
        {alertsQ.isPending ? (
          <LoadingRows rows={6} label="Loading active alerts" />
        ) : alertsQ.isError ? (
          <PanelBody>
            <ErrorState error={alertsQ.error} title="The live alert feed could not be loaded" />
          </PanelBody>
        ) : rows.length === 0 ? (
          <PanelBody>
            <p className="text-[0.8125rem] text-steel">
              {alerts.length === 0 ? "The National Weather Service lists no active alerts right now." : `No active alert has severity ${severity}.`}
            </p>
          </PanelBody>
        ) : (
          <>
            <PanelBody flush>
              <ol aria-label="Active alerts by hazard" className="divide-y divide-hairline">
                {(showAll ? rows : rows.slice(0, TOP_HAZARDS)).map((r) => (
                  <li key={r.event} className="grid grid-cols-[minmax(0,1fr)_3rem] items-center gap-x-4 gap-y-1 px-4 py-2 text-[0.8125rem] transition-colors duration-fast hover:bg-well/50 sm:grid-cols-[minmax(0,17rem)_minmax(0,1fr)_3rem]">
                    <span className="flex min-w-0 items-center gap-2 text-ink">
                      <span className="truncate" title={r.event}>{r.event}</span>
                      {r.emergencies > 0 ? <Chip tone="crimson">{r.emergencies} emergency</Chip> : null}
                    </span>
                    <span aria-hidden className="order-last col-span-2 h-1.5 rounded-full bg-well sm:order-none sm:col-span-1">
                      <span className="block h-full rounded-full bg-signal/80" style={{ width: `${Math.max(1.5, (r.count / max) * 100)}%` }} />
                    </span>
                    <span className="mono text-right text-ink">
                      {r.count}
                      <span className="sr-only"> active {r.count === 1 ? "alert" : "alerts"}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </PanelBody>
            {rows.length > TOP_HAZARDS ? (
              <PanelFooter>
                <span>{showAll ? `All ${rows.length} hazard types` : `Top ${TOP_HAZARDS} of ${rows.length} hazard types`}</span>
                <button type="button" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll} className="font-medium text-ink underline decoration-steel/60 underline-offset-2 hover:decoration-signal">
                  {showAll ? "Show fewer" : `Show all ${rows.length}`}
                </button>
              </PanelFooter>
            ) : null}
          </>
        )}
        {alertsQ.data?.warnings.length ? <PanelFooter className="justify-start">{alertsQ.data.warnings.join(" ")}</PanelFooter> : null}
      </Panel>
    </section>
  );
}

function Replay() {
  const impactQ = useImpact({ alertId: REPLAY_ALERT_ID, mode: "demo" });
  const langsQ = useLanguages();
  const languages = useMemo(() => langsQ.data?.languages ?? [], [langsQ.data]);
  const pairs = useMemo(() => languages.flatMap((l) => REPLAY_FORMATS.map((format) => ({ code: l.code, format }))), [languages]);
  // The served result: /api/compose re-runs the rule checks on the stored draft and re-signs the token.
  const results = useQueries({
    queries: pairs.map((p) => ({
      queryKey: ["analytics", "replay-draft", p.code, p.format] as const,
      queryFn: () => api.compose({ alertId: REPLAY_ALERT_ID, mode: "demo", languageCode: p.code, format: p.format, translator: "llm" }),
      staleTime: 5 * 60_000,
      retry: false,
    })),
  });
  const loading = langsQ.isPending || results.some((r) => r.isPending);
  const cells = pairs.flatMap((p, i) => (results[i]?.data ? [replayCell(p.code, p.format, results[i]!.data!)] : []));
  const missing = pairs.length - cells.length;
  const totals = replayTotals(cells);
  const name = (code: string) => languages.find((l) => l.code === code)?.name ?? code;
  const story = replayStory(cells, name);
  const impact = impactQ.data;
  const needs = needRows(impact, 8);
  const impactState = impactQ.isPending ? "loading" : impactQ.isError ? "error" : "ready";
  const draftState = loading ? "loading" : cells.length === 0 ? "not_measured" : "ready";
  const noTemplate = impact ? impact.languages.filter((l) => !l.isGroup && !l.fccTemplateLanguage && !l.coveredByCurrentPhoneAlerts && l.estimate.estimate > 0).length : 0;
  const verifiers = [...new Set(cells.map((c) => c.verifier).filter((v): v is string => Boolean(v)))];
  const generators = [...new Set(cells.map((c) => c.generator).filter((v): v is string => Boolean(v)))];

  return (
    <section aria-labelledby="replay-h" className="space-y-3">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="replay-h" className="text-sm font-semibold text-ink">Hurricane Ida replay</h2>
          <DemoBadge />
        </div>
        <p className="text-xs text-steel">
          The archived September 1, 2021 New York City Flash Flood Emergency. The warning, the Census estimates and the check results are real; the incident is historical.
        </p>
      </div>

      <MetricStrip columns={6}>
        <MetricTile
          label="Residents in the area"
          state={impactState}
          value={impact ? `≈ ${formatCount(impact.totals.population5plus.estimate)}` : undefined}
          detail={impact ? `Age 5+, range ${formatCount(impact.totals.population5plus.low)} to ${formatCount(impact.totals.population5plus.high)}` : undefined}
          href={routes.incident(REPLAY_ALERT_ID, { mode: "demo" })}
        />
        <MetricTile
          label="Language-access need"
          state={impactState}
          value={impact ? `≈ ${formatCount(impact.totals.lepAll.estimate)}` : undefined}
          detail={impact ? `Estimate, range ${formatCount(impact.totals.lepAll.low)} to ${formatCount(impact.totals.lepAll.high)}` : undefined}
          href={routes.incident(REPLAY_ALERT_ID, { mode: "demo" })}
        />
        <MetricTile label="Languages without a template" state={impactState} value={noTemplate} detail="No FCC template, with an estimate above zero" />
        <MetricTile label="Drafts composed" state={draftState} value={totals.drafts} detail={`${languages.length} languages, ${REPLAY_FORMATS.length} formats`} emptyText="No stored drafts" />
        <MetricTile label="Passed automated checks" state={draftState} value={totals.passed} unit={`of ${totals.drafts}`} tone={totals.passed > 0 ? "sage" : "default"} detail="Each with a server-signed token" emptyText="No stored drafts" />
        <MetricTile
          label="Blocked or sent to a person"
          state={draftState}
          value={totals.failed + totals.needsHuman}
          unit={`of ${totals.drafts}`}
          tone={totals.failed > 0 ? "crimson" : "default"}
          detail={`${totals.failed} blocked, ${totals.needsHuman} need human review`}
          emptyText="No stored drafts"
        />
      </MetricStrip>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Panel aria-labelledby="drafts-h">
          <PanelHeader id="drafts-h" as="h3" title="Check results by language and format" badges={<DemoBadge size="xs" />} description="As served by the gate right now. Open a draft to see every check." />
          {loading ? (
            <LoadingRows rows={3} label="Loading replay drafts" />
          ) : langsQ.isError ? (
            <PanelBody>
              <ErrorState error={langsQ.error} title="Supported languages could not be loaded" />
            </PanelBody>
          ) : cells.length === 0 ? (
            <PanelBody>
              <p className="text-[0.8125rem] text-steel">No stored draft could be loaded for the replay, so there is nothing to count.</p>
            </PanelBody>
          ) : (
            <>
              <PanelBody flush>
                <table aria-label="Replay check results by language and format" className="w-full border-collapse text-left text-[0.8125rem]">
                  <thead>
                    <tr className="border-b border-hairline text-xs text-steel">
                      <th scope="col" className="h-8 px-4 font-medium">Draft</th>
                      <th scope="col" className="h-8 px-3 font-medium">Result</th>
                      <th scope="col" className="hidden h-8 px-3 text-right font-medium sm:table-cell">Length</th>
                      <th scope="col" className="hidden h-8 px-3 font-medium md:table-cell">Checks that failed</th>
                      <th scope="col" className="h-8 w-8 px-2"><span className="sr-only">Open</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline">
                    {cells.map((cell) => {
                      const l = languages.find((x) => x.code === cell.languageCode);
                      const word = cell.status === "failed" ? "Blocked" : COPY.statusLabels[cell.status];
                      return (
                        <tr key={`${cell.languageCode}-${cell.format}`} className="group/row align-top transition-colors duration-fast hover:bg-well/50">
                          <th scope="row" className="px-4 py-2.5 font-normal">
                            <span className="text-ink">{l?.name ?? cell.languageCode}</span>
                            <span className="block text-xs whitespace-nowrap text-steel">{FORMAT_LABEL[cell.format]}</span>
                          </th>
                          <td className="px-3 py-2.5">
                            <StatusCell cell={cell} />
                            {cell.couldNotRun > 0 ? <span className="mt-1 block text-[0.6875rem] text-hazard">{cell.couldNotRun} checks could not run</span> : null}
                          </td>
                          <td className="mono hidden px-3 py-2.5 text-right text-xs text-steel sm:table-cell">
                            {cell.measured !== null && cell.limit !== null ? `${cell.measured}/${cell.limit}` : "n/a"}
                          </td>
                          <td className="hidden px-3 py-2.5 text-xs leading-5 text-steel md:table-cell">
                            {cell.failed.length === 0 ? "None" : cell.failed.slice(0, 3).map((f) => f.label).join(", ")}
                            {cell.failed.length > 3 ? ` and ${cell.failed.length - 3} more` : ""}
                          </td>
                          <td className="px-2 py-2.5 text-right">
                            <Link
                              href={routes.translate(REPLAY_ALERT_ID, { lang: cell.languageCode, format: cell.format, mode: "demo" })}
                              aria-label={`${l?.name ?? cell.languageCode}, ${FORMAT_LABEL[cell.format]}: ${word}. Open the workspace`}
                              className="inline-flex size-6 items-center justify-center rounded-md text-steel transition-colors duration-fast hover:bg-well hover:text-ink"
                            >
                              <ArrowRight aria-hidden className="size-3.5" />
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </PanelBody>
              <div className="space-y-2 border-t border-hairline px-4 py-3">
                {story.map((s) => (
                  <div key={s.languageCode} className={cn("rounded-lg border px-3 py-2.5", s.blocked.length > 0 ? "border-crimson/40 bg-glow" : "border-hairline bg-well/50")}>
                    <p className="text-[0.8125rem] leading-5 text-ink">
                      <span className="font-medium">{s.name}:</span>{" "}
                      {[
                        s.passed.length > 0 ? `passed automated checks at ${list(s.passed)}` : null,
                        s.review.length > 0 ? `needs human review at ${list(s.review)}` : null,
                        s.blocked.length > 0 ? `blocked at ${list(s.blocked)}` : null,
                      ]
                        .filter(Boolean)
                        .join("; ")}
                      .
                    </p>
                    {s.firstReason ? (
                      <p className="mt-1 text-xs leading-5 text-steel">
                        <span className="font-medium text-ink">Why blocked:</span> {s.firstReason}{" "}
                        <Link href={routes.translate(REPLAY_ALERT_ID, { lang: s.languageCode, format: s.blocked[0], mode: "demo" })} className="inline-flex items-center gap-0.5 text-ink underline decoration-steel/60 underline-offset-2 hover:decoration-signal">
                          See the failing checks
                          <ArrowRight aria-hidden className="size-3" />
                        </Link>
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
              <PanelFooter className="justify-start">
                <span>
                  Generator {generators.length ? generators.map((g, i) => <span key={g}>{i ? ", " : ""}<ModelName id={g} /></span>) : "not recorded"} · verifier{" "}
                  {verifiers.length ? verifiers.map((v, i) => <span key={v}>{i ? ", " : ""}<ModelName id={v} /></span>) : "not recorded"}
                  {missing > 0 ? ` · ${missing} format${missing === 1 ? "" : "s"} without a stored draft` : ""}
                </span>
              </PanelFooter>
            </>
          )}
        </Panel>

        <Panel aria-labelledby="needs-h">
          <PanelHeader id="needs-h" as="h3" title="Largest language-access needs" badges={<DemoBadge size="xs" />} description={'Estimated people who speak English less than "very well", inside the warning area'} />
          {impactQ.isPending ? (
            <LoadingRows rows={6} label="Loading the impact estimate" />
          ) : impactQ.isError ? (
            <PanelBody>
              <ErrorState error={impactQ.error} title="The impact estimate could not be loaded" />
            </PanelBody>
          ) : (
            <>
              <PanelBody flush>
                <ol aria-label="Languages by estimated language-access need" className="divide-y divide-hairline">
                  {needs.map((n) => (
                    <li key={n.code} className="space-y-1.5 px-4 py-2.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                        <span className="flex flex-wrap items-center gap-1.5 text-[0.8125rem] text-ink">
                          {n.name}
                          {n.phoneAlerts ? <Chip>Phone alerts issued</Chip> : n.fccTemplate ? <Chip>FCC template</Chip> : <Chip tone="hazard">No FCC template</Chip>}
                        </span>
                        <span className="mono text-xs text-steel">{estimateLabel(n.estimate)}</span>
                      </div>
                      <div aria-hidden className="h-1.5 rounded-full bg-well">
                        <div className={cn("h-full rounded-full", n.phoneAlerts || n.fccTemplate ? "bg-steel/70" : "bg-signal/80")} style={{ width: `${Math.max(1.5, n.share * 100)}%` }} />
                      </div>
                    </li>
                  ))}
                </ol>
              </PanelBody>
              {impact ? (
                <PanelFooter className="justify-start">
                  <span>
                    {impact.dataVintage}. Estimates with 90% margins of error, not headcounts. Total: <EstimateText value={impact.totals.lepAll} />.
                  </span>
                </PanelFooter>
              ) : null}
            </>
          )}
        </Panel>
      </div>
    </section>
  );
}

/** Incident analytics from what the app really has: the live NWS feed and the archived replay. Nothing is stored between visits. */
export function IncidentAnalytics() {
  return (
    <div className="space-y-10">
      <LiveWarnings />
      <Replay />
      <section aria-labelledby="unrecorded-h" className="space-y-3">
        <div>
          <h2 id="unrecorded-h" className="text-sm font-semibold text-ink">Workflow history</h2>
          <p className="text-xs text-steel">Last Mile has no accounts and keeps no server-side history, so these have nothing real to show. We leave them empty instead of filling them with sample numbers.</p>
        </div>
        <Panel>
          <dl className="divide-y divide-hairline">
            <NotMeasuredRow label="Messages approved by a person">Any review step in this app is kept in the browser only. Nothing is sent to a server, so there is no count to report.</NotMeasuredRow>
            <NotMeasuredRow label="Review turnaround">No review start or finish time is stored.</NotMeasuredRow>
            <NotMeasuredRow label="Export history">An export pack is built on request from a signed token and handed to the person. No copy is kept.</NotMeasuredRow>
            <NotMeasuredRow label="Preparation trends over time">A trend needs stored history. The alert feed shows only what is active now.</NotMeasuredRow>
          </dl>
        </Panel>
      </section>
    </div>
  );
}
