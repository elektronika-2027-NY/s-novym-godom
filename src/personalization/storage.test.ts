import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadMusicShuffle, loadMusicStyle, loadMusicTrack, saveMusicShuffle, saveMusicStyle, saveMusicTrack } from "./storage";

const store = new Map<string, string>();

beforeEach(() => {
  store.clear();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    },
  });
});

afterEach(() => {
  store.clear();
});

describe("music track persistence", () => {
  it("keeps the fourth track Бубенцы", () => {
    saveMusicTrack(3);
    expect(loadMusicTrack()).toBe(3);
  });

  it("keeps all 39 paired tracks", () => {
    for (let index = 0; index < 39; index++) {
      saveMusicTrack(index);
      expect(loadMusicTrack()).toBe(index);
    }
  });

  it("clamps unknown indexes onto the 39 available tracks", () => {
    saveMusicTrack(9);
    expect(loadMusicTrack()).toBe(9);
    saveMusicTrack(45);
    expect(loadMusicTrack()).toBe(38);
    saveMusicTrack(-2);
    expect(loadMusicTrack()).toBe(0);
  });
});

describe("music style persistence", () => {
  it("defaults to 8bit and remembers retro", () => {
    expect(loadMusicStyle()).toBe("8bit");
    saveMusicStyle("retro");
    expect(loadMusicStyle()).toBe("retro");
    saveMusicStyle("8bit");
    expect(loadMusicStyle()).toBe("8bit");
  });
});

describe("shuffle toggle persistence", () => {
  it("defaults to on and remembers the user's choice to switch it off", () => {
    expect(loadMusicShuffle()).toBe(true);
    expect(loadMusicTrack()).toBe(0);
    saveMusicShuffle(false);
    expect(store.get("ny_egg_music_shuffle")).toBe("0");
    expect(loadMusicShuffle()).toBe(false);
    saveMusicShuffle(true);
    expect(loadMusicShuffle()).toBe(true);
  });
});
