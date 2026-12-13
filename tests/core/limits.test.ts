import { describe, expect, it } from "vitest";
import { CharCountSchema } from "@/contracts";
import {
  countText,
  detectEncoding,
  FORMAT_LIMITS,
  getFormatLimit,
  graphemes,
  smsSegments,
  truncateToLimit,
} from "@/core/limits";

const seg = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const truth = (s: string) => Array.from(seg.segment(s.normalize("NFC"))).length;

// Vietnamese, written in decomposed form (base letters + combining diacritics).
const VI_NFD = "Đi lên chỗ cao ngay. Không lái xe qua đường ngập.".normalize("NFD");
// Bengali with conjuncts (ক্ষ, ন্ত, স্থ) and vowel signs.
const BN = "উঁচু স্থানে যান। ক্ষতি এড়াতে বন্যার রাস্তায় গাড়ি চালাবেন না।";

describe("WEA character limits", () => {
  it("ASCII 360 exactly passes and 361 fails", () => {
    const ok = countText("a".repeat(360), "wea360");
    expect(ok.measured).toBe(360);
    expect(ok.overBy).toBe(0);
    const over = countText("a".repeat(361), "wea360");
    expect(over.overBy).toBe(1);
  });

  it("wea90 compares graphemes against 90", () => {
    expect(countText("b".repeat(90), "wea90").overBy).toBe(0);
    expect(countText("b".repeat(91), "wea90").overBy).toBe(1);
  });

  it("counts Vietnamese with combining diacritics as graphemes (NFD and NFC agree)", () => {
    const nfc = VI_NFD.normalize("NFC");
    expect(VI_NFD.length).toBeGreaterThan(nfc.length);
    const c = countText(VI_NFD, "wea360");
    expect(c.graphemes).toBe(truth(VI_NFD));
    expect(c.graphemes).toBe(countText(nfc, "wea360").graphemes);
    expect(c.codeUnits).toBe(nfc.length);
    expect(c.measured).toBe(c.graphemes);
  });

  it("counts Bengali conjuncts as graphemes, using Intl.Segmenter as truth", () => {
    const c = countText(BN, "wea360");
    expect(c.graphemes).toBe(truth(BN));
    expect(c.graphemes).toBeLessThan(Array.from(BN).length);
    expect(c.codeUnits).toBe(BN.normalize("NFC").length);
  });

  it("counts an emoji (including ZWJ sequences and flags) as one grapheme", () => {
    expect(graphemes("👍")).toHaveLength(1);
    expect(graphemes("👨‍👩‍👧")).toHaveLength(1);
    expect(graphemes("🇺🇸")).toHaveLength(1);
    expect(countText("⚠️ Flood", "wea360").graphemes).toBe(7);
  });

  it("returns a CharCount that matches the contract schema", () => {
    for (const f of Object.keys(FORMAT_LIMITS) as (keyof typeof FORMAT_LIMITS)[]) {
      expect(() => CharCountSchema.parse(countText(BN, f))).not.toThrow();
    }
  });
});

describe("encoding detection", () => {
  it("plain English is GSM-7", () => {
    expect(detectEncoding("Flash Flood Warning until 9:45 PM. Move to higher ground now!")).toBe("GSM7");
  });
  it("GSM extension characters stay GSM-7", () => {
    expect(detectEncoding("Cost: 5€ [info] {x} ~ | ^ \\")).toBe("GSM7");
  });
  it("Vietnamese, Bengali and Chinese are UCS-2", () => {
    expect(detectEncoding(VI_NFD)).toBe("UCS2");
    expect(detectEncoding(BN)).toBe("UCS2");
    expect(detectEncoding("立即前往高处")).toBe("UCS2");
  });
});

describe("SMS segments", () => {
  it("GSM-7 boundaries 160/161", () => {
    expect(smsSegments("a".repeat(160))).toBe(1);
    expect(smsSegments("a".repeat(161))).toBe(2);
    expect(smsSegments("a".repeat(306))).toBe(2);
    expect(smsSegments("a".repeat(307))).toBe(3);
  });
  it("GSM-7 extension characters count 2", () => {
    expect(smsSegments("€".repeat(80))).toBe(1);
    expect(smsSegments("€".repeat(81))).toBe(2);
  });
  it("UCS-2 boundaries 70/71", () => {
    expect(smsSegments("ạ".repeat(70))).toBe(1);
    expect(smsSegments("ạ".repeat(71))).toBe(2);
    expect(smsSegments("ạ".repeat(134))).toBe(2);
    expect(smsSegments("ạ".repeat(135))).toBe(3);
  });
  it("sms format measures segments against a limit of 2", () => {
    const c = countText("a".repeat(307), "sms");
    expect(c.unit).toBe("segments");
    expect(c.measured).toBe(3);
    expect(c.overBy).toBe(1);
  });
});

describe("radio seconds (estimate)", () => {
  it("spaced scripts use words / 2.5", () => {
    const c = countText(Array(75).fill("word").join(" "), "radio");
    expect(c.measured).toBe(30);
    expect(c.overBy).toBe(0);
    expect(countText(Array(76).fill("word").join(" "), "radio").overBy).toBeCloseTo(0.4);
  });
  it("scripts without spaces use graphemes / 4", () => {
    expect(countText("高".repeat(120), "radio").measured).toBe(30);
    expect(countText("ก".repeat(124), "radio").measured).toBe(31);
  });
  it("honors custom rates", () => {
    expect(countText("one two three four", "radio", { wordsPerSecond: 2 }).measured).toBe(2);
  });
});

describe("truncateToLimit", () => {
  it("keeps everything when within the limit", () => {
    expect(truncateToLimit("short", "wea90")).toEqual({ kept: "short", cut: "", cutIndexGrapheme: null });
  });

  it("cuts at the grapheme limit", () => {
    const r = truncateToLimit("x".repeat(100), "wea90");
    expect(r.kept).toHaveLength(90);
    expect(r.cut).toHaveLength(10);
    expect(r.cutIndexGrapheme).toBe(90);
  });

  it("never splits a grapheme (Bengali, Vietnamese NFD, emoji)", () => {
    for (const s of [BN.repeat(4), VI_NFD.repeat(4), "👨‍👩‍👧🇺🇸".repeat(60)]) {
      const r = truncateToLimit(s, "wea90");
      const all = graphemes(s);
      expect(graphemes(r.kept)).toEqual(all.slice(0, 90));
      expect(graphemes(r.kept).concat(graphemes(r.cut))).toEqual(all);
    }
  });

  it("sms cuts at the end of the allowed segments", () => {
    const r = truncateToLimit("a".repeat(400), "sms");
    expect(r.kept).toHaveLength(306);
    expect(smsSegments(r.kept)).toBe(2);
    const u = truncateToLimit("ạ".repeat(200), "sms");
    expect(u.kept).toHaveLength(134);
    expect(smsSegments(u.kept)).toBe(2);
  });

  it("radio keeps whole words up to about 30 seconds", () => {
    const r = truncateToLimit(Array(80).fill("word").join(" "), "radio");
    expect(r.kept.trim().split(" ")).toHaveLength(75);
    expect(r.cut.split(" ")).toHaveLength(5);
  });

  it("getFormatLimit returns the table entry", () => {
    expect(getFormatLimit("wea360").limit).toBe(360);
    expect(getFormatLimit("sms").unit).toBe("segments");
  });
});
