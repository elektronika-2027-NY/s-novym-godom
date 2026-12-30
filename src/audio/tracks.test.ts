import { describe, expect, it } from "vitest";
import { MUSIC_TRACKS } from "./piezo";

describe("New Year music tracks", () => {
  it("cycles seven melodies ending with Аркада 4", () => {
    expect(MUSIC_TRACKS.map((track) => track.title)).toEqual([
      "CLASSIC",
      "ARCADE 1",
      "WALTZ",
      "JINGLE",
      "ARCADE 2",
      "ARCADE 3",
      "ARCADE 4",
    ]);
    expect(MUSIC_TRACKS.map((track) => track.src)).toEqual([
      "./audio/ny_jingle_01_classic.mp3",
      "./audio/ny_jingle_02_arcade.mp3",
      "./audio/ny_jingle_03_waltz.mp3",
      "./audio/ny_jingle_04_jingle_bells.mp3",
      "./audio/ny_jingle_05_snow_sprint.mp3",
      "./audio/ny_jingle_06_neon_tree.mp3",
      "./audio/ny_jingle_07_turbo_sleigh.mp3",
    ]);
  });
});
