import { describe, expect, it } from "vitest";
import { AUDIO_MODES, musicOn, nextAudioMode, sfxOn, type AudioMode } from "./piezo";
import { nextMusicVolume } from "./piezo";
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

describe("music volume ping-pong", () => {
  it("steps down from 100 to 0 by 25% and back up to 100", () => {
    let percent = 100;
    let direction: -1 | 1 = -1;
    const seen: number[] = [percent];
    for (let i = 0; i < 9; i += 1) {
      const next = nextMusicVolume(percent, direction);
      percent = next.percent;
      direction = next.direction;
      seen.push(percent);
    }
    expect(seen).toEqual([100, 75, 50, 25, 0, 25, 50, 75, 100, 75]);
  });
});
