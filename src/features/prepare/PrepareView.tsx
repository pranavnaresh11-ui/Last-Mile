"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, TriangleAlert } from "lucide-react";
import type { Geometry } from "@/contracts";
import { DataModeBadge } from "@/components/common/DataModeBadge";
import { ErrorState } from "@/components/common/ErrorState";
import { LimitationNote } from "@/components/common/LimitationNote";
import { StatusPill } from "@/components/common/StatusPill";
import { useCompose, useImpact, useLanguages } from "@/hooks/api";
import { ImpactPanel } from "@/features/alert/ImpactPanel";
import { isPlaceholderGate, shortHash } from "@/features/studio/logic";
import { CheckRows } from "@/features/verification/CheckRows";
import { useDataModeStore } from "@/stores/dataMode";
import { PREPARE_GAP_THRESHOLD, SAMPLE_ALERT_TYPES, SAMPLE_AREA, type SampleAlertTypeKey } from "./config";
import type { PrepareFill } from "@/features/library/logic";
import { addVertex, closePolygon, gapFlag, hasPlaceholders, sampleWarningText, type Vertex } from "./logic";

const DrawMap = dynamic(() => import("./DrawMap"), {
  ssr: false,
  loading: () => <div className="h-[340px] animate-pulse rounded-lg border border-border bg-card sm:h-[440px]" />,
});

const btn = "inline-flex h-8 items-center rounded-md border border-border px-3 text-sm hover:bg-accent disabled:opacity-50";

export function PrepareView({ templates, prefill = null }: { templates: Record<SampleAlertTypeKey, string | null>; prefill?: PrepareFill | null }) {
  const setMode = useDataModeStore((s) => s.setMode);
  useEffect(() => setMode("simulation", null), [setMode]);

  const [vertices, setVertices] = useState<Vertex[]>([]);
  const [geometry, setGeometry] = useState<Geometry | null>(null);
  const closed = geometry !== null;

  const add = useCallback((v: Vertex) => setVertices((vs) => addVertex(vs, v)), []);
  // Mirror of vertices for the map's double-click handler, which closes the shape with the latest points.
  const vRef = useRef<Vertex[]>([]);
  useEffect(() => {
    vRef.current = vertices;
  }, [vertices]);
  const close = useCallback(() => setGeometry(closePolygon(vRef.current)), []);
  const clear = () => {
    setVertices([]);
    setGeometry(null);
  };
  const useSample = () => {
    setVertices(SAMPLE_AREA);
    setGeometry(closePolygon(SAMPLE_AREA));
  };

  const impactReq = useMemo(() => (geometry ? { geometry, mode: "simulation" as const } : null), [geometry]);
  const impactQ = useImpact(impactReq);
  const flag = impactQ.data ? gapFlag(impactQ.data) : null;

  // Sample warning (spec 16.10)
  // A template opened from the preparedness library joins the sample list.
  const typeOptions: { key: string; label: string }[] =
    prefill && !SAMPLE_ALERT_TYPES.some((t) => t.key === prefill.key) ? [...SAMPLE_ALERT_TYPES, { key: prefill.key, label: prefill.title }] : [...SAMPLE_ALERT_TYPES];
  const templateFor = (k: string) => (prefill?.key === k ? prefill.text : (templates[k as SampleAlertTypeKey] ?? null));
  const [typeKey, setTypeKey] = useState<string>(prefill?.key ?? "flash_flood_warning");
  const [source, setSource] = useState(() => {
    const t = templateFor(prefill?.key ?? "flash_flood_warning");
    return t ? sampleWarningText(t) : "";
  });
  const pickType = (k: string) => {
    setTypeKey(k);
    const t = templateFor(k);
    setSource(t ? sampleWarningText(t) : "");
    compose.reset();
  };
  const langsQ = useLanguages();
  const [lang, setLang] = useState<string | null>(prefill?.lang ?? null);
  const languageCode = lang ?? langsQ.data?.languages[0]?.code ?? null;
  const compose = useCompose();
  const result = compose.data;
  const placeholder = result ? isPlaceholderGate(result.final) : false;

  const run = () => {
    if (!languageCode || !source.trim()) return;
    compose.mutate({ sourceText: source.trim(), mode: "simulation", languageCode, format: "wea360", translator: "llm" });
  };

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">Preparedness Mode</h1>
          <DataModeBadge mode="simulation" />
        </div>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Draw an area, see who may not be reached, and prepare checked messages before the next storm. Nothing here is a real warning.
        </p>
        <LimitationNote>For fast-onset alerts like tornadoes, prepare and check messages here before the event.</LimitationNote>
        <p className="text-sm">
          {prefill ? <>Opened from the preparedness library: {prefill.title}. </> : null}
          <Link href="/prepare/library" className="text-lm-accent underline underline-offset-2 hover:no-underline">
            Browse the preparedness library and drills
          </Link>
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <section aria-labelledby="draw-h" className="space-y-3">
          <h2 id="draw-h" className="text-base font-semibold">1. Draw an area</h2>
          <DrawMap vertices={vertices} closed={closed} onAdd={add} onClose={close} />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={btn} onClick={close} disabled={closed || vertices.length < 3}>
              Close shape
            </button>
            <button type="button" className={btn} onClick={() => setVertices((vs) => vs.slice(0, -1))} disabled={closed || vertices.length === 0}>
              Undo last point
            </button>
            <button type="button" className={btn} onClick={clear} disabled={vertices.length === 0}>
              Clear
            </button>
            <button type="button" className={btn} onClick={useSample}>
              Use a sample area (part of Queens)
            </button>
            <span className="text-xs text-muted-foreground" aria-live="polite">
              {closed ? `Shape closed with ${vertices.length} corners.` : `${vertices.length} corner${vertices.length === 1 ? "" : "s"} placed${vertices.length < 3 ? " (at least 3 needed)" : ""}.`}
            </span>
          </div>
        </section>

        <section aria-labelledby="impact-h" className="space-y-3">
          <h2 id="impact-h" className="text-base font-semibold">2. Who this area may not reach</h2>
          {!geometry ? (
            <p className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">Close a shape (or use the sample area) to estimate who may not be reached.</p>
          ) : impactQ.isError ? (
            <ErrorState error={impactQ.error} title="The impact estimate could not be loaded" />
          ) : (
            <ImpactPanel impact={impactQ.data} />
          )}
          {flag ? (
            <p role="status" className="flex gap-2 rounded-lg border border-lm-warning/50 bg-lm-warning/10 p-3 text-sm">
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-lm-warning" />
              {flag}
            </p>
          ) : null}
          <p className="text-xs text-muted-foreground">
            The gap flag appears when the largest language with no FCC template has more than {PREPARE_GAP_THRESHOLD.toLocaleString()} people in the area.
          </p>
        </section>
      </div>

      <section aria-labelledby="sample-h" className="space-y-3 rounded-lg border border-border bg-card p-4">
        <h2 id="sample-h" className="text-base font-semibold">3. Prepare a checked message</h2>
        <div className="flex flex-wrap gap-4">
          <label className="space-y-1 text-sm">
            <span className="block">Sample warning</span>
            <select value={typeKey} onChange={(e) => pickType(e.target.value)} className="h-9 rounded-md border border-border bg-background px-2 text-sm">
              {typeOptions.map((t) => (
                <option key={t.key} value={t.key} disabled={!templateFor(t.key)}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span className="block">Language</span>
            <select
              value={languageCode ?? ""}
              onChange={(e) => {
                setLang(e.target.value);
                compose.reset();
              }}
              disabled={!langsQ.data}
              className="h-9 rounded-md border border-border bg-background px-2 text-sm"
            >
              {(langsQ.data?.languages ?? []).map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name} ({l.nativeName})
                </option>
              ))}
            </select>
          </label>
        </div>
        {langsQ.isError ? <ErrorState error={langsQ.error} title="Supported languages could not be loaded" /> : null}
        <label className="block space-y-1 text-sm">
          <span className="block">English source (official FCC template text, location set to &ldquo;Drawn area&rdquo;)</span>
          <textarea
            value={source}
            onChange={(e) => {
              setSource(e.target.value);
              compose.reset();
            }}
            rows={4}
            maxLength={4000}
            className="w-full rounded-md border border-border bg-background p-2 text-sm"
          />
        </label>
        {hasPlaceholders(source) ? (
          <LimitationNote>Bracketed parts such as [SENDING AGENCY] and [TIME] are still placeholders. Replace them before you rely on the draft.</LimitationNote>
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={run}
            disabled={compose.isPending || !languageCode || !source.trim()}
            className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/85 disabled:opacity-60"
          >
            {compose.isPending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
            Compose and check
          </button>
          <span className="text-xs text-muted-foreground">Simulation drafts cannot be exported.</span>
        </div>
        {compose.isError ? (
          <>
            <ErrorState error={compose.error} title="The draft could not be prepared" />
            <p className="text-sm">
              To see a full checked draft, open the{" "}
              <Link href="/alerts/demo-ida-nyc-2021?mode=demo" className="font-medium text-lm-accent underline-offset-2 hover:underline">
                Hurricane Ida replay
              </Link>
              .
            </p>
          </>
        ) : null}
        {result && placeholder ? (
          <LimitationNote>Placeholder response: the server returned sample data, not a real check, so no draft or result is shown.</LimitationNote>
        ) : null}
        <div aria-live="polite">
        {result && !placeholder ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <StatusPill status={result.status} />
              <span className="tabular text-xs text-muted-foreground">Text hash {shortHash(result.final.textHash)}</span>
            </div>
            <p lang={languageCode ?? undefined} className="rounded-md border border-border bg-background p-3 text-sm whitespace-pre-wrap">
              {result.final.candidateText}
            </p>
            {result.note ? <LimitationNote>{result.note}</LimitationNote> : null}
            <CheckRows checks={result.final.checks} compact />
          </div>
        ) : null}
        </div>
      </section>
    </div>
  );
}
