import { redirect } from "next/navigation";
import { carryQuery, routes } from "@/lib/routes";

/** Old path. The flyer studio for an alert now lives under Translation & Verification (/translate/[id]/flyer). */
export default async function LegacyFlyer({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params;
  redirect(carryQuery(routes.flyer(decodeURIComponent(id)), await searchParams));
}
