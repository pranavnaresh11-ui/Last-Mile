import { expect, test } from "@playwright/test";
import { IDA, STUDIO_BN } from "./helpers";

const PAGES = [
  "/overview",
  "/incidents?mode=demo",
  `${IDA}?mode=demo`,
  `${STUDIO_BN}&mode=demo`,
  "/analytics/check",
  "/translate/check",
  "/analytics",
  "/prepare",
  "/planned",
  // Screens that are still being built: the shell, the header and an honest empty state.
  "/map",
  "/translate",
  "/studio",
  "/organization",
  "/settings",
];

for (const path of PAGES) {
  test(`a11y basics: ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("main")).toBeVisible();
    // One h1, and no skipped heading levels.
    await expect(page.locator("h1")).toHaveCount(1);
    const levels = await page.locator("h1, h2, h3, h4, h5, h6").evaluateAll((hs) => hs.map((h) => Number(h.tagName[1])));
    levels.forEach((lv, i) => {
      if (i > 0) expect(lv, `heading ${i} after h${levels[i - 1]}`).toBeLessThanOrEqual((levels[i - 1] ?? 0) + 1);
    });
    // Every button and link has an accessible name.
    const unnamed = await page.locator("button, a[href]").evaluateAll((els) =>
      els
        .filter((e) => !(e.getAttribute("aria-label") || e.getAttribute("aria-labelledby") || e.textContent?.trim() || e.getAttribute("title")))
        .map((e) => e.outerHTML.slice(0, 120)),
    );
    expect(unnamed).toEqual([]);
    // No sideways scroll on the whole document (phone project runs this at phone width).
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
}

test("Studio: the draft box is labelled and Bengali text is marked lang=bn, including the phone preview", async ({ page }) => {
  await page.goto(`${STUDIO_BN}&mode=demo`);
  const box = page.getByRole("textbox", { name: /Draft in Bengali/ });
  await expect(box).toHaveAttribute("lang", "bn");
  await box.fill("প্লাবিত রাস্তায় গাড়ি চালাবেন না।");
  await expect(page.getByRole("figure", { name: "Phone preview" }).locator('[lang="bn"]')).toHaveText(/চালাবেন/);
});

test("Honesty: Bengali and Vietnamese words in the sourced docs carry lang", async ({ page }) => {
  await page.goto("/analytics");
  await expect(page.locator('code[lang="bn"]').first()).toBeAttached();
  await expect(page.locator('code[lang="vi"]').first()).toBeAttached();
});
