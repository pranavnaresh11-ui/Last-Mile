import { redirect } from "next/navigation";
import { carryQuery, routes } from "@/lib/routes";

/** Old path. Checking any pasted translation is now a mode of Translation & Verification (/translate/check). */
export default async function LegacyCheck({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  redirect(carryQuery(routes.check(), await searchParams));
}
