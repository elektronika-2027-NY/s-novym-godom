export const TRACK_TITLE_MS = 5000;
export const TRACK_TITLE_FADE_MS = 500;
export const TRACK_TITLE_ALPHA = 0.42;

export interface TrackTitleNotice {
  text: string;
  alpha: number;
}

/** Opacity of the track title: steady, then a linear fade over the last 0.5 s; 0 after 5 s. */
export function trackTitleAlpha(elapsedMs: number): number {
  if (elapsedMs < 0 || elapsedMs >= TRACK_TITLE_MS) return 0;
  const fadeStart = TRACK_TITLE_MS - TRACK_TITLE_FADE_MS;
  if (elapsedMs <= fadeStart) return TRACK_TITLE_ALPHA;
  return TRACK_TITLE_ALPHA * (TRACK_TITLE_MS - elapsedMs) / TRACK_TITLE_FADE_MS;
}
