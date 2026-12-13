import type { Metadata } from "next";
import { ACS_LANGUAGE_MAP } from "@/core/geo/languageCodes";
import { CoverageView } from "@/features/coverage/CoverageView";
import { loadCoverage } from "@/features/coverage/loadCoverage";
import { uncoveredAcsLanguages } from "@/features/coverage/matrix";

export const metadata: Metadata = { title: "Coverage matrix · Last Mile" };
export const dynamic = "force-dynamic";

export default function CoveragePage() {
  const data = loadCoverage();
  return <CoverageView data={data} uncovered={uncoveredAcsLanguages(ACS_LANGUAGE_MAP, data.matrix)} />;
}
