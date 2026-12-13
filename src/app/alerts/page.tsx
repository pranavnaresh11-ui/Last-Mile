import { redirect } from "next/navigation";
import { carryQuery, routes } from "@/lib/routes";

/** Old path. The alert list is now Incident Command (/incidents). */
export default async function LegacyAlerts({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  redirect(carryQuery(routes.incidents(), await searchParams));
}
