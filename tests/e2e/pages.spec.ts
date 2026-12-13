import { expect, test } from "@playwright/test";
import { expectNoGreenPass } from "./helpers";
import { measuredCatches } from "./metrics";

test("Honesty Center shows only the metrics file's numbers, or Not measured yet without it", async ({ page }) => {
  await page.goto("/honesty");
  await expect(page).toHaveURL(/\/analytics/);
  await expect(page.getByRole("heading", { level: 1, name: "Analytics and testing" })).toBeVisible();
  const measured = measuredCatches();
  if (measured.length === 0) {
    await expect(page.getByText("Not measured yet.", { exact: true })).toBeVisible();
    await expect(page.getByText(/we do not show sample numbers/)).toBeVisible();
    await expect(page.getByText(/Caught \d+ of \d+ seeded errors/)).toHaveCount(0);
  } else {
    // A live harness run wrote the metrics file: the page shows exactly its counts, including the misses.
    await expect(page.getByText("Not measured yet.", { exact: true })).toHaveCount(0);
    const K = measured.reduce((a, m) => a + m.k, 0);
    const N = measured.reduce((a, m) => a + m.n, 0);
    const M = N - K;
    await expect(page.getByText(new RegExp("^" + M + " of " + N + " planted errors passed")).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Errors missed (" + M + ")" })).toBeVisible();
  }
  await expect(page.getByText(/Passing automated checks is not a guarantee of safety/).first()).toBeVisible();
  await expect(page.getByText(/\d+(\.\d+)?% caught/)).toHaveCount(0);
});

test("Break it: plant buttons wait for text, check shows only the server's answer", async ({ page }) => {
  // The "Failed: export blocked" wait below allows 60s, so the default 30s per-test limit is too short.
  test.setTimeout(90_000);
  await page.goto("/analytics/check");
  await expect(page).toHaveURL(/\/translate\/check/);
  await expect(page.getByRole("heading", { level: 1, name: "Check any translation" })).toBeVisible();
  const box = page.getByRole("textbox", { name: "Translated alert text" });
  // The planted error uses the selected language's sourced negation words, so pick the language of the text.
  // Choosing it prefills that language's demo draft (if any); wait for that before typing over it.
  const prefill = page.waitForResponse((r) => r.url().endsWith("/api/compose") && r.request().postDataJSON()?.languageCode === "bn");
  await page.getByRole("combobox", { name: "Language" }).selectOption("bn");
  await prefill;
  // The prefill response can be applied to the textbox after it arrives, overwriting an early clear
  // (seen on mobile). Retry clear + disabled check until the UI settles to the empty, disabled state.
  await expect(async () => {
    await box.fill("");
    await expect(box).toHaveValue("", { timeout: 1_000 });
    await expect(page.getByRole("button", { name: 'Remove a "do not"' })).toBeDisabled({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await box.fill("প্লাবিত রাস্তায় গাড়ি চালাবেন না।");
  await expect(page.getByRole("button", { name: 'Remove a "do not"' })).toBeEnabled();
  await page.getByRole("button", { name: 'Remove a "do not"' }).click();
  await expect(box).not.toHaveValue(/না।/);
  await page.getByRole("button", { name: "Check it" }).click();
  // Real gate (C3): the removed "do not" fails the rules, with or without the model checks.
  // The server may run live model checks before answering, so allow for their latency.
  await expect(page.getByText("Failed: export blocked").first()).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/Placeholder/)).toHaveCount(0);
  await expectNoGreenPass(page);
});

test("Preparedness: sample area gives a simulated estimate and no export", async ({ page }) => {
  await page.goto("/prepare");
  await expect(page.getByRole("heading", { level: 1, name: "Preparedness" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^SIMULATION\..*Simulation drafts cannot be exported\./ }).first()).toBeVisible();
  await page.getByRole("button", { name: /Use a sample area/ }).first().click();
  await page.getByRole("button", { name: "Estimate impact" }).click();
  await expect(page.getByText(/≈ [\d,]+/).first()).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: /5 Outcome/ }).click();
  await expect(page.getByText(/^Simulation drafts cannot be exported\./)).toBeVisible();
  await expect(page.getByRole("button", { name: /^Export/ })).toHaveCount(0);
});

test("Planned lists remaining capabilities honestly with no working buttons", async ({ page }) => {
  await page.goto("/planned");
  await expect(page.getByRole("heading", { level: 1, name: "Planned" })).toBeVisible();
  expect(await page.locator("main").getByText(/^planned$/i).count()).toBeGreaterThanOrEqual(4);
  await expect(page.locator("main button")).toHaveCount(0);
});
