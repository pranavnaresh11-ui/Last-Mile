"use client";

import { ArrowRight, CircleCheck, Clock, Languages, TriangleAlert, type LucideIcon } from "lucide-react";
import { useMemo } from "react";
import type { ImpactResult, LanguageInfo } from "@/contracts";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { SMALL_COUNT, estimateLabel, formatCount } from "@/components/common/EstimateText";
import { LoadingRows } from "@/components/common/LoadingRows";
import { DataTable, dataTableColumns } from "@/components/data/DataTable";
import { Button } from "@/components/ui/button";
import { FLAG_TEXT, languageFlag, percent, splitMethodLabel, type LanguageFlag } from "@/features/alert/labels";
import { cn } from "cn";
import { languageShare } from "../logic";
import { StepSection } from "./parts";

const FLAG_STYLE: Record<LanguageFlag, { Icon: LucideIcon; className: string }> = {
  phone_alerts: { Icon: CircleCheck, className: "text-steel" },
  fcc_template: { Icon: Clock, className: "text-steel" },
  no_template: { Icon: TriangleAlert, className: "font-medium text-hazard" },
};

function Flag({ flag }: { flag: LanguageFlag }) {
  const { Icon, className } = FLAG_STYLE[flag];
  return (
    <span className={cn("inline-flex items-start gap-1 text-xs leading-4", className)}>
      <Icon aria-hidden className="mt-px size-3.5 shrink-0" />
      {FLAG_TEXT[flag]}
    </span>
  );
}

interface Row {
  code: string;
  name: string;
  isGroup: boolean;
  estimate: number;
  low: number;
  high: number;
  share: number | null;
  flag: LanguageFlag;
  flagText: string;
  split: string | null;
  supported: boolean;
}

const col = dataTableColumns<Row>();
const COLUMNS = [
  col.accessor("name", {
    header: "Language",
    cell: (c) => {
      const r = c.row.original;
      return (
        <span className="block min-w-0">
          <span className="block font-medium text-ink">{r.name}</span>
          <span className="block text-xs leading-4 text-steel">
            {r.isGroup ? "Census group" : r.supported ? "Last Mile can draft" : "Not yet supported"}
            {r.split ? ` · ${r.split}` : ""}
          </span>
        </span>
      );
    },
  }),
  col.accessor("estimate", {
    header: "Estimate",
    meta: { align: "right" },
    cell: (c) => {
      const r = c.row.original;
      return (
        <span className="block whitespace-nowrap">
          <span className="mono block text-xs text-ink">{r.estimate < SMALL_COUNT ? "under 100" : `≈ ${formatCount(r.estimate)}`}</span>
          <span className="mono block text-[0.6875rem] leading-4 text-steel">
            {formatCount(r.low)} to {formatCount(r.high)}
          </span>
          {r.share !== null ? <span className="mono block text-[0.6875rem] leading-4 text-steel">{percent(r.share)} of needs</span> : null}
        </span>
      );
    },
  }),
  col.accessor("flagText", {
    header: "Coverage",
    meta: { className: "w-[7.5rem]" },
    cell: (c) => <Flag flag={c.row.original.flag} />,
  }),
];

export function LanguagesStep({
  closed,
  impact,
  impactLoading,
  supported,
  supportedLoading,
  supportedError,
  selectedCode,
  onDraft,
  onBack,
}: {
  closed: boolean;
  impact: ImpactResult | undefined;
  impactLoading: boolean;
  /** Languages with sourced word lists (/api/languages): the ones a draft can be checked in. */
  supported: LanguageInfo[] | undefined;
  supportedLoading: boolean;
  supportedError: unknown;
  selectedCode: string | null;
  onDraft: (code: string) => void;
  onBack: () => void;
}) {
  const hasImpact = Boolean(impact && impact.level !== "none");
  const supportedCodes = useMemo(() => new Set((supported ?? []).map((l) => l.code)), [supported]);
  const rows = useMemo<Row[]>(() => {
    if (!impact || impact.level === "none") return [];
    return impact.languages.map((l) => {
      const flag = languageFlag(l);
      return {
        code: l.code,
        name: l.name,
        isGroup: l.isGroup,
        estimate: l.estimate.estimate,
        low: l.estimate.low,
        high: l.estimate.high,
        share: languageShare(l, impact),
        flag,
        flagText: FLAG_TEXT[flag],
        split: splitMethodLabel(l.splitMethod),
        supported: supportedCodes.has(l.code),
      };
    });
  }, [impact, supportedCodes]);

  return (
    <div className="space-y-6">
      <StepSection title="Languages Last Mile can draft" description="Languages with sourced word lists, so a draft can be checked. Pinned here wherever they rank in the area.">
        {supportedError ? (
          <ErrorState error={supportedError} title="Supported languages could not be loaded" />
        ) : supportedLoading || !supported ? (
          <LoadingRows rows={2} className="rounded-lg border border-hairline" label="Loading supported languages" />
        ) : supported.length === 0 ? (
          <p className="text-[0.8125rem] text-steel">No language has sourced word lists yet, so nothing can be checked.</p>
        ) : (
          <ul className="space-y-2">
            {supported.map((info) => {
              const inArea = impact?.languages.find((l) => l.code === info.code) ?? null;
              const rank = inArea && impact ? impact.languages.findIndex((l) => l.code === info.code) + 1 : null;
              const flag: LanguageFlag = inArea ? languageFlag(inArea) : info.fccTemplateLanguage ? "fcc_template" : "no_template";
              const active = selectedCode === info.code;
              return (
                <li key={info.code} className={cn("rounded-lg border bg-panel p-3", active ? "border-signal/50" : "border-hairline", flag === "no_template" && !active && "border-hazard/35")}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[0.8125rem] font-medium text-ink">
                        {info.name}{" "}
                        <span lang={info.code} className="font-normal text-steel">
                          {info.nativeName}
                        </span>
                      </p>
                      <p className="tabular mt-0.5 text-[0.8125rem] leading-5 text-ink">
                        {!closed
                          ? <span className="text-steel">Estimate appears once an area is closed.</span>
                          : impactLoading
                            ? <span className="text-steel">Estimating…</span>
                            : !hasImpact
                              ? <span className="text-steel">No estimate for this area.</span>
                              : inArea
                                ? estimateLabel(inArea.estimate)
                                : <span className="text-steel">Not listed separately in this area&apos;s Census data.</span>}
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                        <Flag flag={flag} />
                        {rank ? <span className="mono text-[0.6875rem] text-steel">#{rank} of {impact?.languages.length} in this area</span> : null}
                      </p>
                    </div>
                    <Button size="sm" variant={active ? "default" : "outline"} onClick={() => onDraft(info.code)} className="shrink-0">
                      Draft in {info.name}
                      <ArrowRight aria-hidden />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </StepSection>

      <StepSection
        title="All languages in this area"
        description='People 5 and older who speak English less than "very well", by language spoken at home. Estimates with 90% ranges.'
      >
        {!closed ? (
          <EmptyState
            compact
            icon={Languages}
            title="No area yet"
            className="rounded-lg border border-dashed border-hairline"
            action={
              <Button size="sm" variant="outline" onClick={onBack}>
                Back to the scenario
              </Button>
            }
          >
            Close a shape to list the languages spoken in it.
          </EmptyState>
        ) : (
          <div className="overflow-hidden rounded-lg border border-hairline">
            <DataTable
              columns={COLUMNS}
              data={rows}
              label="Languages in the simulated area"
              getRowId={(r) => r.code}
              searchable
              searchPlaceholder="Filter languages"
              initialSort={[{ id: "estimate", desc: true }]}
              pageSize={8}
              loading={impactLoading}
              selectedRowId={selectedCode}
              empty={<EmptyState compact title="No language data for this area" />}
            />
          </div>
        )}
        <p className="text-xs leading-4 text-steel">
          &ldquo;Of needs&rdquo; is the language&apos;s share of everyone in the area with potential language-access needs. Census data measures spoken English ability, not reading ability.
        </p>
      </StepSection>
    </div>
  );
}
