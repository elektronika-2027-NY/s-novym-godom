declare const BONUS_SCENE_SOURCE: string;
import { describe, expect, it } from "vitest";
import { STRINGS } from "../i18n";
import { BONUS_CHIP_SONGS, bonusSongIndex, chipSongDuration } from "../audio/piezo";

describe("bonus cartoons and chiptunes", () => {
  it("defines 9 distinct cartoons and maps 100..900 to them, with the finale on every 1000", () => {
    const src = BONUS_SCENE_SOURCE;
    const block = src.slice(src.indexOf("export const BONUS_THEMES"), src.indexOf("] as const;"));
    const titles = [...block.matchAll(/title: "([^"]+)"/g)].map((m) => m[1]);
    expect(titles).toHaveLength(9);
    expect(new Set(titles).size).toBe(9);
    expect(titles).toEqual([...STRINGS.ru.bonusThemes]);
    expect(src).toContain("export function bonusThemeIndex");
    expect(src).toContain("milestone % 1000 === 0");
  });

  it("has 10 distinct 8-bit songs of about 3.6-4.2 s, one per cartoon plus the finale", () => {
    expect(BONUS_CHIP_SONGS).toHaveLength(10);
    expect(new Set(BONUS_CHIP_SONGS.map((s) => s.name)).size).toBe(10);
    expect(new Set(BONUS_CHIP_SONGS.map((s) => s.lead)).size).toBe(10);
    for (const song of BONUS_CHIP_SONGS) {
      const d = chipSongDuration(song);
      expect(d, song.name).toBeGreaterThanOrEqual(3.6);
      expect(d, song.name).toBeLessThanOrEqual(4.25);
    }
    expect([100, 200, 900].map(bonusSongIndex)).toEqual([0, 1, 8]);
    expect(bonusSongIndex(1000)).toBe(9);
    expect(bonusSongIndex(3000)).toBe(9);
  });
});
