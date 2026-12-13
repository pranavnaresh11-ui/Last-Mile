import type { Metadata } from "next";
import { PageBody } from "@/components/common/Page";
import fs from "node:fs";
import path from "node:path";
import { loadFccTemplates } from "@/core/fcc";
import { listLanguageInfos } from "@/core/languages";
import { LibraryView } from "@/features/library/LibraryView";
import { toLibraryEntries } from "@/features/library/logic";

export const metadata: Metadata = { title: "Preparedness library" };

function fccSource(): { sourceUrl: string; retrievedAt: string } {
  const fallback = { sourceUrl: "https://www.fcc.gov/", retrievedAt: "unknown date" };
  try {
    const s = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "fcc", "summary.json"), "utf8")) as Partial<typeof fallback>;
    return { sourceUrl: s.sourceUrl ?? fallback.sourceUrl, retrievedAt: s.retrievedAt ?? fallback.retrievedAt };
  } catch {
    return fallback;
  }
}

export default function PreparednessLibraryPage() {
  // FCC templates and the list of languages Last Mile can check are read on the server.
  const entries = toLibraryEntries(loadFccTemplates());
  const supported = listLanguageInfos().map((l) => ({ code: l.code, name: l.name }));
  return (
    <PageBody>
      <LibraryView entries={entries} supported={supported} {...fccSource()} />
    </PageBody>
  );
}
