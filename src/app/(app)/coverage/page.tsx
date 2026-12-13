import type { Metadata } from "next";
import { PageBody } from "@/components/common/Page";
import { ACS_LANGUAGE_MAP } from "@/core/geo/languageCodes";
import { CoverageView } from "@/features/coverage/CoverageView";
import { loadCoverage } from "@/features/coverage/loadCoverage";
import { uncoveredAcsLanguages } from "@/features/coverage/matrix";

export const metadata: Metadata = { title: "Coverage matrix" };
export const dynamic = "force-dynamic";

export default function CoveragePage() {
  const data = loadCoverage();
  return (
    <PageBody>
      <CoverageView data={data} uncovered={uncoveredAcsLanguages(ACS_LANGUAGE_MAP, data.matrix)} />
    </PageBody>
  );
}
