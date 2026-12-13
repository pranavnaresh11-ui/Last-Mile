"use client";

import { useState } from "react";
import { Check, Copy, Download, Loader2 } from "lucide-react";
import { COPY, type Format, type VerificationRecord } from "@/contracts";
import { ErrorState } from "@/components/common/ErrorState";
import { AckLink } from "@/features/ack/AckLink";
import { useAlertStatus, useExport } from "@/hooks/api";
import { currencyBanner, exportFilename, exportView, NOTE_MAX, type CurrencyTone } from "./logic";
import { MoreExports } from "@/features/exports/MoreExports";
import { OpenFlyerButton } from "@/features/flyer/OpenFlyerButton";
import { formatSummaryLabel, useTimelineStore } from "@/stores/timeline";

const TONE: Record<CurrencyTone, string> = {
  pass: "border-lm-pass/60 text-lm-pass",
  neutral: "border-border text-muted-foreground",
  warning: "border-lm-warning/60 text-lm-warning",
  severity: "border-lm-severity/60 text-lm-severity",
  simulation: "border-lm-simulation/60 text-lm-simulation",
};

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Review and relay pack (spec 16.5.4). The parent renders this only for an unedited, server-signed pass.
 * The server re-checks the token, rules and alert currency; this panel never decides that text is exportable.
 */
export function ExportPanel({
  alertId,
  languageCode,
  format,
  candidateText,
  token,
  demo,
  onRecord,
}: {
  alertId: string;
  languageCode: string;
  format: Format;
  candidateText: string;
  token: string;
  demo: boolean;
  /** Called with the server's verification record after a successful export (multi-agency review attaches it). */
  onRecord?: (record: VerificationRecord) => void;
}) {
  const exp = useExport();
  const [decision, setDecision] = useState<"approved" | "rejected" | null>(null);
  const [note, setNote] = useState("");
  const [ticks, setTicks] = useState<boolean[]>(() => COPY.reviewerChecklist.map(() => false));
  const [simulateCancel, setSimulateCancel] = useState(false);
  const [copied, setCopied] = useState(false);

  const prepare = () => {
    // The human decision is never pre-selected: no export request is sent until a person chooses one.
    if (!decision) return;
    setCopied(false);
    exp.mutate({
      candidateText,
      token,
      channel: format,
      reviewer: { decision, note: note.slice(0, NOTE_MAX) },
      demoSimulation: demo && simulateCancel ? "cancelled" : "none",
    }, { onSuccess: (r) => {
      if (r.ok && r.record) onRecord?.(r.record);
      const tag = formatSummaryLabel(languageCode, format);
      useTimelineStore.getState().record(
        r.ok
          ? {
              alertId,
              kind: "export_ok",
              tone: "pass",
              title: `Export prepared (${tag})`,
              detail: `Reviewer decision: ${decision}. Server re-checked token, hash, and alert currency.`,
            }
          : {
              alertId,
              kind: "export_blocked",
              tone: "fail",
              title: `Export blocked (${tag})`,
              detail: r.blockedReason ?? "Export was refused by the server.",
            },
      );
    } });
  };

  const view = exp.data ? exportView(exp.data) : null;
  // UpdateLock preview (13.2). Shown before export; the server re-checks it at export (13.3 step 6) and decides.
  const status = useAlertStatus(alertId, demo && simulateCancel ? "cancelled" : "none");
  const banner = exp.data ? currencyBanner(exp.data.currency) : status.data ? currencyBanner(status.data) : null;

  return (
    <section aria-labelledby="export-h" className="space-y-4 rounded-lg border border-border bg-card p-4">
      <div>
        <h2 id="export-h" className="text-base font-semibold">Review and export</h2>
        <p className="text-sm text-muted-foreground">{COPY.neverSends}</p>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Reviewer decision</legend>
        <div className="flex gap-4 text-sm">
          {(["approved", "rejected"] as const).map((d) => (
            <label key={d} className="inline-flex items-center gap-2">
              <input type="radio" name="decision" value={d} checked={decision === d} onChange={() => setDecision(d)} />
              {d === "approved" ? "Approve" : "Reject"}
            </label>
          ))}
        </div>
        <label className="block text-sm">
          <span className="font-medium">Note</span> <span className="text-muted-foreground">({note.length}/{NOTE_MAX})</span>
          <textarea
            value={note}
            maxLength={NOTE_MAX}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            className="mt-1 block w-full rounded-md border border-border bg-background p-2 text-sm"
          />
        </label>
      </fieldset>

      <fieldset className="space-y-1">
        <legend className="text-sm font-medium">Reviewer checklist (for the human reviewer; not sent anywhere)</legend>
        {COPY.reviewerChecklist.map((item, i) => (
          <label key={item} className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={ticks[i] ?? false}
              onChange={(e) => setTicks((t) => t.map((v, j) => (j === i ? e.target.checked : v)))}
            />
            {item}
          </label>
        ))}
      </fieldset>

      {demo ? (
        <label className="flex items-start gap-2 rounded-md border border-lm-simulation/50 p-2 text-sm">
          <input type="checkbox" className="mt-1" checked={simulateCancel} onChange={(e) => setSimulateCancel(e.target.checked)} />
          <span>
            Simulate NWS cancellation
            <span className="block text-xs text-lm-simulation">{COPY.simulatedLabel}</span>
          </span>
        </label>
      ) : null}

      <div aria-live="polite" data-testid="alert-currency">
        {banner ? (
          <p className={`rounded-md border p-2 text-sm ${TONE[banner.tone]}`}>
            <span className="font-medium">{banner.title}.</span> {banner.reason}
          </p>
        ) : status.isError ? (
          <p className="rounded-md border border-lm-warning/60 p-2 text-sm text-lm-warning">
            Alert status could not be checked here. Export will check it again on the server.
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">Checking whether the alert is still current…</p>
        )}
      </div>

      <button
        type="button"
        onClick={prepare}
        disabled={exp.isPending || !decision}
        className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60"
      >
        {exp.isPending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
        Prepare export
      </button>
      {!decision ? <p className="text-sm text-muted-foreground">Choose Approve or Reject above before preparing the export.</p> : null}

      {exp.isError ? <ErrorState error={exp.error} title="Export could not be prepared" /> : null}

      <div aria-live="polite">
        {view?.kind === "blocked" ? (
          <p role="alert" className="rounded-md border border-lm-severity/60 p-3 text-sm text-lm-severity">
            Export blocked: {view.reason}
          </p>
        ) : null}
        {view?.kind === "ready" && exp.data ? (
          <div className="space-y-2">
            <pre data-testid="export-body" className="max-h-96 overflow-auto rounded-md border border-border bg-background p-3 font-mono text-xs whitespace-pre-wrap">
              {view.body}
            </pre>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void navigator.clipboard.writeText(view.body).then(() => setCopied(true))}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-3 text-sm"
              >
                {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
                {copied ? "Copied" : "Copy"}
              </button>
              <button
                type="button"
                onClick={() => download(exportFilename(alertId, languageCode, format, "txt"), view.body, "text/plain;charset=utf-8")}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-3 text-sm"
              >
                <Download aria-hidden className="size-4" /> Download .txt
              </button>
              {exp.data.record ? (
                <button
                  type="button"
                  onClick={() =>
                    download(exportFilename(alertId, languageCode, format, "json"), JSON.stringify(exp.data!.record, null, 2), "application/json")
                  }
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-3 text-sm"
                >
                  <Download aria-hidden className="size-4" /> Download verification record (.json)
                </button>
              ) : null}
              {format === "flyer" ? <OpenFlyerButton result={exp.data} token={token} candidateText={candidateText} mode={demo ? "demo" : "live"} /> : null}
            </div>
            <MoreExports result={exp.data} candidateText={candidateText} mode={demo ? "demo" : "live"} />
            {exp.data.record ? <AckLink record={exp.data.record} /> : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
