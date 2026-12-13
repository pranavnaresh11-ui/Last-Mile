import "server-only";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { loadMetrics } from "@/features/honesty/loadMetrics";
import type { SettingsServerData } from "./logic";

// Each read starts from a literal folder under process.cwd() so the bundler traces only these files.
// Anything missing or unreadable becomes null: the screen then says so instead of showing a made-up value.

function readJson(file: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

const CensusMetaSchema = z.object({
  dataVintage: z.string(),
  tableUsed: z.string(),
  builtAt: z.string().optional(),
  states: z.array(z.object({ name: z.string(), tracts: z.boolean(), tractCount: z.number().optional() })),
  counties: z.object({ unitCount: z.number().optional() }).optional(),
  sources: z.record(z.string(), z.string()).optional(),
});

const FccSummarySchema = z.object({
  sourceUrl: z.string(),
  retrievedAt: z.string(),
  languageCount: z.number(),
  alertTypeCount: z.number(),
  totalTemplates: z.number(),
  usableTemplates: z.number(),
});

const DemoAlertSchema = z.object({
  event: z.string(),
  areaDesc: z.string(),
  senderName: z.string(),
  sent: z.string(),
  sourceUrl: z.string().optional(),
  demoNote: z.string().nullable().optional(),
});

function countDemoDrafts(): number | null {
  try {
    return fs.readdirSync(path.join(process.cwd(), "data", "demo", "compose")).filter((f) => f.endsWith(".json")).length;
  } catch {
    return null;
  }
}

/** What the server has on disk, for the Data sources section of Settings. Read on every request. */
export function loadSettingsServerData(): SettingsServerData {
  const census = CensusMetaSchema.safeParse(readJson(path.join(process.cwd(), "data", "census", "meta.json")));
  const fcc = FccSummarySchema.safeParse(readJson(path.join(process.cwd(), "data", "fcc", "summary.json")));
  const demo = DemoAlertSchema.safeParse(readJson(path.join(process.cwd(), "data", "demo", "alert.json")));
  const { metrics, problem } = loadMetrics();
  const measured = metrics && !metrics.placeholder ? metrics : null;
  return {
    census: census.success
      ? {
          dataVintage: census.data.dataVintage,
          tableUsed: census.data.tableUsed,
          builtAt: census.data.builtAt ?? null,
          tractStates: census.data.states.filter((s) => s.tracts).map((s) => ({ name: s.name, tractCount: s.tractCount ?? null })),
          countyUnits: census.data.counties?.unitCount ?? null,
          sources: Object.entries(census.data.sources ?? {})
            .filter(([, url]) => /^https:\/\//.test(url) && !url.includes("<"))
            .map(([key, url]) => ({ key, url })),
        }
      : null,
    fcc: fcc.success ? fcc.data : null,
    demoAlert: demo.success ? { event: demo.data.event, areaDesc: demo.data.areaDesc, senderName: demo.data.senderName, sent: demo.data.sent, sourceUrl: demo.data.sourceUrl ?? null, demoNote: demo.data.demoNote ?? null } : null,
    demoDrafts: countDemoDrafts(),
    metrics: measured
      ? { runAt: measured.runAt, gitSha: measured.gitSha, generator: measured.modelIds.generator, verifier: measured.modelIds.verifier, languages: measured.languages.map((l) => l.languageCode) }
      : null,
    metricsProblem: problem,
    defaultMode: process.env.NEXT_PUBLIC_DEFAULT_MODE === "live" ? "live" : "demo",
  };
}
