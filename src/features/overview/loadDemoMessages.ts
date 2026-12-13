import "server-only";
import fs from "node:fs";
import path from "node:path";
import { FormatSchema } from "@/contracts";
import { contentFor, loadPrecomputed } from "@/app/api/_shared/gate-service";
import { listLanguageInfos } from "@/core/languages";
import { summarizeCompose, type MessageSummary } from "./messages";

export interface DemoMessages {
  messages: MessageSummary[];
  /** Why nothing is shown, when nothing is. Null when the results loaded. */
  problem: string | null;
}

/**
 * The replay drafts the server holds for the Hurricane Ida warning, as summaries.
 *
 * Each one goes through loadPrecomputed, the same function /api/compose answers with in demo mode: the
 * rule checks are re-run on the stored text and the token is re-signed here, on the server. So "ready"
 * on the Overview means exactly what it means in the workspace: a server pass and a signed token.
 * Which languages and formats exist is read from the folder, never listed in code.
 */
export function loadDemoMessages(): DemoMessages {
  const dir = path.join(process.cwd(), "data", "demo", "compose");
  let files: string[];
  try {
    files = fs.readdirSync(dir);
  } catch {
    return { messages: [], problem: "The replay results could not be read on the server." };
  }
  const native = new Map(listLanguageInfos().map((l) => [l.code, l.nativeName]));
  const messages: MessageSummary[] = [];
  for (const file of files.sort()) {
    const m = file.match(/^([a-z]{2,3})-([a-z0-9]+)\.json$/);
    const format = FormatSchema.safeParse(m?.[2]);
    if (!m?.[1] || !format.success) continue;
    const lang = contentFor(m[1]);
    if (!lang) continue;
    try {
      const result = loadPrecomputed(m[1], format.data, lang.content, "demo");
      if (result) messages.push(summarizeCompose(result, { name: lang.languageName, nativeName: native.get(m[1]) ?? null }));
    } catch {
      // A result that cannot be loaded is left out; it is never replaced by a guess.
    }
  }
  return { messages, problem: messages.length === 0 ? "No replay results were found on the server." : null };
}
