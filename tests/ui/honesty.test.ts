import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { HarnessMetricsSchema, type LanguageMetrics } from "@/contracts";
import metricsFixture from "@/contracts/fixtures/metrics.json";
import { loadMetrics } from "@/features/honesty/loadMetrics";
import { parseInline, parseMarkdown } from "@/features/honesty/mdParse";
import { chartRows } from "@/features/honesty/metricsView";

const r = (k: number, n: number) => ({ k, n, rate: n ? k / n : null, ciLow: n ? 0.5 : null, ciHigh: n ? 0.99 : null });

describe("loadMetrics never invents numbers", () => {
  const tmp = (body: string) => {
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "lm-")), "m.json");
    fs.writeFileSync(f, body);
    return f;
  };
  it("missing file → null, no problem", () => expect(loadMetrics("/nonexistent/x.json")).toEqual({ metrics: null, problem: null }));
  it("invalid JSON or shape → null with a stated problem", () => {
    expect(loadMetrics(tmp("{")).metrics).toBeNull();
    expect(loadMetrics(tmp('{"a":1}')).problem).toMatch(/expected format/);
  });
  it("the placeholder fixture parses but is flagged placeholder", () => {
    const m = loadMetrics(tmp(JSON.stringify(metricsFixture))).metrics;
    expect(m?.placeholder).toBe(true);
  });
});

describe("chart rows", () => {
  it("keeps measured types, in percent, with CI whiskers", () => {
    const l = {
      corrupted: {
        byType: {
          remove_negation: { fullGate: r(9, 10), rulesOnly: r(7, 10), notApplicable: 0 },
          change_number: { fullGate: r(0, 0), rulesOnly: r(0, 0), notApplicable: 10 },
        },
      },
    } as unknown as LanguageMetrics;
    const rows = chartRows(l);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ label: 'Removed "do not"', full: 90, rules: 70, n: 10 });
    expect(rows[0]!.fullErr[0]).toBeCloseTo(40);
    expect(rows[0]!.fullErr[1]).toBeCloseTo(9);
  });
});

describe("markdown reader for content/", () => {
  it("parses Research's real files: headings, lists, tables, links", () => {
    const comp = parseMarkdown(fs.readFileSync("content/copy/competitors.md", "utf8"));
    const table = comp.find((b) => b.t === "table");
    expect(table && table.t === "table" && table.rows.length).toBeGreaterThanOrEqual(5);
    const src = parseMarkdown(fs.readFileSync("content/SOURCES.md", "utf8"));
    expect(JSON.stringify(src)).toContain('"t":"link","href":"https://www.gao.gov/products/GAO-26-107680"');
    expect(parseMarkdown(fs.readFileSync("content/copy/method.md", "utf8"))[0]).toMatchObject({ t: "h", level: 1 });
  });
  it("drops unsafe link targets", () => {
    expect(parseInline("[x](javascript:alert(1))")).toEqual([{ t: "text", v: "x" }, { t: "text", v: ")" }]);
    expect(parseInline("see https://example.gov/a.")).toEqual([{ t: "text", v: "see " }, { t: "link", href: "https://example.gov/a", c: [{ t: "text", v: "https://example.gov/a" }] }, { t: "text", v: "." }]);
  });
  it("still validates fixture shape", () => expect(HarnessMetricsSchema.safeParse(metricsFixture).success).toBe(true));
});

describe("blockquotes", () => {
  it("render as a quote, without the > marker", () => {
    expect(parseMarkdown("> How often\n> it works")).toEqual([
      { t: "quote", c: [{ t: "text", v: "How often" }, { t: "text", v: " " }, { t: "text", v: "it works" }] },
    ]);
  });
});
