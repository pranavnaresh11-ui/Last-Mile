// County-list rule for the "Places kept" check (R-B-4 item 3, A-018). Pure and isomorphic.
// A candidate that lists the alert's counties instead of the source's headline place name still keeps the place:
// every county it names must belong to the alert, and together they must cover all of the alert's counties.

/** One affected county; `names` are accepted spellings, e.g. ["New York", "Manhattan"] for "New York (Manhattan)". */
export interface AreaCounty {
  names: string[];
  state: string | null;
}

export interface AreaCounties {
  /** The alert's own affected counties (from its areaDesc). */
  counties: AreaCounty[];
  /** Names of other counties in the same state(s), from data/census; naming one of these fails the rule. */
  others: string[];
}

export interface CountyCoverResult {
  ok: boolean;
  matched: string[];
  missing: string[];
  outside: string[];
}

/** Parses NWS areaDesc: "Bronx [NY], Kings [NY], New York (Manhattan) [NY]" or "Bronx; Kings; Queens". */
export function parseAreaDesc(areaDesc: string | null | undefined): AreaCounty[] {
  if (!areaDesc?.trim()) return [];
  const out: AreaCounty[] = [];
  const withState = [...areaDesc.matchAll(/([^[\];,]+?)\s*\[([A-Z]{2})\]/g)];
  const parts =
    withState.length > 0
      ? withState.map((m) => ({ raw: m[1] ?? "", state: (m[2] ?? null) as string | null }))
      : areaDesc.split(/[;,]/).map((raw) => ({ raw, state: null as string | null }));
  for (const { raw, state } of parts) {
    const paren = raw.match(/^\s*(.*?)\s*\(([^)]*)\)\s*$/);
    const names = (paren ? [paren[1] ?? "", paren[2] ?? ""] : [raw])
      .map((n: string) => n.replace(/\b(?:county|parish|borough)\b/gi, "").replace(/\s+/g, " ").trim())
      .filter(Boolean);
    if (names.length) out.push({ names, state });
  }
  return out;
}

const norm = (s: string) => s.normalize("NFC").toLowerCase().replace(/\s+/g, " ");

function mentions(cand: string, name: string): boolean {
  const n = norm(name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\p{N}])${n}(?![\\p{L}\\p{N}])`, "u").test(cand);
}

/** Null when the alert has no county list (caller keeps the plain place-name behaviour). */
export function countyCover(candidateText: string, area: AreaCounties | null | undefined): CountyCoverResult | null {
  if (!area || area.counties.length === 0) return null;
  const cand = norm(candidateText);
  const own = new Set(area.counties.flatMap((c) => c.names.map(norm)));
  const matched: string[] = [];
  const missing: string[] = [];
  for (const c of area.counties) (c.names.some((n) => mentions(cand, n)) ? matched : missing).push(c.names[0] ?? "");
  const outside = [...new Set(area.others.filter((o) => !own.has(norm(o)) && mentions(cand, o)))];
  return { ok: missing.length === 0 && outside.length === 0, matched, missing, outside };
}
