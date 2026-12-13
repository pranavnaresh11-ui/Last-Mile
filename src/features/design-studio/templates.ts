/**
 * Emergency templates. Each one builds a page from real values (warning type, area, expiry, the linked
 * message) through text bindings. A template never invents wording in another language: the only
 * translated text on a page is the linked message, exactly as the server checked it.
 *
 * Every template leaves the bottom strip free for the UNOFFICIAL DRAFT notice (see footerHeight).
 */
import type { AreaPath } from "./areaPath";
import {
  emptyPage,
  iconElement,
  newId,
  shapeElement,
  textElement,
  type Binding,
  type ColorKey,
  type DesignElement,
  type DesignPage,
  type PathElement,
  type TextElement,
} from "./model";

export type BindingValues = Partial<Record<Binding, string | null>>;

/** Shown in a bound text element until a real value is linked. Wording, not data. */
export const PLACEHOLDER: Record<Binding, string> = {
  message: "Link a checked message to this design, or type your text here.",
  source: "The English source text of the warning appears here.",
  event: "Warning type",
  area: "Warning area",
  expires: "Until (expiry time)",
  language: "Language",
  sender: "Issuing office",
};

export interface TemplateContext {
  values: BindingValues;
  /** The warning's real outline, when the incident has a polygon. */
  areaPath?: AreaPath | null;
  /** Measures the rendered height of a text element. Defaults to an estimate (tests, server). */
  measure?: (el: TextElement) => number;
}

export interface TemplateDef {
  id: string;
  name: string;
  description: string;
  width: number;
  height: number;
  build: (ctx: TemplateContext) => DesignPage;
}

/** Height of the strip at the bottom of every page that carries the unofficial-draft notice. */
export function footerHeight(page: Pick<DesignPage, "width" | "height">): number {
  return Math.max(26, Math.round(Math.min(page.width, page.height) * 0.04));
}

/* ---------- text fitting ---------- */

const NON_LATIN = /[^\u0000-ɏḀ-ỿ -⁯]/;

/** Rough rendered height of wrapped text. The browser replaces this with a real canvas measurement. */
export function estimateTextHeight(el: Pick<TextElement, "text" | "width" | "fontSize" | "lineHeight" | "padding" | "weight" | "font" | "uppercase">): number {
  const inner = Math.max(1, el.width - el.padding * 2);
  const wide = NON_LATIN.test(el.text);
  const k = (el.font === "mono" ? 0.62 : wide ? 0.66 : 0.54) * (el.weight >= 600 ? 1.06 : 1) * (el.uppercase ? 1.12 : 1);
  const perLine = Math.max(1, Math.floor(inner / (el.fontSize * k)));
  const lines = el.text.split("\n").reduce((n, para) => n + Math.max(1, Math.ceil(para.length / perLine)), 0);
  return Math.ceil(lines * el.fontSize * el.lineHeight + el.padding * 2);
}

/** Largest font size (between min and max) at which the text fits the given height. */
export function fitFontSize(el: TextElement, maxHeight: number, min: number, max: number, measure: (el: TextElement) => number): number {
  let size = max;
  while (size > min && measure({ ...el, fontSize: size }) > maxHeight) size -= size > 40 ? 4 : 2;
  return Math.max(min, size);
}

interface Kit {
  v: (b: Binding) => string;
  measure: (el: TextElement) => number;
  /** A bound text element. */
  bound: (b: Binding, p: Partial<TextElement> & Pick<TextElement, "x" | "y" | "width">) => TextElement;
  /** Bound text sized to fit a box. */
  fitted: (b: Binding, p: Partial<TextElement> & Pick<TextElement, "x" | "y" | "width">, maxHeight: number, min: number, max: number) => TextElement;
  areaOutline: (x: number, y: number, size: number, stroke: ColorKey) => PathElement | null;
}

const LAYER_NAME: Record<Binding, string> = {
  message: "Message",
  source: "English source",
  event: "Warning type",
  area: "Warning area",
  expires: "Expiry time",
  language: "Language",
  sender: "Issuing office",
};

function kit(ctx: TemplateContext): Kit {
  const measure = ctx.measure ?? estimateTextHeight;
  const v = (b: Binding) => {
    const value = ctx.values[b];
    return typeof value === "string" && value.length > 0 ? value : PLACEHOLDER[b];
  };
  const bound: Kit["bound"] = (b, p) => {
    const el = textElement({ text: v(b), binding: b, name: LAYER_NAME[b], font: b === "message" || b === "language" ? "system" : "inter", ...p });
    return { ...el, height: measure(el) };
  };
  const fitted: Kit["fitted"] = (b, p, maxHeight, min, max) => {
    const el = bound(b, p);
    const fontSize = fitFontSize(el, maxHeight, min, max, measure);
    const sized = { ...el, fontSize };
    return { ...sized, height: measure(sized) };
  };
  const areaOutline: Kit["areaOutline"] = (x, y, size, stroke) => {
    const a = ctx.areaPath;
    if (!a) return null;
    const scale = size / Math.max(a.viewWidth, a.viewHeight);
    return {
      id: newId("el"),
      type: "path",
      name: "Warning area outline",
      x,
      y,
      width: Math.round(a.viewWidth * scale),
      height: Math.round(a.viewHeight * scale),
      rotation: 0,
      opacity: 1,
      d: a.d,
      viewWidth: a.viewWidth,
      viewHeight: a.viewHeight,
      fill: stroke,
      fillOpacity: 0.16,
      stroke,
      strokeWidth: 2.5,
    };
  };
  return { v, measure, bound, fitted, areaOutline };
}

const label = (text: string, p: Partial<TextElement> & Pick<TextElement, "x" | "y" | "width">): TextElement =>
  textElement({ text, name: "Label", font: "mono", fontSize: 13, weight: 600, letterSpacing: 2, uppercase: true, color: "steel", ...p });

const keep = (els: (DesignElement | null)[]): DesignElement[] => els.filter((e): e is DesignElement => e !== null);

/* ---------- the seven templates ---------- */

const flyer: TemplateDef = {
  id: "emergency-flyer",
  name: "Emergency information flyer",
  description: "Letter page for doors, lobbies and community boards.",
  width: 816,
  height: 1056,
  build: (ctx) => {
    const k = kit(ctx);
    const page = emptyPage(816, 1056, "offwhite", "Flyer");
    const event = k.fitted("event", { x: 164, y: 70, width: 596, weight: 700, uppercase: true, color: "offwhite", lineHeight: 1.05 }, 96, 28, 46);
    const message = k.fitted("message", { x: 56, y: 292, width: 704, weight: 700, color: "obsidian", lineHeight: 1.24 }, 440, 22, 52);
    const y = Math.max(message.y + message.height + 36, 640);
    page.elements = [
      shapeElement({ shape: "rect", name: "Header band", x: 0, y: 0, width: 816, height: 196, fill: "crimson" }),
      iconElement({ icon: "triangle-alert", name: "Warning icon", x: 56, y: 52, width: 88, color: "offwhite", strokeWidth: 1.8 }),
      label("Emergency information", { x: 164, y: 44, width: 596, color: "offwhite", opacity: 0.86 }),
      event,
      k.bound("language", { x: 56, y: 228, width: 704, fontSize: 17, weight: 600, color: "crimson" }),
      message,
      shapeElement({ shape: "rect", name: "Rule", x: 56, y, width: 704, height: 3, fill: "obsidian" }),
      iconElement({ icon: "clock", name: "Clock icon", x: 56, y: y + 28, width: 30, color: "crimson" }),
      k.bound("expires", { x: 100, y: y + 30, width: 660, font: "mono", fontSize: 20, weight: 600, color: "obsidian" }),
      iconElement({ icon: "map-pin", name: "Location icon", x: 56, y: y + 80, width: 30, color: "crimson" }),
      k.bound("area", { x: 100, y: y + 82, width: 660, fontSize: 18, color: "graphite", lineHeight: 1.35 }),
      label("Warning issued by", { x: 56, y: 954, width: 300, color: "ash", fontSize: 11 }),
      k.bound("sender", { x: 56, y: 974, width: 704, fontSize: 15, weight: 600, color: "graphite" }),
    ];
    return page;
  },
};

const flood: TemplateDef = {
  id: "flood-warning",
  name: "Flood warning",
  description: "Dark letter page with the real warning-area outline.",
  width: 816,
  height: 1056,
  build: (ctx) => {
    const k = kit(ctx);
    const page = emptyPage(816, 1056, "obsidian", "Flood warning");
    const outline = k.areaOutline(560, 52, 200, "crimson");
    const event = k.fitted("event", { x: 56, y: 176, width: outline ? 480 : 704, weight: 700, uppercase: true, lineHeight: 1.02 }, 140, 30, 64);
    const ruleY = event.y + event.height + 22;
    const message = k.fitted("message", { x: 56, y: ruleY + 44, width: 704, weight: 700, lineHeight: 1.25 }, 800 - (ruleY + 44) - 24, 20, 50);
    page.elements = keep([
      iconElement({ icon: "waves", name: "Flood icon", x: 56, y: 56, width: 84, color: "crimson", strokeWidth: 2 }),
      k.bound("language", { x: 56, y: 150, width: 480, fontSize: 15, weight: 600, color: "amber" }),
      outline,
      outline ? label("Warning area", { x: 560, y: outline.y + outline.height + 10, width: 200, fontSize: 10, align: "left" }) : null,
      event,
      shapeElement({ shape: "rect", name: "Rule", x: 56, y: ruleY, width: 120, height: 6, fill: "crimson" }),
      message,
      shapeElement({ shape: "rect", name: "Details panel", x: 56, y: 812, width: 704, height: 148, fill: "slate", stroke: "ash", strokeWidth: 1, cornerRadius: 12 }),
      iconElement({ icon: "clock", name: "Clock icon", x: 80, y: 836, width: 26, color: "amber" }),
      k.bound("expires", { x: 120, y: 837, width: 616, font: "mono", fontSize: 19, weight: 600, color: "amber" }),
      iconElement({ icon: "map-pin", name: "Location icon", x: 80, y: 884, width: 26, color: "steel" }),
      k.bound("area", { x: 120, y: 886, width: 616, fontSize: 15, color: "offwhite", lineHeight: 1.35 }),
      k.bound("sender", { x: 56, y: 978, width: 704, font: "mono", fontSize: 12, color: "steel" }),
    ]);
    return page;
  },
};

const severe: TemplateDef = {
  id: "severe-weather",
  name: "Severe weather notice",
  description: "High-contrast notice with the message on a light card.",
  width: 816,
  height: 1056,
  build: (ctx) => {
    const k = kit(ctx);
    const page = emptyPage(816, 1056, "slate", "Severe weather");
    const event = k.fitted("event", { x: 172, y: 92, width: 588, weight: 700, lineHeight: 1.05 }, 104, 26, 48);
    const message = k.fitted("message", { x: 88, y: 300, width: 640, weight: 700, color: "obsidian", lineHeight: 1.25 }, 420, 20, 46);
    const cardH = Math.max(message.height + 92, 300);
    const y = 256 + cardH + 36;
    page.elements = [
      shapeElement({ shape: "rect", name: "Top band", x: 0, y: 0, width: 816, height: 18, fill: "amber" }),
      iconElement({ icon: "cloud-lightning", name: "Storm icon", x: 56, y: 64, width: 96, color: "amber", strokeWidth: 1.8 }),
      label("Severe weather notice", { x: 172, y: 66, width: 588, color: "amber" }),
      event,
      shapeElement({ shape: "rect", name: "Message card", x: 56, y: 256, width: 704, height: cardH, fill: "offwhite", cornerRadius: 12 }),
      k.bound("language", { x: 88, y: 276, width: 640, fontSize: 14, weight: 600, color: "graphite" }),
      message,
      iconElement({ icon: "clock", name: "Clock icon", x: 56, y, width: 28, color: "amber" }),
      k.bound("expires", { x: 98, y: y + 2, width: 662, font: "mono", fontSize: 19, weight: 600, color: "offwhite" }),
      iconElement({ icon: "map-pin", name: "Location icon", x: 56, y: y + 50, width: 28, color: "amber" }),
      k.bound("area", { x: 98, y: y + 53, width: 662, fontSize: 16, color: "steel", lineHeight: 1.35 }),
      k.bound("sender", { x: 56, y: 982, width: 704, font: "mono", fontSize: 12, color: "steel" }),
    ];
    return page;
  },
};

const card: TemplateDef = {
  id: "community-card",
  name: "Community information card",
  description: "Half-sheet handout: two fit on one letter page.",
  width: 816,
  height: 528,
  build: (ctx) => {
    const k = kit(ctx);
    const page = emptyPage(816, 528, "offwhite", "Card");
    const event = k.fitted("event", { x: 28, y: 152, width: 196, weight: 700, uppercase: true, color: "offwhite", lineHeight: 1.08 }, 150, 18, 30);
    page.elements = [
      shapeElement({ shape: "rect", name: "Side column", x: 0, y: 0, width: 252, height: 528, fill: "crimson" }),
      iconElement({ icon: "megaphone", name: "Announcement icon", x: 28, y: 40, width: 84, color: "offwhite", strokeWidth: 1.8 }),
      event,
      iconElement({ icon: "clock", name: "Clock icon", x: 28, y: 372, width: 22, color: "offwhite" }),
      k.bound("expires", { x: 28, y: 402, width: 196, font: "mono", fontSize: 14, weight: 600, color: "offwhite", lineHeight: 1.35 }),
      k.bound("language", { x: 288, y: 40, width: 492, fontSize: 14, weight: 600, color: "crimson" }),
      k.fitted("message", { x: 288, y: 72, width: 492, weight: 700, color: "obsidian", lineHeight: 1.25 }, 300, 16, 34),
      shapeElement({ shape: "rect", name: "Rule", x: 288, y: 398, width: 492, height: 2, fill: "obsidian" }),
      k.bound("area", { x: 288, y: 414, width: 492, fontSize: 13, color: "graphite", lineHeight: 1.35 }),
    ];
    return page;
  },
};

const social: TemplateDef = {
  id: "social-warning",
  name: "Social media warning",
  description: "Square post for feeds and group chats.",
  width: 1080,
  height: 1080,
  build: (ctx) => {
    const k = kit(ctx);
    const page = emptyPage(1080, 1080, "obsidian", "Social post");
    const event = k.fitted("event", { x: 72, y: 76, width: 620, weight: 700, uppercase: true, color: "offwhite", background: "crimson", padding: 18, lineHeight: 1.1 }, 150, 26, 40);
    const top = event.y + event.height + 56;
    const message = k.fitted("message", { x: 72, y: top + 44, width: 936, weight: 700, lineHeight: 1.22 }, 860 - (top + 44), 28, 76);
    page.elements = [
      shapeElement({ shape: "ellipse", name: "Glow", x: 640, y: -260, width: 760, height: 760, fill: "crimson", opacity: 0.14 }),
      iconElement({ icon: "siren", name: "Siren icon", x: 900, y: 68, width: 108, color: "crimson", strokeWidth: 1.6 }),
      event,
      k.bound("language", { x: 72, y: top, width: 936, fontSize: 24, weight: 600, color: "amber" }),
      message,
      shapeElement({ shape: "rect", name: "Rule", x: 72, y: 884, width: 936, height: 2, fill: "ash" }),
      iconElement({ icon: "clock", name: "Clock icon", x: 72, y: 912, width: 34, color: "amber" }),
      k.bound("expires", { x: 122, y: 914, width: 886, font: "mono", fontSize: 26, weight: 600, color: "amber" }),
      k.bound("area", { x: 72, y: 966, width: 936, fontSize: 20, color: "steel", lineHeight: 1.3 }),
    ];
    return page;
  },
};

const poster: TemplateDef = {
  id: "multilingual-poster",
  name: "Printable multilingual poster",
  description: "Tabloid poster: the checked translation above the English source.",
  width: 1056,
  height: 1632,
  build: (ctx) => {
    const k = kit(ctx);
    const page = emptyPage(1056, 1632, "offwhite", "Poster");
    const event = k.fitted("event", { x: 204, y: 96, width: 780, weight: 700, uppercase: true, color: "offwhite", lineHeight: 1.02 }, 150, 36, 72);
    const message = k.fitted("message", { x: 72, y: 420, width: 912, weight: 700, color: "obsidian", lineHeight: 1.24 }, 560, 26, 64);
    const mid = Math.max(message.y + message.height + 48, 900);
    const source = k.fitted("source", { x: 72, y: mid + 84, width: 912, weight: 600, color: "graphite", lineHeight: 1.32 }, 1430 - (mid + 84), 18, 34);
    page.elements = [
      shapeElement({ shape: "rect", name: "Header band", x: 0, y: 0, width: 1056, height: 312, fill: "obsidian" }),
      iconElement({ icon: "triangle-alert", name: "Warning icon", x: 72, y: 84, width: 108, color: "amber", strokeWidth: 1.8 }),
      label("Emergency information", { x: 204, y: 66, width: 780, color: "amber", fontSize: 15 }),
      event,
      k.bound("expires", { x: 204, y: 252, width: 780, font: "mono", fontSize: 22, weight: 600, color: "amber" }),
      k.bound("language", { x: 72, y: 356, width: 912, fontSize: 20, weight: 700, color: "offwhite", background: "crimson", padding: 10 }),
      message,
      shapeElement({ shape: "rect", name: "Rule", x: 72, y: mid, width: 912, height: 3, fill: "obsidian" }),
      textElement({ text: "English", name: "English label", x: 72, y: mid + 28, width: 912, fontSize: 20, weight: 700, color: "offwhite", background: "graphite", padding: 10 }),
      source,
      iconElement({ icon: "map-pin", name: "Location icon", x: 72, y: 1462, width: 30, color: "crimson" }),
      k.bound("area", { x: 116, y: 1464, width: 868, fontSize: 18, color: "graphite", lineHeight: 1.35 }),
      k.bound("sender", { x: 72, y: 1528, width: 912, font: "mono", fontSize: 14, color: "graphite" }),
    ];
    return page;
  },
};

const announcement: TemplateDef = {
  id: "public-announcement",
  name: "Public information announcement",
  description: "Wide slide for lobby screens and briefings.",
  width: 1280,
  height: 720,
  build: (ctx) => {
    const k = kit(ctx);
    const page = emptyPage(1280, 720, "obsidian", "Announcement");
    const event = k.fitted("event", { x: 56, y: 216, width: 328, weight: 700, lineHeight: 1.08 }, 140, 22, 40);
    const y = event.y + event.height + 28;
    page.elements = [
      shapeElement({ shape: "rect", name: "Side panel", x: 0, y: 0, width: 440, height: 720, fill: "slate" }),
      shapeElement({ shape: "rect", name: "Accent", x: 440, y: 0, width: 4, height: 720, fill: "signal" }),
      iconElement({ icon: "megaphone", name: "Announcement icon", x: 56, y: 64, width: 88, color: "signal", strokeWidth: 1.8 }),
      label("Public information", { x: 56, y: 184, width: 328, color: "signal" }),
      event,
      iconElement({ icon: "clock", name: "Clock icon", x: 56, y, width: 22, color: "amber" }),
      k.bound("expires", { x: 88, y: y + 1, width: 296, font: "mono", fontSize: 15, weight: 600, color: "amber", lineHeight: 1.35 }),
      iconElement({ icon: "map-pin", name: "Location icon", x: 56, y: y + 60, width: 22, color: "steel" }),
      k.bound("area", { x: 88, y: y + 61, width: 296, fontSize: 14, color: "steel", lineHeight: 1.4 }),
      k.bound("language", { x: 508, y: 72, width: 708, fontSize: 18, weight: 600, color: "amber" }),
      k.fitted("message", { x: 508, y: 112, width: 708, weight: 700, lineHeight: 1.24 }, 500, 20, 50),
    ];
    return page;
  },
};

export const TEMPLATES: TemplateDef[] = [flyer, flood, severe, card, social, poster, announcement];

export function templateById(id: string | null | undefined): TemplateDef | null {
  return TEMPLATES.find((t) => t.id === id) ?? null;
}

export const DEFAULT_TEMPLATE_ID = flood.id;
