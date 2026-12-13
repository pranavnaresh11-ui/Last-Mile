import { redirect } from "next/navigation";
import { carryQuery, routes } from "@/lib/routes";

/** Old path. The Honesty Center now lives under Analytics & Testing (/analytics). */
export default async function LegacyHonesty({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  redirect(carryQuery(routes.analytics(), await searchParams));
}
