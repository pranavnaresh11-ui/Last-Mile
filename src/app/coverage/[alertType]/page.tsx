import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AlertTypeCoverageView } from "@/features/coverage/AlertTypeCoverageView";
import { loadCoverage } from "@/features/coverage/loadCoverage";

export const metadata: Metadata = { title: "Alert type coverage · Last Mile" };
export const dynamic = "force-dynamic";

export default async function AlertTypeCoveragePage({ params }: { params: Promise<{ alertType: string }> }) {
  const { alertType } = await params;
  const data = loadCoverage();
  if (!data.matrix.alertTypes.some((a) => a.alertTypeKey === alertType)) notFound();
  return <AlertTypeCoverageView data={data} alertTypeKey={alertType} />;
}
