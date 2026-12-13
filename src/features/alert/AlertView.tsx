"use client";

import Link from "next/link";
import { useEffect, useMemo } from "react";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { ErrorState } from "@/components/common/ErrorState";
import { LimitationNote } from "@/components/common/LimitationNote";
import { Skeleton } from "@/components/ui/skeleton";
import { useAlert, useImpact, useImpactUnits } from "@/hooks/api";
import { usePageCrumb } from "@/hooks/usePageCrumb";
import { DEMO_INCIDENT_ID, routes } from "@/lib/routes";
import { useShellStore } from "@/stores/shell";
import { useDataModeStore } from "@/stores/dataMode";
import { useTimelineStore } from "@/stores/timeline";
import { IncidentTimeline } from "@/features/timeline/IncidentTimeline";
import { absoluteTime } from "@/features/alerts/filter";
import { ImpactPanel } from "./ImpactPanel";
import type { SupportBadge } from "@/core/metrics";
import { LanguageTable } from "./LanguageTable";
import { OverlapPanel } from "@/features/overlap/OverlapPanel";
import { SourceTextPanel } from "./SourceTextPanel";
import { AgeDisabilityPanel } from "@/features/impact-depth/AgeDisabilityPanel";
import { UncertaintyMap } from "@/features/impact-depth/UncertaintyMap";
import { useImpactDepth } from "@/features/impact-depth/useImpactDepth";
import { AlertSourceGuard } from "@/features/sourceguard/AlertSourceGuard";
import type { SourceGuardData } from "@/features/sourceguard/loadSourceGuard";

export function AlertView({ id, mode, support, sourceGuard }: { id: string; mode: "live" | "demo"; support: Record<string, SupportBadge>; sourceGuard?: SourceGuardData }) {
  const alertQ = useAlert(id, mode);
  const setMode = useDataModeStore((s) => s.setMode);
  const recordTimeline = useTimelineStore((s) => s.record);
  const alert = alertQ.data?.alert;
  const impactReq = useMemo(() => (alert && alert.impactAvailable !== "none" ? { alertId: alert.id, mode } : null), [alert, mode]);
  const impactQ = useImpact(impactReq);
  const unitsQ = useImpactUnits(impactReq);
  const depthQ = useImpactDepth(impactReq);

  const setCurrentIncident = useShellStore((s) => s.setCurrentIncident);
  const incidentTitle = alert ? (alert.id === DEMO_INCIDENT_ID ? "Hurricane Ida replay" : alert.event) : null;
  usePageCrumb(incidentTitle);

  useEffect(() => {
    if (!alert) return;
    setMode(alert.dataMode, alert.sent);
    // The sidebar's "current incident" follows the incident the person actually opened.
    setCurrentIncident({ id: alert.id, title: alert.id === DEMO_INCIDENT_ID ? "Hurricane Ida replay" : alert.event, area: alert.areaDesc, dataMode: alert.dataMode });
  }, [alert, setMode, setCurrentIncident]);

  useEffect(() => {
    if (!alert || !impactQ.data) return;
    const imp = impactQ.data;
    const est = imp.totals.lepOtherThanSpanish.estimate;
    const gapText =
      imp.templateGapShare !== null
        ? `${Math.floor(imp.templateGapShare * 1000) / 10}% lack an FCC template`
        : "template gap not applicable";
    recordTimeline({
      alertId: alert.id,
      kind: "impact",
      tone: "neutral",
      title: `Impact estimated (${imp.level} level)`,
      detail: `≈ ${est.toLocaleString()} estimated non-Spanish language-access needs; ${gapText} (${imp.unitsIntersected.toLocaleString()} units).`,
      dedupeKey: `impact:${alert.id}:${imp.mode}:${est}:${imp.level}`,
    });
  }, [alert, impactQ.data, recordTimeline]);

  const back = (
    <Link href={routes.incidents({ mode })} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft aria-hidden className="size-4" /> All alerts
    </Link>
  );

  if (alertQ.isPending) {
    return (
      <div className="space-y-4" aria-busy="true">
        {back}
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-[360px] w-full" />
      </div>
    );
  }
  if (alertQ.isError || !alert) {
    return (
      <div className="space-y-4">
        {back}
        <ErrorState error={alertQ.error} title="This alert could not be loaded" action={<button type="button" onClick={() => alertQ.refetch()} className="text-sm underline">Try again</button>} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {back}
      <header className="space-y-2">
        {alert.dataMode === "demo" ? (
          <span className="inline-flex h-5 items-center rounded border border-lm-demo/60 px-1.5 text-xs font-semibold tracking-wide text-lm-demo">DEMO DATA</span>
        ) : null}
        <h1 className="text-2xl font-semibold leading-tight">
          {alert.event}
          {alert.isEmergencyTag ? <span className="ml-2 align-middle text-sm font-semibold text-lm-severity">EMERGENCY</span> : null}
        </h1>
        <p className="text-sm text-muted-foreground">{alert.areaDesc}</p>
        <p className="text-xs text-muted-foreground">
          {alert.senderName} · sent {absoluteTime(alert.sent)}
          {alert.expires ? ` · expires ${absoluteTime(alert.expires)}` : ""} · {alert.severity} / {alert.urgency} / {alert.certainty}
          {" · "}
          <a href={alert.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 underline">
            Source <ExternalLink aria-hidden className="size-3" />
          </a>
        </p>
        {alert.demoNote ? <LimitationNote>{alert.demoNote}</LimitationNote> : null}
        {alertQ.data.warnings.map((w) => <LimitationNote key={w}>{w}</LimitationNote>)}
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-6">
          {alert.geometry ? (
            <UncertaintyMap polygon={alert.geometry} units={unitsQ.data?.units ?? null} depth={depthQ.data} depthError={depthQ.isError} />
          ) : (
            <LimitationNote>No map area is available for this alert.</LimitationNote>
          )}
          {unitsQ.isError ? <ErrorState error={unitsQ.error} title="Census tracts could not be loaded for the map" /> : null}
          <SourceTextPanel alert={alert} />
          {sourceGuard ? <AlertSourceGuard alert={alert} data={sourceGuard} /> : null}
        </div>
        <div className="space-y-6">
          {impactReq === null ? (
            <LimitationNote>Impact estimate not available for this area yet.</LimitationNote>
          ) : impactQ.isError ? (
            <ErrorState error={impactQ.error} title="The impact estimate could not be loaded" />
          ) : (
            <ImpactPanel impact={impactQ.data} countLabel={unitsQ.data?.countLabel} />
          )}
          {impactReq !== null ? <AgeDisabilityPanel depth={depthQ.data} error={depthQ.isError} /> : null}
        </div>
      </div>

      {impactQ.data && impactQ.data.languages.length > 0 ? (
        <LanguageTable languages={impactQ.data.languages} alertId={alert.id} mode={mode} support={support} />
      ) : null}

      <OverlapPanel id={alert.id} mode={mode} />

      <IncidentTimeline alertId={alert.id} />
    </div>
  );
}
