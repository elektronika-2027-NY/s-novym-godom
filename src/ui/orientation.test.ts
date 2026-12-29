import { describe, expect, it } from "vitest";
import { needsRotatePrompt } from "./orientation";

describe("portrait rotate prompt", () => {
  it("asks phones and narrow windows to turn landscape", () => {
    expect(needsRotatePrompt(390, 844)).toBe(true);
    expect(needsRotatePrompt(360, 780)).toBe(true);
    expect(needsRotatePrompt(800, 1200)).toBe(true);
  });

  it("leaves desktop and phone landscape playable", () => {
    expect(needsRotatePrompt(1280, 800)).toBe(false);
    expect(needsRotatePrompt(915, 412)).toBe(false);
    expect(needsRotatePrompt(844, 390)).toBe(false);
    expect(needsRotatePrompt(1440, 900)).toBe(false);
  });
});
