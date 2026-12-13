import { expect, test, type Page } from "@playwright/test";
import { NO_KEY_SKIP, STUDIO_BN, STUDIO_VI, demoPass, expectNoGreenPass, serverModelChecks } from "./helpers";

// B-014 part 2: flows that need the real gate (C3) and, for a pass, the real model checks.
// A text Lane B could check against the Ida source would have to be invented, so a pass comes only from
// the server: a precomputed demo draft that passed (A-012). Which language and format passed is read from
// data/demo/compose (demoPass), never hard-coded, so the export flows run with no key whatever the re-run gave.

const TEXT = "Queens County-এ 11:45 PM EDT পর্যন্ত আকস্মিক বন্যা সতর্কতা। এখনই উঁচু স্থানে যান। প্লাবিত রাস্তায় গাড়ি চালাবেন না।";

test("no key: the real check runs the rules and says plainly that the AI check did not run", async ({ page, request }) => {
  test.skip(await serverModelChecks(request), "Only meaningful when the server has no model keys.");
  await page.goto(STUDIO_BN);
  await page.getByRole("textbox").first().fill(TEXT);
  await page.getByRole("button", { name: "Check this text" }).click();
  await expect(page.getByText("model check unavailable (no API key)").first()).toBeVisible();
  await expect(page.getByText("No back-translation (the AI check did not run).")).toBeVisible();
  await expectNoGreenPass(page);
  await expect(page.getByRole("button", { name: "Prepare export" })).toHaveCount(0);
});

/** Loads a precomputed demo draft that passed and returns true only if the server passed it too. */
async function serverPass(page: Page): Promise<boolean> {
  await page.goto(demoPass().url);
  await page.getByRole("button", { name: /Load precomputed draft and checks/ }).click();
  const pass = page.getByText("Passed automated checks", { exact: true }).first();
  const other = page.getByText(/The draft could not be prepared|Failed: export blocked|Needs human review/).first();
  await expect(pass.or(other).first()).toBeVisible({ timeout: 60_000 });
  return pass.isVisible();
}

// A-012: a precomputed result passed (real models, stored), so these run with no key.
test.describe("with the precomputed demo pass (no key needed)", () => {
  test.describe.configure({ timeout: 120_000 });

  test("a real pass opens export; any edit closes it again", async ({ page }) => {
    expect(await serverPass(page)).toBe(true);
    await expect(page.getByRole("button", { name: "Prepare export" })).toBeVisible();
    await page.getByRole("textbox").first().press("End");
    await page.getByRole("textbox").first().pressSequentially(" ");
    await expect(page.getByText(/Not checked/).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Prepare export" })).toHaveCount(0);
  });

  test("naive vs verified: one planted error fails with a negation reason", async ({ page }) => {
    expect(await serverPass(page)).toBe(true);
    await page.getByLabel("Show what a single planted error looks like").check();
    await expect(page.getByText("Seeded test: this error was planted on purpose to show the check working.")).toBeVisible();
    const seeded = page.locator("text=Seeded test").locator("xpath=ancestor::*[self::div or self::section][1]");
    await expect(seeded.getByText("Failed: export blocked").first()).toBeVisible({ timeout: 60_000 });
    await expect(seeded.getByText(/do not|negation/i).first()).toBeVisible();
  });

  test("export body starts with the UNOFFICIAL DRAFT line", async ({ page }) => {
    expect(await serverPass(page)).toBe(true);
    await page.getByLabel("Approve").check();
    for (const box of await page.getByRole("group", { name: /Reviewer checklist/ }).getByRole("checkbox").all()) await box.check();
    await page.getByRole("button", { name: "Prepare export" }).click();
    const body = page.getByTestId("export-body");
    await expect(body).toBeVisible({ timeout: 30_000 });
    expect((await body.innerText()).trimStart().startsWith("UNOFFICIAL DRAFT")).toBe(true);
  });

  test("simulated NWS cancellation blocks export", async ({ page }) => {
    expect(await serverPass(page)).toBe(true);
    await page.getByLabel(/Simulate NWS cancellation/).check();
    await expect(page.getByTestId("alert-currency")).toContainText("Simulated cancellation: export blocked");
    await page.getByLabel("Approve").check();
    await page.getByRole("button", { name: "Prepare export" }).click();
    await expect(page.getByRole("alert").first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("export-body")).toHaveCount(0);
  });
});

test.describe("with the real model checks", () => {
  test.beforeEach(async ({ request }) => test.skip(!(await serverModelChecks(request)), NO_KEY_SKIP));
  test.describe.configure({ timeout: 120_000 });

  test("template concordance shows the server's real verdict for the official translation", async ({ page }) => {
    await page.goto(STUDIO_VI);
    await page.getByRole("button", { name: "Check the official translation with the same gate" }).click();
    await expect(page.getByText(/Passed automated checks|Failed: export blocked|Needs human review/).first()).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText(/Placeholder/)).toHaveCount(0);
  });

  test("Break it: a removed \"do not\" is caught with the AI check running", async ({ page }) => {
    await page.goto("/check");
    const box = page.getByRole("textbox", { name: "Translated alert text" });
    await box.fill(TEXT);
    await page.getByRole("button", { name: 'Remove a "do not"' }).click();
    await page.getByRole("button", { name: "Check it" }).click();
    await expect(page.getByText("Failed: export blocked").first()).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText("model check unavailable (no API key)")).toHaveCount(0);
    await expectNoGreenPass(page);
  });
});
