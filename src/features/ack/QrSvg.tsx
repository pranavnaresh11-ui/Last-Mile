import { useMemo } from "react";
import { encodeText } from "./qr";

/** Black-on-white QR code (with the 4-module quiet zone) so it scans in dark mode and on paper. */
export function QrSvg({ text, label, className }: { text: string; label: string; className?: string }) {
  const qr = useMemo(() => encodeText(text), [text]);
  if (!qr) return null;
  const quiet = 4;
  const dim = qr.size + quiet * 2;
  let d = "";
  qr.modules.forEach((row, y) => row.forEach((dark, x) => (dark ? (d += `M${x + quiet} ${y + quiet}h1v1h-1z`) : null)));
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${dim} ${dim}`} className={className} shapeRendering="crispEdges" data-qr-version={qr.version}>
      <rect width={dim} height={dim} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  );
}
