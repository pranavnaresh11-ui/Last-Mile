import type { Metadata } from "next";
import { PageBody } from "@/components/common/Page";
import { notFound } from "next/navigation";
import { AlertTypeCoverageView } from "@/features/coverage/AlertTypeCoverageView";
import { loadCoverage } from "@/features/coverage/loadCoverage";

export const metadata: Metadata = { title: "Alert type coverage" };
export const dynamic = "force-dynamic";

export default async function AlertTypeCoveragePage({ params }: { params: Promise<{ alertType: string }> }) {
  const { alertType } = await params;
  const data = loadCoverage();
  if (!data.matrix.alertTypes.some((a) => a.alertTypeKey === alertType)) notFound();
  return (
    <PageBody>
      <AlertTypeCoverageView data={data} alertTypeKey={alertType} />
    </PageBody>
  );
}
