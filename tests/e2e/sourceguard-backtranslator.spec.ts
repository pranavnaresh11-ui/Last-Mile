import { expect, test } from "@playwright/test";
import { expectNoGreenPass, IDA } from "./helpers";

test("alert page: SourceGuard checks the FCC English short text against the full Ida warning", async ({ page }) => {
  await page.goto(`${IDA}?mode=demo`);
  const sg = page.getByTestId("sourceguard");
  await expect(sg.getByRole("heading", { name: /SourceGuard/ })).toBeVisible();
  const box = sg.getByRole("textbox", { name: "Short English phone text" });
  await expect(box).toHaveValue(/FLASH FLOOD EMERGENCY/);
  await expect(sg.getByText(/FCC's official English phone-alert template/)).toBeVisible();
  // The FCC text leaves out "Move to higher ground": review, not a pass.
  await expect(sg.getByTestId("sourceguard-overall")).toHaveText("Needs review");
  await expect(sg.locator('[data-sg-status="warn"]').filter({ hasText: /Move to higher ground/ })).toBeVisible();
  await expectNoGreenPass(page);

  // Plant an unsupported action and a reversed "do not".
  await box.fill("Flash flood emergency until 11:30 PM EDT. Take shelter in a basement. Attempt to travel.");
  await expect(sg.getByTestId("sourceguard-overall")).toHaveText("Not supported by the full warning");
  await expect(sg.locator('[data-sg-status="fail"]')).not.toHaveCount(0);
  await expect(sg.getByText("Your text (edited).")).toBeVisible();
  await expect(page.locator("h1")).toHaveCount(1);
});

test("check page: SourceGuard on the demo, a paste mode, and an honest second back-translator", async ({ page }) => {
  await page.goto("/check");
  const sg = page.getByTestId("sourceguard");
  await expect(sg.getByRole("textbox", { name: "Short English phone text" })).toHaveValue(/FLASH FLOOD EMERGENCY/);
  await expect(sg.getByTestId("sourceguard-overall")).toHaveText("Needs review");

  await page.getByRole("radio", { name: "Paste English alert text" }).check();
  await expect(sg.getByTestId("sourceguard-overall")).toHaveText("Nothing to check yet");
  await sg.getByRole("textbox", { name: "Full warning text" }).fill("Flash flood warning until 9:00 PM. Move to higher ground. Do not drive through flooded roads.");
  await sg.getByRole("textbox", { name: "Short English phone text" }).fill("Flash flood warning until 9:00 PM. Drive through flooded roads.");
  await expect(sg.getByTestId("sourceguard-overall")).toHaveText("Not supported by the full warning");
  await expect(page.locator("h1")).toHaveCount(1);
});

test("the old 'not configured' second back-translator placeholder is gone from /check", async ({ page }) => {
  await page.goto("/check");
  await expect(page.getByRole("textbox", { name: "Translated alert text" })).toBeVisible();
  await expect(page.getByTestId("second-back-translator")).toHaveCount(0);
});
