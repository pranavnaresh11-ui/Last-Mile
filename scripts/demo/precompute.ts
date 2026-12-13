// A-012 demo precompute (BUILD_SPEC 14.1). Runs the REAL /api/compose and /api/impact route handlers
// for the demo alert in live mode (so composeLoop and the model calls actually run), strips tokens
// (the route re-signs when serving), records model ids and date in `note`, and writes
// data/demo/compose/<lang>-<format>.json and data/demo/impact.json. Model output is never edited.
//
// Run: pnpm exec tsx --conditions=react-server --env-file=.env.local scripts/demo/precompute.ts [--retry] [lang-format ...]
//   --retry   writes to data/demo/compose/retry/ instead (spec: a failed result is kept, a fresh run is
//             tried once more and both are kept if different). Run it as a separate process so the
//             in-memory model cache cannot replay the first run.
// Never prints keys: errors from the model layer are already scrubbed.
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { ComposeResultSchema, ImpactResultSchema, type ComposeResult, type Format } from "@/contracts";
import { POST as composePost } from "@/app/api/compose/route";
import { POST as impactPost } from "@/app/api/impact/route";
import { DEMO_ALERT_ID } from "@/core/geo/resolve";

const LANGUAGES = ["bn", "vi"] as const;
const FORMATS: Format[] = ["wea360", "wea90", "sms", "radio", "flyer"];
const OUT = path.join(process.cwd(), "data", "demo", "compose");

function stripTokens(r: ComposeResult): ComposeResult {
  return {
    ...r,
    attempts: r.attempts.map((a) => ({ ...a, gate: { ...a.gate, token: null, cached: false, precomputed: false } })),
    final: { ...r.final, token: null, cached: false, precomputed: false },
  };
}

async function composeOne(languageCode: string, format: Format): Promise<ComposeResult | { error: string }> {
  const req = new NextRequest("http://localhost/api/compose", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": `precompute-${languageCode}-${format}-${Date.now()}` },
    body: JSON.stringify({ alertId: DEMO_ALERT_ID, mode: "live", languageCode, format, translator: "llm" }),
  });
  const res = await composePost(req);
  const body = await res.json();
  if (res.status !== 200) return { error: `HTTP ${res.status}: ${JSON.stringify(body).slice(0, 300)}` };
  return ComposeResultSchema.parse(body);
}

async function main() {
  const args = process.argv.slice(2);
  const retry = args.includes("--retry");
  const only = args.filter((a) => !a.startsWith("--"));
  const dir = retry ? path.join(OUT, "retry") : OUT;
  fs.mkdirSync(dir, { recursive: true });
  const date = new Date().toISOString();

  if (!retry && (only.length === 0 || args.includes("--impact"))) {
    const req = new NextRequest("http://localhost/api/impact", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ alertId: DEMO_ALERT_ID, mode: "demo" }),
    });
    const res = await impactPost(req);
    const impact = ImpactResultSchema.parse(await res.json());
    fs.writeFileSync(path.join(process.cwd(), "data", "demo", "impact.json"), JSON.stringify(impact, null, 2) + "\n");
    console.log(`impact: level=${impact.level}`);
  }

  for (const lang of LANGUAGES) {
    for (const format of FORMATS) {
      const key = `${lang}-${format}`;
      if (only.length && !only.includes(key)) continue;
      const t0 = Date.now();
      const r = await composeOne(lang, format);
      const secs = ((Date.now() - t0) / 1000).toFixed(1);
      if ("error" in r) {
        console.log(`${key}: ERROR ${r.error} (${secs}s)`);
        continue;
      }
      const m = r.final.modelIds;
      const note =
        `Precomputed on ${date} with generator ${m.generator ?? "none"}, verifier ${m.verifier ?? "none"}, extractor ${m.extractor ?? "none"}` +
        `, ${r.attempts.length} attempt(s)${retry ? ", fresh retry run" : ""}. Model output not edited.` +
        (r.note ? ` ${r.note}` : "");
      const out = stripTokens({ ...r, note });
      fs.writeFileSync(path.join(dir, `${key}.json`), JSON.stringify(out, null, 2) + "\n");
      const failing = r.final.checks.filter((c) => c.status === "fail").map((c) => c.id);
      console.log(`${key}: ${r.status} attempts=${r.attempts.length} (${secs}s)${failing.length ? " fails=" + failing.join(",") : ""}`);
    }
  }
}

main().catch((e) => {
  console.error("precompute failed:", e instanceof Error ? e.message : String(e));
  process.exit(1);
});
