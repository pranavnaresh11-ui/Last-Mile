import type { AlertFacts, Format, Glossary, LanguageConfig, MustPreserve } from "@/contracts";

export interface ContentBundle {
  language: LanguageConfig | null; // null if the language has no config yet
  glossary: Glossary | null;
  mustPreserve: MustPreserve | null;
}

export interface GateInput {
  candidateText: string;
  languageCode: string;
  format: Format;
  source: { text: string; facts: AlertFacts | null; alertTypeKey: string | null };
  alertId: string | null;
  alertVersion: string | null;
  runModelChecks: boolean;
  generatorModelId: string | null; // recorded only
}
