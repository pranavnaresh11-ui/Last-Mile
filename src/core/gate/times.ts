// Time parsing for the `times` and `numbers` rule checks. Pure.
// Handles "11:45 PM", "11 PM", "11:45" and the NWS product style "1130 PM".

export interface SourceTime {
  raw: string;
  hour12: number | null; // 1-12 when AM/PM is given
  hour24: number; // 0-23
  minute: number;
  meridiem: "am" | "pm" | null;
}

const WITH_MERIDIEM = /(?<![\d:])(\d{1,2})(?::(\d{2})|(\d{2}))?\s*(a\.?\s?m\.?|p\.?\s?m\.?)(?![\p{L}])/giu;
const BARE_24H = /(?<![\d:])([01]?\d|2[0-3]):([0-5]\d)(?![\d:])/g;

export function parseTimes(source: string): SourceTime[] {
  const out: SourceTime[] = [];
  const taken: [number, number][] = [];
  for (const m of source.matchAll(WITH_MERIDIEM)) {
    const h = Number(m[1]);
    const min = Number(m[2] ?? m[3] ?? "0");
    if (h < 1 || h > 12 || min > 59) continue;
    const meridiem = m[4]!.toLowerCase().startsWith("p") ? "pm" : "am";
    const hour24 = meridiem === "pm" ? (h % 12) + 12 : h % 12;
    out.push({ raw: m[0], hour12: h, hour24, minute: min, meridiem });
    taken.push([m.index, m.index + m[0].length]);
  }
  for (const m of source.matchAll(BARE_24H)) {
    if (taken.some(([s, e]) => m.index < e && s < m.index + m[0].length)) continue;
    out.push({ raw: m[0], hour12: null, hour24: Number(m[1]), minute: Number(m[2]), meridiem: null });
  }
  return out;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Clock forms that count as the same time in a candidate (12-hour and 24-hour; colon, dot, "h", or compact). */
export function clockForms(t: SourceTime): string[] {
  const hours = new Set<number>([t.hour24]);
  if (t.hour12 !== null) hours.add(t.hour12);
  else if (t.hour24 > 12) hours.add(t.hour24 - 12);
  const forms = new Set<string>();
  for (const h of hours) {
    for (const hs of new Set([String(h), pad(h)])) {
      forms.add(`${hs}:${pad(t.minute)}`);
      forms.add(`${hs}.${pad(t.minute)}`);
      forms.add(`${hs}h${pad(t.minute)}`);
      forms.add(`${hs}${pad(t.minute)}`);
      if (t.minute === 0) forms.add(hs);
    }
  }
  return [...forms];
}

/** True if the normalized candidate contains one of the forms as a standalone number token. */
export function containsClock(normalizedCandidate: string, forms: string[]): boolean {
  return forms.some((f) => {
    const re = new RegExp(`(?<![\\d:.])${f.replace(".", "\\.")}(?![\\d]|:\\d)`, "u");
    return re.test(normalizedCandidate);
  });
}

/** True if the candidate uses the 24-hour form of a PM (or midnight-hour AM) time. */
export function uses24HourForm(normalizedCandidate: string, t: SourceTime): boolean {
  if (t.hour12 === null || t.hour12 === t.hour24) return false;
  const h = t.hour24;
  return containsClock(normalizedCandidate, [`${h}:${pad(t.minute)}`, `${pad(h)}:${pad(t.minute)}`, `${pad(h)}${pad(t.minute)}`, `${h}h${pad(t.minute)}`]);
}
