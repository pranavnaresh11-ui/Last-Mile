import { redirect } from "next/navigation";
import { carryQuery, routes } from "@/lib/routes";

/** Old path. "Break it" now lives under Analytics & Testing (/analytics/check). */
export default async function LegacyCheck({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  redirect(carryQuery(routes.breakIt(), await searchParams));
}
