"use client";

import { useState, useSyncExternalStore } from "react";
import { Square, Volume2 } from "lucide-react";
import { LimitationNote } from "@/components/common/LimitationNote";
import { pickVoice } from "./voices";

/**
 * B-018: read the radio script aloud with the browser's own speechSynthesis. Never fakes audio and never sends
 * the text to a server for speech. If the device has no voice for the language, it says so.
 */
const NO_VOICES: SpeechSynthesisVoice[] = [];
let voiceCache: SpeechSynthesisVoice[] = NO_VOICES;

function subscribeVoices(onChange: () => void) {
  const synth = window.speechSynthesis;
  const refresh = () => {
    voiceCache = synth.getVoices();
    onChange();
  };
  refresh();
  synth.addEventListener("voiceschanged", refresh);
  return () => {
    synth.removeEventListener("voiceschanged", refresh);
    synth.cancel();
  };
}
const noop = () => () => {};

export function ReadAloud({ text, ttsLang, languageName }: { text: string; ttsLang: string | null; languageName: string }) {
  // null on the server (unknown), then whether this browser has speechSynthesis at all.
  const supported = useSyncExternalStore(noop, () => "speechSynthesis" in window, () => null);
  const voices = useSyncExternalStore(supported ? subscribeVoices : noop, () => (supported ? voiceCache : NO_VOICES), () => NO_VOICES);
  const [speaking, setSpeaking] = useState(false);

  if (supported === null) return null;
  if (!supported) return <LimitationNote>Your browser cannot read text aloud.</LimitationNote>;
  const voice = pickVoice(voices, ttsLang);
  if (!voice) return <LimitationNote>Your browser has no voice for {languageName}.</LimitationNote>;

  const play = () => {
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    setSpeaking(true);
    synth.speak(u);
  };
  const stop = () => {
    window.speechSynthesis.cancel();
    setSpeaking(false);
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      {speaking ? (
        <button type="button" onClick={stop} className="inline-flex h-8 items-center gap-2 rounded-md border border-border px-3 text-sm hover:bg-accent">
          <Square aria-hidden className="size-4" /> Stop
        </button>
      ) : (
        <button
          type="button"
          onClick={play}
          disabled={!text.trim()}
          className="inline-flex h-8 items-center gap-2 rounded-md border border-border px-3 text-sm hover:bg-accent disabled:opacity-50"
        >
          <Volume2 aria-hidden className="size-4" /> Read the script aloud
        </button>
      )}
      <span className="text-xs text-muted-foreground">
        Voice: {voice.name} ({voice.lang}). Read by your browser{voice.localService ? " on this device" : ""}; Last Mile sends nothing for speech.
      </span>
    </div>
  );
}
