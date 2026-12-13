import type { Metadata } from "next";
import { DesignStudioView } from "@/features/design-studio/DesignStudioView";

export const metadata: Metadata = { title: "Design Studio" };

export default function DesignStudioPage() {
  return <DesignStudioView />;
}
