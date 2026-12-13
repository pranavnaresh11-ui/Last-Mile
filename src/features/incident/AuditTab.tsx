"use client";

import { Download } from "lucide-react";
import { DemoBadge } from "@/components/common/DemoBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { Panel, PanelBody, PanelHeader } from "@/components/common/Panel";
import { Button } from "@/components/ui/button";
import { auditCsv, describeEvent, formatET, safeFilePart } from "./logic";
import { Hash, SessionScopeNote, downloadText } from "./parts";
import type { IncidentData } from "./useIncidentData";

export function AuditTab({ data }: { data: IncidentData }) {
  const rows = [...data.events].reverse();

  const onDownload = () => {
    const csv = auditCsv(data.events);
    downloadText(`lastmile-audit-${safeFilePart(data.id)}.csv`, csv, "text/csv;charset=utf-8");
  };

  return (
    <div className="space-y-4">
      <SessionScopeNote />
      <Panel aria-labelledby="audit-tab-h">
        <PanelHeader
          id="audit-tab-h"
          title="Audit history"
          description={`${rows.length} recorded event${rows.length === 1 ? "" : "s"} in this browser session`}
          actions={
            <Button type="button" variant="outline" size="sm" disabled={rows.length === 0} onClick={onDownload}>
              <Download aria-hidden /> Export CSV
            </Button>
          }
        />
        <PanelBody flush>
          {rows.length === 0 ? (
            <EmptyState compact title="No audit entries yet">
              Server responses and human actions for this incident are recorded here with timestamps and text hashes.
            </EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-hairline text-[0.6875rem] uppercase tracking-wider text-steel">
                    <th className="px-4 py-2.5 font-medium">Time (ET)</th>
                    <th className="px-4 py-2.5 font-medium">Event</th>
                    <th className="px-4 py-2.5 font-medium">Actor / Source</th>
                    <th className="px-4 py-2.5 font-medium">Text hash</th>
                    <th className="px-4 py-2.5 font-medium">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {rows.map((e) => {
                    const view = describeEvent(e, data.ctx);
                    return (
                      <tr key={e.id} className="hover:bg-well/40">
                        <td className="mono px-4 py-2.5 whitespace-nowrap text-steel">{formatET(e.at, { seconds: true }) ?? e.at}</td>
                        <td className="px-4 py-2.5 font-medium text-ink">{view.title}</td>
                        <td className="px-4 py-2.5 text-steel">
                          <span className="inline-flex items-center gap-1.5">
                            <span>{view.actor ?? (e.origin === "server" ? "Last Mile server" : "Session")}</span>
                            {view.actorIsSample ? <DemoBadge size="xs" /> : null}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <Hash value={e.textHash} />
                        </td>
                        <td className="px-4 py-2.5 text-steel">{view.body ?? e.note ?? "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </PanelBody>
      </Panel>
    </div>
  );
}
