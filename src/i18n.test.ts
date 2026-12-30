import { describe, expect, it } from "vitest";
import { formatGreeting, STRINGS } from "./i18n";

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
