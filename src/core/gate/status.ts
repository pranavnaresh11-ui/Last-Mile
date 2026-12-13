// Status decision (BUILD_SPEC 11.5) and the text hash. Pure and isomorphic.
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import type { BlockReason, CheckResult, GateStatus } from "@/contracts";

const WARN_NEEDS_HUMAN = new Set(["script", "times"]);

function decide(checks: CheckResult[], requireModel: boolean): GateStatus {
  if (checks.some((c) => c.id === "source_has_instruction" && c.status === "fail")) return "needs_human";
  if (checks.some((c) => c.status === "fail")) return "failed";
  if (requireModel) {
    const model = checks.filter((c) => c.layer === "model");
    // No model checks at all means only rules ran: never "passed_automated" (must-fail case 8).
    if (model.length === 0 || model.some((c) => c.status === "skip")) return "needs_human";
  }
  if (checks.some((c) => c.status === "warn" && WARN_NEEDS_HUMAN.has(c.id))) return "needs_human";
  return "passed_automated";
}

export function decideStatus(checks: CheckResult[]): GateStatus {
  return decide(checks, true);
}

/** R-B-13c: the checks behind a non-passed status, with the same rules as decideStatus. [] when it passes. */
export function blockedBy(checks: CheckResult[]): BlockReason[] {
  const out: BlockReason[] = [];
  for (const c of checks) {
    if (c.id === "source_has_instruction" && c.status === "fail") out.push({ checkId: c.id, code: "source_has_instruction" });
    else if (c.status === "fail") out.push({ checkId: c.id, code: "check_failed" });
    else if (c.layer === "model" && c.status === "skip") out.push({ checkId: c.id, code: "model_check_not_run" });
    else if (c.status === "warn" && WARN_NEEDS_HUMAN.has(c.id)) out.push({ checkId: c.id, code: "needs_human_warning" });
  }
  if (!checks.some((c) => c.layer === "model")) out.push({ checkId: null, code: "model_check_not_run" });
  return out;
}

/** Same decision on source and rule checks only, treating "no model checks" as acceptable. Ablation metric only; never shown as the real status. */
export function rulesOnlyStatus(checks: CheckResult[]): GateStatus {
  return decide(
    checks.filter((c) => c.layer === "source" || c.layer === "rule"),
    false,
  );
}

/** sha256 hex of the NFC-normalized text (the browser computes the same hash). */
export function hashText(text: string): string {
  return bytesToHex(sha256(utf8ToBytes(text.normalize("NFC"))));
}
