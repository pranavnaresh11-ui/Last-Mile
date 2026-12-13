import { expect, test, type Page } from "@playwright/test";
import { IDA, IDA_ID, escapeRe, idaHeadline, watchErrors } from "./helpers";
import { measuredCatches } from "./metrics";

/** The nine screens of the application, in sidebar order, with the path each opens. */
const NAV: [string, string][] = [
  ["Overview", "/overview"],
  ["Intelligence Map", "/map"],
  ["Incident Command", "/incidents"],
  ["Translation & Verification", "/translate"],
  ["Design Studio", "/studio"],
  ["Preparedness", "/prepare"],
  ["Analytics & Testing", "/analytics"],
  ["Organization", "/organization"],
  ["Settings", "/settings"],
];

/** The main navigation: always in the sidebar on desktop; behind the menu button on a phone. */
async function mainNav(page: Page, isMobile: boolean) {
  if (isMobile) await page.getByRole("button", { name: "Open navigation" }).click();
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav).toBeVisible();
  return nav;
}

test("Overview loads with the demo badge, the never-sends line and no console errors", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await expect(page).toHaveURL(/\/overview$/);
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

test("the sidebar lists the nine screens and every link opens its page", async ({ page, isMobile }) => {
  await page.goto("/overview");
  let nav = await mainNav(page, isMobile);
  for (const [name, path] of NAV) {
    await expect(nav.getByRole("link", { name, exact: true })).toHaveAttribute("href", path);
  }
  await expect(nav.getByRole("link")).toHaveCount(NAV.length);
  await expect(nav.getByRole("link", { name: "Overview", exact: true })).toHaveAttribute("aria-current", "page");
  if (isMobile) await page.keyboard.press("Escape");

  for (const [name, path] of NAV.slice(1)) {
    nav = await mainNav(page, isMobile);
    await nav.getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${escapeRe(path)}$`));
    await expect(page.locator("main h1")).toBeVisible();
    await expect(page.locator("h1")).toHaveCount(1);
  }
});

test("old paths redirect to the new route map and keep their query", async ({ page }) => {
  for (const [from, to] of [
    ["/alerts?mode=demo", "/incidents?mode=demo"],
    [`/alerts/${IDA_ID}?mode=demo`, `${IDA}?mode=demo`],
    [`/alerts/${IDA_ID}/studio?lang=vi&format=wea90&mode=demo`, `/translate/${IDA_ID}?lang=vi&format=wea90&mode=demo`],
    ["/check", "/translate/check"],
    ["/honesty", "/analytics"],
  ] as const) {
    await page.goto(from);
    await expect(page, `${from} should land on ${to}`).toHaveURL(new RegExp(`${escapeRe(to)}$`));
    await expect(page.locator("h1")).toHaveCount(1);
  }
});

test("sample workspace chrome is labeled DEMO DATA: organization, profile and team notifications", async ({ page, isMobile }) => {
  await page.goto("/settings");
  if (isMobile) await page.getByRole("button", { name: "Open navigation" }).click();
  await expect(page.getByRole("button", { name: /^Organization: .*DEMO DATA/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Profile menu: .*DEMO DATA/ }).last()).toBeVisible();
  await page.getByRole("button", { name: /^Notifications/ }).last().click();
  const panel = page.getByRole("dialog", { name: "Notifications" });
  // Real notices (from /api/health) and sample team activity are separate sections; only the sample one carries the label.
  await expect(panel.getByRole("heading", { name: "System" })).toBeVisible();
  const team = panel.getByRole("region", { name: "Team" });
  await expect(team.getByText("DEMO DATA", { exact: true })).toBeVisible();
  await expect(panel.getByText(/nothing is delivered to anyone/)).toBeVisible();
});

test("command search opens with Ctrl+K, finds the Ida replay and a language, and navigates", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard flow is a desktop check");
  await page.goto("/settings");
  await page.keyboard.press("Control+k");
  const box = page.getByRole("combobox", { name: "Search Last Mile" });
  await expect(box).toBeFocused();
  const results = page.getByRole("listbox", { name: "Search results" });
  await expect(results.getByRole("option", { name: /Hurricane Ida replay.*DEMO DATA/ })).toBeVisible();

  // Languages come from /api/languages (sourced configs only); the native name carries its lang attribute.
  await box.fill("bengali");
  const bengali = results.getByRole("option", { name: /^Bengali/ }).first();
  await expect(bengali).toBeVisible();
  await expect(bengali.locator('[lang="bn"]')).toBeAttached();

  // Sample people are findable but always under a DEMO DATA group label.
  await box.fill("duty officer");
  await expect(results.getByText("Team", { exact: true })).toBeVisible();
  await expect(results.getByText("DEMO DATA", { exact: true }).first()).toBeVisible();

  await box.fill("ida replay");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`${escapeRe(IDA)}\\?mode=demo$`));
  await expect(page.getByRole("combobox", { name: "Search Last Mile" })).toHaveCount(0);

  // Nothing matches: an honest empty state, not a made-up result.
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox", { name: "Search Last Mile" }).fill("zzzz-no-such-thing");
  await expect(page.getByText(/Nothing matches/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("combobox", { name: "Search Last Mile" })).toHaveCount(0);
});

test("the sidebar collapses to icons with named links, and the choice survives a reload", async ({ page, isMobile }) => {
  test.skip(isMobile, "the sidebar is a drawer on phones");
  await page.goto("/overview");
  const sidebar = page.getByRole("complementary", { name: "Sidebar" });
  await expect(sidebar).toHaveAttribute("data-collapsed", "false");
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect(sidebar).toHaveAttribute("data-collapsed", "true");
  // Icon-only links keep their accessible names.
  for (const [name] of NAV) await expect(sidebar.getByRole("link", { name, exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("complementary", { name: "Sidebar" })).toHaveAttribute("data-collapsed", "true");
  await page.keyboard.press("[");
  await expect(page.getByRole("complementary", { name: "Sidebar" })).toHaveAttribute("data-collapsed", "false");
});

test("screens that are not built yet say so and show no results", async ({ page }) => {
  for (const [path, title] of [["/map", "Intelligence Map"], ["/studio", "Design Studio"], ["/organization", "Organization"], ["/settings", "Settings"]] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.getByText("This screen is being built")).toBeVisible();
    await expect(page.getByText("Passed automated checks", { exact: true })).toHaveCount(0);
    await expect(page.locator("main button")).toHaveCount(0);
  }
});

test("skip link is the first tab stop and moves focus to the main content", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard flow is a desktop check");
  await page.goto("/overview");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toHaveAttribute("href", "#main");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
});
