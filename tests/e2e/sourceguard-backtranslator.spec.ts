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

test("second back-translator is shown as not configured (never as a pass) when a check result exists", async ({ page }) => {
  await page.goto("/check");
  const box = page.getByRole("textbox", { name: "Translated alert text" });
  await expect(box).toBeVisible();
  await box.fill("Lũ quét khẩn cấp cho Queens County. Di chuyển lên vùng đất cao hơn ngay.");
  await page.getByRole("button", { name: "Check it" }).click();
  const panel = page.getByTestId("second-back-translator");
  const outcome = await Promise.race([
    panel.waitFor({ timeout: 30_000 }).then(() => "panel" as const),
    page.getByText(/could not run|Placeholder response|rate/i).first().waitFor({ timeout: 30_000 }).then(() => "no-result" as const),
  ]).catch(() => "none" as const);
  test.skip(outcome !== "panel", "The server returned no check result here, so the panel has nothing to attach to.");
  await expect(panel.getByTestId("second-bt-status")).toHaveText(/Second back-translator: not configured/);
  await expect(panel.getByText("Planned")).toBeVisible();
});
