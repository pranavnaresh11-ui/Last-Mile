import { EmptyState } from "@/components/common/EmptyState";

/** Temporary page body for routes whose task has not landed yet. No buttons, so nothing is dead. */
export function PageStub({ title, task, description }: { title: string; task: string; description: string }) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <EmptyState title="This page is being built">
        {description} (task {task})
      </EmptyState>
    </div>
  );
}
