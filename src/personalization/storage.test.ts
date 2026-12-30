import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadMusicTrack, saveMusicTrack } from "./storage";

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

  it("keeps all seven tracks, including the three new ones", () => {
    for (let index = 0; index < 7; index++) {
      saveMusicTrack(index);
      expect(loadMusicTrack()).toBe(index);
    }
  });

  it("clamps unknown indexes onto the seven available tracks", () => {
    saveMusicTrack(9);
    expect(loadMusicTrack()).toBe(6);
    saveMusicTrack(-2);
    expect(loadMusicTrack()).toBe(0);
  });
});
