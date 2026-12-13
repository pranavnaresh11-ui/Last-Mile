import { expect, test } from "@playwright/test";
import { IDA } from "./helpers";

// Sample-data mode only: the live NWS feed changes minute to minute.
test("alerts list in sample mode pins the Ida replay and shows the filters", async ({ page }) => {
  await page.goto("/alerts?mode=demo");
  await expect(page.getByRole("heading", { level: 1, name: "Alerts" })).toBeVisible();
  const pinned = page.getByRole("link", { name: /Hurricane Ida replay/ });
  await expect(pinned).toBeVisible();
  await expect(page.getByLabel("Phone-alert types only")).toBeChecked();
  await expect(page.getByLabel("Has impact estimate")).toBeVisible();
  const severity = page.getByLabel("Severity");
  await severity.selectOption({ label: "Severe or worse" });
  await expect(severity).toHaveValue(/.+/);
  await pinned.click();
  await expect(page).toHaveURL(new RegExp(`${IDA}`));
});

test("the data-source switch offers live and sample modes", async ({ page }) => {
  await page.goto("/alerts?mode=demo");
  const group = page.getByRole("group", { name: "Data source" });
  await expect(group.getByRole("link", { name: "Sample data" })).toHaveAttribute("aria-current", "true");
  await expect(group.getByRole("link", { name: "Live alerts" })).toHaveAttribute("href", "/alerts?mode=live");
});
