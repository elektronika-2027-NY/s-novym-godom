import { describe, expect, it } from "vitest";
import { CRACKER_JUMP_MS, EggEngine } from "./engine";
import { activeChutes, chuteAt, type ChuteId, type GameKind } from "./types";

type Case = [GameKind, ChuteId, ChuteId];

const cases: Case[] = (["left", "right"] as const).flatMap((side): Case[] => [
  ["A", chuteAt(side, 2), chuteAt(side, 1)],
  ["A", chuteAt(side, 1), chuteAt(side, 0)],
  ["A", chuteAt(side, 0), chuteAt(side, 0)],
  ["B", chuteAt(side, 2), chuteAt(side, 1)],
  ["B", chuteAt(side, 1), chuteAt(side, 0)],
  ["B", chuteAt(side, 0), chuteAt(side, 0)],
]);

function newGame(game: GameKind): EggEngine {
  const g = new EggEngine({ rng: () => 0.1 });
  g.start(game);
  return g;
}

function prepare(g: EggEngine, chute: ChuteId): void {
  g.crackerBauble = { chute, index: 5 };
  g.eggInDanger = chute;
  g.spawnedEggCounter = 1;
}

function drop(g: EggEngine): void {
  const internal = g as unknown as { stepAccum: number };
  g.update((g.effectiveWaitLoopMax() + 1) * 18 - internal.stepAccum);
}

function dodge(g: EggEngine): void {
  // Drop the cracker on the opposite side to ensure the player's own side is preserved.
  const opposite = g.basket.startsWith("left") ? "right" : "left";
  const chute = activeChutes(g.game).find((c) => c.startsWith(opposite))!;
  prepare(g, chute);
  drop(g);
}

describe("missed cracker startles the character", () => {
  it.each(cases)("Game %s: %s moves to %s and keeps the side", (game, from, to) => {
    const g = newGame(game);
    g.basket = from;
    dodge(g);
    expect(g.basket).toBe(to);
    expect(g.score).toBe(3);
    expect(g.crackerPopSide).not.toBeNull();
    expect(g.snapshot().jumpLeftMs).toBe(CRACKER_JUMP_MS);
  });

  it.each((["A", "B"] as const).flatMap((game) =>
    activeChutes(game).map((chute): [GameKind, ChuteId] => [game, chute]),
  ))("Game %s: catching a cracker on %s neither moves nor starts a jump", (game, chute) => {
    const g = newGame(game);
    prepare(g, chute);
    const other = activeChutes(game).find((c) => c !== chute)!;
    g.basket = other;
    g.setBasket(chute);
    expect(g.phase).toBe("miss");
    expect(g.basket).toBe(chute);
    expect(g.snapshot().jumpLeftMs).toBe(0);
    expect(g.missCounter).toBe(1);
    expect(g.halfMiss).toBe(true);
  });

  it.each(["A", "B"] as const)("Game %s: advances only with active game time and ends after 300 ms", (game) => {
    const g = newGame(game);
    dodge(g);
    g.update(100);
    expect(g.snapshot().jumpLeftMs).toBe(200);
    g.update(0);
    expect(g.snapshot().jumpLeftMs).toBe(200);
    g.update(200);
    expect(g.snapshot().jumpLeftMs).toBe(0);
    g.update(16);
    expect(g.snapshot().jumpLeftMs).toBe(0);
  });

  it("allows the player to move during the jump", () => {
    const g = newGame("B");
    g.basket = "leftDown";
    dodge(g);
    g.update(100);
    g.setBasket("rightDown");
    expect(g.basket).toBe("rightDown");
    g.moveCatcher("left", "up");
    expect(g.basket).toBe("leftMid");
    expect(g.snapshot().jumpLeftMs).toBe(200);
  });

  it("clears the jump when starting a new game", () => {
    const g = newGame("A");
    dodge(g);
    g.update(100);
    g.start("B");
    expect(g.snapshot().jumpLeftMs).toBe(0);
  });

  it("clears the jump on game over", () => {
    const g = newGame("A");
    dodge(g);
    g.missCounter = 3;
    g.halfMiss = false;
    g.debugForceMiss("leftDown");
    // Enter game over while the jump timer is still active.
    (g as unknown as { pauseLeft: number }).pauseLeft = 1;
    g.update(1);
    expect(g.phase).toBe("gameover");
    expect(g.snapshot().jumpLeftMs).toBe(0);
  });

  it("still jumps when the cracker points trigger a bonus scene", () => {
    const g = newGame("B");
    g.score = 98;
    g.basket = "rightMid";
    dodge(g);
    expect(g.phase).toBe("bonus");
    expect(g.basket).toBe("rightUp");
    expect(g.snapshot().jumpLeftMs).toBe(CRACKER_JUMP_MS);
    g.update(CRACKER_JUMP_MS);
    expect(g.snapshot().jumpLeftMs).toBe(0);
  });
  it.each((["left", "right"] as const).flatMap((side) =>
    (["A", "B"] as const).map((game): [GameKind, typeof side] => [game, side]),
  ))("Game %s: manual controls reach all branches on the %s side after jumps", (game, side) => {
    const g = newGame(game);
    g.setBasket(chuteAt(side, 2));
    g.moveCatcher(side, "up");
    expect(g.basket).toBe(chuteAt(side, 1));
    g.moveCatcher(side, "up");
    expect(g.basket).toBe(chuteAt(side, 0));

    g.setBasket(chuteAt(side, 2));
    for (const row of [1, 0, 0]) {
      dodge(g);
      expect(g.basket).toBe(chuteAt(side, row));
      expect(g.snapshot().jumpLeftMs).toBe(CRACKER_JUMP_MS);
      g.update(CRACKER_JUMP_MS);
      expect(g.basket).toBe(chuteAt(side, row));
    }

    g.setBasket(chuteAt(side, 1));
    expect(g.basket).toBe(chuteAt(side, 1));
    g.setBasket(chuteAt(side, 0));
    expect(g.basket).toBe(chuteAt(side, 0));
  });
});
