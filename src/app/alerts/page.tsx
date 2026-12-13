import type { Metadata } from "next";
import { AlertsView } from "@/features/alerts/AlertsView";

export const metadata: Metadata = { title: "Alerts · Last Mile" };

export default async function AlertsPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const { mode } = await searchParams;
  return <AlertsView mode={mode === "demo" ? "demo" : "live"} />;
}
