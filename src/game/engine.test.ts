import { describe, expect, it } from "vitest";
import { EggEngine } from "./engine";
import { chuteRow, isGameOver, missHalves, stepCatcher } from "./types";

function engine(): EggEngine {
  return new EggEngine({ rng: () => 0.1 });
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
    expect(game.waitLoopMax).toBe(25);
  });

  it("starts Game B faster than Game A", () => {
    const game = engine();
    game.start("A");
    const a = game.waitLoopMax;
    game.start("B");
    expect(game.waitLoopMax).toBeLessThan(a);
  });

  it("keeps Game A on four starter chutes until 100, then opens all six", () => {
    const game = engine();
    game.start("A");
    expect(game.liveChutes()).toEqual(["leftMid", "leftDown", "rightMid", "rightDown"]);
    game.debugSetScore(100);
    expect(game.liveChutes()).toHaveLength(6);
  });

  it("opens all six chutes immediately in Game B", () => {
    const game = engine();
    game.start("B");
    expect(game.liveChutes()).toHaveLength(6);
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
        let lastTicks = 0;
        for (let step = 0; step < 6000; step += 1) {
          // Perfect auto-player: stand under the bauble that is about to drop / has dropped.
          if (engine.eggInDanger) engine.setBasket(engine.eggInDanger);
          else {
            const pool = engine.liveChutes();
            const ready = pool.find((chute) => engine.chutes[chute][4]);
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

  it("ends automatically after about 3.8 s", () => {
    const game = engine();
    game.start("A");
    game.debugSetScore(999);
    game.eggInDanger = "rightMid";
    game.basket = "leftUp";
    game.setBasket("rightMid");
    expect(game.bonusMilestone).toBe(1000);
    game.update(3700);
    expect(game.phase).toBe("bonus");
    game.update(200);
    expect(game.phase).toBe("playing");
  });
});

describe("EggEngine Santa schedule", () => {
  it("cycles hidden intervals by minute: 20s -> 15s -> 10s -> 20s", () => {
    let peeks = 0;
    const e = new EggEngine({
      rng: () => 0.1,
      events: { onSantaPeek: () => { peeks += 1; } },
    });
    e.start("A");
    const stepPlaying = (ms: number) => {
      e.phase = "playing";
      e.missCounter = 0;
      e.halfMiss = false;
      e.update(ms);
    };

    expect(e.santaVisible).toBe(false);

    // Minute 1 (0..60s): hidden 20s
    stepPlaying(19999);
    expect(e.santaVisible).toBe(false);
    stepPlaying(1); // 20s -> appears
    expect(e.santaVisible).toBe(true);
    expect(peeks).toBe(1);
    stepPlaying(5000); // 25s -> hides
    expect(e.santaVisible).toBe(false);

    // Still minute 1: 20s -> 45s appears, 50s hides
    stepPlaying(20000);
    expect(e.santaVisible).toBe(true);
    stepPlaying(5000);
    expect(e.santaVisible).toBe(false);

    // Crosses into minute 2 (>= 60s): threshold becomes 15s
    stepPlaying(14999); // 64.999s
    expect(e.santaVisible).toBe(false);
    stepPlaying(1); // 65s -> appears after 15s
    expect(e.santaVisible).toBe(true);

    // Finish minute 2 -> reach 120s (minute 3: threshold 10s)
    stepPlaying(5000); // 70s hides
    stepPlaying(15000); // 85s appears
    stepPlaying(5000); // 90s hides
    stepPlaying(15000); // 105s appears
    stepPlaying(5000); // 110s hides
    stepPlaying(9999); // 119.999s (still minute 2, threshold 15s)
    expect(e.santaVisible).toBe(false);
    stepPlaying(1); // 120s (minute 3, threshold 10s) -> appears!
    expect(e.santaVisible).toBe(true);

    // Advance across minute 3 (120..180s) -> minute 4 (>= 180s: cycles back to 20s)
    for (let t = 120; t < 180; t += 15) {
      stepPlaying(5000);
      stepPlaying(10000);
    }
    // Last iteration hid at 170s; at 180s (minute 4) threshold is already back to 20s,
    // so Santa stays hidden until 170s + 20s = 190s.
    expect(e.santaVisible).toBe(false);
    stepPlaying(9999); // 189.999s
    expect(e.santaVisible).toBe(false);
    stepPlaying(1); // 190s -> appears after 20s again
    expect(e.santaVisible).toBe(true);
  });
});

describe("EggEngine 50-point half-miss heal", () => {
  it("heals half a broken bauble every 50 points", () => {
    const g = engine();
    g.start("A");
    // Give 2.0 misses (missCounter=2, halfMiss=false)
    g.debugSetSanta(false);
    g.debugForceMiss();
    g.phase = "playing";
    g.debugForceMiss();
    g.phase = "playing";
    expect(g.missCounter).toBe(2);
    expect(g.halfMiss).toBe(false);

    // Catch 50th point: 2.0 -> 1.5 (missCounter=2, halfMiss=true)
    g.debugSetScore(49);
    g.eggInDanger = "leftDown";
    g.basket = "rightUp";
    g.setBasket("leftDown");
    expect(g.score).toBe(50);
    expect(g.missCounter).toBe(2);
    expect(g.halfMiss).toBe(true);

    // Catch 100th point: 1.5 -> 1.0 (missCounter=1, halfMiss=false)
    g.debugSetScore(99);
    g.eggInDanger = "leftDown";
    g.basket = "rightUp";
    g.setBasket("leftDown");
    expect(g.score).toBe(100);
    expect(g.missCounter).toBe(1);
    expect(g.halfMiss).toBe(false);

    // Catch 150th point: 1.0 -> 0.5 (missCounter=1, halfMiss=true)
    g.phase = "playing";
    g.debugSetScore(149);
    g.eggInDanger = "leftDown";
    g.basket = "rightUp";
    g.setBasket("leftDown");
    expect(g.score).toBe(150);
    expect(g.missCounter).toBe(1);
    expect(g.halfMiss).toBe(true);

    // Catch 250th point: 0.5 -> 0.0 (missCounter=0, halfMiss=false)
    g.debugSetScore(249);
    g.eggInDanger = "leftDown";
    g.basket = "rightUp";
    g.setBasket("leftDown");
    expect(g.score).toBe(250);
    expect(g.missCounter).toBe(0);
    expect(g.halfMiss).toBe(false);
  });
});

describe("EggEngine onHalfHeal event", () => {
  it("fires when a half-miss is healed and stays silent at zero misses", () => {
    let heals = 0;
    const g = new EggEngine({
      rng: () => 0.2,
      events: { onHalfHeal: () => { heals += 1; } },
    });
    g.start("A");
    // Zero misses at 50 points -> no heal sound
    g.debugSetScore(49);
    g.eggInDanger = "leftDown";
    g.basket = "rightUp";
    g.setBasket("leftDown");
    expect(heals).toBe(0);

    // 1 miss at 150 points -> heals and fires onHalfHeal
    g.debugSetSanta(false);
    g.debugForceMiss();
    g.phase = "playing";
    g.debugSetScore(149);
    g.eggInDanger = "leftDown";
    g.basket = "rightUp";
    g.setBasket("leftDown");
    expect(heals).toBe(1);
    expect(g.missCounter).toBe(1);
    expect(g.halfMiss).toBe(true);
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
  });
});
