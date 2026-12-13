import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page } from "@playwright/test";

/** The Ida replay used everywhere in the demo flow (spec 8). */
export const IDA_ID = "demo-ida-nyc-2021";
/** The incident workspace (was /alerts/[id] before the redesign; the old path redirects here). */
export const IDA = `/incidents/${IDA_ID}`;
/** The translation and verification workspace (was /alerts/[id]/studio; the old path redirects here). */
export const TRANSLATE = `/translate/${IDA_ID}`;
export const STUDIO_BN = `${TRANSLATE}?lang=bn&format=wea360`;

/** Collect console errors and failed same-origin requests for a page. */
export function watchErrors(page: Page): () => string[] {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const t = m.text();
    // Map tiles come from a third-party CDN; their availability is not ours to test.
    if (/openfreemap|tile|maplibre|Failed to load resource/i.test(t)) return;
    errors.push(t);
  });
  page.on("pageerror", (e) => errors.push(e.message));
  return () => errors;
}

/** The labels a placeholder/stub result must never be shown with. */
export async function expectNoGreenPass(page: Page) {
  await expect(page.getByText("Passed automated checks", { exact: true })).toHaveCount(0);
}

/** The page must not scroll sideways (phone layouts). */
export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const main = document.querySelector("main");
    if (!main) return 0;
    return main.scrollWidth - main.clientWidth;
  });
  expect(overflow).toBeLessThanOrEqual(1);
}

/**
 * Whether the real model checks can run: GEMINI_API_KEY in the test runner's environment or in .env.local
 * (the server reads the same file). Only presence is checked; the key is never read into output.
 */
export function hasGeminiKey(): boolean {
  if (process.env.GEMINI_API_KEY?.trim()) return true;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require("node:fs") as typeof import("node:fs");
    return /^\s*GEMINI_API_KEY\s*=\s*\S+/m.test(fs.readFileSync(".env.local", "utf8"));
  } catch {
    return false;
  }
}

export const NO_KEY_SKIP = "B-014 part 2 needs the real model checks: set GEMINI_API_KEY in .env.local (never commit it).";
export const STUDIO_VI = `${TRANSLATE}?lang=vi&format=wea360`;

/**
 * The Ida headline numbers as the server computes them today. Tests compare the page
 * against /api/impact instead of hard-coding values, because the Census build can change.
 */
export async function idaHeadline(page: Page): Promise<{ est: string; low: string; high: string }> {
  const res = await page.request.post("/api/impact", { data: { alertId: "demo-ida-nyc-2021", mode: "demo" } });
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  const e = body.totals.lepOtherThanSpanish as { estimate: number; low: number; high: number };
  const f = (n: number) => new Intl.NumberFormat("en-US").format(Math.round(n));
  return { est: f(e.estimate), low: f(e.low), high: f(e.high) };
}

export const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/* ---------- the demo's precomputed verdicts (data/demo/compose/<lang>-<format>.json) ---------- */

/**
 * One precomputed demo result as the server will serve it. Tests pick their pass / fail cases from these
 * files instead of hard-coding which language or format passed: a re-run of the precompute (new model,
 * new prompt) can flip any verdict, and the tests must follow the data.
 */
export interface DemoResult {
  lang: string;
  format: "wea360" | "wea90" | "sms" | "radio";
  status: string;
  finalStatus: string;
  attempts: number;
  /** Workspace URL for this language and format, in demo mode. */
  url: string;
}

const DEMO_DIR = join(process.cwd(), "data", "demo", "compose");
const FORMAT_ORDER = ["wea360", "wea90", "sms", "radio"] as const;

export function demoResults(): DemoResult[] {
  const out: DemoResult[] = [];
  for (const file of readdirSync(DEMO_DIR)) {
    const m = file.match(/^([a-z]{2,3}(?:-[A-Za-z]+)?)-(wea360|wea90|sms|radio)\.json$/);
    if (!m) continue;
    const d = JSON.parse(readFileSync(join(DEMO_DIR, file), "utf8"));
    const lang = m[1]!;
    const format = m[2] as DemoResult["format"];
    out.push({ lang, format, status: d.status, finalStatus: d.final.status, attempts: d.attempts.length, url: `${TRANSLATE}?lang=${lang}&format=${format}&mode=demo` });
  }
  return out.sort((a, b) => FORMAT_ORDER.indexOf(a.format) - FORMAT_ORDER.indexOf(b.format) || a.lang.localeCompare(b.lang));
}

/** First demo result (phone-alert formats first) matching the predicate; fails the test clearly when none does. */
export function demoWhere(pred: (r: DemoResult) => boolean, what: string): DemoResult {
  const hit = demoResults().find(pred);
  if (!hit) throw new Error(`No precomputed demo result is ${what} (data/demo/compose). Update the test to the new demo data.`);
  return hit;
}

export const isDemoPass = (r: DemoResult) => r.status === "passed_automated" && r.finalStatus === "passed_automated";
export const isDemoFail = (r: DemoResult) => r.status === "failed" && r.finalStatus === "failed";
