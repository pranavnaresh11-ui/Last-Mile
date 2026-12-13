import type { Metadata } from "next";
import { PageBody } from "@/components/common/Page";
import { MemoryView } from "@/features/memory/MemoryView";

export const metadata: Metadata = { title: "Translation memory" };

export default function MemoryPage() {
  return (
    <PageBody>
      <MemoryView />
    </PageBody>
  );
}
