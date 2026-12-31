export interface LocalCustomization {
  faceDataUrl: string | null;
  title: string;
  zoom: number;
  offsetX: number;
  offsetY: number;
  rotation?: number;
  slug: string;
  name: string;
}

const CUSTOM_KEY = "ny-gift-customization";
const AUDIO_MODE_KEY = "ny_egg_audio_mode";
const AUDIO_MODES = ["all", "sfx", "off"] as const;
export type StoredAudioMode = (typeof AUDIO_MODES)[number];
const MUSIC_KEY = "ny-gift-music-track";
const MUSIC_VOLUME_KEY = "ny_egg_music_volume";
export function scoreKey(profileId: string, game: "A" | "B"): string {
  return `ny-gift-best:${profileId}:${game}`;
}

export function loadBest(profileId: string, game: "A" | "B"): number {
  const raw = localStorage.getItem(scoreKey(profileId, game));
  const value = raw ? Number(raw) : 0;
  return Number.isFinite(value) ? value : 0;
}

export function saveBest(profileId: string, game: "A" | "B", score: number): void {
  const prev = loadBest(profileId, game);
  if (score > prev) localStorage.setItem(scoreKey(profileId, game), String(score));
}

const BEST_KEY = "ny-gift-best-score";

export function loadBestScore(): number {
  try {
    const value = Number(localStorage.getItem(BEST_KEY) ?? "0");
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}

export function saveBestScore(score: number): void {
  try {
    if (score > loadBestScore()) localStorage.setItem(BEST_KEY, String(score));
  } catch {
    // Storage can be unavailable; the record still lives for this session.
  }
}

/** Saved SOUND mode; anything missing or unknown falls back to "all". */
export function loadAudioMode(): StoredAudioMode {
  try {
    const raw = localStorage.getItem(AUDIO_MODE_KEY);
    if ((AUDIO_MODES as readonly string[]).includes(raw ?? "")) return raw as StoredAudioMode;
    return "all";
  } catch {
    return "all";
  }
}

export function saveAudioMode(mode: StoredAudioMode): void {
  try {
    localStorage.setItem(AUDIO_MODE_KEY, mode);
  } catch {
    // Storage can be unavailable; the mode still lives for this session.
  }
}

export function loadMusicVolume(): number {
  try {
    const raw = localStorage.getItem(MUSIC_VOLUME_KEY);
    if (raw === null) return 100;
    const val = Number(raw);
    if (!Number.isFinite(val)) return 100;
    return Math.max(0, Math.min(100, Math.round(val / 25) * 25));
  } catch {
    return 100;
  }
}

export function saveMusicVolume(percent: number): void {
  try {
    const clamped = Math.max(0, Math.min(100, Math.round(percent / 25) * 25));
    localStorage.setItem(MUSIC_VOLUME_KEY, String(clamped));
  } catch {
    // Storage can be unavailable; the volume still lives for this session.
  }
}

const MUSIC_TRACK_MAX = 38;
const MUSIC_STYLE_KEY = "ny_egg_music_style";

export function loadMusicTrack(): number {
  const raw = Number(localStorage.getItem(MUSIC_KEY) ?? "0");
  if (!Number.isFinite(raw)) return 0;
  return Math.min(MUSIC_TRACK_MAX, Math.max(0, Math.floor(raw)));
}

export function saveMusicTrack(index: number): void {
  localStorage.setItem(MUSIC_KEY, String(Math.min(MUSIC_TRACK_MAX, Math.max(0, Math.floor(index)))));
}

const MUSIC_SHUFFLE_KEY = "ny_egg_music_shuffle";

/** Saved «Случайный» toggle; on by default unless the user switched it off. */
export function loadMusicShuffle(): boolean {
  try {
    return localStorage.getItem(MUSIC_SHUFFLE_KEY) !== "0";
  } catch {
    return true;
  }
}

export function saveMusicShuffle(on: boolean): void {
  try {
    localStorage.setItem(MUSIC_SHUFFLE_KEY, on ? "1" : "0");
  } catch {
    // Storage can be unavailable; the toggle still lives for this session.
  }
}

export type StoredMusicStyle = "8bit" | "retro";

/** Saved music style; default "8bit". */
export function loadMusicStyle(): StoredMusicStyle {
  try {
    return localStorage.getItem(MUSIC_STYLE_KEY) === "retro" ? "retro" : "8bit";
  } catch {
    return "8bit";
  }
}

export function saveMusicStyle(style: StoredMusicStyle): void {
  try {
    localStorage.setItem(MUSIC_STYLE_KEY, style === "retro" ? "retro" : "8bit");
  } catch {
    // Storage can be unavailable; the style still lives for this session.
  }
}

export function loadCustomization(): LocalCustomization | null {
  const raw = localStorage.getItem(CUSTOM_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as LocalCustomization;
    if (!parsed || typeof parsed !== "object") return null;
    return {
      faceDataUrl: parsed.faceDataUrl ?? null,
      title: parsed.title ?? "",
      zoom: clamp(parsed.zoom ?? 1, 0.6, 3),
      offsetX: clamp(parsed.offsetX ?? 0, -80, 80),
      offsetY: clamp(parsed.offsetY ?? 0, -80, 80),
      rotation: clamp(parsed.rotation ?? 0, -180, 180),
      slug: parsed.slug ?? "",
      name: parsed.name ?? "",
    };
  } catch {
    return null;
  }
}

export function saveCustomization(value: LocalCustomization): void {
  localStorage.setItem(CUSTOM_KEY, JSON.stringify(value));
}

export function clearCustomization(): void {
  localStorage.removeItem(CUSTOM_KEY);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
