import { describe, expect, it } from "vitest";
import { dataUrlToBytes, imagesToPdf } from "@/lib/client/pdf";

// The smallest thing that looks like a JPEG to the writer: SOI marker, a few bytes, EOI marker.
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]);
const text = (b: Uint8Array) => Array.from(b, (c) => String.fromCharCode(c)).join("");

describe("imagesToPdf", () => {
  it("writes a PDF whose cross-reference table points at every object", () => {
    const pdf = imagesToPdf([{ jpeg, widthPx: 960, heightPx: 480 }, { jpeg, widthPx: 100, heightPx: 200, widthPt: 612, heightPt: 792 }], { title: "Flyer (draft)" });
    const s = text(pdf);
    expect(s.startsWith("%PDF-1.4\n")).toBe(true);
    expect(s.endsWith("%%EOF\n")).toBe(true);
    expect(s).toContain("/Count 2");
    expect(s).toContain("/MediaBox [0 0 720 360]"); // 960 x 480 px at 96 dpi
    expect(s).toContain("/MediaBox [0 0 612 792]");
    expect(s).toContain("/Title (Flyer \\(draft\\))");
    expect(s).toContain("/Filter /DCTDecode");

    const xrefAt = Number(/startxref\n(\d+)\n%%EOF/.exec(s)?.[1]);
    expect(s.slice(xrefAt, xrefAt + 4)).toBe("xref");
    const entries = [...s.slice(xrefAt).matchAll(/(\d{10}) 00000 n /g)].map((m) => Number(m[1]));
    expect(entries).toHaveLength(9); // catalog, pages, info, 2 x (page, image, content)
    entries.forEach((offset, i) => expect(s.slice(offset, offset + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`));
  });

  it("keeps the image bytes intact and declares their exact length", () => {
    const pdf = imagesToPdf([{ jpeg, widthPx: 10, heightPx: 10 }]);
    const s = text(pdf);
    expect(s).toContain(`/Length ${jpeg.length} >>\nstream\n`);
    const at = s.indexOf("stream\n") + "stream\n".length;
    expect(Array.from(pdf.slice(at, at + jpeg.length))).toEqual(Array.from(jpeg));
  });

  it("refuses empty input, non-JPEG bytes and impossible sizes", () => {
    expect(() => imagesToPdf([])).toThrow(/at least one page/);
    expect(() => imagesToPdf([{ jpeg: new Uint8Array([0x89, 0x50, 0x4e, 0x47]), widthPx: 10, heightPx: 10 }])).toThrow(/JPEG/);
    expect(() => imagesToPdf([{ jpeg, widthPx: 0, heightPx: 10 }])).toThrow(/positive/);
  });
});

describe("dataUrlToBytes", () => {
  it("decodes a base64 data URL", () => {
    expect(Array.from(dataUrlToBytes(`data:image/jpeg;base64,${btoa(text(jpeg))}`))).toEqual(Array.from(jpeg));
  });
  it("refuses anything else", () => {
    expect(() => dataUrlToBytes("https://example.org/a.jpg")).toThrow();
    expect(() => dataUrlToBytes("data:text/plain,hello")).toThrow();
  });
});
