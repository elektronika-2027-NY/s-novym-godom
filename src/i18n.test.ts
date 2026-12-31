import { afterEach, describe, expect, it, vi } from "vitest";
import { formatGreeting, loadLang, saveLang, STRINGS } from "./i18n";

describe("i18n", () => {
  it("formats default and named greetings in RU and EN", () => {
    expect(formatGreeting("", "ru")).toBe("С Новым годом!");
    expect(formatGreeting("Роман", "ru")).toBe("С Новым годом, Роман!");
    expect(formatGreeting("", "en")).toBe("Happy New Year!");
    expect(formatGreeting("Roman", "en")).toBe("Happy New Year, Roman!");
  });

  it("provides matching RU and EN labels for all top buttons and tracks", () => {
    expect(STRINGS.ru.gameA).toBe("ИГРА А");
    expect(STRINGS.en.gameA).toBe("GAME A");
    expect(STRINGS.ru.shuffleLabel).toEqual({ on: "СЛУЧ:ВКЛ", off: "СЛУЧ:ВЫКЛ" });
    expect(STRINGS.en.shuffleLabel).toEqual({ on: "RAND: ON", off: "RAND: OFF" });
    expect(STRINGS.ru.trackLabel).toBe("ТРЕК");
    expect(STRINGS.en.trackLabel).toBe("TRACK");
    expect(STRINGS.ru.styleLabel).toEqual({ "8bit": "8-БИТ", retro: "РЕТРО" });
    expect(STRINGS.en.styleLabel).toEqual({ "8bit": "8-BIT", retro: "RETRO" });
  });

  it("has 9 distinct bonus cartoon titles in RU and EN", () => {
    expect(STRINGS.ru.bonusThemes).toHaveLength(9);
    expect(STRINGS.en.bonusThemes).toHaveLength(9);
    expect(new Set(STRINGS.ru.bonusThemes).size).toBe(9);
    expect(new Set(STRINGS.en.bonusThemes).size).toBe(9);
    expect(STRINGS.ru.bonusThemes[0]).toBe("ШАМПАНСКОЕ В ПОТОЛОК!");
    expect(STRINGS.en.bonusThemes[8]).toBe("MIDNIGHT FIREWORKS!");
  });
});

describe("default language", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("starts in English when no language is saved and keeps a saved Russian choice", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    });
    expect(loadLang()).toBe("en");
    saveLang("ru");
    expect(loadLang()).toBe("ru");
    saveLang("en");
    expect(loadLang()).toBe("en");
  });

  it("falls back to English when storage is unavailable", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("unavailable");
      },
    });
    expect(loadLang()).toBe("en");
  });
});
