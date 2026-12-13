import { expect, test } from "@playwright/test";
import { watchErrors } from "./helpers";
import { measuredCatches } from "./metrics";

test("Coverage matrix shows real FCC coverage with labeled cells and links", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/coverage");
  await expect(page.getByRole("heading", { level: 1, name: "Coverage matrix" })).toBeVisible();
  await expect(page.locator("h1")).toHaveCount(1);
  const table = page.getByRole("table");
  await expect(table.getByRole("columnheader", { name: /Vietnamese/ })).toBeVisible();
  await expect(table.getByRole("rowheader", { name: /Flash Flood Warning/ })).toBeVisible();
  // Bengali has a sourced glossary but no FCC template.
  await expect(page.getByRole("link", { name: /^Flash Flood Warning, Bengali: Glossary only, \d+ glossary terms?/ })).toBeVisible();
  // Vietnamese has an FCC template.
  const vi = page.getByRole("link", { name: /^Flash Flood Warning, Vietnamese: FCC template/ });
  await vi.click();
  await expect(page).toHaveURL(/\/coverage\/flash_flood_warning#lang-vi$/);
  await expect(page.getByRole("heading", { level: 1, name: /Flash Flood Warning: coverage by language/ })).toBeVisible();
  await expect(page.locator('#lang-vi p[lang="vi"]')).toBeVisible();
  expect(errors()).toEqual([]);
});

test("Coverage detail for an unknown alert type is a 404", async ({ page }) => {
  const res = await page.goto("/coverage/not_a_type");
  expect(res?.status()).toBe(404);
});

test("Translator scoreboard shows scores only from the metrics file, or Not measured yet with the exact command", async ({ page }) => {
  await page.goto("/scoreboard");
  await expect(page.getByRole("heading", { level: 1, name: "Translator scoreboard" })).toBeVisible();
  if (measuredCatches().length === 0) {
    // These hold while data/metrics/verification-metrics.json is absent; a real run replaces this state.
    await expect(page.getByText("Not measured yet.", { exact: true })).toBeVisible();
    await expect(page.getByText(/pnpm harness --lang vi,bn --limit 80 --seed 13 --mode live --write-metrics/)).toBeVisible();
    await expect(page.getByText(/\d+\/\d+ \(\d+\.\d%/)).toHaveCount(0);
    await expect(page.getByText("Passed automated checks", { exact: true })).toHaveCount(0);
  } else {
    // A live harness run wrote the metrics file: the board is shown instead of the not-measured state, and
    // any per-template verdict on it is that run's recorded result.
    await expect(page.getByText("Not measured yet.", { exact: true })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Scores by translator" })).toBeVisible();
  }
});
