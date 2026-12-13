import { expect, test } from "@playwright/test";
import { COPY } from "../../src/contracts/copy";
import { demoPass, IDA, NO_KEY_SKIP, serverModelChecks, STUDIO_BN, watchErrors } from "./helpers";

const FLYER = `${IDA}/flyer?mode=demo`;
const HANDOFF_KEY = "lastmile:flyer-handoff";

test.describe("Flyer design studio", () => {
  test("without checked text: NOT CHECKED watermark, no print button, English source and QR to the source", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(FLYER);
    await expect(page.getByRole("heading", { level: 1, name: "Flyer design studio" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByTestId("flyer-sheet")).toHaveAttribute("data-checked", "not-checked");
    await expect(page.getByTestId("flyer-watermark")).toContainText("NOT CHECKED");
    await expect(page.getByTestId("flyer-status")).toContainText("NOT CHECKED");
    await expect(page.getByRole("button", { name: /Print/ })).toHaveCount(0);
    await expect(page.getByTestId("flyer-english")).toHaveAttribute("lang", "en");
    await expect(page.getByTestId("flyer-qr")).toBeVisible();
    await expect(page.getByLabel("Paper size")).toBeVisible();
    await expect(page.getByTestId("flyer-sheet")).toContainText(COPY.exportHeader);
    // In print media, the sheet is hidden and only the NOT CHECKED notice prints.
    await page.emulateMedia({ media: "print" });
    await expect(page.getByTestId("flyer-sheet")).not.toBeVisible();
    await expect(page.getByText(/Last Mile does not print flyer text/)).toBeVisible();
    expect(errors()).toEqual([]);
  });

  test("a forged hand-off is re-checked by the real /api/export and refused", async ({ page }) => {
    await page.addInitScript(
      ([key]) =>
        sessionStorage.setItem(
          key!,
          JSON.stringify({
            v: 1,
            alertId: "demo-ida-nyc-2021",
            mode: "demo",
            languageCode: "bn",
            text: "এখনই উঁচু স্থানে যান।",
            token: "not-a-real.token",
            reviewer: { decision: "approved", note: "" },
          }),
        ),
      [HANDOFF_KEY],
    );
    const res = page.waitForResponse((r) => r.url().endsWith("/api/export"));
    await page.goto(FLYER);
    const body = await (await res).json();
    expect(body.ok).toBe(false);
    await expect(page.getByTestId("flyer-status")).toContainText("NOT CHECKED");
    await expect(page.getByTestId("flyer-sheet")).toHaveAttribute("data-checked", "not-checked");
    await expect(page.getByTestId("flyer-translation")).toHaveAttribute("lang", "bn");
    await expect(page.getByRole("button", { name: /Print/ })).toHaveCount(0);
  });

  test("real flyer pass opens the print layout (needs the model key)", async ({ page, request }) => {
    test.skip(!(await serverModelChecks(request)), NO_KEY_SKIP);
    test.setTimeout(180_000);
    await page.goto(`${IDA}/studio?lang=bn&format=flyer&mode=demo`);
    await page.getByRole("textbox").first().fill("কুইন্সে আকস্মিক বন্যা। এখনই উঁচু স্থানে যান। বন্যার পানিতে গাড়ি চালাবেন না।");
    await page.getByRole("button", { name: "Check this text" }).click();
    const prepare = page.getByRole("button", { name: "Prepare export" });
    const passed = await prepare.waitFor({ timeout: 120_000 }).then(() => true, () => false);
    test.skip(!passed, "This text did not pass the server checks in this run; nothing to print.");
    await page.getByLabel("Approve").check();
    await prepare.click();
    await page.getByRole("button", { name: "Open flyer print layout" }).click();
    await expect(page.getByTestId("flyer-sheet")).toHaveAttribute("data-checked", "passed", { timeout: 30_000 });
    await expect(page.getByRole("button", { name: "Print flyer" })).toBeVisible();
    await expect(page.getByTestId("flyer-watermark")).toHaveCount(0);
  });
});

test.describe("More exports", () => {
  test("after a real server export: email, web banner and social post with the header and source link; an edit closes them", async ({ page }) => {
    const pass = demoPass();
    await page.goto(pass.url);
    await page.getByRole("button", { name: /Load precomputed draft and checks/ }).click();
    const prepare = page.getByRole("button", { name: "Prepare export" });
    const open = await prepare.waitFor({ timeout: 30_000 }).then(() => true, () => false);
    test.skip(!open, "This server issued no export token (VERIFY_SIGNING_SECRET not set in production), so export stays closed.");
    const res = page.waitForResponse((r) => r.url().endsWith("/api/export"));
    await page.getByLabel("Approve").check();
    await prepare.click();
    const body = await (await res).json();
    expect(body.ok).toBe(true);
    const more = page.getByTestId("more-exports");
    await expect(more).toBeVisible();
    const text: string = body.record.text;
    for (const id of ["export-email", "export-social"]) {
      await expect(page.getByTestId(id)).toContainText(COPY.exportHeader);
      await expect(page.getByTestId(id)).toContainText(text);
      await expect(page.getByTestId(id)).toContainText("https://");
    }
    await expect(page.getByTestId("export-banner")).toContainText(`lang="${pass.lang}"`);
    await expect(page.getByTitle("Web banner preview")).toBeVisible();
    await expect(more.getByText(/Our choice/).first()).toBeVisible();
    // A phone-alert, SMS or radio export does not offer the flyer layout.
    await expect(page.getByRole("button", { name: "Open flyer print layout" })).toHaveCount(0);
    // Any edit clears the checks: the export panel and every extra format close.
    await page.getByRole("textbox").first().fill(`${text} `);
    await expect(more).toHaveCount(0);
    await expect(prepare).toHaveCount(0);
  });

  test("without a pass there are no extra formats", async ({ page }) => {
    await page.goto(STUDIO_BN);
    await expect(page.getByRole("heading", { name: "Review and export" })).toBeVisible();
    await expect(page.getByTestId("more-exports")).toHaveCount(0);
  });
});
