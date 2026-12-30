import { describe, expect, it } from "vitest";
import { EggEngine } from "./engine";
import { CHUTES, chuteSide, emptyChutes, type ChuteId, type GameKind, type Side } from "./types";

type Internal = {
  maybeSpawn: () => ChuteId | null;
  randomBit: () => boolean;
  updateCat: (dt: number) => void;
  advanceEggs: () => void;
};

function setup(mode: GameKind = "B") {
  let random = 0;
  const g = new EggEngine({ rng: () => random });
  g.start(mode);
  return {
    g,
    internal: g as unknown as Internal,
    setRandom: (value: number) => { random = value; },
  };
}

const caps: [number, number][] = [[2, 4], [3, 5], [4, 6], [5, 7], [6, 8], [7, 9]];
const sides: Side[] = ["left", "right"];

describe("cat bauble density", () => {
  it.each(sides)("raises spawn probability to 0.55 while the cat is on the %s", (side) => {
    const { g, internal, setRandom } = setup();
    setRandom(0.3749);
    expect(internal.randomBit()).toBe(true);
    setRandom(0.375);
    expect(internal.randomBit()).toBe(false);

    g.debugSetCat(side);
    for (const value of [0.375, 0.4875, 0.5, 0.5499]) {
      setRandom(value);
      expect(internal.randomBit()).toBe(true);
      g.chutes = emptyChutes();
      g.spawnedEggCounter = 1;
      expect(internal.maybeSpawn()).not.toBeNull();
    }
    for (const value of [0.55, 0.5501, 0.65, 0.75, 0.99]) {
      setRandom(value);
      expect(internal.randomBit()).toBe(false);
      g.chutes = emptyChutes();
      g.spawnedEggCounter = 1;
      expect(internal.maybeSpawn()).toBeNull();
    }

    internal.updateCat(12000);
    expect(g.catSide).toBeNull();
    setRandom(0.375);
    expect(internal.randomBit()).toBe(false);
    expect(internal.maybeSpawn()).toBeNull();
    setRandom(0.3749);
    expect(internal.randomBit()).toBe(true);
    expect(internal.maybeSpawn()).not.toBeNull();
  });

  const cases = sides.flatMap((side) => caps.map(([base, boosted]) => ({ side, base, boosted })));
  it.each(cases)("allows $boosted baubles instead of $base with the cat on the $side", ({ side, base, boosted }) => {
    const { g, internal } = setup();
    g.maxEggs = base;
    g.debugSetCat(side);
    expect(boosted).toBe(base + 2);
    for (let i = 0; i < boosted; i += 1) {
      // Free the starting positions between spawns while keeping the active count.
      for (const chute of CHUTES) g.chutes[chute][0] = false;
      const spawned = internal.maybeSpawn();
      expect(spawned).not.toBeNull();
      expect(g.liveChutes()).toContain(spawned);
      expect(g.spawnedEggCounter).toBe(i + 1);
    }
    for (const chute of CHUTES) g.chutes[chute][0] = false;
    expect(internal.maybeSpawn()).toBeNull();

    internal.updateCat(12000);
    expect(g.catSide).toBeNull();
    expect(g.spawnedEggCounter).toBe(boosted);
    expect(internal.maybeSpawn()).toBeNull();
    expect(internal.randomBit()).toBe(true);
    g.spawnedEggCounter = base;
    expect(internal.maybeSpawn()).toBeNull();
    g.spawnedEggCounter = base - 1;
    expect(internal.maybeSpawn()).not.toBeNull();
    expect(g.spawnedEggCounter).toBe(base);
  });

  const modes: GameKind[] = ["A", "B"];
  const modeSides = modes.flatMap((mode) => sides.map((side) => ({ mode, side })));
  it.each(modeSides)("spawns from every active branch of both trees in Game $mode with the cat on the $side", ({ mode, side }) => {
    let randomCalls = 0;
    const g = new EggEngine({ rng: () => (randomCalls++ * 0.37) % 1 });
    g.start(mode);
    g.debugSetScore(120);
    g.nextFrostScore = 100000;
    g.nextGoldenScore = 100000;
    g.nextCrackerScore = 100000;
    g.debugSetCat(side);
    const internal = g as unknown as Internal;
    const seen = new Set<ChuteId>();
    for (let i = 0; i < 100; i += 1) {
      g.chutes = emptyChutes();
      g.spawnedEggCounter = 0;
      const spawned = internal.maybeSpawn();
      expect(spawned).not.toBeNull();
      expect(g.chutes[spawned!][0]).toBe(true);
      seen.add(spawned!);
      expect(g.catSide).toBe(side);
    }
    expect([...seen].sort()).toEqual([...g.liveChutes()].sort());
  });

  for (const mode of ["A", "B"] as const) {
    it.each(sides)("preserves spawning and single-drop guards in Game " + mode + " with the cat on the %s", (side) => {
      const { g, internal } = setup(mode);
      g.debugSetScore(400);
      g.debugSetCat(side);
      const own = g.liveChutes().filter((c) => chuteSide(c) === side);
      for (const chute of CHUTES) g.chutes[chute][0] = true;
      g.spawnedEggCounter = 0;
      const before = structuredClone(g.chutes);
      expect(internal.maybeSpawn()).toBeNull();
      expect(g.chutes).toEqual(before);

      // Blocking the cat's own tree leaves the other tree available.
      g.chutes = emptyChutes();
      for (const chute of own) g.chutes[chute][0] = true;
      g.spawnedEggCounter = own.length;
      const other = internal.maybeSpawn();
      expect(other).not.toBeNull();
      expect(chuteSide(other!)).not.toBe(side);

      const first = own[0]!;
      const second = own[1]!;
      g.chutes = emptyChutes();
      g.chutes[first][4] = true;
      g.chutes[second][4] = true;
      g.spawnedEggCounter = 2;
      g.currentHen = first;
      g.basket = first;
      internal.advanceEggs();
      expect(g.phase).toBe("playing");
      expect(g.chutes[second][4]).toBe(true);

      let maxConcurrent = 0;
      for (let tick = 0; tick < 300; tick += 1) {
        g.debugSetScore(400);
        g.debugSetCat(side);
        g.phase = "playing";
        g.bonusMilestone = 0;
        g.nextFrostScore = 100000;
        g.nextGoldenScore = 100000;
        g.nextCrackerScore = 100000;
        let spawns = 0;
        const original = internal.maybeSpawn.bind(g);
        internal.maybeSpawn = () => {
          const result = original();
          if (result) {
            spawns += 1;
            expect(g.liveChutes()).toContain(result);
          }
          return result;
        };
        internal.advanceEggs();
        internal.maybeSpawn = original;
        expect(spawns).toBeLessThanOrEqual(1);
        expect(g.dropsOnLastTick).toBeLessThanOrEqual(1);
        expect(g.phase).toBe("playing");
        maxConcurrent = Math.max(maxConcurrent, g.spawnedEggCounter);
        expect(g.spawnedEggCounter).toBeLessThanOrEqual(g.maxEggs + 2);
        if (g.eggInDanger) g.setBasket(g.eggInDanger);
        expect(g.eggInDanger).toBeNull();
      }
      expect(maxConcurrent).toBe(g.maxEggs + 2);
    });
  }
});
