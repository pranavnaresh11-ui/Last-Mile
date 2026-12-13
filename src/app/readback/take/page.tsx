import type { Metadata } from "next";
import { ReaderEntry } from "@/features/readback/entries";

export const metadata: Metadata = { title: "Comprehension check · Last Mile", robots: { index: false } };

export default function ReadbackTakePage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Comprehension check</h1>
      <ReaderEntry />
    </div>
  );
}
