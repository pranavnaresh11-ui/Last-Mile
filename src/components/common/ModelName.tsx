import { modelLabel } from "@/lib/client/modelLabel";

/** A model id shown by its friendly label, with the raw id in the tooltip. */
export function ModelName({ id, fallback = "none" }: { id: string | null | undefined; fallback?: string }) {
  const label = modelLabel(id);
  if (!label) return <>{fallback}</>;
  return <span title={id ?? undefined}>{label}</span>;
}
