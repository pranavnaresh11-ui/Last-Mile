import type { Metadata } from "next";
import { PageBody } from "@/components/common/Page";
import { ReviewView } from "@/features/review/ReviewView";

export const metadata: Metadata = { title: "Multi-agency review" };

export default function ReviewPage() {
  return (
    <PageBody>
      <ReviewView />
    </PageBody>
  );
}
