import { describe, expect, it } from "vitest";
import { AUDIO_MODES, musicOn, nextAudioMode, sfxOn, type AudioMode } from "./piezo";
import { loadAudioMode, saveAudioMode } from "../personalization/storage";

describe("SOUND button audio modes", () => {
  it("cycles all → sfx → off → all", () => {
    const seen: AudioMode[] = [];
    let mode: AudioMode = "all";
    for (let i = 0; i < 3; i += 1) {
      seen.push(mode);
      mode = nextAudioMode(mode);
    }
    expect(seen).toEqual(["all", "sfx", "off"]);
    expect(mode).toBe("all");
    expect(AUDIO_MODES).toHaveLength(3);
  });

  it("enables music and effects per mode", () => {
    expect(AUDIO_MODES.map(musicOn)).toEqual([true, false, false]);
    expect(AUDIO_MODES.map(sfxOn)).toEqual([true, true, false]);
  });

  it("persists the mode and falls back to all for unknown values", () => {
    const store = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    };
    expect(loadAudioMode()).toBe("all");
    saveAudioMode("sfx");
    expect(store.get("ny_egg_audio_mode")).toBe("sfx");
    expect(loadAudioMode()).toBe("sfx");
    saveAudioMode("off");
    expect(loadAudioMode()).toBe("off");
    store.set("ny_egg_audio_mode", "music");
    expect(loadAudioMode()).toBe("all");
    store.set("ny_egg_audio_mode", "bogus");
    expect(loadAudioMode()).toBe("all");
  });
});
