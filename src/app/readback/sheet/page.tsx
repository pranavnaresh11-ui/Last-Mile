import type { Metadata } from "next";
import { SheetEntry } from "@/features/readback/entries";

export const metadata: Metadata = { title: "Printable comprehension sheet · Last Mile", robots: { index: false } };

export default function ReadbackSheetPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight print:text-lg">Comprehension check: printable sheet</h1>
      <SheetEntry />
    </div>
  );
}
