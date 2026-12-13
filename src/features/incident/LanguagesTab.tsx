"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, CircleCheck, Clock, TriangleAlert } from "lucide-react";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { SMALL_COUNT, formatCount } from "@/components/common/EstimateText";
import { LoadingRows } from "@/components/common/LoadingRows";
import { Panel, PanelBody, PanelFooter, PanelHeader } from "@/components/common/Panel";
import { SegmentedControl } from "@/components/common/SegmentedControl";
import { StatusBadge } from "@/components/common/StatusBadge";
import { buttonVariants } from "@/components/ui/button";
import type { SupportBadge } from "@/core/metrics";
import { FLAG_TEXT, languageFlag, percent } from "@/features/alert/labels";
import { routes } from "@/lib/routes";
import { FORMAT_ORDER } from "./logic";
import { FormatChip } from "./MessageReadiness";
import type { IncidentData } from "./useIncidentData";

type LangFilter = "all" | "no_template" | "supported";

const FLAG_ICON = {
  phone_alerts: CircleCheck,
  fcc_template: Clock,
  no_template: TriangleAlert,
} as const;

export function LanguagesTab({ data, support }: { data: IncidentData; support: Record<string, SupportBadge> }) {
  const [filter, setFilter] = useState<LangFilter>("all");
  const { impact, impactState, impactError, alert } = data;

  const rows = useMemo(() => {
    const list = impact?.languages ?? [];
    if (filter === "no_template") return list.filter((l) => languageFlag(l) === "no_template");
    if (filter === "supported") return list.filter((l) => l.supportedByLastMile);
    return list;
  }, [impact, filter]);

  const totalLep = impact?.totals.lepAll.estimate ?? 0;

  return (
    <Panel aria-labelledby="langs-tab-h">
      <PanelHeader
        id="langs-tab-h"
        title="Languages in this warning area"
        description="Estimated residents who speak English less than 'very well', with 90% margins of error and FCC template coverage."
        actions={
          <SegmentedControl<LangFilter>
            label="Filter languages"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "All" },
              { value: "no_template", label: "No FCC template" },
              { value: "supported", label: "Draftable" },
            ]}
          />
        }
      />
      <PanelBody flush>
        {impactState === "loading" ? (
          <LoadingRows rows={6} label="Loading language breakdown" />
        ) : impactState === "error" ? (
          <div className="p-4">
            <ErrorState error={impactError} title="Language breakdown could not be loaded" />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState compact title="No languages match this filter">
            {impactState === "none" ? "No Census impact data is available for this warning area." : "Switch the filter to see all languages."}
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-hairline text-[0.6875rem] uppercase tracking-wider text-steel">
                  <th className="px-4 py-2.5 font-medium">Language</th>
                  <th className="px-4 py-2.5 text-right font-medium">Estimated LEP</th>
                  <th className="px-4 py-2.5 font-medium">Coverage</th>
                  <th className="px-4 py-2.5 font-medium">Drafts</th>
                  <th className="px-4 py-2.5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {rows.map((l) => {
                  const flag = languageFlag(l);
                  const Icon = FLAG_ICON[flag];
                  const share = totalLep > 0 ? percent(l.estimate.estimate / totalLep) : null;
                  const sup = support[l.code];
                  return (
                    <tr key={l.code} className="hover:bg-well/40">
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[0.8125rem] font-medium text-ink">{l.name}</span>
                          {l.isGroup ? <span className="text-[0.6875rem] text-steel">(Census group)</span> : null}
                          {sup ? (
                            <StatusBadge status={sup.level === "tested" ? "pass" : sup.level === "partly_tested" ? "warn" : "not_checked"} variant="inline">
                              {sup.level.replace(/_/g, " ")}
                            </StatusBadge>
                          ) : null}
                        </div>
                      </td>
                      <td className="mono px-4 py-3 text-right whitespace-nowrap">
                        <div className="text-ink">
                          {l.estimate.estimate < SMALL_COUNT ? `${formatCount(l.estimate.low)}–${formatCount(l.estimate.high)}` : `≈ ${formatCount(l.estimate.estimate)}`}
                        </div>
                        <div className="text-[0.6875rem] text-steel">
                          90% range {formatCount(l.estimate.low)}–{formatCount(l.estimate.high)}
                          {share ? ` · ${share}` : ""}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1.5 ${flag === "no_template" ? "text-signal" : "text-steel"}`}>
                          <Icon aria-hidden className="size-3.5 shrink-0" />
                          <span className={flag === "no_template" ? "text-ink" : undefined}>{FLAG_TEXT[flag]}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {l.supportedByLastMile ? (
                          <div className="flex flex-wrap gap-1">
                            {FORMAT_ORDER.map((fmt) => (
                              <FormatChip key={fmt} data={data} languageCode={l.code} format={fmt} />
                            ))}
                          </div>
                        ) : (
                          <span className="text-steel">Not yet configured</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {l.supportedByLastMile ? (
                          <Link
                            href={routes.translate(alert.id, { mode: data.mode, lang: l.code, format: "wea360" })}
                            className={buttonVariants({ variant: "outline", size: "xs" })}
                          >
                            Draft <ArrowRight aria-hidden className="size-3" />
                          </Link>
                        ) : (
                          <span className="text-steel/70">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </PanelBody>
      {impact ? (
        <PanelFooter>
          <span>Census estimates with 90% margins of error ({impact.dataVintage}). Spoken English ability, not reading ability.</span>
        </PanelFooter>
      ) : null}
    </Panel>
  );
}
