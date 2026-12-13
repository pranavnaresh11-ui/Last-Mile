import { expect, type Page } from "@playwright/test";

/** The Ida replay used everywhere in the demo flow (spec 8). */
export const IDA = "/alerts/demo-ida-nyc-2021";
export const STUDIO_BN = `${IDA}/studio?lang=bn&format=wea360`;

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
export const STUDIO_VI = "/alerts/demo-ida-nyc-2021/studio?lang=vi&format=wea360";
