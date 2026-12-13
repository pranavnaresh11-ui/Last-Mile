import { redirect } from "next/navigation";
import { carryQuery } from "@/lib/routes";

export const dynamic = "force-dynamic";

export default async function AnalyticsCheckRedirect({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  redirect(carryQuery("/translate/check", await searchParams));
}
