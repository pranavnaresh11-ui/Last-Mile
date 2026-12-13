import { describe, expect, it } from "vitest";
import { pickVoice, type VoiceLike } from "@/features/studio/voices";

const v = (lang: string, name: string, localService = true): VoiceLike => ({ lang, name, localService });

describe("pickVoice (B-018)", () => {
  const voices = [v("en-US", "Samantha"), v("vi-VN", "Linh"), v("bn-IN", "Bangla India", false), v("bn_IN", "Bangla local")];
  it("prefers the exact tag", () => {
    expect(pickVoice(voices, "vi-VN")?.name).toBe("Linh");
  });
  it("falls back to the same primary language, on-device first, and accepts underscore tags", () => {
    expect(pickVoice(voices, "bn-BD")?.name).toBe("Bangla local");
  });
  it("returns null when no voice exists or no tag is configured", () => {
    expect(pickVoice([v("en-US", "Samantha")], "bn-BD")).toBeNull();
    expect(pickVoice(voices, null)).toBeNull();
    expect(pickVoice([], "vi-VN")).toBeNull();
  });
  it("does not match a different language that merely shares letters", () => {
    expect(pickVoice([v("bnt", "x")], "bn-BD")).toBeNull();
  });
});
