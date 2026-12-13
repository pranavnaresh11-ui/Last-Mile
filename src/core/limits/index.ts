// Character limits and encoding (BUILD_SPEC section 10, task A-002).
// Isomorphic: no server-only imports, no fetch, no React. Pure functions only.
import type { CharCount, Format } from "@/contracts";
import { gsm7Cost } from "./gsm";

export const FORMAT_LIMITS: Record<
  Format,
  { limit: number | null; unit: "characters" | "seconds" | "segments"; note: string }
> = {
  wea360: { limit: 360, unit: "characters", note: "Standard phone-alert maximum (47 CFR 10.430)." },
  wea90: {
    limit: 90,
    unit: "characters",
    note: "Legacy limit on network parts that cannot carry 360. The FCC has proposed retiring it. Used here as a stress test.",
  },
  sms: {
    limit: 2,
    unit: "segments",
    note: "Our choice: at most 2 SMS segments (GSM-7: 160 per single segment, 153 per segment when split; UCS-2: 70 single, 67 split).",
  },
  radio: { limit: 30, unit: "seconds", note: "Our choice: about 30 seconds read aloud (estimated)." },
  flyer: { limit: 600, unit: "characters", note: "Our choice: short enough for a one-page flyer in large type." },
};

/** Default read-aloud rates. Both are labeled estimates in the UI. */
export const DEFAULT_WORDS_PER_SECOND = 2.5;
export const DEFAULT_CHARS_PER_SECOND = 4;

const SMS = {
  GSM7: { single: 160, split: 153 },
  UCS2: { single: 70, split: 67 },
} as const;

/** Scripts written without spaces between words: radio time is estimated from graphemes. */
const NO_SPACE_SCRIPT = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Khmer}\p{Script=Lao}\p{Script=Myanmar}]/u;
const LETTER = /\p{L}/u;

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

function nfc(text: string): string {
  return text.normalize("NFC");
}

/** User-perceived characters of the NFC-normalized text (Intl.Segmenter). */
export function graphemes(text: string): string[] {
  return Array.from(segmenter.segment(nfc(text)), (s) => s.segment);
}

/** GSM-7 if every character is in the GSM 03.38 basic set or extension table, otherwise UCS-2. */
export function detectEncoding(text: string): "GSM7" | "UCS2" {
  for (const ch of nfc(text)) {
    if (gsm7Cost(ch) === null) return "UCS2";
  }
  return "GSM7";
}

/** SMS length in the units of its encoding: septets for GSM-7 (extension chars count 2), UTF-16 code units for UCS-2. */
function smsLength(text: string, encoding: "GSM7" | "UCS2"): number {
  if (encoding === "UCS2") return text.length;
  let n = 0;
  for (const ch of text) n += gsm7Cost(ch) ?? 0;
  return n;
}

function segmentsFor(length: number, encoding: "GSM7" | "UCS2"): number {
  const { single, split } = SMS[encoding];
  if (length === 0) return 0;
  if (length <= single) return 1;
  return Math.ceil(length / split);
}

/** Number of SMS segments the text needs. */
export function smsSegments(text: string): number {
  const t = nfc(text);
  const encoding = detectEncoding(t);
  return segmentsFor(smsLength(t, encoding), encoding);
}

function words(text: string): string[] {
  return text.split(/\s+/u).filter((w) => w.length > 0);
}

/** True when most letters belong to a script written without spaces between words. */
function isNoSpaceScript(text: string): boolean {
  let letters = 0;
  let noSpace = 0;
  for (const ch of text) {
    if (!LETTER.test(ch)) continue;
    letters += 1;
    if (NO_SPACE_SCRIPT.test(ch)) noSpace += 1;
  }
  return letters > 0 && noSpace * 2 > letters;
}

type RadioOpts = { wordsPerSecond?: number; charsPerSecond?: number };

/** Estimated seconds to read the text aloud. */
function radioSeconds(text: string, opts?: RadioOpts): number {
  if (isNoSpaceScript(text)) {
    return graphemes(text).length / (opts?.charsPerSecond ?? DEFAULT_CHARS_PER_SECOND);
  }
  return words(text).length / (opts?.wordsPerSecond ?? DEFAULT_WORDS_PER_SECOND);
}

export function getFormatLimit(format: Format): (typeof FORMAT_LIMITS)[Format] {
  return FORMAT_LIMITS[format];
}

export function countText(text: string, format: Format, opts?: RadioOpts): CharCount {
  const t = nfc(text);
  const g = graphemes(t).length;
  const encoding = detectEncoding(t);
  const segments = segmentsFor(smsLength(t, encoding), encoding);
  const { limit, unit } = FORMAT_LIMITS[format];

  let measured: number;
  if (unit === "segments") measured = segments;
  else if (unit === "seconds") measured = Math.round(radioSeconds(t, opts) * 10) / 10;
  else measured = g;

  return {
    graphemes: g,
    codeUnits: t.length,
    words: words(t).length,
    encoding,
    smsSegments: segments,
    limit,
    unit,
    measured,
    overBy: limit === null ? 0 : Math.max(0, measured - limit),
  };
}

/** Index (in graphemes) of the first grapheme past the allowed prefix, or null if everything fits. */
function cutIndex(gs: string[], format: Format): number | null {
  const { limit, unit } = FORMAT_LIMITS[format];
  if (limit === null) return null;

  if (unit === "characters") return gs.length > limit ? limit : null;

  if (unit === "segments") {
    const text = gs.join("");
    const encoding = detectEncoding(text);
    if (segmentsFor(smsLength(text, encoding), encoding) <= limit) return null;
    const { single, split } = SMS[encoding];
    const max = limit === 1 ? single : limit * split;
    let used = 0;
    for (let i = 0; i < gs.length; i += 1) {
      used += smsLength(gs[i] ?? "", encoding);
      if (used > max) return i;
    }
    return null;
  }

  // seconds (radio): keep whole words, or graphemes for no-space scripts.
  const text = gs.join("");
  if (isNoSpaceScript(text)) {
    const maxGraphemes = Math.floor(limit * DEFAULT_CHARS_PER_SECOND);
    return gs.length > maxGraphemes ? maxGraphemes : null;
  }
  const maxWords = Math.floor(limit * DEFAULT_WORDS_PER_SECOND);
  let wordCount = 0;
  let inWord = false;
  for (let i = 0; i < gs.length; i += 1) {
    const isSpace = /^\s+$/u.test(gs[i] ?? "");
    if (!isSpace && !inWord) {
      wordCount += 1;
      if (wordCount > maxWords) return i;
    }
    inWord = !isSpace;
  }
  return null;
}

/** What a phone (or channel) would cut at the limit. Never splits a grapheme. */
export function truncateToLimit(
  text: string,
  format: Format,
): { kept: string; cut: string; cutIndexGrapheme: number | null } {
  const gs = graphemes(text);
  const idx = cutIndex(gs, format);
  if (idx === null) return { kept: gs.join(""), cut: "", cutIndexGrapheme: null };
  return { kept: gs.slice(0, idx).join(""), cut: gs.slice(idx).join(""), cutIndexGrapheme: idx };
}
