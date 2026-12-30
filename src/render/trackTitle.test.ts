import { describe, expect, it } from "vitest";
import { TRACK_TITLE_ALPHA, trackTitleAlpha } from "./trackTitle";

describe("track title on LCD", () => {
  it("shows for 5 seconds and fades during the last 0.5 s", () => {
    expect(trackTitleAlpha(0)).toBe(TRACK_TITLE_ALPHA);
    expect(trackTitleAlpha(3000)).toBe(TRACK_TITLE_ALPHA);
    expect(trackTitleAlpha(4500)).toBe(TRACK_TITLE_ALPHA);
    expect(trackTitleAlpha(4750)).toBeCloseTo(TRACK_TITLE_ALPHA / 2);
    expect(trackTitleAlpha(4999)).toBeGreaterThan(0);
    expect(trackTitleAlpha(5000)).toBe(0);
  });
});
