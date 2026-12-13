import { expect, test, type Page } from "@playwright/test";
import { NO_KEY_SKIP, STUDIO_BN, STUDIO_VI, demoWhere, expectNoGreenPass, hasGeminiKey, isDemoPass } from "./helpers";

// B-014 part 2: flows that need the real gate (C3) and, for a pass, the real model checks.
// A text Lane B could check against the Ida source would have to be invented, so a pass comes only from
// the server: a stored demo draft that passed (picked from data/demo/compose, never a fixed language).

const TEXT = "Queens County-এ 11:45 PM EDT পর্যন্ত আকস্মিক বন্যা সতর্কতা। এখনই উঁচু স্থানে যান। প্লাবিত রাস্তায় গাড়ি চালাবেন না।";

test("no key: the real check runs the rules and says plainly that the AI check did not run", async ({ page }) => {
  test.skip(hasGeminiKey(), "Only meaningful without GEMINI_API_KEY.");
  await page.goto(STUDIO_BN);
  await page.getByRole("textbox", { name: /^Draft in / }).fill(TEXT);
  await page.getByRole("button", { name: "Check this text" }).click();
  // Rows that could not run are grouped together (collapsed under a failure, with a summary line above).
  await expect(page.getByTestId("could-not-run-summary")).toBeVisible({ timeout: 45_000 });
  const notRun = page.locator('[data-group="not_run"] > button');
  if ((await notRun.getAttribute("aria-expanded")) === "false") await notRun.click();
  await expect(page.getByText("model check unavailable (no API key)").first()).toBeVisible();
  await expect(page.getByText("No back-translation (the AI check did not run).")).toBeVisible();
  await expect(page.getByTestId("could-not-run-summary")).toBeVisible();
  await expectNoGreenPass(page);
  await expect(page.getByRole("button", { name: "Prepare export" })).toHaveCount(0);
});

/** Loads the server's demo draft and returns true only if the server passed it. */
async function serverPass(page: Page): Promise<boolean> {
  await page.goto(demoWhere(isDemoPass, "a pass").url);
  await page.getByRole("button", { name: /Load precomputed draft and checks/ }).click();
  const verdict = page.getByTestId("gate-verdict");
  await expect(verdict.or(page.getByText("The draft could not be prepared")).first()).toBeVisible({ timeout: 60_000 });
  return (await verdict.getAttribute("data-gate-status")) === "passed_automated";
}

/** Submits the passing version for review and approves it (sample reviewer, this browser only). */
async function approve(page: Page) {
  await page.getByRole("button", { name: "Submit for review" }).click();
  await page.getByRole("button", { name: "Approve this version" }).click();
}

// A stored demo pass (real models, stored), so these run with no key.
test.describe("with the precomputed demo pass (no key needed)", () => {
  test.describe.configure({ timeout: 120_000 });

  test("a real pass plus an approval opens export; any edit closes it again", async ({ page }) => {
    expect(await serverPass(page)).toBe(true);
    await expect(page.getByRole("button", { name: "Prepare export" })).toHaveCount(0);
    await approve(page);
    await expect(page.getByRole("button", { name: "Prepare export" })).toBeVisible();
    await page.getByRole("textbox", { name: /^Draft in / }).press("End");
    await page.getByRole("textbox", { name: /^Draft in / }).pressSequentially(" ");
    await expect(page.getByText(/Not checked/).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Prepare export" })).toHaveCount(0);
  });

  test("naive vs verified: one planted error fails with a negation reason", async ({ page }) => {
    expect(await serverPass(page)).toBe(true);
    await page.getByText("Advanced tools", { exact: true }).click();
    await page.getByRole("tab", { name: "Seeded test" }).click();
    await page.getByLabel("Show what a single planted error looks like").check();
    await expect(page.getByText("Seeded test: this error was planted on purpose to show the check working.")).toBeVisible();
    const seeded = page.locator("text=Seeded test").locator("xpath=ancestor::*[self::div or self::section][1]");
    await expect(seeded.getByText("Failed: export blocked").first()).toBeVisible({ timeout: 60_000 });
    await expect(seeded.getByText(/do not|negation/i).first()).toBeVisible();
  });

  test("export body starts with the UNOFFICIAL DRAFT line", async ({ page }) => {
    expect(await serverPass(page)).toBe(true);
    await approve(page);
    await page.getByRole("button", { name: "Prepare export" }).click();
    const body = page.getByTestId("export-body");
    await expect(body).toBeVisible({ timeout: 30_000 });
    expect((await body.innerText()).trimStart().startsWith("UNOFFICIAL DRAFT")).toBe(true);
  });

  test("simulated NWS cancellation blocks export", async ({ page }) => {
    expect(await serverPass(page)).toBe(true);
    await approve(page);
    await page.getByLabel(/Simulate NWS cancellation/).check();
    await expect(page.getByTestId("alert-currency")).toContainText("Simulated cancellation: export blocked");
    await page.getByRole("button", { name: "Prepare export" }).click();
    await expect(page.getByRole("alert").first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("export-body")).toHaveCount(0);
  });
});

test.describe("with the real model checks", () => {
  test.skip(!hasGeminiKey(), NO_KEY_SKIP);
  test.describe.configure({ timeout: 120_000 });

  test("template concordance shows the server's real verdict for the official translation", async ({ page }) => {
    await page.goto(STUDIO_VI);
    await page.getByText("Advanced tools", { exact: true }).click();
    await page.getByRole("tab", { name: "Official translation" }).click();
    await page.getByRole("button", { name: "Check the official translation with the same gate" }).click();
    await expect(page.getByText(/Passed automated checks|Failed: export blocked|Needs human review/).first()).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText(/Placeholder/)).toHaveCount(0);
  });

  test("Break it: a removed \"do not\" is caught with the AI check running", async ({ page }) => {
    await page.goto("/analytics/check");
    const box = page.getByRole("textbox", { name: "Translated alert text" });
    await box.fill(TEXT);
    await page.getByRole("button", { name: 'Remove a "do not"' }).click();
    await page.getByRole("button", { name: "Check it" }).click();
    await expect(page.getByText("Failed: export blocked").first()).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText("model check unavailable (no API key)")).toHaveCount(0);
    await expectNoGreenPass(page);
  });
});
