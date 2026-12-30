import { describe, expect, it } from "vitest";
import { BONUS_SCENE_MS, BONUS_SKIP_AFTER_MS, EggEngine } from "./engine";
import { CHUTES, emptyChutes, type ChuteId, type GameKind } from "./types";

type Internal = Record<string, unknown> & {
  stepAccum: number;
  lastSpawnedChute: ChuteId | null;
  maybeSpawn: () => ChuteId | null;
};

const timerKeys = [
  "santaTimer", "santaCooldownMs", "reindeerTimer", "reindeerCooldownMs",
  "snegurochkaTimer", "snegurochkaCooldownMs", "catTimer", "catCooldownMs",
  "blizzardTimer", "blizzardCooldownMs", "globalEventGapLeftMs",
];

const cases = (["A", "B"] as GameKind[]).flatMap((mode) =>
  (["automatic", "skip"] as const).map((ending) => ({ mode, ending })),
);

describe("restarting baubles after a bonus cartoon", () => {
  it.each(cases)("Game $mode, $ending ending: clears the branches and starts a fresh wave", ({ mode, ending }) => {
    const misses: string[] = [];
    let seed = 1;
    const rng = () => {
      seed = (seed * 16807) % 2147483647;
      return ((seed - 1) / 2147483646) * 0.4;
    };
    const g = new EggEngine({ rng, events: { onMissStart: () => misses.push("miss") } });
    g.start(mode);
    const internal = g as unknown as Internal;
    g.debugSetScore(99);
    g.missCounter = 1;
    g.halfMiss = true;
    g.debugSetCat("left");

    const branches = g.liveChutes();
    const last = branches[0]!;
    branches.forEach((chute, i) => { g.chutes[chute][Math.min(i + 1, 3)] = true; });
    g.goldenBauble = { chute: branches[1]!, index: 2 };
    g.crackerBauble = { chute: branches[2]!, index: 3 };
    g.frostBauble = { chute: branches[3]!, index: 4 };
    g.chutes[branches[3]!] = [false, false, false, false, true];
    g.chutes[last] = [false, false, false, false, false];
    g.spawnedEggCounter = branches.length;
    g.eggInDanger = last;
    g.basket = last === "rightUp" ? "leftDown" : "rightUp";
    if (g.basket === last) g.basket = "leftUp";

    g.setBasket(last);
    expect(g.phase).toBe("bonus");
    expect(g.score).toBe(100);
    expect(g.spawnedEggCounter).toBeGreaterThan(0);
    g.waitLoopMax = 12;
    internal.stepAccum = 120;
    internal.lastSpawnedChute = branches[2]!;

    const state = () => ({
      score: g.score, missCounter: g.missCounter, halfMiss: g.halfMiss,
      waitLoopMax: g.waitLoopMax, maxEggs: g.maxEggs, basket: g.basket,
      catSide: g.catSide, frostSlowLeftMs: g.frostSlowLeftMs,
      nextFrostScore: g.nextFrostScore, nextGoldenScore: g.nextGoldenScore,
      nextCrackerScore: g.nextCrackerScore,
      timers: Object.fromEntries(timerKeys.map((key) => [key, internal[key]])),
    });
    const before = state();

    if (ending === "skip") {
      g.update(BONUS_SKIP_AFTER_MS);
      expect(g.skipBonus()).toBe(true);
    } else {
      g.update(BONUS_SCENE_MS);
    }

    expect(g.phase).toBe("playing");
    expect(g.chutes).toEqual(emptyChutes());
    expect(g.spawnedEggCounter).toBe(0);
    expect(g.eggInDanger).toBeNull();
    expect(g.goldenBauble).toBeNull();
    expect(g.crackerBauble).toBeNull();
    expect(g.frostBauble).toBeNull();
    expect(internal.lastSpawnedChute).toBeNull();
    expect(internal.stepAccum).toBe(0);
    expect(state()).toEqual(before);

    // Moving the catcher immediately after the cartoon must not catch an old bauble.
    g.setBasket(branches[1]!);
    expect(g.score).toBe(100);

    const spawns: ChuteId[] = [];
    const original = internal.maybeSpawn.bind(g);
    internal.maybeSpawn = () => {
      const result = original();
      if (result) {
        spawns.push(result);
        expect(g.liveChutes()).toContain(result);
        expect(g.chutes[result][0]).toBe(true);
      }
      return result;
    };

    const interval = (g.effectiveWaitLoopMax() + 1) * 18;
    g.update(interval - 1);
    expect(g.chutes).toEqual(emptyChutes());
    expect(g.spawnedEggCounter).toBe(0);
    g.update(1);

    expect(spawns).toHaveLength(1);
    const first = spawns[0]!;
    expect(g.spawnedEggCounter).toBe(1);
    const expected = emptyChutes();
    expected[first][0] = true;
    expect(g.chutes).toEqual(expected);

    for (let tick = 2; tick <= 3; tick += 1) {
      g.update((g.effectiveWaitLoopMax() + 1) * 18);
      expect(g.eggInDanger).toBeNull();
      expect(g.phase).toBe("playing");
      for (const chute of CHUTES) {
        g.chutes[chute].forEach((present, index) => {
          if (present) expect(index).toBeLessThan(tick);
        });
      }
    }
    expect(spawns.length).toBeGreaterThan(1);
    expect(g.score).toBe(100);
    expect(g.missCounter).toBe(before.missCounter);
    expect(misses).toEqual([]);
  });
});
