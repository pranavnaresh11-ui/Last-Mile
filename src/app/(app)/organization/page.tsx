import type { Metadata } from "next";
import { OrganizationView } from "@/features/organization/OrganizationView";
import { parseOrgTab } from "@/features/organization/logic";

export const metadata: Metadata = { title: "Organization" };
export const dynamic = "force-dynamic";

export default async function OrganizationPage({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const { tab } = await searchParams;
  const raw = Array.isArray(tab) ? tab[0] : tab;
  return <OrganizationView tab={parseOrgTab(raw)} />;
}
