/**
 * Harness runner CLI (BUILD_SPEC 15.4, task B-009).
 *   pnpm harness --lang vi,bn --limit 80 --seed 13 --mode rules-only|mock-ai|live [--write-metrics]
 *
 * rules-only and mock-ai never call a model and never write data/metrics (their output goes to the
 * gitignored data/harness/cache/dev-*.json). live (contract v4: Gemini writes, Groq checks) needs
 * GEMINI_API_KEY and GROQ_API_KEY (environment or .env.local) and calls Lane A's runGate/composeLoop
 * in-process; it writes data/harness/cases-<lang>.json and, with --write-metrics,
 * data/metrics/verification-metrics.json. Model calls are cached in data/harness/cache.
 *
 * Live options:
 *   --generator-pace-ms N   minimum gap between real generator (Gemini) calls; default 4000
 *   --verifier-pace-ms N    minimum gap between real verifier (Groq) calls; default 15000 (4/min, under
 *                           Groq's 8,000 tokens/min); cache hits are never paced
 * Recommended B-009 command (LLM_MIN_INTERVAL_MS also spaces calls inside Lane A's client):
 *   LLM_MIN_INTERVAL_MS=15000 DAILY_MODEL_CALL_CAP=650 pnpm harness --lang vi,bn --limit 80 --seed 13 --mode live --write-metrics
 *   --allow-gemini-verifier run without GROQ_API_KEY (the verifier falls back to Gemini: slower, rate-limited)
 *   --estimate-only         print the upfront estimate and exit (no key needed, no model calls)
 * Before starting it prints the expected and worst-case Gemini calls, Groq calls and minutes, and refuses
 * to start if the worst case is over DAILY_MODEL_CALL_CAP (default 300; set it for the run) or over
 * 900 Groq requests. A 429 that survives Lane A's retry is waited out (retry-after, else 30-60 s) and
 * resumed, except a Groq 429 of type "tokens" with retry-after over 90 s (the daily token cap): the run
 * stops cleanly with that message instead of looping. Finished cases are saved to data/harness/cache/live-progress.json, so re-running the same
 * command after a stop skips them.
 * API keys are never printed or written anywhere.
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { HarnessMetricsSchema, type AlertFacts, type CorruptionType, type HarnessMetrics, type LanguageMetrics } from "@/contracts";
import { loadFccTemplates } from "@/core/fcc";
import * as gate from "@/core/gate";
import type { ContentBundle } from "@/core/gate/types";
import { buildCases, fallbackFacts, fccCleanItems, type CleanItem } from "@/core/harness/cases";
import { DEFAULT_PACE_MS, estimateLiveRun, formatEstimate, Pacer, pacedLlmClient, realClock, RetryAfterTap, type LanguagePlan, type PacedClient } from "@/core/harness/pacing";
import {
  composeCleanItems,
  HarnessStoppedError,
  liveRunner as makeLiveRunner,
  mockAiRunner,
  rulesOnlyRunner,
  runCases,
  type ComposedClean,
  type HarnessMode,
  type RanCase,
} from "@/core/harness/runner";
import { cacheKey, createLlmClientFromEnv, dailyCap, DEFAULT_GENERATOR_MODEL, DEFAULT_GROQ_VERIFIER_MODEL, DEFAULT_VERIFIER_MODEL, FileCache } from "@/core/llm";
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
const paceMs = { generator: Number(arg("generator-pace-ms", String(DEFAULT_PACE_MS.generator))), verifier: Number(arg("verifier-pace-ms", String(DEFAULT_PACE_MS.verifier))) };
const allowGeminiVerifier = process.argv.includes("--allow-gemini-verifier");
const estimateOnly = process.argv.includes("--estimate-only");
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

/** Lane A's optional LLM_MIN_INTERVAL_MS (read by createLlmClientFromEnv; it spaces every real call of the client). */
function clientMinIntervalMs(): number {
  const n = Number.parseInt(process.env.LLM_MIN_INTERVAL_MS ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Model ids the live run would use, resolved like Lane A's createLlmClientFromEnv (works without keys, for --estimate-only). */
function plannedModels(): { generator: string; verifier: string } {
  const env = process.env;
  const generator = env.LLM_GENERATOR_MODEL?.trim() || env.GEMINI_MODEL?.trim() || DEFAULT_GENERATOR_MODEL;
  const groq = Boolean(env.GROQ_API_KEY?.trim()) || !allowGeminiVerifier;
  const verifier = env.LLM_VERIFIER_MODEL?.trim() || (groq ? DEFAULT_GROQ_VERIFIER_MODEL : env.GEMINI_VERIFIER_MODEL?.trim() || DEFAULT_VERIFIER_MODEL);
  return { generator, verifier };
}

/** Throws (nothing run) unless the keys for a live run are present. Never prints a key. */
function checkKeys(): void {
  if (!process.env.GEMINI_API_KEY?.trim()) {
    throw new Error("Live mode needs GEMINI_API_KEY (the generator) in .env.local or the environment. Nothing was run. Use --mode rules-only meanwhile.");
  }
  if (!process.env.GROQ_API_KEY?.trim()) {
    console.warn("WARNING: GROQ_API_KEY is not set, so the verifier falls back to Gemini (gemini-3.8-flash: 19-61 s per call and rate-limited).");
    if (!allowGeminiVerifier) {
      throw new Error("Add GROQ_API_KEY to .env.local, or pass --allow-gemini-verifier to run with the Gemini verifier anyway. Nothing was run.");
    }
  }
}

const harnessCache = new FileCache(path.join(ROOT, "data/harness/cache"));

function liveClient(): PacedClient {
  const tap = new RetryAfterTap();
  const llm = createLlmClientFromEnv(process.env, { cache: harnessCache, fetch: tap.fetch });
  if (!llm) throw new Error("Live mode could not build the model client (a key for the chosen models is missing). Nothing was run.");
  const pacer = new Pacer(paceMs, realClock);
  return pacedLlmClient(llm, { pacer, clock: realClock, cache: harnessCache, retryAfter: () => tap.take(), limitType: () => tap.takeType(), log: (l) => console.log(l) });
}

// ---------- resumable progress (gitignored) ----------

interface Progress {
  progressVersion: 1;
  modelIds: { generator: string; verifier: string };
  /** Extracted source facts by hash of the English source text. */
  facts: Record<string, AlertFacts>;
  composed: Record<string, ComposedClean>;
  /** Finished cases per language, keyed by caseKey(). */
  cases: Record<string, Record<string, RanCase>>;
}

const progressFile = path.join(ROOT, "data/harness/cache/live-progress.json");
const textKey = (t: string) => cacheKey([t]);
const caseKey = (c: { id: string; text: string; sourceText: string }) => `${c.id}|${cacheKey([c.text, c.sourceText])}`;

function loadProgress(models: { generator: string; verifier: string }): Progress {
  const fresh: Progress = { progressVersion: 1, modelIds: models, facts: {}, composed: {}, cases: {} };
  if (!fs.existsSync(progressFile)) return fresh;
  try {
    const p = JSON.parse(fs.readFileSync(progressFile, "utf8")) as Progress;
    if (p.progressVersion === 1 && p.modelIds?.generator === models.generator && p.modelIds?.verifier === models.verifier) return p;
    console.log("Saved progress was made with other models; starting fresh.");
  } catch {
    console.log("Saved progress could not be read; starting fresh.");
  }
  return fresh;
}

function saveProgress(p: Progress): void {
  fs.mkdirSync(path.dirname(progressFile), { recursive: true });
  fs.writeFileSync(progressFile, JSON.stringify(p));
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

/** Upfront estimate (spec 15.4 live run under Groq's limits). Returns false when the run must not start. */
function planAndEstimate(
  templates: ReturnType<typeof loadFccTemplates>,
  fccLangs: Set<string>,
  content: (code: string) => ContentBundle,
  progress: Progress,
  models: { generator: string; verifier: string },
): boolean {
  const plans: LanguagePlan[] = [];
  const sources = new Set<string>();
  for (const code of langs) {
    const bundle = content(code);
    if (!bundle.language) continue;
    const completedCases = Object.keys(progress.cases[code] ?? {}).length;
    if (fccLangs.has(code)) {
      const items = fccCleanItems(templates, code);
      for (const it of items) sources.add(it.sourceText);
      // Corruptions that apply with fallback facts; model facts can change this a little, --limit caps it.
      const applied = buildCases(items, { language: bundle.language, glossary: bundle.glossary, factsFor: fallbackFacts, seed, limit }).filter((c) => c.type !== "clean" && c.applied).length;
      plans.push({ code, kind: "fcc", items: items.length, corrupted: applied, completedCases, composeDone: false });
    } else {
      const src = demoLanguageSources(templates);
      for (const s of src) sources.add(s.sourceText);
      plans.push({ code, kind: "composed", items: src.length, corrupted: limit, completedCases, composeDone: Boolean(progress.composed[code]) });
    }
  }
  const sourcesToExtract = [...sources].filter((t) => !progress.facts[textKey(t)]).length;
  const input = { languages: plans, sourcesToExtract, generatorModel: models.generator, verifierModel: models.verifier, paceMs, dailyCap: dailyCap(process.env), clientMinIntervalMs: clientMinIntervalMs() };
  const est = estimateLiveRun(input);
  console.log(formatEstimate(est, input));
  for (const p of plans) console.log(`  ${p.code}: ${p.kind === "fcc" ? `${p.items} FCC clean texts` : `${p.items} sources to compose${p.composeDone ? " (saved)" : ""}`}, ${p.corrupted} corrupted, ${p.completedCases} cases already done`);
  if (est.refusals.length) {
    console.error("\nNot starting:");
    for (const r of est.refusals) console.error(`  - ${r}`);
    return false;
  }
  return true;
}

async function main() {
  const templates = loadFccTemplates();
  const fccLangs = fccAnswerKeyLanguages();
  const content = (code: string): ContentBundle => ({ language: getLanguageConfig(code), glossary: getGlossary(code), mustPreserve: getMustPreserve() });
  let llm: PacedClient | null = null;
  let progress: Progress | null = null;
  if (mode === "live") {
    loadEnvLocal();
    if (!estimateOnly) checkKeys();
    const models = plannedModels();
    progress = loadProgress(models);
    const ok = planAndEstimate(templates, fccLangs, content, progress, models);
    if (!ok) process.exit(1);
    if (estimateOnly) return;
    llm = liveClient();
  }
  const stopReason = () => llm?.stats.exhausted ?? null;
  const factsCache = new Map<string, AlertFacts | null>();
  const extracted = async (sourceText: string): Promise<AlertFacts | null> => {
    if (!llm) return null;
    if (!factsCache.has(sourceText)) {
      const saved = progress?.facts[textKey(sourceText)];
      const facts = saved ?? (await gate.extractSourceFacts(sourceText, llm));
      const stop = stopReason();
      if (stop) throw new HarnessStoppedError(stop, 0);
      if (facts && progress && !saved) {
        progress.facts[textKey(sourceText)] = facts;
        saveProgress(progress);
      }
      factsCache.set(sourceText, facts);
    }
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
      const sourceList = demoLanguageSources(templates);
      let composed = progress?.composed[code];
      if (composed) {
        console.log(`\n${code}: using the composed set saved by an earlier run.`);
      } else {
        const sources = [];
        for (const s of sourceList) sources.push({ ...s, facts: await extracted(s.sourceText) });
        composed = await composeCleanItems(sources, code, bundle, llm, { languageName: bundle.language.name, stopReason });
        if (progress) {
          progress.composed[code] = composed;
          saveProgress(progress);
        }
      }
      items = composed.items;
      console.log(`\n${code}: composed ${sourceList.length} sources with the LLM translator; kept ${items.length} that passed, dropped ${composed.dropped.length}.`);
      for (const d of composed.dropped) console.log(`  dropped ${d.id}: ${d.status} (${d.reason})`);
      limitations.push(
        `${bundle.language.name}: clean texts are machine translations that passed our checks; they were not reviewed by a professional translator. ${composed.dropped.length} of ${sourceList.length} composed drafts did not pass and were dropped.`,
      );
    }
    // Facts: model-extracted in live mode; the gate's own no-facts fallbacks otherwise (and for corruptions when extraction failed).
    if (llm) for (const it of items) await extracted(it.sourceText);
    const factsFor = (it: CleanItem): AlertFacts => factsCache.get(it.sourceText) ?? fallbackFacts(it);
    const cases = buildCases(items, { language: bundle.language, glossary: bundle.glossary, factsFor, seed, limit });
    const runner = mode === "rules-only" ? rulesOnlyRunner(bundle) : mode === "mock-ai" ? mockAiRunner(bundle) : makeLiveRunner(bundle, llm!);
    const saved = progress ? (progress.cases[code] ??= {}) : null;
    let sinceLog = 0;
    const ran = await runCases(cases, runner, code, (c) => (llm ? (factsCache.get(c.sourceText) ?? null) : null), {
      done: (c) => saved?.[caseKey(c)],
      saved: (c, r) => {
        if (!saved || !progress) return;
        saved[caseKey(c)] = r;
        saveProgress(progress);
        if (++sinceLog % 10 === 0) console.log(`  ${code}: ${Object.keys(saved).length} cases done (Gemini ${llm?.stats.calls.gemini}, Groq ${llm?.stats.calls.groq} calls so far)`);
      },
      stopReason,
    });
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

  if (llm) console.log(`\nmodel calls this run: Gemini ${llm.stats.calls.gemini}, Groq ${llm.stats.calls.groq}, cache hits ${llm.stats.cached}, rate-limit waits ${llm.stats.rateLimitWaits}`);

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
