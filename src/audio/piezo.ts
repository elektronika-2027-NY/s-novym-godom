import type { ChuteId } from "../game/types";

const CHUTE_FREQ: Record<ChuteId, number> = {
  leftUp: 988,
  leftMid: 880,
  leftDown: 740,
  rightUp: 698,
  rightMid: 622,
  rightDown: 523,
};

const MUSIC_VOLUME = 0.4;

export const MUSIC_TRACKS = [
  { id: 0, title: "Классика", src: "./audio/ny_jingle_01_classic.mp3" },
  { id: 1, title: "Аркада", src: "./audio/ny_jingle_02_arcade.mp3" },
  { id: 2, title: "Вальс", src: "./audio/ny_jingle_03_waltz.mp3" },
  { id: 3, title: "Бубенцы", src: "./audio/ny_jingle_04_jingle_bells.mp3" },
] as const;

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
  private musicBuffer: AudioBuffer | null = null;
  private musicSource: AudioBufferSourceNode | null = null;
  private musicGain: GainNode | null = null;
  private musicEl: HTMLAudioElement | null = null;
  private musicStarted = false;
  private musicLoading: Promise<void> | null = null;
  private loadedSrc: string | null = null;
  private held = false;
  private sfx = new Map<string, HTMLAudioElement>();
  private duckTimer: number | null = null;
  private ducked = false;
  private finaleEl: HTMLAudioElement | null = null;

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
    if (this.musicGain && this.ctx) this.musicGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    if (this.musicEl) this.musicEl.volume = 0;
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

  bonusJingle(): void {
    this.melody([784, 988, 1174, 1318, 1568], 0.08, 0.08);
  }

  get musicActive(): boolean {
    if (this.held) return false;
    if (this.musicSource) return this.musicEnabled;
    return Boolean(this.musicEl && !this.musicEl.paused && !this.musicEl.muted);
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
      for (const el of this.sfx.values()) el.pause();
    }
    this.applyOutput();
    if (this.musicEnabled && !this.held && this.musicStarted && !this.musicSource && !(this.musicEl && !this.musicEl.paused)) {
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
    this.applyOutput();
    if (this.musicEl) this.musicEl.pause();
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
    if (this.musicGain && this.ctx && this.ctx.state === "running") {
      this.musicGain.gain.setTargetAtTime(audible ? (this.ducked ? 0 : this.effectiveMusicVolume()) : 0, this.ctx.currentTime, fadeSeconds);
    }
    if (this.musicEl) {
      this.musicEl.muted = !audible;
      this.musicEl.volume = audible ? (this.ducked ? 0 : this.effectiveMusicVolume()) : 0;
      if (audible && this.musicStarted) void this.musicEl.play().catch(() => undefined);
      if (!audible) this.musicEl.pause();
    }
  }

  async setTrack(index: number): Promise<void> {
    const next = ((index % MUSIC_TRACKS.length) + MUSIC_TRACKS.length) % MUSIC_TRACKS.length;
    if (next === this.trackIndex && this.loadedSrc === MUSIC_TRACKS[next]!.src) return;
    this.trackIndex = next;
    this.stopMusic();
    this.musicBuffer = null;
    this.loadedSrc = null;
    this.musicLoading = null;
    if (this.musicEl) {
      this.musicEl.pause();
      this.musicEl = null;
    }
    if (this.musicStarted) await this.startMusic();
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

  hundredFanfare(): void {
    this.melody([659, 784, 988], 0.09, 0.08);
  }

  bonusChime(): void {
    this.melody([523, 659, 784, 1046], 0.1, 0.09);
  }

  gameOverJingle(): void {
    this.melody([392, 349, 330, 262, 196], 0.16, 0.1);
  }

  buttonClick(): void {
    this.beep(1400, 0.025, 0.04, "square");
  }

  private currentSrc(): string {
    return MUSIC_TRACKS[this.trackIndex]!.src;
  }

  private async startMusic(): Promise<void> {
    this.musicStarted = true;
    if (this.musicSource || (this.musicEl && !this.musicEl.paused)) return;
    await this.loadMusic();
    if (this.musicBuffer) {
      this.playBufferLoop();
      return;
    }
    const el = this.ensureMusicElement();
    const audible = this.musicEnabled && !this.held;
    el.muted = !audible;
    el.volume = audible && !this.ducked ? this.effectiveMusicVolume() : 0;
    if (audible) {
      try {
        await el.play();
      } catch {
        // Autoplay can still fail until a later gesture.
      }
    }
  }

  private async loadMusic(): Promise<void> {
    const src = this.currentSrc();
    if ((this.musicBuffer || this.musicEl) && this.loadedSrc === src) return;
    if (this.musicLoading) {
      await this.musicLoading;
      return;
    }
    this.musicLoading = (async () => {
      try {
        const response = await fetch(src);
        const data = await response.arrayBuffer();
        this.musicBuffer = await this.ensure().decodeAudioData(data.slice(0));
        this.loadedSrc = src;
      } catch {
        this.ensureMusicElement();
        this.loadedSrc = src;
      }
    })();
    await this.musicLoading;
  }

  private playBufferLoop(): void {
    if (!this.musicBuffer || this.musicSource) return;
    const ctx = this.ensure();
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = this.musicBuffer;
    source.loop = true;
    gain.gain.value = this.musicEnabled && !this.held && !this.ducked ? this.effectiveMusicVolume() : 0;
    source.connect(gain);
    gain.connect(ctx.destination);
    source.start();
    this.musicSource = source;
    this.musicGain = gain;
  }

  private stopMusic(): void {
    if (this.musicSource) {
      try {
        this.musicSource.stop();
      } catch {
        // Already stopped.
      }
      this.musicSource.disconnect();
      this.musicSource = null;
    }
    this.musicGain = null;
  }

  private ensureMusicElement(): HTMLAudioElement {
    if (!this.musicEl) {
      const el = new Audio(this.currentSrc());
      el.loop = true;
      el.preload = "auto";
      el.volume = this.effectiveMusicVolume();
      this.musicEl = el;
    }
    return this.musicEl;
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
