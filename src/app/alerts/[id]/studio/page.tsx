import { redirect } from "next/navigation";
import { carryQuery, routes } from "@/lib/routes";

/** Old path. The Translation Studio is now Translation & Verification (/translate/[id]). */
export default async function LegacyStudio({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params;
  redirect(carryQuery(routes.translate(decodeURIComponent(id)), await searchParams));
}
