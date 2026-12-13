/**
 * Design Studio document model. A project is plain JSON: pages of elements, plus a link to the exact
 * message version the design was made for. Everything here is pure data so undo/redo, saving and
 * templates are ordinary state operations (see ops.ts, history.ts, templates.ts).
 */
import type { Format } from "@/contracts";

/* ---------- palette ---------- */

/**
 * Designs may only use the Last Mile palette. Sage is left out on purpose: in this product green
 * means "Passed automated checks" or a human approval, and a flyer must not borrow that meaning.
 */
export type ColorKey = "obsidian" | "slate" | "graphite" | "ash" | "steel" | "offwhite" | "crimson" | "signal" | "amber";

export interface PaletteColor {
  key: ColorKey;
  name: string;
  hex: string;
  /** True for light colors, so swatches and text can pick a readable counterpart. */
  light: boolean;
}

export const PALETTE: PaletteColor[] = [
  { key: "obsidian", name: "Deep Obsidian", hex: "#09090B", light: false },
  { key: "slate", name: "Charcoal Slate", hex: "#121215", light: false },
  { key: "graphite", name: "Graphite", hex: "#1C1C21", light: false },
  { key: "ash", name: "Ash Hairline", hex: "#27272A", light: false },
  { key: "steel", name: "Muted Steel", hex: "#A1A1AA", light: true },
  { key: "offwhite", name: "Off-White", hex: "#FAFAFA", light: true },
  { key: "crimson", name: "Emergency Crimson", hex: "#EF4444", light: false },
  { key: "signal", name: "Signal Orange", hex: "#F97316", light: false },
  { key: "amber", name: "Hazard Amber", hex: "#F59E0B", light: true },
];

const HEX = new Map(PALETTE.map((c) => [c.key, c.hex]));

export function colorHex(key: ColorKey | null | undefined): string | undefined {
  return key ? HEX.get(key) : undefined;
}

export function isColorKey(v: unknown): v is ColorKey {
  return typeof v === "string" && HEX.has(v as ColorKey);
}

/** A readable text color on top of the given background. */
export function contrastOn(bg: ColorKey): ColorKey {
  return PALETTE.find((c) => c.key === bg)?.light ? "obsidian" : "offwhite";
}

/* ---------- fonts ---------- */

export type FontKey = "inter" | "system" | "serif" | "mono";

export const FONTS: { key: FontKey; label: string; note: string }[] = [
  { key: "inter", label: "Inter", note: "Interface font. Latin text." },
  { key: "system", label: "System", note: "This device's fonts. Best coverage for Bengali, Vietnamese and other scripts." },
  { key: "serif", label: "Serif", note: "Georgia or the device's serif." },
  { key: "mono", label: "Geist Mono", note: "Times, ids and numbers." },
];

/* ---------- elements ---------- */

/** What a text element is filled from. "message" is the linked, checked translation. */
export type Binding = "message" | "source" | "event" | "area" | "expires" | "language" | "sender";

export const BINDING_LABEL: Record<Binding, string> = {
  message: "Linked message",
  source: "English source text",
  event: "Warning type",
  area: "Warning area",
  expires: "Expiry time",
  language: "Language name",
  sender: "Issuing office",
};

interface BaseElement {
  id: string;
  /** Layer name shown in the layers list. */
  name: string;
  /** Top-left corner in page pixels. Rotation turns the element around this corner. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Degrees, clockwise. */
  rotation: number;
  /** 0 to 1. */
  opacity: number;
  locked?: boolean;
  hidden?: boolean;
}

export interface TextElement extends BaseElement {
  type: "text";
  text: string;
  font: FontKey;
  fontSize: number;
  weight: 400 | 600 | 700;
  italic?: boolean;
  uppercase?: boolean;
  align: "left" | "center" | "right";
  lineHeight: number;
  letterSpacing: number;
  color: ColorKey;
  /** Box behind the text. */
  background?: ColorKey | null;
  /** Inner spacing between the box edge and the text. */
  padding: number;
  binding?: Binding;
}

export type ShapeKind = "rect" | "ellipse" | "triangle" | "line";

export interface ShapeElement extends BaseElement {
  type: "shape";
  shape: ShapeKind;
  fill: ColorKey | null;
  stroke: ColorKey | null;
  strokeWidth: number;
  cornerRadius: number;
  dashed?: boolean;
}

/** Insets as fractions (0 to 1) of the source image. */
export interface Crop {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export const NO_CROP: Crop = { left: 0, top: 0, right: 0, bottom: 0 };

export interface ImageElement extends BaseElement {
  type: "image";
  /** Id of an uploaded asset (see storage.ts). The pixels are stored once, outside the document. */
  assetId: string;
  crop: Crop;
  cornerRadius: number;
}

export interface IconElement extends BaseElement {
  type: "icon";
  icon: string;
  color: ColorKey;
  strokeWidth: number;
}

/** A vector outline, e.g. the warning area drawn from the alert's real polygon. */
export interface PathElement extends BaseElement {
  type: "path";
  /** SVG path data in a viewBox of viewWidth x viewHeight. */
  d: string;
  viewWidth: number;
  viewHeight: number;
  fill: ColorKey | null;
  fillOpacity: number;
  stroke: ColorKey | null;
  strokeWidth: number;
}

export interface GroupElement extends BaseElement {
  type: "group";
  /** Children are positioned relative to the group's top-left corner. */
  children: DesignElement[];
}

export type DesignElement = TextElement | ShapeElement | ImageElement | IconElement | PathElement | GroupElement;

/* ---------- pages, documents, projects ---------- */

export interface DesignPage {
  id: string;
  name: string;
  width: number;
  height: number;
  background: ColorKey;
  elements: DesignElement[];
}

/** The part of a project that undo and redo cover. */
export interface DesignDoc {
  pages: DesignPage[];
}

/** The exact message version a design was laid out for. */
export interface MessageLink {
  incidentId: string;
  incidentTitle: string;
  mode: "demo" | "live";
  languageCode: string;
  languageName: string;
  format: Format;
  /** sha256 of the message text the server checked, as placed on the canvas. Null: nothing placed yet. */
  textHash: string | null;
  /** The message text that hash belongs to. */
  text: string | null;
  /** Version (sent time) of the warning the message was written for. */
  alertVersion: string | null;
  /** When the server checked that text. */
  checkedAt: string | null;
}

export interface DesignProject {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  templateId: string | null;
  doc: DesignDoc;
  link: MessageLink | null;
}

export const PROJECT_SCHEMA_VERSION = 1;

/* ---------- page sizes ---------- */

export interface SizePreset {
  key: string;
  label: string;
  note: string;
  width: number;
  height: number;
}

/** Pixel sizes at 96 per inch for print formats, so the PDF comes out at the stated paper size. */
export const SIZE_PRESETS: SizePreset[] = [
  { key: "letter", label: "Letter flyer", note: "8.5 x 11 in", width: 816, height: 1056 },
  { key: "poster", label: "Poster", note: "11 x 17 in", width: 1056, height: 1632 },
  { key: "card", label: "Half-sheet card", note: "8.5 x 5.5 in", width: 816, height: 528 },
  { key: "square", label: "Social post", note: "1080 x 1080 px", width: 1080, height: 1080 },
  { key: "wide", label: "Screen announcement", note: "1280 x 720 px", width: 1280, height: 720 },
];

export function sizeLabel(width: number, height: number): string {
  const p = SIZE_PRESETS.find((s) => s.width === width && s.height === height);
  return p ? `${p.label} · ${p.note}` : `${width} x ${height} px`;
}

/* ---------- ids and defaults ---------- */

let counter = 0;

export function newId(prefix: string): string {
  counter += 1;
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}${counter.toString(36)}${rand}`;
}

export function textElement(p: Partial<TextElement> & Pick<TextElement, "text" | "x" | "y" | "width">): TextElement {
  return {
    id: newId("el"),
    type: "text",
    name: "Text",
    height: Math.round((p.fontSize ?? 24) * (p.lineHeight ?? 1.25)),
    rotation: 0,
    opacity: 1,
    font: "inter",
    fontSize: 24,
    weight: 400,
    align: "left",
    lineHeight: 1.25,
    letterSpacing: 0,
    color: "offwhite",
    padding: 0,
    ...p,
  };
}

export function shapeElement(p: Partial<ShapeElement> & Pick<ShapeElement, "shape" | "x" | "y" | "width" | "height">): ShapeElement {
  return {
    id: newId("el"),
    type: "shape",
    name: p.shape === "rect" ? "Rectangle" : p.shape === "ellipse" ? "Ellipse" : p.shape === "triangle" ? "Triangle" : "Line",
    rotation: 0,
    opacity: 1,
    fill: p.shape === "line" ? null : "signal",
    stroke: p.shape === "line" ? "offwhite" : null,
    strokeWidth: p.shape === "line" ? 4 : 0,
    cornerRadius: 0,
    ...p,
  };
}

export function iconElement(p: Partial<IconElement> & Pick<IconElement, "icon" | "x" | "y" | "width">): IconElement {
  return { id: newId("el"), type: "icon", name: "Icon", height: p.width, rotation: 0, opacity: 1, color: "offwhite", strokeWidth: 2, ...p };
}

export function emptyPage(width: number, height: number, background: ColorKey = "obsidian", name = "Page"): DesignPage {
  return { id: newId("pg"), name, width, height, background, elements: [] };
}

export function isText(el: DesignElement): el is TextElement {
  return el.type === "text";
}
