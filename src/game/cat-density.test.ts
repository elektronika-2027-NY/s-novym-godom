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

const caps: [number, number][] = [[2, 3], [3, 5], [4, 6], [5, 8], [6, 9], [7, 11]];
const sides: Side[] = ["left", "right"];

describe("cat bauble density", () => {
  it.each(sides)("raises spawn probability to 0.5625 while the cat is on the %s", (side) => {
    const { g, internal, setRandom } = setup();
    setRandom(0.3749);
    expect(internal.randomBit()).toBe(true);
    setRandom(0.375);
    expect(internal.randomBit()).toBe(false);

    g.debugSetCat(side);
    for (const value of [0.375, 0.5, 0.5624]) {
      setRandom(value);
      expect(internal.randomBit()).toBe(true);
      g.chutes = emptyChutes();
      g.spawnedEggCounter = 1;
      expect(internal.maybeSpawn()).not.toBeNull();
    }
    setRandom(0.5625);
    expect(internal.randomBit()).toBe(false);
    g.chutes = emptyChutes();
    g.spawnedEggCounter = 1;
    expect(internal.maybeSpawn()).toBeNull();

    internal.updateCat(8000);
    expect(g.catSide).toBeNull();
    setRandom(0.5);
    expect(internal.randomBit()).toBe(false);
    expect(internal.maybeSpawn()).toBeNull();
    setRandom(0.3749);
    expect(internal.randomBit()).toBe(true);
  });

  const cases = sides.flatMap((side) => caps.map(([base, boosted]) => ({ side, base, boosted })));
  it.each(cases)("allows $boosted baubles instead of $base with the cat on the $side", ({ side, base, boosted }) => {
    const { g, internal } = setup();
    g.maxEggs = base;
    g.debugSetCat(side);

    for (let i = 0; i < boosted; i += 1) {
      // Free the starting positions between spawns while keeping the active count.
      for (const chute of CHUTES) g.chutes[chute][0] = false;
      const spawned = internal.maybeSpawn();
      expect(spawned).not.toBeNull();
      expect(chuteSide(spawned!)).toBe(side);
      expect(g.spawnedEggCounter).toBe(i + 1);
    }
    for (const chute of CHUTES) g.chutes[chute][0] = false;
    expect(internal.maybeSpawn()).toBeNull();

    internal.updateCat(8000);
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

  for (const mode of ["A", "B"] as const) {
    it.each(sides)("preserves spawning and single-drop guards in Game " + mode + " with the cat on the %s", (side) => {
      const { g, internal } = setup(mode);
      g.debugSetScore(400);
      g.debugSetCat(side);
      const own = g.liveChutes().filter((c) => chuteSide(c) === side);
      for (const chute of own) g.chutes[chute][0] = true;
      g.spawnedEggCounter = own.length;
      const before = structuredClone(g.chutes);
      expect(internal.maybeSpawn()).toBeNull();
      expect(g.chutes).toEqual(before);
      expect(g.spawnedEggCounter).toBe(own.length);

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
            expect(chuteSide(result)).toBe(side);
          }
          return result;
        };
        internal.advanceEggs();
        internal.maybeSpawn = original;
        expect(spawns).toBeLessThanOrEqual(1);
        expect(g.dropsOnLastTick).toBeLessThanOrEqual(1);
        expect(g.phase).toBe("playing");
        maxConcurrent = Math.max(maxConcurrent, g.spawnedEggCounter);
        if (g.eggInDanger) g.setBasket(g.eggInDanger);
        expect(g.eggInDanger).toBeNull();
      }
      expect(maxConcurrent).toBeGreaterThan(mode === "A" ? 6 : 7);
    });
  }
});
