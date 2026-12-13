"use client";

import Link from "next/link";
import { useState } from "react";
import { Ban, CheckCircle2, Copy, Download, ExternalLink, Loader2, ShieldAlert } from "lucide-react";
import type { ExportResult, Format } from "@/contracts";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { Panel, PanelBody, PanelHeader } from "@/components/common/Panel";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button, buttonVariants } from "@/components/ui/button";
import { useExport } from "@/hooks/api";
import { routes } from "@/lib/routes";
import { DEMO_CURRENT_USER_ID } from "@/demo";
import { logIncidentEvent } from "@/stores/incidentLog";
import { FORMAT_LABEL, gateWord, safeFilePart } from "./logic";
import { Callout, GateBadge, Hash, TabJump, downloadText } from "./parts";
import { exportReadiness } from "./review";
import type { IncidentData } from "./useIncidentData";

export function ExportsTab({ data, selected }: { data: IncidentData; selected: { languageCode: string; format: Format } | null }) {
  const [picked, setPicked] = useState<{ languageCode: string; format: Format } | null>(selected);
  const [lastExport, setLastExport] = useState<ExportResult | null>(null);
  const [copied, setCopied] = useState(false);
  const exp = useExport();

  const targets = data.snapshots.map((s) => ({ languageCode: s.languageCode, format: s.format }));
  const current = picked ?? selected ?? targets[0] ?? null;
  const snap = current ? data.snapshot(current.languageCode, current.format) : undefined;
  const ver = current ? data.version(current.languageCode, current.format) : undefined;
  const rev = current ? data.review(current.languageCode, current.format) : undefined;
  const tok = current ? data.token(current.languageCode, current.format) : null;

  if (!current || !snap || !ver || !rev) {
    return (
      <EmptyState title="No drafts ready for export">
        Only drafts that passed automated checks with a server-signed token and human approval for the exact text version can be exported.
      </EmptyState>
    );
  }

  const readiness = exportReadiness(rev, ver, gateWord(snap.gate.status));

  const runExport = () => {
    if (!tok) return;
    setLastExport(null);
    exp.mutate(
      {
        candidateText: snap.gate.candidateText,
        token: tok,
        channel: current.format,
        reviewer: { decision: "approved", note: rev.note || "Approved in Incident Command" },
      },
      {
        onSuccess: (res) => {
          setLastExport(res);
          logIncidentEvent({
            incidentId: data.id,
            kind: res.ok ? "export_prepared" : "export_blocked",
            origin: "server",
            languageCode: current.languageCode,
            format: current.format,
            textHash: snap.gate.textHash,
            actorId: DEMO_CURRENT_USER_ID,
            note: res.ok ? "Server verified token, hash, and alert status." : res.blockedReason ?? "Export refused by server.",
          });
        },
      },
    );
  };

  const copyBody = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts.
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[19rem_minmax(0,1fr)]">
      <Panel aria-labelledby="exp-list-h">
        <PanelHeader id="exp-list-h" title="Drafts" description={`${targets.length} in session`} />
        <PanelBody flush>
          <ul className="divide-y divide-hairline">
            {targets.map((t) => {
              const s = data.snapshot(t.languageCode, t.format);
              const r = exportReadiness(data.review(t.languageCode, t.format), data.version(t.languageCode, t.format), s ? gateWord(s.gate.status) : null);
              const active = t.languageCode === current.languageCode && t.format === current.format;
              return (
                <li key={`${t.languageCode}-${t.format}`}>
                  <button
                    type="button"
                    onClick={() => {
                      setPicked(t);
                      setLastExport(null);
                      exp.reset();
                    }}
                    className={`flex w-full items-start justify-between gap-2 px-4 py-3 text-left transition-colors hover:bg-well/60 ${active ? "bg-well" : ""}`}
                  >
                    <span className="min-w-0">
                      <span className="block text-[0.8125rem] font-medium text-ink">{data.languageName(t.languageCode)}</span>
                      <span className="block text-xs text-steel">{FORMAT_LABEL[t.format]}</span>
                    </span>
                    <StatusBadge status={r.kind === "ready" ? "pass" : r.kind === "needs_approval" ? "pending" : "blocked"} variant="inline">
                      {r.kind === "ready" ? "Ready" : r.kind === "needs_approval" ? "Needs review" : "Blocked"}
                    </StatusBadge>
                  </button>
                </li>
              );
            })}
          </ul>
        </PanelBody>
      </Panel>

      <Panel aria-labelledby="exp-detail-h">
        <PanelHeader
          id="exp-detail-h"
          title={`Export · ${data.languageName(current.languageCode)} (${FORMAT_LABEL[current.format]})`}
          badges={<GateBadge status={snap.gate.status} />}
          actions={
            <Link
              href={routes.translate(data.alert.id, { mode: data.mode, lang: current.languageCode, format: current.format })}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Open in workspace <ExternalLink aria-hidden className="size-3.5" />
            </Link>
          }
        />
        <PanelBody className="space-y-4">
          <p className="text-xs leading-5 text-steel">
            Last Mile never sends or transmits alerts. Export prepares an unofficial draft package for a human alert originator after server re-verification of the token, text hash, and live alert currency.
          </p>

          {readiness.kind === "ready" ? (
            <Callout tone="sage" icon={<CheckCircle2 />} title="Ready for server-checked export">
              <p>
                Passed automated checks, holds a signed token for <Hash value={snap.gate.textHash} />, and approved by a human reviewer.
              </p>
            </Callout>
          ) : (
            <Callout tone={readiness.kind === "needs_approval" ? "hazard" : "crimson"} icon={<Ban />} title="Export blocked">
              <p>{readiness.reason}</p>
              {readiness.kind === "needs_approval" ? (
                <div className="pt-1">
                  <TabJump tab="reviews" message={current}>
                    Go to Reviews tab
                  </TabJump>
                </div>
              ) : null}
            </Callout>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" disabled={readiness.kind !== "ready" || exp.isPending} onClick={runExport}>
              {exp.isPending ? <Loader2 aria-hidden className="animate-spin" /> : <Download aria-hidden />}
              Prepare checked export
            </Button>
          </div>

          {exp.isError ? <ErrorState error={exp.error} title="Export request failed" /> : null}

          {lastExport ? (
            lastExport.ok && lastExport.body ? (
              <div className="space-y-3 rounded-lg border border-hairline bg-well p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusBadge status="pass">Export package prepared</StatusBadge>
                  <div className="flex items-center gap-2">
                    <Button type="button" size="xs" variant="outline" onClick={() => void copyBody(lastExport.body!)}>
                      <Copy aria-hidden className="size-3" /> {copied ? "Copied" : "Copy"}
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() =>
                        downloadText(
                          `lastmile-${safeFilePart(data.id)}-${current.languageCode}-${current.format}.txt`,
                          lastExport.body!,
                          "text/plain;charset=utf-8",
                        )
                      }
                    >
                      <Download aria-hidden className="size-3" /> Download .txt
                    </Button>
                  </div>
                </div>
                <pre className="mono max-h-64 overflow-auto rounded-md border border-hairline bg-canvas p-3 text-xs leading-5 whitespace-pre-wrap text-ink">
                  {lastExport.body}
                </pre>
              </div>
            ) : (
              <Callout tone="crimson" icon={<ShieldAlert />} title="Server refused export">
                <p>{lastExport.blockedReason ?? "The server could not verify the token or alert currency."}</p>
              </Callout>
            )
          ) : null}
        </PanelBody>
      </Panel>
    </div>
  );
}
