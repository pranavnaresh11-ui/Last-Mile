import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";
import { IDA, watchErrors } from "./helpers";

test.describe("Overlapping alerts", () => {
  test("Ida replay page compares the archived warnings that overlapped it", async ({ page, request }) => {
    const api = await (await request.get("/api/alerts/demo-ida-nyc-2021/overlaps?mode=demo")).json();
    const n = api.confirmed.length as number;
    const errors = watchErrors(page);
    await page.goto(IDA);
    await page.getByText(/^More details/).click();
    const panel = page.getByRole("region", { name: n === 0 ? "No other alerts overlap this area" : `Overlaps with ${n} other alert${n === 1 ? "" : "s"}` });
    await expect(panel).toBeVisible();
    await expect(panel.getByTestId("overlap-summary")).toContainText(`Compared with ${api.candidatesScanned} archived`);
    await expect(panel.getByText(/Historical replay/)).toBeVisible();
    await expect(panel.getByTestId("overlap-item")).toHaveCount(Math.min(n, 6));
    if (n > 0) {
      const first = panel.getByTestId("overlap-item").first();
      await expect(first.getByRole("table")).toBeVisible();
      await expect(first.getByText(/Shared area about .* km²/)).toBeVisible();
      // Archive records have no severity or instruction: say so, never fill them in.
      await expect(first.getByText("Not in this record").first()).toBeVisible();
    }
    await expect(panel.getByText(/rules-only|not a reading of meaning/).first()).toBeVisible();
    expect(errors()).toEqual([]);
  });

  test("alerts page shows the Ida replay's overlap count from the server", async ({ page, request }) => {
    const counts = await (await request.get("/api/alerts/overlaps?mode=demo")).json();
    const c = counts.counts["demo-ida-nyc-2021"]?.confirmed ?? 0;
    test.skip(c === 0, "no overlaps in the demo data");
    await page.goto("/alerts?mode=demo");
    await expect(page.getByText(`Overlaps with ${c} other archived warning${c === 1 ? "" : "s"} from the same night.`)).toBeVisible();
  });

  test("unknown alert is a 404", async ({ request }) => {
    expect((await request.get("/api/alerts/demo-nope/overlaps?mode=demo")).status()).toBe(404);
  });
});

test.describe("Acknowledgement link (local preview)", () => {
  // A short test string, not a real translation: this checks the link mechanics only.
  const text = "পরীক্ষা: acknowledgement link test";
  const id = createHash("sha256").update(text.normalize("NFC"), "utf8").digest("hex");
  const frag = (t: string) =>
    Buffer.from(JSON.stringify({ v: 1, t, l: "bn", a: "demo-ida-nyc-2021", f: "wea360", e: "2026-12-13T09:00:00.000Z" }), "utf8").toString("base64url");

  test("shows the text, counts taps in this browser only, and offers a QR code", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(`/ack/${id}#${frag(text)}`);
    await expect(page.getByRole("heading", { level: 1, name: "Acknowledgement link" })).toBeVisible();
    await expect(page.getByTestId("ack-local-only")).toContainText("Local preview only: no delivery data is collected.");
    const msg = page.getByTestId("ack-text");
    await expect(msg).toHaveText(text);
    await expect(msg).toHaveAttribute("lang", "bn");
    await expect(page.getByTestId("ack-integrity")).toContainText("matches the fingerprint");
    await expect(page.getByRole("img", { name: "QR code for this acknowledgement link" })).toBeVisible();
    await expect(page.getByText(/Planned/).first()).toBeVisible();

    await expect(page.getByTestId("ack-count")).toContainText("Tapped 0 times in this browser");
    await page.getByRole("button", { name: "I understood" }).click();
    await expect(page.getByTestId("ack-count")).toContainText("Tapped 1 time in this browser");
    await page.reload();
    await expect(page.getByTestId("ack-count")).toContainText("Tapped 1 time in this browser");
    expect(errors()).toEqual([]);
  });

  test("a changed text is refused and cannot be acknowledged", async ({ page }) => {
    await page.goto(`/ack/${id}#${frag(`${text} (edited)`)}`);
    await expect(page.getByRole("alert").filter({ hasText: "does not match its fingerprint" })).toBeVisible();
    await expect(page.getByRole("button", { name: "I understood" })).toHaveCount(0);
  });

  test("a link without its message says so", async ({ page }) => {
    await page.goto(`/ack/${id}`);
    await expect(page.getByRole("alert").filter({ hasText: "has no message" })).toBeVisible();
  });
});
