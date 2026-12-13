import type { MapOverlay } from "@/features/map/AlertMap";
import { formatCv, reliabilityExpression, reliabilityLegend, RELIABILITY_STYLE, type Reliability } from "./reliability";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Popup line for one unit when the uncertainty map is on. */
export function uncertaintyPopup(p: Record<string, unknown>): string {
  const r = p.reliability as Reliability | undefined;
  if (!r || !(r in RELIABILITY_STYLE)) return "";
  const est = Number(p.lepAllEstimate ?? 0);
  const moe = Number(p.lepAllMoe ?? 0);
  const cv = p.cv === null || p.cv === undefined ? null : Number(p.cv);
  return (
    `How sure the Census is: <strong>${esc(RELIABILITY_STYLE[r].short)}</strong><br/>` +
    `Whole tract: ${esc(Math.round(est).toLocaleString("en-US"))} ± ${esc(Math.round(moe).toLocaleString("en-US"))} people with potential language-access needs (CV ${esc(formatCv(cv))})<br/>`
  );
}

export const UNCERTAINTY_OVERLAY: MapOverlay = {
  fillColor: reliabilityExpression(),
  legendTitle: "How sure the Census is about each tract's count:",
  legend: reliabilityLegend(),
  popupExtra: uncertaintyPopup,
};
