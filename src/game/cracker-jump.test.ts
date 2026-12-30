import { describe, expect, it } from "vitest";
import { CRACKER_JUMP_MS, EggEngine } from "./engine";
import { activeChutes, chuteAt, type ChuteId, type GameKind } from "./types";

type Case = [GameKind, ChuteId];

const cases: Case[] = (["A", "B"] as const).flatMap((game): Case[] =>
  (["left", "right"] as const).flatMap((side): Case[] =>
    [2, 1, 0].map((row): Case => [game, chuteAt(side, row)]),
  ),
);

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
  it.each(cases)("Game %s: keeps the arm at %s throughout the jump", (game, from) => {
    const g = newGame(game);
    g.basket = from;
    dodge(g);
    expect(g.basket).toBe(from);
    expect(g.score).toBe(3);
    expect(g.crackerPopSide).not.toBeNull();
    expect(g.snapshot().jumpLeftMs).toBe(180);
    g.update(90);
    expect(g.snapshot().basket).toBe(from);
    g.update(90);
    expect(g.snapshot().jumpLeftMs).toBe(0);
    expect(g.snapshot().basket).toBe(from);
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

  it.each(["A", "B"] as const)("Game %s: advances only with active game time and ends after 180 ms", (game) => {
    const g = newGame(game);
    dodge(g);
    expect(CRACKER_JUMP_MS).toBe(180);
    g.update(100);
    expect(g.snapshot().jumpLeftMs).toBe(80);
    g.update(0);
    expect(g.snapshot().jumpLeftMs).toBe(80);
    g.update(79);
    expect(g.snapshot().jumpLeftMs).toBe(1);
    g.update(1);
    expect(g.snapshot().jumpLeftMs).toBe(0);
    g.update(16);
    expect(g.snapshot().jumpLeftMs).toBe(0);
  });

  it.each((["A", "B"] as const).flatMap((game) =>
    [35, 12].map((speed): [GameKind, number] => [game, speed]),
  ))("Game %s: jump ends within one tick when waitLoopMax is %i", (game, speed) => {
    const g = newGame(game);
    g.waitLoopMax = speed;
    dodge(g);
    const tickMs = (g.effectiveWaitLoopMax() + 1) * 18;
    const ticks = g.eggTicks;
    expect(g.snapshot().jumpLeftMs).toBe(180);
    expect(g.snapshot().jumpLeftMs).toBeLessThanOrEqual(tickMs);
    g.update(180);
    expect(g.snapshot().jumpLeftMs).toBe(0);
    expect(g.eggTicks).toBe(ticks);
  });

  it.each(cases)("Game %s: controls from %s respond immediately during the jump", (game, from) => {
    const g = newGame(game);
    g.basket = from;
    dodge(g);
    expect(g.snapshot().jumpLeftMs).toBe(180);
    g.setBasket("rightDown");
    expect(g.snapshot().basket).toBe("rightDown");
    expect(g.snapshot().jumpLeftMs).toBe(180);
    g.moveCatcher("left", "up");
    expect(g.snapshot().basket).toBe("leftMid");
    expect(g.snapshot().jumpLeftMs).toBe(180);
    g.update(90);
    g.moveCatcher("right", "down");
    expect(g.snapshot().basket).toBe("rightDown");
    expect(g.snapshot().jumpLeftMs).toBe(90);
    g.update(90);
    expect(g.snapshot().jumpLeftMs).toBe(0);
    expect(g.snapshot().basket).toBe("rightDown");
  });

  it.each(["A", "B"] as const)("Game %s: catching during a jump does not restart it", (game) => {
    const g = newGame(game);
    dodge(g);
    g.update(60);
    g.basket = "leftDown";
    prepare(g, "rightDown");
    g.setBasket("rightDown");
    expect(g.phase).toBe("miss");
    expect(g.snapshot().jumpLeftMs).toBe(120);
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
    expect(g.basket).toBe("rightMid");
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
    for (const row of [2, 1, 0]) {
      g.setBasket(chuteAt(side, row));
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
