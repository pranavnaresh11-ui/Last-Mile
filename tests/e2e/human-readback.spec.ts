import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { STUDIO_BN, watchErrors } from "./helpers";

// HumanReadback: Studio hand-off → test built from source facts → reader link → answer file → import → counts.
// No server storage: the test lives in the link's #fragment and answers come back as files.

test("Readback starts at 0 readers with no sample data", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/readback");
  await expect(page.getByRole("heading", { level: 1, name: "Native reader check" })).toBeVisible();
  await expect(page.getByTestId("reader-count")).toHaveText("0 readers so far");
  await expect(page.getByRole("table")).toHaveCount(0);
  await page.getByLabel("Or paste the JSON").fill('{"hello": 1}');
  await page.getByRole("button", { name: "Load pasted JSON" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Not recognised" })).toBeVisible();
  expect(errors()).toEqual([]);
});

test("Reader link without a test explains the problem", async ({ page }) => {
  await page.goto("/readback/take");
  await expect(page.getByRole("heading", { level: 1, name: "Comprehension check" })).toBeVisible();
  await expect(page.getByText("This test link cannot be opened")).toBeVisible();
});

test("Studio draft → reader test → answer file → merged summary", async ({ page }) => {
  await page.goto(STUDIO_BN);
  await page.getByRole("button", { name: /Load precomputed draft and checks/ }).click();
  await expect(page.getByText(/^Precomputed on /).first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Test with native readers" }).click();

  await expect(page).toHaveURL(/\/readback\?from=studio/);
  await expect(page.getByText("Loaded from the Translation Studio.")).toBeVisible();
  await page.getByRole("button", { name: "Build comprehension test" }).click();
  await expect(page.getByTestId("reader-count")).toHaveText("0 readers so far");
  await expect(page.getByText(/“Do not” instruction/).first()).toBeVisible();
  const link = await page.getByLabel("Reader link").inputValue();
  expect(link).toMatch(/\/readback\/take#t=/);

  // Printable sheet renders the same message.
  await page.goto(link.replace("/readback/take", "/readback/sheet"));
  await expect(page.getByRole("button", { name: "Print this sheet" })).toBeVisible();
  await expect(page.locator('[lang="bn"]').first()).toBeVisible();

  // Reader answers: "No" to every yes/no question (do-not questions expect No).
  await page.goto(link);
  await expect(page.getByRole("heading", { level: 1, name: "Comprehension check" })).toBeVisible();
  await expect(page.locator('p[lang="bn"]').first()).toBeVisible();
  await page.getByLabel("Reader code (optional)").fill("R1");
  for (const group of await page.getByRole("radiogroup").all()) await group.getByLabel("No", { exact: true }).check();
  await page.getByRole("textbox").nth(1).fill("বন্যা");
  await page.getByRole("button", { name: "Finish and get my answer file" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /Download my answers/ }).click();
  const file = await (await download).path();
  const json = JSON.parse(await readFile(file, "utf8"));
  expect(json.kind).toBe("lastmile-readback-answers");
  expect(json.readerCode).toBe("R1");

  // Coordinator imports the file (the test is still in this browser's localStorage).
  await page.goto("/readback");
  await expect(page.getByTestId("reader-count")).toHaveText("0 readers so far");
  await page.locator('input[type=file][multiple]').setInputFiles(file);
  await expect(page.getByTestId("reader-count")).toHaveText("1 reader so far");
  await expect(page.getByTestId("donot-summary")).toContainText(/(\d+) of \1 answers matched the source/);
  await expect(page.getByRole("table", { name: "Answers per question" })).toBeVisible();

  // The same file again is not double-counted.
  await page.locator('input[type=file][multiple]').setInputFiles(file);
  await expect(page.getByText(/1 already here, skipped/)).toBeVisible();
  await expect(page.getByTestId("reader-count")).toHaveText("1 reader so far");
});
