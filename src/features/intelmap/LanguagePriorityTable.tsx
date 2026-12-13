"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowUpRight, CircleCheck, Clock, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { formatCount } from "@/components/common/EstimateText";
import { SegmentedControl } from "@/components/common/SegmentedControl";
import { StatusBadge } from "@/components/common/StatusBadge";
import { DataTable, dataTableColumns } from "@/components/data/DataTable";
import { FLAG_TEXT, type LanguageFlag } from "@/features/alert/labels";
import { failedReasons, filterLanguageRows, formatsWith, relativeMoeLabel, sharePercent, summarizeStatus, type LanguageFilter, type LanguageRow } from "./logic";

const FLAG_ICON: Record<LanguageFlag, { Icon: typeof Clock; className: string }> = {
  phone_alerts: { Icon: CircleCheck, className: "text-steel" },
  fcc_template: { Icon: Clock, className: "text-steel" },
  no_template: { Icon: TriangleAlert, className: "text-hazard" },
};

/** Wider columns appear when the panel is expanded (container query on the inspector). */
const WIDE = "hidden @2xl:table-cell";

const col = dataTableColumns<LanguageRow>();

function buildColumns(hrefFor: (row: LanguageRow) => string | null) {
  return [
    col.accessor("name", {
      header: "Language",
      cell: (c) => {
        const row = c.row.original;
        const href = hrefFor(row);
        const { Icon, className } = FLAG_ICON[row.flag];
        return (
          <span className="block max-w-[11rem] min-w-[7.5rem] @2xl:max-w-[13rem]">
            {href ? (
              <Link href={href} onClick={(e) => e.stopPropagation()} className="font-medium text-ink underline decoration-steel/50 underline-offset-4 hover:decoration-signal">
                {row.name}
              </Link>
            ) : (
              <span className="font-medium">{row.name}</span>
            )}
            <span className={cn("mt-0.5 flex items-start gap-1 text-[0.6875rem] leading-4", row.flag === "no_template" ? "text-hazard" : "text-steel")}>
              <Icon aria-hidden className={cn("mt-px size-3 shrink-0", className)} />
              {FLAG_TEXT[row.flag]}
              {row.isGroup ? " · Census group" : ""}
            </span>
          </span>
        );
      },
    }),
    col.accessor("people", {
      header: "People (est.)",
      meta: { align: "right", mono: true },
      cell: (c) => (c.row.original.people < 100 ? "under 100" : `≈ ${formatCount(c.row.original.people)}`),
    }),
    col.accessor((r) => r.estimate.moe, {
      id: "range",
      header: "90% range",
      meta: { align: "right", mono: true, className: WIDE },
      cell: (c) => <span className="whitespace-nowrap">{`${formatCount(c.row.original.estimate.low)} to ${formatCount(c.row.original.estimate.high)}`}</span>,
    }),
    col.accessor((r) => r.shareOfAffected ?? -1, {
      id: "share",
      header: "Affected share",
      meta: { align: "right", mono: true, className: WIDE },
      cell: (c) => sharePercent(c.row.original.shareOfAffected),
    }),
    col.accessor((r) => r.relativeMoe ?? Number.MAX_SAFE_INTEGER, {
      id: "uncertainty",
      header: "Uncertainty",
      meta: { align: "right", className: WIDE },
      cell: (c) => {
        const row = c.row.original;
        return (
          <span className="inline-flex flex-col items-end">
            <span className="mono text-xs">{relativeMoeLabel(row.relativeMoe)}</span>
            {row.wideRange ? (
              <span className="inline-flex items-center gap-1 text-[0.6875rem] leading-4 text-hazard">
                <TriangleAlert aria-hidden className="size-3" />
                Wide range
              </span>
            ) : null}
          </span>
        );
      },
    }),
    col.accessor("priorityOrder", {
      id: "priority",
      header: "Priority",
      meta: { mono: true },
      cell: (c) => {
        const p = c.row.original.priority;
        return p === null ? <span title="Carried by phone alerts">–</span> : `#${p}`;
      },
    }),
    col.accessor("statusOrder", {
      id: "status",
      header: "Message status",
      cell: (c) => {
        const s = summarizeStatus(c.row.original.message);
        return (
          <StatusBadge status={s.status} variant="inline" className="max-w-[11rem] min-w-[6.5rem] items-start whitespace-normal [&>svg]:mt-px">
            {s.text}
          </StatusBadge>
        );
      },
    }),
  ];
}

const FILTERS: { value: LanguageFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "no_template", label: "No FCC template" },
  { value: "supported", label: "Drafting available" },
];

/** A language Last Mile can draft: pinned above the table with its real per-format gate results. */
export function PinnedLanguage({ row, href }: { row: LanguageRow; href: string }) {
  const summary = summarizeStatus(row.message);
  const passed = formatsWith(row.message, "passed");
  const failed = formatsWith(row.message, "failed");
  const human = formatsWith(row.message, "needs_human");
  const reasons = failedReasons(row.message);
  return (
    <li className="rounded-lg border border-hairline bg-well/40 p-3" data-testid={`pinned-${row.code}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
        <div className="min-w-0">
          <p className="text-[0.8125rem] font-medium text-ink">
            {row.name}
            {row.priority !== null ? <span className="mono ml-2 text-xs font-normal text-steel">priority #{row.priority}</span> : null}
          </p>
          <p className="tabular text-xs text-steel">
            {row.people < 100 ? `between ${formatCount(row.estimate.low)} and ${formatCount(row.estimate.high)} people` : `≈ ${formatCount(row.people)} people (range ${formatCount(row.estimate.low)} to ${formatCount(row.estimate.high)})`}
          </p>
        </div>
        <Link href={href} className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground hover:bg-primary/85">
          Open translation
          <ArrowUpRight aria-hidden className="size-3.5" />
        </Link>
      </div>
      <div className="mt-2 space-y-1 text-xs leading-5 text-steel">
        <StatusBadge status={summary.status} variant="inline">
          {summary.text}
        </StatusBadge>
        {passed.length > 0 ? <p>Passed: {passed.join(", ")}.</p> : null}
        {human.length > 0 ? <p>Needs human review: {human.join(", ")}.</p> : null}
        {failed.length > 0 ? (
          <p>
            Blocked: {failed.join(", ")}.
            {reasons.length > 0 ? ` Failed checks: ${reasons.slice(0, 2).join("; ")}${reasons.length > 2 ? `; and ${reasons.length - 2} more` : ""}.` : ""}
          </p>
        ) : null}
        {row.message.kind === "no_draft" ? <p>Nothing has been drafted for this warning yet.</p> : null}
      </div>
    </li>
  );
}

export function LanguagePriorityTable({
  rows,
  loading,
  hrefFor,
  areaLabel,
}: {
  rows: LanguageRow[];
  loading: boolean;
  /** The translation workspace for a row, or null when the language is not supported yet. */
  hrefFor: (row: LanguageRow) => string | null;
  areaLabel: string;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<LanguageFilter>("all");
  const columns = useMemo(() => buildColumns(hrefFor), [hrefFor]);
  const data = useMemo(() => filterLanguageRows(rows, filter), [rows, filter]);
  const counts = useMemo(() => ({ all: rows.length, no_template: filterLanguageRows(rows, "no_template").length, supported: filterLanguageRows(rows, "supported").length }), [rows]);

  return (
    <div className="min-w-0">
      <DataTable
        columns={columns}
        data={data}
        label={`Language priorities for ${areaLabel}`}
        getRowId={(r) => r.code}
        searchable
        searchPlaceholder="Filter languages"
        toolbar={<SegmentedControl label="Show languages" value={filter} onChange={setFilter} options={FILTERS.map((f) => ({ ...f, count: counts[f.value] }))} />}
        initialSort={[{ id: "people", desc: true }]}
        pageSize={12}
        loading={loading}
        onRowClick={(row) => {
          const href = hrefFor(row);
          if (href) router.push(href);
          else toast.info(`${row.name} is not supported yet`, { description: "Last Mile has no sourced word lists for this language, so it cannot draft or check a message in it." });
        }}
      />
    </div>
  );
}
