"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowUpRight, Languages, MapPinned, Maximize2, Minimize2, PanelRightClose, PanelRightOpen, Radio, TriangleAlert } from "lucide-react";
import { cn } from "cn";
import { DemoBadge } from "@/components/common/DemoBadge";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { LoadingLines } from "@/components/common/LoadingRows";
import { SearchInput } from "@/components/common/SearchInput";
import { SegmentedControl } from "@/components/common/SegmentedControl";
import { StatusBadge } from "@/components/common/StatusBadge";
import type { BasemapId } from "@/components/map/theme";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { absoluteTime, relativeTime } from "@/features/alerts/filter";
import { useAlert, useAlerts, useImpact, useImpactUnits } from "@/hooks/api";
import { DEMO_INCIDENT_ID, routes } from "@/lib/routes";
import { useDataModeStore } from "@/stores/dataMode";
import { useShellStore } from "@/stores/shell";
import { MAX_LIVE_POLYGONS, mapCandidates, useMessageStatuses, useWarningGeometries } from "./data";
import { Headline, ImpactSummary } from "./ImpactSummary";
import { LanguagePriorityTable, PinnedLanguage } from "./LanguagePriorityTable";
import { boundsOf, freshnessOf, isExpired, languageRows, searchMap, unitProps, type Bounds, type LanguageRow, type SearchHit, type Shading } from "./logic";
import type { MapLayerId, MapWarning } from "./MapCanvas";
import { UnitDetails } from "./UnitDetails";

const MapCanvas = dynamic(() => import("./MapCanvas"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 animate-pulse bg-panel/40" role="status" aria-label="Loading the map" />,
});

type TabId = "impact" | "languages" | "area";

const DESKTOP_QUERY = "(min-width: 1024px)";
function subscribeDesktop(cb: () => void) {
  const mq = window.matchMedia(DESKTOP_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

const PANEL_NARROW = 416;
const PANEL_WIDE = 820;

function incidentTitle(id: string, event: string): string {
  return id === DEMO_INCIDENT_ID ? "Hurricane Ida replay" : event;
}

/**
 * SCREEN 2, Intelligence Map: a full-viewport dark map of the selected warning over Census units, with a
 * synchronized impact panel. Everything shown is real: NWS polygons (/api/alerts), ACS estimates with
 * ranges (/api/impact, /api/impact/units) and stored gate results (/api/compose in demo mode).
 */
export function IntelligenceMapView({ incident, mode }: { incident: string | null; mode: "live" | "demo" }) {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const isDesktop = useSyncExternalStore(subscribeDesktop, () => window.matchMedia(DESKTOP_QUERY).matches, () => true);

  const [tab, setTab] = useState<TabId>("impact");
  const [selectedUnit, setSelectedUnit] = useState<string | null>(null);
  const [shading, setShading] = useState<Shading>("lep_share");
  const [layers, setLayers] = useState<ReadonlySet<MapLayerId>>(() => new Set<MapLayerId>(["warnings", "boundaries"]));
  const [basemap, setBasemap] = useState<BasemapId>("dark");
  const [panelOpen, setPanelOpen] = useState(true);
  const [panelWide, setPanelWide] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [focus, setFocus] = useState<{ bounds: Bounds; key: number } | null>(null);
  const [styleNote, setStyleNote] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [rootWidth, setRootWidth] = useState(1200);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setRootWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // "Fullscreen" covers the shell with the map; the browser's own fullscreen is requested too where it exists.
  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) setFullscreen(false);
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const toggleFullscreen = useCallback(() => {
    setFullscreen((on) => {
      if (on) {
        if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      } else {
        void document.documentElement.requestFullscreen?.().catch(() => {});
      }
      return !on;
    });
  }, []);

  /* ---------------------------------------------------------------- data */
  const alertsQ = useAlerts(mode);
  const candidates = useMemo(() => mapCandidates(alertsQ.data?.alerts, mode), [alertsQ.data, mode]);
  const selectedId = incident ?? (mode === "demo" ? DEMO_INCIDENT_ID : (candidates[0]?.id ?? null));
  const alertQ = useAlert(selectedId, mode);
  const alert = alertQ.data?.alert ?? null;
  const geometries = useWarningGeometries(mode === "live" ? candidates : [], mode);

  const impactReq = useMemo(() => (alert?.geometry ? { alertId: alert.id, mode } : null), [alert, mode]);
  const impactQ = useImpact(impactReq);
  const unitsQ = useImpactUnits(impactReq);
  const impact = impactQ.data;
  const units = unitsQ.data?.units ?? null;

  const supportedCodes = useMemo(() => (impact?.languages ?? []).filter((l) => l.supportedByLastMile).map((l) => l.code), [impact]);
  const statuses = useMessageStatuses(alert?.id ?? null, mode, supportedCodes);
  const rows = useMemo(() => (impact ? languageRows(impact, statuses) : []), [impact, statuses]);
  const supportedRows = useMemo(() => rows.filter((r) => r.supported), [rows]);

  const warnings = useMemo<MapWarning[]>(() => {
    const list = [...geometries.warnings];
    if (alert?.geometry && !list.some((w) => w.id === alert.id)) list.push({ id: alert.id, title: alert.event, geometry: alert.geometry });
    return list;
  }, [geometries.warnings, alert]);

  const feed = alertsQ.data ? { dataMode: alertsQ.data.dataMode, fetchedAt: alertsQ.data.fetchedAt, stale: alertsQ.data.stale } : null;
  const freshness = freshnessOf(alert, mode === "live" ? feed : null, now);
  const expired = alert ? alert.dataMode !== "demo" && isExpired(alert.expires, now) : false;

  /* ---------------------------------------------------------------- shell sync */
  const setDataMode = useDataModeStore((s) => s.setMode);
  const setCurrentIncident = useShellStore((s) => s.setCurrentIncident);
  useEffect(() => {
    if (alert) setDataMode(alert.dataMode, alert.sent);
    else if (alertsQ.data) setDataMode(alertsQ.data.dataMode, alertsQ.data.fetchedAt);
  }, [alert, alertsQ.data, setDataMode]);
  useEffect(() => {
    if (alert) setCurrentIncident({ id: alert.id, title: incidentTitle(alert.id, alert.event), area: alert.areaDesc, dataMode: alert.dataMode });
  }, [alert, setCurrentIncident]);

  /* ---------------------------------------------------------------- selection */
  const selectWarning = useCallback(
    (id: string) => {
      setSelectedUnit(null);
      setTab("impact");
      router.replace(routes.map({ incident: id, mode: id === DEMO_INCIDENT_ID ? "demo" : mode }), { scroll: false });
    },
    [router, mode],
  );
  const openIncident = useCallback((id: string) => router.push(routes.incident(id, { mode: id === DEMO_INCIDENT_ID ? "demo" : mode })), [router, mode]);
  const selectUnitFromMap = useCallback((geoid: string | null) => {
    setSelectedUnit(geoid);
    if (geoid) {
      setTab("area");
      setPanelOpen(true);
    }
  }, []);
  const selectUnitFromPanel = useCallback(
    (geoid: string | null) => {
      setSelectedUnit(geoid);
      if (!geoid) return;
      setTab("area");
      setPanelOpen(true);
      const f = units?.features.find((u) => String(u.properties.geoid) === geoid);
      const b = f ? boundsOf(f.geometry.coordinates) : null;
      if (b) setFocus((prev) => ({ bounds: b, key: (prev?.key ?? 0) + 1 }));
    },
    [units],
  );
  const hrefFor = useCallback((row: LanguageRow) => (alert && row.supported ? routes.translate(alert.id, { lang: row.code, format: "wea360", mode }) : null), [alert, mode]);

  /* ---------------------------------------------------------------- search */
  const unitList = useMemo(() => (units?.features ?? []).map(unitProps), [units]);
  const hits = useMemo(() => searchMap(query, { warnings: candidates, units: unitList, languages: rows }), [query, candidates, unitList, rows]);
  const pickHit = (hit: SearchHit) => {
    setQuery("");
    if (hit.kind === "warning") selectWarning(hit.id);
    else if (hit.kind === "unit") selectUnitFromPanel(hit.id);
    else {
      setTab("languages");
      setPanelOpen(true);
    }
  };

  /* ---------------------------------------------------------------- layout numbers */
  const panelWidth = panelWide ? Math.max(PANEL_NARROW, Math.min(PANEL_WIDE, rootWidth - 300)) : Math.min(PANEL_NARROW, rootWidth - 24);
  const rightInset = isDesktop && panelOpen ? panelWidth + 12 : 0;
  const title = alert ? alert.event : null;
  const liveCount = mode === "live" ? candidates.length : null;
  const zoneOnly = mode === "live" && alertsQ.data ? alertsQ.data.alerts.filter((a) => a.geometrySource !== "polygon").length : 0;

  const inspectorBody = !selectedId ? (
    alertsQ.isPending ? (
      <LoadingLines lines={5} className="p-4" />
    ) : alertsQ.isError ? (
      <div className="p-4">
        <ErrorState error={alertsQ.error} title="Live warnings could not be loaded" action={<button type="button" className="text-xs underline" onClick={() => alertsQ.refetch()}>Try again</button>} />
      </div>
    ) : (
      <EmptyState compact icon={Radio} title="No active warning polygons right now" action={<Link href={routes.map({ mode: "demo" })} className="text-xs text-signal underline underline-offset-4">Open the Hurricane Ida replay</Link>}>
        The National Weather Service feed has no active alert with its own polygon. Zone-based alerts are listed in Incident Command.
      </EmptyState>
    )
  ) : alertQ.isPending ? (
    <div className="space-y-4 p-4" aria-busy="true">
      <Skeleton className="h-5 w-2/3" />
      <Skeleton className="h-10 w-40" />
      <LoadingLines lines={5} />
    </div>
  ) : alertQ.isError || !alert ? (
    <div className="p-4">
      <ErrorState error={alertQ.error} title="This warning could not be loaded" action={<button type="button" className="text-xs underline" onClick={() => alertQ.refetch()}>Try again</button>} />
    </div>
  ) : (
    <>
      <div className="space-y-2.5 border-b border-hairline px-4 pt-3.5 pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <p className="eyebrow">Selected warning</p>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h2 className="text-[0.9375rem] leading-6 font-semibold text-ink">{alert.event}</h2>
              {alert.isEmergencyTag ? (
                <span className="inline-flex h-5 items-center gap-1 rounded-md border border-crimson/45 bg-glow px-1.5 text-[0.6875rem] font-semibold tracking-[0.04em] text-crimson">
                  <TriangleAlert aria-hidden className="size-3" />
                  EMERGENCY
                </span>
              ) : null}
              {alert.dataMode === "demo" ? <DemoBadge /> : null}
              {freshness.kind === "stale" ? <StatusBadge status="stale">Stale{freshness.age ? `: ${freshness.age} old` : ""}</StatusBadge> : null}
              {expired ? <StatusBadge status="stale">Expired</StatusBadge> : null}
            </div>
            <p className="text-xs leading-4 text-steel">{alert.areaDesc}</p>
          </div>
          <div className="hidden shrink-0 items-center gap-0.5 lg:flex">
            <button type="button" onClick={() => setPanelWide((w) => !w)} aria-pressed={panelWide} aria-label={panelWide ? "Narrow the panel" : "Expand the panel"} title={panelWide ? "Narrow the panel" : "Expand the panel"} className="flex size-7 items-center justify-center rounded-md text-steel hover:bg-well hover:text-ink">
              {panelWide ? <Minimize2 aria-hidden className="size-3.5" /> : <Maximize2 aria-hidden className="size-3.5" />}
            </button>
            <button type="button" onClick={() => setPanelOpen(false)} aria-label="Hide the panel" title="Hide the panel" className="flex size-7 items-center justify-center rounded-md text-steel hover:bg-well hover:text-ink">
              <PanelRightClose aria-hidden className="size-4" />
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href={routes.incident(alert.id, { mode })} className="inline-flex h-7 items-center gap-1 rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground hover:bg-primary/85">
            Open incident
            <ArrowUpRight aria-hidden className="size-3.5" />
          </Link>
          <span className="mono text-[0.6875rem] text-steel">
            Issued {absoluteTime(alert.effective ?? alert.sent)}
            {alert.dataMode !== "demo" && alert.expires ? ` · expires ${relativeTime(alert.expires, now)}` : ""}
          </span>
        </div>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as TabId)} className="min-h-0 flex-1 gap-0">
        <TabsList variant="line" className="h-9 w-full justify-start gap-4 border-b border-hairline px-4">
          <TabsTrigger value="impact" className="flex-none px-0 text-[0.8125rem]">Impact</TabsTrigger>
          <TabsTrigger value="languages" className="flex-none px-0 text-[0.8125rem]">
            Languages
            {rows.length > 0 ? <span className="mono text-[0.6875rem] text-steel">{rows.length}</span> : null}
          </TabsTrigger>
          <TabsTrigger value="area" className="flex-none px-0 text-[0.8125rem]">Census area</TabsTrigger>
        </TabsList>

        <TabsContent value="impact" className="min-h-0 overflow-y-auto p-4 lg:flex-1">
          <ImpactSummary alert={alert} impact={impact} impactError={impactQ.isError ? impactQ.error : null} impactRequested={impactReq !== null} rows={rows} hrefFor={hrefFor} freshness={freshness} expired={expired} onSeeAllLanguages={() => setTab("languages")} showHeadline={isDesktop} />
        </TabsContent>

        <TabsContent value="languages" className="min-h-0 overflow-y-auto lg:flex-1">
          {impactReq === null ? (
            <p className="p-4 text-[0.8125rem] text-steel">This alert has no map area, so languages cannot be estimated.</p>
          ) : impactQ.isError ? (
            <div className="p-4">
              <ErrorState error={impactQ.error} title="Languages could not be loaded" />
            </div>
          ) : (
            <>
              {supportedRows.length > 0 ? (
                <section aria-labelledby="pinned-h" className="space-y-2 border-b border-hairline p-4">
                  <h3 id="pinned-h" className="eyebrow">
                    Drafting available in Last Mile
                  </h3>
                  <ul className="grid gap-2 @2xl:grid-cols-2">
                    {supportedRows.map((r) => (
                      <PinnedLanguage key={r.code} row={r} href={hrefFor(r) ?? routes.translateIndex()} />
                    ))}
                  </ul>
                  {alert.id === DEMO_INCIDENT_ID ? (
                    <p className="text-xs leading-4 text-steel">Results are the stored gate runs for this replay, read from the server. A pass means the automated checks passed, nothing more.</p>
                  ) : null}
                </section>
              ) : null}
              <LanguagePriorityTable rows={rows} loading={impactQ.isPending} hrefFor={hrefFor} areaLabel={alert.event} />
              <p className="border-t border-hairline px-4 py-3 text-xs leading-4 text-steel">
                People 5 and older who speak English less than &ldquo;very well&rdquo;, by language spoken at home: the only count per language in this Census table, so total speakers are not shown. Share is of everyone in the area with potential language-access needs. Uncertainty is the 90% margin of error as a share of the estimate.
              </p>
            </>
          )}
        </TabsContent>

        <TabsContent value="area" className="min-h-0 overflow-y-auto p-4 lg:flex-1">
          <UnitDetails units={units} unitsLoading={impactReq !== null && unitsQ.isPending} unitsError={unitsQ.isError ? unitsQ.error : null} selectedId={selectedUnit} mode={mode} onSelect={selectUnitFromPanel} />
        </TabsContent>
      </Tabs>
    </>
  );

  return (
    <div ref={rootRef} data-testid="intel-map" className={cn("relative flex flex-col bg-canvas lg:h-full lg:min-h-[34rem]", fullscreen && "fixed inset-0 z-[40] lg:min-h-0")}>
      {/* Header card: the page title, the data source and search. */}
      <div className="border-b border-hairline bg-panel p-3 lg:absolute lg:top-3 lg:left-3 lg:z-map lg:w-[21rem] lg:rounded-xl lg:border lg:bg-panel/95 lg:shadow-float lg:backdrop-blur-sm">
        <div className="flex items-center justify-between gap-2">
          <h1 className="flex items-center gap-2 text-sm leading-5 font-semibold whitespace-nowrap text-ink">
            <MapPinned aria-hidden className="size-4 text-steel" />
            Intelligence map
          </h1>
          {mode === "demo" ? <DemoBadge /> : freshness.kind === "stale" ? <StatusBadge status="stale">Stale data</StatusBadge> : <StatusBadge status="live">Live data</StatusBadge>}
        </div>
        <div className="mt-2.5 flex flex-col gap-2">
          <SegmentedControl
            label="Data source"
            value={mode}
            onChange={(m) => router.replace(routes.map({ mode: m }), { scroll: false })}
            options={[
              { value: "demo", label: "Ida replay" },
              { value: "live", label: "Live warnings", count: liveCount ?? undefined },
            ]}
            className="w-full [&>button]:flex-1 [&>button]:justify-center"
          />
          <div className="relative">
            <SearchInput value={query} onChange={setQuery} label="Search warnings, Census tracts and languages" placeholder="Search warnings, tracts, languages" />
            {query.trim().length >= 2 ? (
              <ul aria-label="Search results" className="absolute inset-x-0 top-full z-sticky mt-1 max-h-72 overflow-y-auto rounded-lg border border-hairline bg-panel p-1 shadow-float">
                {hits.length === 0 ? (
                  <li className="px-2 py-2 text-xs text-steel">Nothing on the map matches &ldquo;{query.trim()}&rdquo;.</li>
                ) : (
                  hits.map((h) => (
                    <li key={`${h.kind}-${h.id}`}>
                      <button type="button" onClick={() => pickHit(h)} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-well">
                        {h.kind === "warning" ? <TriangleAlert aria-hidden className="size-3.5 shrink-0 text-crimson" /> : h.kind === "language" ? <Languages aria-hidden className="size-3.5 shrink-0 text-steel" /> : <MapPinned aria-hidden className="size-3.5 shrink-0 text-steel" />}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-medium text-ink">{h.title}</span>
                          <span className="block truncate text-[0.6875rem] text-steel">{h.detail}</span>
                        </span>
                        <span className="eyebrow shrink-0 text-[0.6875rem]">{h.kind === "unit" ? "Census" : h.kind}</span>
                      </button>
                    </li>
                  ))
                )}
              </ul>
            ) : null}
          </div>
        </div>
        {mode === "live" ? (
          <div className="mt-2.5 border-t border-hairline pt-2">
            <p className="eyebrow mb-1 flex items-center justify-between">
              <span>Active warning polygons</span>
              {alertsQ.data ? <span className="mono normal-case">{absoluteTime(alertsQ.data.fetchedAt)}</span> : null}
            </p>
            {alertsQ.isPending ? (
              <LoadingLines lines={3} className="py-1" />
            ) : alertsQ.isError ? (
              <p className="text-xs text-crimson">The live feed could not be loaded.</p>
            ) : candidates.length === 0 ? (
              <p className="text-xs leading-4 text-steel">None right now.</p>
            ) : (
              <ul className="-mx-1 max-h-40 space-y-px overflow-y-auto lg:max-h-56">
                {candidates.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => selectWarning(c.id)} aria-current={c.id === selectedId ? "true" : undefined} className={cn("flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left outline-offset-[-2px] hover:bg-well", c.id === selectedId && "bg-well shadow-[inset_2px_0_0_var(--lm-signal)]")}>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-medium text-ink">{c.event}</span>
                        <span className="block truncate text-[0.6875rem] text-steel">{c.areaDesc}</span>
                      </span>
                      <span className="mono shrink-0 pt-0.5 text-[0.6875rem] text-steel">{c.severity}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {zoneOnly > 0 ? (
              <p className="mt-1.5 text-[0.6875rem] leading-4 text-steel">
                {zoneOnly} more active alerts are zone-based (no polygon in the feed){candidates.length >= MAX_LIVE_POLYGONS ? `; the ${MAX_LIVE_POLYGONS} most severe polygons are drawn` : ""}.{" "}
                <Link href={routes.incidents({ mode: "live" })} className="underline underline-offset-2 hover:text-ink">
                  See all in Incident Command
                </Link>
              </p>
            ) : null}
          </div>
        ) : (
          <p className="mt-2 text-[0.6875rem] leading-4 text-steel">Historical replay: a real archived National Weather Service warning from September 1, 2021. Not a current alert.</p>
        )}
        {styleNote ? <p className="mt-1.5 text-[0.6875rem] leading-4 text-hazard">{styleNote}</p> : null}
      </div>

      {/* Phones: the headline number sits above the map, before any scrolling. */}
      {!isDesktop && alert && impactReq ? (
        <div className="border-b border-hairline bg-panel px-4 py-3">
          <p className="eyebrow mb-1">{alert.event}: who it may not reach</p>
          {impactQ.isError ? <p className="text-xs text-crimson">The impact estimate could not be loaded.</p> : <Headline impact={impact} compact />}
        </div>
      ) : null}

      <div className="relative h-[21rem] shrink-0 lg:absolute lg:inset-0 lg:h-auto">
        <MapCanvas
          className="absolute inset-0"
          warnings={warnings}
          selectedWarningId={alert?.id ?? null}
          units={units}
          selectedUnitId={selectedUnit}
          shading={shading}
          onShadingChange={setShading}
          layers={layers}
          onLayerToggle={(id, on) =>
            setLayers((prev) => {
              const next = new Set(prev);
              if (on) next.add(id);
              else next.delete(id);
              return next;
            })
          }
          basemap={basemap}
          onBasemapChange={setBasemap}
          onSelectUnit={selectUnitFromMap}
          onSelectWarning={selectWarning}
          onOpenIncident={openIncident}
          focus={focus}
          rightInset={rightInset}
          topInset={isDesktop ? 360 : 0}
          fullscreen={fullscreen}
          onToggleFullscreen={toggleFullscreen}
          roomy={isDesktop}
          onStyleNote={setStyleNote}
        />
      </div>

      {/* Inspector: docked right on desktop, in the page flow under the map on phones. */}
      {isDesktop && !panelOpen ? (
        <button
          type="button"
          onClick={() => setPanelOpen(true)}
          className="absolute right-3 bottom-9 z-map flex max-w-xs items-center gap-2 rounded-lg border border-hairline bg-panel/95 py-1.5 pr-2.5 pl-2 text-left text-xs text-ink shadow-float backdrop-blur-sm hover:bg-well"
        >
          <PanelRightOpen aria-hidden className="size-4 shrink-0 text-steel" />
          <span className="min-w-0">
            <span className="block truncate font-medium">{title ?? "Show the impact panel"}</span>
            {impact && impact.level !== "none" ? <span className="mono block text-[0.6875rem] text-steel">≈ {new Intl.NumberFormat("en-US").format(Math.round(impact.totals.lepOtherThanSpanish.estimate))} people (estimate)</span> : null}
          </span>
        </button>
      ) : null}
      <aside
        aria-label="Impact panel"
        hidden={isDesktop && !panelOpen}
        style={isDesktop ? { width: panelWidth } : undefined}
        className="@container flex min-w-0 flex-col bg-panel transition-[width] duration-base ease-lm lg:absolute lg:top-3 lg:right-3 lg:bottom-3 lg:z-map lg:overflow-hidden lg:rounded-xl lg:border lg:border-hairline lg:bg-panel/95 lg:shadow-float lg:backdrop-blur-sm"
      >
        {inspectorBody}
      </aside>
    </div>
  );
}
