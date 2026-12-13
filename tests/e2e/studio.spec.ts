import { expect, test } from "@playwright/test";
import { STUDIO_BN, expectNoGreenPass } from "./helpers";

test("Studio: loading the demo draft shows the server's real answer, never an unlabelled pass", async ({ page }) => {
  await page.goto(STUDIO_BN);
  await expect(page.getByText("0 of 360 characters")).toBeVisible();
  await page.getByRole("button", { name: /Load precomputed draft and checks/ }).click();
  // Until Lane A's precompute (A-012) exists the server refuses (live generation is off in the public
  // demo); afterwards it serves a labelled precomputed result. Either way: no stub text, no unlabelled pass.
  const refused = page.getByText("The draft could not be prepared");
  const precomputed = page.getByText("Precomputed result (demo mode).");
  await expect(refused.or(precomputed).first()).toBeVisible();
  await expect(page.getByText(/Placeholder response/)).toHaveCount(0);
  if (await refused.isVisible()) {
    await expectNoGreenPass(page);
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

test("Studio: planned formats are labelled Planned", async ({ page }) => {
  await page.goto(STUDIO_BN);
  for (const name of [/SMS/, /Radio/, /Flyer/]) {
    await expect(page.getByRole("tab", { name })).toContainText(/planned/i);
  }
});

test("Verification Center and naive-vs-verified wait for a real server pass", async ({ page }) => {
  await page.goto(STUDIO_BN);
  await expect(page.getByRole("heading", { name: "Verification Center" })).toBeVisible();
  await expect(page.getByText("No checks have run on this text yet.")).toBeVisible();
  await expect(page.getByRole("heading", { name: /Naive vs\. verified/ })).toBeVisible();
  await expect(page.getByText("Available once a text has passed automated checks on the server.")).toBeVisible();
  await expectNoGreenPass(page);
});
