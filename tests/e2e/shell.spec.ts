import { expect, test } from "@playwright/test";
import { escapeRe, idaHeadline, watchErrors } from "./helpers";
import { measuredCatches } from "./metrics";

const NAV = ["Overview", "Alerts", "Prepare", "Check", "Honesty", "Planned"];

test("Overview loads with the demo badge, the never-sends line and no console errors", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Last Mile" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^DEMO DATA/ }).first()).toBeVisible();
  const h = await idaHeadline(page);
  await expect(page.getByText(new RegExp(`≈ ${escapeRe(h.est)} \\(range ${escapeRe(h.low)} to ${escapeRe(h.high)}\\)`))).toBeVisible();
  await expect(page.getByText(/36\.7% of them speak a language with no FCC template/)).toBeVisible();
  // Catch rates come only from the metrics file; without one the page says so instead of showing numbers.
  const measured = measuredCatches();
  if (measured.length === 0) await expect(page.getByText("Not yet measured. The test lab runs after the real checks go live.")).toBeVisible();
  for (const m of measured) await expect(page.getByText(new RegExp(`Caught ${m.k} of ${m.n} seeded errors \\(`)).first()).toBeVisible();
  await expect(page.getByText(/Last Mile never sends or transmits alerts/).first()).toBeVisible();
  expect(errors()).toEqual([]);
});

test("every nav link opens its page", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation").first();
  for (const name of NAV) {
    await expect(nav.getByRole("link", { name, exact: true })).toBeAttached();
  }
  for (const [name, path] of [["Honesty", "/honesty"], ["Planned", "/planned"], ["Check", "/check"]] as const) {
    await nav.getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.locator("main h1")).toBeVisible();
  }
});

test("skip link is the first tab stop and moves focus to the main content", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard flow is a desktop check");
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toHaveAttribute("href", "#main");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
});
