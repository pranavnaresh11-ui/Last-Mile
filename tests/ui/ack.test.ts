import { describe, expect, it } from "vitest";
import { hashText as gateHash } from "@/core/gate/status";
import { ackPath, checkIntegrity, decodePayload, encodePayload, isTextHash, type AckPayload } from "@/features/ack/payload";
import { byteCapacity, encodeText, penalty } from "@/features/ack/qr";
import { addAck, clearAck, readAck } from "@/features/ack/store";

// A short test string (not a real translation; only its bytes matter here).
const sample: AckPayload = { v: 1, t: "পরীক্ষা test text", l: "bn", a: "demo-ida-nyc-2021", f: "wea360", e: "2026-12-13T09:00:00.000Z" };

describe("acknowledgement payload", () => {
  it("round-trips non-Latin text through the URL fragment", () => {
    const frag = encodePayload(sample);
    expect(frag).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodePayload(`#${frag}`)).toEqual(sample);
  });

  it("uses the same text hash as the verification record", () => {
    const id = gateHash(sample.t);
    expect(isTextHash(id)).toBe(true);
    expect(checkIntegrity(id, sample)).toBe("match");
    expect(checkIntegrity(id, { ...sample, t: `${sample.t}!` })).toBe("mismatch");
    expect(checkIntegrity(id, null)).toBe("missing");
    expect(ackPath(id, sample)).toBe(`/ack/${id}#${encodePayload(sample)}`);
  });

  it("rejects malformed or schema-invalid fragments", () => {
    expect(decodePayload("")).toBeNull();
    expect(decodePayload("#not*base64")).toBeNull();
    expect(decodePayload(`#${btoa(JSON.stringify({ v: 2, t: "x" }))}`)).toBeNull();
    expect(isTextHash("abc")).toBe(false);
  });
});

describe("local acknowledgement store", () => {
  function memory() {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  }

  it("counts taps per link, only in the given storage", () => {
    const s = memory();
    expect(readAck(s, "a")).toEqual({ count: 0, lastAt: null });
    addAck(s, "a", new Date("2026-12-13T10:00:00Z"));
    const r = addAck(s, "a", new Date("2026-12-13T10:01:00Z"));
    expect(r).toEqual({ count: 2, lastAt: "2026-12-13T10:01:00.000Z" });
    expect(readAck(s, "b").count).toBe(0);
    clearAck(s, "a");
    expect(readAck(s, "a").count).toBe(0);
  });

  it("reports no storage honestly instead of pretending to count", () => {
    expect(addAck(null, "a")).toBeNull();
    const broken = { getItem: () => "{bad json", setItem: () => { throw new Error("quota"); }, removeItem: () => undefined };
    expect(readAck(broken, "a").count).toBe(0);
    expect(addAck(broken, "a")).toBeNull();
  });
});

describe("QR encoder", () => {
  it("matches the specification's byte-mode capacities", () => {
    expect(byteCapacity(1, "L")).toBe(17);
    expect(byteCapacity(1, "M")).toBe(14);
    expect(byteCapacity(10, "M")).toBe(213);
    expect(byteCapacity(40, "M")).toBe(2331);
    expect(byteCapacity(40, "L")).toBe(2953);
  });

  it("picks the smallest version, draws finder patterns, and gives up above 2,953 bytes", () => {
    const q = encodeText("HELLO")!;
    expect(q.version).toBe(1);
    expect(q.size).toBe(21);
    // Top-left finder: dark 7x7 ring with a light ring inside and a dark 3x3 centre.
    expect(q.modules[0]!.slice(0, 7).every(Boolean)).toBe(true);
    expect(q.modules[1]![1]).toBe(false);
    expect(q.modules[3]![3]).toBe(true);
    expect(q.modules[7]![7]).toBe(false); // separator
    expect(encodeText("x".repeat(2331))!.ecc).toBe("M");
    expect(encodeText("x".repeat(2332))!.ecc).toBe("L");
    expect(encodeText("x".repeat(2954))).toBeNull();
  });

  it("is deterministic and scores masks", () => {
    expect(encodeText("https://example.org/ack/x")).toEqual(encodeText("https://example.org/ack/x"));
    expect(penalty([[true, true], [true, true]])).toBeGreaterThan(0);
  });
});
