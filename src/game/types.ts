export const CHUTES = ["leftUp", "leftMid", "leftDown", "rightUp", "rightMid", "rightDown"] as const;

export type ChuteId = (typeof CHUTES)[number];
export type GameKind = "A" | "B";
export type Phase = "idle" | "playing" | "miss" | "gameover" | "bonus";
export type Side = "left" | "right";
export type FrostBauble = { chute: ChuteId; index: number };
export type SpecialBauble = { chute: ChuteId; index: number };

export const GAME_A_STARTER_CHUTES: readonly ChuteId[] = ["leftMid", "leftDown", "rightMid", "rightDown"];

export interface GameSnapshot {
  phase: Phase;
  game: GameKind | null;
  score: number;
  missCounter: number;
  halfMiss: boolean;
  basket: ChuteId;
  chutes: Record<ChuteId, boolean[]>;
  eggInDanger: ChuteId | null;
  crushedSide: Side | null;
  santaVisible: boolean;
  reindeerVisible: boolean;
  snegurochkaVisible: boolean;
  catSide: Side | null;
  blizzardActive: boolean;
  doubleScoreActive: boolean;
  goldenBauble: SpecialBauble | null;
  crackerBauble: SpecialBauble | null;
  crackerPopSide: Side | null;
  /** Remaining milliseconds of the character's startled jump after a missed cracker. */
  jumpLeftMs: number;
  waitLoopMax: number;
  frostBauble: FrostBauble | null;
  frostSlowLeftMs: number;
  effectiveWaitLoopMax: number;
  spawnedEggCounter: number;
  maxEggs: number;
  currentHen: ChuteId;
  soundOn: boolean;
  bestA: number;
  bestB: number;
  missFlash: number;
  catchFlash: ChuteId | null;
  /** Score milestone shown by the bonus mini-scene (100, 200, ... 1000 ...). */
  bonusMilestone: number;
  /** Milliseconds elapsed inside the current bonus mini-scene. */
  bonusElapsed: number;
  /** Attempts started in this browser session (in-memory). */
  sessionAttempts: number;
  /** Best score across Game A/B (persisted in localStorage by main). */
  bestScore: number;
  /** True when the current/last attempt beat the previous best. */
  newRecord: boolean;
  /** Total active elapsed time of the current game session in ms. */
  playElapsedMs: number;
}

export function emptyChutes(): Record<ChuteId, boolean[]> {
  return {
    leftUp: [false, false, false, false, false],
    leftMid: [false, false, false, false, false],
    leftDown: [false, false, false, false, false],
    rightUp: [false, false, false, false, false],
    rightMid: [false, false, false, false, false],
    rightDown: [false, false, false, false, false],
  };
}

export function chuteSide(chute: ChuteId): Side {
  return chute.startsWith("left") ? "left" : "right";
}

export function chuteRow(chute: ChuteId): 0 | 1 | 2 {
  if (chute.endsWith("Up")) return 0;
  if (chute.endsWith("Mid")) return 1;
  return 2;
}

export function chuteAt(side: Side, row: number): ChuteId {
  const clamped = Math.max(0, Math.min(2, row));
  const band = clamped === 0 ? "Up" : clamped === 1 ? "Mid" : "Down";
  return `${side}${band}` as ChuteId;
}

export function stepCatcher(current: ChuteId, side: Side, dir: "up" | "down"): ChuteId {
  const row = chuteRow(current);
  const next = dir === "up" ? Math.max(0, row - 1) : Math.min(2, row + 1);
  return chuteAt(side, next);
}

export function activeChutes(game: GameKind | null, _score?: number): readonly ChuteId[] {
  if (game === "B") return CHUTES;
  return GAME_A_STARTER_CHUTES;
}

export function nextChute(chute: ChuteId, pool: readonly ChuteId[] = CHUTES): ChuteId {
  const index = pool.indexOf(chute);
  if (index < 0) return pool[0]!;
  return pool[(index + 1) % pool.length]!;
}

export function missHalves(missCounter: number, halfMiss: boolean): number {
  return missCounter * 2 - (halfMiss ? 1 : 0);
}

export function isGameOver(missCounter: number, halfMiss: boolean): boolean {
  return missCounter >= 3 && !halfMiss;
}

export function isChuteId(value: string | undefined): value is ChuteId {
  return Boolean(value && (CHUTES as readonly string[]).includes(value));
}
