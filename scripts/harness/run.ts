/**
 * Harness runner CLI (BUILD_SPEC 15.4, task B-009).
 *   pnpm harness --lang vi,bn --limit 80 --seed 13 --mode rules-only|mock-ai|live [--write-metrics]
 *
 * rules-only and mock-ai never call a model and never write data/metrics (their output goes to the
 * gitignored data/harness/cache/dev-*.json). live needs Lane A's runGate (A-010) and GEMINI_API_KEY;
 * it writes data/harness/cases-<lang>.json and, with --write-metrics, data/metrics/verification-metrics.json.
 * The API key is never printed or written anywhere.
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { HarnessMetricsSchema, type AlertFacts, type CorruptionType, type HarnessMetrics, type LanguageMetrics } from "@/contracts";
import { loadFccTemplates } from "@/core/fcc";
import * as gate from "@/core/gate";
import type { ContentBundle } from "@/core/gate/types";
import { buildCases, fallbackFacts, fccCleanItems, type CleanItem } from "@/core/harness/cases";
import { mockAiRunner, rulesOnlyRunner, runCases, type GateRunner, type HarnessMode } from "@/core/harness/runner";
import { getGlossary, getLanguageConfig, getMustPreserve, fccAnswerKeyLanguages } from "@/core/languages";
import { buildLanguageMetrics, isCaught } from "@/core/metrics";

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : fallback;
}
const langs = arg("lang", "vi,bn").split(",").map((s) => s.trim()).filter(Boolean);
const limit = Number(arg("limit", "80"));
const seed = Number(arg("seed", "13"));
const mode = arg("mode", "rules-only") as HarnessMode;
const writeMetrics = process.argv.includes("--write-metrics");
if (!["rules-only", "mock-ai", "live"].includes(mode)) throw new Error(`Unknown --mode ${mode}`);

const ROOT = process.cwd();
const devOut = path.join(ROOT, "data/harness/cache");

function pct(k: number, n: number) {
  return n === 0 ? "n=0" : `${k}/${n} (${Math.round((k / n) * 1000) / 10}%)`;
}

async function liveRunner(content: ContentBundle): Promise<GateRunner> {
  const runGate = (gate as Record<string, unknown>).runGate;
  if (typeof runGate !== "function") {
    throw new Error("Live mode needs Lane A's runGate (A-010) in @/core/gate. It has not landed yet; use --mode rules-only.");
  }
  throw new Error("Live mode wiring is B-009 part 2 (after checkpoint C3). runGate exists now: wire it here.");
  // Part 2: createLlmClientFromEnv + FileCache(data/harness/cache) + extractFacts, then runGate(input, content, llm).
  void content;
}

async function main() {
  const templates = loadFccTemplates();
  const fccLangs = fccAnswerKeyLanguages();
  const content = (code: string): ContentBundle => ({ language: getLanguageConfig(code), glossary: getGlossary(code), mustPreserve: getMustPreserve() });

  const results: LanguageMetrics[] = [];
  for (const code of langs) {
    const bundle = content(code);
    if (!bundle.language) {
      console.log(`\n${code}: no language config in content/, skipped.`);
      continue;
    }
    let items: CleanItem[] = [];
    let answerKey: LanguageMetrics["answerKey"] = "fcc_human";
    if (fccLangs.has(code)) {
      items = fccCleanItems(templates, code);
    } else {
      answerKey = "model_passed_unreviewed";
      if (mode !== "live") {
        console.log(`\n${code}: no FCC human translation exists; clean texts must come from the model translator (live mode only). Skipped in ${mode} mode.`);
        continue;
      }
    }
    // Facts: model-extracted in live mode (part 2); the gate's own no-facts fallbacks otherwise.
    const factsFor = (it: CleanItem): AlertFacts => fallbackFacts(it);
    const cases = buildCases(items, { language: bundle.language, glossary: bundle.glossary, factsFor, seed, limit });
    const runner = mode === "rules-only" ? rulesOnlyRunner(bundle) : mode === "mock-ai" ? mockAiRunner(bundle) : await liveRunner(bundle);
    const ran = await runCases(cases, runner, code, () => null);
    const metrics = buildLanguageMetrics(code, answerKey, ran);
    results.push(metrics);

    const out = mode === "live" ? path.join(ROOT, `data/harness/cases-${code}.json`) : path.join(devOut, `dev-${mode}-cases-${code}.json`);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, JSON.stringify(ran, null, 2) + "\n");

    // Summary table (spec 15.4).
    const applied = ran.filter((c) => c.type !== "clean" && c.applied);
    const clean = ran.filter((c) => c.type === "clean");
    console.log(`\n=== ${code} (${mode}, answer key ${answerKey}, seed ${seed}, limit ${limit}) ===`);
    if (mode !== "rules-only") console.log(`corrupted caught, full gate:  ${pct(applied.filter((c) => isCaught(c.status)).length, applied.length)}`);
    console.log(`corrupted caught, rules only: ${pct(applied.filter((c) => isCaught(c.rulesOnlyStatus)).length, applied.length)}`);
    if (mode !== "rules-only") console.log(`clean false alarms, full gate: ${pct(clean.filter((c) => isCaught(c.status)).length, clean.length)}  (needs_human ${metrics.needsHumanCount})`);
    console.log(`clean false alarms, rules only: ${pct(clean.filter((c) => isCaught(c.rulesOnlyStatus)).length, clean.length)}`);
    console.log("by type (rules only caught / applied, not applicable):");
    for (const [t, v] of Object.entries(metrics.corrupted.byType)) {
      console.log(`  ${t.padEnd(24)} ${pct(v.rulesOnly.k, v.rulesOnly.n).padEnd(16)} n/a ${v.notApplicable}`);
    }
    const roMisses = applied.filter((c) => !isCaught(c.rulesOnlyStatus));
    if (roMisses.length) {
      console.log("rules-only misses:");
      for (const m of roMisses) console.log(`  ${m.id}: ${m.description}`);
    }
    const roFalse = clean.filter((c) => isCaught(c.rulesOnlyStatus));
    if (roFalse.length) {
      console.log("rules-only clean false alarms:");
      for (const m of roFalse) console.log(`  ${m.id}: ${m.rulesOnlyStatus}; failed ${m.failedCheckIds.join(", ")}`);
    }
    console.log(`cases written to ${path.relative(ROOT, out)}`);
  }

  if (mode === "live" && writeMetrics) {
    const metrics: HarnessMetrics = HarnessMetricsSchema.parse({
      metricsVersion: 1,
      placeholder: false,
      runAt: new Date().toISOString(),
      gitSha: execSync("git rev-parse HEAD").toString().trim(),
      modelIds: { generator: null, verifier: null },
      languages: results,
      method: "How often the gate blocks seeded errors planted into real alert translations, and how often it wrongly blocks clean translations. It does not measure how often real translators make mistakes.",
      limitations: [],
    });
    const file = path.join(ROOT, "data/metrics/verification-metrics.json");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(metrics, null, 2) + "\n");
    console.log(`\nmetrics written to ${path.relative(ROOT, file)}`);
  }
}

// Keep CorruptionType referenced for readers of the summary keys.
export type { CorruptionType };

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
