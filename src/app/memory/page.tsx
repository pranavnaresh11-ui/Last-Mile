import type { Metadata } from "next";
import { MemoryView } from "@/features/memory/MemoryView";

export const metadata: Metadata = { title: "Translation memory · Last Mile" };

export default function MemoryPage() {
  return <MemoryView />;
}
