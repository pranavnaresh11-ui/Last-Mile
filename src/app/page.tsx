import { redirect } from "next/navigation";
import { carryQuery, routes } from "@/lib/routes";

/** "/" opens the application on the Overview. */
export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  redirect(carryQuery(routes.overview(), await searchParams));
}
