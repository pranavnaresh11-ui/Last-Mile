// A-016 channel formats (BUILD_SPEC 14.1): each channel variant is gated separately and gets its own token;
// export of one channel's token with another channel is refused (13.3 step 4).
// The LLM is a scripted fake (no live calls). TEST-ONLY Vietnamese fixture, as in gate.test.ts.
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import {
  ExportResultSchema,
  FormatSchema,
  GateResultSchema,
  type AlertFacts,
  type ExportRequest,
  type Format,
  type Glossary,
  type LanguageConfig,
} from "@/contracts";
import { EXPORT_REASONS, checkCurrency, runExport, type ExportDeps } from "@/core/currency";
import { composerLimit, runGate, type ContentBundle, type GateDeps, type GateInput } from "@/core/gate";
import { LlmError, type CallJsonArgs, type LlmClient } from "@/core/llm";
import { FORMAT_LIMITS } from "@/core/limits";
import { issueToken, verifyToken, type TokenPayload } from "@/core/security/token";
import { POST as postVerify } from "@/app/api/verify/route";

const KEY = Buffer.from("channels-test-secret-32-bytes-long!", "utf8");
const NOW = new Date("2026-12-13T07:00:00Z");
const DEMO = "demo-ida-nyc-2021";
const DEMO_VERSION = "2021-09-02T01:28:00Z";
const SRC = "FCC template";

const VI: LanguageConfig = {
  code: "vi",
  name: "Vietnamese",
  nativeName: "Tiếng Việt",
  script: "Latin",
  ttsLang: "vi-VN",
  fccTemplateLanguage: true,
  negationMarkers: [
    { text: "không", source: SRC },
    { text: "đừng", source: SRC },
  ],
  directionPairs: [{ id: "higher_lower", a: { en: ["higher", "higher ground"], target: ["cao"] }, b: { en: ["lower", "lower ground"], target: ["thấp"] }, source: SRC }],
  amPm: { am: ["sáng", "SA"], pm: ["tối", "chiều", "CH"], source: SRC },
  nativeDigits: null,
};
const GLOSSARY: Glossary = {
  code: "vi",
  entries: [{ key: "flash_flood", category: "hazard", en: ["flash flood"], target: "lũ quét", variants: [], source: SRC, status: "sourced" }],
};
const CONTENT: ContentBundle = { language: VI, glossary: GLOSSARY, mustPreserve: null };

const SOURCE = "Flash Flood Warning for Queens County until 11:45 PM EDT. Move to higher ground now. Do not drive through flooded roads.";
const FACTS: AlertFacts = {
  hazard: "flash flood",
  locations: ["Queens County"],
  actions: [
    { verb: "move", object: "higher ground", negated: false },
    { verb: "drive", object: "through flooded roads", negated: true },
  ],
  directions: ["higher ground"],
  times: ["until 11:45 PM EDT"],
  numbers: ["11:45"],
};
const BACK = "FLASH FLOOD WARNING in Queens County until 11:45 PM EDT. Move to higher ground now. Do not drive through flooded roads.";

// 130 graphemes (130 UTF-16 units), UCS-2: fits 360, 2 SMS segments (<= 134 code units), about 11 s of radio and the flyer; not 90.
const CLEAN = "CẢNH BÁO LŨ QUÉT tại Queens County cho đến 11:45 tối EDT. Hãy di chuyển lên vùng đất cao ngay. Không lái xe qua đường bị ngập lụt.";
// Under 90 graphemes: the only text here that fits the 90-character stress test.
const SHORT = "LŨ QUÉT Queens County đến 11:45 tối EDT. Lên vùng đất cao. Không lái xe qua đường ngập.";

const TEXT_FOR: Record<Format, string> = { wea360: CLEAN, wea90: SHORT, sms: CLEAN, radio: CLEAN, flyer: CLEAN };
const FORMATS = FormatSchema.options;

const item = (match: boolean) => ({ match, reason: match ? "Same meaning." : "Different meaning." });
const ALL_MATCH = {
  protective_action: item(true),
  direction: item(true),
  location: item(true),
  hazard: item(true),
  no_added_instruction: { ...item(true), added: [] as string[] },
};

function fakeLlm(): LlmClient {
  const handlers: Record<string, unknown> = {
    back_translate: { language_ok: true, back_translation: BACK, facts: FACTS, uncertainties: [] },
    compare_facts: ALL_MATCH,
  };
  const callJsonDetailed = async <T,>(args: CallJsonArgs<T>) => {
    const h = handlers[args.toolName];
    if (h === undefined) throw new LlmError("api", `no fake for ${args.toolName}`);
    return { value: args.schema.parse(h), cached: false, model: args.model };
  };
  return { generatorModel: "fake-gen", verifierModel: "fake-ver", callJsonDetailed, callJson: async (a) => (await callJsonDetailed(a)).value };
}

const input = (candidateText: string, format: Format): GateInput => ({
  candidateText,
  languageCode: "vi",
  format,
  source: { text: SOURCE, facts: FACTS, alertTypeKey: "flash_flood_warning", factsModelId: "fake-ver" },
  alertId: DEMO,
  alertVersion: DEMO_VERSION,
  runModelChecks: true,
  generatorModelId: null,
});
const gateDeps: GateDeps = { llm: fakeLlm(), content: CONTENT, now: () => NOW };

const gateFor = (format: Format, text = TEXT_FOR[format]) => runGate(input(text, format), gateDeps);

/** Runs the gate for one channel and signs the result, as /api/verify and /api/compose do. */
async function tokenFor(format: Format): Promise<string> {
  const core = await gateFor(format);
  expect(core.status, core.checks.filter((c) => c.status === "fail").map((c) => c.reason).join(" | ")).toBe("passed_automated");
  const t = issueToken(core, "demo", KEY, NOW.getTime());
  expect(t).not.toBeNull();
  return t as string;
}

function payloadOf(token: string, text: string): TokenPayload {
  const r = verifyToken(token, text, KEY, NOW.getTime());
  if (!r.ok) throw new Error(`token did not verify: ${r.reason}`);
  return r.payload;
}

/** Real token verification and demo UpdateLock; the source and content are the test fixture. */
const exportDeps: ExportDeps = {
  verifyToken: (t, text) => verifyToken(t, text, KEY, NOW.getTime()),
  loadSource: async () => ({ text: SOURCE, alertTypeKey: "flash_flood_warning" }),
  content: (code) => (code === "vi" ? CONTENT : null),
  checkCurrency: (alertId, simulate) =>
    checkCurrency(alertId, simulate, {
      getAlert: () => Promise.reject(new Error("no live alerts in this test")),
      getActiveReferences: async () => [],
      now: () => NOW,
    }),
  now: () => NOW,
};

const exportReq = (format: Format, token: string, channel: Format): ExportRequest => ({
  candidateText: TEXT_FOR[format],
  token,
  channel,
  reviewer: { decision: "approved", note: "" },
  demoSimulation: "none",
});
const runExportFor = async (format: Format, token: string, channel: Format) =>
  ExportResultSchema.parse(await runExport(exportReq(format, token, channel), exportDeps));

describe("each channel is gated separately and gets its own token", () => {
  it("the contract format union is the five channels", () => {
    expect(FORMATS).toEqual(["wea360", "wea90", "sms", "radio", "flyer"]);
  });

  it.each(FORMATS)("%s: the gate passes and the token payload names that format", async (format) => {
    const core = await gateFor(format);
    expect(core.format).toBe(format);
    const token = await tokenFor(format);
    const p = payloadOf(token, TEXT_FOR[format]);
    expect(p).toMatchObject({ f: format, m: "demo", a: DEMO, av: DEMO_VERSION, l: "vi", s: "passed_automated" });
    expect(p.h).toBe(core.textHash);
  });

  it("the same text gated for wea360, sms, radio and flyer gives four different tokens", async () => {
    const tokens = await Promise.all((["wea360", "sms", "radio", "flyer"] as const).map(tokenFor));
    expect(new Set(tokens).size).toBe(4);
    expect(tokens.map((t) => payloadOf(t, CLEAN).f)).toEqual(["wea360", "sms", "radio", "flyer"]);
  });
});

describe("cross-channel export is refused (13.3 step 4)", () => {
  it("the refusal reason is the 13.3 wording", () => {
    expect(EXPORT_REASONS.channel).toBe("This text was checked for a different format.");
  });

  it("an sms token exported as wea360 is refused", async () => {
    const r = await runExportFor("sms", await tokenFor("sms"), "wea360");
    expect(r.ok).toBe(false);
    expect(r.blockedReason).toBe(EXPORT_REASONS.channel);
    expect(r.body).toBe("");
    expect(r.record).toBeNull();
  });

  it("a wea360 token exported as sms is refused", async () => {
    const r = await runExportFor("wea360", await tokenFor("wea360"), "sms");
    expect(r.ok).toBe(false);
    expect(r.blockedReason).toBe(EXPORT_REASONS.channel);
  });

  it("every other pairing of the five channels is refused with the same reason", async () => {
    for (const from of FORMATS) {
      const token = await tokenFor(from);
      for (const to of FORMATS.filter((f) => f !== from)) {
        const r = await runExportFor(from, token, to);
        expect(r.blockedReason, `${from} token exported as ${to}`).toBe(EXPORT_REASONS.channel);
      }
    }
  });

  it.each(FORMATS)("%s: export with its own channel still succeeds", async (format) => {
    const r = await runExportFor(format, await tokenFor(format), format);
    expect(r.blockedReason).toBeNull();
    expect(r.ok).toBe(true);
    expect(r.record?.channel).toBe(format);
    expect(r.record?.checks.find((c) => c.id === "char_limit")?.status).toBe("pass");
  });
});

describe("char_limit uses the per-format limit", () => {
  const charRow = async (format: Format, text: string) => (await gateFor(format, text)).checks.find((c) => c.id === "char_limit")!;

  it.each(FORMATS)("%s: the row reports the spec limit and unit", async (format) => {
    const row = await charRow(format, TEXT_FOR[format]);
    expect(row.status).toBe("pass");
    expect(row.detail).toMatchObject({ limit: FORMAT_LIMITS[format].limit, unit: FORMAT_LIMITS[format].unit });
  });

  it("the 130-character text fails only the 90-character stress test", async () => {
    const results = await Promise.all(FORMATS.map(async (f) => [f, (await charRow(f, CLEAN)).status] as const));
    expect(Object.fromEntries(results)).toEqual({ wea360: "pass", wea90: "fail", sms: "pass", radio: "pass", flyer: "pass" });
    expect((await charRow("wea90", CLEAN)).reason).toMatch(/^This text is 130 characters; the limit for a 90-character legacy phone alert is 90\./);
  });

  it("sms counts segments: 135 UCS-2 code units are 3 segments, over the limit of 2", async () => {
    const row = await charRow("sms", CLEAN.padEnd(135, "!"));
    expect(row.status).toBe("fail");
    expect(row.detail).toMatchObject({ unit: "segments", measured: 3, limit: 2, overBy: 1, codeUnits: 135 });
    expect((await charRow("sms", CLEAN.padEnd(134, "!"))).status).toBe("pass");
    expect(row.reason).toMatch(/^This text is 3 SMS segments; the limit for a 2-segment text message is 2\./);
    expect((await charRow("wea360", CLEAN.padEnd(135, "!"))).status).toBe("pass");
  });

  it("radio counts estimated seconds: 80 words is 32 s, over 30", async () => {
    const text = `${CLEAN} ${Array(80 - CLEAN.split(/\s+/u).length).fill("ngập").join(" ")}`;
    const row = await charRow("radio", text);
    expect(row.status).toBe("fail");
    expect(row.detail).toMatchObject({ unit: "seconds", measured: 32, limit: 30 });
    expect(row.reason).toMatch(/^This text is 32 seconds \(estimated\); the limit for a 30-second radio script is 30\./);
  });

  it("flyer uses the spec's 600-character choice", async () => {
    const long = CLEAN.padEnd(601, ".");
    expect((await charRow("flyer", long)).status).toBe("fail");
    expect((await charRow("flyer", CLEAN.padEnd(600, "."))).status).toBe("pass");
  });
});

describe("composer target for SMS", () => {
  it("a Latin-script language other than English gets the UCS-2 budget (Vietnamese diacritics need UCS-2)", () => {
    expect(composerLimit("sms", "Latin", "vi")).toMatchObject({ limit: 134, unit: "characters" });
    expect(composerLimit("sms", "Latin", "en")).toMatchObject({ limit: 306 });
    expect(composerLimit("sms", "Bengali", "bn")).toMatchObject({ limit: 134 });
  });
});

describe("/api/verify accepts every format", () => {
  const post = (body: unknown) =>
    postVerify(new NextRequest("http://localhost/api/verify", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } }));

  it.each(FORMATS)("%s: returns a gate result whose char_limit row uses that format's limit", async (format) => {
    const res = await post({ candidateText: CLEAN, languageCode: "vi", format, alertId: DEMO, sourceText: null, mode: "demo", runModelChecks: false });
    expect(res.status).toBe(200);
    const g = GateResultSchema.parse(await res.json());
    expect(g.format).toBe(format);
    expect(g.charCount).toMatchObject({ limit: FORMAT_LIMITS[format].limit, unit: FORMAT_LIMITS[format].unit });
    // Rules only (no model checks): never passed, so no token.
    expect(g.status).not.toBe("passed_automated");
    expect(g.token).toBeNull();
  });

  it("an unknown format is a 400", async () => {
    const res = await post({ candidateText: CLEAN, languageCode: "vi", format: "fax", alertId: DEMO, sourceText: null, mode: "demo", runModelChecks: false });
    expect(res.status).toBe(400);
  });
});
