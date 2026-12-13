import type { FontKey, TextElement } from "../model";

/**
 * Canvas text cannot read CSS variables, so the font stacks are resolved once from the document:
 * next/font exposes Inter and Geist Mono as --font-sans and --font-geist-mono on <html>.
 */
export type FontStacks = Record<FontKey, string>;

const SYSTEM = 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Bengali", "Kohinoor Bangla", "Nirmala UI", sans-serif';

export const FALLBACK_STACKS: FontStacks = {
  inter: SYSTEM,
  system: SYSTEM,
  serif: 'Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
};

export function resolveFontStacks(): FontStacks {
  if (typeof document === "undefined") return FALLBACK_STACKS;
  const css = getComputedStyle(document.documentElement);
  const sans = css.getPropertyValue("--font-sans").trim();
  const mono = css.getPropertyValue("--font-geist-mono").trim();
  return {
    ...FALLBACK_STACKS,
    inter: sans && !sans.startsWith("var(") ? `${sans}, ${SYSTEM}` : SYSTEM,
    mono: mono && !mono.startsWith("var(") ? `${mono}, ${FALLBACK_STACKS.mono}` : FALLBACK_STACKS.mono,
  };
}

/** Waits for the web fonts the canvas draws with, so the first paint and every export use them. */
export async function loadCanvasFonts(stacks: FontStacks): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  const wanted = [`400 16px ${stacks.inter}`, `600 16px ${stacks.inter}`, `700 16px ${stacks.inter}`, `400 16px ${stacks.mono}`, `600 16px ${stacks.mono}`];
  await Promise.allSettled(wanted.map((f) => document.fonts.load(f)));
  await document.fonts.ready;
}

export function konvaFontStyle(el: Pick<TextElement, "weight" | "italic">): string {
  return `${el.italic ? "italic " : ""}${el.weight}`;
}

/** Latin text (including Vietnamese) can be letter-spaced; other scripts would lose their shaping. */
const SPACEABLE = /^[\u0000-ɏḀ-ỿ -⁯₠-₿]*$/;

export function safeLetterSpacing(text: string, spacing: number): number {
  return spacing !== 0 && SPACEABLE.test(text) ? spacing : 0;
}

/** The text as drawn. The linked message is never case-changed: it is shown exactly as checked. */
export function displayText(el: Pick<TextElement, "text" | "uppercase" | "binding">): string {
  return el.uppercase && el.binding !== "message" ? el.text.toLocaleUpperCase("en-US") : el.text;
}
