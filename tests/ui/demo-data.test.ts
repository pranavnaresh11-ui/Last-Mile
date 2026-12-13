import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { HealthResponseSchema, type AlertSummary, type LanguageInfo } from "@/contracts";
import { DEMO_GROUPS, buildCommandItems, filterCommandItems } from "@/components/shell/commandItems";
import { systemNotices } from "@/components/shell/notices";
import { DEFAULT_DEMO_ORG_ID, DEMO_ACTIVITY, DEMO_CURRENT_USER_ID, DEMO_MEMBERS, DEMO_NOTIFICATIONS, DEMO_ORGANIZATIONS, DEMO_REVIEW_ASSIGNMENTS, DEMO_ROLES, demoMember, demoOrg, demoRole } from "@/demo";
import { DEMO_INCIDENT_ID, NAV_ITEMS } from "@/lib/routes";

const srcDir = path.resolve(__dirname, "../../src");

describe("sample data (src/demo)", () => {
  it("is internally consistent", () => {
    expect(demoOrg(DEFAULT_DEMO_ORG_ID)).toBeTruthy();
    expect(demoMember(DEMO_CURRENT_USER_ID)).toBeTruthy();
    for (const m of DEMO_MEMBERS) {
      expect(DEMO_ORGANIZATIONS.some((o) => o.id === m.orgId), m.id).toBe(true);
      expect(demoRole(m.role), m.id).toBeTruthy();
    }
    expect(new Set(DEMO_MEMBERS.map((m) => m.id)).size).toBe(DEMO_MEMBERS.length);
    expect(new Set(DEMO_ROLES.map((r) => r.id)).size).toBe(DEMO_ROLES.length);
    for (const r of DEMO_REVIEW_ASSIGNMENTS) {
      expect(demoMember(r.reviewerId)?.reviewLanguages, r.id).toContain(r.languageCode);
      expect(demoMember(r.requestedById), r.id).toBeTruthy();
    }
    for (const a of DEMO_ACTIVITY) if (a.actorId) expect(demoMember(a.actorId), a.id).toBeTruthy();
  });

  it("uses addresses that cannot reach a real person", () => {
    for (const m of DEMO_MEMBERS) expect(m.email).toMatch(/@([a-z0-9-]+\.)?example\.org$/);
  });

  it("never states a verification outcome, a count or a delivery", () => {
    const text = JSON.stringify({ DEMO_NOTIFICATIONS, DEMO_ACTIVITY, DEMO_REVIEW_ASSIGNMENTS, DEMO_MEMBERS, DEMO_ORGANIZATIONS, DEMO_ROLES });
    expect(text).not.toMatch(/passed automated checks|\bpassed\b|\bfailed\b|certified|guaranteed|\bsafe\b|verified correct/i);
    expect(text).not.toMatch(/\bsent to\b|\bdelivered\b|\btransmitted\b|\bpublished\b/i);
    // Review assignments start undecided: an approval can only come from a person acting on the exact message version.
    for (const r of DEMO_REVIEW_ASSIGNMENTS) expect(r.state).toBe("pending");
    // No sample incident: the only incident the sample data points at is the real, archived Ida replay.
    for (const r of [...DEMO_REVIEW_ASSIGNMENTS, ...DEMO_ACTIVITY]) expect(r.incidentId).toBe(DEMO_INCIDENT_ID);
  });

  it("links only to routes that exist", () => {
    const known = [...NAV_ITEMS.map((n) => n.match), "/planned"];
    for (const n of DEMO_NOTIFICATIONS) {
      const pathname = n.href.split("?")[0] ?? "";
      expect(known.some((k) => pathname === k || pathname.startsWith(`${k}/`)), n.href).toBe(true);
    }
  });

  it("is imported only by screens and shell chrome, never by the engine or the API", () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(e.name) && /from "@\/demo(\/[^"]*)?"/.test(fs.readFileSync(p, "utf8"))) offenders.push(path.relative(srcDir, p));
      }
    };
    for (const dir of ["core", "contracts", "app/api", "lib/client", "hooks"]) walk(path.join(srcDir, dir));
    expect(offenders).toEqual([]);
  });
});

describe("system notices (real, from /api/health)", () => {
  const health = (over: Partial<ReturnType<typeof HealthResponseSchema.parse>> = {}) =>
    HealthResponseSchema.parse({ contractVersion: 4, buildSha: "local", modelChecksAvailable: true, liveGenerationEnabled: true, budget: { modelCallsRemainingToday: 10 }, dataVintage: null, demoAlertId: DEMO_INCIDENT_ID, stubs: false, ...over });

  it("shows nothing before the server has answered, and nothing when all is well", () => {
    expect(systemNotices(undefined, "live")).toEqual([]);
    expect(systemNotices(health(), "live")).toEqual([]);
    expect(systemNotices(health(), "demo")).toEqual([]);
  });
  it("reports exactly what the server reports", () => {
    expect(systemNotices(health({ modelChecksAvailable: false, liveGenerationEnabled: false }), "demo").map((n) => n.id)).toEqual(["sys-no-model", "sys-no-generation"]);
    expect(systemNotices(health({ contentWarnings: ["glossary/bn.json: 2 entries need review"] }), "live").map((n) => n.body)).toEqual(["glossary/bn.json: 2 entries need review"]);
    expect(systemNotices(health(), "stale").map((n) => n.id)).toEqual(["sys-stale"]);
    expect(systemNotices(undefined, "offline").map((n) => n.id)).toEqual(["sys-offline"]);
  });
});

describe("command search", () => {
  const lang = (code: string, name: string, nativeName: string): LanguageInfo => ({ code, name, nativeName, script: "x", fccTemplateLanguage: false, hasFccAnswerKey: false, negationMarkers: { count: 0, sourced: 0 }, directionPairs: { count: 0, sourced: 0 }, glossary: { total: 0, sourced: 0, needsReview: 0 }, ttsLang: null });
  const alert = { id: "urn:oid:test-1", event: "Flash Flood Warning", areaDesc: "Queens, NY", severity: "Severe", senderName: "NWS New York NY", headline: null, dataMode: "live" } as unknown as AlertSummary;
  const items = buildCommandItems({ alerts: [alert], languages: [lang("bn", "Bengali", "বাংলা"), lang("vi", "Vietnamese", "Tiếng Việt")], incident: { id: DEMO_INCIDENT_ID, title: "Hurricane Ida replay", mode: "demo" } });

  it("lists sample people and organizations only inside the DEMO DATA groups", () => {
    for (const i of items.filter((x) => x.icon === "person" || x.icon === "org")) expect(DEMO_GROUPS.has(i.group), i.id).toBe(true);
    for (const i of items.filter((x) => DEMO_GROUPS.has(x.group))) expect(["person", "org"]).toContain(i.icon);
  });
  it("marks the replay as demo data and leaves a live warning unmarked", () => {
    expect(items.find((i) => i.id === `incident-${DEMO_INCIDENT_ID}`)?.demo).toBe(true);
    const live = items.find((i) => i.id === "incident-urn:oid:test-1");
    expect(live?.demo).toBe(false);
    expect(live?.href).toBe("/incidents/urn%3Aoid%3Atest-1?mode=live");
  });
  it("finds warnings by event or area, languages by English or native name, ignoring case and accents", () => {
    expect(filterCommandItems(items, "queens flood").map((i) => i.id)).toContain("incident-urn:oid:test-1");
    expect(filterCommandItems(items, "tieng viet").map((i) => i.id)).toContain("lang-vi");
    expect(filterCommandItems(items, "বাংলা").map((i) => i.id)).toContain("lang-bn");
    expect(filterCommandItems(items, "BENGALI")[0]?.id).toBe("lang-bn");
  });
  it("opens a language in the current incident's workspace", () => {
    expect(items.find((i) => i.id === "lang-bn")?.href).toBe("/translate/demo-ida-nyc-2021?lang=bn&format=wea360&mode=demo");
  });
  it("returns nothing for a query that matches nothing", () => {
    expect(filterCommandItems(items, "zzzz-no-such-thing")).toEqual([]);
  });
  it("shows screens, incidents and languages before typing, and hides sample people until asked", () => {
    const initial = filterCommandItems(items, "");
    expect(initial.filter((i) => i.group === "Go to")).toHaveLength(9);
    expect(initial.some((i) => DEMO_GROUPS.has(i.group))).toBe(false);
    expect(filterCommandItems(items, "okafor").some((i) => i.group === "Team")).toBe(true);
  });
});
