import type { Metadata } from "next";
import { AckView } from "@/features/ack/AckView";

export const metadata: Metadata = { title: "Acknowledgement link · Last Mile", robots: { index: false } };

export default async function AckPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AckView id={decodeURIComponent(id).toLowerCase()} />;
}
