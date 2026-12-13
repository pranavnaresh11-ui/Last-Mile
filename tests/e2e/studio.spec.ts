import { expect, test, type Page } from "@playwright/test";
import { STUDIO_BN, STUDIO_VI, TRANSLATE, expectNoGreenPass, watchErrors } from "./helpers";

// A-012: in demo mode the server serves the precomputed Ida results (real model runs, stored as measured).
// bn wea360 passed (attempt 2); vi wea360 failed. These need no key: the rule rows are re-run on the server
// and the token is signed only for the pass.

async function loadDemo(page: Page, url: string) {
  await page.goto(url);
  await page.getByRole("button", { name: /Load precomputed draft and checks/ }).click();
  await expect(page.getByText(/^Precomputed on /).first()).toBeVisible({ timeout: 30_000 });
}

test("Studio bn wea360: the precomputed pass shows real model rows, attempt history, and opens export", async ({ page }) => {
  const errors = watchErrors(page);
  await loadDemo(page, STUDIO_BN);
  const vc = page.locator("section[aria-labelledby=vc-h]");
  await expect(vc.getByText("Passed automated checks", { exact: true }).first()).toBeVisible();
  await expect(vc.getByText(/checker gpt-oss-120b \(on Groq\)/)).toBeVisible();
  await expect(vc.getByText("Back-translation", { exact: true })).toBeVisible();
  await expect(vc.getByRole("heading", { name: "Attempts (2)" })).toBeVisible();
  await expect(vc.getByText(/Feedback given to this attempt:/).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Prepare export" })).toBeVisible();
  await expect(page.getByText(/Placeholder/)).toHaveCount(0);
  expect(errors()).toEqual([]);
});

test("Studio bn wea360: export sends channel wea360 and returns the body and a verification record", async ({ page }) => {
  await loadDemo(page, STUDIO_BN);
  await page.getByLabel("Approve").check();
  for (const box of await page.getByRole("group", { name: /Reviewer checklist/ }).getByRole("checkbox").all()) await box.check();
  const req = page.waitForRequest((r) => r.url().endsWith("/api/export") && r.method() === "POST");
  const res = page.waitForResponse((r) => r.url().endsWith("/api/export"));
  await page.getByRole("button", { name: "Prepare export" }).click();
  expect((await req).postDataJSON().channel).toBe("wea360");
  const body = await (await res).json();
  expect(body.ok).toBe(true);
  expect(body.record.channel).toBe("wea360");
  expect(body.record.gateStatus).toBe("passed_automated");
  const pre = page.getByTestId("export-body");
  await expect(pre).toBeVisible();
  expect((await pre.innerText()).trimStart().startsWith("UNOFFICIAL DRAFT")).toBe(true);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /Download verification record/ }).click();
  expect((await download).suggestedFilename()).toMatch(/\.json$/);
});

test("Studio vi wea360: the precomputed result failed; it is shown as measured, with reasons, and export stays closed", async ({ page }) => {
  const errors = watchErrors(page);
  await loadDemo(page, STUDIO_VI);
  const vc = page.locator("section[aria-labelledby=vc-h]");
  await expect(vc.getByText("Failed: export blocked").first()).toBeVisible();
  await expect(vc.getByText(/Expected the approved term "rời khỏi"/).first()).toBeVisible();
  await expect(vc.getByRole("heading", { name: /^Attempts \(\d\)$/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Prepare export" })).toHaveCount(0);
  await expectNoGreenPass(page);
  expect(errors()).toEqual([]);
});

test("Studio: switching the format tab clears the pass and its token; the new format must pass on its own", async ({ page }) => {
  await loadDemo(page, STUDIO_BN);
  await expect(page.getByRole("button", { name: "Prepare export" })).toBeVisible();
  await page.getByRole("tab", { name: /Radio/ }).click();
  await expect(page.getByRole("tab", { name: /Radio/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "Prepare export" })).toHaveCount(0);
  await expect(page.getByText("No checks have run on this text yet.")).toBeVisible();
  await expect(page.getByText(/^0 of 30 seconds \(estimated\)$/)).toBeVisible();
  // bn radio passed in the precompute (attempt 3): it gets its own token, and export sends channel "radio".
  await page.getByRole("button", { name: /Load precomputed draft and checks/ }).click();
  await expect(page.getByRole("button", { name: "Prepare export" })).toBeVisible({ timeout: 30_000 });
  await page.getByLabel("Approve").check();
  const req = page.waitForRequest((r) => r.url().endsWith("/api/export") && r.method() === "POST");
  await page.getByRole("button", { name: "Prepare export" }).click();
  expect((await req).postDataJSON().channel).toBe("radio");
  // A format that failed never opens export.
  await page.getByRole("tab", { name: /SMS/ }).click();
  await expect(page.getByRole("button", { name: "Prepare export" })).toHaveCount(0);
  await page.getByRole("button", { name: /Load precomputed draft and checks/ }).click();
  await expect(page.getByText("Failed: export blocked").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/of 2 SMS segments/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Prepare export" })).toHaveCount(0);
});

test("Studio: live budget, encoding note and edit keeps it unchecked", async ({ page }) => {
  await page.goto(STUDIO_BN);
  const box = page.getByRole("textbox").first();
  await box.fill("এখনই উঁচু স্থানে যান।");
  await expect(page.getByText(/^\d+ of 360 characters$/)).toBeVisible();
  await expect(page.getByText(/Unicode \(UCS-2\)/).first()).toBeVisible();
  await expect(page.getByText(/Not checked/).first()).toBeVisible();
  await expectNoGreenPass(page);
  await expect(page.getByRole("button", { name: "Check this text" })).toBeVisible();
});

test("Studio: 90-character stress test shows the phone cut-off", async ({ page }) => {
  await page.goto(STUDIO_BN);
  await page.getByRole("tab", { name: /Phone alert 90/ }).click();
  await expect(page.getByRole("tab", { name: /Phone alert 90/ })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("textbox").first().fill("Flash flood emergency for Queens until 11:45 PM. Move to higher ground now. Do not drive on flooded roads. Turn around, don't drown.");
  await expect(page.getByText(/of 90 characters/)).toBeVisible();
  await expect(page.getByText("A phone would cut this off.")).toBeVisible();
});

test("Studio: every format tab is server-ready and the flyer limit says Our choice", async ({ page }) => {
  await page.goto(`${TRANSLATE}?lang=bn&format=flyer`);
  for (const name of [/SMS/, /Radio/, /Flyer/]) await expect(page.getByRole("tab", { name })).not.toContainText(/planned/i);
  await expect(page.getByText(/^Our choice:/).first()).toBeVisible();
  await expect(page.getByText(/^0 of 600 characters$/)).toBeVisible();
});

test("Studio flyer in demo mode: a neutral not-precomputed note (no 403 error), and pasted text can still be checked", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`${TRANSLATE}?lang=bn&format=flyer&mode=demo`);
  await expect(page.getByRole("tab", { name: /Flyer/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("not-precomputed")).toHaveText(/Flyer drafts are not precomputed for this demo\./);
  await expect(page.getByRole("button", { name: /Load precomputed draft and checks/ })).toHaveCount(0);
  await expect(page.getByText(/Live generation is turned off/)).toHaveCount(0);
  await expect(page.getByText("The draft could not be prepared")).toHaveCount(0);
  await page.getByRole("textbox").first().fill("কুইন্সে আকস্মিক বন্যা। এখনই উঁচু স্থানে যান। বন্যার পানিতে গাড়ি চালাবেন না।");
  const res = page.waitForResponse((r) => r.url().endsWith("/api/verify"));
  await page.getByRole("button", { name: "Check this text" }).click();
  expect((await res).status()).toBe(200);
  await expect(page.getByText("No checks have run on this text yet.")).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByText(/^\d+ of 600 characters$/)).toBeVisible();
  expect(errors()).toEqual([]);
});

test("Verification Center and naive-vs-verified wait for a real server pass", async ({ page }) => {
  await page.goto(STUDIO_BN);
  await expect(page.getByRole("heading", { name: "Verification Center" })).toBeVisible();
  await expect(page.getByText("No checks have run on this text yet.")).toBeVisible();
  await expect(page.getByRole("heading", { name: /Naive vs\. verified/ })).toBeVisible();
  await expect(page.getByText("Available once a text has passed automated checks on the server.")).toBeVisible();
  await expectNoGreenPass(page);
});
