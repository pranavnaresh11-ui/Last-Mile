"use client";

import dynamic from "next/dynamic";
import { useQueries } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, FileText, Hand, Maximize2, MousePointer2, Redo2, Undo2, ZoomIn, ZoomOut } from "lucide-react";
import type { Format } from "@/contracts";
import { DemoBadge } from "@/components/common/DemoBadge";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAlert, useLanguages } from "@/hooks/api";
import { api } from "@/lib/client/api";
import { DEMO_INCIDENT_ID } from "@/lib/routes";
import { useDataModeStore } from "@/stores/dataMode";
import { geometryToPath } from "./areaPath";
import { buildPdfFromJpegs, downloadBlob, downloadDataUrl } from "./exportPdf";
import { canRedo, canUndo } from "./history";
import {
  DEMO_DRAFT_LANGUAGES,
  bindingValues,
  designStatus,
  pickDefaultCandidate,
  statusBadge,
  type LoadState,
} from "./link";
import type { MessageLink } from "./model";
import { applyBindings, boundTexts } from "./ops";
import { useReviewStore } from "./reviewStore";
import { studioStorage } from "./storage";
import { newProject, snapshotProject, useCurrentPage, useEditorStore } from "./store";
import type { StudioCanvasHandle } from "./StudioCanvas";
import { DEFAULT_TEMPLATE_ID, templateById } from "./templates";
import { LeftPanel } from "./LeftPanel";
import { RightPanel } from "./RightPanel";

const StudioCanvas = dynamic(() => import("./StudioCanvas"), {
  ssr: false,
  loading: () => <div className="flex h-full w-full items-center justify-center bg-canvas text-xs text-steel">Loading canvas...</div>,
});

export function DesignStudioView() {
  const setMode = useDataModeStore((s) => s.setMode);
  useEffect(() => setMode("demo"), [setMode]);

  const canvasRef = useRef<StudioCanvasHandle | null>(null);
  const [selectedLang, setSelectedLang] = useState<string>("vi");
  const [selectedFormat, setSelectedFormat] = useState<Format>("wea360");
  const [initialized, setInitialized] = useState(false);
  const [exporting, setExporting] = useState(false);

  const alertQ = useAlert(DEMO_INCIDENT_ID, "demo");
  const langsQ = useLanguages();

  // Fetch precomputed demo drafts for bn + vi at 360 to pick the initial default dynamically (never hard-coded)
  const initialCandidatesQ = useQueries({
    queries: DEMO_DRAFT_LANGUAGES.map((code) => ({
      queryKey: ["design-studio-draft", DEMO_INCIDENT_ID, code, "wea360"] as const,
      queryFn: () => api.compose({ alertId: DEMO_INCIDENT_ID, mode: "demo", languageCode: code, format: "wea360", translator: "llm" }),
      staleTime: 10 * 60_000,
      retry: false,
    })),
  });

  // Fetch the currently selected language + format draft
  const activeDraftQ = useQueries({
    queries: [
      {
        queryKey: ["design-studio-draft", DEMO_INCIDENT_ID, selectedLang, selectedFormat] as const,
        queryFn: () => api.compose({ alertId: DEMO_INCIDENT_ID, mode: "demo", languageCode: selectedLang, format: selectedFormat, translator: "llm" }),
        staleTime: 10 * 60_000,
        retry: false,
      },
    ],
  })[0]!;

  const meta = useEditorStore((s) => s.meta);
  const history = useEditorStore((s) => s.history);
  const revision = useEditorStore((s) => s.revision);
  const saveState = useEditorStore((s) => s.saveState);
  const tool = useEditorStore((s) => s.tool);
  const zoom = useEditorStore((s) => s.zoom);
  const load = useEditorStore((s) => s.load);
  const setName = useEditorStore((s) => s.setName);
  const setLink = useEditorStore((s) => s.setLink);
  const change = useEditorStore((s) => s.change);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const setTool = useEditorStore((s) => s.setTool);
  const setView = useEditorStore((s) => s.setView);
  const requestFit = useEditorStore((s) => s.requestFit);
  const setSave = useEditorStore((s) => s.setSave);
  const setAssets = useEditorStore((s) => s.setAssets);
  const deleteSelected = useEditorStore((s) => s.deleteSelected);
  const duplicateSelected = useEditorStore((s) => s.duplicateSelected);
  const nudgeSelected = useEditorStore((s) => s.nudgeSelected);
  const page = useCurrentPage();

  const reviews = useReviewStore((s) => s.reviews);

  const areaPath = useMemo(() => geometryToPath(alertQ.data?.alert.geometry), [alertQ.data?.alert.geometry]);
  const langInfo = useMemo(() => (langsQ.data?.languages ?? []).find((l) => l.code === selectedLang) ?? null, [langsQ.data, selectedLang]);
  const currentGate = activeDraftQ.data?.final ?? null;
  const gateLoadState: LoadState = activeDraftQ.isPending ? "loading" : activeDraftQ.isError ? "error" : "ready";

  const bindingVals = useMemo(
    () =>
      bindingValues({
        alert: alertQ.data?.alert ?? null,
        language: langInfo ? { name: langInfo.name, nativeName: langInfo.nativeName } : { name: selectedLang.toUpperCase(), nativeName: "" },
        messageText: currentGate?.candidateText ?? null,
      }),
    [alertQ.data?.alert, langInfo, selectedLang, currentGate?.candidateText],
  );

  // Initialize project once from IndexedDB or from default template + best real candidate
  useEffect(() => {
    if (initialized || !alertQ.data) return;
    const anyPending = initialCandidatesQ.some((q) => q.isPending);
    if (anyPending) return;

    let alive = true;
    const init = async () => {
      try {
        const [savedAssets, savedProjects] = await Promise.all([studioStorage.listAssets().catch(() => []), studioStorage.listProjects().catch(() => [])]);
        if (!alive) return;
        if (savedAssets.length > 0) setAssets(savedAssets);
        if (savedProjects[0]) {
          load(savedProjects[0]);
          if (savedProjects[0].link) {
            setSelectedLang(savedProjects[0].link.languageCode);
            setSelectedFormat(savedProjects[0].link.format);
          }
          setInitialized(true);
          return;
        }
      } catch {
        // Fallback to fresh in-memory project
      }
      if (!alive) return;
      const candidates = DEMO_DRAFT_LANGUAGES.map((code, i) => ({
        languageCode: code,
        format: "wea360" as Format,
        gate: initialCandidatesQ[i]?.data?.final ?? null,
      }));
      const picked = pickDefaultCandidate(candidates) ?? candidates[0]!;
      setSelectedLang(picked.languageCode);
      setSelectedFormat(picked.format);

      const alert = alertQ.data.alert;
      const langObj = (langsQ.data?.languages ?? []).find((l) => l.code === picked.languageCode);
      const vals = bindingValues({
        alert,
        language: langObj ? { name: langObj.name, nativeName: langObj.nativeName } : { name: picked.languageCode.toUpperCase(), nativeName: "" },
        messageText: picked.gate?.candidateText ?? null,
      });
      const tpl = templateById(DEFAULT_TEMPLATE_ID);
      const firstPage = tpl ? tpl.build({ values: vals, areaPath }) : { id: "pg-1", name: "Page 1", width: 816, height: 1056, background: "obsidian" as const, elements: [] };
      const link: MessageLink = {
        incidentId: alert.id,
        incidentTitle: "Hurricane Ida replay",
        mode: "demo",
        languageCode: picked.languageCode,
        languageName: langObj?.name ?? picked.languageCode.toUpperCase(),
        format: picked.format,
        textHash: picked.gate?.textHash ?? null,
        text: picked.gate?.candidateText ?? null,
        alertVersion: alert.sent,
        checkedAt: picked.gate?.checkedAt ?? null,
      };
      load(newProject("Hurricane Ida — Flood Warning Flyer", [firstPage], DEFAULT_TEMPLATE_ID, link));
      setInitialized(true);
    };
    void init();
    return () => {
      alive = false;
    };
  }, [initialized, alertQ.data, initialCandidatesQ, langsQ.data, areaPath, load, setAssets]);

  // Auto-save to IndexedDB on edits
  useEffect(() => {
    if (!initialized || revision === 0) return;
    const t = setTimeout(() => {
      const snap = snapshotProject(useEditorStore.getState());
      if (!snap) return;
      setSave("saving");
      studioStorage
        .putProject(snap)
        .then(() => setSave("saved"))
        .catch((err) => setSave("error", err instanceof Error ? err.message : "Could not save locally."));
    }, 600);
    return () => clearTimeout(t);
  }, [initialized, revision, setSave]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if (mod && e.key.toLowerCase() === "d") {
        e.preventDefault();
        duplicateSelected();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        deleteSelected();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        nudgeSelected(e.shiftKey ? -10 : -1, 0);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        nudgeSelected(e.shiftKey ? 10 : 1, 0);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        nudgeSelected(0, e.shiftKey ? -10 : -1);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        nudgeSelected(0, e.shiftKey ? 10 : 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo, duplicateSelected, deleteSelected, nudgeSelected]);

  const canvasMessageTexts = useMemo(() => boundTexts(history.present, "message").map((t) => t.text), [history.present]);
  const linkHash = meta?.link?.textHash ?? null;
  const review = linkHash ? (reviews[linkHash] ?? null) : null;
  const status = useMemo(
    () =>
      designStatus({
        link: meta?.link ?? null,
        current: currentGate,
        currentState: gateLoadState,
        canvasMessageTexts,
        review,
        currentAlertVersion: alertQ.data?.alert.sent ?? null,
      }),
    [meta?.link, currentGate, gateLoadState, canvasMessageTexts, review, alertQ.data?.alert.sent],
  );

  const onSyncMessage = useCallback(() => {
    const alert = alertQ.data?.alert;
    if (!alert || !currentGate) return;
    const nextLink: MessageLink = {
      incidentId: alert.id,
      incidentTitle: "Hurricane Ida replay",
      mode: "demo",
      languageCode: selectedLang,
      languageName: langInfo?.name ?? selectedLang.toUpperCase(),
      format: selectedFormat,
      textHash: currentGate.textHash,
      text: currentGate.candidateText,
      alertVersion: alert.sent,
      checkedAt: currentGate.checkedAt,
    };
    setLink(nextLink);
    change((doc) => applyBindings(doc, bindingVals));
  }, [alertQ.data?.alert, currentGate, selectedLang, selectedFormat, langInfo?.name, setLink, change, bindingVals]);

  const onSelectMessage = (lang: string, fmt: Format) => {
    setSelectedLang(lang);
    setSelectedFormat(fmt);
  };

  const onExportPng = () => {
    const url = canvasRef.current?.exportCurrentPage("image/png", 2);
    if (!url) return;
    const base = (meta?.name || "last-mile-design").toLowerCase().replace(/[^a-z0-9]+/g, "-");
    downloadDataUrl(`${base}.png`, url);
  };

  const onExportPdf = () => {
    if (!page || exporting) return;
    setExporting(true);
    try {
      const jpeg = canvasRef.current?.exportCurrentPage("image/jpeg", 2);
      if (jpeg) {
        const pdfBytes = buildPdfFromJpegs([{ jpegDataUrl: jpeg, widthPx: page.width * 2, heightPx: page.height * 2 }]);
        const base = (meta?.name || "last-mile-design").toLowerCase().replace(/[^a-z0-9]+/g, "-");
        downloadBlob(`${base}.pdf`, new Blob([pdfBytes as unknown as BlobPart], { type: "application/pdf" }));
      }
    } finally {
      setExporting(false);
    }
  };

  const badge = statusBadge(status);

  return (
    <div className="flex h-[calc(100vh-3.5rem)] min-h-[560px] flex-col overflow-hidden bg-canvas">
      {/* Top toolbar */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-panel px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="sr-only">Design Studio</h1>
          <DemoBadge size="xs" />
          <Input
            aria-label="Project name"
            value={meta?.name ?? "Untitled design"}
            onChange={(e) => setName(e.target.value)}
            className="h-7 w-52 bg-well text-xs font-medium text-ink sm:w-64"
          />
          <span className="hidden text-[0.6875rem] text-steel md:inline">
            {saveState === "saving" ? "Saving..." : saveState === "error" ? "Local save failed" : saveState === "dirty" ? "Unsaved" : "Saved locally"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge status={badge.kind}>{badge.label}</StatusBadge>
          <div className="mx-1 h-4 w-px bg-hairline" />
          <Button size="icon-xs" variant="ghost" aria-label="Undo" disabled={!canUndo(history)} onClick={undo}>
            <Undo2 aria-hidden />
          </Button>
          <Button size="icon-xs" variant="ghost" aria-label="Redo" disabled={!canRedo(history)} onClick={redo}>
            <Redo2 aria-hidden />
          </Button>
          <div className="mx-1 h-4 w-px bg-hairline" />
          <Button size="icon-xs" variant={tool === "select" ? "default" : "ghost"} aria-label="Select tool" onClick={() => setTool("select")}>
            <MousePointer2 aria-hidden />
          </Button>
          <Button size="icon-xs" variant={tool === "hand" ? "default" : "ghost"} aria-label="Hand pan tool" onClick={() => setTool("hand")}>
            <Hand aria-hidden />
          </Button>
          <div className="mx-1 h-4 w-px bg-hairline" />
          <Button size="icon-xs" variant="ghost" aria-label="Zoom out" onClick={() => setView({ zoom: zoom * 0.85 }, true)}>
            <ZoomOut aria-hidden />
          </Button>
          <span className="mono w-10 text-center text-[0.6875rem] text-steel">{Math.round(zoom * 100)}%</span>
          <Button size="icon-xs" variant="ghost" aria-label="Zoom in" onClick={() => setView({ zoom: zoom * 1.15 }, true)}>
            <ZoomIn aria-hidden />
          </Button>
          <Button size="icon-xs" variant="ghost" aria-label="Fit to screen" onClick={requestFit}>
            <Maximize2 aria-hidden />
          </Button>
          <div className="mx-1 h-4 w-px bg-hairline" />
          <Button size="xs" variant="outline" onClick={onExportPng}>
            <Download aria-hidden className="size-3" /> PNG
          </Button>
          <Button size="xs" onClick={onExportPdf} disabled={exporting}>
            <FileText aria-hidden className="size-3" /> PDF
          </Button>
        </div>
      </header>

      {/* Main 3-pane studio */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <LeftPanel
          bindingVals={bindingVals}
          areaPath={areaPath}
          status={status}
          gate={currentGate}
          gateState={gateLoadState}
          selectedLang={selectedLang}
          selectedFormat={selectedFormat}
          onSelectMessage={onSelectMessage}
          onSyncMessage={onSyncMessage}
        />

        <main className="relative min-w-0 flex-1">
          {page ? <StudioCanvas ref={canvasRef} page={page} status={status} link={meta?.link ?? null} /> : null}
        </main>

        <RightPanel />
      </div>
    </div>
  );
}
