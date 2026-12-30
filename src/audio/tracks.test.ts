
// @types/node is not installed; load fs through a non-literal specifier and type it locally.
interface FsLike {
  existsSync(path: string | URL): boolean;
  readFileSync(path: string | URL, encoding: "utf8"): string;
  readdirSync(path: string | URL): string[];
  statSync(path: string | URL): { size: number };
}
import { describe, expect, it } from "vitest";
import { MUSIC_TRACKS, WINTER_TRACK_COUNT, nextTrackIndex, randomTrackIndex, shuffleAfterMiss, shuffleToggleTrack, styleSwitchOffset, trackSrc } from "./musicLibrary";

const fsSpecifier = "node:fs";
const { existsSync, readFileSync, readdirSync, statSync } = (await import(fsSpecifier)) as FsLike;

interface ManifestTrack {
  index: number;
  id: string;
  title: string;
  sample_frames: number;
  files: { "8bit": string; retro: string };
  size_bytes: { "8bit": number; retro: string | number };
}

const manifest = JSON.parse(readFileSync(new URL("../../public/audio/paired/manifest.json", import.meta.url), "utf8")) as {
  count: number;
  total_mp3_files: number;
  tracks: ManifestTrack[];
};

describe("paired music library (39 melodies x 8-bit/retro)", () => {
  it("manifest lists 39 paired tracks", () => {
    expect(manifest.count).toBe(39);
    expect(manifest.total_mp3_files).toBe(78);
    expect(manifest.tracks).toHaveLength(39);
    expect(manifest.tracks.map((t) => t.index)).toEqual(Array.from({ length: 39 }, (_, i) => i + 1));
  });

  it("MUSIC_TRACKS matches the manifest ids and titles in order", () => {
    expect(MUSIC_TRACKS).toHaveLength(39);
    const byId = new Map(manifest.tracks.map((t) => [t.id, t.title]));
    expect(MUSIC_TRACKS).toHaveLength(manifest.tracks.length);
    expect(new Set(MUSIC_TRACKS.map((t) => t.id))).toEqual(new Set(byId.keys()));
    for (const t of MUSIC_TRACKS) expect(t.title).toBe(byId.get(t.id));
  });

  it("ships all 78 MP3 files, byte-identical in size to the manifest", () => {
    for (const style of ["8bit", "retro"] as const) {
      const dir = new URL(`../../public/audio/paired/${style}/`, import.meta.url);
      expect(readdirSync(dir).filter((f) => f.endsWith(".mp3"))).toHaveLength(39);
    }
    for (let i = 0; i < 39; i += 1) {
      for (const style of ["8bit", "retro"] as const) {
        const file = new URL(`../../public/${trackSrc(i, style).slice(2)}`, import.meta.url);
        expect(existsSync(file), trackSrc(i, style)).toBe(true);
        const m = manifest.tracks.find((t) => t.id === MUSIC_TRACKS[i]!.id)!;
        expect(statSync(file).size).toBe(m.size_bytes[style]);
      }
    }
  });

  it("no longer ships the old seven standalone jingles", () => {
    for (const f of readdirSync(new URL("../../public/audio/", import.meta.url))) {
      expect(f.startsWith("ny_jingle_")).toBe(false);
    }
  });

  it("cycles sequentially 0 → 38 → 0", () => {
    let i = 0;
    const seen = [0];
    for (let n = 0; n < 39; n += 1) {
      i = nextTrackIndex(i);
      seen.push(i);
    }
    expect(seen.slice(0, 39)).toEqual(Array.from({ length: 39 }, (_, k) => k));
    expect(seen[39]).toBe(0);
  });
});

describe("randomTrack", () => {
  it("never returns the current track and stays within 0..38", () => {
    for (let cur = 0; cur < 39; cur += 1) {
      for (let k = 0; k < 200; k += 1) {
        const pick = randomTrackIndex(cur, () => k / 200);
        expect(pick).not.toBe(cur);
        expect(pick).toBeGreaterThanOrEqual(0);
        expect(pick).toBeLessThan(39);
      }
      expect(randomTrackIndex(cur, () => 0.9999999)).not.toBe(cur);
    }
  });

  it("can reach every other track", () => {
    const got = new Set<number>();
    for (let k = 0; k < 3800; k += 1) got.add(randomTrackIndex(5, () => k / 3800));
    expect(got.size).toBe(38);
    expect(got.has(5)).toBe(false);
  });
});

describe("style switch position", () => {
  it("keeps offset = (startOffset + elapsed) % duration", () => {
    expect(styleSwitchOffset(0, 10, 15, 30)).toBeCloseTo(5, 9);
    expect(styleSwitchOffset(4, 10, 12.5, 30)).toBeCloseTo(6.5, 9);
  });

  it("wraps around the loop", () => {
    expect(styleSwitchOffset(25, 0, 10, 30)).toBeCloseTo(5, 9);
    expect(styleSwitchOffset(0, 0, 95, 30)).toBeCloseTo(5, 9);
  });

  it("is safe for zero duration", () => {
    expect(styleSwitchOffset(3, 0, 5, 0)).toBe(0);
  });
});

describe("«Случайный» toggle", () => {
  it("turning ON immediately picks a new random track different from the current one", () => {
    for (let cur = 0; cur < 39; cur += 1) {
      for (const r of [0, 0.25, 0.5, 0.75, 0.999]) {
        const next = shuffleToggleTrack(true, cur, () => r);
        expect(next).not.toBe(cur);
        expect(next).toBeGreaterThanOrEqual(0);
        expect(next).toBeLessThan(39);
      }
    }
  });

  it("turning OFF keeps the current track", () => {
    expect(shuffleToggleTrack(false, 17, () => 0.3)).toBe(17);
  });

  it("a broken bauble changes the track to another random one while ON (style is untouched)", () => {
    for (let cur = 0; cur < 39; cur += 1) {
      const next = shuffleAfterMiss(true, true, cur, () => 0.42);
      expect(next).not.toBe(cur);
    }
  });

  it("a broken bauble keeps the track while OFF", () => {
    expect(shuffleAfterMiss(false, true, 12, () => 0.42)).toBe(12);
  });

  it("does not switch after a miss while music is off", () => {
    expect(shuffleAfterMiss(true, false, 12, () => 0.42)).toBe(12);
  });
});

describe("track order", () => {
  it("starts with New Year / winter / Christmas themes, others follow", () => {
    const winter = MUSIC_TRACKS.slice(0, WINTER_TRACK_COUNT).map((t) => t.id);
    expect(MUSIC_TRACKS[0]!.title).toBe("В лесу родилась ёлочка");
    for (const id of ["ny_jingle_04_jingle_bells", "ny_jingle_29_merry_christmas", "ny_jingle_12_classic_nutcracker", "ny_jingle_10_waltz_snowflakes", "ny_jingle_30_balkan_ny", "ny_jingle_33_tbilisi_winter"]) {
      expect(winter).toContain(id);
    }
    const rest = MUSIC_TRACKS.slice(WINTER_TRACK_COUNT).map((t) => t.id);
    for (const id of ["ny_jingle_02_arcade", "ny_jingle_26_korobeiniki", "ny_jingle_14_swan_lake"]) {
      expect(rest).toContain(id);
      expect(winter).not.toContain(id);
    }
  });
});
