/**
 * Paired background melodies (8-bit + retro) as listed in public/audio/paired/manifest.json.
 * Pure helpers (no DOM / AudioContext) so the selection logic is unit-testable.
 */

export type MusicStyle = "8bit" | "retro";

export const MUSIC_STYLES: readonly MusicStyle[] = ["8bit", "retro"];

export interface PairedTrack {
  id: string;
  title: string;
}

/**
 * Playback order (differs from manifest.json): New Year / winter / Christmas themes first,
 * then everything else in manifest order. Track 0 (default) is the first winter theme.
 * Titles are the Russian titles from the manifest; ids map to file names.
 */
export const WINTER_TRACK_COUNT = 17;

export const MUSIC_TRACKS: readonly PairedTrack[] = [
  // New Year / winter / Christmas
  { id: "ny_jingle_28_elochka", title: "В лесу родилась ёлочка" },
  { id: "ny_jingle_04_jingle_bells", title: "Бубенцы (Jingle Bells)" },
  { id: "ny_jingle_29_merry_christmas", title: "We Wish You a Merry Christmas" },
  { id: "ny_jingle_12_classic_nutcracker", title: "Щелкунчик" },
  { id: "ny_jingle_20_sugar_plum", title: "Танец феи Драже" },
  { id: "ny_jingle_21_trepak", title: "Трепак" },
  { id: "ny_jingle_11_waltz_carousel", title: "Ёлочный вальс" },
  { id: "ny_jingle_06_neon_tree", title: "Неон-ёлка" },
  { id: "ny_jingle_10_waltz_snowflakes", title: "Снежинки" },
  { id: "ny_jingle_17_magic_snow", title: "Волшебный снег" },
  { id: "ny_jingle_08_8bit_frost", title: "Мороз" },
  { id: "ny_jingle_05_snow_sprint", title: "Снежный спринт" },
  { id: "ny_jingle_07_turbo_sleigh", title: "Сани-турбо" },
  { id: "ny_jingle_13_classic_winter_sonata", title: "Зимняя соната" },
  { id: "ny_jingle_33_tbilisi_winter", title: "Тбилисская зима" },
  { id: "ny_jingle_30_balkan_ny", title: "Балканский Новый год" },
  { id: "ny_jingle_01_classic", title: "Классика" },
  // Other melodies
  { id: "ny_jingle_02_arcade", title: "Аркада" },
  { id: "ny_jingle_03_waltz", title: "Вальс" },
  { id: "ny_jingle_09_8bit_stars", title: "Звёзды" },
  { id: "ny_jingle_14_swan_lake", title: "Лебединое озеро" },
  { id: "ny_jingle_15_carmen", title: "Кармен" },
  { id: "ny_jingle_16_bolero", title: "Болеро" },
  { id: "ny_jingle_18_owl_post", title: "Совиная почта" },
  { id: "ny_jingle_19_cancan", title: "Канкан" },
  { id: "ny_jingle_22_mountain_king", title: "В пещере горного короля" },
  { id: "ny_jingle_23_turkish_march", title: "Турецкий марш" },
  { id: "ny_jingle_24_william_tell", title: "Вильгельм Телль" },
  { id: "ny_jingle_25_entertainer", title: "The Entertainer" },
  { id: "ny_jingle_26_korobeiniki", title: "Коробейники" },
  { id: "ny_jingle_27_gladiators", title: "Выход гладиаторов" },
  { id: "ny_jingle_31_hava_nagila", title: "Хава Нагила" },
  { id: "ny_jingle_32_bumblebee", title: "Полёт шмеля" },
  { id: "ny_jingle_34_lezginka", title: "Лезгинка" },
  { id: "ny_jingle_35_suliko", title: "Сулико" },
  { id: "ny_jingle_36_highland_epic", title: "Горный эпик" },
  { id: "ny_jingle_37_scotland_the_brave", title: "Scotland the Brave" },
  { id: "ny_jingle_38_oh_susanna", title: "Oh! Susanna" },
  { id: "ny_jingle_39_johnny_marching", title: "When Johnny Comes Marching Home" },
];

export const MUSIC_TRACK_COUNT = MUSIC_TRACKS.length;

export function isMusicStyle(value: unknown): value is MusicStyle {
  return value === "8bit" || value === "retro";
}

export function otherStyle(style: MusicStyle): MusicStyle {
  return style === "8bit" ? "retro" : "8bit";
}

export function normalizeTrackIndex(index: number): number {
  if (!Number.isFinite(index)) return 0;
  const i = Math.floor(index);
  return ((i % MUSIC_TRACK_COUNT) + MUSIC_TRACK_COUNT) % MUSIC_TRACK_COUNT;
}

export function nextTrackIndex(index: number): number {
  return normalizeTrackIndex(normalizeTrackIndex(index) + 1);
}

/** URL of one paired file, relative to the page (base "./"). */
export function trackSrc(index: number, style: MusicStyle): string {
  return `./audio/paired/${style}/${MUSIC_TRACKS[normalizeTrackIndex(index)]!.id}.mp3`;
}

export function trackKey(index: number, style: MusicStyle): string {
  return `${style}/${MUSIC_TRACKS[normalizeTrackIndex(index)]!.id}`;
}

/**
 * Random track strictly different from the current one.
 * `rng` returns [0, 1); injectable for tests.
 */
export function randomTrackIndex(current: number, rng: () => number = Math.random): number {
  const cur = normalizeTrackIndex(current);
  if (MUSIC_TRACK_COUNT <= 1) return cur;
  const r = Math.min(0.999999999, Math.max(0, rng()));
  let pick = Math.floor(r * (MUSIC_TRACK_COUNT - 1));
  if (pick >= cur) pick += 1;
  return pick;
}

/**
 * Position inside the paired buffer when switching style on the fly:
 * (trackStartOffset + (now - trackStartCtxTime)) % duration.
 */
export function styleSwitchOffset(
  trackStartOffset: number,
  trackStartCtxTime: number,
  now: number,
  duration: number,
): number {
  if (!(duration > 0)) return 0;
  const elapsed = Math.max(0, now - trackStartCtxTime);
  const pos = (trackStartOffset + elapsed) % duration;
  return pos < 0 ? pos + duration : pos;
}

/**
 * «Случайный» is a toggle. Turning it ON immediately picks a new random melody;
 * turning it OFF keeps the current one. Returns the track to play (unchanged when turning off).
 */
export function shuffleToggleTrack(turningOn: boolean, current: number, rng: () => number = Math.random): number {
  return turningOn ? randomTrackIndex(current, rng) : normalizeTrackIndex(current);
}

/**
 * After a broken bauble (miss): with shuffle ON pick a new random melody (same style),
 * otherwise keep the current one. Skipped while music is switched off.
 */
export function shuffleAfterMiss(
  shuffleOn: boolean,
  musicEnabled: boolean,
  current: number,
  rng: () => number = Math.random,
): number {
  if (!shuffleOn || !musicEnabled) return normalizeTrackIndex(current);
  return randomTrackIndex(current, rng);
}

/** Style crossfade length, seconds. */
export const STYLE_CROSSFADE_SEC = 0.02;
