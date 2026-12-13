import { z } from "zod";

/** Route paths. Both lanes import these instead of typing strings. */
export const API = {
  alerts: "/api/alerts", // GET ?mode=live|demo
  alert: (id: string) => `/api/alerts/${encodeURIComponent(id)}`, // GET ?mode=
  alertStatus: (id: string) => `/api/alert-status/${encodeURIComponent(id)}`, // GET ?simulate=none|cancelled|updated
  impact: "/api/impact", // POST ImpactRequest -> ImpactResult
  impactUnits: "/api/impact/units", // POST ImpactRequest -> ImpactUnitsResponse
  gapSummary: "/api/gap-summary", // GET -> GapSummary (NEXT)
  languages: "/api/languages", // GET -> LanguagesResponse
  compose: "/api/compose", // POST ComposeRequest -> ComposeResult
  verify: "/api/verify", // POST VerifyRequest -> GateResult
  export: "/api/export", // POST ExportRequest -> ExportResult
  health: "/api/health", // GET -> HealthResponse
} as const;

export const HealthResponseSchema = z.object({
  contractVersion: z.number(),
  buildSha: z.string(),
  modelChecksAvailable: z.boolean(),
  liveGenerationEnabled: z.boolean(),
  budget: z.object({ modelCallsRemainingToday: z.number().nullable() }),
  dataVintage: z.string().nullable(),
  demoAlertId: z.string().nullable(),
  stubs: z.boolean(), // true while routes still return fixtures
  contentWarnings: z.array(z.string()).optional(), // v3: problems found in content/ files (A-007)
  // v4: model ids the server would use right now ("groq:" prefix = Groq), null when no key is configured
  models: z.object({ generator: z.string().nullable(), verifier: z.string().nullable() }).optional(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
