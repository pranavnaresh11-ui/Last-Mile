import type { Geometry, ImpactResult, LanguageEstimate } from "@/contracts";
import { fillTemplate } from "@/core/fcc/fill";
import { PREPARE_GAP_THRESHOLD } from "./config";

export type Vertex = [number, number];

const same = (a: Vertex, b: Vertex) => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9;

/** Adds a clicked point, ignoring an exact repeat of the last one (the second click of a double-click). */
export function addVertex(vs: Vertex[], v: Vertex): Vertex[] {
  const last = vs.at(-1);
  return last && same(last, v) ? vs : [...vs, v];
}

/** Closed GeoJSON polygon from at least 3 distinct vertices; null otherwise. */
export function closePolygon(vs: Vertex[]): Geometry | null {
  const distinct = vs.filter((v, i) => vs.findIndex((w) => same(v, w)) === i);
  if (distinct.length < 3) return null;
  const ring = [...distinct, distinct[0]!];
  return { type: "Polygon", coordinates: [ring] } as Geometry;
}

/** The largest language with no FCC template and no phone-alert coverage (individual languages and Census groups alike). */
export function topNoTemplateLanguage(impact: Pick<ImpactResult, "languages">): LanguageEstimate | null {
  const gap = impact.languages.filter((l) => !l.fccTemplateLanguage && !l.coveredByCurrentPhoneAlerts);
  return gap.reduce<LanguageEstimate | null>((best, l) => (best === null || l.estimate.estimate > best.estimate.estimate ? l : best), null);
}

/** Spec 16.10 gap flag text, or null under the threshold. */
export function gapFlag(impact: Pick<ImpactResult, "languages">, threshold = PREPARE_GAP_THRESHOLD): string | null {
  const top = topNoTemplateLanguage(impact);
  if (!top || top.estimate.estimate <= threshold) return null;
  return `Language gap: ${top.name} speakers have no FCC template. Prepare checked messages for this area before the next storm.`;
}

/** English FCC template with LOCATION "Drawn area" (spec 16.10). Other slots stay visible as placeholders; [URL] is removed. */
export function sampleWarningText(englishTemplate: string): string {
  return fillTemplate(englishTemplate, { LOCATION: "Drawn area" });
}

/** True when bracketed FCC placeholders are still in the text. */
export const hasPlaceholders = (text: string) => /\[\s*(SENDING AGENCY|LOCATION|TIME|URL)\s*\]/.test(text);
