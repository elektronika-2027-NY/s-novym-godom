import { describe, expect, it } from "vitest";
import { MUSIC_TRACKS } from "./piezo";

describe("New Year music tracks", () => {
  it("cycles four melodies ending with Бубенцы", () => {
    expect(MUSIC_TRACKS.map((track) => track.title)).toEqual([
      "Классика",
      "Аркада",
      "Вальс",
      "Бубенцы",
    ]);
    expect(MUSIC_TRACKS.map((track) => track.src)).toEqual([
      "./audio/ny_jingle_01_classic.mp3",
      "./audio/ny_jingle_02_arcade.mp3",
      "./audio/ny_jingle_03_waltz.mp3",
      "./audio/ny_jingle_04_jingle_bells.mp3",
    ]);
  });
});
