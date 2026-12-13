import "server-only";
import fs from "node:fs";
import path from "node:path";
import { caseFileCode, parseHarnessCases, type HarnessCaseRow } from "./cases";

/**
 * Every data/harness/cases-<lang>.json in the repo (written only by a live harness run, spec 15.4).
 * Files that do not parse are reported by name instead of being guessed at.
 */
export function loadAllHarnessCases(): { byLanguage: Record<string, HarnessCaseRow[]>; unreadable: string[] } {
  const dir = path.join(process.cwd(), "data", "harness");
  const byLanguage: Record<string, HarnessCaseRow[]> = {};
  const unreadable: string[] = [];
  let names: string[] = [];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return { byLanguage, unreadable };
  }
  for (const name of names.sort()) {
    const code = caseFileCode(name);
    if (!code) continue;
    let text: string;
    try {
      text = fs.readFileSync(path.join(dir, name), "utf8");
    } catch {
      unreadable.push(`data/harness/${name}`);
      continue;
    }
    const rows = parseHarnessCases(text);
    if (rows) byLanguage[code] = rows;
    else unreadable.push(`data/harness/${name}`);
  }
  return { byLanguage, unreadable };
}
