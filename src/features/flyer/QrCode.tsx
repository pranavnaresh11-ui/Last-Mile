import { useMemo } from "react";
import { encodeQr, qrPath } from "./qr";

/** A QR code as inline SVG (black on white, 4-module quiet zone). Returns null if the value cannot be encoded. */
export function QrCode({ value, label, className }: { value: string; label: string; className?: string }) {
  const code = useMemo(() => {
    try {
      return encodeQr(value, "M");
    } catch {
      return null;
    }
  }, [value]);
  if (!code) return null;
  const n = code.size + 8;
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${n} ${n}`} shapeRendering="crispEdges" className={className} data-testid="flyer-qr">
      <rect width={n} height={n} fill="#fff" />
      <path d={qrPath(code)} fill="#000" />
    </svg>
  );
}
