import type { Metadata } from "next";
import { PageBody } from "@/components/common/Page";
import { loadFccTemplates } from "@/core/fcc";
import { getLanguageConfig, listLanguageInfos } from "@/core/languages";
import { DrillView, type DrillSet } from "@/features/library/DrillView";
import { buildNegationDrills } from "@/features/library/drills";

export const metadata: Metadata = { title: "Keep the do not drill" };

export default function DrillsPage() {
  // Questions are built on the server from the FCC human translations and the sourced negation markers.
  const templates = loadFccTemplates();
  const sets: DrillSet[] = listLanguageInfos().map((info) => {
    const config = getLanguageConfig(info.code);
    const questions = config && info.fccTemplateLanguage ? buildNegationDrills(templates, config) : [];
    return {
      code: info.code,
      name: info.name,
      nativeName: info.nativeName,
      questions,
      unavailableReason:
        questions.length > 0
          ? null
          : !info.fccTemplateLanguage
            ? `The FCC has no official ${info.name} template, so there is no human translation in the repo to build a fair question from.`
            : `No ${info.name} template both says "do not" in English and loses a sourced negation marker when it is removed.`,
    };
  });
  return (
    <PageBody>
      <DrillView sets={sets} />
    </PageBody>
  );
}
