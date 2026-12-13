import { expect, test } from "@playwright/test";
import { IDA, escapeRe, idaHeadline, watchErrors } from "./helpers";

test("Ida alert page: impact with ranges, PUMA wording, disclaimer, language table", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(IDA);
  await expect(page.getByRole("heading", { level: 1, name: /Flash Flood Warning/ })).toBeVisible();
  await expect(page.getByText(/historical replay/).first()).toBeVisible();

  const panel = page.getByRole("region", { name: "Who this warning may not reach" });
  await expect(panel).toBeVisible();
  const h = await idaHeadline(page);
  await expect(panel.getByText(h.est, { exact: false }).first()).toBeVisible();
  await expect(panel.getByText(new RegExp(`range ${escapeRe(h.low)} to ${escapeRe(h.high)}`))).toBeVisible();
  await expect(panel.getByText(/phone alerts are currently issued in English and Spanish/)).toBeVisible();
  await expect(panel.getByText(/36\.7%/)).toBeVisible();
  await expect(panel.getByText(/even after 2028/)).toBeVisible();
  await expect(panel.getByText(/using PUMA-level shares \(an approximation\)/)).toBeVisible();
  await expect(panel.getByText(/Estimated population with potential language-access needs/)).toBeVisible();

  // Map is a visual aid only; the page says every number is also in the panel.
  await expect(page.getByText("The map is a visual aid. Every number is also listed in the panel.")).toBeVisible();

  const table = page.getByRole("region", { name: "Languages in this warning area" });
  await expect(table.getByText(/Bengali/).first()).toBeVisible();
  await expect(table.getByText(/No FCC template/).first()).toBeVisible();
  await expect(table.getByText(/split by PUMA shares/).first()).toBeVisible();
  await expect(table.getByRole("link", { name: "Write alert in Bengali" })).toBeVisible();
  await expect(table.getByText(/Not yet supported: no sourced word lists/).first()).toBeVisible();
  expect(errors()).toEqual([]);
});

test("Write alert in Bengali opens the Studio", async ({ page }) => {
  await page.goto(IDA);
  await page.getByRole("link", { name: "Write alert in Bengali" }).click();
  await expect(page).toHaveURL(/\/studio\?.*lang=bn/);
  await expect(page.getByRole("heading", { level: 1, name: "Translation Studio" })).toBeVisible();
});

test("Ida alert page: limited-English households as one total with the server's note (A-015)", async ({ page }) => {
  const res = await page.request.post("/api/impact", { data: { alertId: "demo-ida-nyc-2021", mode: "demo" } });
  const impact = await res.json();
  await page.goto(IDA);
  await page.getByText(/^More details/).first().click();
  const hh = page.getByTestId("households");
  await expect(hh).toBeVisible();
  if (impact.households === null) {
    await expect(hh).toContainText("not available");
    return;
  }
  const f = (n: number) => new Intl.NumberFormat("en-US").format(Math.round(n));
  const h = impact.households.limitedEnglishHouseholds;
  await expect(hh).toContainText(`≈ ${f(h.estimate)} (range ${f(h.low)} to ${f(h.high)}) limited-English households`);
  await expect(hh).toContainText(impact.households.note);
  // A total only: the language table never shows households.
  await expect(page.getByRole("region", { name: "Languages in this warning area" }).getByText(/household/i)).toHaveCount(0);
});
