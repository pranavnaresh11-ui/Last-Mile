/**
 * Harness runner CLI (BUILD_SPEC 15.4, task B-009).
 *   pnpm harness --lang vi,bn --limit 80 --seed 13 --mode rules-only|mock-ai|live [--write-metrics]
 *
 * rules-only and mock-ai never call a model and never write data/metrics (their output goes to the
 * gitignored data/harness/cache/dev-*.json). live (Gemini writes; the checker is Claude when
 * ANTHROPIC_API_KEY is set, else Groq when GROQ_API_KEY is set, chosen exactly like Lane A's
 * createLlmClientFromEnv; LLM_VERIFIER_MODEL overrides) needs GEMINI_API_KEY plus the checker's key
 * (environment or .env.local) and calls Lane A's runGate/composeLoop
 * in-process; it writes data/harness/cases-<lang>.json and, with --write-metrics,
 * data/metrics/verification-metrics.json. Model calls are cached in data/harness/cache.
 *
 * Live options:
 *   --generator-pace-ms N   minimum gap between real generator (Gemini) calls; default 4000
 *   --verifier-pace-ms N    minimum gap between real verifier calls; default 2000 on Claude (or
 *                           LLM_MIN_INTERVAL_MS when set), 15000 on Groq (4/min, under its 8,000
 *                           tokens/min); cache hits are never paced
 * Recommended B-009 command (GEMINI_API_KEY + ANTHROPIC_API_KEY in .env.local):
 *   DAILY_MODEL_CALL_CAP=1600 pnpm harness --lang vi,bn --limit 80 --seed 13 --mode live --write-metrics
 *   --allow-gemini-verifier run with no checker key (the verifier falls back to Gemini: slower, rate-limited)
 *   --estimate-only         print the upfront estimate and exit (no key needed, no model calls; with no
 *                           checker key it estimates for the Claude default)
 * Before starting it prints the resolved model ids, the expected and worst-case calls per provider,
 * minutes and (Claude) an approximate cost, and refuses to start if the worst case is over
 * DAILY_MODEL_CALL_CAP (default 300; set it for the run) or over 900 Groq requests. A 429 that survives Lane A's retry is waited out (retry-after, else 30-60 s) and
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
import {
  DEFAULT_PACE_MS,
  defaultPaceMs,
  estimateLiveRun,
  formatEstimate,
  keyNameFor,
  Pacer,
  pacedLlmClient,
  realClock,
  resolveModels,
  RetryAfterTap,
  vendorOf,
  VENDOR_NAME,
  type LanguagePlan,
  type PacedClient,
  type ResolvedModels,
} from "@/core/harness/pacing";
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
import { cacheKey, createLlmClientFromEnv, dailyCap, FileCache } from "@/core/llm";
import { getGlossary, getLanguageConfig, getMustPreserve, fccAnswerKeyLanguages } from "@/core/languages";
import { buildLanguageMetrics, isCaught } from "@/core/metrics";
import { PROMPT_VERSION } from "@/core/llm/prompts";

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : fallback;
}
const langs = arg("lang", "vi,bn").split(",").map((s) => s.trim()).filter(Boolean);
const limit = Number(arg("limit", "80"));
const seed = Number(arg("seed", "13"));
const mode = arg("mode", "rules-only") as HarnessMode;
const writeMetrics = process.argv.includes("--write-metrics");
/** Per-role pace: the CLI flags, else the defaults for the resolved verifier (set in main after .env.local loads). */
let paceMs = { ...DEFAULT_PACE_MS };
function resolvePace(verifierModel: string): void {
  const d = defaultPaceMs(verifierModel, clientMinIntervalMs());
  paceMs = { generator: Number(arg("generator-pace-ms", String(d.generator))), verifier: Number(arg("verifier-pace-ms", String(d.verifier))) };
}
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

/** Throws (nothing run) unless the keys for the resolved models are present. Never prints a key. */
function checkKeys(models: ResolvedModels): void {
  if (models.assumed) {
    throw new Error(
      "Live mode needs a checker key: add ANTHROPIC_API_KEY (Claude checker) or GROQ_API_KEY to .env.local, or pass --allow-gemini-verifier to run with the Gemini verifier anyway. Nothing was run.",
    );
  }
  for (const [role, model] of [["generator", models.generator], ["verifier", models.verifier]] as const) {
    const key = keyNameFor(model);
    if (!process.env[key]?.trim()) throw new Error(`Live mode needs ${key} for the ${role} model ${model} in .env.local or the environment. Nothing was run. Use --mode rules-only meanwhile.`);
  }
  if (vendorOf(models.verifier) === "gemini") console.warn(`WARNING: the verifier is Gemini (${models.verifier}): 19-61 s per call and rate-limited.`);
}

/** "Gemini 3, Claude 12" (providers with no calls left out, Gemini always shown). */
function callsLine(stats: PacedClient["stats"]): string {
  return (["gemini", "groq", "claude"] as const)
    .filter((v) => v === "gemini" || stats.calls[v] > 0)
    .map((v) => `${VENDOR_NAME[v]} ${stats.calls[v]}`)
    .join(", ");
}

const harnessCache = new FileCache(path.join(ROOT, "data/harness/cache"));

function liveClient(models: ResolvedModels): PacedClient {
  const tap = new RetryAfterTap();
  const llm = createLlmClientFromEnv(process.env, { cache: harnessCache, fetch: tap.fetch });
  if (!llm) throw new Error("Live mode could not build the model client (a key for the chosen models is missing). Nothing was run.");
  // Progress, the estimate and the metrics are keyed on the resolved ids: they must be the ones Lane A's client uses.
  if (llm.generatorModel !== models.generator || llm.verifierModel !== models.verifier) {
    throw new Error(`Model ids differ: the harness resolved ${models.generator} / ${models.verifier}, Lane A's client chose ${llm.generatorModel} / ${llm.verifierModel}. Nothing was run.`);
  }
  const pacer = new Pacer(paceMs, realClock);
  return pacedLlmClient(llm, { pacer, clock: realClock, cache: harnessCache, retryAfter: () => tap.take(), limitType: () => tap.takeType(), log: (l) => console.log(l) });
}

// ---------- resumable progress (gitignored) ----------

interface Progress {
  progressVersion: 1;
  modelIds: { generator: string; verifier: string };
  /** Prompt version the saved answers were made with; a different version starts fresh. */
  promptVersion?: string;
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
  const fresh: Progress = { progressVersion: 1, modelIds: models, promptVersion: PROMPT_VERSION, facts: {}, composed: {}, cases: {} };
  if (!fs.existsSync(progressFile)) return fresh;
  try {
    const p = JSON.parse(fs.readFileSync(progressFile, "utf8")) as Progress;
    if (p.progressVersion === 1 && p.modelIds?.generator === models.generator && p.modelIds?.verifier === models.verifier && p.promptVersion === PROMPT_VERSION) return p;
    console.log(p.promptVersion !== PROMPT_VERSION ? `Saved progress was made with prompts ${p.promptVersion ?? "(unrecorded)"}, now ${PROMPT_VERSION}; starting fresh.` : "Saved progress was made with other models; starting fresh.");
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

/** Upfront estimate (spec 15.4 live run under the providers' limits). Returns false when the run must not start. */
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
    const models = resolveModels(process.env, { allowGeminiVerifier });
    if (!estimateOnly) checkKeys(models);
    resolvePace(models.verifier);
    console.log(`Models: generator ${models.generator}, verifier ${models.verifier}${models.assumed ? " (no checker key found; estimating for the Claude default)" : ""}`);
    progress = loadProgress({ generator: models.generator, verifier: models.verifier });
    const ok = planAndEstimate(templates, fccLangs, content, progress, models);
    if (!ok) process.exit(1);
    if (estimateOnly) return;
    llm = liveClient(models);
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
        if (++sinceLog % 10 === 0) console.log(`  ${code}: ${Object.keys(saved).length} cases done (${llm ? callsLine(llm.stats) : "no"} calls so far)`);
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

  if (llm) console.log(`\nmodel calls this run: ${callsLine(llm.stats)}, cache hits ${llm.stats.cached}, rate-limit waits ${llm.stats.rateLimitWaits}`);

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
