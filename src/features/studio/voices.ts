/** Minimal shape of a SpeechSynthesisVoice (kept structural so it can be tested without a browser). */
export interface VoiceLike {
  lang: string;
  name: string;
  localService?: boolean;
  default?: boolean;
}

const norm = (tag: string) => tag.replace(/_/g, "-").toLowerCase();

/**
 * Voice for a BCP-47 tag (spec B-018 `ttsLang`): exact tag first (bn-BD), then any voice for the same primary
 * language (bn-IN for bn-BD). Within a tier, on-device voices win (no text leaves the device). Null = no voice.
 */
export function pickVoice<V extends VoiceLike>(voices: readonly V[], ttsLang: string | null): V | null {
  if (!ttsLang) return null;
  const want = norm(ttsLang);
  const primary = want.split("-")[0]!;
  const rank = (v: V) => (v.localService ? 0 : 1);
  const exact = voices.filter((v) => norm(v.lang) === want).sort((a, b) => rank(a) - rank(b));
  if (exact[0]) return exact[0];
  const same = voices.filter((v) => norm(v.lang).split("-")[0] === primary).sort((a, b) => rank(a) - rank(b));
  return same[0] ?? null;
}
