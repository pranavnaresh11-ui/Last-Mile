/**
 * Minimal PDF writer: one JPEG image per page, each page sized to its image. Enough to turn a canvas
 * export (canvas.toDataURL("image/jpeg")) into a printable PDF without adding a PDF dependency.
 *
 * Pure: bytes in, bytes out. No DOM, no fetch. Text is not embedded (pages are images), so always offer
 * the plain-text export next to it for screen readers and copy and paste.
 */
export interface PdfImagePage {
  /** Baseline JPEG bytes (not PNG). */
  jpeg: Uint8Array;
  /** Pixel size of the image. */
  widthPx: number;
  heightPx: number;
  /** Page size in PDF points (1/72 inch). Defaults to the pixel size at 96 dpi. */
  widthPt?: number;
  heightPt?: number;
  /** Set for grayscale JPEGs. Default is RGB. */
  grayscale?: boolean;
}

const enc = new TextEncoder();

function num(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

/** Escapes a PDF literal string and keeps it ASCII (other characters become "?"). */
function pdfString(s: string): string {
  return `(${s.replace(/[^\x20-\x7e]/g, "?").replace(/([\\()])/g, "\\$1")})`;
}

export function imagesToPdf(pages: PdfImagePage[], info: { title?: string } = {}): Uint8Array {
  if (pages.length === 0) throw new Error("imagesToPdf needs at least one page");
  for (const p of pages) {
    if (!(p.widthPx > 0 && p.heightPx > 0)) throw new Error("page image size must be positive");
    if (!(p.jpeg[0] === 0xff && p.jpeg[1] === 0xd8)) throw new Error("page image must be a JPEG");
  }

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (data: string | Uint8Array) => {
    const bytes = typeof data === "string" ? enc.encode(data) : data;
    chunks.push(bytes);
    length += bytes.length;
  };
  const begin = (id: number) => {
    offsets[id] = length;
    push(`${id} 0 obj\n`);
  };

  // Object ids: 1 catalog, 2 page tree, 3 info, then three per page (page, image, content stream).
  const pageId = (i: number) => 4 + i * 3;
  push("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n");

  begin(1);
  push("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  begin(2);
  push(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${pageId(i)} 0 R`).join(" ")}] >>\nendobj\n`);
  begin(3);
  push(`<< /Producer ${pdfString("Last Mile")}${info.title ? ` /Title ${pdfString(info.title)}` : ""} >>\nendobj\n`);

  pages.forEach((p, i) => {
    const w = p.widthPt ?? (p.widthPx * 72) / 96;
    const h = p.heightPt ?? (p.heightPx * 72) / 96;
    const id = pageId(i);
    begin(id);
    push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(w)} ${num(h)}] /Resources << /XObject << /Im0 ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>\nendobj\n`);
    begin(id + 1);
    push(`<< /Type /XObject /Subtype /Image /Width ${p.widthPx} /Height ${p.heightPx} /ColorSpace ${p.grayscale ? "/DeviceGray" : "/DeviceRGB"} /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`);
    push(p.jpeg);
    push("\nendstream\nendobj\n");
    const content = `q ${num(w)} 0 0 ${num(h)} 0 0 cm /Im0 Do Q`;
    begin(id + 2);
    push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`);
  });

  const count = 3 + pages.length * 3;
  const xref = length;
  push(`xref\n0 ${count + 1}\n0000000000 65535 f \n`);
  for (let id = 1; id <= count; id++) push(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
  push(`trailer\n<< /Size ${count + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

/** Decodes a "data:image/jpeg;base64,..." URL (what canvas.toDataURL returns) into bytes. */
export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(",");
  if (!dataUrl.startsWith("data:") || comma < 0 || !dataUrl.slice(0, comma).endsWith(";base64")) throw new Error("expected a base64 data URL");
  const bin = atob(dataUrl.slice(comma + 1));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
