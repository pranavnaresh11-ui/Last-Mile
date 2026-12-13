import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  ApiErrorSchema,
  AlertCurrencySchema,
  AlertDetailResponseSchema,
  AlertsResponseSchema,
  ComposeRequestSchema,
  ComposeResultSchema,
  COPY,
  ExportRequestSchema,
  ExportResultSchema,
  GapSummarySchema,
  GateResultSchema,
  HarnessMetricsSchema,
  HealthResponseSchema,
  ImpactRequestSchema,
  ImpactResultSchema,
  ImpactUnitsResponseSchema,
  LanguagesResponseSchema,
  VerifyRequestSchema,
} from "@/contracts";
import alertsFixture from "@/contracts/fixtures/alerts.json";
import alertDetailFixture from "@/contracts/fixtures/alert-detail.json";
import impactFixture from "@/contracts/fixtures/impact.json";
import impactUnitsFixture from "@/contracts/fixtures/impact-units.json";
import languagesFixture from "@/contracts/fixtures/languages.json";
import composePassFixture from "@/contracts/fixtures/compose-pass.json";
import verifyFailFixture from "@/contracts/fixtures/verify-fail.json";
import exportOkFixture from "@/contracts/fixtures/export-ok.json";
import metricsFixture from "@/contracts/fixtures/metrics.json";
import healthFixture from "@/contracts/fixtures/health.json";

// /api/gap-summary reads the live NWS feed (A-014); keep this contract test offline with an empty live feed.
vi.mock("@/core/nws", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/core/nws")>()),
  getAlerts: vi.fn(async () => ({
    contractVersion: 1,
    dataMode: "live",
    fetchedAt: new Date().toISOString(),
    stale: false,
    alerts: [],
    warnings: [],
  })),
}));

import { GET as getHealth } from "@/app/api/health/route";
import { GET as getAlertStatus } from "@/app/api/alert-status/[id]/route";
import { POST as postImpact } from "@/app/api/impact/route";
import { POST as postImpactUnits } from "@/app/api/impact/units/route";
import { GET as getGapSummary } from "@/app/api/gap-summary/route";
import { GET as getLanguages } from "@/app/api/languages/route";
import { POST as postCompose } from "@/app/api/compose/route";
import { POST as postVerify } from "@/app/api/verify/route";
import { POST as postExport } from "@/app/api/export/route";

describe("Contract fixtures", () => {
  it("validates every fixture against its zod schema", () => {
    expect(AlertsResponseSchema.parse(alertsFixture).alerts).toHaveLength(3);
    expect(AlertDetailResponseSchema.parse(alertDetailFixture).alert.id).toBe("demo-ida-nyc-2021");
    expect(ImpactResultSchema.parse(impactFixture).languages.length).toBeGreaterThanOrEqual(6);
    expect(ImpactUnitsResponseSchema.parse(impactUnitsFixture).units.features).toHaveLength(3);
    expect(LanguagesResponseSchema.parse(languagesFixture).languages).toHaveLength(2);
    expect(ComposeResultSchema.parse(composePassFixture).status).toBe("passed_automated");
    expect(GateResultSchema.parse(verifyFailFixture).status).toBe("failed");

    const exportOk = ExportResultSchema.parse(exportOkFixture);
    expect(exportOk.ok).toBe(true);
    expect(exportOk.header).toBe(COPY.exportHeader);

    const metrics = HarnessMetricsSchema.parse(metricsFixture);
    expect(metrics.placeholder).toBe(true);
    expect(metrics.languages).toHaveLength(0);

    const health = HealthResponseSchema.parse(healthFixture);
    expect(health.stubs).toBe(true);
  });

  it("enforces refine rules on request schemas", () => {
    expect(ImpactRequestSchema.safeParse({ mode: "demo" }).success).toBe(false);
    expect(
      ImpactRequestSchema.safeParse({
        alertId: "a",
        geometry: { type: "Polygon", coordinates: [] },
        mode: "demo",
      }).success,
    ).toBe(false);
    expect(ImpactRequestSchema.safeParse({ alertId: "demo-ida-nyc-2021", mode: "demo" }).success).toBe(true);

    expect(
      ComposeRequestSchema.safeParse({
        mode: "demo",
        languageCode: "bn",
        format: "wea360",
        translator: "llm",
      }).success,
    ).toBe(false);

    expect(
      VerifyRequestSchema.safeParse({
        alertId: null,
        sourceText: null,
        mode: "demo",
        languageCode: "bn",
        format: "wea360",
        candidateText: "test",
      }).success,
    ).toBe(false);

    expect(
      ExportRequestSchema.safeParse({
        candidateText: "test",
        token: "STUB-TOKEN",
        channel: "wea360",
        reviewer: { decision: "approved", note: "" },
      }).success,
    ).toBe(true);
  });
});

describe("Stub API routes (Lane A routes)", () => {
  it("GET /api/health returns schema-valid JSON", async () => {
    const res = await getHealth();
    expect(res.status).toBe(200);
    const parsed = HealthResponseSchema.parse(await res.json());
    expect(parsed.stubs).toBe(false);
    expect(parsed.demoAlertId).toBe("demo-ida-nyc-2021");
  });

  it("GET /api/health reports the model ids in use (Groq verifier when GROQ_API_KEY is set)", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini");
    vi.stubEnv("GROQ_API_KEY", "test-groq");
    vi.stubEnv("LLM_VERIFIER_MODEL", "");
    vi.stubEnv("LLM_GENERATOR_MODEL", "");
    try {
      const parsed = HealthResponseSchema.parse(await (await getHealth()).json());
      expect(parsed.models?.verifier).toBe("groq:openai/gpt-oss-120b");
      expect(parsed.models?.generator).toMatch(/^gemini-/);
      vi.stubEnv("GEMINI_API_KEY", "");
      vi.stubEnv("GROQ_API_KEY", "");
      const none = HealthResponseSchema.parse(await (await getHealth()).json());
      expect(none.models).toEqual({ generator: null, verifier: null });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("GET /api/alert-status/[id] returns schema-valid JSON", async () => {
    const req = new NextRequest("http://localhost:3000/api/alert-status/demo-ida-nyc-2021?simulate=none");
    const res = await getAlertStatus(req, { params: Promise.resolve({ id: "demo-ida-nyc-2021" }) });
    expect(res.status).toBe(200);
    const parsed = AlertCurrencySchema.parse(await res.json());
    expect(parsed.status).toBe("demo");
  });

  it("POST /api/impact returns schema-valid JSON", { timeout: 30_000 }, async () => {
    const req = new NextRequest("http://localhost:3000/api/impact", {
      method: "POST",
      body: JSON.stringify({ alertId: "demo-ida-nyc-2021", mode: "demo" }),
      headers: { "content-type": "application/json" },
    });
    const res = await postImpact(req);
    expect(res.status).toBe(200);
    ImpactResultSchema.parse(await res.json());
  });

  it("POST /api/impact/units returns schema-valid JSON", async () => {
    const req = new NextRequest("http://localhost:3000/api/impact/units", {
      method: "POST",
      body: JSON.stringify({ alertId: "demo-ida-nyc-2021", mode: "demo" }),
      headers: { "content-type": "application/json" },
    });
    const res = await postImpactUnits(req);
    expect(res.status).toBe(200);
    ImpactUnitsResponseSchema.parse(await res.json());
  });

  it("GET /api/gap-summary returns schema-valid JSON", async () => {
    const res = await getGapSummary();
    expect(res.status).toBe(200);
    GapSummarySchema.parse(await res.json());
  });

  it("GET /api/languages returns schema-valid JSON", async () => {
    const res = await getLanguages();
    expect(res.status).toBe(200);
    LanguagesResponseSchema.parse(await res.json());
  });

  it("POST /api/compose returns schema-valid JSON", async () => {
    const req = new NextRequest("http://localhost:3000/api/compose", {
      method: "POST",
      body: JSON.stringify({
        alertId: "demo-ida-nyc-2021",
        mode: "live",
        languageCode: "bn",
        format: "wea360",
        translator: "llm",
      }),
      headers: { "content-type": "application/json" },
    });
    // Live mode (no precomputed serving) and LIVE_GENERATION off -> 403 budget_exhausted (spec 13.4).
    vi.stubEnv("LIVE_GENERATION", "off");
    const res = await postCompose(new NextRequest(req.url, { method: "POST", body: await req.clone().text(), headers: req.headers }));
    expect(res.status).toBe(403);
    expect(ApiErrorSchema.parse(await res.json()).error.code).toBe("budget_exhausted");
    // Live generation on but no model key -> honest needs_human, schema-valid, no draft.
    vi.stubEnv("LIVE_GENERATION", "on");
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GROQ_API_KEY", "");
    const res2 = await postCompose(req);
    expect(res2.status).toBe(200);
    const body = ComposeResultSchema.parse(await res2.json());
    expect(body.status).toBe("needs_human");
    expect(body.final.token).toBeNull();
    vi.unstubAllEnvs();
  });

  it("POST /api/compose in demo mode serves the precomputed demo result with no key and live generation off (A-012)", async () => {
    vi.stubEnv("LIVE_GENERATION", "off");
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GROQ_API_KEY", "");
    try {
      const res = await postCompose(
        new NextRequest("http://localhost:3000/api/compose", {
          method: "POST",
          body: JSON.stringify({ alertId: "demo-ida-nyc-2021", mode: "demo", languageCode: "bn", format: "wea360", translator: "llm" }),
          headers: { "content-type": "application/json" },
        }),
      );
      expect(res.status).toBe(200);
      const body = ComposeResultSchema.parse(await res.json());
      expect(body.final.precomputed).toBe(true);
      expect(body.note).toMatch(/^Precomputed on 2026-12-13/);
      // Rule rows were re-run on the stored text; a passed result gets a freshly signed token, anything else none.
      expect(body.final.checks.some((c) => c.layer === "rule")).toBe(true);
      if (body.final.status === "passed_automated") expect(body.final.token).not.toBeNull();
      else expect(body.final.token).toBeNull();
      expect(body.attempts.every((a) => a.gate.token === null)).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("POST /api/verify returns schema-valid JSON", async () => {
    const req = new NextRequest("http://localhost:3000/api/verify", {
      method: "POST",
      body: JSON.stringify({
        alertId: "demo-ida-nyc-2021",
        sourceText: null,
        mode: "demo",
        languageCode: "bn",
        format: "wea360",
        candidateText: "test candidate",
        runModelChecks: false,
      }),
      headers: { "content-type": "application/json" },
    });
    const res = await postVerify(req);
    expect(res.status).toBe(200);
    GateResultSchema.parse(await res.json());
  });

  it("POST /api/export returns schema-valid JSON", async () => {
    const req = new NextRequest("http://localhost:3000/api/export", {
      method: "POST",
      body: JSON.stringify({
        candidateText: "test candidate",
        token: "STUB-TOKEN",
        channel: "wea360",
        reviewer: { decision: "approved", note: "ok" },
        demoSimulation: "none",
      }),
      headers: { "content-type": "application/json" },
    });
    const res = await postExport(req);
    expect(res.status).toBe(200);
    ExportResultSchema.parse(await res.json());
  });
});
