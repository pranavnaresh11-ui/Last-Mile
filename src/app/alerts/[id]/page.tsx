import type { Metadata } from "next";
import { AlertView } from "@/features/alert/AlertView";
import { resolveMode } from "@/features/alert/labels";

export const metadata: Metadata = { title: "Alert · Last Mile" };

export default async function AlertPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ mode?: string }>;
}) {
  const { id: raw } = await params;
  const { mode } = await searchParams;
  const id = decodeURIComponent(raw);
  return <AlertView id={id} mode={resolveMode(id, mode)} />;
}
