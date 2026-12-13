import type { Metadata } from "next";
import { CoordinatorEntry } from "@/features/readback/entries";

export const metadata: Metadata = { title: "Native reader check · Last Mile" };

export default function ReadbackPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Native reader check</h1>
        <p className="text-sm text-muted-foreground">
          Automated checks can miss what a real reader takes away. Build a short comprehension test from the original
          alert&apos;s facts, give it to people who read the language, and see whether every “do not” still reads as
          do not. Nothing is stored on a server.
        </p>
      </header>
      <CoordinatorEntry />
    </div>
  );
}
