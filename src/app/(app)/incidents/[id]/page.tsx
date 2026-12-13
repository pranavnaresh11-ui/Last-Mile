import type { Metadata } from "next";
import { Suspense } from "react";
import { resolveMode } from "@/features/alert/labels";
import { IncidentView } from "@/features/incident/IncidentView";
import { loadSupportBadges } from "@/features/support/loadSupport";

export const metadata: Metadata = { title: "Incident Command" };
export const dynamic = "force-dynamic";

export default async function IncidentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ mode?: string }>;
}) {
  const { id: raw } = await params;
  const { mode } = await searchParams;
  const id = decodeURIComponent(raw);
  return (
    <Suspense fallback={<div className="p-6 text-sm text-steel">Loading incident workspace...</div>}>
      <IncidentView id={id} mode={resolveMode(id, mode)} support={loadSupportBadges()} />
    </Suspense>
  );
}
