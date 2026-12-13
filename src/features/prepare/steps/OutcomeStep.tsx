"use client";

import { CircleCheck, CircleDashed, Download, Save } from "lucide-react";
import type { ImpactResult } from "@/contracts";
import { DemoBadge } from "@/components/common/DemoBadge";
import { estimateLabel } from "@/components/common/EstimateText";
import { Button } from "@/components/ui/button";
import { cn } from "cn";
import { hazardLabel, type StepKey } from "../config";
import { FORMAT_LABEL, SOURCE_SHORT, formatEt, isCurrent, topNoTemplateLanguage, type RunRecord, type ScenarioSummary } from "../logic";
import { DraftStatusBadge } from "./CheckResults";
import { SimulatedTag, StepSection } from "./parts";

interface Item {
  step: StepKey;
  label: string;
  done: boolean;
  detail: string;
  action: string;
}

export function OutcomeStep({
  scenario,
  impact,
  impactLoading,
  runs,
  canSave,
  onSave,
  onDownload,
  onGo,
}: {
  scenario: ScenarioSummary;
  impact: ImpactResult | undefined;
  impactLoading: boolean;
  runs: RunRecord[];
  canSave: boolean;
  onSave: () => void;
  onDownload: () => void;
  onGo: (step: StepKey) => void;
}) {
  const estimated = Boolean(impact && impact.level !== "none");
  const top = impact && estimated ? topNoTemplateLanguage(impact) : null;
  const checked = runs.filter((r) => isCurrent(r.status));
  const items: Item[] = [
    {
      step: "scenario",
      label: "Area drawn",
      done: scenario.closed,
      detail: scenario.closed ? `${scenario.corners} corners${impact && estimated ? `, ${impact.polygonAreaKm2.toFixed(1)} km²` : ""}. ${hazardLabel(scenario.hazard)} for ${scenario.areaName || "an unnamed area"}.` : "No closed shape yet.",
      action: "Open scenario",
    },
    {
      step: "impact",
      label: "Impact estimated",
      done: estimated,
      detail:
        impact && estimated
          ? `${estimateLabel(impact.totals.lepOtherThanSpanish)} people with potential language-access needs speak a language other than English or Spanish.`
          : impactLoading
            ? "Estimating."
            : scenario.closed
              ? "No estimate is available for this area."
              : "Needs a closed area.",
      action: "Open impact",
    },
    {
      step: "languages",
      label: "Largest language with no FCC template",
      done: Boolean(top),
      detail: top ? `${top.name}: ${estimateLabel(top.estimate)}.` : estimated ? "Every language listed for this area has an FCC template or phone-alert coverage." : "Needs an impact estimate.",
      action: "Open languages",
    },
    {
      step: "message",
      label: "Message drafts checked",
      done: checked.length > 0,
      detail: checked.length > 0 ? `${checked.length} ${checked.length === 1 ? "draft has" : "drafts have"} a current result (listed below).` : runs.length > 0 ? "There is draft text, but no current check result." : "No draft has been checked in this session.",
      action: "Open message",
    },
  ];

  return (
    <div className="space-y-6">
      <StepSection
        title={
          <span className="flex flex-wrap items-center gap-2">
            {scenario.name.trim() || "Untitled scenario"}
            <SimulatedTag />
          </span>
        }
        description="What this practice run produced. Everything here comes from this session: nothing is invented and nothing is sent."
      >
        <ol aria-label="Scenario steps" className="divide-y divide-hairline overflow-hidden rounded-lg border border-hairline">
          {items.map((it) => (
            <li key={it.step} className="flex items-start gap-2.5 px-3 py-2.5">
              {it.done ? <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-ink" /> : <CircleDashed aria-hidden className="mt-0.5 size-4 shrink-0 text-steel" />}
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-baseline gap-x-2 text-[0.8125rem]">
                  <span className="font-medium text-ink">{it.label}</span>
                  <span className={cn("text-xs font-semibold", it.done ? "text-ink" : "text-steel")}>{it.done ? "Done" : "Not yet"}</span>
                </p>
                <p className="tabular mt-0.5 text-xs leading-4 text-steel">{it.detail}</p>
              </div>
              <Button size="xs" variant="ghost" onClick={() => onGo(it.step)} aria-label={it.action}>
                Open
              </Button>
            </li>
          ))}
        </ol>
      </StepSection>

      <StepSection title="Drafts in this session" description="The latest text for each language and format, with the server's result for exactly that text.">
        {runs.length === 0 ? (
          <p className="rounded-lg border border-dashed border-hairline px-3 py-4 text-center text-[0.8125rem] text-steel">No drafts yet. Prepare one in the Message step.</p>
        ) : (
          <ul aria-label="Drafts in this session" className="divide-y divide-hairline overflow-hidden rounded-lg border border-hairline">
            {runs.map((r) => (
              <li key={r.key} data-run={r.key} className="space-y-1.5 px-3 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[0.8125rem] font-medium text-ink">
                    {r.languageName} · {FORMAT_LABEL[r.format]}
                  </p>
                  <DraftStatusBadge status={r.status} size="sm" />
                </div>
                <p className="flex flex-wrap items-center gap-1.5 text-xs leading-4 text-steel">
                  {r.basis === "example" ? <DemoBadge size="xs" /> : null}
                  <span>
                    {SOURCE_SHORT[r.kind]}
                    {r.edited ? ", edited by hand" : ""}
                    {r.basis === "example" ? " (not written for this scenario)" : ""}
                  </span>
                  {r.checkedAt ? <span className="mono text-[0.6875rem]">· checked {formatEt(r.checkedAt)}</span> : null}
                </p>
                {r.failed.length > 0 ? <p className="text-xs leading-4 text-steel">Failed: <span className="text-ink">{r.failed.join("; ")}</span>.</p> : null}
                {r.couldNotRun > 0 ? (
                  <p className="text-xs leading-4 text-steel">
                    {r.couldNotRun} {r.couldNotRun === 1 ? "check" : "checks"} could not run and {r.couldNotRun === 1 ? "is" : "are"} not counted as passed.
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </StepSection>

      <StepSection title="Keep a record" description="A plain-text brief with the estimates and the check outcomes. The message text is left out on purpose.">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={onDownload} disabled={!scenario.closed}>
            <Download aria-hidden />
            Download scenario brief
          </Button>
          <Button size="sm" variant="outline" onClick={onSave} disabled={!canSave}>
            <Save aria-hidden />
            Save scenario
          </Button>
        </div>
        <p className="text-xs leading-4 text-steel">
          Simulation drafts cannot be exported. The brief starts with a line saying it is a simulated scenario, and saved scenarios stay in this browser.
        </p>
      </StepSection>
    </div>
  );
}
