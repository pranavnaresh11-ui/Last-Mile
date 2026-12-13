import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEMO_INCIDENT_ID, LEGACY_REDIRECTS, NAV_GROUPS, NAV_ITEMS, activeNav, carryQuery, crumbsFor, routes } from "@/lib/routes";

const appDir = path.resolve(__dirname, "../../src/app");
const pageFor = (route: string, group = "") => path.join(appDir, group, route === "/" ? "" : route.slice(1), "page.tsx");

describe("route builders", () => {
  it("build the new paths and encode ids", () => {
    expect(routes.incident(DEMO_INCIDENT_ID, { mode: "demo" })).toBe("/incidents/demo-ida-nyc-2021?mode=demo");
    expect(routes.incident("urn:oid:2.49.0.1.840.0.abc")).toBe("/incidents/urn%3Aoid%3A2.49.0.1.840.0.abc");
    expect(routes.translate(DEMO_INCIDENT_ID, { lang: "bn", format: "wea360", mode: "demo" })).toBe("/translate/demo-ida-nyc-2021?lang=bn&format=wea360&mode=demo");
    expect(routes.breakIt()).toBe("/translate/check");
    expect(routes.check()).toBe("/translate/check");
  });
  it("leave out empty query values", () => {
    expect(routes.incidents({ mode: undefined })).toBe("/incidents");
    expect(routes.translate("x", { lang: "vi", format: undefined })).toBe("/translate/x?lang=vi");
  });
});

describe("navigation", () => {
  it("has the nine screens, each with a page inside the shell and a unique shortcut", () => {
    expect(NAV_ITEMS.map((n) => n.label)).toEqual(["Overview", "Intelligence Map", "Incident Command", "Translation & Verification", "Design Studio", "Preparedness", "Analytics & Testing", "Organization", "Settings"]);
    for (const n of NAV_ITEMS) {
      expect(fs.existsSync(pageFor(n.href, "(app)")), `${n.href} needs src/app/(app)${n.href}/page.tsx`).toBe(true);
      expect(NAV_GROUPS.some((g) => g.key === n.group)).toBe(true);
    }
    expect(new Set(NAV_ITEMS.map((n) => n.shortcut)).size).toBe(NAV_ITEMS.length);
  });
  it("marks the right item active, including nested pages", () => {
    expect(activeNav("/incidents/demo-ida-nyc-2021")?.key).toBe("incidents");
    expect(activeNav("/translate/demo-ida-nyc-2021")?.key).toBe("translate");
    expect(activeNav("/analytics/check")?.key).toBe("analytics");
    expect(activeNav("/studio")?.key).toBe("studio");
    expect(activeNav("/planned")).toBeNull();
    // A prefix that is not a path segment must not match.
    expect(activeNav("/mapping")).toBeNull();
  });
});

describe("breadcrumbs", () => {
  it("name the screen, then the sub-page", () => {
    expect(crumbsFor("/overview")).toEqual([{ label: "Overview" }]);
    expect(crumbsFor("/analytics/check")).toEqual([{ label: "Analytics & Testing", href: "/analytics" }, { label: "Break it", mono: false }]);
    expect(crumbsFor("/planned")).toEqual([{ label: "Planned" }]);
    expect(crumbsFor("/translate/check")).toEqual([{ label: "Translation & Verification", href: "/translate" }, { label: "Check any translation", mono: false }]);
  });
  it("show the replay by name and any other id as a technical value", () => {
    expect(crumbsFor(`/incidents/${DEMO_INCIDENT_ID}`)[1]).toEqual({ label: "Hurricane Ida replay", mono: false });
    expect(crumbsFor("/incidents/urn%3Aoid%3A2.49")[1]).toEqual({ label: "urn:oid:2.49", mono: true });
  });
});

describe("legacy redirects", () => {
  it("every old path still has a page file that redirects, and every target exists", () => {
    for (const { from, to } of LEGACY_REDIRECTS) {
      const p = fs.existsSync(pageFor(from)) ? pageFor(from) : pageFor(from, "(app)");
      const src = fs.readFileSync(p, "utf8");
      expect(src, `${from} must redirect`).toMatch(/redirect\(carryQuery\(/);
      expect(fs.existsSync(pageFor(to, "(app)")), `${to} must exist`).toBe(true);
    }
  });
  it("carry the query string across", () => {
    expect(carryQuery("/incidents", { mode: "demo" })).toBe("/incidents?mode=demo");
    expect(carryQuery("/translate/x", { lang: "bn", format: "wea360", mode: undefined })).toBe("/translate/x?lang=bn&format=wea360");
    expect(carryQuery("/analytics", {})).toBe("/analytics");
    expect(carryQuery("/incidents", { a: ["1", "2"] })).toBe("/incidents?a=1&a=2");
  });
});
