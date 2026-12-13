// usage: node shoot.mjs <baseURL> <label> <path> [full]
import { chromium } from "@playwright/test";
const [base, label, path, full] = process.argv.slice(2);
const out = "/private/tmp/claude-501/s/125706321862/scratchpad/ui-shots/analytics";
const browser = await chromium.launch();
for (const [name, viewport] of [["desktop", { width: 1440, height: 900 }], ["mobile", { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base + path, { waitUntil: "networkidle", timeout: 90000 }).catch((e) => errors.push("goto: " + e.message));
  await page.waitForTimeout(1200);
  if (full) {
    // <main id="main"> is the scroll container: grow the viewport to its content so a full shot is possible.
    const h = await page.evaluate(() => document.getElementById("main")?.scrollHeight ?? 900);
    await page.setViewportSize({ width: viewport.width, height: Math.min(6000, h + 120) });
    await page.waitForTimeout(400);
  }
  await page.screenshot({ path: `${out}/${label}-${name}.png` });
  if (errors.length) console.log(name, "errors:", errors.slice(0, 5));
  await page.close();
}
await browser.close();
console.log("done", label);
