import type { Metadata } from "next";
import { PageBody } from "@/components/common/Page";
import { ReportView } from "@/features/report/ReportView";

export const metadata: Metadata = { title: "After-action report" };

export default function AfterActionReportPage() {
  return (
    <PageBody>
      <ReportView />
    </PageBody>
  );
}
