import type { Metadata } from "next";
import { loadFccTemplates } from "@/core/fcc";
import { getGlossary, getLanguageConfig, getMustPreserve, listLanguageInfos } from "@/core/languages";
import { DrillView, type DrillSet } from "@/features/library/DrillView";
import { buildNegationDrills } from "@/features/library/drills";
import { NonFccDrillView } from "@/features/library/NonFccDrillView";
import { buildNonFccDrill } from "@/features/library/nonFccDrill";

export const metadata: Metadata = { title: "Keep the do not drill · Last Mile" };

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
            ? `The FCC has no official ${info.name} template, so there is no human translation in the repo to build a fair question from.${info.code === "bn" ? " A Bengali practice drill built from our sourced glossary is further down this page." : ""}`
            : `No ${info.name} template both says "do not" in English and loses a sourced negation marker when it is removed.`,
    };
  });
  // P5: practice drill for a language with no FCC template (Bengali first), built only from content/ files.
  const bn = listLanguageInfos().find((i) => i.code === "bn");
  const bnQuestions = bn ? buildNonFccDrill(getGlossary("bn"), getMustPreserve(), { seed: 1 }) : [];
  return (
    <div className="space-y-10">
      {bn ? (
        <p className="text-sm">
          <a href="#non-fcc-drill" className="text-lm-accent underline underline-offset-2 hover:no-underline">
            Jump to the {bn.name} practice drill (no FCC template; not native-reviewed)
          </a>
        </p>
      ) : null}
      <DrillView sets={sets} />
      {bn ? <NonFccDrillView set={{ code: bn.code, name: bn.name, nativeName: bn.nativeName, questions: bnQuestions }} /> : null}
    </div>
  );
}
