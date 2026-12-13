import type { Metadata } from "next";
import { PageBody } from "@/components/common/Page";
import { AlertsView } from "@/features/alerts/AlertsView";

export const metadata: Metadata = { title: "Incident Command" };

export default async function IncidentsPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const { mode } = await searchParams;
  return (
    <PageBody>
      <AlertsView mode={mode === "demo" ? "demo" : "live"} />
    </PageBody>
  );
}
