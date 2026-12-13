import { describe, expect, it } from "vitest";
import composePassFixture from "@/contracts/fixtures/compose-pass.json";
import exportOkFixture from "@/contracts/fixtures/export-ok.json";
import bnWea360 from "../../data/demo/compose/bn-wea360.json";
import { ComposeResultSchema, type AlertFacts } from "@/contracts";
import { buildQuestions, timeTokens, uniqueActions } from "@/features/readback/questions";
import { markKey, mergeFiles, normalizeText, scoreAnswer, summarize } from "@/features/readback/score";
import { buildTest, decodeFragment, fragmentFor, makeSpec, parseFactsInput, parseLoadInput, testIdOf } from "@/features/readback/spec";
import { EMPTY_SESSION, readSession, SESSION_KEY, writeSession } from "@/features/readback/storage";
import type { AnswerFile, TestSpec } from "@/features/readback/schema";

const realCompose = ComposeResultSchema.parse(bnWea360);
const realGate = realCompose.final;

const FACTS: AlertFacts = {
  hazard: "flash flood",
  locations: ["Queens County"],
  actions: [
    { verb: "move", object: "higher ground", negated: false },
    { verb: "drive", object: "flooded roads", negated: true },
    { verb: "drive", object: "flooded roads", negated: true },
  ],
  directions: ["higher ground", "inside"],
  times: ["until 11:45 PM EDT"],
  numbers: ["11:45"],
};

function specFor(facts: AlertFacts = FACTS): TestSpec {
  return makeSpec(
    {
      sourceKind: "gate_result",
      languageCode: "bn",
      text: "প্লাবিত রাস্তায় গাড়ি চালাবেন না।",
      textHash: "ab".repeat(32),
      alertId: "a1",
      alertVersion: "v1",
      format: "wea360",
      gateStatus: "passed_automated",
      checkedAt: "2026-12-13T00:00:00Z",
      facts: null,
    },
    facts,
  );
}

function answers(testId: string, id: string, a: AnswerFile["answers"]): AnswerFile {
  return {
    kind: "lastmile-readback-answers",
    version: 1,
    submissionId: id,
    testId,
    languageCode: "bn",
    readerCode: "",
    readingLevel: "not_said",
    entryMode: "reader",
    answeredAt: "2026-12-13T00:00:00Z",
    answers: a,
  };
}

describe("questions come only from the source facts", () => {
  it("asks what, where, when, each action once, and leftover directions", () => {
    const qs = buildQuestions(FACTS);
    expect(qs.map((q) => q.id)).toEqual(["what", "where", "when", "action-0", "action-1", "direction"]);
    const doNot = qs.find((q) => q.topic === "do_not")!;
    expect(doNot.kind).toBe("yesno");
    expect(doNot.subject).toBe("drive flooded roads");
    expect(doNot.expectedChoice).toBe("no");
    expect(qs.find((q) => q.id === "action-0")!.expectedChoice).toBe("yes");
    // "higher ground" is already an action object; only "inside" remains.
    expect(qs.find((q) => q.id === "direction")!.expectedFact).toBe("inside");
  });

  it("has one do-not question per distinct negated action in the real Ida facts", () => {
    const qs = buildQuestions(realGate.sourceFacts!);
    const negated = uniqueActions(realGate.sourceFacts!.actions).filter((a) => a.negated);
    expect(negated.length).toBeGreaterThan(0);
    expect(qs.filter((q) => q.topic === "do_not")).toHaveLength(negated.length);
    for (const q of qs) expect(q.expectedFact.length).toBeGreaterThan(0);
  });

  it("skips empty facts instead of inventing questions", () => {
    expect(buildQuestions({ hazard: "", locations: [], actions: [], directions: [], times: [], numbers: [] })).toEqual([]);
  });

  it("pulls digit runs from times", () => {
    expect(timeTokens(["until 11:45 PM EDT", "Until 1130 PM EDT"])).toEqual(["11:45", "1130"]);
  });
});

describe("loading checked translations", () => {
  it("loads a real compose result with its source facts", () => {
    const r = parseLoadInput(bnWea360);
    expect(r.ok && r.kind === "translation" && r.loaded.facts !== null && r.loaded.languageCode === "bn").toBe(true);
  });

  it("refuses placeholder fixtures", () => {
    for (const fx of [composePassFixture, exportOkFixture]) {
      const r = parseLoadInput(fx);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toMatch(/placeholder/i);
    }
  });

  it("loads a real verification record without facts, then takes facts from the gate result", () => {
    const fx = exportOkFixture as { record: Record<string, unknown> };
    const record = { ...fx.record, text: realGate.candidateText, textHash: realGate.textHash, alertId: realGate.alertId, modelIds: realGate.modelIds };
    const r = parseLoadInput(record);
    expect(r.ok && r.kind === "translation" ? r.loaded.facts : "x").toBeNull();
    expect(r.ok && r.kind === "translation" ? r.loaded.sourceKind : null).toBe("verification_record");
    const f = parseFactsInput(bnWea360, realGate.alertId);
    expect(f.ok).toBe(true);
    expect(parseFactsInput(bnWea360, "another-alert").ok).toBe(false);
    expect(parseFactsInput(FACTS, null).ok).toBe(true);
  });

  it("rejects unknown JSON", () => {
    expect(parseLoadInput({ hello: 1 }).ok).toBe(false);
  });
});

describe("link round trip", () => {
  it("encodes the test in the fragment and decodes the same test id", () => {
    const spec = { ...specFor(), promptTranslations: { what: "কী বিপদ?" } };
    const back = decodeFragment(fragmentFor(spec));
    expect(back.ok).toBe(true);
    if (back.ok) expect(testIdOf(back.spec)).toBe(testIdOf(spec));
  });
  it("changes the test id when the wording changes", () => {
    const spec = specFor();
    expect(testIdOf({ ...spec, promptTranslations: { what: "x" } })).not.toBe(testIdOf(spec));
  });
  it("reports a damaged link", () => {
    expect(decodeFragment("#t=abc").ok).toBe(false);
    expect(decodeFragment("").ok).toBe(false);
  });
});

describe("scoring against the source facts", () => {
  const test = buildTest(specFor());
  const q = (id: string) => test.questions.find((x) => x.id === id)!;

  it("scores yes/no automatically, including do-not polarity", () => {
    expect(scoreAnswer(q("action-1"), { questionId: "action-1", choice: "no", text: null }, undefined).outcome).toBe("correct");
    expect(scoreAnswer(q("action-1"), { questionId: "action-1", choice: "yes", text: null }, undefined).outcome).toBe("incorrect");
    expect(scoreAnswer(q("action-1"), { questionId: "action-1", choice: "unsure", text: null }, undefined).outcome).toBe("unsure");
    expect(scoreAnswer(q("action-1"), undefined, undefined).outcome).toBe("no_answer");
  });

  it("matches verbatim places and native-digit times, never auto-fails written answers", () => {
    expect(scoreAnswer(q("where"), { questionId: "where", choice: null, text: "queens county এলাকা" }, undefined)).toEqual({ outcome: "correct", by: "auto_match" });
    expect(scoreAnswer(q("when"), { questionId: "when", choice: null, text: "রাত ১১:৪৫ পর্যন্ত" }, undefined).outcome).toBe("correct");
    expect(scoreAnswer(q("where"), { questionId: "where", choice: null, text: "কুইন্স" }, undefined).outcome).toBe("needs_review");
    expect(scoreAnswer(q("what"), { questionId: "what", choice: null, text: "বন্যা" }, "incorrect")).toEqual({ outcome: "incorrect", by: "coordinator" });
  });

  it("normalises Bengali digits through Intl", () => {
    expect(normalizeText("১১৩০")).toBe("1130");
  });
});

describe("merging answer files into a summary", () => {
  const test = buildTest(specFor());

  it("starts at zero readers with no sample data", () => {
    const s = summarize(test.questions, [], {});
    expect(s.readers).toBe(0);
    expect(s.doNot.total).toBe(0);
    expect(s.questions.every((x) => Object.values(x.counts).every((n) => n === 0))).toBe(true);
  });

  it("merges files from several readers, skips duplicates, refuses other tests", () => {
    const r1 = answers(test.testId, "sub-00001", [
      { questionId: "action-1", choice: "no", text: null },
      { questionId: "what", choice: null, text: "বন্যা" },
    ]);
    const r2 = answers(test.testId, "sub-00002", [{ questionId: "action-1", choice: "yes", text: null }]);
    const other = answers("ffffffffffffffff", "sub-00003", []);
    const m = mergeFiles(test.testId, { submissions: [], marks: {} }, [
      { name: "a.json", json: r1 },
      { name: "b.json", json: r2 },
      { name: "a-again.json", json: r1 },
      { name: "c.json", json: other },
      { name: "junk.json", json: { nope: true } },
    ]);
    expect(m.added).toBe(2);
    expect(m.duplicates).toBe(1);
    expect(m.rejected.map((r) => r.name)).toEqual(["c.json", "junk.json"]);

    const marks = { [markKey("sub-00001", "what")]: "correct" as const };
    const s = summarize(test.questions, m.submissions, marks);
    expect(s.readers).toBe(2);
    expect(s.doNot).toEqual({ correct: 1, incorrect: 1, unsure: 0, noAnswer: 0, total: 2 });
    const what = s.questions.find((x) => x.questionId === "what")!.counts;
    expect(what.correct).toBe(1);
    expect(what.no_answer).toBe(1);
  });

  it("merges an exported results file with its marks", () => {
    const r1 = answers(test.testId, "sub-00001", []);
    const results = {
      kind: "lastmile-readback-results",
      version: 1,
      testId: test.testId,
      storage: "x",
      exportedAt: "2026-12-13T00:00:00Z",
      test: test.spec,
      submissions: [r1],
      marks: { [markKey("sub-00001", "what")]: "unsure" },
      summary: {},
    };
    const m = mergeFiles(test.testId, { submissions: [], marks: {} }, [{ name: "r.json", json: results }]);
    expect(m.added).toBe(1);
    expect(m.marks[markKey("sub-00001", "what")]).toBe("unsure");
  });
});

describe("local storage", () => {
  it("round-trips and ignores corrupt data", () => {
    const mem = new Map<string, string>();
    const store = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    };
    expect(readSession(store)).toEqual(EMPTY_SESSION);
    const s = { ...EMPTY_SESSION, spec: specFor() };
    writeSession(store, s);
    expect(readSession(store)).toEqual(s);
    mem.set(SESSION_KEY, "{bad");
    expect(readSession(store)).toEqual(EMPTY_SESSION);
    writeSession(store, EMPTY_SESSION);
    expect(mem.has(SESSION_KEY)).toBe(false);
  });
});
