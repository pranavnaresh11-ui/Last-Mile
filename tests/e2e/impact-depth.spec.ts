import { expect, test } from "@playwright/test";
import { IDA, watchErrors } from "./helpers";

const f = (n: number) => new Intl.NumberFormat("en-US").format(Math.round(n));

test("Ida alert page: age and disability measures match the server, with ranges and coverage", async ({ page }) => {
  const errors = watchErrors(page);
  const res = await page.request.post("/api/impact/depth", { data: { alertId: "demo-ida-nyc-2021", mode: "demo" } });
  expect(res.ok()).toBe(true);
  const depth = await res.json();
  await page.goto(IDA);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await page.getByText(/^More details/).click();
  const panel = page.getByRole("region", { name: "Age and disability in this area" });
  await expect(panel).toBeVisible();
  if (!depth.ageDisability.available) {
    await expect(panel).toContainText("Not available yet");
    return;
  }
  const t = depth.ageDisability.totals;
  await expect(panel).toContainText(`≈ ${f(t.age65.estimate)} (range ${f(t.age65.low)} to ${f(t.age65.high)})`);
  await expect(panel).toContainText(`≈ ${f(t.disability.estimate)} (range ${f(t.disability.low)} to ${f(t.disability.high)})`);
  await expect(panel).toContainText("90% margins of error");
  await expect(panel).toContainText("not combined with the language figures");
  if (depth.ageDisability.unitsMissing > 0) await expect(panel).toContainText("New York part only");
  expect(errors()).toEqual([]);
});

test("Ida alert page: the map can be colored by how sure the Census is", async ({ page }) => {
  await page.goto(IDA);
  const uncertainty = page.getByRole("radio", { name: "How sure the Census is" });
  await expect(uncertainty).toBeEnabled({ timeout: 30_000 });
  await expect(page.getByText("Share of people with potential language-access needs:")).toBeVisible();
  await uncertainty.check();
  await expect(page.getByText("How sure the Census is about each tract's count:")).toBeVisible();
  await expect(page.getByText("Unreliable: tiny estimate (under 100 people)")).toBeVisible();
  const summary = page.getByTestId("uncertainty-summary");
  await expect(summary).toContainText(/Of the \d[\d,]* Census (tracts|units) in this warning/);
  await expect(summary).toContainText("not a Census Bureau standard");
  await page.getByRole("radio", { name: "Language-access share" }).check();
  await expect(page.getByText("Share of people with potential language-access needs:")).toBeVisible();
});
