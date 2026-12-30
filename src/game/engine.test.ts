import { describe, expect, it } from "vitest";
import { BONUS_SCENE_MS, BONUS_SKIP_AFTER_MS, EggEngine, GLOBAL_EVENT_GAP_MIN_MS, GLOBAL_EVENT_GAP_WINDOW_MS, type EngineEvents } from "./engine";
import { CHUTES, activeChutes, chuteRow, emptyChutes, isGameOver, missHalves, stepCatcher, type ChuteId } from "./types";

function engine(): EggEngine {
  return new EggEngine({ rng: () => 0.1 });
}

/** Advance a simulation to its next egg tick, even if a temporary slowdown changes. */
function advanceOneTick(g: EggEngine): void {
  const internal = g as unknown as {
    stepAccum: number;
    santaTimer: number;
    santaCooldownMs: number;
    reindeerTimer: number;
    reindeerCooldownMs: number;
    globalEventGapLeftMs: number;
  };
  const before = g.eggTicks;
  for (let guard = 0; guard < 10000 && g.eggTicks === before; guard += 1) {
    if (g.phase !== "playing") return;
    let remaining = (g.effectiveWaitLoopMax() + 1) * 18 - internal.stepAccum;
    if (g.frostSlowLeftMs > 0) remaining = Math.min(remaining, g.frostSlowLeftMs);
    if (g.santaVisible) remaining = Math.min(remaining, Math.max(0, 10000 - internal.santaTimer));
    else if (!g.santaVisible && !g.reindeerVisible && internal.santaTimer < internal.santaCooldownMs) remaining = Math.min(remaining, internal.santaCooldownMs - internal.santaTimer);
    const reindeerBoundary = g.reindeerVisible
      ? 10000 - internal.reindeerTimer
      : internal.reindeerCooldownMs - internal.reindeerTimer;
    if (reindeerBoundary > 0) remaining = Math.min(remaining, reindeerBoundary);
    if (internal.globalEventGapLeftMs > 0) remaining = Math.min(remaining, internal.globalEventGapLeftMs);
    if (remaining <= 0) remaining = 0.001;
    g.update(remaining);
  }
}


/** Keep long legacy simulations free of the cat and blizzard, which change spawn rules. */
function postponeSideEvents(g: EggEngine): void {
  const internal = g as unknown as {
    snegurochkaCooldownMs: number;
    catCooldownMs: number;
    blizzardCooldownMs: number;
  };
  internal.snegurochkaCooldownMs = 1_000_000_000;
  internal.catCooldownMs = 1_000_000_000;
  internal.blizzardCooldownMs = 1_000_000_000;
}

function isCrackerOn(g: EggEngine, chute: ChuteId, index: number): boolean {
  return g.crackerBauble !== null && g.crackerBauble.chute === chute && g.crackerBauble.index === index;
}

function crackerThreatening(g: EggEngine): boolean {
  return g.isCrackerInDanger() || (g.crackerBauble !== null && g.crackerBauble.index === 4);
}

/** Move the basket off a cracker that is falling or about to fall. */
function avoidCracker(g: EggEngine): void {
  const cracker = g.crackerBauble;
  if (!cracker) return;
  const threatened = g.isCrackerInDanger() || cracker.index === 4;
  if (!threatened || g.basket !== cracker.chute) return;
  const away = g.liveChutes().find((chute) => chute !== cracker.chute);
  if (away) g.setBasket(away);
}

/** Catch ordinary and special baubles, but step away from a cracker. */
function botPlay(g: EggEngine): void {
  const cracker = g.crackerBauble;
  if (g.isCrackerInDanger() && g.basket === g.eggInDanger) {
    const away = g.liveChutes().find((chute) => chute !== g.eggInDanger);
    if (away) g.setBasket(away);
    return;
  }
  if (cracker && cracker.index === 4 && g.basket === cracker.chute) {
    const away = g.liveChutes().find((chute) => chute !== cracker.chute);
    if (away) g.setBasket(away);
  }
  if (g.eggInDanger && !g.isCrackerInDanger()) g.setBasket(g.eggInDanger);
}

function otherGlobalActive(g: EggEngine): boolean {
  return g.reindeerVisible || g.snegurochkaVisible || g.catSide !== null || g.blizzardActive;
}

describe("EggEngine misses", () => {
  it("counts a full miss when Santa is hidden", () => {
    const game = engine();
    game.start("A");
    game.debugSetSanta(false);
    game.debugForceMiss("leftUp");
    expect(game.missCounter).toBe(1);
    expect(game.halfMiss).toBe(false);
    expect(missHalves(game.missCounter, game.halfMiss)).toBe(2);
  });

  it("counts a half miss when Santa is visible", () => {
    const game = engine();
    game.start("B");
    game.debugSetSanta(true);
    game.debugForceMiss("rightUp");
    expect(game.missCounter).toBe(1);
    expect(game.halfMiss).toBe(true);
    expect(missHalves(game.missCounter, game.halfMiss)).toBe(1);
  });

  it("combines two half misses into one full miss", () => {
    const game = engine();
    game.start("A");
    game.debugSetSanta(true);
    game.debugForceMiss("leftUp");
    game.phase = "playing";
    game.debugForceMiss("rightDown");
    expect(game.missCounter).toBe(1);
    expect(game.halfMiss).toBe(false);
  });

  it("ends the game at three full misses", () => {
    const game = engine();
    game.start("A");
    game.debugSetSanta(false);
    game.debugForceMiss();
    game.phase = "playing";
    game.debugForceMiss();
    game.phase = "playing";
    game.debugForceMiss();
    expect(isGameOver(game.missCounter, game.halfMiss)).toBe(true);
  });

  it("keeps playing at 2.5 misses", () => {
    const game = engine();
    game.start("A");
    game.debugSetSanta(false);
    game.debugForceMiss();
    game.phase = "playing";
    game.debugForceMiss();
    game.phase = "playing";
    game.debugSetSanta(true);
    game.debugForceMiss();
    expect(game.missCounter).toBe(3);
    expect(game.halfMiss).toBe(true);
    expect(isGameOver(game.missCounter, game.halfMiss)).toBe(false);
  });
});

describe("EggEngine scoring and tempo", () => {
  it("clears misses at 200 and 500", () => {
    const game = engine();
    game.start("A");
    game.missCounter = 2;
    game.halfMiss = true;
    game.debugSetScore(199);
    game.eggInDanger = "rightDown";
    game.basket = "rightDown";
    game.setBasket("rightDown");
    // setBasket ignores same position; catch via direct path
    game.basket = "leftUp";
    game.setBasket("rightDown");
    expect(game.score).toBe(200);
    expect(game.missCounter).toBe(0);
    expect(game.halfMiss).toBe(false);
  });

  it("drops tempo after each hundred", () => {
    const game = engine();
    game.start("A");
    game.waitLoopMax = 18;
    game.debugSetScore(99);
    game.eggInDanger = "leftDown";
    game.basket = "rightUp";
    game.setBasket("leftDown");
    expect(game.score).toBe(100);
    expect(game.waitLoopMax).toBe(20);
  });

  it("starts Game A and Game B at 35", () => {
    const game = engine();
    expect(game.waitLoopMax).toBe(35);
    game.start("A");
    expect(game.waitLoopMax).toBe(35);
    game.start("B");
    expect(game.waitLoopMax).toBe(35);
    game.start("A");
    expect(game.waitLoopMax).toBe(35);
  });

  for (const mode of ["A", "B"] as const) {
    it("accelerates every twenty points and gives only a short breather at hundreds in Game " + mode, () => {
      const game = engine();
      const internal = game as unknown as { applyScore: () => void };
      game.start(mode);
      let hundredStart = game.waitLoopMax;
      let reachedMinimum = false;
      for (let score = 1; score <= 1200; score += 1) {
        const before = game.waitLoopMax;
        internal.applyScore();
        expect(game.score).toBe(score);
        if (score % 100 === 0) {
          if (Math.floor(score / 100) % 10 === 9) {
            expect(game.waitLoopMax).toBe(before);
          } else {
            expect(game.waitLoopMax).toBe(Math.min(35, before + 2));
          }
          hundredStart = game.waitLoopMax;
        } else if (score % 20 === 0) {
          expect(game.waitLoopMax).toBe(Math.max(12, before - 1));
        } else {
          expect(game.waitLoopMax).toBe(before);
        }
        expect(game.waitLoopMax).toBeGreaterThanOrEqual(12);
        expect(game.waitLoopMax).toBeLessThanOrEqual(35);
        if (score % 100 === 80) {
          expect(game.waitLoopMax).toBe(Math.max(12, hundredStart - 4));
        }
        if (game.waitLoopMax === 12) {
          reachedMinimum = true;
          expect((game.waitLoopMax + 1) * 18).toBe(234);
        }
      }
      expect(reachedMinimum).toBe(true);

      const scoreAt = (score: number, wait: number) => {
        game.debugSetScore(score - 1);
        game.waitLoopMax = wait;
        internal.applyScore();
      };
      scoreAt(100, 34);
      expect(game.waitLoopMax).toBe(35);
      scoreAt(100, 35);
      expect(game.waitLoopMax).toBe(35);
      scoreAt(900, 12);
      expect(game.waitLoopMax).toBe(12);
      scoreAt(900, 15);
      expect(game.waitLoopMax).toBe(15);
      scoreAt(1000, 12);
      expect(game.waitLoopMax).toBe(14);
      scoreAt(910, 18);
      expect(game.waitLoopMax).toBe(18);
      scoreAt(920, 18);
      expect(game.waitLoopMax).toBe(17);
      scoreAt(920, 13);
      expect(game.waitLoopMax).toBe(12);
      scoreAt(940, 12);
      expect(game.waitLoopMax).toBe(12);
      expect((game.waitLoopMax + 1) * 18).toBe(234);
    });

    it("increases max baubles monotonically without dropping at hundreds in Game " + mode, () => {
      const game = engine();
      const internal = game as unknown as { applyScore: () => void };
      game.start(mode);
      expect(game.maxEggs).toBe(2);
      const bonus = mode === "B" ? 1 : 0;
      const curve: [number, number][] = [
        [0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [9, 2], [10, 3], [15, 3],
        [30, 3], [39, 3], [40, 4], [70, 4], [99, 4], [100, 4], [219, 4], [220, 5], [399, 5],
        [400, 6], [500, 6], [999, 6], [1000, 6], [9999, 6],
      ];
      for (const [score, expected] of curve) {
        game.debugSetScore(score);
        expect(game.maxEggs, "score " + score).toBe(score < 100 ? expected : expected + bonus);
      }
      const thresholds = [10, 40, 100, 220, 400];
      game.debugSetScore(0);
      let previous = game.maxEggs;
      for (let score = 1; score <= 9999; score += 1) {
        internal.applyScore();
        expect(game.maxEggs, "score " + score).toBeGreaterThanOrEqual(previous);
        expect(game.maxEggs, "score " + score).toBeLessThanOrEqual(mode === "A" ? 6 : 7);
        expect(game.maxEggs - previous, "score " + score).toBe(thresholds.includes(score) ? (score === 100 ? bonus : 1) : 0);
        expect(game.maxEggs - previous, "score " + score).toBeLessThanOrEqual(1);
        previous = game.maxEggs;
      }
      expect(game.maxEggs).toBe(mode === "A" ? 6 : 7);
      for (const hundred of [100, 200, 300]) {
        game.debugSetScore(hundred - 1);
        const before = game.maxEggs;
        internal.applyScore();
        expect(game.score).toBe(hundred);
        expect(game.maxEggs).toBeGreaterThanOrEqual(before);
        expect(game.maxEggs).toBeGreaterThan(3 + bonus);
      }
    });
  }

  for (const mode of ["A", "B"] as const) {
    it("starts Game " + mode + " at 648 ms and accelerates through the first hundreds", () => {
      const game = engine();
      const internal = game as unknown as { applyScore: () => void };
      game.start(mode);
      const expected: Record<number, number> = {
        0: 648, 10: 648, 19: 648, 20: 630, 80: 576, 90: 576, 100: 612,
        180: 540, 190: 540, 200: 576, 280: 504, 290: 504, 300: 540, 380: 468,
        400: 504, 480: 432, 500: 468, 580: 396, 600: 432, 680: 360, 700: 396,
        780: 324, 800: 360, 880: 288, 900: 288, 980: 234, 1000: 270,
      };
      for (let score = 0; score <= 1000; score += 1) {
        if (score > 0) internal.applyScore();
        expect(game.score).toBe(score);
        expect(game.waitLoopMax).toBeLessThanOrEqual(35);
        expect(game.waitLoopMax).toBeGreaterThanOrEqual(12);
        if (score in expected) {
          expect((game.waitLoopMax + 1) * 18, "score " + score).toBe(expected[score]);
        }
      }

      const timed = engine();
      timed.start(mode);
      timed.update(647);
      expect(timed.eggTicks).toBe(0);
      timed.update(1);
      expect(timed.eggTicks).toBe(1);
    });
  }

  it("starts Game A and Game B at the same speed", () => {
    const game = engine();
    game.start("A");
    const a = game.waitLoopMax;
    game.start("B");
    expect(game.waitLoopMax).toBe(a);
  });

  it("keeps Game A on the four middle and lower chutes at every score", () => {
    const game = engine();
    game.start("A");
    const four = ["leftMid", "leftDown", "rightMid", "rightDown"];
    for (const score of [0, 99, 100, 150, 200, 500, 1000, 9999]) {
      game.debugSetScore(score);
      expect(game.liveChutes()).toEqual(four);
      expect(activeChutes(null, score)).toEqual(four);
    }
    game.debugSetScore(99);
    game.eggInDanger = "leftDown";
    game.basket = "rightDown";
    game.setBasket("leftDown");
    expect(game.score).toBe(100);
    expect(game.liveChutes()).toEqual(four);
  });

  it("uses all six chutes in Game B from the start at every score", () => {
    const game = engine();
    game.start("B");
    for (const score of [0, 99, 100, 150, 200, 500, 1000, 9999]) {
      game.debugSetScore(score);
      expect(game.liveChutes()).toEqual(CHUTES);
      expect(game.liveChutes()).toHaveLength(6);
    }
    game.start("A");
    expect(game.liveChutes()).toHaveLength(4);
    game.start("B");
    expect(game.liveChutes()).toEqual(CHUTES);
  });
});

describe("EggEngine catching", () => {
  it("increments score when the stocking matches the falling chute", () => {
    const game = engine();
    game.start("B");
    game.eggInDanger = "leftUp";
    game.basket = "rightDown";
    game.setBasket("leftUp");
    expect(game.score).toBe(1);
    expect(game.eggInDanger).toBeNull();
  });
});

describe("four catch buttons", () => {
  it("moves one row at a time and keeps three heights", () => {
    expect(stepCatcher("rightDown", "left", "up")).toBe("leftMid");
    expect(stepCatcher("leftMid", "left", "up")).toBe("leftUp");
    expect(stepCatcher("leftUp", "left", "up")).toBe("leftUp");
    expect(stepCatcher("leftUp", "left", "down")).toBe("leftMid");
    expect(stepCatcher("leftMid", "right", "down")).toBe("rightDown");
    expect(stepCatcher("rightDown", "right", "down")).toBe("rightDown");
    expect(chuteRow("leftUp")).toBe(0);
    expect(chuteRow("rightMid")).toBe(1);
    expect(chuteRow("leftDown")).toBe(2);
  });

  it("lets the engine follow the same four-button steps", () => {
    const game = engine();
    game.start("B");
    expect(game.basket).toBe("rightDown");
    game.moveCatcher("left", "up");
    expect(game.basket).toBe("leftMid");
    game.moveCatcher("left", "up");
    expect(game.basket).toBe("leftUp");
    game.moveCatcher("left", "up");
    expect(game.basket).toBe("leftUp");
    game.moveCatcher("right", "down");
    expect(game.basket).toBe("rightMid");
    game.moveCatcher("right", "down");
    expect(game.basket).toBe("rightDown");
  });
});

function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe("no simultaneous drops", () => {
  for (const game of ["A", "B"] as const) {
    it(`never lets two baubles reach the drop point on one tick in Game ${game}`, () => {
      let ticks = 0;
      let drops = 0;
      let bonusScenes = 0;
      for (let seed = 1; seed <= 12; seed += 1) {
        const engine = new EggEngine({ rng: seededRng(seed * 7919) });
        engine.start(game);
        postponeSideEvents(engine);
        let lastTicks = 0;
        for (let step = 0; step < 6000; step += 1) {
          // Perfect auto-player: stand under the bauble that is about to drop / has dropped.
          avoidCracker(engine);
          botPlay(engine);
          if (!engine.eggInDanger && !crackerThreatening(engine)) {
            const pool = engine.liveChutes();
            const ready = pool.find((chute) => engine.chutes[chute][4] && !isCrackerOn(engine, chute, 4));
            if (ready) engine.setBasket(ready);
          }
          if (engine.phase === "bonus") {
            bonusScenes += 1;
            engine.update(4000);
          } else if (engine.phase === "miss" || engine.phase === "gameover" || engine.phase === "idle") {
            engine.start(game);
          }
          engine.update(1000);
          if (engine.eggTicks !== lastTicks) {
            lastTicks = engine.eggTicks;
            ticks += 1;
            if (engine.dropsOnLastTick > 0) drops += 1;
            expect(engine.dropsOnLastTick).toBeLessThanOrEqual(1);
          }
        }
      }
      expect(ticks).toBeGreaterThan(3000);
      expect(drops).toBeGreaterThan(100);
      void bonusScenes;
    });
  }
});

describe("bonus mini-scenes", () => {
  it("pauses on each hundred, allows skipping after 1.2 s and keeps the score", () => {
    const game = engine();
    game.start("B");
    game.debugSetScore(99);
    game.eggInDanger = "leftDown";
    game.basket = "rightUp";
    game.setBasket("leftDown");
    expect(game.score).toBe(100);
    expect(game.phase).toBe("bonus");
    expect(game.bonusMilestone).toBe(100);
    game.update(1000);
    expect(game.skipBonus()).toBe(false);
    game.update(300);
    expect(game.skipBonus()).toBe(true);
    expect(game.phase).toBe("playing");
    expect(game.score).toBe(100);
  });

  it("ends automatically after about 4.5 s", () => {
    const game = engine();
    game.start("A");
    game.debugSetScore(999);
    game.eggInDanger = "rightMid";
    game.basket = "leftUp";
    game.setBasket("rightMid");
    expect(game.bonusMilestone).toBe(1000);
    game.update(4400);
    expect(game.phase).toBe("bonus");
    game.update(200);
    expect(game.phase).toBe("playing");
  });
});

describe("EggEngine Santa schedule", () => {
  function setup(random: () => number = () => 0.1) {
    let peeks = 0;
    const e = new EggEngine({ rng: random, events: { onSantaPeek: () => { peeks += 1; } } });
    e.start("B");
    e.waitLoopMax = 1_000_000;
    const internal = e as unknown as { santaCooldownMs: number; santaTimer: number };
    return { e, internal, peeks: () => peeks };
  }

  it.each([0, 0.5, 0.99, 0.99999])("shows Santa after a random first 15–70 seconds regardless of baubles (random %s)", (value) => {
    let random = value;
    const { e, internal, peeks } = setup(() => random);
    const first = 15000 + Math.floor(value * 55000);
    expect(internal.santaCooldownMs).toBe(first);
    expect(first).toBeGreaterThanOrEqual(15000);
    expect(first).toBeLessThanOrEqual(70000);
    expect(Object.values(e.chutes).some((chute) => chute.some(Boolean))).toBe(false);

    e.update(first - 1);
    expect(e.santaVisible).toBe(false);
    expect(peeks()).toBe(0);
    e.update(1);
    expect(e.santaVisible).toBe(true);
    expect(peeks()).toBe(1);

    // Isolate this second appearance; interactions are covered by the mutual-exclusion tests.
    const others = e as unknown as Record<string, number>;
    others.reindeerCooldownMs = 1_000_000;
    others.snegurochkaCooldownMs = 1_000_000;
    others.catCooldownMs = 1_000_000;
    others.blizzardCooldownMs = 1_000_000;
    random = value === 0 ? 0.99 : 0;
    e.update(9999);
    expect(e.santaVisible).toBe(true);
    e.update(1);
    expect(e.santaVisible).toBe(false);

    const second = 30000 + Math.floor(random * 30000);
    expect(internal.santaCooldownMs).toBe(second);
    e.update(second - 1);
    expect(e.santaVisible).toBe(false);
    e.update(1);
    for (let t = 0; t < 90001 && !e.santaVisible && otherGlobalActive(e); t += 1) e.update(1);
    if (!e.santaVisible) e.update(1);
    expect(e.santaVisible).toBe(true);
    expect(peeks()).toBe(2);

    random = value;
    e.start("A");
    expect(e.santaVisible).toBe(false);
    expect(internal.santaTimer).toBe(0);
    expect(internal.santaCooldownMs).toBe(first);
  });

  it("resets the Santa cooldown when a new game starts", () => {
    const { e, internal, peeks } = setup(() => 0);
    e.update(14000);
    e.start("A");
    e.waitLoopMax = 1_000_000;
    expect(internal.santaTimer).toBe(0);
    e.update(5000);
    expect(e.santaVisible).toBe(false);
    expect(peeks()).toBe(0);
    e.update(10000);
    expect(e.santaVisible).toBe(true);
    expect(peeks()).toBe(1);
  });

  it("freezes the Santa cooldown outside active play", () => {
    const { e, peeks } = setup(() => 0);
    e.update(14000);
    e.phase = "bonus";
    e.update(3000);
    expect(e.santaVisible).toBe(false);
    e.phase = "playing";
    e.update(999);
    expect(e.santaVisible).toBe(false);
    e.update(1);
    expect(e.santaVisible).toBe(true);
    expect(peeks()).toBe(1);
  });
});

describe("EggEngine 50-point full-miss heal", () => {
  const catchPoint = (g: EggEngine, score: number) => {
    g.phase = "playing";
    g.debugSetScore(score - 1);
    g.eggInDanger = "leftDown";
    g.basket = "rightUp";
    g.setBasket("leftDown");
    expect(g.score).toBe(score);
  };

  const cases = [
    { before: 0, counter: 0, half: false, after: 0, nextCounter: 0, nextHalf: false },
    { before: 0.5, counter: 1, half: true, after: 0, nextCounter: 0, nextHalf: false },
    { before: 1, counter: 1, half: false, after: 0, nextCounter: 0, nextHalf: false },
    { before: 1.5, counter: 2, half: true, after: 0.5, nextCounter: 1, nextHalf: true },
    { before: 2, counter: 2, half: false, after: 1, nextCounter: 1, nextHalf: false },
    { before: 2.5, counter: 3, half: true, after: 1.5, nextCounter: 2, nextHalf: true },
  ];

  for (const mode of ["A", "B"] as const) {
    for (const c of cases) {
      it("heals " + c.before + " -> " + c.after + " misses every 50 points in Game " + mode, () => {
        for (const score of [50, 100, 150, 250, 550]) {
          let heals = 0;
          let clears = 0;
          const g = new EggEngine({
            rng: () => 0.2,
            events: {
              onHalfHeal: () => { heals += 1; },
              onBonusClear: () => { clears += 1; },
            },
          });
          g.start(mode);
          g.missCounter = c.counter;
          g.halfMiss = c.half;
          expect(missHalves(g.missCounter, g.halfMiss) / 2).toBe(c.before);

          catchPoint(g, score - 1);
          expect(g.missCounter).toBe(c.counter);
          expect(g.halfMiss).toBe(c.half);
          expect(heals).toBe(0);

          catchPoint(g, score);
          expect(g.missCounter).toBe(c.nextCounter);
          expect(g.halfMiss).toBe(c.nextHalf);
          expect(missHalves(g.missCounter, g.halfMiss) / 2).toBe(c.after);
          expect(heals).toBe(c.before > 0 ? 1 : 0);
          expect(clears).toBe(0);
        }
      });
    }

    for (const score of [200, 500]) {
      it("clears all misses at " + score + " points in Game " + mode, () => {
        for (const c of cases) {
          let heals = 0;
          let clears = 0;
          const g = new EggEngine({
            rng: () => 0.2,
            events: {
              onHalfHeal: () => { heals += 1; },
              onBonusClear: () => { clears += 1; },
            },
          });
          g.start(mode);
          g.missCounter = c.counter;
          g.halfMiss = c.half;
          catchPoint(g, score);
          expect(g.missCounter).toBe(0);
          expect(g.halfMiss).toBe(false);
          expect(clears).toBe(1);
          expect(heals).toBe(0);
        }
      });
    }
  }

  it("heals successive full misses on consecutive milestones", () => {
    const g = engine();
    g.start("A");
    g.debugSetSanta(false);
    g.debugForceMiss();
    g.phase = "playing";
    g.debugForceMiss();
    g.phase = "playing";
    expect(g.missCounter).toBe(2);

    catchPoint(g, 50);
    expect(g.missCounter).toBe(1);
    expect(g.halfMiss).toBe(false);
    catchPoint(g, 100);
    expect(g.missCounter).toBe(0);
    expect(g.halfMiss).toBe(false);
    catchPoint(g, 150);
    expect(g.missCounter).toBe(0);
    expect(g.halfMiss).toBe(false);
  });
});

describe("EggEngine session timer", () => {
  it("tracks playElapsedMs during play and resets on a new game", () => {
    const g = new EggEngine({ rng: () => 0.2 });
    expect(g.snapshot().playElapsedMs).toBe(0);
    g.update(5000);
    expect(g.snapshot().playElapsedMs).toBe(0);
    g.start("A");
    g.update(15000);
    expect(g.snapshot().playElapsedMs).toBe(15000);
    g.start("B");
    expect(g.snapshot().playElapsedMs).toBe(0);
  });
});

describe("EggEngine negative dtMs safety", () => {
  it("ignores non-positive dtMs without hanging or corrupting timers", () => {
    const g = new EggEngine({ rng: () => 0.2 });
    g.start("A");
    g.update(-5);
    g.update(0);
    expect(g.snapshot().playElapsedMs).toBe(0);
    g.update(1000);
    expect(g.snapshot().playElapsedMs).toBe(1000);

    // Negative and zero dt must not change Santa's hidden or visible state either.
    g.waitLoopMax = 1_000_000;
    g.chutes = emptyChutes();
    g.missCounter = 0;
    g.halfMiss = false;
    g.debugSetSanta(false);
    const santa = g as unknown as { santaCooldownMs: number; santaTimer: number };
    g.update(santa.santaCooldownMs - santa.santaTimer - 1);
    const elapsed = g.snapshot().playElapsedMs;
    const santaElapsed = santa.santaTimer;
    g.update(-5);
    g.update(0);
    expect(g.santaVisible).toBe(false);
    expect(g.snapshot().playElapsedMs).toBe(elapsed);
    expect(santa.santaTimer).toBe(santaElapsed);
    g.update(1);
    expect(g.santaVisible).toBe(true);
    g.update(-5);
    g.update(0);
    expect(g.santaVisible).toBe(true);
    g.update(10000);
    expect(g.santaVisible).toBe(false);
  });
});

describe("spawning and first-position guard", () => {
  const tick = (g: EggEngine) => {
    const before = g.eggTicks;
    advanceOneTick(g);
    expect(g.eggTicks).toBe(before + 1);
  };

  // engine() uses rng () => 0.1, so randomBit() (rng < 0.375) always allows a spawn.

  for (const game of ["A", "B"] as const) {
    it("spawns on another chute while a bauble is still in the first position in Game " + game, () => {
      const g = engine();
      g.start(game);
      g.debugSetScore(550);
      g.waitLoopMax = 0;
      const pool = g.liveChutes();

      tick(g);
      const n = g.eggTicks;
      const first = pool.find((c) => g.chutes[c][0])!;
      expect(g.spawnedEggCounter).toBe(1);
      expect(first).toBeDefined();

      // Another occupied chute takes the next turn while the first bauble is still in slot 0.
      const index = pool.indexOf(first);
      const second = pool[(index + 1) % pool.length]!;
      g.chutes[second][2] = true;
      g.spawnedEggCounter = 2;
      g.currentHen = second;
      tick(g);
      expect(g.eggTicks).toBe(n + 1);
      expect(g.chutes[first][0]).toBe(true);
      expect(g.chutes[second][3]).toBe(true);
      expect(g.chutes[second][0]).toBe(true);
      expect(g.spawnedEggCounter).toBe(3);
    });

    it("can spawn again on an empty chute on the very next tick in Game " + game, () => {
      const g = engine();
      g.start(game);
      g.debugSetScore(550);
      g.waitLoopMax = 0;
      tick(g);
      const n = g.eggTicks;
      const pool = g.liveChutes();
      const first = pool.find((c) => g.chutes[c][0])!;
      const second = pool[(pool.indexOf(first) + 1) % pool.length]!;
      expect(g.spawnedEggCounter).toBe(1);

      tick(g);
      expect(g.eggTicks).toBe(n + 1);
      expect(g.chutes[first][0]).toBe(true);
      expect(g.chutes[second][0]).toBe(true);
      expect(g.spawnedEggCounter).toBe(2);

      // Once the original chute moves its bauble out of slot 0, it can spawn again.
      g.currentHen = first;
      tick(g);
      expect(g.chutes[first].slice(0, 3)).toEqual([true, true, false]);
      expect(g.spawnedEggCounter).toBe(3);
    });

    it("never spawns onto a chute whose first position is occupied in Game " + game, () => {
      const g = engine();
      const internal = g as unknown as { maybeSpawn: () => ChuteId | null };
      g.start(game);
      g.debugSetScore(550);
      const pool = g.liveChutes();

      for (const current of pool) {
        for (const other of pool) {
          if (other === current) continue;
          g.chutes = emptyChutes();
          g.currentHen = current;
          g.chutes[other][0] = true;
          g.spawnedEggCounter = 1;
          g.eggTicks = 1;

          expect(g.spawnedEggCounter).toBeLessThan(g.maxEggs);

          const spawned = internal.maybeSpawn();
          expect(spawned).not.toBeNull();
          expect(spawned).not.toBe(other);
          expect(pool).toContain(spawned);
          expect(g.chutes[spawned!][0]).toBe(true);
          expect(g.chutes[other][0]).toBe(true);
          expect(g.spawnedEggCounter).toBe(2);

          // Every further spawn lands on a chute whose first position was free.
          for (let i = 0; i < pool.length + 1; i += 1) {
            const occupiedBefore = pool.filter((c) => g.chutes[c][0]);
            const next = internal.maybeSpawn();
            if (next !== null) {
              expect(occupiedBefore).not.toContain(next);
              expect(g.chutes[next][0]).toBe(true);
            }
          }
          // Once every chute's first position is occupied, nothing can spawn.
          for (const c of pool) g.chutes[c][0] = true;
          g.spawnedEggCounter = 1;
          expect(internal.maybeSpawn()).toBeNull();

          g.chutes[current][0] = false;
          g.spawnedEggCounter = g.maxEggs;
          expect(internal.maybeSpawn()).toBeNull();
          expect(g.chutes[current][0]).toBe(false);
          expect(g.spawnedEggCounter).toBe(g.maxEggs);
        }
      }
    });

    it("spawns immediately when the screen becomes empty in Game " + game, () => {
      const g = engine();
      g.start(game);
      g.debugSetScore(550);
      g.waitLoopMax = 0;
      const [first, second] = g.liveChutes() as [ChuteId, ChuteId];

      tick(g);
      const n = g.eggTicks;
      expect(g.spawnedEggCounter).toBe(1);
      expect(g.chutes[first][0]).toBe(true);

      // Move the only bauble to the end of its chute and catch it on the next tick.
      g.chutes[first][0] = false;
      g.chutes[first][4] = true;
      g.currentHen = first;
      g.basket = first;
      // Prevent a replacement spawn on the catching tick so the screen becomes empty
      // (counter is 1 there, so a randomBit() of false skips the spawn).
      const internals = g as unknown as { rng: () => number };
      internals.rng = () => 0.9;
      tick(g);
      internals.rng = () => 0.1;
      expect(g.spawnedEggCounter).toBe(0);

      g.currentHen = second;
      tick(g);
      expect(g.eggTicks).toBe(n + 2);
      expect(g.spawnedEggCounter).toBe(1);
      expect(g.liveChutes().filter((c) => g.chutes[c][0])).toHaveLength(1);

      // A miss clears the screen.
      g.debugForceMiss(first);
      expect(g.spawnedEggCounter).toBe(0);
      g.update(1400);
      expect(g.phase).toBe("playing");
      g.waitLoopMax = 0;
      tick(g);
      expect(g.spawnedEggCounter).toBe(1);

      g.start(game);
      g.waitLoopMax = 0;
      tick(g);
      expect(g.spawnedEggCounter).toBe(1);
    });

    it("allows a bauble to drop on the next chute's turn without a drop cooldown in Game " + game, () => {
      const g = engine();
      g.start(game);
      g.debugSetScore(50);
      g.waitLoopMax = 0;
      const [first, second] = g.liveChutes() as [ChuteId, ChuteId];
      g.chutes[first][4] = true;
      g.chutes[second][4] = true;
      g.spawnedEggCounter = 2;
      g.currentHen = first;
      g.basket = first;
      tick(g);
      expect(g.score).toBe(51);
      expect(g.chutes[second][4]).toBe(true);

      g.currentHen = second;
      g.basket = first;
      tick(g);
      expect(g.dropsOnLastTick).toBe(1);
      expect(g.eggInDanger).toBe(second);
      expect(g.chutes[second][4]).toBe(false);
    });

    for (const maxSpeed of [false, true]) {
      it("respects per-chute first-position guard and never drops two baubles on one tick in Game " + game + (maxSpeed ? " at maximum speed and high scores" : " across all levels"), () => {
        for (const seed of [1, 2, 3]) {
          const tickSpawns: { chute: ChuteId; existing: number }[] = [];
          let occupiedBeforeSpawn = false;
          let catches = 0;
          let dodges = 0;
          const g: EggEngine = new EggEngine({
            rng: seededRng(seed * 7919),
            events: {
              onCatch: () => { catches += 1; },
              onCrackerDodge: () => { dodges += 1; },
            },
          });
          g.start(game);
          postponeSideEvents(g);

          const internals = g as unknown as { maybeSpawn: () => ChuteId | null };
          const originalSpawn = internals.maybeSpawn.bind(g);
          internals.maybeSpawn = () => {
            const existing = g.spawnedEggCounter;
            const slot0Before = g.liveChutes().map((c) => g.chutes[c][0]!);
            const result = originalSpawn();
            // A chute whose first position was occupied never receives a new bauble there.
            g.liveChutes().forEach((c, i) => {
              if (slot0Before[i]) expect(g.chutes[c][0]).toBe(true);
            });
            occupiedBeforeSpawn = slot0Before.every(Boolean);
            if (occupiedBeforeSpawn) expect(g.spawnedEggCounter).toBe(existing);
            if (g.spawnedEggCounter > existing) {
              expect(result).not.toBeNull();
              const idx = g.liveChutes().indexOf(result!);
              expect(slot0Before[idx]).toBe(false);
              tickSpawns.push({ chute: result!, existing });
              const firstPositions = g.liveChutes().filter((c) => g.chutes[c][0]).length;
              parallelSpawns += firstPositions > 1 ? 1 : 0;
            } else {
              expect(result).toBeNull();
            }
            return result;
          };

          let previousSpawn: number | null = null;
          let spawns = 0;
          let drops = 0;
          let spacedSpawns = 0;
          let emptySpawns = 0;
          let earlySpawns = 0;
          let highScoreSpawns = 0;
          let parallelSpawns = 0;

          for (let step = 0; step < 6000; step += 1) {
            if (g.phase === "bonus") g.update(BONUS_SCENE_MS + 100);
            expect(g.phase).toBe("playing");
            if (maxSpeed) {
              const highScores = [150, 180, 280, 550];
              g.debugSetScore(highScores[Math.floor(step / 100) % highScores.length]!);
              g.waitLoopMax = 6;
            }
            expect(g.liveChutes().length).toBe(game === "A" ? 4 : 6);

            const scoreBefore = g.score;
            const countBefore = g.spawnedEggCounter;
            const tickBefore = g.eggTicks;
            tickSpawns.length = 0;
            g.basket = CHUTES[step % CHUTES.length]!;
            avoidCracker(g);

            advanceOneTick(g);
            expect(g.eggTicks).toBe(tickBefore + 1);
            expect(g.dropsOnLastTick).toBeLessThanOrEqual(1);
            expect(tickSpawns.length).toBeLessThanOrEqual(1);
            const spawned = tickSpawns[0];
            if (spawned) {
              spawns += 1;
              expect(g.chutes[spawned.chute][0]).toBe(true);
              expect(g.liveChutes()).toContain(spawned.chute);
              if (spawned.existing > 0) {
                spacedSpawns += 1;
                expect(previousSpawn).not.toBeNull();
                const gap = g.eggTicks - previousSpawn!;
                expect(gap).toBeGreaterThanOrEqual(1);
                if (gap < 3) earlySpawns += 1;
              } else {
                emptySpawns += 1;
              }
              if (scoreBefore >= 150) highScoreSpawns += 1;
              previousSpawn = g.eggTicks;
            }

            drops += g.dropsOnLastTick;
            botPlay(g);
            if (!g.isCrackerInDanger()) expect(g.eggInDanger).toBeNull();
            expect(g.phase === "miss" || g.phase === "gameover").toBe(false);
            const pendingCracker = g.isCrackerInDanger() ? 1 : 0;
            expect(g.spawnedEggCounter).toBe(countBefore + tickSpawns.length - g.dropsOnLastTick + pendingCracker);
            // A dodged cracker is counted once when it reaches the drop point and again on the evaluation tick.
            expect(catches + dodges + pendingCracker).toBe(drops - dodges);
            expect(g.eggTicks - (previousSpawn ?? 0)).toBeLessThan(100);
            if (game === "A") {
              expect(g.chutes.leftUp.some(Boolean)).toBe(false);
              expect(g.chutes.rightUp.some(Boolean)).toBe(false);
            }
          }
          expect(drops).toBeGreaterThan(500);
          expect(spawns).toBeGreaterThan(500);
          expect(spacedSpawns).toBeGreaterThan(0);
          expect(emptySpawns).toBeGreaterThan(0);
          expect(earlySpawns).toBeGreaterThan(0);
          expect(highScoreSpawns).toBeGreaterThan(0);
          expect(parallelSpawns).toBeGreaterThan(0);
        }
      });
    }
  }
});

describe("even chute tick sound", () => {
  function setup(game: "A" | "B", seed = 1, baseWait = 0) {
    const heard: ChuteId[] = [];
    const g = new EggEngine({ rng: seededRng(seed), events: { onChuteTick: (chute) => heard.push(chute) } });
    g.start(game);
    postponeSideEvents(g);
    g.waitLoopMax = 0;
    const tick = () => {
      heard.length = 0;
      g.waitLoopMax = baseWait;
      const before = g.eggTicks;
      advanceOneTick(g);
      expect(g.eggTicks).toBe(before + 1);
      return [...heard];
    };
    return { g, tick };
  }

  for (const game of ["A", "B"] as const) {
    it("fires one chute tick when a bauble spawns on an empty chute in Game " + game, () => {
      const { g, tick } = setup(game);
      const internals = g as unknown as { rng: () => number };
      for (const chute of g.liveChutes()) {
        g.start(game);
        g.currentHen = chute;
        const heard = tick();
        expect(heard).toHaveLength(1);
        // The sound names the chute where the new bauble appeared (chosen at random).
        expect(g.liveChutes()).toContain(heard[0]);
        expect(g.chutes[heard[0]!][0]).toBe(true);
        expect(g.liveChutes().filter((c) => g.chutes[c][0])).toEqual(heard);
      }

      // Spawn on another empty chute while an existing bauble remains elsewhere.
      g.start(game);
      internals.rng = () => 0.1;
      const pool = g.liveChutes();
      const other = pool[3]!;
      const target = pool[0]!;
      g.chutes[other][2] = true;
      g.spawnedEggCounter = 1;
      g.maxEggs = 3;
      g.eggTicks = 10;
      g.currentHen = target;
      let heard = tick();
      expect(heard).toHaveLength(1);
      expect(g.chutes[heard[0]!][0]).toBe(true);
      expect(heard[0]).not.toBe(other);
      expect(g.chutes[other][2]).toBe(true);
      expect(g.spawnedEggCounter).toBe(2);

      // Moving an occupied chute and spawning (here or elsewhere) still fires only once.
      const occupied = pool.find((c) => g.chutes[c].some(Boolean) && c !== other) ?? target;
      g.currentHen = occupied;
      g.eggTicks = 20;
      heard = tick();
      expect(heard).toEqual([occupied]);
      expect(g.spawnedEggCounter).toBe(3);
      expect(g.chutes[occupied][1]).toBe(true);
    });
  }

  it("never skips a sound tick in Game B with one bauble and five empty chutes", () => {
    const pool = activeChutes("B");
    for (const occupied of pool) {
      for (const start of pool) {
        for (const allowSpawn of [false, true]) {
          const { g, tick } = setup("B");
          g.chutes[occupied][0] = true;
          g.spawnedEggCounter = 1;
          g.maxEggs = allowSpawn ? 3 : 1;
          for (let position = 1; position <= 5; position += 1) {
            if (position === 1) g.currentHen = start;
            const before = JSON.stringify(g.chutes);
            if (!allowSpawn && position === 5) g.setBasket(occupied);
            const scoreBefore = g.score;
            const heard = tick();
            expect(heard).toHaveLength(1);
            expect(JSON.stringify(g.chutes) !== before || g.eggInDanger !== null).toBe(true);
            expect(g.phase).toBe("playing");
            if (!allowSpawn) {
              expect(heard).toEqual([occupied]);
              if (position < 5) expect(g.chutes[occupied][position]).toBe(true);
              else expect(g.score).toBe(scoreBefore + 1);
            }
            botPlay(g);
          }
        }
      }
    }
  });

  for (const game of ["A", "B"] as const) {
    it("fires exactly one chute tick on every playing tick with multiple baubles in Game " + game, () => {
      let maxSimultaneous = 0;
      let spawnTicks = 0;
      let moveTicks = 0;
      for (let seed = 1; seed <= 4; seed += 1) {
        // Use a realistic minimum interval so expiring slowdowns do not compress several ticks.
        const { g, tick } = setup(game, seed * 7919, 12);
        g.debugSetScore(550);
        for (let step = 0; step < 400; step += 1) {
          if (g.phase === "bonus") g.update(BONUS_SCENE_MS + 100);
          expect(g.phase).toBe("playing");
          avoidCracker(g);
          const before = g.snapshot();
          const dodged = g.isCrackerInDanger();
          const heard = tick();
          if (dodged) expect(heard.length).toBeLessThanOrEqual(1);
          else expect(heard, "Game " + game + ", seed " + seed + ", step " + step).toHaveLength(1);
          const chute = heard[0];
          botPlay(g);
          if (dodged || chute === undefined) continue;
          if (before.chutes[chute].some(Boolean)) moveTicks += 1;
          else {
            spawnTicks += 1;
            expect(g.chutes[chute][0]).toBe(true);
          }
          const count = CHUTES.reduce((n, c) => n + g.chutes[c].filter(Boolean).length, 0);
          maxSimultaneous = Math.max(maxSimultaneous, count);
        }
        expect(g.score).toBeGreaterThan(550);
      }
      expect(maxSimultaneous).toBeGreaterThan(1);
      expect(spawnTicks).toBeGreaterThan(0);
      expect(moveTicks).toBeGreaterThan(0);
    });
  }
});

describe("random spawn chute", () => {
  function playAndCollectSpawns(game: "A" | "B", seed: number, steps: number) {
    const spawns: ChuteId[] = [];
    // A new wave after a bonus may start on any active branch.
    const newWaves = new Set<number>();
    let waveReset = false;
    const heard: ChuteId[] = [];
    const g = new EggEngine({ rng: seededRng(seed), events: { onChuteTick: (c) => heard.push(c) } });
    g.start(game);
    postponeSideEvents(g);
    g.debugSetScore(550);
    const internals = g as unknown as { maybeSpawn: () => ChuteId | null };
    const original = internals.maybeSpawn.bind(g);
    internals.maybeSpawn = () => {
      const result = original();
      if (result) {
        if (waveReset) newWaves.add(spawns.length);
        waveReset = false;
        spawns.push(result);
      }
      return result;
    };
    const ticksPerStep: number[] = [];
    for (let step = 0; step < steps; step += 1) {
      if (g.phase === "bonus") {
        g.update(BONUS_SCENE_MS + 100);
        waveReset = true;
      }
      expect(g.phase).toBe("playing");
      avoidCracker(g);
      heard.length = 0;
      const beforeDodge = g.isCrackerInDanger();
      advanceOneTick(g);
      ticksPerStep.push(beforeDodge ? 1 : heard.length);
      expect(g.dropsOnLastTick).toBeLessThanOrEqual(1);
      expect(g.liveChutes().length).toBe(game === "A" ? 4 : 6);
      botPlay(g);
    }
    return { spawns, newWaves, ticksPerStep, pool: [...g.liveChutes()] };
  }

  for (const game of ["A", "B"] as const) {
    it("spreads spawns across all active chutes in a varied, non-cyclic order in Game " + game, () => {
      const { spawns, newWaves, pool } = playAndCollectSpawns(game, 20261230, 3000);
      expect(spawns.length).toBeGreaterThan(200);
      // Every active chute gets spawns, roughly evenly.
      for (const chute of pool) {
        const share = spawns.filter((c) => c === chute).length / spawns.length;
        expect(share, chute).toBeGreaterThan(0.5 / pool.length);
        expect(share, chute).toBeLessThan(2 / pool.length);
      }
      // Not the strict clockwise order of the pool: count transitions to the pool successor.
      let successor = 0;
      let transitions = 0;
      const distinctSteps = new Set<number>();
      for (let i = 1; i < spawns.length; i += 1) {
        if (newWaves.has(i)) continue;
        const a = pool.indexOf(spawns[i - 1]!);
        const b = pool.indexOf(spawns[i]!);
        const step = (b - a + pool.length) % pool.length;
        distinctSteps.add(step);
        transitions += 1;
        if (step === 1) successor += 1;
      }
      expect(successor / transitions).toBeLessThan(0.6);
      expect(distinctSteps.has(0)).toBe(false);
      expect(distinctSteps.size).toBe(pool.length - 1);
    });

    it("never picks the same chute for two consecutive spawns when another chute is free in Game " + game, () => {
      for (const seed of [1, 7, 99]) {
        const { spawns, newWaves } = playAndCollectSpawns(game, seed * 104729, 3000);
        let repeats = 0;
        for (let i = 1; i < spawns.length; i += 1) if (!newWaves.has(i) && spawns[i] === spawns[i - 1]) repeats += 1;
        expect(spawns.length).toBeGreaterThan(200);
        expect(repeats, "Game " + game + " seed " + seed).toBe(0);
      }
    });

    it("keeps the steady metronome: exactly one chute tick per playing tick in Game " + game, () => {
      const { ticksPerStep } = playAndCollectSpawns(game, 4242, 1500);
      expect(ticksPerStep.every((n) => n === 1)).toBe(true);
    });
  }

  it("repeats a chute only when it is the single free chute", () => {
    const g = engine();
    const internal = g as unknown as { maybeSpawn: () => ChuteId | null; lastSpawnedChute: ChuteId | null };
    g.start("A");
    g.debugSetScore(550);
    const pool = g.liveChutes();
    for (const c of pool) g.chutes[c][0] = true;
    const only = pool[2]!;
    g.chutes[only][0] = false;
    g.spawnedEggCounter = 1;
    internal.lastSpawnedChute = only;
    expect(internal.maybeSpawn()).toBe(only);
  });

  it("resets the last spawned chute on start and after a miss clears the screen", () => {
    const g = engine();
    const internal = g as unknown as { lastSpawnedChute: ChuteId | null };
    g.start("B");
    g.waitLoopMax = 0;
    advanceOneTick(g);
    expect(internal.lastSpawnedChute).not.toBeNull();
    g.debugForceMiss("leftUp");
    expect(internal.lastSpawnedChute).toBeNull();
    g.update(1400);
    g.waitLoopMax = 0;
    advanceOneTick(g);
    expect(internal.lastSpawnedChute).not.toBeNull();
    g.start("A");
    expect(internal.lastSpawnedChute).toBeNull();
  });
});

describe("bonus milestone events", () => {
  function catchOne(game: EggEngine): void {
    const target = game.eggInDanger ?? "leftDown";
    game.basket = target === "leftDown" ? "rightUp" : "leftDown";
    game.setBasket(target);
  }

  it("passes the milestone score (100, 200, ... 1000) to onHundred", () => {
    const seen: number[] = [];
    const game = new EggEngine({ rng: () => 0.1, events: { onHundred: (m) => seen.push(m) } });
    game.start("A");
    for (const hundred of [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000]) {
      game.debugSetScore(hundred - 1);
      game.eggInDanger = "leftDown";
      catchOne(game);
      expect(game.score).toBe(hundred);
      if (game.phase === "bonus") game.update(BONUS_SCENE_MS + 10);
    }
    expect(seen).toEqual([100, 200, 300, 400, 500, 600, 700, 800, 900, 1000]);
  });

  it("keeps the bonus scene on screen for 4.5 s", () => {
    expect(BONUS_SCENE_MS).toBe(4500);
    expect(BONUS_SKIP_AFTER_MS).toBe(1200);
  });
});


describe("EggEngine tempo relief", () => {
  type Internal = {
    shiftCurrentHen: () => boolean;
    maybeSpawn: () => ChuteId | null;
  };

  function catchNormal(g: EggEngine): void {
    g.phase = "playing";
    g.eggInDanger = "leftDown";
    g.basket = "rightUp";
    g.setBasket("leftDown");
  }

  function miss(g: EggEngine, santa = false): void {
    g.phase = "playing";
    g.debugSetSanta(santa);
    g.debugForceMiss("leftUp");
  }

  function checkTick(g: EggEngine, expected: number): void {
    expect(g.effectiveWaitLoopMax()).toBe(expected);
    expect(g.snapshot().effectiveWaitLoopMax).toBe(expected);
  }

  for (const mode of ["A", "B"] as const) {
    it("slows by 4 while Santa is visible and restores speed afterwards in Game " + mode, () => {
      const g = engine();
      g.start(mode);
      g.waitLoopMax = 20;
      checkTick(g, 20);

      g.debugSetSanta(true);
      checkTick(g, 24);
      g.update(24 * 18);
      expect(g.eggTicks).toBe(0);
      g.update(18);
      expect(g.eggTicks).toBe(1);
      expect(g.waitLoopMax).toBe(20);

      g.debugSetSanta(false);
      checkTick(g, 20);
      expect(g.waitLoopMax).toBe(20);
    });

    it("recovers gradually for ten catches after a miss in Game " + mode, () => {
      const g = engine();
      g.start(mode);
      g.waitLoopMax = 20;
      miss(g);
      expect(g.missRecoveryLeft).toBe(10);
      g.update(1400);
      expect(g.phase).toBe("playing");
      checkTick(g, 23);

      g.setBasket("rightDown");
      expect(g.missRecoveryLeft).toBe(10);

      for (let caught = 1; caught <= 10; caught += 1) {
        catchNormal(g);
        expect(g.missRecoveryLeft).toBe(10 - caught);
        checkTick(g, caught < 10 ? 23 : 20);
      }
      catchNormal(g);
      expect(g.missRecoveryLeft).toBe(0);
      expect(g.waitLoopMax).toBe(20);

      miss(g);
      miss(g);
      expect(g.missRecoveryLeft).toBe(10);
      g.start(mode);
      expect(g.missRecoveryLeft).toBe(0);
      checkTick(g, 35);
    });

    it("spawns, moves and catches a frost bauble in Game " + mode, () => {
      let frosts = 0;
      const g = new EggEngine({ rng: () => 0.5, events: { onFrostCatch: () => { frosts += 1; } } });
      const internal = g as unknown as Internal;
      g.start(mode);
      g.waitLoopMax = 20;

      const first = g.nextFrostScore;
      expect(first).toBeGreaterThanOrEqual(40);
      expect(first).toBeLessThanOrEqual(70);
      g.debugSetScore(first - 1);
      internal.maybeSpawn();
      expect(g.frostBauble).toBeNull();

      g.debugSetScore(first);
      g.spawnedEggCounter = 0;
      const chute = internal.maybeSpawn()!;
      expect(g.frostBauble).toEqual({ chute, index: 0 });
      const next = g.nextFrostScore;
      expect(next - first).toBeGreaterThanOrEqual(40);
      expect(next - first).toBeLessThanOrEqual(70);

      // A different chute does not move the frost bauble.
      const other = g.liveChutes().find((c) => c !== chute)!;
      g.currentHen = other;
      internal.shiftCurrentHen();
      expect(g.frostBauble).toEqual({ chute, index: 0 });

      for (let index = 1; index <= 4; index += 1) {
        g.currentHen = chute;
        internal.shiftCurrentHen();
        expect(g.frostBauble).toEqual({ chute, index });
        expect(g.chutes[chute][index]).toBe(true);
      }

      // A drop point occupied by another chute holds the frost bauble in place.
      g.eggInDanger = other;
      g.currentHen = chute;
      expect(internal.shiftCurrentHen()).toBe(false);
      expect(g.frostBauble).toEqual({ chute, index: 4 });
      expect(g.chutes[chute][4]).toBe(true);

      // Catching a normal bauble does not activate the frost effect.
      g.basket = other === "leftDown" ? "rightUp" : "leftDown";
      g.setBasket(other);
      expect(frosts).toBe(0);
      expect(g.frostSlowLeftMs).toBe(0);
      expect(g.frostBauble).toEqual({ chute, index: 4 });

      g.currentHen = chute;
      internal.shiftCurrentHen();
      expect(g.eggInDanger).toBe(chute);
      expect(g.snapshot().frostBauble).toEqual({ chute, index: 5 });

      const snapshot = g.snapshot();
      snapshot.frostBauble!.index = 0;
      expect(g.frostBauble!.index).toBe(5);

      g.basket = other;
      g.setBasket(chute);
      expect(frosts).toBe(1);
      expect(g.frostBauble).toBeNull();
      expect(g.frostSlowLeftMs).toBe(12000);
      expect(g.snapshot().frostSlowLeftMs).toBe(12000);
      checkTick(g, 25);
      expect(g.waitLoopMax).toBe(20);

      // No second frost bauble during an active frost effect.
      g.spawnedEggCounter = 0;
      g.debugSetScore(next);
      internal.maybeSpawn();
      expect(g.frostBauble).toBeNull();

      // Prevent another frost bauble until the timer check is complete.
      g.nextFrostScore = 9999;
      // Keep the game from missing while advancing the timer.
      g.chutes = emptyChutes();
      g.eggInDanger = null;
      g.spawnedEggCounter = 0;

      g.phase = "bonus";
      g.update(1000);
      expect(g.frostSlowLeftMs).toBe(12000);
      g.phase = "playing";

      const timers = g as unknown as { stepAccum: number };
      // Advance in small steps, clearing the board so no miss interrupts the timer.
      for (let elapsed = 0; elapsed < 11900; elapsed += 100) {
        g.chutes = emptyChutes();
        g.eggInDanger = null;
        g.frostBauble = null;
        g.spawnedEggCounter = 0;
        g.update(100);
      }
      expect(g.frostSlowLeftMs).toBe(100);
      checkTick(g, 25);
      timers.stepAccum = 0;
      g.update(100);
      expect(g.frostSlowLeftMs).toBe(0);
      checkTick(g, 20);
      expect(g.waitLoopMax).toBe(20);
    });
  }

  for (const random of [0, 0.25, 0.5, 0.75, 0.999]) {
    it("keeps frost baubles at least 40 points apart with random value " + random, () => {
      const g = new EggEngine({ rng: () => random });
      const internal = g as unknown as Internal;
      g.start("B");
      const first = g.nextFrostScore;
      expect(first).toBe(40 + Math.floor(random * 31));
      expect(first).toBeGreaterThanOrEqual(40);

      g.debugSetScore(39);
      internal.maybeSpawn();
      expect(g.frostBauble).toBeNull();

      let previous: number | null = null;
      let count = 0;
      for (let cycle = 0; cycle < 4; cycle += 1) {
        const due = g.nextFrostScore;
        if (previous !== null) expect(due - previous).toBeGreaterThanOrEqual(40);

        g.chutes = emptyChutes();
        g.spawnedEggCounter = 0;
        g.eggInDanger = null;
        g.debugSetScore(due - 1);
        internal.maybeSpawn();
        expect(g.frostBauble).toBeNull();

        g.chutes = emptyChutes();
        g.spawnedEggCounter = 0;
        g.debugSetScore(due);
        internal.maybeSpawn();
        expect(g.frostBauble).not.toBeNull();
        previous = due;
        count += 1;

        expect(g.nextFrostScore - due).toBe(40 + Math.floor(random * 31));

        // Missing clears the board frost bauble but preserves an active timer.
        g.frostSlowLeftMs = 3000;
        miss(g);
        expect(g.frostBauble).toBeNull();
        expect(g.frostSlowLeftMs).toBe(3000);
        g.frostSlowLeftMs = 0;
      }
      expect(count).toBe(4);
    });
  }

  it("clears a missed frost bauble and resets relief on game over and restart", () => {
    const g = engine();
    g.start("A");
    g.frostBauble = { chute: "leftUp", index: 5 };
    g.eggInDanger = "leftUp";
    g.basket = "rightDown";
    g.waitLoopMax = 20;
    g.update(21 * 18);
    expect(g.phase).toBe("miss");
    expect(g.frostBauble).toBeNull();
    expect(g.missRecoveryLeft).toBe(10);
    expect(g.frostSlowLeftMs).toBe(0);

    g.frostSlowLeftMs = 5000;
    g.update(200);
    expect(g.frostSlowLeftMs).toBe(5000);

    g.update(1200);
    expect(g.phase).toBe("playing");
    g.missCounter = 3;
    g.halfMiss = false;
    miss(g);
    // Force the maximum penalty regardless of the previous state.
    g.missCounter = 3;
    g.halfMiss = false;
    g.update(1400);
    expect(g.phase).toBe("gameover");
    expect(g.missRecoveryLeft).toBe(0);
    expect(g.frostSlowLeftMs).toBe(0);
    expect(g.frostBauble).toBeNull();

    g.start("B");
    g.missRecoveryLeft = 5;
    g.frostSlowLeftMs = 5000;
    g.frostBauble = { chute: "rightUp", index: 2 };
    g.start("A");
    expect(g.missRecoveryLeft).toBe(0);
    expect(g.frostSlowLeftMs).toBe(0);
    expect(g.frostBauble).toBeNull();
  });

  it("caps combined slowdown at +7 and the effective interval at 36", () => {
    const g = engine();
    g.start("A");
    g.waitLoopMax = 12;
    g.santaVisible = true;
    g.missRecoveryLeft = 10;
    g.frostSlowLeftMs = 12000;
    checkTick(g, 19);

    g.waitLoopMax = 32;
    checkTick(g, 36);
    g.waitLoopMax = 35;
    checkTick(g, 36);
    expect(g.waitLoopMax).toBe(35);

    g.phase = "bonus";
    g.update(BONUS_SCENE_MS);
    // Ending the bonus clears the accumulated time so the next tick waits a full interval.
    const internal = g as unknown as { stepAccum: number };
    g.phase = "bonus";
    g.bonusElapsed = 0;
    g.waitLoopMax = 35;
    internal.stepAccum = 5000;
    g.update(BONUS_SCENE_MS);
    expect(g.phase).toBe("playing");
    expect(internal.stepAccum).toBe(0);

    g.santaVisible = false;
    g.missRecoveryLeft = 0;
    g.frostSlowLeftMs = 0;
    checkTick(g, 35);
  });
});


describe("EggEngine reindeer event", () => {
  function frozenGame(random: () => number = () => 0.5, onReindeerPeek?: () => void): EggEngine {
    const g = new EggEngine({ rng: random, events: { onReindeerPeek } });
    g.start("A");
    // Keep baubles still so the game does not end while waiting for the event.
    g.waitLoopMax = 1_000_000;
    return g;
  }

  type Internal = {
    reindeerTimer: number;
    reindeerCooldownMs: number;
    santaTimer: number;
    santaCooldownMs: number;
    snegurochkaCooldownMs: number;
    catCooldownMs: number;
    blizzardCooldownMs: number;
  };

  for (const value of [0, 0.5, 0.999]) {
    it("appears after a random first 15–77 seconds and stays 10 seconds (random " + value + ")", () => {
      let peeks = 0;
      const g = frozenGame(() => value, () => { peeks += 1; });
      const internal = g as unknown as Internal;
      const cooldown = 15000 + Math.floor(value * 62000);
      const repeat = 45000 + Math.floor(value * 25000);

      expect(internal.reindeerCooldownMs).toBe(cooldown);
      expect(g.reindeerVisible).toBe(false);
      // Isolate reindeer timing; mutual exclusion is covered separately.
      internal.santaCooldownMs = 1_000_000;
      internal.snegurochkaCooldownMs = 1_000_000;
      internal.catCooldownMs = 1_000_000;
      internal.blizzardCooldownMs = 1_000_000;
      g.update(cooldown - 1);
      expect(g.reindeerVisible).toBe(false);
      expect(peeks).toBe(0);

      g.update(1);
      expect(g.reindeerVisible).toBe(true);
      expect(g.snapshot().reindeerVisible).toBe(true);
      expect(peeks).toBe(1);

      g.update(9999);
      expect(g.reindeerVisible).toBe(true);
      g.update(1);
      expect(g.reindeerVisible).toBe(false);
      expect(g.snapshot().reindeerVisible).toBe(false);
      expect(internal.reindeerCooldownMs).toBe(repeat);
      expect(internal.reindeerCooldownMs).toBeGreaterThanOrEqual(45000);
      expect(internal.reindeerCooldownMs).toBeLessThan(70000);

      g.update(44999);
      expect(g.reindeerVisible).toBe(false);
      g.update(repeat - 44999);
      expect(g.reindeerVisible).toBe(true);
      expect(peeks).toBe(2);
    });
  }

  it("counts only active playing time", () => {
    const g = frozenGame();
    const internal = g as unknown as Internal;
    g.update(1000);
    g.phase = "bonus";
    g.update(1000);
    g.phase = "miss";
    g.debugSetSanta(false);
    (g as unknown as { pauseLeft: number }).pauseLeft = 5000;
    g.update(1000);
    expect(internal.reindeerTimer).toBe(1000);
    g.phase = "playing";
    g.update(1000);
    expect(internal.reindeerTimer).toBe(2000);
  });

  it("waits for Santa to leave before the reindeer appears", () => {
    let peeks = 0;
    const g = frozenGame(() => 0, () => { peeks += 1; });
    const internal = g as unknown as Internal;
    g.update(19000);
    g.debugSetSanta(true);
    internal.santaTimer = 0;
    g.update(5000);
    expect(g.santaVisible).toBe(true);
    expect(g.reindeerVisible).toBe(false);
    expect(peeks).toBe(0);

    g.update(4999);
    expect(g.santaVisible).toBe(true);
    expect(g.reindeerVisible).toBe(false);

    g.update(1);
    expect(g.santaVisible).toBe(false);
    expect(g.reindeerVisible).toBe(false);
    expect(peeks).toBe(0);
    g.update(GLOBAL_EVENT_GAP_MIN_MS - 1);
    expect(g.reindeerVisible).toBe(false);
    expect(peeks).toBe(0);
    g.update(1);
    expect(g.reindeerVisible).toBe(true);
    expect(peeks).toBe(1);
  });

  it("waits for the reindeer to leave before Santa appears", () => {
    let santas = 0;
    const g = new EggEngine({ rng: () => 0, events: { onSantaPeek: () => { santas += 1; } } });
    g.start("B");
    g.waitLoopMax = 1_000_000;
    const internal = g as unknown as Internal;
    internal.santaCooldownMs = 1_000_000;

    g.update(15000);
    expect(g.reindeerVisible).toBe(true);
    internal.santaTimer = 0;
    internal.santaCooldownMs = 5000;

    g.update(5000);
    expect(g.reindeerVisible).toBe(true);
    expect(g.santaVisible).toBe(false);
    g.update(4999);
    expect(g.reindeerVisible).toBe(true);
    expect(g.santaVisible).toBe(false);
    expect(santas).toBe(0);

    g.update(1);
    expect(g.reindeerVisible).toBe(false);
    expect(g.santaVisible).toBe(false);
    g.update(GLOBAL_EVENT_GAP_MIN_MS - 1);
    expect(g.santaVisible).toBe(false);
    expect(santas).toBe(0);
    g.update(1);
    expect(g.reindeerVisible).toBe(false);
    expect(g.santaVisible).toBe(true);
    expect(santas).toBe(1);
  });

  it("never shows Santa and the reindeer together during a long game", () => {
    let seed = 12345;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    let clock = 0;
    const starts: number[] = [];
    const g = frozenGame(rng, () => { starts.push(clock); });
    let hiddenAt = 0;
    let wasVisible = false;
    let santaSeen = false;

    const ensureBaubles = () => {
      g.chutes.leftMid[0] = true;
      g.chutes.leftMid[1] = true;
      g.chutes.rightMid[0] = true;
      g.chutes.rightMid[1] = true;
    };

    for (clock = 250; clock <= 600000; clock += 250) {
      ensureBaubles();
      g.update(250);
      expect(g.santaVisible && g.reindeerVisible).toBe(false);
      if (g.santaVisible) santaSeen = true;
      if (!wasVisible && g.reindeerVisible) {
        expect(clock - hiddenAt).toBeGreaterThanOrEqual(hiddenAt === 0 ? 15000 : 45000);
      }
      if (wasVisible && !g.reindeerVisible) hiddenAt = clock;
      wasVisible = g.reindeerVisible;
    }
    expect(starts.length).toBeGreaterThanOrEqual(5);
    expect(santaSeen).toBe(true);
  });

  for (const mode of ["A", "B"] as const) {
    it("speeds up ticks by about 15 percent without going below 12 in Game " + mode, () => {
      const g = engine();
      g.start(mode);
      for (const base of [12, 13, 16, 20, 26, 30, 35]) {
        g.waitLoopMax = base;
        g.debugSetReindeer(false);
        checkSpeed(g, base);

        g.debugSetReindeer(true);
        const expected = Math.max(12, Math.round((base + 1) * 0.85) - 1);
        checkSpeed(g, expected);
        expect(g.effectiveWaitLoopMax()).toBeGreaterThanOrEqual(12);
        expect(g.waitLoopMax).toBe(base);

        g.debugSetReindeer(false);
        checkSpeed(g, base);
      }

      g.waitLoopMax = 29;
      g.frostSlowLeftMs = 12000;
      g.missRecoveryLeft = 10;
      g.debugSetReindeer(true);
      checkSpeed(g, Math.round(37 * 0.85) - 1);
    });
  }

  function checkSpeed(g: EggEngine, expected: number): void {
    expect(g.effectiveWaitLoopMax()).toBe(expected);
    expect(g.snapshot().effectiveWaitLoopMax).toBe(expected);
  }

  it("uses the accelerated interval for actual game ticks", () => {
    const g = engine();
    g.start("A");
    g.waitLoopMax = 39;
    // 40 * 18 = 720 ms; 85% gives an interval of 34 * 18 = 612 ms.
    g.debugSetReindeer(true);
    expect(g.effectiveWaitLoopMax()).toBe(33);
    g.update(33 * 18 + 17);
    expect(g.eggTicks).toBe(0);
    g.update(1);
    expect(g.eggTicks).toBe(1);
  });

  it("resets the reindeer on restart and game over", () => {
    const g = frozenGame(() => 0);
    const internal = g as unknown as Internal;
    internal.santaCooldownMs = 1_000_000;
    g.update(15000);
    expect(g.reindeerVisible).toBe(true);

    g.start("B");
    expect(g.reindeerVisible).toBe(false);
    expect(internal.reindeerTimer).toBe(0);
    expect(internal.reindeerCooldownMs).toBe(15000);

    g.waitLoopMax = 1_000_000;
    internal.santaCooldownMs = 1_000_000;
    g.update(15000);
    expect(g.reindeerVisible).toBe(true);
    g.missCounter = 3;
    g.halfMiss = false;
    // Create a miss while retaining an otherwise valid game-over state.
    g.debugForceMiss("leftUp");
    g.missCounter = 3;
    g.halfMiss = false;
    g.update(1400);
    expect(g.phase).toBe("gameover");
    expect(g.reindeerVisible).toBe(false);
    expect(internal.reindeerTimer).toBe(0);
    expect(g.snapshot().reindeerVisible).toBe(false);
  });
});


describe("EggEngine new holiday events", () => {
  function frozen(random: () => number = () => 0, events: EngineEvents = {}) {
    const g = new EggEngine({ rng: random, events });
    g.start("B");
    g.waitLoopMax = 1_000_000;
    return g;
  }

  type Timers = {
    santaCooldownMs: number;
    reindeerCooldownMs: number;
    snegurochkaCooldownMs: number;
    catCooldownMs: number;
    blizzardCooldownMs: number;
  };

  function isolate(g: EggEngine): Timers {
    const internal = g as unknown as Timers;
    internal.santaCooldownMs = 1_000_000;
    internal.reindeerCooldownMs = 1_000_000;
    internal.snegurochkaCooldownMs = 1_000_000;
    internal.catCooldownMs = 1_000_000;
    internal.blizzardCooldownMs = 1_000_000;
    return internal;
  }

  it.each([0, 0.5, 0.999])("shows Snegurochka after a random first 20–120 seconds for 10 seconds (random %s)", (value) => {
    let peeks = 0;
    const g = frozen(() => value, { onSnegurochkaPeek: () => { peeks += 1; } });
    const initialCooldown = (g as unknown as Timers).snegurochkaCooldownMs;
    const internal = isolate(g);
    const cooldown = 20000 + Math.floor(value * 100000);
    expect(initialCooldown).toBe(cooldown);
    internal.snegurochkaCooldownMs = cooldown;
    g.update(cooldown - 1);
    expect(g.snegurochkaVisible).toBe(false);
    g.update(1);
    expect(g.snegurochkaVisible).toBe(true);
    expect(g.snapshot().snegurochkaVisible).toBe(true);
    expect(peeks).toBe(1);
    g.update(9999);
    expect(g.snegurochkaVisible).toBe(true);
    g.update(1);
    expect(g.snegurochkaVisible).toBe(false);
    expect(internal.snegurochkaCooldownMs).toBe(90000 + Math.floor(value * 50000));
  });

  it("doubles ordinary catches while Snegurochka is visible", () => {
    const g = frozen();
    isolate(g);
    g.debugSetSnegurochka(true);
    g.eggInDanger = "leftDown";
    g.basket = "rightDown";
    g.spawnedEggCounter = 1;
    g.setBasket("leftDown");
    expect(g.score).toBe(2);
    expect(g.snapshot().doubleScoreActive).toBe(true);
  });

  it.each([0, 0.999])("shows the cat after a random first 25–120 seconds for 12 seconds (random %s)", (value) => {
    const sides: string[] = [];
    const g = frozen(() => value, { onCatPeek: (side) => { sides.push(side); } });
    const initialCooldown = (g as unknown as Timers).catCooldownMs;
    const internal = isolate(g);
    const cooldown = 25000 + Math.floor(value * 95000);
    expect(initialCooldown).toBe(cooldown);
    internal.catCooldownMs = cooldown;
    g.update(cooldown - 1);
    expect(g.catSide).toBeNull();
    g.update(1);
    expect(g.catSide === "left" || g.catSide === "right").toBe(true);
    expect(sides).toHaveLength(1);
    g.update(11999);
    expect(g.catSide).not.toBeNull();
    g.update(1);
    expect(g.catSide).toBeNull();
    expect(internal.catCooldownMs).toBe(90000 + Math.floor(value * 50000));
  });

  it.each(["left", "right"] as const)("spawns baubles on both trees when the cat is on the %s", (side) => {
    let seed = 1;
    const g = frozen(() => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    });
    isolate(g);
    g.debugSetCat(side);
    g.maxEggs = 6;
    const spawn = (g as unknown as { maybeSpawn: () => ChuteId | null }).maybeSpawn.bind(g);
    const seen = new Set<string>();
    for (let i = 0; i < 30; i += 1) {
      g.chutes = emptyChutes();
      g.spawnedEggCounter = 0;
      const chute = spawn();
      expect(chute).not.toBeNull();
      seen.add(chute!.startsWith("left") ? "left" : "right");
    }
    expect([...seen].sort()).toEqual(["left", "right"]);
    expect(g.catSide).toBe(side);
  });

  it.each([0, 0.999])("starts the blizzard after a random first 23–108 seconds for 10 seconds (random %s)", (value) => {
    let starts = 0;
    const g = frozen(() => value, { onBlizzardStart: () => { starts += 1; } });
    const initialCooldown = (g as unknown as Timers).blizzardCooldownMs;
    const internal = isolate(g);
    const cooldown = 23000 + Math.floor(value * 85000);
    expect(initialCooldown).toBe(cooldown);
    internal.blizzardCooldownMs = cooldown;
    g.update(cooldown - 1);
    expect(g.blizzardActive).toBe(false);
    g.update(1);
    expect(g.blizzardActive).toBe(true);
    expect(starts).toBe(1);
    g.update(9999);
    expect(g.blizzardActive).toBe(true);
    g.update(1);
    expect(g.blizzardActive).toBe(false);
    expect(internal.blizzardCooldownMs).toBe(85000 + Math.floor(value * 40000));
  });

  it("makes the blizzard denser, raises the bauble cap by one, and doubles catches", () => {
    const g = frozen(() => 0.5);
    isolate(g);
    g.debugSetBlizzard(true);
    const bit = (g as unknown as { randomBit: () => boolean }).randomBit.bind(g);
    expect(bit()).toBe(true);
    g.debugSetBlizzard(false);
    expect(bit()).toBe(false);

    g.debugSetBlizzard(true);
    g.maxEggs = 2;
    g.spawnedEggCounter = 2;
    const spawn = (g as unknown as { maybeSpawn: () => ChuteId | null }).maybeSpawn.bind(g);
    expect(spawn()).not.toBeNull();
    g.spawnedEggCounter = 3;
    expect(spawn()).toBeNull();

    g.score = 0;
    g.eggInDanger = "rightDown";
    g.basket = "leftDown";
    g.setBasket("rightDown");
    expect(g.score).toBe(2);
    expect(g.snapshot().doubleScoreActive).toBe(true);
  });

  it("awards five points for a golden bauble and keeps milestone checks", () => {
    let golden = 0;
    const g = frozen(() => 0, { onGoldenCatch: () => { golden += 1; } });
    isolate(g);
    g.score = 98;
    g.goldenBauble = { chute: "leftDown", index: 5 };
    g.eggInDanger = "leftDown";
    g.basket = "rightDown";
    g.spawnedEggCounter = 1;
    g.setBasket("leftDown");
    expect(g.score).toBe(103);
    expect(golden).toBe(1);
    expect(g.goldenBauble).toBeNull();
  });

  it.each([[0, 12], [0.5, 19], [0.999, 25]])("schedules crackers every 12–25 points (random %s)", (value, interval) => {
    let random = value;
    const g = frozen(() => random);
    isolate(g);
    expect(g.nextCrackerScore).toBe(interval);
    const spawn = (g as unknown as { maybeSpawn: () => ChuteId | null }).maybeSpawn.bind(g);
    const spawnFresh = () => {
      g.chutes = emptyChutes();
      g.spawnedEggCounter = 0;
      return spawn();
    };
    g.nextFrostScore = 1000;
    g.nextGoldenScore = 1000;
    g.score = interval - 1;
    spawnFresh();
    expect(g.crackerBauble).toBeNull();

    g.score = interval;
    random = 0.999;
    const first = spawnFresh();
    expect(g.crackerBauble).toEqual({ chute: first, index: 0 });
    expect(g.nextCrackerScore).toBe(interval + 25);

    g.crackerBauble = null;
    g.score = interval + 24;
    spawnFresh();
    expect(g.crackerBauble).toBeNull();

    g.score = interval + 25;
    random = 0;
    const second = spawnFresh();
    expect(g.crackerBauble).toEqual({ chute: second, index: 0 });
    expect(g.nextCrackerScore).toBe(interval + 37);

    random = value;
    g.start("A");
    expect(g.nextCrackerScore).toBe(interval);
  });

  it("does not place golden or cracker on the same bauble as frost", () => {
    const g = frozen(() => 0);
    isolate(g);
    g.score = 80;
    g.nextFrostScore = 40;
    g.nextGoldenScore = 50;
    g.nextCrackerScore = 20;
    g.spawnedEggCounter = 0;
    const spawn = (g as unknown as { maybeSpawn: () => ChuteId | null }).maybeSpawn.bind(g);
    const chute = spawn();
    expect(chute).not.toBeNull();
    expect(g.frostBauble?.chute).toBe(chute);
    expect(g.goldenBauble).toBeNull();
    expect(g.crackerBauble).toBeNull();
  });

  it("adds half a penalty when a cracker is caught", () => {
    let booms = 0;
    const g = frozen(() => 0, { onCrackerBoom: () => { booms += 1; } });
    isolate(g);
    g.crackerBauble = { chute: "leftDown", index: 5 };
    g.eggInDanger = "leftDown";
    g.basket = "rightDown";
    g.setBasket("leftDown");
    expect(booms).toBe(1);
    expect(g.phase).toBe("miss");
    expect(g.missCounter).toBe(1);
    expect(g.halfMiss).toBe(true);
    expect(g.missRecoveryLeft).toBe(10);
    expect(g.score).toBe(0);
    expect(g.crackerBauble).toBeNull();
  });

  it("awards three points and confetti when a cracker is dodged", () => {
    let dodges = 0;
    const g = frozen(() => 0, { onCrackerDodge: () => { dodges += 1; } });
    isolate(g);
    g.crackerBauble = { chute: "leftDown", index: 5 };
    g.eggInDanger = "leftDown";
    g.basket = "rightDown";
    g.spawnedEggCounter = 2;
    g.chutes.rightUp[1] = true;
    advanceOneTick(g);
    expect(dodges).toBe(1);
    expect(g.phase).toBe("playing");
    expect(g.score).toBe(3);
    expect(g.missCounter).toBe(0);
    expect(g.crackerPopSide).toBe("left");
    expect(g.chutes.rightUp[1]).toBe(true);
    expect(g.spawnedEggCounter).toBe(1);
  });

  it("keeps all five global events mutually exclusive", () => {
    const g = frozen(() => 0);
    const internal = isolate(g);
    const others = () => [g.santaVisible, g.reindeerVisible, g.snegurochkaVisible, g.catSide !== null, g.blizzardActive].filter(Boolean).length;

    g.debugSetSanta(true);
    internal.reindeerCooldownMs = 0;
    internal.snegurochkaCooldownMs = 0;
    internal.catCooldownMs = 0;
    internal.blizzardCooldownMs = 0;
    g.update(1);
    expect(g.santaVisible).toBe(true);
    expect(others()).toBe(1);

    g.debugSetReindeer(true);
    internal.santaCooldownMs = 0;
    internal.snegurochkaCooldownMs = 0;
    internal.catCooldownMs = 0;
    internal.blizzardCooldownMs = 0;
    g.update(1);
    expect(g.reindeerVisible).toBe(true);
    expect(others()).toBe(1);

    g.debugSetSnegurochka(true);
    internal.santaCooldownMs = 0;
    internal.reindeerCooldownMs = 0;
    internal.catCooldownMs = 0;
    internal.blizzardCooldownMs = 0;
    g.update(1);
    expect(g.snegurochkaVisible).toBe(true);
    expect(others()).toBe(1);

    g.debugSetCat("right");
    internal.santaCooldownMs = 0;
    internal.reindeerCooldownMs = 0;
    internal.snegurochkaCooldownMs = 0;
    internal.blizzardCooldownMs = 0;
    g.update(1);
    expect(g.catSide).toBe("right");
    expect(others()).toBe(1);

    g.debugSetBlizzard(true);
    internal.santaCooldownMs = 0;
    internal.reindeerCooldownMs = 0;
    internal.snegurochkaCooldownMs = 0;
    internal.catCooldownMs = 0;
    g.update(1);
    expect(g.blizzardActive).toBe(true);
    expect(others()).toBe(1);
  });
});

describe("EggEngine global event schedule", () => {
  const defs = [
    { name: "santa", key: "santaCooldownMs", duration: 10000, min: 30000, range: 30000 },
    { name: "reindeer", key: "reindeerCooldownMs", duration: 10000, min: 45000, range: 25000 },
    { name: "snegurochka", key: "snegurochkaCooldownMs", duration: 10000, min: 90000, range: 50000 },
    { name: "cat", key: "catCooldownMs", duration: 12000, min: 90000, range: 50000 },
    { name: "blizzard", key: "blizzardCooldownMs", duration: 10000, min: 85000, range: 40000 },
  ] as const;

  function active(g: EggEngine): string | null {
    const list = [
      g.santaVisible ? "santa" : null,
      g.reindeerVisible ? "reindeer" : null,
      g.snegurochkaVisible ? "snegurochka" : null,
      g.catSide !== null ? "cat" : null,
      g.blizzardActive ? "blizzard" : null,
    ].filter((x): x is string => x !== null);
    expect(list.length).toBeLessThanOrEqual(1);
    return list[0] ?? null;
  }

  it("uses the original minimum cooldowns after each event, enforces a random 3–7 second break, and lets any event appear first", () => {
    const internalOf = (g: EggEngine) => g as unknown as Record<string, number>;
    expect(GLOBAL_EVENT_GAP_MIN_MS).toBe(3000);
    expect(GLOBAL_EVENT_GAP_WINDOW_MS).toBe(4000);

    for (const value of [0, 0.5, 0.999]) {
      for (const def of defs) {
        const g = new EggEngine({ rng: () => value });
        g.start("A");
        g.waitLoopMax = 1_000_000;
        const internal = internalOf(g);
        for (const other of defs) {
          if (other.name !== def.name) internal[other.key] = 1_000_000;
        }
        g.update(internal[def.key]!);
        expect(active(g)).toBe(def.name);
        g.update(def.duration);
        expect(active(g)).toBeNull();

        const repeat = def.min + Math.floor(value * def.range);
        expect(internal[def.key]).toBe(repeat);
        expect(repeat).toBeGreaterThanOrEqual(def.min);
        const gap = 3000 + Math.floor(value * 4000);
        expect(internal.globalEventGapLeftMs).toBe(gap);
        expect(internal.globalEventGapLeftMs).toBeGreaterThanOrEqual(3000);
        expect(internal.globalEventGapLeftMs).toBeLessThanOrEqual(7000);
        g.update(repeat - 1);
        expect(active(g)).toBeNull();
        g.update(1);
        expect(active(g)).toBe(def.name);
      }
    }

    // Every other event is already ready when each selected event ends.
    for (const [index, def] of defs.entries()) {
      const value = [0, 0.25, 0.5, 0.75, 0.999][index]!;
      const g = new EggEngine({ rng: () => value });
      g.start("B");
      g.waitLoopMax = 1_000_000;
      const internal = internalOf(g);
      for (const other of defs) internal[other.key] = 1_000_000;
      internal[def.key] = 0;
      g.update(1);
      expect(active(g)).toBe(def.name);
      // Make the remaining events ready while this event is visible.
      for (const other of defs) {
        if (other.name !== def.name) internal[other.key] = 0;
      }
      g.update(def.duration);
      expect(active(g)).toBeNull();

      g.phase = "bonus";
      g.update(2000);
      g.phase = "miss";
      internal.pauseLeft = 5000;
      g.update(2000);
      g.phase = "playing";
      const gap = 3000 + Math.floor(value * 4000);
      expect(internal.globalEventGapLeftMs).toBe(gap);

      g.update(2999);
      expect(active(g)).toBeNull();
      if (gap > 3000) g.update(gap - 3000);
      expect(active(g)).toBeNull();
      g.update(1);
      expect(active(g)).not.toBeNull();
      expect(active(g)).not.toBe(def.name);
    }

    const firstEvents = new Set<string>();
    for (let seed = 1; seed <= 40; seed += 1) {
      let state = seed;
      const rng = () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 4294967296;
      };
      const g = new EggEngine({ rng });
      g.start("A");
      g.waitLoopMax = 1_000_000;
      let previous: string | null = null;
      let endedAt: number | null = null;
      const hidden = new Map<string, number>();
      const shown = new Set<string>();

      const limit = seed <= 5 ? 600000 : 140000;
      for (let clock = 250; clock <= limit; clock += 250) {
        g.update(250);
        const current = active(g);
        if (current === previous) continue;
        if (previous !== null) {
          endedAt = clock;
          hidden.set(previous, clock);
        }
        if (current !== null) {
          if (endedAt !== null) expect(clock - endedAt).toBeGreaterThanOrEqual(GLOBAL_EVENT_GAP_MIN_MS);
          if (shown.has(current)) {
            const def = defs.find((d) => d.name === current)!;
            expect(clock - hidden.get(current)!).toBeGreaterThanOrEqual(def.min);
          } else if (shown.size === 0) {
            firstEvents.add(current);
          }
          shown.add(current);
        }
        previous = current;
        if (seed > 5 && current !== null) break;
      }
    }
    expect([...firstEvents].sort()).toEqual(["blizzard", "cat", "reindeer", "santa", "snegurochka"]);
  });

  it("resets the break between global events on restart and game over", () => {
    const g = new EggEngine({ rng: () => 0 });
    const internal = g as unknown as Record<string, number>;
    g.start("A");
    g.waitLoopMax = 1_000_000;
    g.update(15000);
    expect(g.santaVisible).toBe(true);
    g.update(10000);
    expect(internal.globalEventGapLeftMs).toBe(GLOBAL_EVENT_GAP_MIN_MS);
    g.start("B");
    expect(internal.globalEventGapLeftMs).toBe(0);

    g.waitLoopMax = 1_000_000;
    g.update(15000);
    g.update(10000);
    expect(internal.globalEventGapLeftMs).toBe(GLOBAL_EVENT_GAP_MIN_MS);
    g.debugForceMiss("leftUp");
    g.missCounter = 3;
    g.halfMiss = false;
    g.update(1400);
    expect(g.phase).toBe("gameover");
    expect(internal.globalEventGapLeftMs).toBe(0);
  });
});
