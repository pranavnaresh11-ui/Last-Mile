import { expect, test, type Page } from "@playwright/test";
import { IDA, STUDIO_BN, TRANSLATE, demoWhere, expectNoGreenPass, isDemoFail, isDemoPass, watchErrors } from "./helpers";

// Translation & verification workspace (/translate/[id]). In demo mode the server serves the precomputed Ida
// results (real model runs, stored as measured); the rule rows re-run on the server and a token is signed only
// for a pass. Which language / format passes is read from data/demo/compose, never hard-coded.

test.describe.configure({ timeout: 90_000 });

async function loadDemo(page: Page, url: string) {
  await page.goto(url);
  await page.getByRole("button", { name: /Load precomputed draft and checks/ }).click();
  await expect(page.getByTestId("gate-verdict")).toBeVisible({ timeout: 45_000 });
}

const draft = (page: Page) => page.getByRole("textbox", { name: /^Draft in / });

test("three columns: source, composer and gate, with the original warning and the required meaning", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(STUDIO_BN);
  await expect(page.getByRole("heading", { level: 1, name: "Translation & verification" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Original warning" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Required meaning" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Draft in / })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Verification gate" })).toBeVisible();
  await expect(page.getByText(/Generate a draft or paste text to run the verification gate/)).toBeVisible();
  await expect(page.locator("h1")).toHaveCount(1);
  await expectNoGreenPass(page);
  expect(errors()).toEqual([]);
});

test("a stored pass: verdict from the server, review tied to the version, then export", async ({ page }) => {
  const pass = demoWhere(isDemoPass, "a pass");
  const errors = watchErrors(page);
  await loadDemo(page, pass.url);
  await expect(page.getByTestId("gate-verdict")).toHaveAttribute("data-gate-status", "passed_automated");
  await expect(page.getByTestId("why-blocked")).toHaveCount(0);
  await page.getByText("Advanced tools", { exact: true }).click();
  await expect(page.getByTestId("trim-report")).toContainText("a claim, not a check");
  // Export stays locked until a person approves this exact version.
  await expect(page.getByRole("button", { name: "Prepare export" })).toHaveCount(0);
  await page.getByRole("button", { name: "Submit for review" }).click();
  await page.getByRole("button", { name: "Approve this version" }).click();
  await expect(page.getByTestId("approval-line")).toBeVisible();
  const req = page.waitForRequest((r) => r.url().endsWith("/api/export") && r.method() === "POST");
  const res = page.waitForResponse((r) => r.url().endsWith("/api/export"));
  await page.getByRole("button", { name: "Prepare export" }).click();
  expect((await req).postDataJSON().channel).toBe(pass.format);
  const body = await (await res).json();
  expect(body.ok).toBe(true);
  expect(body.record.gateStatus).toBe("passed_automated");
  const pre = page.getByTestId("export-body");
  await expect(pre).toBeVisible();
  expect((await pre.innerText()).trimStart().startsWith("UNOFFICIAL DRAFT")).toBe(true);
  expect(errors()).toEqual([]);
});

test("any edit clears the pass, the token and the approval", async ({ page }) => {
  const pass = demoWhere(isDemoPass, "a pass");
  await loadDemo(page, pass.url);
  await page.getByRole("button", { name: "Submit for review" }).click();
  await page.getByRole("button", { name: "Approve this version" }).click();
  await expect(page.getByRole("button", { name: "Prepare export" })).toBeVisible();
  await draft(page).press("End");
  await draft(page).pressSequentially(" ");
  await expect(page.getByTestId("draft-status")).toContainText("Not checked (edited)");
  await expect(page.getByText(/before your edit/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Prepare export" })).toHaveCount(0);
  await expect(page.getByTestId("approval-line")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Check this text" })).toBeVisible();
});

test("a stored failure: plain 'why blocked' callout links to the failing row; export stays closed", async ({ page }) => {
  const fail = demoWhere(isDemoFail, "a failure");
  const errors = watchErrors(page);
  await loadDemo(page, fail.url);
  await expect(page.getByTestId("gate-verdict")).toHaveAttribute("data-gate-status", "failed");
  const why = page.getByTestId("why-blocked");
  await expect(why).toBeVisible();
  await expect(why.getByText(/What to do:/).first()).toBeVisible();
  // Failing groups are listed first and open; passed groups stay collapsed.
  const groups = page.locator("[data-group]");
  await expect(groups.first()).toHaveAttribute("data-group-status", /fail|could_not_run/);
  const passed = page.locator('[data-group-status="pass"] > button');
  if ((await passed.count()) > 0) await expect(passed.first()).toHaveAttribute("aria-expanded", "false");
  await why.getByRole("button").first().click();
  await expect(page.locator('[data-row-status="fail"]').first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Prepare export" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Submit for review" })).toHaveCount(0);
  expect(errors()).toEqual([]);
});

test("switching format keeps each format's own draft and result (no remount, no lost text)", async ({ page }) => {
  const pass = demoWhere(isDemoPass, "a pass");
  const passTab = { wea360: /Phone alert 360/, wea90: /Phone alert 90/, sms: /SMS/, radio: /Radio/ }[pass.format];
  await loadDemo(page, pass.url);
  const text = await draft(page).inputValue();
  expect(text.length).toBeGreaterThan(0);
  const other = "Flyer";
  await page.getByRole("tab", { name: new RegExp(other) }).click();
  await expect(page.getByRole("tab", { name: new RegExp(other) })).toHaveAttribute("aria-selected", "true");
  await expect(draft(page)).toHaveValue("");
  await expect(page.getByTestId("gate-verdict")).toHaveCount(0);
  await expect(page).toHaveURL(/format=flyer/);
  await draft(page).fill("typed in the flyer tab");
  await page.getByRole("tab", { name: passTab }).click();
  await expect(draft(page)).toHaveValue(text);
  await expect(page.getByTestId("gate-verdict")).toHaveAttribute("data-gate-status", "passed_automated");
  await page.getByRole("tab", { name: new RegExp(other) }).click();
  await expect(draft(page)).toHaveValue("typed in the flyer tab");
});

test("radio gets a read-aloud script card, not a phone preview", async ({ page }) => {
  await page.goto(`${TRANSLATE}?lang=bn&format=radio&mode=demo`);
  await draft(page).fill("এখনই উঁচু স্থানে যান।");
  await expect(page.getByRole("figure", { name: "Radio script" })).toBeVisible();
  await expect(page.getByRole("figure", { name: "Phone preview" })).toHaveCount(0);
  await expect(page.getByText(/\/ 30 seconds \(estimated\)/)).toBeVisible();
});

test("live budget, encoding note and an unchecked draft never shows a pass", async ({ page }) => {
  await page.goto(STUDIO_BN);
  await draft(page).fill("এখনই উঁচু স্থানে যান।");
  await expect(page.getByText(/\/ 360 characters/)).toBeVisible();
  await expect(page.getByText(/UCS-2/).first()).toBeVisible();
  await expect(page.getByTestId("draft-status")).toContainText("Not checked");
  await expectNoGreenPass(page);
  await expect(page.getByRole("button", { name: "Check this text" })).toBeVisible();
});

test("90-character stress test shows the phone cut-off", async ({ page }) => {
  await page.goto(STUDIO_BN);
  await page.getByRole("tab", { name: /Phone alert 90/ }).click();
  await draft(page).fill("Flash flood emergency for Queens until 11:45 PM. Move to higher ground now. Do not drive on flooded roads. Turn around, don't drown.");
  await expect(page.getByText(/\/ 90 characters/)).toBeVisible();
  await expect(page.getByText("Over the limit")).toBeVisible();
  await expect(page.getByText("A phone would cut this off.")).toBeVisible();
});

test("Studio: every format tab is server-ready and the flyer limit says Our choice", async ({ page }) => {
  await page.goto(`${IDA}/studio?lang=bn&format=flyer`);
  for (const name of [/SMS/, /Radio/, /Flyer/]) await expect(page.getByRole("tab", { name })).not.toContainText(/planned/i);
  await expect(page.getByText(/^Our choice:/).first()).toBeVisible();
  await expect(page.getByText(/^0 of 600 characters$/)).toBeVisible();
});

test("Studio in demo mode opens on a precomputed language when none is given", async ({ page }) => {
  await page.goto(`${IDA}/studio?mode=demo`);
  await expect(page.getByRole("combobox").first()).toHaveValue(/^(bn|vi)$/);
  await expect(page.getByRole("button", { name: /Load precomputed draft and checks/ })).toBeVisible();
  await expect(page.getByTestId("not-precomputed")).toHaveCount(0);
});

test("Studio in demo mode: a language with no precomputed draft shows a neutral note (no 403 error), and pasted text can still be checked", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`${IDA}/studio?lang=es&format=flyer&mode=demo`);
  await expect(page.getByRole("tab", { name: /Flyer/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("not-precomputed")).toHaveText(/not precomputed for this language in the demo/);
  await expect(page.getByRole("button", { name: /Load precomputed draft and checks/ })).toHaveCount(0);
  await expect(page.getByText(/Live generation is turned off/)).toHaveCount(0);
  await expect(page.getByText("The draft could not be prepared")).toHaveCount(0);
  await page.getByRole("textbox").first().fill("Inundación repentina en Queens. Vaya a un lugar alto ahora. No conduzca en agua de inundación.");
  const res = page.waitForResponse((r) => r.url().endsWith("/api/verify"));
  await page.getByRole("button", { name: "Check this text" }).click();
  expect((await res).status()).toBe(200);
  await expect(page.getByTestId("gate-verdict")).toBeVisible({ timeout: 45_000 });
  await expect(page.getByText(/\/ 600 characters/)).toBeVisible();
  expect(errors()).toEqual([]);
});

test("seeded test waits for a real server pass", async ({ page }) => {
  await page.goto(STUDIO_BN);
  await page.getByText("Advanced tools", { exact: true }).click();
  await page.getByRole("tab", { name: "Seeded test" }).click();
  await expect(page.getByText("Available once a text has passed automated checks on the server.")).toBeVisible();
  await expectNoGreenPass(page);
});

test("check any translation (the old /check) runs the real gate on pasted text", async ({ page }) => {
  await page.goto("/check");
  await expect(page).toHaveURL(/\/translate\/check$/);
  await expect(page.getByRole("heading", { level: 1, name: "Check any translation" })).toBeVisible();
  const box = page.getByRole("textbox", { name: "Translated alert text" });
  await box.fill("প্লাবিত রাস্তায় গাড়ি চালাবেন না।");
  await page.getByRole("button", { name: 'Remove a "do not"' }).click();
  await expect(box).not.toHaveValue(/না।/);
  await page.getByRole("button", { name: "Check it" }).click();
  await expect(page.getByTestId("gate-verdict")).toHaveAttribute("data-gate-status", "failed", { timeout: 45_000 });
  await expectNoGreenPass(page);
});
