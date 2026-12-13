"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useState } from "react";
import { MapPin, X } from "lucide-react";
import { formatCount } from "@/components/common/EstimateText";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { DetailList, DetailRow, Panel, PanelBody, PanelHeader } from "@/components/common/Panel";
import { Button, buttonVariants } from "@/components/ui/button";
import { percent } from "@/features/alert/labels";
import { routes } from "@/lib/routes";
import { ImpactSummary } from "./ImpactSummary";
import type { IncidentData } from "./useIncidentData";

const IncidentMap = dynamic(() => import("./IncidentMap"), {
  ssr: false,
  loading: () => <div className="h-[420px] animate-pulse rounded-xl border border-hairline bg-panel motion-reduce:animate-none sm:h-[560px]" />,
});

export function MapImpactTab({ data }: { data: IncidentData }) {
  const [selectedGeoid, setSelectedGeoid] = useState<string | null>(null);
  const { alert, units } = data;

  const selectedUnit = useMemo(() => {
    if (!selectedGeoid) return null;
    return units.data?.units.features.find((f) => String(f.properties.geoid) === selectedGeoid) ?? null;
  }, [selectedGeoid, units.data]);

  const topUnits = useMemo(() => {
    const feats = units.data?.units.features ?? [];
    return [...feats]
      .sort((a, b) => Number(b.properties.lepOtherThanSpanish ?? 0) - Number(a.properties.lepOtherThanSpanish ?? 0))
      .slice(0, 8);
  }, [units.data]);

  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-3">
          {alert.geometry ? (
            <IncidentMap
              polygon={alert.geometry}
              units={units.data?.units ?? null}
              selectedGeoid={selectedGeoid}
              onSelect={setSelectedGeoid}
            />
          ) : (
            <EmptyState
              icon={MapPin}
              title="No polygon geometry attached to this warning"
              action={
                <Link href={routes.map({ incident: alert.id, mode: data.mode })} className={buttonVariants({ variant: "outline", size: "sm" })}>
                  Open Intelligence Map
                </Link>
              }
            >
              This alert did not include a geographic polygon or resolvable zone boundary.
            </EmptyState>
          )}
          {units.isError ? <ErrorState error={units.error} title="Census tract boundaries could not be loaded" /> : null}
        </div>

        <div className="min-w-0 space-y-5">
          <ImpactSummary data={data} />

          {selectedUnit ? (
            <Panel aria-labelledby="selected-unit-h">
              <PanelHeader
                id="selected-unit-h"
                title={String(selectedUnit.properties.name ?? "Selected Census unit")}
                description={String(selectedUnit.properties.geoid ?? "").length <= 5 ? "County-level estimate (lower precision)" : "Census tract estimate"}
                actions={
                  <Button variant="ghost" size="icon-xs" onClick={() => setSelectedGeoid(null)} aria-label="Clear selected unit">
                    <X aria-hidden />
                  </Button>
                }
              />
              <PanelBody>
                <DetailList>
                  <DetailRow label="GEOID" mono>
                    {String(selectedUnit.properties.geoid ?? "—")}
                  </DetailRow>
                  <DetailRow label="Non-Spanish LEP" mono>
                    ≈ {formatCount(Math.round(Number(selectedUnit.properties.lepOtherThanSpanish ?? 0)))}
                  </DetailRow>
                  <DetailRow label="LEP share" mono>
                    {percent(Number(selectedUnit.properties.lepShare ?? 0)) ?? "—"}
                  </DetailRow>
                  <DetailRow label="Area in warning" mono>
                    {percent(Number(selectedUnit.properties.fraction ?? 0)) ?? "—"}
                  </DetailRow>
                </DetailList>
              </PanelBody>
            </Panel>
          ) : null}

          {topUnits.length > 0 ? (
            <Panel aria-labelledby="top-units-h">
              <PanelHeader id="top-units-h" title="Highest-need Census areas" description="Click an area to highlight it on the map" />
              <PanelBody flush>
                <ul className="divide-y divide-hairline">
                  {topUnits.map((f) => {
                    const geoid = String(f.properties.geoid ?? "");
                    const active = geoid === selectedGeoid;
                    return (
                      <li key={geoid}>
                        <button
                          type="button"
                          onClick={() => setSelectedGeoid(active ? null : geoid)}
                          className={`flex w-full items-center justify-between gap-3 px-4 py-2 text-left text-xs transition-colors hover:bg-well/60 ${active ? "bg-well text-ink" : "text-steel"}`}
                        >
                          <span className="min-w-0 truncate font-medium text-ink">{String(f.properties.name ?? geoid)}</span>
                          <span className="mono shrink-0 text-ink">≈ {formatCount(Math.round(Number(f.properties.lepOtherThanSpanish ?? 0)))}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </PanelBody>
            </Panel>
          ) : null}
        </div>
      </div>
    </div>
  );
}
