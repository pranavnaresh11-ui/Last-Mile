/**
 * Harness runner CLI (BUILD_SPEC 15.4, task B-009).
 *   pnpm harness --lang vi,bn --limit 80 --seed 13 --mode rules-only|mock-ai|live [--write-metrics]
 *
 * rules-only and mock-ai never call a model and never write data/metrics (their output goes to the
 * gitignored data/harness/cache/dev-*.json). live needs GEMINI_API_KEY (from the environment or .env.local)
 * and calls Lane A's runGate/composeLoop in-process; it writes data/harness/cases-<lang>.json and, with
 * --write-metrics, data/metrics/verification-metrics.json. Model calls are cached in data/harness/cache.
 * Live options: --pace-ms N (wait between model-backed runs; default 8000 for free-tier keys).
 * The daily model-call cap (DAILY_MODEL_CALL_CAP, default 300) applies per process; a full live run needs
 * more, so set DAILY_MODEL_CALL_CAP=900 for the run.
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
import { composeCleanItems, liveRunner as makeLiveRunner, mockAiRunner, rulesOnlyRunner, runCases, type HarnessMode } from "@/core/harness/runner";
import { createLlmClientFromEnv, FileCache, type LlmClient } from "@/core/llm";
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
const paceMs = Number(arg("pace-ms", "8000"));
if (!["rules-only", "mock-ai", "live"].includes(mode)) throw new Error(`Unknown --mode ${mode}`);

const ROOT = process.cwd();
const devOut = path.join(ROOT, "data/harness/cache");

function pct(k: number, n: number) {
  return n === 0 ? "n=0" : `${k}/${n} (${Math.round((k / n) * 1000) / 10}%)`;
}

/** Loads .env.local into process.env (without printing anything) so `pnpm harness --mode live` works locally. */
function loadEnvLocal(): void {
  const file = path.join(ROOT, ".env.local");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m || process.env[m[1]!] !== undefined) continue;
    process.env[m[1]!] = m[2]!.replace(/^["']|["']$/g, "");
  }
}

function liveClient(): LlmClient {
  loadEnvLocal();
  const llm = createLlmClientFromEnv(process.env, { cache: new FileCache(path.join(ROOT, "data/harness/cache")) });
  if (!llm) {
    throw new Error("Live mode needs GEMINI_API_KEY (set it in .env.local or the environment). Nothing was run. Use --mode rules-only meanwhile.");
  }
  return llm;
}

/** Spec 15.3 demo-language sources: the filled English FCC templates plus the demo alert. */
function demoLanguageSources(templates: ReturnType<typeof loadFccTemplates>): { id: string; alertTypeKey: string; sourceText: string }[] {
  const en = fccCleanItems(templates, "en").map((it) => ({ id: it.alertTypeKey, alertTypeKey: it.alertTypeKey, sourceText: it.sourceText }));
  const demoFile = path.join(ROOT, "data/demo/alert.json");
  if (fs.existsSync(demoFile)) {
    const demo = JSON.parse(fs.readFileSync(demoFile, "utf8")) as { id: string; alertTypeKey: string; sourceText?: { composeSource?: string } };
    const text = demo.sourceText?.composeSource?.trim();
    if (text) en.push({ id: demo.id, alertTypeKey: demo.alertTypeKey, sourceText: text });
  }
  return en;
}

async function main() {
  const templates = loadFccTemplates();
  const fccLangs = fccAnswerKeyLanguages();
  const content = (code: string): ContentBundle => ({ language: getLanguageConfig(code), glossary: getGlossary(code), mustPreserve: getMustPreserve() });
  const llm = mode === "live" ? liveClient() : null;
  const factsCache = new Map<string, AlertFacts | null>();
  const extracted = async (sourceText: string): Promise<AlertFacts | null> => {
    if (!llm) return null;
    if (!factsCache.has(sourceText)) factsCache.set(sourceText, await gate.extractSourceFacts(sourceText, llm));
    return factsCache.get(sourceText) ?? null;
  };
  const limitations: string[] = [];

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
      if (mode !== "live" || !llm) {
        console.log(`\n${code}: no FCC human translation exists; clean texts must come from the model translator (live mode only). Skipped in ${mode} mode.`);
        continue;
      }
      const sources = [];
      for (const s of demoLanguageSources(templates)) sources.push({ ...s, facts: await extracted(s.sourceText) });
      const composed = await composeCleanItems(sources, code, bundle, llm, { paceMs, languageName: bundle.language.name });
      items = composed.items;
      console.log(`\n${code}: composed ${sources.length} sources with the LLM translator; kept ${items.length} that passed, dropped ${composed.dropped.length}.`);
      for (const d of composed.dropped) console.log(`  dropped ${d.id}: ${d.status} (${d.reason})`);
      limitations.push(
        `${bundle.language.name}: clean texts are machine translations that passed our checks; they were not reviewed by a professional translator. ${composed.dropped.length} of ${sources.length} composed drafts did not pass and were dropped.`,
      );
    }
    // Facts: model-extracted in live mode; the gate's own no-facts fallbacks otherwise (and for corruptions when extraction failed).
    if (llm) for (const it of items) await extracted(it.sourceText);
    const factsFor = (it: CleanItem): AlertFacts => factsCache.get(it.sourceText) ?? fallbackFacts(it);
    const cases = buildCases(items, { language: bundle.language, glossary: bundle.glossary, factsFor, seed, limit });
    const runner = mode === "rules-only" ? rulesOnlyRunner(bundle) : mode === "mock-ai" ? mockAiRunner(bundle) : makeLiveRunner(bundle, llm!, { paceMs });
    const ran = await runCases(cases, runner, code, (c) => (llm ? (factsCache.get(c.sourceText) ?? null) : null));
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
      modelIds: { generator: llm?.generatorModel ?? null, verifier: llm?.verifierModel ?? null },
      languages: results,
      method: "How often the gate blocks seeded errors planted into real alert translations, and how often it wrongly blocks clean translations. It does not measure how often real translators make mistakes.",
      limitations,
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
