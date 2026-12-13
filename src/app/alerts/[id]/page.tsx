import { redirect } from "next/navigation";
import { carryQuery, routes } from "@/lib/routes";

/** Old path. An alert's page is now its incident workspace (/incidents/[id]). */
export default async function LegacyAlert({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params;
  redirect(carryQuery(routes.incident(decodeURIComponent(id)), await searchParams));
}
