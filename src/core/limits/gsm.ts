// GSM 03.38 (3GPP TS 23.038) default alphabet and its extension table.
// Isomorphic and pure: imported by the browser (Studio) and the server (gate).

/** Basic character set: each counts as 1 septet. */
const GSM7_BASIC =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?" +
  "¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";

/** Extension table (reached through ESC): each counts as 2 septets. */
const GSM7_EXTENSION = "\f^{}\\[~]|€";

const BASIC_SET = new Set(Array.from(GSM7_BASIC));
const EXTENSION_SET = new Set(Array.from(GSM7_EXTENSION));

/** Septet cost of one code point in GSM-7, or null if it is not representable. */
export function gsm7Cost(char: string): 1 | 2 | null {
  if (BASIC_SET.has(char)) return 1;
  if (EXTENSION_SET.has(char)) return 2;
  return null;
}
