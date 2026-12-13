import type { AlertFacts, Format, Glossary, LanguageConfig, MustPreserve } from "@/contracts";
import type { LlmClient } from "@/core/llm/client";
import type { AreaCounties } from "./counties";

export interface ContentBundle {
  language: LanguageConfig | null; // null if the language has no config yet
  glossary: Glossary | null;
  mustPreserve: MustPreserve | null;
}

export interface GateInput {
  candidateText: string;
  languageCode: string;
  format: Format;
  source: {
    text: string;
    facts: AlertFacts | null;
    alertTypeKey: string | null;
    /** Model id that extracted `facts` (recorded as modelIds.extractor). */
    factsModelId?: string | null;
    /** The alert's own county list (areaDesc) for the "Places kept" county rule; absent = place names only. */
    area?: AreaCounties | null;
  };
  alertId: string | null;
  alertVersion: string | null;
  runModelChecks: boolean;
  generatorModelId: string | null; // recorded only
}

export interface GateDeps {
  llm: LlmClient | null; // null = model checks skipped
  content: ContentBundle;
  now: () => Date;
  /** Caller IP for the per-IP model-call limit; null for scripts. */
  clientKey?: string | null;
  /** Display name when the language has no content config yet. */
  languageName?: string;
}
