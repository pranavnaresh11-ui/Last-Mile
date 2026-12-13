/**
 * Zero-dependency client-side PDF 1.4 writer for multi-page Design Studio exports.
 * Each page is a JPEG data URL rendered from the Konva canvas (including the mandatory
 * UNOFFICIAL DRAFT footer notice and watermark whenever the design is not checked/approved),
 * embedded at exact print dimensions (72 pt/in from 96 px/in).
 */

export interface PdfPageInput {
  jpegDataUrl: string;
  widthPx: number;
  heightPx: number;
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function dataUrlToJpegBytes(dataUrl: string): Uint8Array {
  const idx = dataUrl.indexOf(",");
  return base64ToBytes(idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl);
}

const enc = new TextEncoder();

export function buildPdfFromJpegs(pages: PdfPageInput[]): Uint8Array {
  if (pages.length === 0) throw new Error("Cannot build an empty PDF.");

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let bytePos = 0;

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    bytePos += bytes.length;
  };
  const pushStr = (s: string) => pushBytes(enc.encode(s));

  pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");

  const startObj = (id: number) => {
    offsets[id] = bytePos;
    pushStr(`${id} 0 obj\n`);
  };
  const endObj = () => pushStr("\nendobj\n");

  // Object 1 = Catalog, Object 2 = Pages, per page i => Image (3 + 3*i), Content (4 + 3*i), Page (5 + 3*i)
  const pageIds = pages.map((_, i) => 5 + i * 3);

  startObj(1);
  pushStr("<< /Type /Catalog /Pages 2 0 R >>");
  endObj();

  startObj(2);
  pushStr(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`);
  endObj();

  pages.forEach((p, i) => {
    const imgId = 3 + i * 3;
    const contentId = 4 + i * 3;
    const pageId = 5 + i * 3;
    const jpeg = dataUrlToJpegBytes(p.jpegDataUrl);
    const wPt = Math.round(((p.widthPx * 72) / 96) * 100) / 100;
    const hPt = Math.round(((p.heightPx * 72) / 96) * 100) / 100;

    startObj(imgId);
    pushStr(
      `<< /Type /XObject /Subtype /Image /Width ${Math.round(p.widthPx)} /Height ${Math.round(p.heightPx)} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
    );
    pushBytes(jpeg);
    pushStr("\nendstream");
    endObj();

    const stream = `q ${wPt} 0 0 ${hPt} 0 0 cm /Im0 Do Q`;
    const streamBytes = enc.encode(stream);
    startObj(contentId);
    pushStr(`<< /Length ${streamBytes.length} >>\nstream\n`);
    pushBytes(streamBytes);
    pushStr("\nendstream");
    endObj();

    startObj(pageId);
    pushStr(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    );
    endObj();
  });

  const xrefPos = bytePos;
  const totalObjs = 2 + pages.length * 3;
  pushStr(`xref\n0 ${totalObjs + 1}\n0000000000 65535 f \n`);
  for (let id = 1; id <= totalObjs; id += 1) {
    pushStr(`${String(offsets[id] ?? 0).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`);

  const out = new Uint8Array(bytePos);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadDataUrl(filename: string, dataUrl: string): void {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  a.click();
}
