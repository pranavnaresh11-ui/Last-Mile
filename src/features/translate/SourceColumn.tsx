"use client";

import { ChevronRight, ExternalLink } from "lucide-react";
import type { AlertDetail, GateResult } from "@/contracts";
import { DemoBadge } from "@/components/common/DemoBadge";
import { Panel, PanelBody, PanelHeader } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { cn } from "cn";
import { formatEt, groupGate, humanizeKey, type GateGroup, type GateGroupKey } from "./logic";

const ORIGIN_LABEL: Record<AlertDetail["sourceTextOrigin"], string> = {
  CMAMlongtext: "NWS phone-alert text (360 characters)",
  CMAMtext: "NWS phone-alert text (90 characters)",
  "headline+instruction": "NWS headline and instruction",
  "headline+description": "NWS headline and description",
  demo: "Archived NWS warning text",
};

function FactLine({ label, group, children }: { label: string; group?: GateGroup; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[5.25rem_minmax(0,1fr)] gap-x-3 px-4 py-2 text-[0.8125rem] leading-5">
      <dt className="text-steel">{label}</dt>
      <dd className="min-w-0 text-ink">
        {children}
        {group ? (
          <span className="mt-0.5 block">
            <StatusBadge status={group.status} variant="inline">
              {group.word}
            </StatusBadge>
          </span>
        ) : null}
      </dd>
    </div>
  );
}

/**
 * LEFT column: the original warning and the meaning the translation must keep.
 * The facts come from the server's fact reader (gate.sourceFacts); before the first check only the alert's
 * own fields are shown, and the panel says so. `gate` is passed only while it applies to the text on screen.
 */
export function SourceColumn({
  alert,
  sourceText,
  gate,
  factsFrom,
  demo,
  className,
}: {
  alert: Pick<AlertDetail, "event" | "areaDesc" | "senderName" | "sent" | "expires" | "sourceUrl" | "sourceTextOrigin" | "demoNote" | "headline" | "isEmergencyTag"> | null;
  /** The single English text the gate treats as the source. */
  sourceText: string;
  /** Result that applies to the current text (drives the per-fact status words), or null. */
  gate: GateResult | null;
  /** Any real result for this alert, used only for the extracted source facts (they do not depend on the draft). */
  factsFrom: GateResult | null;
  demo: boolean;
  className?: string;
}) {
  const facts = factsFrom?.sourceFacts ?? null;
  const groups = new Map<GateGroupKey, GateGroup>((gate ? groupGate(gate.checks) : []).map((g) => [g.key, g]));
  const mustPreserve = (gate ?? factsFrom)?.checks.find((c) => c.id === "must_preserve")?.detail as { kept?: unknown; missing?: unknown; skipped?: unknown } | undefined;
  const asKeys = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x : typeof (x as { itemId?: unknown })?.itemId === "string" ? (x as { itemId: string }).itemId : "")).filter(Boolean) : []);
  const kept = gate ? asKeys(mustPreserve?.kept) : [];
  const missing = gate ? asKeys(mustPreserve?.missing) : [];
  const required = gate ? [] : [...asKeys(mustPreserve?.kept), ...asKeys(mustPreserve?.missing)];

  return (
    <div className={cn("space-y-4", className)}>
      <Panel aria-labelledby="orig-h">
        <PanelHeader id="orig-h" title="Original warning" description={alert ? ORIGIN_LABEL[alert.sourceTextOrigin] : "English text pasted for this check"} />
        <PanelBody className="space-y-3">
          {sourceText ? (
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded text-sm text-ink transition-colors duration-150 ease-out hover:text-ink/80 motion-reduce:transition-none [&::-webkit-details-marker]:hidden">
                <ChevronRight aria-hidden className="size-3.5 text-steel transition-transform duration-150 ease-out group-open:rotate-90 motion-reduce:transition-none" />
                Show the full source text
              </summary>
              <p data-testid="source-text" className="mt-3 max-w-[65ch] text-sm leading-normal whitespace-pre-wrap text-ink">
                {sourceText}
              </p>
            </details>
          ) : (
            <p className="text-[0.8125rem] text-steel">No source text yet.</p>
          )}
          {alert ? (
            <dl className="space-y-1 border-t border-hairline pt-3 text-xs">
              <div className="flex justify-between gap-3">
                <dt className="text-steel">Sender</dt>
                <dd className="text-right text-ink">{alert.senderName}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-steel">Issued</dt>
                <dd className="mono text-right text-[0.6875rem] text-ink">{formatEt(alert.sent) || "Not stated"}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-steel">Expires</dt>
                <dd className="mono text-right text-[0.6875rem] text-ink">{formatEt(alert.expires) || "Not stated"}</dd>
              </div>
            </dl>
          ) : null}
          {alert?.demoNote ? <p className="text-xs leading-[1.125rem] text-steel">{alert.demoNote}</p> : null}
          {alert?.sourceUrl ? (
            <a href={alert.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded text-xs text-ink underline decoration-hairline underline-offset-[3px] hover:decoration-ink">
              View the National Weather Service source <ExternalLink aria-hidden className="size-3" />
            </a>
          ) : null}
        </PanelBody>
      </Panel>

      <Panel aria-labelledby="req-h">
        <PanelHeader id="req-h" title="Required meaning" description={facts ? "What the fact reader found in the original. The translation must keep all of it." : "The facts every translation of this warning must keep."} />
        <dl className="divide-y divide-hairline">
          <FactLine label="Hazard" group={groups.get("hazard")}>
            {facts?.hazard || alert?.event || <span className="text-steel">Listed after the first check</span>}
            {alert?.isEmergencyTag ? <span className="ml-1.5 text-xs text-steel">(emergency level)</span> : null}
          </FactLine>
          <FactLine label="Location" group={groups.get("location")}>
            {facts && facts.locations.length > 0 ? facts.locations.join("; ") : alert?.areaDesc || <span className="text-steel">Listed after the first check</span>}
          </FactLine>
          <FactLine label="Direction" group={groups.get("direction")}>
            {facts ? facts.directions.length > 0 ? facts.directions.join("; ") : <span className="text-steel">None in the original</span> : <span className="text-steel">Listed after the first check</span>}
          </FactLine>
          <FactLine label="Time" group={groups.get("time")}>
            {facts && facts.times.length > 0 ? facts.times.join("; ") : alert?.expires ? `Until ${formatEt(alert.expires)}` : <span className="text-steel">Listed after the first check</span>}
          </FactLine>
          <FactLine label="Negation" group={groups.get("negation")}>
            {facts ? (
              facts.actions.some((a) => a.negated) ? (
                `${facts.actions.filter((a) => a.negated).length} “do not” ${facts.actions.filter((a) => a.negated).length === 1 ? "instruction" : "instructions"}`
              ) : (
                <span className="text-steel">No “do not” in the original</span>
              )
            ) : (
              <span className="text-steel">Listed after the first check</span>
            )}
          </FactLine>
        </dl>
        <div className="border-t border-hairline px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-medium text-ink">Critical instructions</h3>
            {groups.get("instruction") ? (
              <StatusBadge status={groups.get("instruction")!.status} variant="inline">
                {groups.get("instruction")!.word}
              </StatusBadge>
            ) : null}
          </div>
          {facts && facts.actions.length > 0 ? (
            <ul className="mt-2 space-y-1.5" aria-label="Instructions in the original">
              {facts.actions.map((a, i) => (
                <li key={i} className="flex items-start gap-2 text-[0.8125rem] leading-5">
                  <span
                    className={cn(
                      "mt-px inline-flex h-[1.125rem] w-[3.375rem] shrink-0 items-center justify-center rounded-[4px] border text-[0.625rem] font-semibold tracking-[0.04em] uppercase",
                      a.negated ? "border-crimson/50 bg-glow text-crimson" : "border-hairline bg-well text-ink",
                    )}
                  >
                    {a.negated ? "Do not" : "Do"}
                  </span>
                  <span className="min-w-0 text-ink">
                    {a.verb}
                    {a.object ? ` ${a.object}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1.5 text-xs leading-[1.125rem] text-steel">
              {facts ? "The fact reader found no instruction in the original." : "The fact reader lists every instruction here after the first check. Until then, read them in the original above."}
            </p>
          )}
          {kept.length + missing.length + required.length > 0 ? (
            <div className="mt-3 border-t border-hairline pt-2.5">
              <h4 className="text-[0.6875rem] font-medium text-steel">Required for this alert type</h4>
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {missing.map((k) => (
                  <li key={k}>
                    <StatusBadge status="fail">Missing: {humanizeKey(k)}</StatusBadge>
                  </li>
                ))}
                {kept.map((k) => (
                  <li key={k}>
                    <StatusBadge status="pass">Kept: {humanizeKey(k)}</StatusBadge>
                  </li>
                ))}
                {required.map((k) => (
                  <li key={k} className="inline-flex h-5 items-center rounded-md border border-hairline bg-well px-1.5 text-[0.6875rem] text-ink">
                    {humanizeKey(k)}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </Panel>
    </div>
  );
}
