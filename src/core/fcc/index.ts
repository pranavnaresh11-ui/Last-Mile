import fs from "node:fs";
import path from "node:path";
import type { FccTemplate } from "./fill";

/**
 * FCC multilingual WEA templates (B-004, spec 8.4). The loader reads the file system, so it is for
 * server code and scripts only; browser code imports the pure helpers from "@/core/fcc/fill".
 */
export { FCC_LANGUAGE_TO_CODE, fillTemplate, findTemplate, type FccSlot, type FccTemplate } from "./fill";

let cache: FccTemplate[] | null = null;

/** Reads data/fcc/templates.json (all 270 rows, including flagged ones; findTemplate skips flagged rows). */
export function loadFccTemplates(): FccTemplate[] {
  if (!cache) {
    const file = path.join(process.cwd(), "data", "fcc", "templates.json");
    cache = JSON.parse(fs.readFileSync(file, "utf8")) as FccTemplate[];
  }
  return cache;
}
