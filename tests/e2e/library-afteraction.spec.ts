import { expect, test } from "@playwright/test";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import exportOk from "../../src/contracts/fixtures/export-ok.json";
import { expectNoGreenPass, watchErrors } from "./helpers";

test("Preparedness library filters FCC templates and opens one in Preparedness Mode", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/prepare/library");
  await expect(page.getByRole("heading", { level: 1, name: "Preparedness library" })).toBeVisible();
  await page.getByRole("combobox", { name: "Hazard" }).selectOption({ label: "Hazardous Materials Warning" });
  await page.getByRole("combobox", { name: "Language" }).selectOption({ label: "Vietnamese" });
  await expect(page.getByText("Showing 1 of 270 templates.")).toBeVisible();
  const card = page.locator('[data-template="hazardous_materials_warning:vi"]');
  await expect(card.locator('p[lang="vi"]')).toBeVisible();
  await card.getByRole("link", { name: /Open Hazardous Materials Warning in Preparedness Mode/ }).click();
  await expect(page).toHaveURL(/\/prepare\?template=hazardous_materials_warning&lang=vi$/);
  await expect(page.getByRole("heading", { level: 1, name: "Preparedness Mode" })).toBeVisible();
  await expect(page.getByText(/Opened from the preparedness library: Hazardous Materials Warning/)).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Sample warning" })).toHaveValue("hazardous_materials_warning");
  await expect(page.getByRole("textbox", { name: /English source/ })).toHaveValue(/Drawn area/);
  await expect(page.getByRole("combobox", { name: "Language" })).toHaveValue("vi");
  expect(errors()).toEqual([]);
});

test("Keep the do not drill scores only real answers", async ({ page }) => {
  await page.goto("/prepare/library/drills");
  await expect(page.getByRole("heading", { level: 1, name: /Keep the .do not. drill/ })).toBeVisible();
  await expect(page.getByText(/Your score: No answers yet/)).toBeVisible();
  const first = page.locator("ol > li").first();
  await first.getByRole("radio", { name: "Version A" }).check();
  await expect(page.getByText(/Your score: [01] of 1 answered correctly/)).toBeVisible();
  await expect(first.getByText(/is the FCC.s official translation/)).toBeVisible();
  // The first answer is final.
  await expect(first.getByRole("radio", { name: "Version B" })).toBeDisabled();
});

test("After-action report reads records in the browser and downloads Markdown", async ({ page }) => {
  await page.goto("/report");
  await expect(page.getByRole("heading", { level: 1, name: "After-action report" })).toBeVisible();
  await expect(page.getByText("No records loaded yet")).toBeVisible();
  const text = "Không lái xe qua đường ngập nước.";
  const record = { ...exportOk.record, languageCode: "vi", text, textHash: bytesToHex(sha256(utf8ToBytes(text.normalize("NFC")))) };
  await page.getByLabel("Verification record files (.json)").setInputFiles([
    { name: "real.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(record)) },
    { name: "sample.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(exportOk)) },
    { name: "junk.json", mimeType: "application/json", buffer: Buffer.from("{nope") },
  ]);
  await expect(page.getByText("junk.json:")).toBeVisible();
  await expect(page.getByText("Not valid JSON.")).toBeVisible();
  await expect(page.getByText("1 match, 0 do not match, 1 sample data")).toBeVisible();
  await expect(page.getByText("Matches the text (re-computed in this browser)")).toBeVisible();
  await expect(page.getByText("All zeros: sample data, not a real export")).toBeVisible();
  await expect(page.getByText(/^Not counted: sample data/)).toBeVisible();
  await expect(page.getByText("Passed automated checks", { exact: true })).toHaveCount(1);
  await expect(page.getByText(/Not available yet: delivery and acknowledgement/)).toBeVisible();
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download as Markdown" }).click()]);
  expect(dl.suggestedFilename()).toMatch(/^lastmile-after-action-\d{8}T\d{6}\.md$/);
});

test("After-action report shows no pass badge before any record is loaded", async ({ page }) => {
  await page.goto("/report");
  await expectNoGreenPass(page);
});

for (const path of ["/prepare/library", "/prepare/library/drills", "/report"]) {
  test(`a11y basics: ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("h1")).toHaveCount(1);
    const levels = await page.locator("h1, h2, h3, h4, h5, h6").evaluateAll((hs) => hs.map((h) => Number(h.tagName[1])));
    levels.forEach((lv, i) => {
      if (i > 0) expect(lv).toBeLessThanOrEqual((levels[i - 1] ?? 0) + 1);
    });
    const unnamed = await page.locator("button, a[href], select, input").evaluateAll((els) =>
      els.filter((e) => !(e.getAttribute("aria-label") || e.closest("label") || e.textContent?.trim())).map((e) => e.outerHTML.slice(0, 120)),
    );
    expect(unnamed).toEqual([]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
}
