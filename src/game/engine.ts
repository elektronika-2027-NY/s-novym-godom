import {
  CHUTES,
  activeChutes,
  chuteSide,
  emptyChutes,
  isGameOver,
  nextChute,
  stepCatcher,
  type ChuteId,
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
  onHundred?: () => void;
  onBonusClear?: () => void;
  onHalfHeal?: () => void;
  onGameOver?: () => void;
}

export interface EngineOptions {
  rng?: () => number;
  now?: () => number;
  events?: EngineEvents;
}

const STEP_FRAME_MS = 18;
const SANTA_VISIBLE_MS = 5000;
const SANTA_HIDDEN_MS = 15000;
const SANTA_TRIGGER_DELAY_MS = 7000;
const MISS_PAUSE_MS = 1400;
const GAMEOVER_PAUSE_MS = 5600;
export const BONUS_SCENE_MS = 3800;
export const BONUS_SKIP_AFTER_MS = 1200;
const BONUS_GRACE_MS = 700;
const SPAWN_GAP_TICKS = 2;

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
  waitLoopMax = 31;
  spawnedEggCounter = 0;
  maxEggs = 1;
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
  private lastSpawnTick = -10;

  private rng: () => number;
  private now: () => number;
  private events: EngineEvents;
  private randomSeed = 0;
  private santaWasVisible = false;
  private stepAccum = 0;
  private pauseLeft = 0;
  private santaTimer = 0;
  private santaPending = false;
  private santaDelayTimer = 0;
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
      waitLoopMax: this.waitLoopMax,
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
    this.crushedSide = null;
    this.computeMaxEggs();
    this.currentHen = this.randomHen();
    this.waitLoopMax = game === "A" ? 34 : 22;
    this.basket = "rightDown";
    this.stepAccum = 0;
    this.pauseLeft = 0;
    this.catchFlash = null;
    this.santaTimer = 0;
    this.santaPending = false;
    this.santaDelayTimer = 0;
    this.playElapsedMs = 0;
    this.santaVisible = false;
    this.bonusMilestone = 0;
    this.bonusElapsed = 0;
    this.dropsOnLastTick = 0;
    this.lastSpawnTick = -10;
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

  private activeBaubleCount(): number {
    let count = 0;
    for (const chute of CHUTES) {
      for (const active of this.chutes[chute]) {
        if (active) count += 1;
      }
    }
    return count;
  }

  private canSantaAppear(): boolean {
    return this.activeBaubleCount() >= 3;
  }

  update(dtMs: number): void {
    if (!(dtMs > 0)) return;
    if (this.phase !== "idle" && this.phase !== "gameover") {
      this.playElapsedMs += dtMs;
    }
    if (this.phase === "playing") {
      if (this.santaVisible) {
        this.santaTimer += dtMs;
        if (this.santaTimer >= SANTA_VISIBLE_MS) {
          this.santaVisible = false;
          this.santaPending = false;
          this.santaDelayTimer = 0;
          this.santaTimer = Math.min(SANTA_HIDDEN_MS, this.santaTimer - SANTA_VISIBLE_MS);
        }
      } else if (this.santaPending) {
        this.santaDelayTimer += dtMs;
        if (this.santaDelayTimer >= SANTA_TRIGGER_DELAY_MS) {
          this.santaPending = false;
          this.santaDelayTimer = 0;
          this.santaVisible = true;
          this.santaTimer = 0;
          this.events.onSantaPeek?.();
        }
      } else {
        this.santaTimer = Math.min(SANTA_HIDDEN_MS, this.santaTimer + dtMs);
        if (this.santaTimer >= SANTA_HIDDEN_MS && this.canSantaAppear()) {
          this.santaPending = true;
          this.santaDelayTimer = 0;
        }
      }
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
          this.game = null;
          this.santaPending = false;
          this.santaDelayTimer = 0;
          this.clearEggs();
          this.crushedSide = null;
        } else if (isGameOver(this.missCounter, this.halfMiss)) {
          this.phase = "gameover";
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
    const interval = (this.waitLoopMax + 1) * STEP_FRAME_MS;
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
    const interval = (this.waitLoopMax + 1) * STEP_FRAME_MS;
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
    this.santaVisible = visible;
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
      this.crushEgg();
      return;
    }

    const pool = this.liveChutes();
    if (!pool.includes(this.currentHen)) this.currentHen = pool[0]!;

    this.idleHenCounter = 0;
    for (let guard = 0; guard < pool.length; guard += 1) {
      const ticked = this.shiftCurrentHen();
      const spawned = this.maybeSpawn();
      if (!ticked && spawned) this.events.onChuteTick?.(this.currentHen);
      const eggs = this.chutes[this.currentHen];
      const anyEgg = eggs.some(Boolean) || this.eggInDanger === this.currentHen;
      if (anyEgg) {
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

  private maybeSpawn(): boolean {
    const pool = this.liveChutes();
    if (!pool.includes(this.currentHen)) return false;
    if (pool.some((c) => this.chutes[c][0])) return false;
    const eggs = this.chutes[this.currentHen];
    if (this.spawnedEggCounter >= this.maxEggs) return false;
    if (this.spawnedEggCounter > 0 && this.eggTicks - this.lastSpawnTick <= SPAWN_GAP_TICKS) return false;
    if (this.randomBit() || this.spawnedEggCounter === 0) {
      eggs[0] = true;
      this.spawnedEggCounter += 1;
      this.lastSpawnTick = this.eggTicks;
      return true;
    }
    return false;
  }

  private tryCatch(): void {
    if (!this.eggInDanger) return;
    if (this.eggInDanger !== this.basket) return;
    this.spawnedEggCounter = Math.max(0, this.spawnedEggCounter - 1);
    this.catchFlash = this.eggInDanger;
    this.catchFlashLeft = 180;
    this.eggInDanger = null;
    this.applyScore();
    this.events.onCatch?.();
  }

  private crushEgg(): void {
    const chute = this.eggInDanger;
    if (!chute) return;
    this.crushedSide = chuteSide(chute);
    this.santaWasVisible = this.santaVisible;
    this.eggInDanger = null;
    this.clearEggs();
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

  private healHalfMiss(): void {
    if (this.missCounter <= 0) {
      this.halfMiss = false;
      return;
    }
    if (this.halfMiss) {
      this.missCounter -= 1;
      this.halfMiss = false;
    } else {
      this.halfMiss = true;
    }
    this.events.onHalfHeal?.();
  }

  private applyScore(): void {
    const previous = this.score;
    this.score = this.score >= 9999 ? 0 : this.score + 1;

    const prevHundreds = Math.floor(previous / 100);
    const nextHundreds = Math.floor(this.score / 100);
    const prevTens = Math.floor(previous / 10);
    const nextTens = Math.floor(this.score / 10);

    if (prevHundreds !== nextHundreds) {
      if (nextHundreds % 10 !== 9) {
        this.waitLoopMax = Math.min(34, this.waitLoopMax + 7);
      }
      this.events.onHundred?.();
      if (this.score > 0 && this.score % 100 === 0) {
        this.bonusMilestone = this.score;
        this.bonusElapsed = 0;
        this.phase = "bonus";
      }
    } else if (prevTens !== nextTens) {
      this.waitLoopMax = Math.max(6, this.waitLoopMax - 1);
    }

    this.computeMaxEggs();

    if (this.score === 200 || this.score === 500) {
      this.missCounter = 0;
      this.halfMiss = false;
      this.events.onBonusClear?.();
    } else if (this.score > 0 && this.score % 50 === 0) {
      this.healHalfMiss();
    }

    if (this.game === "A" && this.score > this.bestA) this.bestA = this.score;
    if (this.game === "B" && this.score > this.bestB) this.bestB = this.score;
    if (this.score > this.bestScore) this.bestScore = this.score;
    if (this.score > this.bestAtAttemptStart && this.score > 0) this.newRecord = true;
  }

  private computeMaxEggs(): void {
    const hundreds = Math.floor(this.score / 100) % 10;
    const tens = Math.floor(this.score / 10) % 10;
    const bigScore = hundreds + tens;
    const bonus = this.game === "B" ? 1 : 0;
    if (bigScore > 16) this.maxEggs = 12 + bonus;
    else if (bigScore >= 14) this.maxEggs = 9 + bonus;
    else if (bigScore >= 11) this.maxEggs = 7 + bonus;
    else if (bigScore >= 9) this.maxEggs = 5 + bonus;
    else if (bigScore >= 5) this.maxEggs = 4 + bonus;
    else if (bigScore >= 1) this.maxEggs = 3 + bonus;
    else if (this.score >= 5 && this.score <= 9) this.maxEggs = 2 + bonus;
    else this.maxEggs = this.game === "B" ? 2 : 1;
  }

  private clearEggs(): void {
    this.chutes = emptyChutes();
    this.lastSpawnTick = -10;
    this.eggInDanger = null;
    this.spawnedEggCounter = 0;
  }

  private randomBit(): boolean {
    this.randomSeed = (this.randomSeed + 6) % 16;
    this.rng();
    return this.randomSeed < 6;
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
