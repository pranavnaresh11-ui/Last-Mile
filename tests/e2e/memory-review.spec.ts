import { expect, test, type Page } from "@playwright/test";
import { demoPass, watchErrors } from "./helpers";

// Translation memory and multi-agency review: browser-only features. The pass they build on is a precomputed
// demo pass (real model runs stored earlier), picked from data/demo/compose rather than a fixed language; no key is needed.

const PASS = demoPass();

async function loadDemoPass(page: Page) {
  await page.goto(PASS.url);
  await page.getByRole("button", { name: /Load precomputed draft and checks/ }).click();
  await expect(page.getByText(/^Precomputed on /).first()).toBeVisible({ timeout: 30_000 });
}

test("memory page: labelled browser-only, empty, and refuses a foreign file", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/memory");
  await expect(page.getByRole("heading", { level: 1, name: "Translation memory" })).toBeVisible();
  await expect(page.getByTestId("stored-here")).toContainText("Stored in this browser only.");
  await expect(page.getByText(/Nothing stored yet/)).toBeVisible();
  await page.getByLabel("Import memory file").setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from('{"kind":"other"}') });
  await expect(page.getByText(/Nothing was imported/)).toBeVisible();
  expect(errors()).toEqual([]);
});

test("a real pass is remembered; the suggestion is labelled and reused unchecked", async ({ page }) => {
  await loadDemoPass(page);
  const tm = page.locator("section[aria-labelledby=tm-h]");
  await expect(tm.getByTestId("tm-status")).toHaveText("This passed text is saved in translation memory.");
  // Fresh visit: the saved pass is offered for the same alert, never as a pass.
  await page.goto(PASS.url);
  await expect(tm.getByText(/^Previously passed on /).first()).toBeVisible();
  await expect(tm.getByText("Same English source").first()).toBeVisible();
  await tm.getByRole("button", { name: "Use as draft (not checked)" }).first().click();
  await expect(page.getByText("Not checked yet").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Check this text" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Prepare export" })).toHaveCount(0);
  // The memory page lists it and exports a JSON file.
  await page.goto("/memory");
  await expect(page.getByRole("heading", { name: /^Entries \([1-9]\d*\)$/ })).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /Export memory/ }).click();
  expect((await download).suggestedFilename()).toMatch(/^lastmile-translation-memory-.*\.json$/);
});

test("review: comment on a check row, approve, and the file opens on the Review page", async ({ page }) => {
  const errors = watchErrors(page);
  await loadDemoPass(page);
  const rv = page.locator("section[aria-labelledby=review-h]");
  await expect(rv.getByTestId("no-accounts")).toContainText("No accounts or server: share the review file.");
  await expect(rv.getByTestId("gate-first")).toContainText("Export still needs a server pass");
  await expect(rv.getByTestId("hash-check")).toHaveText("The text matches its recorded hash.");
  await rv.getByLabel("Your name").fill("Test Reviewer");
  await rv.getByLabel("Your role").selectOption("approver");
  await rv.getByLabel("Agency (optional)").fill("Test agency");
  await rv.getByRole("button", { name: /^Comments \(0\)$/ }).first().click();
  await rv.getByLabel("Your comment on this check row").fill("Looks right to me.");
  await rv.getByRole("button", { name: "Add comment" }).first().click();
  await expect(rv.getByText("Looks right to me.")).toBeVisible();
  await rv.getByLabel(/^Decision to record/).selectOption("approved");
  await rv.getByRole("button", { name: "Record", exact: true }).click();
  await expect(rv.getByTestId("review-summary")).toContainText("Approved for relay by Test Reviewer (Test agency)");
  const dl = page.waitForEvent("download");
  await rv.getByRole("button", { name: /Download review file/ }).click();
  const download = await dl;
  expect(download.suggestedFilename()).toBe(`lastmile-review-demo-ida-nyc-2021-${PASS.lang}-${PASS.format}.json`);
  const path = await download.path();

  await page.goto("/review");
  await expect(page.getByRole("heading", { level: 1, name: "Multi-agency review" })).toBeVisible();
  await page.getByLabel("Open a review file (.json)").setInputFiles(path);
  await expect(page.getByText("Looks right to me.")).toBeVisible();
  await expect(page.getByText(/Server result written in this file/)).toContainText("not re-checked here");
  await expect(page.getByTestId("review-summary")).toContainText("Approved for relay by Test Reviewer");
  expect(errors()).toEqual([]);
});

test("review page: a tampered text is flagged as not matching its hash", async ({ page }) => {
  await loadDemoPass(page);
  const rv = page.locator("section[aria-labelledby=review-h]");
  const dl = page.waitForEvent("download");
  await rv.getByRole("button", { name: /Download review file/ }).click();
  const fs = await import("node:fs/promises");
  const file = JSON.parse(await fs.readFile((await (await dl).path())!, "utf8"));
  file.subject.text = `${file.subject.text} (edited)`;
  await page.goto("/review");
  await page.getByLabel("Open a review file (.json)").setInputFiles({ name: "t.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(file)) });
  await expect(page.getByTestId("hash-check")).toContainText("does not match its recorded hash");
});

test("review: a real export attaches the server's verification record to the review file", async ({ page }) => {
  await loadDemoPass(page);
  // Export needs a server-signed token; a server without VERIFY_SIGNING_SECRET issues none, so there is nothing to attach.
  test.skip((await page.getByRole("button", { name: "Prepare export" }).count()) === 0, "server issued no export token (signing key not set)");
  const rv = page.locator("section[aria-labelledby=review-h]");
  await expect(rv.getByText(/^No export record yet/)).toBeVisible();
  const res = page.waitForResponse((r) => r.url().endsWith("/api/export"));
  await page.getByLabel("Approve").check();
  await page.getByRole("button", { name: "Prepare export" }).click();
  expect((await (await res).json()).ok).toBe(true);
  await expect(rv.getByTestId("record-attached")).toContainText("verification record");
});
