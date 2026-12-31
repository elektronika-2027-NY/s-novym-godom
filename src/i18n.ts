import type { AudioMode } from "./audio/piezo";

export type Lang = "ru" | "en";

const LANG_KEY = "ny_egg_lang";

export function loadLang(): Lang {
  try {
    return localStorage.getItem(LANG_KEY) === "ru" ? "ru" : "en";
  } catch {
    return "en";
  }
}

export function saveLang(lang: Lang): void {
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    // ignore storage errors
  }
}

export function formatGreeting(name: string, lang: Lang): string {
  const clean = name.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 24);
  if (lang === "en") return clean ? `Happy New Year, ${clean}!` : "Happy New Year!";
  return clean ? `С Новым годом, ${clean}!` : "С Новым годом!";
}

export interface UiStrings {
  gameA: string;
  gameB: string;
  pause: string;
  pauseTitle: string;
  resumeTitle: string;
  volPrefix: string;
  volTitle: (vol: number) => string;
  soundMode: Record<AudioMode, { label: string; title: string }>;
  shuffleLabel: Record<"on" | "off", string>;
  shuffleTitle: Record<"on" | "off", string>;
  shuffleBadge: string;
  styleLabel: Record<"8bit" | "retro", string>;
  styleTitle: Record<"8bit" | "retro", string>;
  trackLabel: string;
  musicTitle: (title: string, n: number, total: number) => string;
  caption: string;
  giftTitle: string;
  fsEnter: string;
  fsExit: string;
  iosFsTitle: string;
  iosFsSteps: string;
  iosFsNote: string;
  iosFsClose: string;
  miss: string;
  pauseBanner: string;
  gameOver: string;
  attemptAndBest: (attempt: number, best: number) => string;
  newRecord: string;
  pressStart: string;
  bestLabel: (best: number) => string;
  attemptLabel: (attempt: number) => string;
  bonusThemes: readonly [string, string, string, string, string, string, string, string, string];
  legendaryHeadline: string;
  legendarySub: string;
  nextSurprise: (next: number) => string;
  pressAnyContinue: string;
  portraitTitle: string;
  portraitBody: string;
  modalTitle: string;
  modalClose: string;
  modalName: string;
  modalNamePlaceholder: string;
  modalPhoto: string;
  modalZoom: string;
  modalRotate: string;
  modalHint: string;
  modalSave: string;
  modalPrivacy: string;
  langSwitchTitle: string;
}

export const STRINGS: Record<Lang, UiStrings> = {
  ru: {
    gameA: "ИГРА А",
    gameB: "ИГРА Б",
    pause: "ПАУЗА",
    pauseTitle: "Пауза",
    resumeTitle: "Продолжить игру",
    volPrefix: "ГРОМ",
    volTitle: (v) => `Громкость музыки: ${v}%`,
    soundMode: {
      all: { label: "ЗВУК: ВСЁ", title: "Звук: музыка и эффекты" },
      sfx: { label: "ЗВУК: SFX", title: "Звук: только эффекты (музыка выкл)" },
      off: { label: "ЗВУК: ВЫКЛ", title: "Звук: выключен" },
    },
    shuffleLabel: { on: "СЛУЧ:ВКЛ", off: "СЛУЧ:ВЫКЛ" },
    shuffleTitle: { on: "Случайные мелодии: вкл (меняются после разбитого шарика)", off: "Случайные мелодии: выкл" },
    shuffleBadge: "СЛУЧ",
    styleLabel: { "8bit": "8-БИТ", retro: "РЕТРО" },
    styleTitle: { "8bit": "Стиль: 8-бит (нажмите — ретро)", retro: "Стиль: ретро (нажмите — 8-бит)" },
    trackLabel: "ТРЕК",
    musicTitle: (title, n, total) => `Мелодия ${n}/${total}: ${title} (следующая)`,
    caption: "ЭЛЕКТРОНИКА 2027",
    giftTitle: "Своё фото и имя",
    fsEnter: "Во весь экран",
    fsExit: "Выйти из полного экрана",
    iosFsTitle: "Полный экран на iPhone",
    iosFsSteps: "В Safari нажмите «Поделиться» (квадрат со стрелкой вверх) → «На экран „Домой“» → «Добавить», затем откройте игру с иконки.",
    iosFsNote: "Если ссылка открыта в Telegram или другом мессенджере, сначала нажмите «Открыть в Safari».",
    iosFsClose: "Понятно",
    miss: "ПРОМАХ",
    pauseBanner: "ПАУЗА",
    gameOver: "ИГРА ОКОНЧЕНА",
    attemptAndBest: (a, b) => `Попытка #${a} · Рекорд ${b}`,
    newRecord: "НОВЫЙ РЕКОРД!",
    pressStart: "НАЖМИТЕ ИГРА А ИЛИ ИГРА Б",
    bestLabel: (b) => `Рекорд: ${b}`,
    attemptLabel: (a) => `Попытка #${a}`,
    bonusThemes: [
      "ШАМПАНСКОЕ В ПОТОЛОК!",
      "ХОРОВОД У ЁЛКИ!",
      "СНЕЖНЫЙ БОЙ!",
      "ТУРБО-САНИ!",
      "ДИСКОТЕКА 2027!",
      "ЛАВИНА ПОДАРКОВ!",
      "РОК-БЭНД СНЕГОВИКА!",
      "РАКЕТА 2027!",
      "КУРАНТЫ И САЛЮТ!",
    ],
    legendaryHeadline: "1000! ЛЕГЕНДАРНЫЙ МУЛЬТИК!",
    legendarySub: "ТЫСЯЧА ОЧКОВ — ВОТ ЭТО ДА!",
    nextSurprise: (n) => `Следующий сюрприз на ${n}!`,
    pressAnyContinue: "нажмите любую кнопку, чтобы продолжить",
    portraitTitle: "Поверните телефон горизонтально",
    portraitBody: "Для игры в «Электронику-2027» нужен альбомный режим и крепкие нервы",
    modalTitle: "Фото и имя",
    modalClose: "Закрыть",
    modalName: "Имя",
    modalNamePlaceholder: "Вася",
    modalPhoto: "Фото",
    modalZoom: "Масштаб",
    modalRotate: "Поворот",
    modalHint: "Перетащите фото внутри рамки, чтобы выделить лицо.",
    modalSave: "Сохранить",
    modalPrivacy: "Фото остаётся только в вашем браузере и никуда не отправляется",
    langSwitchTitle: "Переключить язык: Русский / English",
  },
  en: {
    gameA: "GAME A",
    gameB: "GAME B",
    pause: "PAUSE",
    pauseTitle: "Pause",
    resumeTitle: "Resume game",
    volPrefix: "VOL",
    volTitle: (v) => `Music volume: ${v}%`,
    soundMode: {
      all: { label: "SOUND: ALL", title: "Sound: music and SFX" },
      sfx: { label: "SOUND: SFX", title: "Sound: SFX only (music off)" },
      off: { label: "SOUND: OFF", title: "Sound: off" },
    },
    shuffleLabel: { on: "RAND: ON", off: "RAND: OFF" },
    shuffleTitle: { on: "Random melodies: on (change after a broken bauble)", off: "Random melodies: off" },
    shuffleBadge: "RND",
    styleLabel: { "8bit": "8-BIT", retro: "RETRO" },
    styleTitle: { "8bit": "Style: 8-bit (tap for retro)", retro: "Style: retro (tap for 8-bit)" },
    trackLabel: "TRACK",
    musicTitle: (title, n, total) => `Melody ${n}/${total}: ${title} (next)`,
    caption: "ELEKTRONIKA 2027",
    giftTitle: "Custom photo & name",
    fsEnter: "Fullscreen",
    fsExit: "Exit fullscreen",
    iosFsTitle: "Fullscreen on iPhone",
    iosFsSteps: "In Safari, tap Share (square with up arrow) → Add to Home Screen → Add, then open the game from the icon.",
    iosFsNote: "If opened inside Telegram or another messenger, tap “Open in Safari” first.",
    iosFsClose: "Got it",
    miss: "MISS",
    pauseBanner: "PAUSE",
    gameOver: "GAME OVER",
    attemptAndBest: (a, b) => `Attempt #${a} · Best ${b}`,
    newRecord: "NEW RECORD!",
    pressStart: "PRESS GAME A OR GAME B",
    bestLabel: (b) => `Best: ${b}`,
    attemptLabel: (a) => `Attempt #${a}`,
    bonusThemes: [
      "CHAMPAGNE POP!",
      "TREE HOROVOD!",
      "SNOWBALL FIGHT!",
      "TURBO SLEIGH!",
      "DISCO 2027!",
      "GIFT AVALANCHE!",
      "SNOWMAN ROCK BAND!",
      "ROCKET 2027!",
      "MIDNIGHT FIREWORKS!",
    ],
    legendaryHeadline: "1000! LEGENDARY CARTOON!",
    legendarySub: "ONE THOUSAND POINTS — AMAZING!",
    nextSurprise: (n) => `Next surprise at ${n}!`,
    pressAnyContinue: "press any button to continue",
    portraitTitle: "Rotate your phone sideways",
    portraitBody: "Elektronika 2027 needs landscape mode and steady nerves",
    modalTitle: "Photo & Name",
    modalClose: "Close",
    modalName: "Name",
    modalNamePlaceholder: "Alex",
    modalPhoto: "Photo",
    modalZoom: "Zoom",
    modalRotate: "Rotate",
    modalHint: "Drag the photo inside the frame to center your face.",
    modalSave: "Save",
    modalPrivacy: "Your photo stays in your browser and is never uploaded",
    langSwitchTitle: "Switch language: Russian / English",
  },
};
