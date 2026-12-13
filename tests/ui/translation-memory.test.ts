import { describe, expect, it } from "vitest";
import { ComposeResultSchema, type GateResult } from "@/contracts";
import composePass from "@/contracts/fixtures/compose-pass.json";
import { hashText } from "@/core/gate/status";
import {
  entryFromGate,
  findMatches,
  matchLabel,
  mergeMemory,
  MEMORY_MAX,
  parseMemoryFile,
  parseStoredMemory,
  passedOnLabel,
  rememberablePass,
  removeEntry,
  sourcePhrases,
  toMemoryFile,
  upsertEntry,
} from "@/features/memory/logic";
import { EMPTY_STUDIO, studioReducer, type StudioState } from "@/features/studio/logic";

const fixture = ComposeResultSchema.parse(composePass).final;
const TEXT = "এখনই উঁচু স্থানে যান। বন্যার পানিতে গাড়ি চালাবেন না।";
/** A gate result shaped like a real server pass (real hash, real-looking model ids). Test-only. */
function realGate(over: Partial<GateResult> = {}): GateResult {
  const candidateText = over.candidateText ?? TEXT;
  return {
    ...fixture,
    candidateText,
    textHash: hashText(candidateText),
    modelIds: { generator: "gemini-x", verifier: "claude-y", extractor: "claude-y" },
    precomputed: false,
    token: "tok",
    checkedAt: "2026-12-13T10:00:00Z",
    ...over,
  };
}
const SOURCE = "Flash flood emergency for Queens. Move to higher ground now. Do not drive on flooded roads.";

function stateWith(gate: GateResult): StudioState {
  return { text: gate.candidateText, gate, checkedText: gate.candidateText, compose: null };
}

describe("rememberablePass", () => {
  it("accepts only a real, unedited pass", () => {
    expect(rememberablePass(stateWith(realGate()))).not.toBeNull();
    expect(rememberablePass(EMPTY_STUDIO)).toBeNull();
    expect(rememberablePass(stateWith(realGate({ status: "failed" })))).toBeNull();
    expect(rememberablePass(stateWith(realGate({ status: "needs_human" })))).toBeNull();
  });
  it("never remembers the placeholder fixture", () => {
    expect(rememberablePass(stateWith(fixture))).toBeNull();
  });
  it("forgets the pass as soon as the text is edited", () => {
    const edited = studioReducer(stateWith(realGate()), { type: "edit", text: `${TEXT} ` });
    expect(rememberablePass(edited)).toBeNull();
  });
});

describe("memory entries", () => {
  const e1 = entryFromGate(realGate(), SOURCE, "2026-12-13T10:01:00Z");
  it("records source, translation, language, format, models and the server's date", () => {
    expect(e1).toMatchObject({ sourceText: SOURCE, translation: TEXT, languageCode: "bn", format: "wea360", passedAt: "2026-12-13T10:00:00Z", precomputed: false });
    expect(e1.modelIds.generator).toBe("gemini-x");
  });
  it("upserts by id, newest first, and caps the list", () => {
    expect(upsertEntry(upsertEntry([], e1), e1)).toHaveLength(1);
    const other = entryFromGate(realGate({ candidateText: "অন্য লেখা।", checkedAt: "2026-12-14T00:00:00Z" }), SOURCE, "x");
    const list = upsertEntry([e1], other);
    expect(list.map((e) => e.id)).toEqual([other.id, e1.id]);
    expect(removeEntry(list, other.id)).toEqual([e1]);
    let big: typeof list = [];
    for (let i = 0; i < MEMORY_MAX + 3; i++) big = upsertEntry(big, { ...e1, id: `id-${i}` });
    expect(big).toHaveLength(MEMORY_MAX);
  });
  it("drops invalid stored entries instead of repairing them", () => {
    expect(parseStoredMemory([e1, { ...e1, textHash: "nope" }, 5, null])).toEqual([e1]);
    expect(parseStoredMemory("x")).toEqual([]);
  });
});

describe("matching recurring phrases", () => {
  const e1 = entryFromGate(realGate(), SOURCE, "s");
  it("splits English into sentences and ignores tiny fragments", () => {
    expect(sourcePhrases("Move to higher ground now. Go! Do not drive on flooded roads.")).toEqual(["move to higher ground now", "do not drive on flooded roads"]);
  });
  it("finds an exact source match for the same language", () => {
    const m = findMatches([e1], SOURCE, "bn", "wea360");
    expect(m).toHaveLength(1);
    expect(m[0]!.exact).toBe(true);
    expect(matchLabel(m[0]!)).toBe("Same English source");
    expect(findMatches([e1], SOURCE, "vi", "wea360")).toEqual([]);
  });
  it("finds partial matches by shared sentences, exact first", () => {
    const partial = entryFromGate(realGate({ candidateText: "আংশিক।" }), "Tornado warning for Kings. Do not drive on flooded roads.", "s");
    const m = findMatches([partial, e1], "Flash flood warning for Queens. Do not drive on flooded roads.", "bn", "wea360");
    expect(m.map((x) => x.exact)).toEqual([false, false]);
    expect(m[0]!.shared).toEqual(["do not drive on flooded roads"]);
    expect(matchLabel(m[0]!)).toBe("Shares 1 of 2 sentences with this alert");
    const both = findMatches([partial, e1], SOURCE, "bn", "wea360");
    expect(both[0]!.entry.id).toBe(e1.id);
  });
  it("flags other formats", () => {
    expect(findMatches([e1], SOURCE, "bn", "sms")[0]!.sameFormat).toBe(false);
  });
  it("labels the date as a previous pass", () => {
    expect(passedOnLabel("2026-12-13T10:00:00Z", "en-US")).toMatch(/^Previously passed on Dec 1[23], 2026$/);
    expect(passedOnLabel("garbage")).toBe("Previously passed (date unknown)");
  });
});

describe("export and import", () => {
  const e1 = entryFromGate(realGate(), SOURCE, "s");
  it("round-trips through the JSON file", () => {
    const text = JSON.stringify(toMemoryFile([e1], "2026-12-13T11:00:00Z"));
    const r = parseMemoryFile(text);
    expect(r).toEqual({ ok: true, entries: [e1] });
  });
  it("refuses non-JSON and foreign files without importing anything", () => {
    expect(parseMemoryFile("{").ok).toBe(false);
    const r = parseMemoryFile(JSON.stringify({ kind: "other", entries: [] }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/Nothing was imported/);
  });
  it("merges by id and keeps the later pass", () => {
    const later = { ...e1, passedAt: "2026-12-20T00:00:00Z" };
    const other = { ...e1, id: "other" };
    const m = mergeMemory([e1], [later, other]);
    expect(m.added).toBe(1);
    expect(m.updated).toBe(1);
    expect(m.entries.find((e) => e.id === e1.id)!.passedAt).toBe("2026-12-20T00:00:00Z");
    expect(mergeMemory([later], [e1]).updated).toBe(0);
  });
});
