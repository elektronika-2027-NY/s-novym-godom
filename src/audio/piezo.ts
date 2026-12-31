import type { ChuteId } from "../game/types";
import {
  STYLE_CROSSFADE_SEC,
  isMusicStyle,
  normalizeTrackIndex,
  otherStyle,
  randomTrackIndex,
  styleSwitchOffset,
  trackKey,
  trackSrc,
  type MusicStyle,
} from "./musicLibrary";

export { MUSIC_TRACKS, randomTrackIndex, styleSwitchOffset, type MusicStyle } from "./musicLibrary";

const CHUTE_FREQ: Record<ChuteId, number> = {
  leftUp: 988,
  leftMid: 880,
  leftDown: 740,
  rightUp: 698,
  rightMid: 622,
  rightDown: 523,
};

// ---------------------------------------------------------------------------
// 8-bit bonus chiptunes (NES/Dendy style): square lead + triangle bass + noise drums.
// Notes are written as "C5:2" (pitch : length in 16th notes), "." is a rest,
// "C5~:2" slides into the next note.
// ---------------------------------------------------------------------------

interface ChipSong {
  name: string;
  bpm: number;
  lead: string;
  bass: string;
  drums: string;
  /** Optional second square voice (harmony / arpeggios). */
  arp?: string;
}

const NOTE_SEMITONE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function noteFreq(name: string): number {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) return 0;
  let semi = NOTE_SEMITONE[m[1]!]!;
  if (m[2] === "#") semi += 1;
  if (m[2] === "b") semi -= 1;
  const midi = (Number(m[3]) + 1) * 12 + semi;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

interface ChipNote {
  freq: number;
  len: number;
  slide: boolean;
}

function parseNotes(src: string): ChipNote[] {
  return src
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((tok) => {
      const [pitchRaw, lenRaw] = tok.split(":");
      const pitch = pitchRaw ?? ".";
      const slide = pitch.endsWith("~");
      const name = slide ? pitch.slice(0, -1) : pitch;
      return { freq: name === "." ? 0 : noteFreq(name), len: Number(lenRaw ?? "1") || 1, slide };
    });
}

function notesSixteenths(src: string): number {
  return parseNotes(src).reduce((sum, n) => sum + n.len, 0);
}

/** Duration of a bonus chiptune in seconds. */
export function chipSongDuration(song: ChipSong): number {
  return (notesSixteenths(song.lead) * 60) / song.bpm / 4;
}

export const BONUS_CHIP_SONGS: readonly ChipSong[] = [
  // 100 — champagne: bubbly pop with a rising cork run
  {
    name: "champagne",
    bpm: 150,
    lead: "G4:1 B4:1 D5:1 G5:1 B5:2 G5:2 A5:2 G5:2 D6:3 .:1 C6:1 B5:1 A5:1 G5:1 A5:2 B5:2 G5:2 A5:2 B5:2 C6:2 D6:2 B5:2 G5:6",
    bass: "G2:2 G3:2 G2:2 G3:2 C3:2 C4:2 D3:2 D4:2 G2:2 G3:2 C3:2 D3:2 G2:2 D3:2 G2:2 G3:2 G2:4",
    arp: ".:16 D6:1 .:1 G6:1 .:1 B6:1 .:11",
    drums: "k.h.s.h.k.h.s.hhk.h.s.h.k.h.s.h.k.h.shhk.h.s.h.K...",
  },
  // 200 — horovod: lilting folk dance
  {
    name: "horovod",
    bpm: 176,
    lead: "A4:2 C5:1 E5:2 E5:1 D5:2 C5:1 B4:3 A4:2 C5:1 E5:2 A5:1 G5:2 E5:1 D5:3 F5:2 A5:1 C6:3 E5:2 G5:1 B5:3 A5:2 B5:1 C6:3 A5:6",
    bass: "A2:3 E3:3 A2:3 E3:3 F2:3 C3:3 E2:3 B2:3 A2:3 E3:3 A2:3 E3:3 A2:4",
    drums: "k..h..k..s..k..h..s..h..k..h..k..s..K..S..",
  },
  // 300 — snowball fight: cheeky staccato with a slide
  {
    name: "snowfight",
    bpm: 160,
    lead: "C5:1 .:1 C5:1 E5:1 G5:2 E5:1 .:1 G5:1 .:1 C6:2 G5:2 E5~:2 G5:2 C6:1 .:1 B5:1 .:1 A5:2 G5:2 F5:1 E5:1 D5:1 E5:1 G5:2 .:2 C6:2 B5:2 C6:6",
    bass: "C3:2 G2:2 C3:2 G2:2 G2:2 D3:2 G2:2 D3:2 A2:2 E3:2 F2:2 C3:2 C3:2 G2:2 G2:2 B2:2 C3:2 G2:2 C3:4",
    drums: "k.h.s.h.k.hhS.h.k.h.s.h.k.h.s.hhk.h.s.h.k.khs.h.K...S...",
  },
  // 400 — turbo sleigh: fast galloping ride
  {
    name: "turbo",
    bpm: 172,
    lead: "E5:1 E5:1 G5:1 E5:1 B5:2 A5:1 G5:1 E5:2 G5:1 A5:1 B5:2 D6:2 D5:1 D5:1 F#5:1 D5:1 A5:2 G5:1 F#5:1 E5:2 G5:2 B5:2 E6:2 D6:2 B5:2 A5:2 G5:2 B5:6",
    bass: "E2:1 E3:1 E2:1 E3:1 E2:1 E3:1 E2:1 E3:1 E2:1 E3:1 E2:1 E3:1 E2:1 E3:1 E2:1 E3:1 D2:1 D3:1 D2:1 D3:1 D2:1 D3:1 D2:1 D3:1 E2:1 E3:1 E2:1 E3:1 G2:1 G3:1 A2:1 A3:1 B2:1 B3:1 B2:1 B3:1 E2:2 B2:2 E2:4",
    drums: "k.hks.hkk.hks.hhk.hks.hkk.hks.hkk.hks.hkk.kks.hhK...S...",
  },
  // 500 — disco: four-on-the-floor funk
  {
    name: "disco",
    bpm: 144,
    lead: "A4:1 .:1 A4:1 C5:1 E5:2 D5:1 C5:1 A4:2 C5:2 E5:2 G5:2 D5:1 .:1 D5:1 F5:1 A5:2 G5:1 F5:1 G5:1 A5:1 G5:1 E5:1 D5:2 E5:2 A4:2 C5:2 A4:4",
    bass: "A2:1 A3:1 A2:1 A3:1 A2:1 A3:1 A2:1 A3:1 A2:1 A3:1 A2:1 A3:1 D2:1 D3:1 D2:1 D3:1 D2:1 D3:1 D2:1 D3:1 C3:1 C4:1 E2:1 E3:1 A2:1 A3:1 E2:1 E3:1 A2:4",
    arp: ".:2 E5:1 .:1 .:2 E5:1 .:1 .:2 G5:1 .:1 .:2 G5:1 .:1 .:2 F5:1 .:1 .:2 A5:1 .:1 .:2 G5:1 .:1 .:2 E5:1 .:5",
    drums: "k.h.k.shk.h.k.shk.h.k.shk.h.k.shk.hhk.sSK...",
  },
  // 600 — gift avalanche: tumbling runs that bounce back up
  {
    name: "avalanche",
    bpm: 156,
    lead: "G5:1 F5:1 E5:1 D5:1 C5:1 B4:1 A4:1 G4:1 C5:2 E5:2 G5:2 C6:2 B5:1 A5:1 G5:1 F5:1 E5:1 D5:1 C5:1 B4:1 C6:2 B5:1 C6:1 D6:2 E6:2 C6:2 G5:2 C6:6",
    bass: "C3:2 G2:2 C3:2 G2:2 C3:2 G2:2 E3:2 G3:2 G2:2 D3:2 G2:2 D3:2 A2:2 F2:2 G2:2 B2:2 C3:2 G2:2 C3:4",
    drums: "k.h.s.h.k.h.s.hhk.h.s.h.k.k.s.h.k.h.s.s.k.h.shhK...S...",
  },
  // 700 — snowman rock band: driving rock riff
  {
    name: "rock",
    bpm: 180,
    lead: "E4:2 E4:1 G4:1 A4:2 A#4:1 A4:1 G4:2 E4:2 D5:2 B4:2 E4:2 E4:1 G4:1 A4:2 C5:1 B4:1 A4:2 G4:2 E4:2 G4:2 B4:2 D5:2 E5:2 D5:2 B4:2 G4:2 E5:6",
    bass: "E2:2 E2:2 E2:2 E2:2 E2:2 E2:2 D3:2 B2:2 E2:2 E2:2 E2:2 E2:2 E2:2 E2:2 G2:2 A2:2 E2:2 G2:2 A2:2 B2:2 E2:2 B2:2 E2:4",
    arp: "E5:4 .:4 B4:4 .:4 E5:4 .:4 B4:4 .:4 E5:4 .:4 E5:6",
    drums: "k.h.S.h.k.k.S.h.k.h.S.h.k.k.S.hhk.h.S.h.k.k.S.S.K...S...",
  },
  // 800 — rocket: rising launch with a slide
  {
    name: "rocket",
    bpm: 164,
    lead: "D4:1 E4:1 F#4:1 G4:1 A4:1 B4:1 C#5:1 D5:1 E5:2 D5:1 E5:1 F#5:2 A5:2 D5~:4 D5:1 E5:1 F#5:1 G5:1 A5:1 B5:1 C#6:1 D6:1 E6:2 D6:2 A5:2 B5:2 A5:2 F#5:2 D6:6",
    bass: "D2:2 D2:2 D2:2 D2:2 D2:2 D2:2 A2:2 A2:2 D2:2 D2:2 D2:2 D2:2 G2:2 A2:2 D2:2 A2:2 D3:2 A2:2 D2:4",
    drums: "h.h.h.h.s.s.s.sSk.h.s.h.k.h.s.hhk.k.s.h.k.h.s.h.K...S...",
  },
  // 900 — midnight chimes and salute fanfare
  {
    name: "midnight",
    bpm: 150,
    lead: "E5:2 C5:2 D5:2 G4:2 E5:2 C5:2 D5:2 G4:2 C5:1 E5:1 G5:1 C6:1 G5:2 E5:2 A5:1 B5:1 C6:1 D6:1 E6:2 D6:2 G5:2 B5:2 C6:6",
    bass: "C3:4 G2:4 C3:4 G2:4 C3:2 G2:2 C3:2 G2:2 F2:2 G2:2 G2:2 G2:2 C3:2 G2:2 C3:4",
    drums: "k...s...k...s...k.h.s.h.k.h.s.h.k.k.s.s.K...",
  },
  // finale (1000) — legendary carnival medley
  {
    name: "legendary",
    bpm: 180,
    lead: "C5:1 C5:1 G5:1 G5:1 A5:1 A5:1 G5:2 F5:1 F5:1 E5:1 E5:1 D5:1 D5:1 C5:2 G5:2 F5:2 E5:2 D5:2 C5:2 E5:2 G5:2 C6:2 A5:2 F5:2 G5:2 E5:2 D5:2 B4:2 C5:6",
    bass: "C3:2 G2:2 C3:2 G2:2 F2:2 C3:2 F2:2 C3:2 G2:2 D3:2 G2:2 B2:2 C3:2 G2:2 C3:2 E3:2 F2:2 C3:2 G2:2 B2:2 C3:2 G2:2 C3:4",
    arp: ".:16 E6:1 G6:1 C7:1 G6:1 E6:1 G6:1 C7:2 .:8",
    drums: "k.h.s.h.k.h.s.h.k.h.s.h.k.h.s.hhk.h.s.h.k.k.s.s.k.h.s.hhK...S...",
  },
];

/** Song index for a milestone: 0..8 for 100..900 (cycling), 9 for every 1000. */
export function bonusSongIndex(milestone: number): number {
  if (milestone > 0 && milestone % 1000 === 0) return BONUS_CHIP_SONGS.length - 1;
  const n = BONUS_CHIP_SONGS.length - 1;
  return (((Math.floor(milestone / 100) - 1) % n) + n) % n;
}

const MUSIC_VOLUME = 0.4;

export type AudioMode = "all" | "sfx" | "off";

/** Cycle order of the SOUND button: everything → effects only → silent. */
export const AUDIO_MODES: readonly AudioMode[] = ["all", "sfx", "off"];

export function nextAudioMode(mode: AudioMode): AudioMode {
  return AUDIO_MODES[(AUDIO_MODES.indexOf(mode) + 1) % AUDIO_MODES.length]!;
}

export function musicOn(mode: AudioMode): boolean {
  return mode === "all";
}

export function sfxOn(mode: AudioMode): boolean {
  return mode === "all" || mode === "sfx";
}

export const MUSIC_VOLUME_STEP = 25;

/** Ping-pong music volume in 25% steps: 100 -> 75 -> 50 -> 25 -> 0 -> 25 -> ... -> 100 -> 75. */
export function nextMusicVolume(percent: number, direction: -1 | 1): { percent: number; direction: -1 | 1 } {
  let dir: -1 | 1 = direction;
  if (percent <= 0) dir = 1;
  else if (percent >= 100) dir = -1;
  const next = Math.max(0, Math.min(100, percent + dir * MUSIC_VOLUME_STEP));
  const nextDir: -1 | 1 = next <= 0 ? 1 : next >= 100 ? -1 : dir;
  return { percent: next, direction: nextDir };
}

export class PiezoAudio {
  private ctx: AudioContext | null = null;
  private mode: AudioMode = "all";
  private musicVolumePercent = 100;
  private trackIndex = 0;
  private style: MusicStyle = "8bit";
  /** Decoded buffers, keyed by `<style>/<id>`. Filled lazily, never all at once. */
  private bufferCache = new Map<string, AudioBuffer>();
  private pendingLoads = new Map<string, Promise<AudioBuffer>>();
  private musicSource: AudioBufferSourceNode | null = null;
  private musicGain: GainNode | null = null;
  /** Voices fading out after a style crossfade (kept so volume/duck still reach them). */
  private fadingVoices: { source: AudioBufferSourceNode; gain: GainNode }[] = [];
  /** Master bus for background music: ГРОМ volume, SOUND mode, ducking. */
  private musicBus: GainNode | null = null;
  private musicStarted = false;
  /** Incremented on every track/style request; stale async results are dropped. */
  private requestId = 0;
  private trackStartCtxTime = 0;
  private trackStartOffset = 0;
  private playingKey: string | null = null;
  private prefetchTimer: number | null = null;
  private held = false;
  private sfx = new Map<string, HTMLAudioElement>();
  private duckTimer: number | null = null;
  private ducked = false;
  private finaleEl: HTMLAudioElement | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private bonusBus: GainNode | null = null;
  private bonusNodes: AudioScheduledSourceNode[] = [];
  private bonusTimer: number | null = null;
  private bonusDucked = false;

  private playSfx(src: string, volume = 0.9): HTMLAudioElement | null {
    if (!this.sfxEnabled || this.held) return null;
    let el = this.sfx.get(src);
    if (!el) {
      el = new Audio(src);
      el.preload = "auto";
      this.sfx.set(src, el);
    }
    try {
      el.pause();
      el.currentTime = 0;
    } catch {
      // Not loaded yet.
    }
    el.volume = volume;
    void el.play().catch(() => undefined);
    return el;
  }

  santaAppear(): void {
    this.playSfx("./audio/santa_appear.mp3", 0.85);
  }

  baubleBreak(): void {
    this.playSfx("./audio/bauble_break.mp3", 0.95);
  }

  finale(): void {
    this.cancelFinale();
    const el = this.playSfx("./audio/ny_finale.mp3", 1);
    if (!el) return;
    this.finaleEl = el;
    // Hold the background music down for the whole finale so it is never masked.
    this.ducked = true;
    if (this.musicBus && this.ctx) this.musicBus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    // Resume BGM only after the finale has fully ended, plus a clean ~500 ms micropause.
    el.onended = () => {
      if (this.finaleEl !== el) return;
      this.finaleEl = null;
      if (this.duckTimer !== null) window.clearTimeout(this.duckTimer);
      this.duckTimer = window.setTimeout(() => {
        this.duckTimer = null;
        this.ducked = false;
        this.applyOutput(0.25);
      }, 900);
    };
  }

  /** Stop the finale and any pending BGM resume (new game started or sound muted). */
  cancelFinale(): void {
    this.stopBonusJingle();
    if (this.duckTimer !== null) {
      window.clearTimeout(this.duckTimer);
      this.duckTimer = null;
    }
    if (this.finaleEl) {
      this.finaleEl.onended = null;
      this.finaleEl.pause();
      this.finaleEl = null;
    }
    if (this.ducked) {
      this.ducked = false;
      this.applyOutput();
    }
  }

  /** Playful cartoon "boing-pop-ding!" sound when a half-bauble heals at 50-pt milestones. */
  healBauble(): void {
    if (!this.sfxEnabled || this.held) return;
    const ctx = this.ensure();
    const t0 = ctx.currentTime;

    // 1. Bouncy cartoon upward "bloop-boing!" sweep
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(290, t0);
    osc.frequency.exponentialRampToValueAtTime(760, t0 + 0.09);
    osc.frequency.exponentialRampToValueAtTime(520, t0 + 0.14);
    osc.frequency.exponentialRampToValueAtTime(1180, t0 + 0.22);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(0.22, t0 + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.26);

    // 2. Cheeky arcade "pop-ding!" sparkle on top
    this.beep(1046, 0.06, 0.11, "square", 0.14);
    this.beep(1568, 0.11, 0.12, "triangle", 0.21);
  }

  /** Short crystalline chime when the player catches a frost bauble. */
  playFrostCatch(): void {
    if (!this.sfxEnabled || this.held) return;
    const notes = [1568, 2093, 2637, 3136];
    notes.forEach((freq, i) => {
      const delay = i * 0.05;
      const duration = i === notes.length - 1 ? 0.19 : 0.15;
      this.beep(freq, duration, 0.055, i % 2 === 0 ? "sine" : "triangle", delay);
    });
  }

  /** Silly ascending-descending boing followed by a short jingle of sleigh bells. */
  playReindeerPeek(): void {
    if (!this.sfxEnabled || this.held) return;
    const ctx = this.ensure();
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(260, t0);
    osc.frequency.exponentialRampToValueAtTime(720, t0 + 0.11);
    osc.frequency.exponentialRampToValueAtTime(520, t0 + 0.15);
    osc.frequency.exponentialRampToValueAtTime(880, t0 + 0.20);
    osc.frequency.exponentialRampToValueAtTime(310, t0 + 0.33);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(0.075, t0 + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.06, t0 + 0.20);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.35);

    this.beep(2637, 0.055, 0.055, "triangle", 0.27);
    this.beep(3520, 0.05, 0.035, "sine", 0.29);
    this.beep(2349, 0.065, 0.05, "triangle", 0.34);
    this.beep(3136, 0.06, 0.035, "sine", 0.36);
    this.beep(2794, 0.07, 0.045, "triangle", 0.41);
  }

  /** Bouncy major-key arpeggio with an upward leap and a sparkling bell finish. */
  playSnegurochkaPeek(): void {
    if (!this.sfxEnabled || this.held) return;
    const arpeggio = [784, 988, 1175, 1568];
    arpeggio.forEach((freq, i) => {
      const delay = i * 0.055;
      this.beep(freq, 0.065, 0.035, "square", delay);
      this.beep(freq * 2, 0.055, 0.025, "triangle", delay);
    });
    // Playful downward bounce, then a leap to the ringing final notes.
    this.beep(1175, 0.06, 0.04, "square", 0.22);
    this.beep(1319, 0.06, 0.04, "square", 0.28);
    this.beep(2093, 0.20, 0.055, "triangle", 0.34);
    this.beep(2637, 0.16, 0.040, "sine", 0.36);
    this.beep(3136, 0.13, 0.030, "triangle", 0.40);
  }

  /** Playful 8-bit meow: pitch slides up, then down. */
  playCatPeek(): void {
    if (!this.sfxEnabled || this.held) return;
    const ctx = this.ensure();
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(420, t0);
    osc.frequency.exponentialRampToValueAtTime(780, t0 + 0.12);
    osc.frequency.exponentialRampToValueAtTime(360, t0 + 0.34);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(0.07, t0 + 0.02);
    amp.gain.exponentialRampToValueAtTime(0.05, t0 + 0.16);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.36);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.38);
  }

  /** Audible winter gust with a soft high-frequency rustle of snow. */
  playBlizzardStart(): void {
    if (!this.sfxEnabled || this.held) return;
    const ctx = this.ensure();
    const t0 = ctx.currentTime;
    const duration = 2.8;
    const length = Math.ceil(ctx.sampleRate * duration);

    const createNoise = (): AudioBufferSourceNode => {
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      return source;
    };

    const wind = createNoise();
    const bandpass = ctx.createBiquadFilter();
    bandpass.type = "bandpass";
    bandpass.Q.value = 2.2;
    bandpass.frequency.setValueAtTime(450, t0);
    bandpass.frequency.exponentialRampToValueAtTime(1250, t0 + 0.7);
    bandpass.frequency.exponentialRampToValueAtTime(650, t0 + 1.35);
    bandpass.frequency.exponentialRampToValueAtTime(950, t0 + 1.95);
    bandpass.frequency.exponentialRampToValueAtTime(400, t0 + duration);

    const windGain = ctx.createGain();
    windGain.gain.setValueAtTime(0, t0);
    windGain.gain.linearRampToValueAtTime(0.28, t0 + 0.55);
    windGain.gain.linearRampToValueAtTime(0.23, t0 + 1.35);
    windGain.gain.linearRampToValueAtTime(0.27, t0 + 1.9);
    windGain.gain.linearRampToValueAtTime(0, t0 + duration);
    wind.connect(bandpass);
    bandpass.connect(windGain);
    windGain.connect(ctx.destination);

    const snow = createNoise();
    const highpass = ctx.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.setValueAtTime(3600, t0);
    highpass.Q.value = 0.7;
    const snowGain = ctx.createGain();
    snowGain.gain.setValueAtTime(0, t0);
    snowGain.gain.linearRampToValueAtTime(0.035, t0 + 0.7);
    snowGain.gain.linearRampToValueAtTime(0.05, t0 + 1.15);
    snowGain.gain.linearRampToValueAtTime(0.032, t0 + 1.6);
    snowGain.gain.linearRampToValueAtTime(0.045, t0 + 2.0);
    snowGain.gain.linearRampToValueAtTime(0, t0 + duration);
    snow.connect(highpass);
    highpass.connect(snowGain);
    snowGain.connect(ctx.destination);

    for (const source of [wind, snow]) {
      source.start(t0);
      source.stop(t0 + duration);
    }
  }

  /** Happy golden coin / short fanfare for +5. */
  playGoldenCatch(): void {
    if (!this.sfxEnabled || this.held) return;
    this.beep(988, 0.07, 0.07, "square", 0);
    this.beep(1318, 0.07, 0.07, "square", 0.07);
    this.beep(1568, 0.08, 0.065, "triangle", 0.14);
    this.beep(2093, 0.16, 0.06, "sine", 0.21);
  }

  /** Sharp confetti pop followed by three rising success notes. */
  playCrackerDodge(): void {
    if (!this.sfxEnabled || this.held) return;
    const ctx = this.ensure();
    const t0 = ctx.currentTime;

    const pop = ctx.createOscillator();
    const popGain = ctx.createGain();
    pop.type = "sine";
    pop.frequency.setValueAtTime(600, t0);
    pop.frequency.exponentialRampToValueAtTime(150, t0 + 0.035);
    popGain.gain.setValueAtTime(0.0001, t0);
    popGain.gain.linearRampToValueAtTime(0.34, t0 + 0.002);
    popGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.039);
    pop.connect(popGain);
    popGain.connect(ctx.destination);
    pop.start(t0);
    pop.stop(t0 + 0.042);

    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.055), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(3200, t0);
    filter.Q.value = 0.8;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, t0);
    noiseGain.gain.linearRampToValueAtTime(0.45, t0 + 0.001);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.055);
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(t0);
    noise.stop(t0 + 0.055);

    [1046.5, 1318.5, 1568].forEach((freq, i) => {
      const delay = 0.065 + i * 0.075;
      const duration = i === 2 ? 0.16 : 0.09;
      this.beep(freq, duration, 0.12, "triangle", delay);
      this.beep(freq * 2, duration * 0.75, 0.035, "sine", delay);
    });
  }

  /** Punchy cartoon explosion when the player catches a cracker. */
  playCrackerBoom(): void {
    if (!this.sfxEnabled || this.held) return;
    const ctx = this.ensure();
    const t0 = ctx.currentTime;

    for (const type of ["triangle", "sawtooth"] as const) {
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(170, t0);
      osc.frequency.exponentialRampToValueAtTime(42, t0 + 0.2);
      amp.gain.setValueAtTime(0.0001, t0);
      amp.gain.linearRampToValueAtTime(type === "triangle" ? 0.34 : 0.12, t0 + 0.003);
      amp.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.21);
      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.22);
    }

    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.22), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      // Irregular sharp bursts give the explosion a crackling texture.
      const crackle = Math.random() < 0.08 ? 1 : 0.65;
      data[i] = (Math.random() * 2 - 1) * crackle + (Math.random() < 0.015 ? (Math.random() < 0.5 ? -0.8 : 0.8) : 0);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(4200, t0);
    filter.frequency.exponentialRampToValueAtTime(350, t0 + 0.22);
    filter.Q.value = 0.7;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, t0);
    noiseGain.gain.linearRampToValueAtTime(0.48, t0 + 0.002);
    noiseGain.gain.exponentialRampToValueAtTime(0.16, t0 + 0.08);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(t0);
    noise.stop(t0 + 0.22);
  }

  bonusJingle(): void {
    this.melody([784, 988, 1174, 1318, 1568], 0.08, 0.08);
  }

  get musicActive(): boolean {
    if (this.held) return false;
    return Boolean(this.musicSource) && this.musicEnabled;
  }

  get currentStyle(): MusicStyle {
    return this.style;
  }

  /** Debug/testing hook: keys of decoded buffers currently cached. */
  get cachedKeys(): string[] {
    return [...this.bufferCache.keys()];
  }

  get currentTrack(): number {
    return this.trackIndex;
  }

  get musicEnabled(): boolean {
    return musicOn(this.mode);
  }

  get sfxEnabled(): boolean {
    return sfxOn(this.mode);
  }

  getMode(): AudioMode {
    return this.mode;
  }

  setMode(mode: AudioMode): void {
    this.mode = mode;
    if (!this.sfxEnabled) {
      // Effects off: stop any playing effect and the finale, and lift its BGM ducking.
      this.cancelFinale();
      this.stopBonusJingle();
      for (const el of this.sfx.values()) el.pause();
    }
    this.applyOutput();
    if (this.musicEnabled && !this.held && this.musicStarted && !this.musicSource) {
      // Music switched back on after it was off (e.g. loaded while in "sfx" mode).
      void this.startMusic();
    }
  }

  cycleMode(): AudioMode {
    this.setMode(nextAudioMode(this.mode));
    return this.mode;
  }

  getMusicVolume(): number {
    return this.musicVolumePercent;
  }

  setMusicVolume(percent: number): void {
    const clamped = Math.max(0, Math.min(100, Math.round(percent / MUSIC_VOLUME_STEP) * MUSIC_VOLUME_STEP));
    this.musicVolumePercent = clamped;
    this.applyOutput();
  }

  private effectiveMusicVolume(): number {
    return MUSIC_VOLUME * (this.musicVolumePercent / 100);
  }

  pausePlayback(): void {
    this.held = true;
    this.stopBonusJingle();
    this.applyOutput();
    for (const el of this.sfx.values()) el.pause();
    if (this.ctx?.state === "running") void this.ctx.suspend();
  }

  async resumePlayback(): Promise<void> {
    this.held = false;
    if (this.ctx?.state === "suspended") {
      try {
        await this.ctx.resume();
      } catch {
        // Resume can wait for the next user gesture.
      }
    }
    this.applyOutput();
    if (this.musicEnabled && this.musicStarted) await this.startMusic();
  }

  private applyOutput(fadeSeconds = 0.03): void {
    const audible = this.musicEnabled && !this.held;
    const bus = this.musicBus;
    if (bus && this.ctx && this.ctx.state === "running") {
      const target = audible ? ((this.ducked || this.bonusDucked) ? 0 : this.effectiveMusicVolume()) : 0;
      bus.gain.setTargetAtTime(target, this.ctx.currentTime, fadeSeconds);
    }
  }

  private busTarget(): number {
    const audible = this.musicEnabled && !this.held;
    return audible ? ((this.ducked || this.bonusDucked) ? 0 : this.effectiveMusicVolume()) : 0;
  }

  private ensureBus(ctx: AudioContext): GainNode {
    if (!this.musicBus) {
      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = this.busTarget();
      this.musicBus.connect(ctx.destination);
    }
    return this.musicBus;
  }

  /** Selects a track (keeps the current style). Loads only that one file. */
  async setTrack(index: number): Promise<void> {
    const next = normalizeTrackIndex(index);
    if (next === this.trackIndex && this.playingKey === trackKey(next, this.style)) return;
    this.trackIndex = next;
    const id = ++this.requestId;
    if (this.musicStarted) await this.switchTo(next, this.style, id, false);
  }

  /** «Случайный»: random melody, never the current one; the style is kept. */
  async randomTrack(rng: () => number = Math.random): Promise<number> {
    const next = randomTrackIndex(this.trackIndex, rng);
    this.trackIndex = next;
    const id = ++this.requestId;
    if (this.musicStarted) await this.switchTo(next, this.style, id, false);
    return next;
  }

  /** «8-бит / Ретро»: same melody, other style, same playback position, 20 ms crossfade. */
  async setStyle(style: MusicStyle): Promise<MusicStyle> {
    if (!isMusicStyle(style)) return this.style;
    if (style === this.style && this.playingKey === trackKey(this.trackIndex, style)) return this.style;
    this.style = style;
    const id = ++this.requestId;
    if (this.musicStarted) await this.switchTo(this.trackIndex, style, id, true);
    return this.style;
  }

  async toggleStyle(): Promise<MusicStyle> {
    return this.setStyle(otherStyle(this.style));
  }

  private loadBuffer(index: number, style: MusicStyle): Promise<AudioBuffer> {
    const key = trackKey(index, style);
    const cached = this.bufferCache.get(key);
    if (cached) return Promise.resolve(cached);
    const pending = this.pendingLoads.get(key);
    if (pending) return pending;
    const ctx = this.ensure();
    const job = (async () => {
      const src = trackSrc(index, style);
      // Bypass the browser HTTP cache for the re-rendered 8-bit melodies (manifest v2).
      const response = await fetch(style === "8bit" ? `${src}?v=2` : src);
      if (!response.ok) throw new Error(`music fetch failed: ${response.status}`);
      const data = await response.arrayBuffer();
      const buffer = await ctx.decodeAudioData(data);
      this.bufferCache.set(key, buffer);
      return buffer;
    })().finally(() => {
      this.pendingLoads.delete(key);
    });
    this.pendingLoads.set(key, job);
    return job;
  }

  /** Loads the requested file and, if the request is still the latest, plays it. */
  private async switchTo(index: number, style: MusicStyle, id: number, keepPosition: boolean): Promise<void> {
    let buffer: AudioBuffer;
    try {
      buffer = await this.loadBuffer(index, style);
    } catch {
      return;
    }
    if (id !== this.requestId) return; // superseded by a newer click
    if (index !== this.trackIndex || style !== this.style) return;
    const key = trackKey(index, style);
    if (this.musicSource && this.playingKey === key) return;
    let offset = 0;
    if (keepPosition && this.musicSource && this.ctx) {
      offset = styleSwitchOffset(this.trackStartOffset, this.trackStartCtxTime, this.ctx.currentTime, buffer.duration);
      this.crossfadeTo(buffer, offset, key);
    } else {
      this.stopMusic();
      this.startVoice(buffer, 0, key, false);
    }
    this.schedulePrefetchPair(index, style);
  }

  private startVoice(buffer: AudioBuffer, offset: number, key: string, fadeIn: boolean): void {
    const ctx = this.ensure();
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    const now = ctx.currentTime;
    if (fadeIn) {
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(1, now + STYLE_CROSSFADE_SEC);
    } else {
      gain.gain.value = 1;
    }
    source.connect(gain);
    gain.connect(this.ensureBus(ctx));
    const safeOffset = buffer.duration > 0 ? offset % buffer.duration : 0;
    source.start(now, safeOffset);
    this.musicSource = source;
    this.musicGain = gain;
    this.trackStartCtxTime = now;
    this.trackStartOffset = safeOffset;
    this.playingKey = key;
  }

  private crossfadeTo(buffer: AudioBuffer, offset: number, key: string): void {
    const ctx = this.ensure();
    const oldSource = this.musicSource;
    const oldGain = this.musicGain;
    const now = ctx.currentTime;
    if (oldSource && oldGain) {
      try {
        oldGain.gain.cancelScheduledValues(now);
        oldGain.gain.setValueAtTime(oldGain.gain.value, now);
        oldGain.gain.linearRampToValueAtTime(0, now + STYLE_CROSSFADE_SEC);
        oldSource.stop(now + STYLE_CROSSFADE_SEC + 0.005);
      } catch {
        // Already stopped.
      }
      const voice = { source: oldSource, gain: oldGain };
      this.fadingVoices.push(voice);
      oldSource.onended = () => {
        try {
          oldSource.disconnect();
          oldGain.disconnect();
        } catch {
          // ignore
        }
        this.fadingVoices = this.fadingVoices.filter((v) => v !== voice);
      };
    }
    this.musicSource = null;
    this.musicGain = null;
    this.startVoice(buffer, offset, key, true);
  }

  /** Background, low priority: fetch the paired style of the current melody (one file). */
  private schedulePrefetchPair(index: number, style: MusicStyle): void {
    if (this.prefetchTimer !== null) {
      window.clearTimeout(this.prefetchTimer);
      this.prefetchTimer = null;
    }
    const pairStyle = otherStyle(style);
    if (this.bufferCache.has(trackKey(index, pairStyle))) return;
    this.prefetchTimer = window.setTimeout(() => {
      this.prefetchTimer = null;
      if (index !== this.trackIndex || style !== this.style) return;
      void this.loadBuffer(index, pairStyle).catch(() => undefined);
    }, 1500);
  }

  async unlock(): Promise<void> {
    const ctx = this.ensure();
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    await this.startMusic();
  }

  chuteTick(chute: ChuteId): void {
    this.beep(CHUTE_FREQ[chute], 0.045, 0.08, "square");
  }

  catchChirp(): void {
    this.beep(1174, 0.05, 0.1, "square");
    this.beep(1568, 0.07, 0.08, "square", 0.04);
  }

  missBuzz(): void {
    this.beep(196, 0.18, 0.12, "sawtooth");
    this.beep(147, 0.22, 0.1, "square", 0.08);
  }

  santaChime(): void {
    this.beep(988, 0.08, 0.07, "square");
    this.beep(1318, 0.1, 0.06, "square", 0.08);
  }

  /**
   * Plays the 8-bit bonus chiptune for a hundred-point milestone
   * (own song for 100..900, cycling afterwards; legendary medley on every 1000).
   */
  hundredFanfare(milestone = 100): void {
    this.stopBonusJingle();
    if (!this.sfxEnabled || this.held) return;
    const song = BONUS_CHIP_SONGS[bonusSongIndex(milestone)] ?? BONUS_CHIP_SONGS[0]!;
    const ctx = this.ensure();
    const bus = ctx.createGain();
    bus.gain.value = 1;
    bus.connect(ctx.destination);
    this.bonusBus = bus;
    const t0 = ctx.currentTime + 0.03;
    const step = 60 / song.bpm / 4;
    const duration = chipSongDuration(song);

    this.scheduleChipVoice(ctx, bus, song.lead, t0, step, "square", 0.085, 0.82);
    this.scheduleChipVoice(ctx, bus, song.bass, t0, step, "triangle", 0.2, 0.9);
    if (song.arp) this.scheduleChipVoice(ctx, bus, song.arp, t0, step, "square", 0.035, 0.5);
    this.scheduleChipDrums(ctx, bus, song.drums, t0, step);

    // Duck the background music for the whole jingle.
    this.bonusDucked = true;
    this.applyOutput(0.05);
    const waitMs = Math.ceil((0.03 + duration + 0.15) * 1000);
    this.bonusTimer = window.setTimeout(() => {
      this.bonusTimer = null;
      this.releaseBonusNodes();
      this.restoreBonusDuck();
    }, waitMs);
  }

  /** Immediately silences the bonus chiptune (skip, mute, pause, new game) and restores the music. */
  stopBonusJingle(): void {
    if (this.bonusTimer !== null) {
      window.clearTimeout(this.bonusTimer);
      this.bonusTimer = null;
    }
    if (this.bonusBus && this.ctx) {
      const now = this.ctx.currentTime;
      try {
        this.bonusBus.gain.cancelScheduledValues(now);
        this.bonusBus.gain.setTargetAtTime(0, now, 0.012);
      } catch {
        // Ignore param errors.
      }
      for (const node of this.bonusNodes) {
        try {
          node.stop(now + 0.05);
        } catch {
          // Already stopped.
        }
      }
      const bus = this.bonusBus;
      const nodes = this.bonusNodes;
      this.bonusBus = null;
      this.bonusNodes = [];
      window.setTimeout(() => {
        for (const node of nodes) {
          try {
            node.disconnect();
          } catch {
            // Ignore.
          }
        }
        try {
          bus.disconnect();
        } catch {
          // Ignore.
        }
      }, 120);
    }
    this.restoreBonusDuck();
  }

  get bonusJingleActive(): boolean {
    return this.bonusBus !== null;
  }

  private releaseBonusNodes(): void {
    for (const node of this.bonusNodes) {
      try {
        node.disconnect();
      } catch {
        // Ignore.
      }
    }
    this.bonusNodes = [];
    if (this.bonusBus) {
      try {
        this.bonusBus.disconnect();
      } catch {
        // Ignore.
      }
      this.bonusBus = null;
    }
  }

  private restoreBonusDuck(): void {
    if (!this.bonusDucked) return;
    this.bonusDucked = false;
    this.applyOutput(0.15);
  }

  private scheduleChipVoice(
    ctx: AudioContext,
    bus: GainNode,
    src: string,
    t0: number,
    step: number,
    type: OscillatorType,
    gain: number,
    sustain: number,
  ): void {
    const notes = parseNotes(src);
    let at = t0;
    notes.forEach((note, i) => {
      const dur = note.len * step;
      if (note.freq > 0) {
        const osc = ctx.createOscillator();
        const amp = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(note.freq, at);
        const next = notes[i + 1];
        if (note.slide && next && next.freq > 0) {
          osc.frequency.exponentialRampToValueAtTime(next.freq, at + dur * 0.95);
        } else if (type === "square" && dur > step * 1.5) {
          // Light NES-style vibrato on longer lead notes.
          osc.frequency.setValueAtTime(note.freq, at + dur * 0.35);
        }
        const play = Math.max(0.03, dur * sustain);
        amp.gain.setValueAtTime(0.0001, at);
        amp.gain.exponentialRampToValueAtTime(gain, at + 0.006);
        amp.gain.setValueAtTime(gain, at + Math.min(play * 0.6, 0.08));
        amp.gain.exponentialRampToValueAtTime(0.0001, at + play);
        osc.connect(amp);
        amp.connect(bus);
        osc.start(at);
        osc.stop(at + play + 0.02);
        this.bonusNodes.push(osc);
      }
      at += dur;
    });
  }

  private scheduleChipDrums(ctx: AudioContext, bus: GainNode, pattern: string, t0: number, step: number): void {
    for (let i = 0; i < pattern.length; i += 1) {
      const ch = pattern[i]!;
      const at = t0 + i * step;
      if (ch === "k" || ch === "K") {
        const osc = ctx.createOscillator();
        const amp = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(ch === "K" ? 180 : 150, at);
        osc.frequency.exponentialRampToValueAtTime(42, at + 0.11);
        amp.gain.setValueAtTime(0.32, at);
        amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.13);
        osc.connect(amp);
        amp.connect(bus);
        osc.start(at);
        osc.stop(at + 0.15);
        this.bonusNodes.push(osc);
      } else if (ch === "s" || ch === "S" || ch === "h") {
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBufferFor(ctx);
        const filter = ctx.createBiquadFilter();
        const amp = ctx.createGain();
        const snare = ch !== "h";
        filter.type = "highpass";
        filter.frequency.value = snare ? 1400 : 6500;
        const len = ch === "S" ? 0.22 : snare ? 0.11 : 0.035;
        const vol = ch === "S" ? 0.26 : snare ? 0.2 : 0.07;
        amp.gain.setValueAtTime(vol, at);
        amp.gain.exponentialRampToValueAtTime(0.0001, at + len);
        noise.connect(filter);
        filter.connect(amp);
        amp.connect(bus);
        noise.start(at);
        noise.stop(at + len + 0.01);
        this.bonusNodes.push(noise);
      }
    }
  }

  private noiseBufferFor(ctx: AudioContext): AudioBuffer {
    if (!this.noiseBuffer) {
      const length = Math.floor(ctx.sampleRate * 0.3);
      const buf = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;
    }
    return this.noiseBuffer;
  }

  bonusChime(): void {
    // 200/500 also clear broken baubles; don't pile the short chime over the bonus chiptune.
    if (this.bonusJingleActive) return;
    this.melody([523, 659, 784, 1046], 0.1, 0.09);
  }

  gameOverJingle(): void {
    this.melody([392, 349, 330, 262, 196], 0.16, 0.1);
  }

  buttonClick(): void {
    this.beep(1400, 0.025, 0.04, "square");
  }

  private async startMusic(): Promise<void> {
    this.musicStarted = true;
    if (this.musicSource) return;
    const id = ++this.requestId;
    await this.switchTo(this.trackIndex, this.style, id, false);
  }

  private stopMusic(): void {
    for (const voice of this.fadingVoices) {
      try {
        voice.source.stop();
      } catch {
        // Already stopped.
      }
      voice.source.disconnect();
      voice.gain.disconnect();
    }
    this.fadingVoices = [];
    if (this.musicSource) {
      try {
        this.musicSource.stop();
      } catch {
        // Already stopped.
      }
      this.musicSource.disconnect();
      this.musicSource = null;
    }
    this.musicGain?.disconnect();
    this.musicGain = null;
    this.playingKey = null;
  }

  private melody(notes: number[], step: number, gain: number): void {
    notes.forEach((freq, i) => this.beep(freq, step * 0.85, gain, "square", i * step));
  }

  private beep(
    freq: number,
    duration: number,
    gain: number,
    type: OscillatorType,
    delay = 0,
  ): void {
    if (!this.sfxEnabled || this.held) return;
    const ctx = this.ensure();
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  private ensure(): AudioContext {
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor!();
    }
    return this.ctx;
  }
}
