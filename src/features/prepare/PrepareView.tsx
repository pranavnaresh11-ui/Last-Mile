"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { Download, RotateCcw } from "lucide-react";
import type { Format, Geometry } from "@/contracts";
import { PageBody, PageHeader } from "@/components/common/Page";
import { TopBarActions } from "@/components/shell/TopBarActions";
import { Button } from "@/components/ui/button";
import { useAlert, useCompose, useHealth, useImpact, useImpactUnits, useLanguages, useVerify } from "@/hooks/api";
import { modelLabel } from "@/lib/client/modelLabel";
import { DEMO_INCIDENT_ID } from "@/lib/routes";
import { useDataModeStore } from "@/stores/dataMode";
import { cn } from "cn";
import { DEFAULT_SCENARIO, HAZARDS, PRESET_AREAS, STEPS, type PresetArea, type StepKey } from "./config";
import {
  EMPTY_DRAFT,
  addVertex,
  briefFileName,
  closeBlocker,
  closePolygon,
  defaultDraftSource,
  draftKey,
  draftSources,
  draftStatus,
  draftsReducer,
  officialDraft,
  runRecords,
  scenarioBrief,
  scenarioSource,
  type DraftSourceKind,
  type ScenarioTemplates,
  type Vertex,
} from "./logic";
import { useScenarioStore, type SavedScenario } from "./scenarios";
import { ImpactStep } from "./steps/ImpactStep";
import { LanguagesStep } from "./steps/LanguagesStep";
import { MessageStep } from "./steps/MessageStep";
import { OutcomeStep } from "./steps/OutcomeStep";
import { ScenarioStep, type ScenarioFields } from "./steps/ScenarioStep";
import { SimulatedTag } from "./steps/parts";

const PrepareMap = dynamic(() => import("./PrepareMap"), {
  ssr: false,
  loading: () => <div className="h-[360px] animate-pulse rounded-xl border border-hairline bg-panel motion-reduce:animate-none lg:h-[540px]" />,
});

const PRECOMPUTED_FORMATS = new Set<Format>(["wea360", "wea90", "sms", "radio"]);

export function PrepareView({ templates }: { templates: ScenarioTemplates }) {
  const setMode = useDataModeStore((s) => s.setMode);
  useEffect(() => setMode("simulation", null), [setMode]);
  useEffect(() => {
    void useScenarioStore.persist.rehydrate();
  }, []);

  const [step, setStep] = useState<StepKey>("scenario");
  const [fields, setFields] = useState<ScenarioFields>({
    name: DEFAULT_SCENARIO.name,
    hazard: DEFAULT_SCENARIO.hazard,
    areaName: DEFAULT_SCENARIO.areaName,
    until: DEFAULT_SCENARIO.until,
  });
  const [vertices, setVertices] = useState<Vertex[]>([]);
  const [geometry, setGeometry] = useState<Geometry | null>(null);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [styleNote, setStyleNote] = useState<string | null>(null);
  const closed = geometry !== null;

  const vRef = useRef<Vertex[]>([]);
  useEffect(() => {
    vRef.current = vertices;
  }, [vertices]);

  const add = useCallback((v: Vertex) => {
    setActivePresetId(null);
    setVertices((vs) => addVertex(vs, v));
  }, []);

  const blocker = useMemo(() => closeBlocker(vertices), [vertices]);

  const close = useCallback(() => {
    const poly = closePolygon(vRef.current);
    if (poly) setGeometry(poly);
  }, []);

  const undo = useCallback(() => {
    setActivePresetId(null);
    setVertices((vs) => vs.slice(0, -1));
  }, []);

  const clear = useCallback(() => {
    setActivePresetId(null);
    setVertices([]);
    setGeometry(null);
  }, []);

  const pickPreset = useCallback((p: PresetArea) => {
    setActivePresetId(p.id);
    setVertices(p.vertices);
    setGeometry(closePolygon(p.vertices));
    setFields((f) => ({
      ...f,
      areaName: p.name,
      name: f.name === DEFAULT_SCENARIO.name || PRESET_AREAS.some((x) => x.name === f.name) ? p.name : f.name,
    }));
  }, []);

  const patchFields = useCallback((patch: Partial<ScenarioFields>) => {
    setFields((prev) => ({ ...prev, ...patch }));
  }, []);

  // Saved scenarios (localStorage only)
  const saved = useScenarioStore((s) => s.scenarios);
  const saveScenario = useScenarioStore((s) => s.save);
  const removeScenario = useScenarioStore((s) => s.remove);
  const canSave = closed && fields.name.trim().length > 0;
  const onSave = useCallback(() => {
    if (!canSave) return;
    saveScenario({
      name: fields.name.trim(),
      hazard: fields.hazard,
      areaName: fields.areaName,
      until: fields.until,
      vertices,
    });
  }, [canSave, fields, saveScenario, vertices]);

  const onLoadScenario = useCallback((s: SavedScenario) => {
    setFields({ name: s.name, hazard: s.hazard, areaName: s.areaName, until: s.until });
    setVertices(s.vertices);
    setGeometry(closePolygon(s.vertices));
    setActivePresetId(null);
  }, []);

  // Real Census impact & units for the drawn polygon
  const impactReq = useMemo(() => (geometry ? { geometry, mode: "simulation" as const } : null), [geometry]);
  const impactQ = useImpact(impactReq);
  const unitsQ = useImpactUnits(impactReq);

  // Real languages, health & Ida example source
  const langsQ = useLanguages();
  const healthQ = useHealth();
  const demoAlertQ = useAlert(DEMO_INCIDENT_ID, "demo");
  const demoAlertId = demoAlertQ.data?.alert.id ?? (demoAlertQ.isError ? null : DEMO_INCIDENT_ID);
  const exampleSource = demoAlertQ.data?.alert.sourceText.composeSource ?? null;

  const availableHazards = useMemo(() => new Set(HAZARDS.filter((h) => Boolean(templates[h.key]?.en)).map((h) => h.key)), [templates]);
  const slots = useMemo(() => ({ sender: DEFAULT_SCENARIO.sender, areaName: fields.areaName, until: fields.until }), [fields.areaName, fields.until]);
  const source = useMemo(() => scenarioSource(templates, fields.hazard, slots), [templates, fields.hazard, slots]);

  // Message drafting & verification state
  const [selectedLang, setSelectedLang] = useState<string | null>(null);
  const languageCode = selectedLang ?? langsQ.data?.languages[0]?.code ?? null;
  const language = useMemo(() => (langsQ.data?.languages ?? []).find((l) => l.code === languageCode) ?? null, [langsQ.data, languageCode]);
  const [format, setFormat] = useState<Format>("wea360");
  const [drafts, dispatch] = useReducer(draftsReducer, {});
  const [sourceChoice, setSourceChoice] = useState<DraftSourceKind | null>(null);
  const [resultSeq, setResultSeq] = useState(0);
  const [errorTitle, setErrorTitle] = useState("The draft could not be checked");

  const key = languageCode ? draftKey(languageCode, format) : "";
  const draft = (key && drafts[key]) || EMPTY_DRAFT;
  const status = useMemo(() => draftStatus(draft, source), [draft, source]);

  const officialText = useMemo(
    () => (languageCode ? officialDraft(templates, fields.hazard, languageCode, slots) : null),
    [templates, fields.hazard, languageCode, slots],
  );

  const liveGenerationEnabled = healthQ.isPending ? undefined : healthQ.isError ? null : Boolean(healthQ.data?.liveGenerationEnabled);
  const sources = useMemo(
    () =>
      draftSources({
        liveGenerationEnabled,
        generatorLabel: modelLabel(healthQ.data?.models?.generator) ?? null,
        languageName: language?.name ?? "this language",
        hasOfficialText: Boolean(officialText),
        hazard: fields.hazard,
        format,
        examplePrecomputed: PRECOMPUTED_FORMATS.has(format),
        demoAlertId,
      }),
    [liveGenerationEnabled, healthQ.data, language, officialText, fields.hazard, format, demoAlertId],
  );

  const sourceKind: DraftSourceKind = useMemo(() => {
    if (sourceChoice && sources.some((o) => o.kind === sourceChoice && o.available)) return sourceChoice;
    return defaultDraftSource(sources);
  }, [sourceChoice, sources]);

  const compose = useCompose();
  const verify = useVerify();
  const busy: "prepare" | "check" | null = compose.isPending ? "prepare" : verify.isPending ? "check" : null;
  const activeError = compose.error ?? verify.error ?? null;

  const onPrepare = useCallback(() => {
    if (!languageCode) return;
    compose.reset();
    verify.reset();
    const k = draftKey(languageCode, format);
    if (sourceKind === "ai") {
      if (!source.trim()) return;
      setErrorTitle("The simulated draft could not be written");
      compose.mutate(
        { sourceText: source.trim(), mode: "simulation", languageCode, format, translator: "llm" },
        {
          onSuccess: (result) => {
            dispatch({ type: "composed", key: k, result, kind: "ai", basis: "scenario", source: source.trim() });
            setResultSeq((n) => n + 1);
          },
        },
      );
      return;
    }
    if (sourceKind === "fcc") {
      if (!officialText || !source.trim()) return;
      dispatch({ type: "loaded", key: k, text: officialText, kind: "fcc", basis: "scenario" });
      setErrorTitle("The FCC template could not be checked");
      verify.mutate(
        { alertId: null, mode: "simulation", sourceText: source.trim(), candidateText: officialText, languageCode, format, runModelChecks: true },
        {
          onSuccess: (result) => {
            dispatch({ type: "verified", key: k, result, source: source.trim() });
            setResultSeq((n) => n + 1);
          },
        },
      );
      return;
    }
    if (sourceKind === "example" && demoAlertId) {
      setErrorTitle("The Hurricane Ida example could not be loaded");
      compose.mutate(
        { alertId: demoAlertId, mode: "demo", languageCode, format, translator: "llm" },
        {
          onSuccess: (result) => {
            dispatch({ type: "composed", key: k, result, kind: "example", basis: "example", source: null });
            setResultSeq((n) => n + 1);
          },
        },
      );
    }
  }, [languageCode, format, sourceKind, source, officialText, demoAlertId, compose, verify]);

  const onCheck = useCallback(() => {
    if (!languageCode || !draft.text.trim()) return;
    const compareSource = draft.basis === "example" && exampleSource ? exampleSource : source.trim();
    if (!compareSource) return;
    compose.reset();
    verify.reset();
    setErrorTitle("The draft could not be checked");
    const k = draftKey(languageCode, format);
    verify.mutate(
      {
        alertId: draft.basis === "example" ? demoAlertId : null,
        mode: draft.basis === "example" ? "demo" : "simulation",
        sourceText: draft.basis === "example" ? null : compareSource,
        candidateText: draft.text,
        languageCode,
        format,
        runModelChecks: true,
      },
      {
        onSuccess: (result) => {
          dispatch({ type: "verified", key: k, result, source: draft.basis === "example" ? null : compareSource });
          setResultSeq((n) => n + 1);
        },
      },
    );
  }, [languageCode, format, draft.text, draft.basis, demoAlertId, exampleSource, source, compose, verify]);

  const onEdit = useCallback(
    (text: string) => {
      if (!languageCode) return;
      compose.reset();
      verify.reset();
      dispatch({ type: "edit", key: draftKey(languageCode, format), text });
    },
    [languageCode, format, compose, verify],
  );

  const onClearDraft = useCallback(() => {
    if (!languageCode) return;
    compose.reset();
    verify.reset();
    dispatch({ type: "clear", key: draftKey(languageCode, format) });
  }, [languageCode, format, compose, verify]);

  const onDraftLanguage = useCallback(
    (code: string) => {
      setSelectedLang(code);
      setStep("message");
    },
    [],
  );

  const languageName = useCallback(
    (code: string) => (langsQ.data?.languages ?? []).find((l) => l.code === code)?.name ?? code.toUpperCase(),
    [langsQ.data],
  );

  const runs = useMemo(() => runRecords(drafts, source, languageName), [drafts, source, languageName]);
  const summary = useMemo(
    () => ({
      name: fields.name,
      hazard: fields.hazard,
      areaName: fields.areaName,
      until: fields.until,
      corners: vertices.length,
      closed,
    }),
    [fields, vertices.length, closed],
  );

  const onDownloadBrief = useCallback(() => {
    const text = scenarioBrief(summary, impactQ.data ?? null, runs, new Date().toISOString());
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = briefFileName(fields.name);
    a.click();
    URL.revokeObjectURL(url);
  }, [summary, impactQ.data, runs, fields.name]);

  const onResetAll = useCallback(() => {
    clear();
    dispatch({ type: "reset" });
    compose.reset();
    verify.reset();
    setFields({
      name: DEFAULT_SCENARIO.name,
      hazard: DEFAULT_SCENARIO.hazard,
      areaName: DEFAULT_SCENARIO.areaName,
      until: DEFAULT_SCENARIO.until,
    });
    setStep("scenario");
  }, [clear, compose, verify]);

  return (
    <>
      <TopBarActions>
        <Button size="sm" variant="ghost" onClick={onResetAll}>
          <RotateCcw aria-hidden /> Reset
        </Button>
        <Button size="sm" variant="outline" onClick={onDownloadBrief} disabled={!closed}>
          <Download aria-hidden /> Scenario brief
        </Button>
      </TopBarActions>
      <PageHeader
        title="Preparedness"
        description="Draw a hypothetical area, estimate language-access needs from Census data, and rehearse checked drafts before an emergency. Nothing here is a real alert and nothing can be exported as one."
        meta={<SimulatedTag />}
      />

      <PageBody>
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)]">
          <div className="space-y-2 lg:sticky lg:top-5">
            <div className="h-[360px] overflow-hidden rounded-xl border border-hairline bg-canvas sm:h-[440px] lg:h-[calc(100vh-12rem)] lg:min-h-[480px]">
              <PrepareMap
                vertices={vertices}
                geometry={geometry}
                onAdd={add}
                onClose={close}
                onUndo={undo}
                onClear={clear}
                closeBlocker={blocker}
                units={unitsQ.data?.units}
                unitsLevel={unitsQ.data?.level}
                unitsLoading={unitsQ.isFetching}
                unitsError={unitsQ.isError}
                onStyleNote={setStyleNote}
              />
            </div>
            <p className="text-xs leading-5 text-steel">
              Census tract data covers New York State; outside NY we use county estimates (hatched, lower precision).
              {styleNote ? ` ${styleNote}` : ""}
            </p>
          </div>

          <div className="min-w-0 space-y-5">
            <nav aria-label="Preparedness steps" className="overflow-x-auto">
              <ol className="flex min-w-max items-center gap-1 rounded-lg border border-hairline bg-panel p-1">
                {STEPS.map((s, i) => {
                  const active = s.key === step;
                  return (
                    <li key={s.key} className="flex-1">
                      <button
                        type="button"
                        onClick={() => setStep(s.key)}
                        aria-current={active ? "step" : undefined}
                        className={cn(
                          "flex w-full items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors duration-fast",
                          active ? "bg-well text-ink" : "text-steel hover:text-ink",
                        )}
                      >
                        <span className={cn("mono text-[0.6875rem]", active ? "text-signal" : "text-steel/70")}>{i + 1}</span>
                        {s.label}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </nav>

            <div className="rounded-xl border border-hairline bg-panel p-4 sm:p-5">
              {step === "scenario" ? (
                <ScenarioStep
                  fields={fields}
                  onChange={patchFields}
                  corners={vertices.length}
                  closed={closed}
                  activePresetId={activePresetId}
                  onPreset={pickPreset}
                  source={source}
                  availableHazards={availableHazards}
                  saved={saved}
                  canSave={canSave}
                  onSave={onSave}
                  onLoad={onLoadScenario}
                  onDelete={removeScenario}
                  onNext={() => setStep("impact")}
                />
              ) : null}

              {step === "impact" ? (
                <ImpactStep
                  closed={closed}
                  impact={impactQ.data}
                  loading={impactQ.isFetching}
                  error={impactQ.isError ? impactQ.error : null}
                  onRetry={() => void impactQ.refetch()}
                  onBack={() => setStep("scenario")}
                  onNext={() => setStep("languages")}
                />
              ) : null}

              {step === "languages" ? (
                <LanguagesStep
                  closed={closed}
                  impact={impactQ.data}
                  impactLoading={impactQ.isFetching}
                  supported={langsQ.data?.languages}
                  supportedLoading={langsQ.isPending}
                  supportedError={langsQ.isError ? langsQ.error : null}
                  selectedCode={languageCode}
                  onDraft={onDraftLanguage}
                  onBack={() => setStep("scenario")}
                />
              ) : null}

              {step === "message" ? (
                <MessageStep
                  languages={langsQ.data?.languages}
                  languagesLoading={langsQ.isPending}
                  languagesError={langsQ.isError ? langsQ.error : null}
                  language={language}
                  onLanguage={(code) => {
                    setSelectedLang(code);
                    compose.reset();
                    verify.reset();
                  }}
                  format={format}
                  onFormat={(f) => {
                    setFormat(f);
                    compose.reset();
                    verify.reset();
                  }}
                  hazard={fields.hazard}
                  areaName={fields.areaName}
                  scenarioSource={source}
                  exampleSource={exampleSource}
                  sources={sources}
                  sourceKind={sourceKind}
                  onSourceKind={setSourceChoice}
                  draft={draft}
                  status={status}
                  busy={busy}
                  error={activeError}
                  errorTitle={errorTitle}
                  onPrepare={onPrepare}
                  onEdit={onEdit}
                  onCheck={onCheck}
                  onClear={onClearDraft}
                  resultSeq={resultSeq}
                  demoAlertId={demoAlertId}
                  onNext={() => setStep("outcome")}
                />
              ) : null}

              {step === "outcome" ? (
                <OutcomeStep
                  scenario={summary}
                  impact={impactQ.data}
                  impactLoading={impactQ.isFetching}
                  runs={runs}
                  canSave={canSave}
                  onSave={onSave}
                  onDownload={onDownloadBrief}
                  onGo={setStep}
                />
              ) : null}
            </div>
          </div>
        </div>
      </PageBody>
    </>
  );
}
