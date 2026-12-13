import type { Metadata } from "next";
import { SettingsView } from "@/features/settings/SettingsView";
import { loadSettingsServerData } from "@/features/settings/loadServerData";
import { parseSection } from "@/features/settings/logic";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ section?: string | string[] }> }) {
  const { section } = await searchParams;
  const raw = Array.isArray(section) ? section[0] : section;
  return <SettingsView section={parseSection(raw)} server={loadSettingsServerData()} />;
}
