import { expect, test } from "@playwright/test";
import { modelLabel } from "../../src/lib/client/modelLabel";
import { IDA, STUDIO_BN, demoFail, demoPass, demoResults, escapeRe, expectNoGreenPass, isDemoFail, isDemoPass, loadPrecomputed, watchErrors } from "./helpers";

// A-012: in demo mode the server serves the precomputed Ida results (real model runs, stored as measured).
// Which language and format passed is read from data/demo/compose, never hard-coded: a re-run can flip any
// verdict. These need no key: the rule rows are re-run on the server and the token is signed only for a pass.

const PASS = demoPass();
const FAIL = demoFail();

test(`Studio precomputed pass (${PASS.lang} ${PASS.format}): real model rows, attempt history, and export opens`, async ({ page }) => {
  const errors = watchErrors(page);
  await loadPrecomputed(page, PASS.url);
  const vc = page.locator("section[aria-labelledby=vc-h]");
  await expect(vc.getByText("Passed automated checks", { exact: true }).first()).toBeVisible();
  await expect(vc.getByText(new RegExp(`checker ${escapeRe(modelLabel(PASS.verifierId) ?? PASS.verifierId)}`))).toBeVisible();
  await expect(vc.getByText("Back-translation", { exact: true })).toBeVisible();
  await expect(vc.getByRole("heading", { name: `Attempts (${PASS.attempts})` })).toBeVisible();
  if (PASS.attempts > 1) await expect(vc.getByText(/Feedback given to this attempt:/).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Prepare export" })).toBeVisible();
  await expect(page.getByText(/Placeholder/)).toHaveCount(0);
  expect(errors()).toEqual([]);
});

test(`Studio precomputed pass (${PASS.lang} ${PASS.format}): export sends its channel and returns the body and a verification record`, async ({ page }) => {
  await loadPrecomputed(page, PASS.url);
  // Human approval is never pre-selected: export stays closed until a person chooses a decision.
  await expect(page.getByRole("button", { name: "Prepare export" })).toBeDisabled();
  await page.getByLabel("Approve").check();
  for (const box of await page.getByRole("group", { name: /Reviewer checklist/ }).getByRole("checkbox").all()) await box.check();
  const req = page.waitForRequest((r) => r.url().endsWith("/api/export") && r.method() === "POST");
  const res = page.waitForResponse((r) => r.url().endsWith("/api/export"));
  await page.getByRole("button", { name: "Prepare export" }).click();
  const sent = (await req).postDataJSON();
  expect(sent.channel).toBe(PASS.format);
  expect(typeof sent.token).toBe("string");
  const body = await (await res).json();
  expect(body.ok).toBe(true);
  expect(body.record.channel).toBe(PASS.format);
  expect(body.record.gateStatus).toBe("passed_automated");
  const pre = page.getByTestId("export-body");
  await expect(pre).toBeVisible();
  expect((await pre.innerText()).trimStart().startsWith("UNOFFICIAL DRAFT")).toBe(true);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /Download verification record/ }).click();
  expect((await download).suggestedFilename()).toMatch(/\.json$/);
});

test(`Studio precomputed failure (${FAIL.lang} ${FAIL.format}): shown as measured, with the server's reasons, and export stays closed`, async ({ page }) => {
  const errors = watchErrors(page);
  const served = page.waitForResponse((r) => r.url().endsWith("/api/compose"));
  await loadPrecomputed(page, FAIL.url);
  const final = (await (await served).json()).final as { status: string; token: string | null; checks: { status: string; reason: string }[] };
  expect(final.status).toBe("failed");
  expect(final.token).toBeNull();
  const reasons = final.checks.filter((c) => c.status === "fail").map((c) => c.reason);
  expect(reasons.length).toBeGreaterThan(0);
  const vc = page.locator("section[aria-labelledby=vc-h]");
  await expect(vc.getByText("Failed: export blocked").first()).toBeVisible();
  await expect(vc.getByText(reasons[0]!.slice(0, 60)).first()).toBeVisible();
  // The writer's own "kept / dropped" summary may disagree with the checks; it is labelled as its claim, not a check.
  if (await page.getByTestId("trim-report").count()) await expect(page.getByTestId("trim-report")).toContainText("not a check");
  await expect(vc.getByRole("heading", { name: `Attempts (${FAIL.attempts})` })).toBeVisible();
  await expect(page.getByRole("button", { name: "Prepare export" })).toHaveCount(0);
  await expectNoGreenPass(page);
  expect(errors()).toEqual([]);
});

test("Studio: every precomputed tab shows the server's own verdict; only passes open export", async ({ page }) => {
  test.setTimeout(120_000);
  for (const r of demoResults()) {
    await loadPrecomputed(page, r.url);
    const vc = page.locator("section[aria-labelledby=vc-h]");
    if (isDemoPass(r)) {
      await expect(vc.getByText("Passed automated checks", { exact: true }).first(), `${r.lang} ${r.format}`).toBeVisible();
      await expect(page.getByRole("button", { name: "Prepare export" }), `${r.lang} ${r.format}`).toBeVisible();
    } else {
      // needs_human ("cannot fit") results carry a failed final gate: never green, never exportable.
      await expect(vc.getByText(/Failed: export blocked|Needs human review/).first(), `${r.lang} ${r.format}`).toBeVisible();
      await expectNoGreenPass(page);
      await expect(page.getByRole("button", { name: "Prepare export" }), `${r.lang} ${r.format}`).toHaveCount(0);
    }
  }
});

test("Studio: switching the format tab clears the pass and its token; the new format must pass on its own", async ({ page }) => {
  const all = demoResults();
  const otherPass = all.find((r) => r.lang === PASS.lang && r.format !== PASS.format && isDemoPass(r));
  const sameLangFail = all.find((r) => r.lang === PASS.lang && isDemoFail(r));
  await loadPrecomputed(page, PASS.url);
  await expect(page.getByRole("button", { name: "Prepare export" })).toBeVisible();
  const next = otherPass ?? sameLangFail;
  test.skip(!next, `No other precomputed ${PASS.lang} format to switch to.`);
  const tabName = (f: string) => ({ wea360: /Phone alert 360/, wea90: /Phone alert 90/, sms: /SMS/, radio: /Radio/ })[f]!;
  await page.getByRole("tab", { name: tabName(next!.format) }).click();
  await expect(page.getByRole("tab", { name: tabName(next!.format) })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "Prepare export" })).toHaveCount(0);
  await expect(page.getByText("No checks have run on this text yet.")).toBeVisible();
  if (otherPass) {
    // Another format that passed in the precompute gets its own token, and export sends its own channel.
    await page.getByRole("button", { name: /Load precomputed draft and checks/ }).click();
    await expect(page.getByRole("button", { name: "Prepare export" })).toBeVisible({ timeout: 30_000 });
    await page.getByLabel("Approve").check();
    const req = page.waitForRequest((r) => r.url().endsWith("/api/export") && r.method() === "POST");
    await page.getByRole("button", { name: "Prepare export" }).click();
    expect((await req).postDataJSON().channel).toBe(otherPass.format);
  }
  if (sameLangFail) {
    // A format that failed never opens export.
    await page.getByRole("tab", { name: tabName(sameLangFail.format) }).click();
    await expect(page.getByRole("tab", { name: tabName(sameLangFail.format) })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("button", { name: "Prepare export" })).toHaveCount(0);
    await page.getByRole("button", { name: /Load precomputed draft and checks/ }).click();
    await expect(page.getByText("Failed: export blocked").first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: "Prepare export" })).toHaveCount(0);
  }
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
