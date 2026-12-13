// LOCAL VISUAL PREVIEW ONLY. Never committed. Builds a metrics file from the rules-only dev run so the measured layout can be looked at.
import fs from "node:fs";
import { buildLanguageMetrics } from "@/core/metrics";
const cases = JSON.parse(fs.readFileSync("data/harness/cache/dev-rules-only-cases-vi.json", "utf8"));
const vi = buildLanguageMetrics("vi", "fcc_human", cases);
const bnCases = cases.filter((_: unknown, i: number) => i % 3 !== 0).map((c: { id: string }) => ({ ...c, id: c.id.replace(/^vi:/, "bn:") }));
const bn = buildLanguageMetrics("bn", "model_passed_unreviewed", bnCases);
fs.writeFileSync("data/harness/cases-vi.json", JSON.stringify(cases, null, 2));
fs.writeFileSync("data/harness/cases-bn.json", JSON.stringify(bnCases, null, 2));
fs.writeFileSync(
  "data/metrics/verification-metrics.json",
  JSON.stringify({ metricsVersion: 1, placeholder: false, runAt: "2026-12-13T14:40:00.000Z", gitSha: "0000000preview0000000000000000000000000", modelIds: { generator: "gemini-3.5-flash-lite", verifier: "claude:claude-sonnet-5-5" }, languages: [vi, bn], method: "PREVIEW FILE, not a real run.", limitations: ["PREVIEW: layout check only."] }, null, 2),
);
console.log("preview written", vi.corrupted.overall, vi.misses.length);
