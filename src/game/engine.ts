import {
  CHUTES,
  activeChutes,
  chuteAt,
  chuteRow,
  chuteSide,
  emptyChutes,
  isGameOver,
  nextChute,
  stepCatcher,
  type ChuteId,
  type FrostBauble,
  type SpecialBauble,
  type GameKind,
  type GameSnapshot,
  type Phase,
  type Side,
} from "./types";

export interface EngineEvents {
  onChuteTick?: (chute: ChuteId) => void;
  onCatch?: () => void;
  onMissStart?: () => void;
  onSantaPeek?: () => void;
  onReindeerPeek?: () => void;
  onSnegurochkaPeek?: () => void;
  onCatPeek?: (side: Side) => void;
  onBlizzardStart?: () => void;
  onGoldenCatch?: () => void;
  onCrackerDodge?: () => void;
  onCrackerBoom?: () => void;
  onHundred?: (milestone: number) => void;
  onBonusClear?: () => void;
  onHalfHeal?: () => void;
  onFrostCatch?: () => void;
  onGameOver?: () => void;
}

export interface EngineOptions {
  rng?: () => number;
  now?: () => number;
  events?: EngineEvents;
}

const STEP_FRAME_MS = 18;
export const GLOBAL_EVENT_GAP_MIN_MS = 3000;
export const GLOBAL_EVENT_GAP_WINDOW_MS = 4000;
const SANTA_VISIBLE_MS = 10000;
const REINDEER_VISIBLE_MS = 10000;
const REINDEER_MIN_COOLDOWN_MS = 60000;
const REINDEER_RANDOM_WINDOW_MS = 30000;
const SANTA_MIN_HIDDEN_MS = 30000;
const SANTA_RANDOM_WINDOW_MS = 30000;
const SNEGUROCHKA_VISIBLE_MS = 10000;
const SNEGUROCHKA_MIN_COOLDOWN_MS = 90000;
const SNEGUROCHKA_RANDOM_WINDOW_MS = 50000;
const CAT_VISIBLE_MS = 8000;
const CAT_MIN_COOLDOWN_MS = 90000;
const CAT_RANDOM_WINDOW_MS = 50000;
const BLIZZARD_VISIBLE_MS = 10000;
const BLIZZARD_MIN_COOLDOWN_MS = 110000;
const BLIZZARD_RANDOM_WINDOW_MS = 50000;
const CRACKER_POP_MS = 650;
export const CRACKER_JUMP_MS = 300;
const MISS_PAUSE_MS = 1400;
const GAMEOVER_PAUSE_MS = 5600;
export const BONUS_SCENE_MS = 4500;
export const BONUS_SKIP_AFTER_MS = 1200;
const BONUS_GRACE_MS = 700;

export class EggEngine {
  phase: Phase = "idle";
  game: GameKind | null = null;
  score = 0;
  missCounter = 0;
  halfMiss = false;
  basket: ChuteId = "leftDown";
  chutes = emptyChutes();
  eggInDanger: ChuteId | null = null;
  crushedSide: Side | null = null;
  santaVisible = false;
  reindeerVisible = false;
  private reindeerTimer = 0;
  private reindeerCooldownMs = REINDEER_MIN_COOLDOWN_MS;
  snegurochkaVisible = false;
  private snegurochkaTimer = 0;
  private snegurochkaCooldownMs = SNEGUROCHKA_MIN_COOLDOWN_MS;
  catSide: Side | null = null;
  private catTimer = 0;
  private catCooldownMs = CAT_MIN_COOLDOWN_MS;
  blizzardActive = false;
  private blizzardTimer = 0;
  private blizzardCooldownMs = BLIZZARD_MIN_COOLDOWN_MS;
  goldenBauble: SpecialBauble | null = null;
  nextGoldenScore = 50;
  crackerBauble: SpecialBauble | null = null;
  nextCrackerScore = 20;
  crackerPopSide: Side | null = null;
  private crackerPopLeft = 0;
  jumpLeftMs = 0;
  waitLoopMax = 35;
  missRecoveryLeft = 0;
  frostBauble: FrostBauble | null = null;
  frostSlowLeftMs = 0;
  nextFrostScore = 40;
  spawnedEggCounter = 0;
  maxEggs = 2;
  currentHen: ChuteId = "rightUp";
  soundOn = true;
  bestA = 0;
  bestB = 0;
  missFlash = 0;
  catchFlash: ChuteId | null = null;
  bonusMilestone = 0;
  bonusElapsed = 0;
  sessionAttempts = 0;
  bestScore = 0;
  newRecord = false;
  private bestAtAttemptStart = 0;
  /** Baubles that reached the drop/catch point during the latest egg tick (invariant: <= 1). */
  dropsOnLastTick = 0;
  eggTicks = 0;

  private rng: () => number;
  private now: () => number;
  private events: EngineEvents;
  private lastSpawnedChute: ChuteId | null = null;
  private santaWasVisible = false;
  private stepAccum = 0;
  private pauseLeft = 0;
  private santaTimer = 0;
  private santaCooldownMs = SANTA_MIN_HIDDEN_MS;
  private globalEventGapLeftMs = 0;
  private playElapsedMs = 0;
  private catchFlashLeft = 0;
  private idleHenCounter = 0;

  constructor(options: EngineOptions = {}) {
    this.rng = options.rng ?? Math.random;
    this.now = options.now ?? (() => performance.now());
    this.events = options.events ?? {};
  }

  snapshot(): GameSnapshot {
    const chutes = emptyChutes();
    for (const chute of CHUTES) chutes[chute] = [...this.chutes[chute]];
    return {
      phase: this.phase,
      game: this.game,
      score: this.score,
      missCounter: this.missCounter,
      halfMiss: this.halfMiss,
      basket: this.basket,
      chutes,
      eggInDanger: this.eggInDanger,
      crushedSide: this.crushedSide,
      santaVisible: this.santaVisible,
      reindeerVisible: this.reindeerVisible,
      snegurochkaVisible: this.snegurochkaVisible,
      catSide: this.catSide,
      blizzardActive: this.blizzardActive,
      doubleScoreActive: this.snegurochkaVisible || this.blizzardActive,
      goldenBauble: this.goldenBauble ? { ...this.goldenBauble } : null,
      crackerBauble: this.crackerBauble ? { ...this.crackerBauble } : null,
      crackerPopSide: this.crackerPopSide,
      jumpLeftMs: this.jumpLeftMs,
      waitLoopMax: this.waitLoopMax,
      frostBauble: this.frostBauble ? { ...this.frostBauble } : null,
      frostSlowLeftMs: this.frostSlowLeftMs,
      effectiveWaitLoopMax: this.effectiveWaitLoopMax(),
      spawnedEggCounter: this.spawnedEggCounter,
      maxEggs: this.maxEggs,
      currentHen: this.currentHen,
      soundOn: this.soundOn,
      bestA: this.bestA,
      bestB: this.bestB,
      missFlash: this.missFlash,
      catchFlash: this.catchFlash,
      bonusMilestone: this.bonusMilestone,
      bonusElapsed: this.bonusElapsed,
      sessionAttempts: this.sessionAttempts,
      bestScore: Math.max(this.bestScore, this.bestA, this.bestB),
      newRecord: this.newRecord,
      playElapsedMs: this.playElapsedMs,
    };
  }

  setBests(bestA: number, bestB: number): void {
    this.bestA = bestA;
    this.bestB = bestB;
    this.bestScore = Math.max(this.bestScore, bestA, bestB);
  }

  setSound(on: boolean): void {
    this.soundOn = on;
  }

  toggleSound(): boolean {
    this.soundOn = !this.soundOn;
    return this.soundOn;
  }

  start(game: GameKind): void {
    this.sessionAttempts += 1;
    this.bestAtAttemptStart = Math.max(this.bestScore, this.bestA, this.bestB);
    this.newRecord = false;
    this.game = game;
    this.phase = "playing";
    this.score = 0;
    this.missCounter = 0;
    this.halfMiss = false;
    this.clearEggs();
    this.lastSpawnedChute = null;
    this.crushedSide = null;
    this.computeMaxEggs();
    this.currentHen = this.randomHen();
    this.waitLoopMax = 35;
    this.basket = "rightDown";
    this.stepAccum = 0;
    this.pauseLeft = 0;
    this.catchFlash = null;
    this.santaTimer = 0;
    this.playElapsedMs = 0;
    this.santaVisible = false;
    this.bonusMilestone = 0;
    this.bonusElapsed = 0;
    this.dropsOnLastTick = 0;
    this.missRecoveryLeft = 0;
    this.frostBauble = null;
    this.frostSlowLeftMs = 0;
    this.nextFrostScore = 40 + Math.floor(this.rng() * 31);
    this.reindeerVisible = false;
    this.reindeerTimer = 0;
    this.reindeerCooldownMs = 20000 + Math.floor(this.rng() * 80000);
    this.santaCooldownMs = 15000 + Math.floor(this.rng() * 55000);
    this.snegurochkaVisible = false;
    this.snegurochkaTimer = 0;
    this.snegurochkaCooldownMs = 20000 + Math.floor(this.rng() * 100000);
    this.catSide = null;
    this.catTimer = 0;
    this.catCooldownMs = 25000 + Math.floor(this.rng() * 95000);
    this.blizzardActive = false;
    this.blizzardTimer = 0;
    this.blizzardCooldownMs = 30000 + Math.floor(this.rng() * 110000);
    this.globalEventGapLeftMs = 0;
    this.goldenBauble = null;
    this.nextGoldenScore = 50 + Math.floor(this.rng() * 31);
    this.crackerBauble = null;
    this.nextCrackerScore = 20 + Math.floor(this.rng() * 21);
    this.crackerPopSide = null;
    this.crackerPopLeft = 0;
    this.jumpLeftMs = 0;
  }

  private randomCooldown(minMs: number, windowMs: number): number {
    return minMs + Math.floor(this.rng() * windowMs);
  }

  private hasActiveGlobalEvent(): boolean {
    return this.santaVisible || this.reindeerVisible || this.snegurochkaVisible || this.catSide !== null || this.blizzardActive;
  }

  private canStartGlobalEvent(): boolean {
    return !this.hasActiveGlobalEvent() && this.globalEventGapLeftMs <= 0;
  }

  private clearGlobalEvents(): void {
    this.santaVisible = false;
    this.santaTimer = 0;
    this.reindeerVisible = false;
    this.reindeerTimer = 0;
    this.snegurochkaVisible = false;
    this.snegurochkaTimer = 0;
    this.catSide = null;
    this.catTimer = 0;
    this.blizzardActive = false;
    this.blizzardTimer = 0;
  }

  private updateSnegurochka(dtMs: number): void {
    if (this.snegurochkaVisible) {
      this.snegurochkaTimer += dtMs;
      if (this.snegurochkaTimer >= SNEGUROCHKA_VISIBLE_MS) {
        this.globalEventGapLeftMs = GLOBAL_EVENT_GAP_MIN_MS + Math.floor(this.rng() * GLOBAL_EVENT_GAP_WINDOW_MS);
        this.snegurochkaVisible = false;
        this.snegurochkaTimer = 0;
        this.snegurochkaCooldownMs = this.randomCooldown(SNEGUROCHKA_MIN_COOLDOWN_MS, SNEGUROCHKA_RANDOM_WINDOW_MS);
      }
      return;
    }
    this.snegurochkaTimer += dtMs;
    if (this.snegurochkaTimer >= this.snegurochkaCooldownMs && this.canStartGlobalEvent()) {
      this.snegurochkaVisible = true;
      this.snegurochkaTimer = 0;
      this.events.onSnegurochkaPeek?.();
    }
  }

  private updateCat(dtMs: number): void {
    if (this.catSide !== null) {
      this.catTimer += dtMs;
      if (this.catTimer >= CAT_VISIBLE_MS) {
        this.globalEventGapLeftMs = GLOBAL_EVENT_GAP_MIN_MS + Math.floor(this.rng() * GLOBAL_EVENT_GAP_WINDOW_MS);
        this.catSide = null;
        this.catTimer = 0;
        this.catCooldownMs = this.randomCooldown(CAT_MIN_COOLDOWN_MS, CAT_RANDOM_WINDOW_MS);
      }
      return;
    }
    this.catTimer += dtMs;
    if (this.catTimer >= this.catCooldownMs && this.canStartGlobalEvent()) {
      this.catSide = this.rng() < 0.5 ? "left" : "right";
      this.catTimer = 0;
      this.events.onCatPeek?.(this.catSide);
    }
  }

  private updateBlizzard(dtMs: number): void {
    if (this.blizzardActive) {
      this.blizzardTimer += dtMs;
      if (this.blizzardTimer >= BLIZZARD_VISIBLE_MS) {
        this.globalEventGapLeftMs = GLOBAL_EVENT_GAP_MIN_MS + Math.floor(this.rng() * GLOBAL_EVENT_GAP_WINDOW_MS);
        this.blizzardActive = false;
        this.blizzardTimer = 0;
        this.blizzardCooldownMs = this.randomCooldown(BLIZZARD_MIN_COOLDOWN_MS, BLIZZARD_RANDOM_WINDOW_MS);
      }
      return;
    }
    this.blizzardTimer += dtMs;
    if (this.blizzardTimer >= this.blizzardCooldownMs && this.canStartGlobalEvent()) {
      this.blizzardActive = true;
      this.blizzardTimer = 0;
      this.events.onBlizzardStart?.();
    }
  }

  isCrackerInDanger(): boolean {
    return (
      this.crackerBauble !== null &&
      this.eggInDanger !== null &&
      this.crackerBauble.chute === this.eggInDanger &&
      this.crackerBauble.index === 5
    );
  }

  private advanceSpecial(special: SpecialBauble | null, eggs: boolean[]): void {
    if (!special || special.chute !== this.currentHen) return;
    if (special.index === 4 && eggs[4]) special.index = 5;
    else if (special.index < 4) special.index += 1;
  }

  private awardPoints(count: number): void {
    for (let i = 0; i < count; i += 1) this.applyScore();
  }

  private dodgeCracker(): void {
    const chute = this.eggInDanger;
    if (!chute) return;
    this.spawnedEggCounter = Math.max(0, this.spawnedEggCounter - 1);
    const side = chuteSide(chute);
    this.eggInDanger = null;
    this.crackerBauble = null;
    this.crackerPopSide = side;
    this.crackerPopLeft = CRACKER_POP_MS;
    // The missed cracker startles the player: move one active branch up on the same side.
    const playerRow = chuteRow(this.basket);
    const topRow = this.game === "B" ? 0 : 1;
    if (playerRow > topRow) {
      this.basket = chuteAt(chuteSide(this.basket), playerRow - 1);
    }
    this.jumpLeftMs = CRACKER_JUMP_MS;
    this.awardPoints(3);
    this.events.onCrackerDodge?.();
  }

  private boomCracker(): void {
    const chute = this.eggInDanger;
    if (!chute) return;
    this.crackerBauble = null;
    this.eggInDanger = null;
    this.crushedSide = chuteSide(chute);
    this.clearEggs();
    this.phase = "miss";
    this.pauseLeft = MISS_PAUSE_MS;
    this.missFlash = 0;
    if (this.halfMiss) {
      this.halfMiss = false;
    } else {
      this.missCounter += 1;
      this.halfMiss = true;
    }
    this.missRecoveryLeft = 10;
    this.events.onCrackerBoom?.();
  }

  private randomSantaCooldown(): number {
    return SANTA_MIN_HIDDEN_MS + Math.floor(this.rng() * SANTA_RANDOM_WINDOW_MS);
  }

  private randomReindeerCooldown(): number {
    return REINDEER_MIN_COOLDOWN_MS + Math.floor(this.rng() * REINDEER_RANDOM_WINDOW_MS);
  }

  private updateReindeer(dtMs: number): void {
    if (this.reindeerVisible) {
      this.reindeerTimer += dtMs;
      if (this.reindeerTimer >= REINDEER_VISIBLE_MS) {
        this.globalEventGapLeftMs = GLOBAL_EVENT_GAP_MIN_MS + Math.floor(this.rng() * GLOBAL_EVENT_GAP_WINDOW_MS);
        this.reindeerVisible = false;
        this.reindeerTimer = 0;
        this.reindeerCooldownMs = this.randomReindeerCooldown();
      }
    } else {
      this.reindeerTimer += dtMs;
      if (this.reindeerTimer >= this.reindeerCooldownMs && this.canStartGlobalEvent()) {
        this.reindeerVisible = true;
        this.reindeerTimer = 0;
        this.events.onReindeerPeek?.();
      }
    }
  }

  effectiveWaitLoopMax(): number {
    const santaBonus = this.santaVisible ? 4 : 0;
    const missBonus = this.missRecoveryLeft > 0 ? 3 : 0;
    const frostBonus = this.frostSlowLeftMs > 0 ? 5 : 0;
    const totalBonus = Math.min(7, santaBonus + missBonus + frostBonus);
    const result = totalBonus === 0
      ? this.waitLoopMax
      : Math.max(this.waitLoopMax, Math.min(36, this.waitLoopMax + totalBonus));
    if (this.reindeerVisible) {
      const target = Math.round((result + 1) * 0.85) - 1;
      return Math.max(12, target);
    }
    return result;
  }

  private resetTempoRelief(): void {
    this.missRecoveryLeft = 0;
    this.frostBauble = null;
    this.frostSlowLeftMs = 0;
    this.reindeerVisible = false;
    this.reindeerTimer = 0;
    this.snegurochkaVisible = false;
    this.snegurochkaTimer = 0;
    this.catSide = null;
    this.catTimer = 0;
    this.blizzardActive = false;
    this.blizzardTimer = 0;
    this.crackerPopSide = null;
    this.crackerPopLeft = 0;
  }

  setBasket(position: ChuteId): void {
    if (this.phase === "bonus") {
      this.basket = position;
      return;
    }
    if (this.phase !== "playing" && this.phase !== "miss") return;
    if (this.basket === position) return;
    this.basket = position;
    this.tryCatch();
  }

  moveCatcher(side: Side, dir: "up" | "down"): void {
    this.setBasket(stepCatcher(this.basket, side, dir));
  }

  update(dtMs: number): void {
    if (!(dtMs > 0)) return;
    if (this.phase !== "idle" && this.phase !== "gameover") {
      this.playElapsedMs += dtMs;
    }
    if (this.phase === "playing" && this.frostSlowLeftMs > 0) {
      this.frostSlowLeftMs = Math.max(0, this.frostSlowLeftMs - dtMs);
    }
    if (this.phase === "playing") {
      this.globalEventGapLeftMs = Math.max(0, this.globalEventGapLeftMs - dtMs);
      if (this.santaVisible) {
        this.santaTimer += dtMs;
        if (this.santaTimer >= SANTA_VISIBLE_MS) {
          this.globalEventGapLeftMs = GLOBAL_EVENT_GAP_MIN_MS + Math.floor(this.rng() * GLOBAL_EVENT_GAP_WINDOW_MS);
          this.santaVisible = false;
          this.santaCooldownMs = this.randomSantaCooldown();
          this.santaTimer = Math.min(this.santaCooldownMs, this.santaTimer - SANTA_VISIBLE_MS);
        }
      } else {
        this.santaTimer = Math.min(this.santaCooldownMs, this.santaTimer + dtMs);
        if (this.santaTimer >= this.santaCooldownMs && this.canStartGlobalEvent()) {
          this.santaVisible = true;
          this.santaTimer = 0;
          this.events.onSantaPeek?.();
        }
      }
      if (this.santaVisible && this.reindeerVisible) {
        // Defensive guard for manually forced debug states.
        this.reindeerVisible = false;
        this.reindeerTimer = 0;
        this.reindeerCooldownMs = this.randomReindeerCooldown();
      } else {
        this.updateReindeer(dtMs);
      }
      this.updateSnegurochka(dtMs);
      this.updateCat(dtMs);
      this.updateBlizzard(dtMs);
    }

    if (this.jumpLeftMs > 0) {
      this.jumpLeftMs = Math.max(0, this.jumpLeftMs - dtMs);
    }

    if (this.crackerPopLeft > 0) {
      this.crackerPopLeft = Math.max(0, this.crackerPopLeft - dtMs);
      if (this.crackerPopLeft === 0) this.crackerPopSide = null;
    }

    if (this.catchFlashLeft > 0) {
      this.catchFlashLeft -= dtMs;
      if (this.catchFlashLeft <= 0) this.catchFlash = null;
    }

    if (this.phase === "bonus") {
      this.bonusElapsed += dtMs;
      if (this.bonusElapsed >= BONUS_SCENE_MS) this.endBonus();
      return;
    }

    if (this.phase === "miss" || this.phase === "gameover") {
      this.pauseLeft -= dtMs;
      this.missFlash += dtMs;
      if (this.pauseLeft <= 0) {
        if (this.phase === "gameover") {
          this.phase = "idle";
          this.jumpLeftMs = 0;
          this.game = null;
          this.clearEggs();
          this.crushedSide = null;
        } else if (isGameOver(this.missCounter, this.halfMiss)) {
          this.phase = "gameover";
          this.jumpLeftMs = 0;
          this.resetTempoRelief();
          this.clearGlobalEvents();
          this.globalEventGapLeftMs = 0;
          this.pauseLeft = GAMEOVER_PAUSE_MS;
          this.events.onGameOver?.();
        } else {
          this.phase = "playing";
          this.crushedSide = null;
        }
      }
      return;
    }

    if (this.phase !== "playing") return;

    this.stepAccum += dtMs;
    const interval = (this.effectiveWaitLoopMax() + 1) * STEP_FRAME_MS;
    while (this.stepAccum >= interval && this.phase === "playing") {
      this.stepAccum -= interval;
      this.advanceEggs();
    }
  }

  /** Player tap/key during a bonus scene: continue once ~1.2 s have passed. */
  skipBonus(): boolean {
    if (this.phase !== "bonus" || this.bonusElapsed < BONUS_SKIP_AFTER_MS) return false;
    this.endBonus();
    return true;
  }

  get bonusActive(): boolean {
    return this.phase === "bonus";
  }

  private endBonus(): void {
    this.phase = "playing";
    this.bonusElapsed = 0;
    // Give the player a short grace period: the next egg tick waits at least BONUS_GRACE_MS.
    const interval = (this.effectiveWaitLoopMax() + 1) * STEP_FRAME_MS;
    this.stepAccum = Math.min(this.stepAccum, Math.max(0, interval - BONUS_GRACE_MS));
  }

  /** Force a miss for tests / debug. */
  debugForceMiss(chute: ChuteId = "leftUp"): void {
    if (this.phase !== "playing") return;
    this.eggInDanger = chute;
    this.basket = chute === "leftUp" ? "rightDown" : "leftUp";
    this.crushEgg();
  }

  debugSetSanta(visible: boolean): void {
    if (!visible && this.santaVisible) this.globalEventGapLeftMs = GLOBAL_EVENT_GAP_MIN_MS + Math.floor(this.rng() * GLOBAL_EVENT_GAP_WINDOW_MS);
    this.santaVisible = visible;
    if (visible) {
      this.reindeerVisible = false;
      this.snegurochkaVisible = false;
      this.catSide = null;
      this.blizzardActive = false;
    }
  }

  debugSetReindeer(visible: boolean): void {
    if (!visible && this.reindeerVisible) this.globalEventGapLeftMs = GLOBAL_EVENT_GAP_MIN_MS + Math.floor(this.rng() * GLOBAL_EVENT_GAP_WINDOW_MS);
    this.reindeerVisible = visible;
    this.reindeerTimer = 0;
    if (visible) {
      this.santaVisible = false;
      this.snegurochkaVisible = false;
      this.catSide = null;
      this.blizzardActive = false;
    } else {
      this.reindeerCooldownMs = this.randomReindeerCooldown();
    }
  }

  debugSetSnegurochka(visible: boolean): void {
    if (!visible && this.snegurochkaVisible) this.globalEventGapLeftMs = GLOBAL_EVENT_GAP_MIN_MS + Math.floor(this.rng() * GLOBAL_EVENT_GAP_WINDOW_MS);
    if (visible) {
      this.clearGlobalEvents();
      this.snegurochkaVisible = true;
    } else {
      this.snegurochkaVisible = false;
      this.snegurochkaTimer = 0;
      this.snegurochkaCooldownMs = this.randomCooldown(SNEGUROCHKA_MIN_COOLDOWN_MS, SNEGUROCHKA_RANDOM_WINDOW_MS);
    }
  }

  debugSetCat(side: Side | null): void {
    if (!side && this.catSide !== null) this.globalEventGapLeftMs = GLOBAL_EVENT_GAP_MIN_MS + Math.floor(this.rng() * GLOBAL_EVENT_GAP_WINDOW_MS);
    if (side) {
      this.clearGlobalEvents();
      this.catSide = side;
      this.catTimer = 0;
    } else {
      this.catSide = null;
      this.catTimer = 0;
      this.catCooldownMs = this.randomCooldown(CAT_MIN_COOLDOWN_MS, CAT_RANDOM_WINDOW_MS);
    }
  }

  debugSetBlizzard(active: boolean): void {
    if (!active && this.blizzardActive) this.globalEventGapLeftMs = GLOBAL_EVENT_GAP_MIN_MS + Math.floor(this.rng() * GLOBAL_EVENT_GAP_WINDOW_MS);
    if (active) {
      this.clearGlobalEvents();
      this.blizzardActive = true;
      this.blizzardTimer = 0;
    } else {
      this.blizzardActive = false;
      this.blizzardTimer = 0;
      this.blizzardCooldownMs = this.randomCooldown(BLIZZARD_MIN_COOLDOWN_MS, BLIZZARD_RANDOM_WINDOW_MS);
    }
  }

  debugSetScore(score: number): void {
    this.score = score;
    this.computeMaxEggs();
  }

  liveChutes(): readonly ChuteId[] {
    return activeChutes(this.game, this.score);
  }

  private advanceEggs(): void {
    this.eggTicks += 1;
    this.dropsOnLastTick = 0;
    if (this.eggInDanger) {
      // The bauble that reached the drop point on the previous tick is evaluated now.
      this.dropsOnLastTick = 1;
      if (this.isCrackerInDanger()) {
        this.dodgeCracker();
        return;
      }
      this.crushEgg();
      return;
    }

    const pool = this.liveChutes();
    if (!pool.includes(this.currentHen)) this.currentHen = pool[0]!;

    this.idleHenCounter = 0;
    for (let guard = 0; guard < pool.length; guard += 1) {
      const ticked = this.shiftCurrentHen();
      const spawnedChute = this.maybeSpawn();
      if (!ticked && spawnedChute) this.events.onChuteTick?.(spawnedChute);
      const anyActivity =
        ticked ||
        spawnedChute !== null ||
        this.chutes[this.currentHen].some(Boolean) ||
        this.eggInDanger === this.currentHen;
      if (anyActivity) {
        this.idleHenCounter = 0;
        this.tryCatch();
      } else {
        this.idleHenCounter += 1;
      }
      this.currentHen = nextChute(this.currentHen, pool);
      if (this.idleHenCounter === 0) break;
    }
  }

  private shiftCurrentHen(): boolean {
    const eggs = this.chutes[this.currentHen];
    if (eggs[4]) {
      if (this.eggInDanger && this.eggInDanger !== this.currentHen) return false;
      this.eggInDanger = this.currentHen;
      this.dropsOnLastTick += 1;
    }
    if (this.frostBauble && this.frostBauble.chute === this.currentHen) {
      if (this.frostBauble.index === 4 && eggs[4]) {
        this.frostBauble.index = 5;
      } else if (this.frostBauble.index < 4) {
        this.frostBauble.index += 1;
      }
    }
    this.advanceSpecial(this.goldenBauble, eggs);
    this.advanceSpecial(this.crackerBauble, eggs);
    const ticked = eggs.some(Boolean);
    if (ticked) {
      this.events.onChuteTick?.(this.currentHen);
    }
    for (let i = 4; i >= 1; i -= 1) {
      eggs[i] = eggs[i - 1]!;
    }
    eggs[0] = false;
    return ticked;
  }

  private maybeSpawn(): ChuteId | null {
    const limit = this.blizzardActive ? Math.min(8, this.maxEggs + 1) : this.maxEggs;
    if (this.spawnedEggCounter >= limit) return null;
    if (this.spawnedEggCounter > 0 && !this.randomBit()) return null;
    const pool = this.liveChutes();
    let eligible = pool.filter((c) => !this.chutes[c][0]);
    if (this.catSide !== null) eligible = eligible.filter((c) => chuteSide(c) === this.catSide);
    if (eligible.length === 0) return null;
    const withoutRepeat = eligible.filter((c) => c !== this.lastSpawnedChute);
    const candidates = withoutRepeat.length > 0 ? withoutRepeat : eligible;
    const target = candidates[Math.floor(this.rng() * candidates.length) % candidates.length]!;
    this.chutes[target][0] = true;
    this.spawnedEggCounter += 1;
    this.lastSpawnedChute = target;
    let specialPlaced = false;
    if (this.frostBauble === null && this.frostSlowLeftMs <= 0 && this.score >= this.nextFrostScore) {
      this.frostBauble = { chute: target, index: 0 };
      this.nextFrostScore = this.score + 40 + Math.floor(this.rng() * 31);
      specialPlaced = true;
    }
    if (!specialPlaced && this.goldenBauble === null && this.score >= this.nextGoldenScore) {
      this.goldenBauble = { chute: target, index: 0 };
      this.nextGoldenScore = this.score + 50 + Math.floor(this.rng() * 31);
      specialPlaced = true;
    }
    if (!specialPlaced && this.crackerBauble === null && this.score >= this.nextCrackerScore) {
      this.crackerBauble = { chute: target, index: 0 };
      this.nextCrackerScore = this.score + 20 + Math.floor(this.rng() * 21);
    }
    return target;
  }

  private tryCatch(): void {
    if (!this.eggInDanger) return;
    if (this.eggInDanger !== this.basket) return;
    if (this.isCrackerInDanger()) {
      this.boomCracker();
      return;
    }
    const caughtFrost =
      this.frostBauble !== null &&
      this.frostBauble.chute === this.eggInDanger &&
      this.frostBauble.index === 5;
    const caughtGolden =
      this.goldenBauble !== null &&
      this.goldenBauble.chute === this.eggInDanger &&
      this.goldenBauble.index === 5;
    if (this.missRecoveryLeft > 0) this.missRecoveryLeft -= 1;
    if (caughtFrost) {
      this.frostBauble = null;
      this.frostSlowLeftMs = 12000;
    }
    if (caughtGolden) this.goldenBauble = null;
    this.spawnedEggCounter = Math.max(0, this.spawnedEggCounter - 1);
    this.catchFlash = this.eggInDanger;
    this.catchFlashLeft = 180;
    this.eggInDanger = null;
    if (caughtGolden) {
      this.awardPoints(5);
      this.events.onCatch?.();
      this.events.onGoldenCatch?.();
    } else {
      this.applyScore();
      if (this.snegurochkaVisible || this.blizzardActive) this.applyScore();
      this.events.onCatch?.();
    }
    if (caughtFrost) this.events.onFrostCatch?.();
  }

  private crushEgg(): void {
    const chute = this.eggInDanger;
    if (!chute) return;
    this.crushedSide = chuteSide(chute);
    this.santaWasVisible = this.santaVisible;
    this.eggInDanger = null;
    this.clearEggs();
    this.missRecoveryLeft = 10;
    this.phase = "miss";
    this.pauseLeft = MISS_PAUSE_MS;
    this.missFlash = 0;
    this.applyMiss();
    this.events.onMissStart?.();
  }

  private applyMiss(): void {
    if (this.santaWasVisible) {
      if (this.halfMiss) {
        this.halfMiss = false;
      } else {
        this.missCounter += 1;
        this.halfMiss = true;
      }
    } else if (this.missCounter >= 3 && this.halfMiss) {
      this.halfMiss = false;
    } else {
      this.missCounter += 1;
    }
  }

  private healFullMiss(): void {
    if (this.missCounter <= 0) {
      this.halfMiss = false;
      return;
    }
    this.missCounter -= 1;
    if (this.missCounter === 0) this.halfMiss = false;
    this.events.onHalfHeal?.();
  }

  private applyScore(): void {
    const previous = this.score;
    this.score = this.score >= 9999 ? 0 : this.score + 1;

    const prevHundreds = Math.floor(previous / 100);
    const nextHundreds = Math.floor(this.score / 100);
    const prevTwenties = Math.floor(previous / 20);
    const nextTwenties = Math.floor(this.score / 20);

    if (prevHundreds !== nextHundreds) {
      if (nextHundreds % 10 !== 9) {
        this.waitLoopMax = Math.min(35, this.waitLoopMax + 2);
      }
      this.events.onHundred?.(this.score);
      if (this.score > 0 && this.score % 100 === 0) {
        this.bonusMilestone = this.score;
        this.bonusElapsed = 0;
        this.phase = "bonus";
      }
    } else if (prevTwenties !== nextTwenties) {
      this.waitLoopMax = Math.max(12, this.waitLoopMax - 1);
    }

    this.computeMaxEggs();

    if (this.score === 200 || this.score === 500) {
      this.missCounter = 0;
      this.halfMiss = false;
      this.events.onBonusClear?.();
    } else if (this.score > 0 && this.score % 50 === 0) {
      this.healFullMiss();
    }

    if (this.game === "A" && this.score > this.bestA) this.bestA = this.score;
    if (this.game === "B" && this.score > this.bestB) this.bestB = this.score;
    if (this.score > this.bestScore) this.bestScore = this.score;
    if (this.score > this.bestAtAttemptStart && this.score > 0) this.newRecord = true;
  }

  private computeMaxEggs(): void {
    const bonus = this.game === "B" ? 1 : 0;
    if (this.score >= 400) this.maxEggs = 6 + bonus;
    else if (this.score >= 220) this.maxEggs = 5 + bonus;
    else if (this.score >= 100) this.maxEggs = 4 + bonus;
    else if (this.score >= 40) this.maxEggs = 4;
    else if (this.score >= 10) this.maxEggs = 3;
    else this.maxEggs = 2;
  }

  private clearEggs(): void {
    this.chutes = emptyChutes();
    this.frostBauble = null;
    this.goldenBauble = null;
    this.crackerBauble = null;
    this.eggInDanger = null;
    this.spawnedEggCounter = 0;
    this.lastSpawnedChute = null;
  }

  private randomBit(): boolean {
    return this.rng() < (this.blizzardActive ? 0.55 : 0.375);
  }

  private randomHen(): ChuteId {
    const pool = this.liveChutes();
    const index = Math.floor(this.rng() * pool.length) % pool.length;
    return pool[index]!;
  }

  nowMs(): number {
    return this.now();
  }
}
