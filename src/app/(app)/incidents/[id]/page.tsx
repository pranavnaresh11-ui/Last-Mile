import type { Metadata } from "next";
import { PageBody } from "@/components/common/Page";
import { AlertView } from "@/features/alert/AlertView";
import { resolveMode } from "@/features/alert/labels";
import { loadSourceGuardData } from "@/features/sourceguard/loadSourceGuard";
import { loadSupportBadges } from "@/features/support/loadSupport";

export const metadata: Metadata = { title: "Incident" };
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
    <PageBody>
      <AlertView id={id} mode={resolveMode(id, mode)} support={loadSupportBadges()} sourceGuard={loadSourceGuardData()} />
    </PageBody>
  );
}
