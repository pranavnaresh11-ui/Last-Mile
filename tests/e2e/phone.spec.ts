import { expect, test } from "@playwright/test";
import { IDA, STUDIO_BN, escapeRe, expectNoHorizontalOverflow, idaHeadline } from "./helpers";

// Spec 18.3 step 9: repeat the demo path at phone width (375 px, smallest common iPhone).
test.use({ viewport: { width: 375, height: 812 } });

test("Overview at 375 px", async ({ page }) => {
  await page.goto("/");
  const h = await idaHeadline(page);
  await expect(page.getByText(new RegExp(`≈ ${escapeRe(h.est)}`)).first()).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test("Ida alert page at 375 px: numbers readable without the map", async ({ page }) => {
  await page.goto(IDA);
  await expect(page.getByRole("region", { name: "Who this warning may not reach" }).getByText((await idaHeadline(page)).est, { exact: false }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Write alert in Bengali" })).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test("Studio at 375 px stacks and keeps the budget visible", async ({ page }) => {
  await page.goto(STUDIO_BN);
  await page.getByRole("textbox", { name: /^Draft in / }).fill("এখনই উঁচু স্থানে যান।");
  await expect(page.getByText(/\/ 360 characters/)).toBeVisible();
  await expect(page.getByRole("figure", { name: "Phone preview" })).toBeVisible();
  await expectNoHorizontalOverflow(page);
});
