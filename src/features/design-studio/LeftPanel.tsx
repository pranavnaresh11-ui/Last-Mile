"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Circle,
  Copy,
  Eye,
  EyeOff,
  FilePlus2,
  ImagePlus,
  Layers,
  LayoutTemplate,
  Link2,
  Lock,
  Minus,
  RefreshCw,
  Shapes,
  Square,
  Trash2,
  Triangle,
  Type,
  Unlock,
  XCircle,
} from "lucide-react";
import type { Format, GateResult } from "@/contracts";
import { DemoBadge } from "@/components/common/DemoBadge";
import { StatusBadge } from "@/components/common/StatusBadge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { AreaPath } from "./areaPath";
import { PICTOGRAMS } from "./icons";
import {
  DEMO_DRAFT_LANGUAGES,
  FORMAT_LABEL,
  shortHash,
  statusBadge,
  verdictBadge,
  type DesignStatus,
  type LoadState,
} from "./link";
import { iconElement, newId, shapeElement, textElement, type DesignPage, type ImageElement, type PathElement } from "./model";
import { fileToAssetImage } from "./render/images";
import { useReviewStore } from "./reviewStore";
import { studioStorage } from "./storage";
import { useCurrentPage, useEditorStore } from "./store";
import { TEMPLATES, type BindingValues } from "./templates";

type LeftTab = "templates" | "add" | "uploads" | "layers" | "link";

const FORMATS: Format[] = ["wea360", "wea90", "sms", "radio", "flyer"];

export function LeftPanel({
  bindingVals,
  areaPath,
  status,
  gate,
  gateState,
  selectedLang,
  selectedFormat,
  onSelectMessage,
  onSyncMessage,
}: {
  bindingVals: BindingValues;
  areaPath: AreaPath | null;
  status: DesignStatus;
  gate: GateResult | null;
  gateState: LoadState;
  selectedLang: string;
  selectedFormat: Format;
  onSelectMessage: (lang: string, format: Format) => void;
  onSyncMessage: () => void;
}) {
  const [tab, setTab] = useState<LeftTab>("templates");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [reviewNote, setReviewNote] = useState("");

  const page = useCurrentPage();
  const pages = useEditorStore((s) => s.history.present.pages);
  const pageId = useEditorStore((s) => s.pageId);
  const selection = useEditorStore((s) => s.selection);
  const assets = useEditorStore((s) => s.assets);
  const meta = useEditorStore((s) => s.meta);

  const replaceCurrentPage = useEditorStore((s) => s.replaceCurrentPage);
  const insert = useEditorStore((s) => s.insert);
  const select = useEditorStore((s) => s.select);
  const patchElement = useEditorStore((s) => s.patchElement);
  const setPage = useEditorStore((s) => s.setPage);
  const addPage = useEditorStore((s) => s.addPage);
  const duplicateCurrentPage = useEditorStore((s) => s.duplicateCurrentPage);
  const deleteCurrentPage = useEditorStore((s) => s.deleteCurrentPage);
  const addAsset = useEditorStore((s) => s.addAsset);
  const removeAsset = useEditorStore((s) => s.removeAsset);

  const setReview = useReviewStore((s) => s.setReview);
  const clearReview = useReviewStore((s) => s.clearReview);

  const applyTemplate = (t: (typeof TEMPLATES)[number]) => {
    const built: DesignPage = t.build({ values: bindingVals, areaPath });
    replaceCurrentPage(built);
  };

  const onUpload = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setUploadError(null);
    try {
      const decoded = await fileToAssetImage(file);
      const asset = { id: newId("asset"), name: file.name, ...decoded, createdAt: new Date().toISOString() };
      addAsset(asset);
      await studioStorage.putAsset(asset).catch(() => undefined);
      const w = Math.min(360, asset.width);
      const h = Math.round((w / Math.max(1, asset.width)) * asset.height);
      const el: ImageElement = {
        id: newId("el"),
        type: "image",
        name: file.name,
        assetId: asset.id,
        x: 60,
        y: 60,
        width: w,
        height: h,
        rotation: 0,
        opacity: 1,
        crop: { left: 0, top: 0, right: 0, bottom: 0 },
        cornerRadius: 4,
      };
      insert([el]);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Could not load image.");
    }
  };

  const insertImageAsset = (assetId: string) => {
    const asset = assets[assetId];
    if (!asset) return;
    const w = Math.min(360, asset.width);
    const h = Math.round((w / Math.max(1, asset.width)) * asset.height);
    const el: ImageElement = {
      id: newId("el"),
      type: "image",
      name: asset.name,
      assetId: asset.id,
      x: 60,
      y: 60,
      width: w,
      height: h,
      rotation: 0,
      opacity: 1,
      crop: { left: 0, top: 0, right: 0, bottom: 0 },
      cornerRadius: 4,
    };
    insert([el]);
  };

  const insertAreaOutline = () => {
    if (!areaPath) return;
    const el: PathElement = {
      id: newId("el"),
      type: "path",
      name: "Warning area",
      d: areaPath.d,
      viewWidth: areaPath.viewWidth,
      viewHeight: areaPath.viewHeight,
      x: 80,
      y: 80,
      width: 240,
      height: Math.round((240 / Math.max(1, areaPath.viewWidth)) * areaPath.viewHeight),
      rotation: 0,
      opacity: 1,
      fill: "crimson",
      fillOpacity: 0.2,
      stroke: "crimson",
      strokeWidth: 2,
    };
    insert([el]);
  };

  const sBadge = statusBadge(status);
  const vBadge = verdictBadge(gate, gateState);
  const hash = meta?.link?.textHash ?? null;

  const tabs: { id: LeftTab; label: string; Icon: typeof LayoutTemplate }[] = [
    { id: "templates", label: "Templates", Icon: LayoutTemplate },
    { id: "add", label: "Elements", Icon: Shapes },
    { id: "uploads", label: "Uploads", Icon: ImagePlus },
    { id: "layers", label: "Layers", Icon: Layers },
    { id: "link", label: "Link", Icon: Link2 },
  ];

  return (
    <aside aria-label="Design studio tools" className="flex h-full w-64 shrink-0 flex-col border-r border-hairline bg-panel">
      <div className="grid grid-cols-5 border-b border-hairline">
        {tabs.map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex flex-col items-center gap-1 py-2.5 text-[0.6875rem] font-medium transition-colors ${
                active ? "border-b-2 border-signal bg-well/60 text-ink" : "text-steel hover:text-ink"
              }`}
            >
              <Icon aria-hidden className="size-3.5" />
              {label}
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {tab === "templates" ? (
          <div className="space-y-2">
            <p className="eyebrow">Emergency templates</p>
            <p className="text-xs text-steel">Applying a template replaces the current page with live linked fields.</p>
            {TEMPLATES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => applyTemplate(t)}
                className="w-full rounded-lg border border-hairline bg-well/50 p-2.5 text-left transition-colors hover:border-signal/60 hover:bg-well"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-medium text-ink">{t.name}</span>
                  <span className="mono text-[0.6875rem] text-steel">
                    {t.width}×{t.height}
                  </span>
                </div>
                <p className="mt-1 text-[0.6875rem] leading-4 text-steel">{t.description}</p>
              </button>
            ))}
          </div>
        ) : null}

        {tab === "add" ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <p className="eyebrow">Text</p>
              <div className="grid gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  className="justify-start"
                  onClick={() => insert([textElement({ text: "EMERGENCY NOTICE", x: 40, y: 40, width: 420, fontSize: 36, weight: 700, name: "Headline" })])}
                >
                  <Type aria-hidden /> Add heading
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="justify-start"
                  onClick={() =>
                    insert([
                      textElement({
                        text: bindingVals.message ?? "Link a checked message or double-click to edit.",
                        x: 40,
                        y: 120,
                        width: 480,
                        height: 160,
                        fontSize: 20,
                        font: "system",
                        binding: "message",
                        name: "Linked message",
                      }),
                    ])
                  }
                >
                  <Link2 aria-hidden /> Add linked message
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="eyebrow">Shapes</p>
              <div className="grid grid-cols-2 gap-1.5">
                <Button size="xs" variant="outline" onClick={() => insert([shapeElement({ shape: "rect", x: 60, y: 60, width: 220, height: 120, fill: "slate", stroke: "ash", strokeWidth: 2 })])}>
                  <Square aria-hidden className="size-3" /> Box
                </Button>
                <Button size="xs" variant="outline" onClick={() => insert([shapeElement({ shape: "ellipse", x: 60, y: 60, width: 140, height: 140, fill: "crimson" })])}>
                  <Circle aria-hidden className="size-3" /> Circle
                </Button>
                <Button size="xs" variant="outline" onClick={() => insert([shapeElement({ shape: "triangle", x: 60, y: 60, width: 140, height: 120, fill: "amber" })])}>
                  <Triangle aria-hidden className="size-3" /> Triangle
                </Button>
                <Button size="xs" variant="outline" onClick={() => insert([shapeElement({ shape: "line", x: 60, y: 60, width: 260, height: 8, stroke: "signal", strokeWidth: 4 })])}>
                  <Minus aria-hidden className="size-3" /> Divider
                </Button>
              </div>
              {areaPath ? (
                <Button size="xs" variant="outline" className="w-full justify-start" onClick={insertAreaOutline}>
                  Insert warning area polygon
                </Button>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <p className="eyebrow">Emergency icons</p>
              <div className="grid grid-cols-3 gap-1.5">
                {PICTOGRAMS.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => insert([iconElement({ icon: p.key, name: p.label, x: 80, y: 80, width: 56, color: "offwhite" })])}
                    className="flex flex-col items-center gap-1 rounded-md border border-hairline bg-well/50 p-2 text-[0.6875rem] text-steel hover:border-signal/60 hover:text-ink"
                  >
                    <svg viewBox="0 0 24 24" className="size-4 fill-none stroke-current" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d={p.d} />
                    </svg>
                    <span className="truncate">{p.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {tab === "uploads" ? (
          <div className="space-y-3">
            <p className="eyebrow">Local images</p>
            <p className="text-xs text-steel">Stored in IndexedDB on this device only. Nothing is uploaded to a server.</p>
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-hairline bg-well/40 px-3 py-4 text-xs text-ink hover:border-signal">
              <ImagePlus aria-hidden className="size-4 text-signal" />
              <span>Choose image file</span>
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => void onUpload(e.target.files)} />
            </label>
            {uploadError ? <p className="text-xs text-crimson">{uploadError}</p> : null}
            <div className="space-y-2">
              {Object.values(assets).map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-2 rounded-md border border-hairline bg-well/50 p-1.5">
                  <button type="button" onClick={() => insertImageAsset(a.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={a.src} alt="" className="size-9 rounded object-cover" />
                    <span className="min-w-0 truncate text-xs text-ink">{a.name}</span>
                  </button>
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={`Remove ${a.name}`}
                    onClick={() => {
                      removeAsset(a.id);
                      void studioStorage.deleteAsset(a.id).catch(() => undefined);
                    }}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {tab === "layers" ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <p className="eyebrow">Pages ({pages.length})</p>
                <div className="flex gap-1">
                  <Button size="icon-xs" variant="ghost" onClick={addPage} aria-label="Add page">
                    <FilePlus2 aria-hidden />
                  </Button>
                  <Button size="icon-xs" variant="ghost" onClick={duplicateCurrentPage} aria-label="Duplicate page">
                    <Copy aria-hidden />
                  </Button>
                  <Button size="icon-xs" variant="ghost" disabled={pages.length <= 1} onClick={deleteCurrentPage} aria-label="Delete page">
                    <Trash2 aria-hidden />
                  </Button>
                </div>
              </div>
              <ul className="space-y-1">
                {pages.map((p, idx) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => setPage(p.id)}
                      className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-xs ${
                        p.id === pageId ? "bg-well font-medium text-ink" : "text-steel hover:bg-well/50 hover:text-ink"
                      }`}
                    >
                      <span className="truncate">{p.name || `Page ${idx + 1}`}</span>
                      <span className="mono text-[0.6875rem] text-steel">{p.elements.length}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-1.5">
              <p className="eyebrow">Layers (top first)</p>
              <ul className="space-y-1">
                {[...(page?.elements ?? [])].reverse().map((el) => {
                  const active = selection.includes(el.id);
                  return (
                    <li key={el.id} className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs ${active ? "bg-well text-ink" : "text-steel hover:bg-well/40"}`}>
                      <button type="button" onClick={() => select([el.id])} className="min-w-0 flex-1 truncate text-left">
                        {el.name}
                      </button>
                      <button
                        type="button"
                        aria-label={el.hidden ? "Show layer" : "Hide layer"}
                        onClick={() => patchElement(el.id, (e) => ({ ...e, hidden: !e.hidden }))}
                        className="p-0.5 text-steel hover:text-ink"
                      >
                        {el.hidden ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
                      </button>
                      <button
                        type="button"
                        aria-label={el.locked ? "Unlock layer" : "Lock layer"}
                        onClick={() => patchElement(el.id, (e) => ({ ...e, locked: !e.locked }))}
                        className="p-0.5 text-steel hover:text-ink"
                      >
                        {el.locked ? <Lock className="size-3 text-hazard" /> : <Unlock className="size-3" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        ) : null}

        {tab === "link" ? (
          <div className="space-y-4">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5">
                <p className="eyebrow">Linked message</p>
                <DemoBadge size="xs" />
              </div>
              <p className="text-xs text-steel">Design approval is bound to the exact checked text hash.</p>
            </div>

            <div className="space-y-2">
              <label className="block space-y-1 text-xs">
                <span className="text-steel">Language</span>
                <select
                  value={selectedLang}
                  onChange={(e) => onSelectMessage(e.target.value, selectedFormat)}
                  className="h-8 w-full rounded-md border border-hairline bg-well px-2 text-xs text-ink"
                >
                  {DEMO_DRAFT_LANGUAGES.map((code) => (
                    <option key={code} value={code}>
                      {code === "vi" ? "Vietnamese (vi)" : "Bengali (bn)"}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1 text-xs">
                <span className="text-steel">Format</span>
                <select
                  value={selectedFormat}
                  onChange={(e) => onSelectMessage(selectedLang, e.target.value as Format)}
                  className="h-8 w-full rounded-md border border-hairline bg-well px-2 text-xs text-ink"
                >
                  {FORMATS.map((f) => (
                    <option key={f} value={f}>
                      {FORMAT_LABEL[f]}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="space-y-2 rounded-lg border border-hairline bg-well/50 p-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-steel">Server checks</span>
                <StatusBadge status={vBadge.kind} variant="inline">
                  {vBadge.label}
                </StatusBadge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-steel">Design status</span>
                <StatusBadge status={sBadge.kind} variant="inline">
                  {sBadge.label}
                </StatusBadge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-steel">Text hash</span>
                <span className="mono text-[0.6875rem] text-ink">{shortHash(hash)}</span>
              </div>
            </div>

            {status.reasons.length > 0 ? (
              <ul className="space-y-1 rounded-lg border border-hazard/35 bg-hazard/10 p-2.5 text-[0.6875rem] leading-4 text-ink">
                {status.reasons.map((r) => (
                  <li key={r}>• {r}</li>
                ))}
              </ul>
            ) : null}

            <Button size="sm" variant="outline" className="w-full" onClick={onSyncMessage} disabled={!gate}>
              <RefreshCw aria-hidden /> Sync canvas to server text
            </Button>

            <div className="space-y-2 border-t border-hairline pt-3">
              <p className="eyebrow">Human review (local)</p>
              <Textarea
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                rows={2}
                placeholder="Reviewer note..."
                className="bg-well text-xs"
              />
              <div className="grid grid-cols-2 gap-1.5">
                <Button
                  size="xs"
                  disabled={!status.checked || !hash}
                  onClick={() => {
                    if (!hash) return;
                    setReview({ textHash: hash, decision: "approved", note: reviewNote.trim(), reviewerName: "Dana Okafor (DEMO DATA)", at: new Date().toISOString() });
                  }}
                >
                  <CheckCircle2 aria-hidden className="size-3" /> Approve
                </Button>
                <Button
                  size="xs"
                  variant="destructive"
                  disabled={!hash}
                  onClick={() => {
                    if (!hash) return;
                    setReview({ textHash: hash, decision: "rejected", note: reviewNote.trim() || "Rejected", reviewerName: "Dana Okafor (DEMO DATA)", at: new Date().toISOString() });
                  }}
                >
                  <XCircle aria-hidden className="size-3" /> Reject
                </Button>
              </div>
              {status.review !== "not_reviewed" && hash ? (
                <Button size="xs" variant="ghost" className="w-full" onClick={() => clearReview(hash)}>
                  Clear review decision
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </aside>
  );
}
