"use client";

import {
  AlignCenter,
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignHorizontalJustifyStart,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Copy,
  Group as GroupIcon,
  Lock,
  Trash2,
  Ungroup,
  Unlock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { BINDING_LABEL, FONTS, PALETTE, SIZE_PRESETS, type ColorKey, type FontKey } from "./model";
import { useCurrentPage, useEditorStore, useSelectedElements } from "./store";

function Swatches({
  value,
  allowNone = false,
  onChange,
  label,
}: {
  value: ColorKey | null | undefined;
  allowNone?: boolean;
  onChange: (c: ColorKey | null) => void;
  label: string;
}) {
  return (
    <div className="space-y-1">
      <span className="text-[0.6875rem] text-steel">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {allowNone ? (
          <button
            type="button"
            title="None"
            aria-label={`${label}: none`}
            onClick={() => onChange(null)}
            className={`size-5 rounded border text-[0.6875rem] ${!value ? "border-signal ring-2 ring-signal/40" : "border-hairline"} bg-canvas text-steel`}
          >
            /
          </button>
        ) : null}
        {PALETTE.map((c) => (
          <button
            key={c.key}
            type="button"
            title={`${c.name} (${c.hex})`}
            aria-label={`${label}: ${c.name}`}
            onClick={() => onChange(c.key)}
            style={{ backgroundColor: c.hex }}
            className={`size-5 rounded border ${value === c.key ? "border-signal ring-2 ring-signal/50" : "border-hairline"}`}
          />
        ))}
      </div>
    </div>
  );
}

export function RightPanel() {
  const page = useCurrentPage();
  const selected = useSelectedElements();
  const patchSelected = useEditorStore((s) => s.patchSelected);
  const changePage = useEditorStore((s) => s.changePage);
  const reorderSelected = useEditorStore((s) => s.reorderSelected);
  const alignSelected = useEditorStore((s) => s.alignSelected);
  const groupSelected = useEditorStore((s) => s.groupSelected);
  const ungroupSelected = useEditorStore((s) => s.ungroupSelected);
  const duplicateSelected = useEditorStore((s) => s.duplicateSelected);
  const deleteSelected = useEditorStore((s) => s.deleteSelected);

  if (!page) return null;

  if (selected.length === 0) {
    return (
      <aside aria-label="Page properties" className="h-full w-64 shrink-0 overflow-y-auto border-l border-hairline bg-panel p-3.5">
        <div className="space-y-4">
          <p className="eyebrow">Page properties</p>
          <label className="block space-y-1 text-xs">
            <span className="text-steel">Page name</span>
            <Input value={page.name} onChange={(e) => changePage((p) => ({ ...p, name: e.target.value }), { coalesce: "page-name" })} className="h-8 bg-well text-xs" />
          </label>
          <div className="space-y-1.5">
            <span className="text-[0.6875rem] text-steel">Size preset</span>
            <div className="grid gap-1">
              {SIZE_PRESETS.map((s) => {
                const active = page.width === s.width && page.height === s.height;
                return (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => changePage((p) => ({ ...p, width: s.width, height: s.height }))}
                    className={`flex items-center justify-between rounded-md border px-2.5 py-1.5 text-left text-xs ${
                      active ? "border-signal bg-well text-ink" : "border-hairline bg-well/40 text-steel hover:text-ink"
                    }`}
                  >
                    <span>{s.label}</span>
                    <span className="mono text-[0.6875rem]">{s.note}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <Swatches label="Background (Last Mile palette)" value={page.background} onChange={(c) => c && changePage((p) => ({ ...p, background: c }))} />
        </div>
      </aside>
    );
  }

  const el = selected[0]!;
  const multi = selected.length > 1;
  const canUngroup = selected.length === 1 && el.type === "group";

  return (
    <aside aria-label="Element properties" className="h-full w-64 shrink-0 overflow-y-auto border-l border-hairline bg-panel p-3.5">
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <p className="eyebrow">{multi ? `${selected.length} elements` : el.type}</p>
          <div className="flex items-center gap-0.5">
            <Button size="icon-xs" variant="ghost" aria-label="Duplicate" onClick={duplicateSelected}>
              <Copy aria-hidden />
            </Button>
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={el.locked ? "Unlock" : "Lock"}
              onClick={() => patchSelected((e) => ({ ...e, locked: !el.locked }))}
            >
              {el.locked ? <Lock aria-hidden className="text-hazard" /> : <Unlock aria-hidden />}
            </Button>
            <Button size="icon-xs" variant="ghost" aria-label="Delete" onClick={deleteSelected}>
              <Trash2 aria-hidden />
            </Button>
          </div>
        </div>

        {/* Group / Align / Layer order */}
        <div className="space-y-2 border-b border-hairline pb-3">
          {multi ? (
            <Button size="xs" variant="outline" className="w-full" onClick={groupSelected}>
              <GroupIcon aria-hidden className="size-3" /> Group selection
            </Button>
          ) : canUngroup ? (
            <Button size="xs" variant="outline" className="w-full" onClick={ungroupSelected}>
              <Ungroup aria-hidden className="size-3" /> Ungroup
            </Button>
          ) : null}

          <div className="grid grid-cols-6 gap-1">
            <Button size="icon-xs" variant="outline" aria-label="Align left" onClick={() => alignSelected("left")}>
              <AlignHorizontalJustifyStart aria-hidden />
            </Button>
            <Button size="icon-xs" variant="outline" aria-label="Align center" onClick={() => alignSelected("center")}>
              <AlignHorizontalJustifyCenter aria-hidden />
            </Button>
            <Button size="icon-xs" variant="outline" aria-label="Align right" onClick={() => alignSelected("right")}>
              <AlignHorizontalJustifyEnd aria-hidden />
            </Button>
            <Button size="icon-xs" variant="outline" aria-label="Align top" onClick={() => alignSelected("top")}>
              <AlignVerticalJustifyStart aria-hidden />
            </Button>
            <Button size="icon-xs" variant="outline" aria-label="Align middle" onClick={() => alignSelected("middle")}>
              <AlignVerticalJustifyCenter aria-hidden />
            </Button>
            <Button size="icon-xs" variant="outline" aria-label="Align bottom" onClick={() => alignSelected("bottom")}>
              <AlignVerticalJustifyEnd aria-hidden />
            </Button>
          </div>

          <div className="grid grid-cols-4 gap-1">
            <Button size="icon-xs" variant="outline" aria-label="Bring to front" onClick={() => reorderSelected("front")}>
              <ArrowUpToLine aria-hidden />
            </Button>
            <Button size="icon-xs" variant="outline" aria-label="Bring forward" onClick={() => reorderSelected("forward")}>
              <ArrowUp aria-hidden />
            </Button>
            <Button size="icon-xs" variant="outline" aria-label="Send backward" onClick={() => reorderSelected("backward")}>
              <ArrowDown aria-hidden />
            </Button>
            <Button size="icon-xs" variant="outline" aria-label="Send to back" onClick={() => reorderSelected("back")}>
              <ArrowDownToLine aria-hidden />
            </Button>
          </div>
        </div>

        {/* Position, size, rotation, opacity */}
        {!multi ? (
          <div className="grid grid-cols-2 gap-2 text-xs">
            {(
              [
                ["X", "x", el.x],
                ["Y", "y", el.y],
                ["W", "width", el.width],
                ["H", "height", el.height],
              ] as const
            ).map(([lbl, prop, val]) => (
              <label key={prop} className="space-y-0.5">
                <span className="text-[0.6875rem] text-steel">{lbl}</span>
                <Input
                  type="number"
                  value={Math.round(val)}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (!Number.isFinite(n)) return;
                    patchSelected((item) => ({ ...item, [prop]: prop === "width" || prop === "height" ? Math.max(16, n) : n }), `geom:${prop}`);
                  }}
                  className="mono h-7 bg-well text-xs"
                />
              </label>
            ))}
            <label className="space-y-0.5">
              <span className="text-[0.6875rem] text-steel">Rotate (°)</span>
              <Input
                type="number"
                value={Math.round(el.rotation)}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n)) patchSelected((item) => ({ ...item, rotation: n }), "rot");
                }}
                className="mono h-7 bg-well text-xs"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[0.6875rem] text-steel">Opacity ({Math.round(el.opacity * 100)}%)</span>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={el.opacity}
                onChange={(e) => patchSelected((item) => ({ ...item, opacity: Number(e.target.value) }), "opacity")}
                className="mt-1.5 w-full accent-signal"
              />
            </label>
          </div>
        ) : null}

        {/* Text properties */}
        {!multi && el.type === "text" ? (
          <div className="space-y-3 border-t border-hairline pt-3">
            {el.binding ? (
              <p className="rounded bg-well px-2 py-1 text-[0.6875rem] text-steel">
                Bound to: <span className="text-ink">{BINDING_LABEL[el.binding]}</span>
              </p>
            ) : null}
            <label className="block space-y-1 text-xs">
              <span className="text-[0.6875rem] text-steel">Text content</span>
              <Textarea
                value={el.text}
                rows={4}
                onChange={(e) => patchSelected((item) => (item.type === "text" ? { ...item, text: e.target.value } : item), "text")}
                className="bg-well text-xs"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-[0.6875rem] text-steel">Font</span>
              <select
                value={el.font}
                onChange={(e) => patchSelected((item) => (item.type === "text" ? { ...item, font: e.target.value as FontKey } : item))}
                className="h-8 w-full rounded-md border border-hairline bg-well px-2 text-xs text-ink"
              >
                {FONTS.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="space-y-0.5">
                <span className="text-[0.6875rem] text-steel">Size (px)</span>
                <Input
                  type="number"
                  min={10}
                  max={160}
                  value={el.fontSize}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isFinite(n)) patchSelected((item) => (item.type === "text" ? { ...item, fontSize: Math.max(10, Math.min(160, n)) } : item), "size");
                  }}
                  className="mono h-7 bg-well text-xs"
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[0.6875rem] text-steel">Weight</span>
                <select
                  value={el.weight}
                  onChange={(e) => patchSelected((item) => (item.type === "text" ? { ...item, weight: Number(e.target.value) as 400 | 600 | 700 } : item))}
                  className="h-7 w-full rounded-md border border-hairline bg-well px-1.5 text-xs text-ink"
                >
                  <option value={400}>Regular</option>
                  <option value={600}>Semibold</option>
                  <option value={700}>Bold</option>
                </select>
              </label>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  ["left", AlignLeft],
                  ["center", AlignCenter],
                  ["right", AlignRight],
                ] as const
              ).map(([al, Icon]) => (
                <Button
                  key={al}
                  size="icon-xs"
                  variant={el.align === al ? "default" : "outline"}
                  aria-label={`Align ${al}`}
                  onClick={() => patchSelected((item) => (item.type === "text" ? { ...item, align: al } : item))}
                >
                  <Icon aria-hidden />
                </Button>
              ))}
            </div>
            <Swatches label="Text color" value={el.color} onChange={(c) => c && patchSelected((item) => (item.type === "text" ? { ...item, color: c } : item))} />
            <Swatches label="Box fill" value={el.background ?? null} allowNone onChange={(c) => patchSelected((item) => (item.type === "text" ? { ...item, background: c } : item))} />
          </div>
        ) : null}

        {/* Shape properties */}
        {!multi && el.type === "shape" ? (
          <div className="space-y-3 border-t border-hairline pt-3">
            <Swatches label="Fill" value={el.fill} allowNone onChange={(c) => patchSelected((item) => (item.type === "shape" ? { ...item, fill: c } : item))} />
            <Swatches label="Stroke" value={el.stroke} allowNone onChange={(c) => patchSelected((item) => (item.type === "shape" ? { ...item, stroke: c } : item))} />
            <label className="block space-y-0.5 text-xs">
              <span className="text-[0.6875rem] text-steel">Corner radius</span>
              <Input
                type="number"
                min={0}
                max={100}
                value={el.cornerRadius}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n)) patchSelected((item) => (item.type === "shape" ? { ...item, cornerRadius: Math.max(0, n) } : item), "radius");
                }}
                className="mono h-7 bg-well text-xs"
              />
            </label>
          </div>
        ) : null}

        {/* Icon properties */}
        {!multi && el.type === "icon" ? (
          <div className="space-y-3 border-t border-hairline pt-3">
            <Swatches label="Icon color" value={el.color} onChange={(c) => c && patchSelected((item) => (item.type === "icon" ? { ...item, color: c } : item))} />
          </div>
        ) : null}

        {/* Path properties */}
        {!multi && el.type === "path" ? (
          <div className="space-y-3 border-t border-hairline pt-3">
            <Swatches label="Fill" value={el.fill} allowNone onChange={(c) => patchSelected((item) => (item.type === "path" ? { ...item, fill: c } : item))} />
            <Swatches label="Stroke" value={el.stroke} allowNone onChange={(c) => patchSelected((item) => (item.type === "path" ? { ...item, stroke: c } : item))} />
          </div>
        ) : null}
      </div>
    </aside>
  );
}
