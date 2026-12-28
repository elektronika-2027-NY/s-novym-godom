import { describe, expect, it } from "vitest";
import { formatGreeting, STRINGS } from "./i18n";

describe("i18n", () => {
  it("formats default and named greetings in RU and EN", () => {
    expect(formatGreeting("", "ru")).toBe("С новым годом!");
    expect(formatGreeting("Роман", "ru")).toBe("С новым годом, Роман!");
    expect(formatGreeting("", "en")).toBe("Happy New Year!");
    expect(formatGreeting("Roman", "en")).toBe("Happy New Year, Roman!");
  });

  it("provides matching RU and EN labels for all top buttons and tracks", () => {
    expect(STRINGS.ru.gameA).toBe("ИГРА А");
    expect(STRINGS.en.gameA).toBe("GAME A");
    expect(STRINGS.ru.tracks).toHaveLength(4);
    expect(STRINGS.en.tracks).toHaveLength(4);
  });
});
