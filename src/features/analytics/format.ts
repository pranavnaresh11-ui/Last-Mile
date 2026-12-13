import type { Rate } from "@/contracts";

const ET = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

/** One timestamp format for the whole screen: "Dec 13, 2026, 9:40 AM ET". Unparseable input is shown as it is. */
export function formatEt(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${ET.format(d)} ET`;
}

const f1 = (x: number) => x.toFixed(1);

/**
 * Percent with one decimal that never flatters the gate (AGENTS.md 7.9).
 * A "good" rate (errors caught) is rounded down; a "bad" rate (errors missed, clean text blocked) is rounded up.
 */
export function pctOf(rate: number | null, kind: "good" | "bad"): string | null {
  if (rate === null || !Number.isFinite(rate)) return null;
  const scaled = rate * 1000;
  // 1e-6 guards against 0.975 * 1000 = 974.9999 style float error flipping a digit.
  const v = kind === "good" ? Math.floor(scaled + 1e-6) / 10 : Math.ceil(scaled - 1e-6) / 10;
  return `${f1(Math.min(100, Math.max(0, v)))}%`;
}

/** "95% CI 87.1 to 99.5%". The interval is always shown at its widest: low end down, high end up. */
export function ciText(r: Rate): string | null {
  if (r.ciLow === null || r.ciHigh === null) return null;
  const low = Math.floor(r.ciLow * 1000 + 1e-6) / 10;
  const high = Math.ceil(r.ciHigh * 1000 - 1e-6) / 10;
  return `95% CI ${f1(Math.max(0, low))} to ${f1(Math.min(100, high))}%`;
}

/** "39 of 40" */
export function countOf(r: Rate): string {
  return `${r.k} of ${r.n}`;
}

/** Short git sha for display; anything that is not a hex sha is shown as it is. */
export function shortSha(sha: string): string {
  return /^[0-9a-f]{8,}$/i.test(sha) ? sha.slice(0, 7) : sha;
}
