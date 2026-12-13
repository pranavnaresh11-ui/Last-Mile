"use client";

import Link from "next/link";
import { ArrowRight, ExternalLink, RefreshCw, TriangleAlert } from "lucide-react";
import { DemoBadge } from "@/components/common/DemoBadge";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button, buttonVariants } from "@/components/ui/button";
import { useAlerts, useHealth } from "@/hooks/api";
import { describeError } from "@/lib/client/api";
import { modelLabel } from "@/lib/client/modelLabel";
import { routes } from "@/lib/routes";
import { formatEt } from "@/features/organization/logic";
import { UNBUILT_SERVICES, feedService, modelServices, sameModelForBothRoles, type FeedInput, type SettingsServerData } from "./logic";
import { FactList, ServiceCard, SettingRow, SettingsGroup, UnavailableRow } from "./parts";

export function ServicesSection() {
  const healthQ = useHealth();
  const alertsQ = useAlerts("live");

  const models = modelServices(healthQ.data, healthQ.isError);
  const sameModel = sameModelForBothRoles(healthQ.data);
  const feedInput: FeedInput = alertsQ.isPending
    ? { status: "pending" }
    : alertsQ.isError
      ? { status: "error", message: describeError(alertsQ.error) }
      : { status: "success", data: alertsQ.data };
  const feed = feedService(feedInput, formatEt);

  return (
    <div>
      <SettingsGroup
        id="srv-models"
        title="AI models (live server status)"
        description="Read directly from /api/health. Keys never leave the server; unconfigured roles are stated plainly."
      >
        {sameModel ? (
          <div className="my-3 flex items-start gap-2.5 rounded-lg border border-hazard/40 bg-hazard/10 p-3 text-xs leading-5 text-ink">
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-hazard" />
            <span>Both drafting and checking report the same model id. Separation is weaker than using two different model families.</span>
          </div>
        ) : null}
        {models.map((row) => (
          <ServiceCard key={row.id} row={row} />
        ))}
        {healthQ.data?.contentWarnings && healthQ.data.contentWarnings.length > 0 ? (
          <div className="py-3 text-xs text-hazard">
            <p className="font-medium">Content warnings reported by server:</p>
            <ul className="mt-1 list-disc pl-4">
              {healthQ.data.contentWarnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </div>
        ) : null}
        <div className="pt-3">
          <Button variant="outline" size="sm" onClick={() => void Promise.all([healthQ.refetch(), alertsQ.refetch()])}>
            <RefreshCw aria-hidden /> Recheck server status
          </Button>
        </div>
      </SettingsGroup>

      <SettingsGroup id="srv-feeds" title="Emergency feeds">
        <ServiceCard row={feed} />
      </SettingsGroup>

      <SettingsGroup id="srv-unbuilt" title="Not connected in this build" description="Last Mile prepares checked drafts for a human alert originator. None of these external channels exist here.">
        {UNBUILT_SERVICES.map((u) => (
          <UnavailableRow key={u.id} name={u.name} reason={u.reason} />
        ))}
      </SettingsGroup>
    </div>
  );
}

export function DataSourcesSection({ server }: { server: SettingsServerData }) {
  return (
    <div>
      <SettingsGroup id="data-census" title="Census language estimates" description="Used for geospatial population estimates and 90% margins of error. No AI is used in population math.">
        {server.census ? (
          <div className="py-3">
            <FactList
              facts={[
                { label: "Data vintage", value: server.census.dataVintage },
                { label: "Census table", value: server.census.tableUsed, mono: true },
                {
                  label: "Tract coverage",
                  value:
                    server.census.tractStates.length > 0
                      ? server.census.tractStates.map((s) => `${s.name}${s.tractCount ? ` (${s.tractCount.toLocaleString()} tracts)` : ""}`).join(", ")
                      : "None loaded",
                },
                {
                  label: "County fallback",
                  value: server.census.countyUnits ? `${server.census.countyUnits.toLocaleString()} nationwide counties` : "Not loaded",
                },
                ...(server.census.builtAt ? [{ label: "Built at", value: formatEt(server.census.builtAt) ?? server.census.builtAt, mono: true }] : []),
              ]}
            />
            {server.census.sources.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-3 text-xs">
                {server.census.sources.map((s) => (
                  <a key={s.key} href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-steel hover:text-ink">
                    {s.key} <ExternalLink aria-hidden className="size-3" />
                  </a>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <UnavailableRow name="Census metadata" label="Not found" reason="data/census/meta.json could not be read on this server." />
        )}
      </SettingsGroup>

      <SettingsGroup id="data-fcc" title="Official FCC multilingual templates" description="Used as the answer key for Vietnamese tests and as the baseline for the June 2028 template gap.">
        {server.fcc ? (
          <div className="py-3">
            <FactList
              facts={[
                { label: "Languages", value: `${server.fcc.languageCount}`, mono: true },
                { label: "Alert types", value: `${server.fcc.alertTypeCount}`, mono: true },
                { label: "Usable templates", value: `${server.fcc.usableTemplates} of ${server.fcc.totalTemplates}`, mono: true },
                { label: "Retrieved", value: formatEt(server.fcc.retrievedAt) ?? server.fcc.retrievedAt, mono: true },
                {
                  label: "Source",
                  value: (
                    <a href={server.fcc.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline decoration-hairline underline-offset-2 hover:decoration-steel">
                      Official FCC workbook <ExternalLink aria-hidden className="size-3" />
                    </a>
                  ),
                },
              ]}
            />
          </div>
        ) : (
          <UnavailableRow name="FCC template summary" label="Not found" reason="data/fcc/summary.json could not be read on this server." />
        )}
      </SettingsGroup>

      <SettingsGroup id="data-demo" title="Hurricane Ida historical replay" badge={<DemoBadge size="xs" />}>
        {server.demoAlert ? (
          <div className="py-3">
            <FactList
              facts={[
                { label: "Archived warning", value: `${server.demoAlert.event} · ${server.demoAlert.areaDesc}` },
                { label: "Issuing office", value: server.demoAlert.senderName },
                { label: "Original timestamp", value: formatEt(server.demoAlert.sent) ?? server.demoAlert.sent, mono: true },
                { label: "Precomputed drafts", value: server.demoDrafts === null ? "Not found" : `${server.demoDrafts} files on server`, mono: true },
              ]}
            />
          </div>
        ) : (
          <UnavailableRow name="Demo snapshot" label="Not found" reason="data/demo/alert.json could not be read on this server." />
        )}
      </SettingsGroup>

      <SettingsGroup id="data-metrics" title="Seeded-error test lab">
        {server.metrics ? (
          <div className="py-3">
            <FactList
              facts={[
                { label: "Measured languages", value: server.metrics.languages.join(", "), mono: true },
                { label: "Generator", value: modelLabel(server.metrics.generator) ?? server.metrics.generator ?? "Not recorded" },
                { label: "Verifier", value: modelLabel(server.metrics.verifier) ?? server.metrics.verifier ?? "Not recorded" },
                { label: "Run time", value: formatEt(server.metrics.runAt) ?? server.metrics.runAt, mono: true },
                { label: "Commit", value: server.metrics.gitSha.slice(0, 8), mono: true },
              ]}
            />
            <div className="mt-3">
              <Link href={routes.analytics()} className={buttonVariants({ variant: "outline", size: "sm" })}>
                Open Analytics & Testing <ArrowRight aria-hidden />
              </Link>
            </div>
          </div>
        ) : (
          <div className="py-3">
            <SettingRow label="Test metrics" description={server.metricsProblem ?? "No measured test run has been saved yet."}>
              <StatusBadge status="not_checked">Not measured yet</StatusBadge>
            </SettingRow>
          </div>
        )}
      </SettingsGroup>
    </div>
  );
}

export function ApplicationSection({ server }: { server: SettingsServerData }) {
  const healthQ = useHealth();

  return (
    <div>
      <SettingsGroup id="app-build" title="Runtime details">
        <SettingRow label="Default start mode" description="Configured via NEXT_PUBLIC_DEFAULT_MODE.">
          <span className="mono text-xs text-ink">{server.defaultMode}</span>
        </SettingRow>
        <SettingRow label="API contract version" description="Shared schema version between engine and UI.">
          <span className="mono text-xs text-ink">{healthQ.data ? `v${healthQ.data.contractVersion}` : "Checking..."}</span>
        </SettingRow>
        <SettingRow label="Unbuilt capabilities" description="Everything planned for future phases is listed transparently without fake buttons.">
          <Link href={routes.planned()} className={buttonVariants({ variant: "outline", size: "sm" })}>
            View Planned <ArrowRight aria-hidden />
          </Link>
        </SettingRow>
      </SettingsGroup>

      <SettingsGroup id="app-shortcuts" title="Keyboard shortcuts">
        <SettingRow label="Global command search" description="Jump to incidents, languages, or screens from anywhere.">
          <kbd className="mono rounded border border-hairline bg-well px-1.5 py-0.5 text-xs text-ink">Ctrl / ⌘ K</kbd>
        </SettingRow>
      </SettingsGroup>
    </div>
  );
}
