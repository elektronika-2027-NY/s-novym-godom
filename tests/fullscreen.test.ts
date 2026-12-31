import { describe, expect, it } from "vitest";
import { STRINGS, type Lang } from "../src/i18n";
import { isIosDevice, shouldShowFullscreenButton, supportsFullscreen } from "../src/ui/fullscreen";

const requestFullscreen = () => Promise.resolve();
const webkitRequestFullscreen = () => undefined;

describe("fullscreen support", () => {
  it("does not report support when fullscreen is disabled and the WebKit flag is missing", () => {
    expect(
      supportsFullscreen(
        { fullscreenEnabled: false, webkitFullscreenEnabled: undefined },
        { requestFullscreen },
      ),
    ).toBe(false);
  });

  it("supports explicitly enabled standard and WebKit fullscreen", () => {
    expect(supportsFullscreen({ fullscreenEnabled: true }, { requestFullscreen })).toBe(true);
    expect(supportsFullscreen({ webkitFullscreenEnabled: true }, { webkitRequestFullscreen })).toBe(true);
  });

  it("requires both an enabled flag and a fullscreen request method", () => {
    expect(supportsFullscreen({}, { requestFullscreen })).toBe(false);
    expect(supportsFullscreen({ fullscreenEnabled: false, webkitFullscreenEnabled: false }, { requestFullscreen })).toBe(false);
    expect(supportsFullscreen({ fullscreenEnabled: true }, {})).toBe(false);
  });
});

describe("iOS detection", () => {
  it.each([
    ["iPhone", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15", 5],
    ["iPad", "Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X) AppleWebKit/605.1.15", 5],
    ["iPod", "Mozilla/5.0 (iPod touch; CPU iPhone OS 15_0 like Mac OS X)", 5],
    ["iPadOS desktop mode", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15", 5],
    ["Chrome on iPhone", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) CriOS/120.0", 5],
  ])("detects %s", (_name, userAgent, maxTouchPoints) => {
    expect(isIosDevice({ userAgent, maxTouchPoints })).toBe(true);
  });

  it.each([
    ["Mac", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0],
    ["Mac with one touch point", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 1],
    ["Android", "Mozilla/5.0 (Linux; Android 14; Pixel 8)", 5],
    ["Windows", "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", 10],
  ])("does not treat %s as iOS", (_name, userAgent, maxTouchPoints) => {
    expect(isIosDevice({ userAgent, maxTouchPoints })).toBe(false);
  });
});

describe("fullscreen button visibility", () => {
  it("shows the button in supported browsers and on iOS", () => {
    expect(shouldShowFullscreenButton(true, false, false)).toBe(true);
    expect(shouldShowFullscreenButton(false, true, false)).toBe(true);
    expect(shouldShowFullscreenButton(false, false, false)).toBe(false);
  });

  it("hides the button in an installed app", () => {
    expect(shouldShowFullscreenButton(true, false, true)).toBe(false);
    expect(shouldShowFullscreenButton(false, true, true)).toBe(false);
  });
});

describe("iOS fullscreen hint translations", () => {
  it.each<Lang>(["ru", "en"])("has all hint text in %s", (lang) => {
    const tr = STRINGS[lang];
    for (const key of ["iosFsTitle", "iosFsSteps", "iosFsNote", "iosFsClose"] as const) {
      expect(typeof tr[key]).toBe("string");
      expect(tr[key].trim().length).toBeGreaterThan(0);
    }
  });

  it("uses the expected Russian and English wording", () => {
    expect([STRINGS.ru.iosFsTitle, STRINGS.ru.iosFsSteps, STRINGS.ru.iosFsNote, STRINGS.ru.iosFsClose]).toEqual([
      "Полный экран на iPhone",
      "В Safari нажмите «Поделиться» (квадрат со стрелкой вверх) → «На экран „Домой“» → «Добавить», затем откройте игру с иконки.",
      "Если ссылка открыта в Telegram или другом мессенджере, сначала нажмите «Открыть в Safari».",
      "Понятно",
    ]);
    expect([STRINGS.en.iosFsTitle, STRINGS.en.iosFsSteps, STRINGS.en.iosFsNote, STRINGS.en.iosFsClose]).toEqual([
      "Fullscreen on iPhone",
      "In Safari, tap Share (square with up arrow) → Add to Home Screen → Add, then open the game from the icon.",
      "If opened inside Telegram or another messenger, tap “Open in Safari” first.",
      "Got it",
    ]);
  });
});
