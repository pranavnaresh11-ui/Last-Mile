import type { Metadata } from "next";
import { ReportView } from "@/features/report/ReportView";

export const metadata: Metadata = { title: "After-action report · Last Mile" };

export default function AfterActionReportPage() {
  return <ReportView />;
}
