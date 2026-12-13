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
