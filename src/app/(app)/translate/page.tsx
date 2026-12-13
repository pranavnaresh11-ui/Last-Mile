import type { Metadata } from "next";
import { TranslateIndex } from "@/features/translate/TranslateIndex";

export const metadata: Metadata = { title: "Translation & Verification" };

/** Index of SCREEN 4: pick a language and format. The workspace is /translate/[id]; /translate/check checks any text. */
export default function TranslateIndexPage() {
  return <TranslateIndex />;
}
