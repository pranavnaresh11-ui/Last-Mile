import type { Metadata } from "next";
import { ReviewView } from "@/features/review/ReviewView";

export const metadata: Metadata = { title: "Multi-agency review · Last Mile" };

export default function ReviewPage() {
  return <ReviewView />;
}
