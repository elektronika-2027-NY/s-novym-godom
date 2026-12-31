import { STRINGS, type Lang } from "../i18n";
import { missHalves, type ChuteId, type GameSnapshot } from "../game/types";
import { drawCroppedFace } from "../personalization/crop";
import type { ResolvedProfile } from "../personalization/profile";
import { drawBonusScene } from "./bonusScene";
import { CRACKER_JUMP_MS } from "../game/engine";
import type { TrackTitleNotice } from "./trackTitle";

export const LCD_W = 788;
export const LCD_H = 495;

const CHAR_SCALE = 1.08;
const BAUBLE_R = 15.4;
export const ORNAMENT_COLORS = ["#ff3b4a", "#3dff78", "#3db7ff", "#ffe14d", "#d56bff", "#ff9a32", "#ff5ad2"];
export const FACE_PEACH = "#f7cfa6";
const JACKET_ORANGE = "#e87a24";
const JACKET_LINE = "#8a4310";
const PANTS_BLUE = "#2c5cb4";
const SHOE_DARK = "#2a2a2a";
const MITTEN_GREEN = "#2f9a3a";
const DETAIL_LINE = 1.35;
const HEAD_CY = -28;
const HEAD_RX = 56;
const HEAD_RY = 50;
const SANTA_HAT_SRC = "./assets/santa_hat_photo.png";

let santaHatImage: HTMLImageElement | null = null;

export const santaHatReady: Promise<void> = new Promise((resolve) => {
  const image = new Image();
  image.decoding = "async";
  image.onload = () => {
    santaHatImage = image;
    resolve();
  };
  image.onerror = () => resolve();
  image.src = SANTA_HAT_SRC;
});

interface Point {
  x: number;
  y: number;
}

/** Top surface of the three neon catch shelves on each side, measured from lcd_clean_bg.png. */
const BRANCHES: Record<ChuteId, { from: Point; to: Point }> = {
  leftUp: { from: { x: 28, y: 115 }, to: { x: 100, y: 112 } },
  leftMid: { from: { x: 24, y: 228 }, to: { x: 120, y: 223 } },
  leftDown: { from: { x: 24, y: 356 }, to: { x: 134, y: 348 } },
  rightUp: { from: { x: 762, y: 115 }, to: { x: 704, y: 112 } },
  rightMid: { from: { x: 766, y: 227 }, to: { x: 690, y: 223 } },
  rightDown: { from: { x: 766, y: 358 }, to: { x: 654, y: 353 } },
};

const CHUTE_PATHS: Record<ChuteId, Point[]> = {
  leftUp: branchSlots(BRANCHES.leftUp.from, BRANCHES.leftUp.to),
  leftMid: branchSlots(BRANCHES.leftMid.from, BRANCHES.leftMid.to),
  leftDown: branchSlots(BRANCHES.leftDown.from, BRANCHES.leftDown.to),
  rightUp: branchSlots(BRANCHES.rightUp.from, BRANCHES.rightUp.to),
  rightMid: branchSlots(BRANCHES.rightMid.from, BRANCHES.rightMid.to),
  rightDown: branchSlots(BRANCHES.rightDown.from, BRANCHES.rightDown.to),
};

const DROP_POINTS: Record<ChuteId, Point> = {
  leftUp: { x: 106, y: 121 },
  leftMid: { x: 126, y: 232 },
  leftDown: { x: 140, y: 348 },
  rightUp: { x: 698, y: 121 },
  rightMid: { x: 684, y: 232 },
  rightDown: { x: 648, y: 352 },
};

/** Stocking opening sits at the matching branch tip. Body stays in the center lane. */
const CATCH_OPENING: Record<ChuteId, Point> = {
  leftUp: { x: 104, y: 125 },
  leftMid: { x: 124, y: 236 },
  leftDown: { x: 138, y: 342 },
  rightUp: { x: 700, y: 125 },
  rightMid: { x: 686, y: 236 },
  rightDown: { x: 650, y: 346 },
};

/** Body stays on the snow wave for every catch; the arm lifts the stocking to the branch. */
const BODY_POS: Record<ChuteId, Point> = {
  leftUp: { x: 328, y: 286 },
  leftMid: { x: 322, y: 286 },
  leftDown: { x: 326, y: 286 },
  rightUp: { x: 460, y: 286 },
  rightMid: { x: 466, y: 286 },
  rightDown: { x: 462, y: 286 },
};

const STOCKING_OPENING_LOCAL = { x: 20, y: -6 };
/** Local counter-clockwise tilt: opening leans to the branch, heel swings toward the body. */
export const STOCKING_TILT = -0.42;
/** Lowest-shelf catches keep the stocking higher so the heel stays clear of the snow wave. */
const STOCKING_TILT_DOWN = -1.12;
const STOCKING_GRIP_LOCAL = { x: 22, y: 28 };

export interface FaceDrawState {
  profile: ResolvedProfile;
  image: HTMLImageElement | null;
}

export function drawLcd(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: GameSnapshot,
  face: FaceDrawState,
  timeMs: number,
  background: HTMLImageElement | null = null,
  paused = false,
  lang: Lang = "en",
  musicBadge = "",
  trackTitle: TrackTitleNotice | null = null,
): void {
  ctx.save();
  ctx.clearRect(0, 0, width, height);
  if (!(background && background.complete && background.naturalWidth > 0)) {
    fillLcdBackdrop(ctx, width, height);
  }

  ctx.scale(width / LCD_W, height / LCD_H);

  const reindeerShown = state.reindeerVisible && !state.santaVisible &&
    state.phase !== "idle" && state.phase !== "gameover";
  const snegurochkaShown = state.snegurochkaVisible && !state.santaVisible && !state.reindeerVisible &&
    state.phase !== "idle" && state.phase !== "gameover";
  const santaShown = !reindeerShown && !snegurochkaShown &&
    (state.phase === "idle" || state.phase === "gameover" || state.santaVisible);
  drawSanta(ctx, santaShown, timeMs);
  drawReindeer(ctx, reindeerShown, timeMs);
  drawSnegurochka(ctx, snegurochkaShown, timeMs);
  if (state.blizzardActive && state.phase !== "idle" && state.phase !== "gameover") drawBlizzard(ctx, timeMs);
  drawCharacter(ctx, state, face, timeMs);
  if (state.catSide && state.phase !== "idle" && state.phase !== "gameover") drawCat(ctx, state.catSide, timeMs);
  // Branch baubles stay above the stocking and arm so every chute remains readable.
  drawOrnaments(ctx, state, timeMs);
  drawMissShatter(ctx, state);
  drawCrackerConfetti(ctx, state, timeMs);
  drawHud(ctx, state, timeMs, lang, musicBadge);
  drawPhaseBanner(ctx, state, paused, lang);
  if (state.phase === "bonus") drawBonusScene(ctx, state, face, lang);
  if (trackTitle && trackTitle.alpha > 0 && height > 0 && width > 0) {
    // Bottom centre, below the snow line, between the game label and the music badge.
    // Draw in screen pixels so the text is undistorted and readable on phones too.
    ctx.save();
    const sx = width / LCD_W;
    const sy = height / LCD_H;
    const fontSize = 16;
    const boxH = fontSize + 10;
    const centerY = Math.min(472 * sy, height - 5 - boxH / 2);
    ctx.globalAlpha *= trackTitle.alpha;
    ctx.translate(LCD_W / 2, 0);
    ctx.scale(1 / sx, 1 / sy);
    ctx.font = "600 " + fontSize + "px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const maxText = 400 * sx - 24;
    const textW = Math.min(maxText, ctx.measureText(trackTitle.text).width);
    const boxW = textW + 24;
    roundRect(ctx, -boxW / 2, centerY - boxH / 2, boxW, boxH, 8);
    ctx.fillStyle = "rgba(15, 22, 18, 0.72)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
    ctx.shadowBlur = 2;
    ctx.shadowOffsetY = 1;
    ctx.fillStyle = "rgba(245, 248, 240, 0.96)";
    ctx.fillText(trackTitle.text, 0, centerY + 0.5, maxText);
    ctx.restore();
  }

  ctx.restore();
}

export function drawCharacterPreview(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  face: FaceDrawState,
): void {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#343b32";
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.translate(width / 2 + 4, height / 2 + 42);
  ctx.scale(0.88, 0.88);
  paintCharacter(ctx, { stockX: -96, stockY: -28, tilt: STOCKING_TILT }, face, 0, false, false);
  ctx.restore();
}

function rotateAround(point: Point, origin: Point, angle: number): Point {
  const dx = point.x - origin.x;
  const dy = point.y - origin.y;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return {
    x: origin.x + dx * c - dy * s,
    y: origin.y + dx * s + dy * c,
  };
}

function branchSlots(from: Point, to: Point): Point[] {
  return [0.08, 0.28, 0.48, 0.68, 0.9].map((t) => ({
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t - BAUBLE_R + 2.4,
  }));
}

function fillLcdBackdrop(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, "#3c4438");
  gradient.addColorStop(0.5, "#31382e");
  gradient.addColorStop(1, "#272d25");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
}

function drawSanta(ctx: CanvasRenderingContext2D, visible: boolean, timeMs: number): void {
  if (!visible) return;

  const bob = Math.sin(timeMs / 240) * 0.8;
  ctx.save();
  // Keep Santa in the upper-left corner, fully above the first green shelf baubles.
  ctx.translate(30, 16 + bob);
  ctx.scale(0.82, 0.82);

  // Red coat shoulders with a white center trim.
  ctx.fillStyle = "#d01828";
  ctx.beginPath();
  ctx.moveTo(-30, 32);
  ctx.quadraticCurveTo(-34, 52, -16, 56);
  ctx.lineTo(16, 56);
  ctx.quadraticCurveTo(34, 52, 30, 32);
  ctx.quadraticCurveTo(0, 40, -30, 32);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#f4f4f4";
  ctx.fillRect(-3.6, 34, 7.2, 22);

  // Warm peach face, no outer stroke.
  ctx.fillStyle = FACE_PEACH;
  ctx.beginPath();
  ctx.ellipse(0, 6, 22, 20, 0, 0, Math.PI * 2);
  ctx.fill();

  // Big touching white oval eyes with tiny pupils.
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.ellipse(-7.2, 2.4, 7.4, 9.2, 0.14, 0, Math.PI * 2);
  ctx.ellipse(7.2, 2.4, 7.4, 9.2, -0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1a1a1a";
  ctx.beginPath();
  ctx.arc(-4.6, 3.4, 1.8, 0, Math.PI * 2);
  ctx.arc(5.1, 3.4, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Small curved nose line.
  ctx.strokeStyle = "#c48962";
  ctx.lineWidth = 1.3;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0.4, 9.2);
  ctx.quadraticCurveTo(3.8, 12.4, 0.2, 14.2);
  ctx.stroke();

  // Full beard wrapping the lower face, leaving the eyes clear.
  ctx.fillStyle = "#f7f7f7";
  ctx.beginPath();
  ctx.moveTo(-22, 13);
  ctx.quadraticCurveTo(-29, 26, -18, 40);
  ctx.quadraticCurveTo(0, 52, 18, 40);
  ctx.quadraticCurveTo(29, 26, 22, 13);
  ctx.quadraticCurveTo(12, 20, 0, 18);
  ctx.quadraticCurveTo(-12, 20, -22, 13);
  ctx.closePath();
  ctx.fill();

  // Cheerful open smile framed by the beard.
  ctx.fillStyle = "#6a2428";
  ctx.beginPath();
  ctx.ellipse(0, 24.2, 6.8, 4.4, 0, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = "#f0a0a4";
  ctx.beginPath();
  ctx.ellipse(0, 26.2, 3.8, 1.9, 0, 0, Math.PI);
  ctx.fill();

  // White mustache over the smile.
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.ellipse(-7.8, 17.6, 8.8, 4.4, -0.22, 0, Math.PI * 2);
  ctx.ellipse(7.8, 17.6, 8.8, 4.4, 0.22, 0, Math.PI * 2);
  ctx.fill();

  // Red hat with a hanging side tail.
  ctx.fillStyle = "#d01828";
  ctx.beginPath();
  ctx.moveTo(-23, -3);
  ctx.quadraticCurveTo(-10, -38, 9, -25);
  ctx.quadraticCurveTo(19, -18, 21, -6);
  ctx.quadraticCurveTo(28, 3, 25, 13);
  ctx.quadraticCurveTo(16, 6, 19, -4);
  ctx.quadraticCurveTo(2, -11, -23, -3);
  ctx.closePath();
  ctx.fill();

  // Fluffy white brim.
  ctx.fillStyle = "#f4f4f4";
  ctx.beginPath();
  ctx.ellipse(0, -5, 25, 6.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-17, -4, 5.4, 0, Math.PI * 2);
  ctx.arc(-8, -6.2, 5.8, 0, Math.PI * 2);
  ctx.arc(0, -6.6, 6, 0, Math.PI * 2);
  ctx.arc(10, -6, 5.6, 0, Math.PI * 2);
  ctx.arc(18, -3.4, 5.2, 0, Math.PI * 2);
  ctx.fill();

  // Hanging pom-pom on the side tail.
  ctx.fillStyle = "#f7f7f7";
  ctx.beginPath();
  ctx.arc(25, 17, 6.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawReindeer(ctx: CanvasRenderingContext2D, visible: boolean, timeMs: number): void {
  if (!visible) return;
  const hop = -Math.abs(Math.sin(timeMs / 145)) * 2.2;
  ctx.save();
  ctx.translate(30, 16 + hop + 1);
  ctx.scale(0.82, 0.82);
  // Fit the antlers and ears inside the upper corner of the screen.
  ctx.translate(10, 3);
  ctx.scale(0.9, 0.9);
  ctx.rotate(Math.sin(timeMs / 190) * 0.045);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // Branching antlers.
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.beginPath();
    ctx.moveTo(10, -5);
    ctx.lineTo(18, -13);
    ctx.lineTo(25, -12);
    ctx.lineTo(31, -18);
    ctx.moveTo(18, -13);
    ctx.lineTo(12, -18);
    ctx.moveTo(26, -15);
    ctx.lineTo(39, -18);
    ctx.moveTo(31, -16);
    ctx.lineTo(36, -21);
    ctx.strokeStyle = "#3c2418";
    ctx.lineWidth = 5.5;
    ctx.stroke();
    ctx.strokeStyle = "#e8c58d";
    ctx.lineWidth = 3;
    ctx.stroke();

    // Ears.
    ctx.fillStyle = "#a96535";
    ctx.strokeStyle = "#3c2418";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(15, 1);
    ctx.quadraticCurveTo(31, -10, 35, 1);
    ctx.quadraticCurveTo(31, 11, 16, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#f0b18d";
    ctx.beginPath();
    ctx.ellipse(26, 2, 5.5, 2.4, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Neck and green festive scarf.
  ctx.fillStyle = "#9d5c30";
  ctx.strokeStyle = "#3c2418";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-15, 25);
  ctx.lineTo(-23, 53);
  ctx.quadraticCurveTo(0, 61, 23, 53);
  ctx.lineTo(15, 25);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#36b66b";
  ctx.beginPath();
  ctx.moveTo(-17, 33);
  ctx.quadraticCurveTo(0, 43, 17, 33);
  ctx.lineTo(18, 42);
  ctx.quadraticCurveTo(0, 52, -19, 42);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(10, 42);
  ctx.lineTo(24, 55);
  ctx.lineTo(13, 57);
  ctx.lineTo(3, 45);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Head.
  ctx.fillStyle = "#b8723d";
  ctx.beginPath();
  ctx.moveTo(-20, 5);
  ctx.quadraticCurveTo(-23, -10, -8, -9);
  ctx.lineTo(-3, -14);
  ctx.lineTo(3, -9);
  ctx.quadraticCurveTo(23, -10, 21, 7);
  ctx.quadraticCurveTo(22, 27, 13, 35);
  ctx.quadraticCurveTo(0, 43, -13, 35);
  ctx.quadraticCurveTo(-22, 26, -20, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Muzzle and toothy grin.
  ctx.fillStyle = "#f5d7ad";
  ctx.beginPath();
  ctx.ellipse(0, 27, 16, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#3c211a";
  ctx.beginPath();
  ctx.moveTo(-9, 28);
  ctx.quadraticCurveTo(1, 32, 10, 27);
  ctx.quadraticCurveTo(7, 38, -1, 37);
  ctx.quadraticCurveTo(-7, 36, -9, 28);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#fffdf2";
  ctx.fillRect(-4, 30, 4, 3.5);
  ctx.fillRect(0.5, 30, 4, 3.3);

  // Mischievous eyes, one slightly squinting.
  ctx.fillStyle = "#ffffff";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(-8, 10, 7, 8.5, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(8, 10, 7, 6.5, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#1d1713";
  ctx.beginPath();
  ctx.arc(-5.5, 10, 3.1, 0, Math.PI * 2);
  ctx.arc(10.5, 10, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#3c2418";
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-15, -1);
  ctx.lineTo(-4, 1);
  ctx.moveTo(3, 3);
  ctx.lineTo(14, 0);
  ctx.stroke();

  // Rudolph's red nose.
  ctx.fillStyle = "#ff3040";
  ctx.beginPath();
  ctx.arc(0, 21, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#7d1420";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = "#ffe4df";
  ctx.beginPath();
  ctx.arc(-1.6, 19.5, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Speed marks beside the same upper-left corner.
  ctx.save();
  const pulse = Math.sin(timeMs / 110);
  ctx.strokeStyle = "#ffe14d";
  ctx.lineWidth = 2.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(72 + pulse * 2, 30);
  ctx.lineTo(91 + pulse * 2, 30);
  ctx.moveTo(69 - pulse * 2, 39);
  ctx.lineTo(84 - pulse * 2, 39);
  ctx.moveTo(75 + pulse * 2, 48);
  ctx.lineTo(93 + pulse * 2, 48);
  ctx.stroke();

  ctx.fillStyle = "#ffe14d";
  ctx.beginPath();
  ctx.moveTo(111, 17);
  ctx.lineTo(103, 29);
  ctx.lineTo(110, 29);
  ctx.lineTo(106, 40);
  ctx.lineTo(119, 25);
  ctx.lineTo(112, 25);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawOrnaments(ctx: CanvasRenderingContext2D, state: GameSnapshot, timeMs: number): void {
  (Object.keys(CHUTE_PATHS) as ChuteId[]).forEach((chute, chuteIndex) => {
    const path = CHUTE_PATHS[chute];
    state.chutes[chute].forEach((filled, step) => {
      if (!filled) return;
      const point = path[step]!;
      const color = ORNAMENT_COLORS[(chuteIndex * 3 + step) % ORNAMENT_COLORS.length]!;
      if (state.frostBauble?.chute === chute && state.frostBauble.index === step) {
        drawFrostBauble(ctx, point.x, point.y, timeMs);
      } else if (state.goldenBauble?.chute === chute && state.goldenBauble.index === step) {
        drawGoldenBauble(ctx, point.x, point.y, timeMs);
      } else if (state.crackerBauble?.chute === chute && state.crackerBauble.index === step) {
        drawCrackerBauble(ctx, point.x, point.y, timeMs);
      } else {
        drawBauble(ctx, point.x, point.y, color, timeMs + step * 80);
      }
    });
    if (state.eggInDanger === chute) {
      const drop = DROP_POINTS[chute];
      const color = ORNAMENT_COLORS[(chuteIndex * 3 + 5) % ORNAMENT_COLORS.length]!;
      if (state.frostBauble?.chute === chute && state.frostBauble.index === 5) {
        drawFrostBauble(ctx, drop.x, drop.y, timeMs);
      } else if (state.goldenBauble?.chute === chute && state.goldenBauble.index === 5) {
        drawGoldenBauble(ctx, drop.x, drop.y, timeMs);
      } else if (state.crackerBauble?.chute === chute && state.crackerBauble.index === 5) {
        drawCrackerBauble(ctx, drop.x, drop.y, timeMs);
      } else {
        drawBauble(ctx, drop.x, drop.y, color, timeMs);
      }
    }
    if (state.catchFlash === chute) {
      const drop = DROP_POINTS[chute];
      ctx.save();
      ctx.strokeStyle = "rgba(255,255,220,0.9)";
      ctx.shadowColor = "#fff6c8";
      ctx.shadowBlur = 18;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(drop.x, drop.y, 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  });
}

function drawSnowflake(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i += 1) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 3;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    ctx.moveTo(x, y);
    ctx.lineTo(x + cos * radius, y + sin * radius);
    const bx = x + cos * radius * 0.62;
    const by = y + sin * radius * 0.62;
    for (const side of [-1, 1]) {
      const branch = angle - side * 0.75;
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(branch) * radius * 0.38, by + Math.sin(branch) * radius * 0.38);
    }
  }
  ctx.stroke();
}


function drawSnegurochka(ctx: CanvasRenderingContext2D, visible: boolean, timeMs: number): void {
  if (!visible) return;
  const bob = Math.sin(timeMs / 260) * 0.7;
  ctx.save();
  ctx.translate(34, 48 + bob);
  ctx.scale(0.78, 0.78);

  // Pale blue coat.
  ctx.fillStyle = "#7ec8ef";
  ctx.beginPath();
  ctx.moveTo(-28, 34);
  ctx.quadraticCurveTo(-34, 54, -14, 58);
  ctx.lineTo(14, 58);
  ctx.quadraticCurveTo(34, 54, 28, 34);
  ctx.quadraticCurveTo(0, 42, -28, 34);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#f7fbff";
  ctx.fillRect(-3.2, 36, 6.4, 22);

  // Face.
  ctx.fillStyle = FACE_PEACH;
  ctx.beginPath();
  ctx.ellipse(0, 8, 20, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rosy cheeks and smile.
  ctx.fillStyle = "rgba(235, 120, 130, 0.48)";
  ctx.beginPath();
  ctx.ellipse(-14.5, 17, 3.6, 2.2, 0, 0, Math.PI * 2);
  ctx.moveTo(18.1, 17);
  ctx.ellipse(14.5, 17, 3.6, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#b45a62";
  ctx.lineWidth = 1.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(0, 16.8, 4.2, 0.25, Math.PI - 0.25);
  ctx.stroke();

  // Kokoshnik.
  ctx.fillStyle = "#d01828";
  ctx.beginPath();
  ctx.moveTo(-22, 0);
  ctx.quadraticCurveTo(-18, -28, 0, -32);
  ctx.quadraticCurveTo(18, -28, 22, 0);
  ctx.quadraticCurveTo(0, -8, -22, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#f4f4f4";
  ctx.beginPath();
  ctx.ellipse(0, -1, 23, 5.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffe27a";
  ctx.beginPath();
  ctx.arc(0, -16, 2.4, 0, Math.PI * 2);
  ctx.arc(-8, -12, 1.8, 0, Math.PI * 2);
  ctx.arc(8, -12, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Large expressive eyes, drawn above the lower edge of the kokoshnik.
  for (const side of [-1, 1]) {
    const ex = side * 8.2;
    const ey = 8.7;
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#292036";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(ex, ey, 7.3, 8.6, side * -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#286c9e";
    ctx.beginPath();
    ctx.ellipse(ex - side * 0.7, ey + 0.8, 4.8, 6.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#171322";
    ctx.beginPath();
    ctx.ellipse(ex - side * 0.7, ey + 0.6, 3.1, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(ex - side * 0.7 - 1.4, ey - 1.8, 1.9, 0, Math.PI * 2);
    ctx.moveTo(ex - side * 0.7 + 2.4, ey + 3);
    ctx.arc(ex - side * 0.7 + 1.5, ey + 3, 0.9, 0, Math.PI * 2);
    ctx.fill();

    // Upper lash line and two outward eyelashes.
    ctx.strokeStyle = "#292036";
    ctx.lineWidth = 1.8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.ellipse(ex, ey, 7.3, 8.6, 0, Math.PI * 1.12, Math.PI * 1.88);
    ctx.moveTo(ex + side * 5.7, ey - 5.2);
    ctx.lineTo(ex + side * 9.2, ey - 8.3);
    ctx.moveTo(ex + side * 7.1, ey - 2.1);
    ctx.lineTo(ex + side * 10.8, ey - 3.8);
    ctx.stroke();
  }

  // Braid on the right.
  ctx.strokeStyle = "#c48a3a";
  ctx.lineWidth = 4.2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(16, 6);
  ctx.quadraticCurveTo(28, 18, 22, 36);
  ctx.quadraticCurveTo(18, 46, 24, 54);
  ctx.stroke();
  ctx.fillStyle = "#e23b4a";
  ctx.beginPath();
  ctx.arc(24, 55, 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawCat(ctx: CanvasRenderingContext2D, side: "left" | "right", timeMs: number): void {
  const sway = Math.sin(timeMs / 160) * 3.2;
  const x = side === "left" ? 188 : 728;
  const y = 412;
  ctx.save();
  ctx.translate(x + (side === "left" ? sway : -sway), y);
  if (side === "right") ctx.scale(-1, 1);

  // Tail.
  ctx.strokeStyle = "#3a2a22";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-16, 10);
  ctx.quadraticCurveTo(-34, 4, -30, -12 + sway * 0.4);
  ctx.stroke();

  // Body.
  ctx.fillStyle = "#4a3428";
  ctx.beginPath();
  ctx.ellipse(0, 12, 16, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Head.
  ctx.beginPath();
  ctx.ellipse(4, -6, 13, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // Ears.
  ctx.beginPath();
  ctx.moveTo(-4, -12);
  ctx.lineTo(-8, -26);
  ctx.lineTo(2, -16);
  ctx.closePath();
  ctx.moveTo(8, -14);
  ctx.lineTo(16, -26);
  ctx.lineTo(16, -12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#e7a0a8";
  ctx.beginPath();
  ctx.moveTo(-3, -14);
  ctx.lineTo(-6, -22);
  ctx.lineTo(1, -16);
  ctx.closePath();
  ctx.fill();

  // Eyes.
  ctx.fillStyle = "#f4e27a";
  ctx.beginPath();
  ctx.ellipse(0, -6, 3.2, 3.6, 0, 0, Math.PI * 2);
  ctx.ellipse(9, -6, 3.2, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1a1a1a";
  ctx.beginPath();
  ctx.ellipse(0.6, -5.6, 1.2, 2.4, 0, 0, Math.PI * 2);
  ctx.ellipse(9.6, -5.6, 1.2, 2.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Whiskers.
  ctx.strokeStyle = "#f2efe6";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(2, -1);
  ctx.lineTo(-12, -3);
  ctx.moveTo(2, 1);
  ctx.lineTo(-12, 3);
  ctx.moveTo(12, -1);
  ctx.lineTo(26, -4);
  ctx.moveTo(12, 1);
  ctx.lineTo(26, 3);
  ctx.stroke();

  // Raised paw.
  ctx.fillStyle = "#4a3428";
  ctx.beginPath();
  ctx.ellipse(16, 2 + sway * 0.3, 5, 7, -0.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawBlizzard(ctx: CanvasRenderingContext2D, timeMs: number): void {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const hudAreas = [
    [162, 48, 340, 108],
    [430, 48, 734, 108],
    [500, 100, 642, 172],
    [26, 454, 126, 488],
    [684, 454, 744, 486],
  ] as const;
  const hudVisibility = (x: number, y: number, radius: number): number => {
    let visibility = 1;
    for (const [left, top, right, bottom] of hudAreas) {
      const dx = Math.max(left - x, 0, x - right);
      const dy = Math.max(top - y, 0, y - bottom);
      const distance = Math.hypot(dx, dy);
      visibility = Math.min(visibility, Math.max(0, Math.min(1, (distance - radius) / 12)));
    }
    return visibility;
  };

  const wrap = (value: number, size: number): number => ((value % size) + size) % size;
  const margin = 40;
  const spanX = LCD_W + margin * 2;
  const spanY = LCD_H + margin * 2;

  // Light diagonal gusts of wind, drawn behind the snowflakes.
  ctx.strokeStyle = "rgba(235, 246, 255, 0.62)";
  ctx.lineWidth = 1.7;
  for (let i = 0; i < 12; i += 1) {
    const x = wrap(i * 173.7 + 60 - timeMs * 0.115, spanX) - margin;
    const y = wrap(i * 97.3 + 25 + timeMs * 0.071, spanY) - margin;
    const length = 28 + (i % 4) * 9;
    ctx.globalAlpha = hudVisibility(x - length * 0.4, y + length * 0.25, length * 0.35);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(
      x - length * 0.43 + 3,
      y + length * 0.27 - 4,
      x - length * 0.85,
      y + length * 0.53,
    );
    ctx.stroke();
  }

  // Draw distant small flakes first, then medium and large foreground flakes.
  for (let i = 0; i < 28; i += 1) {
    // Interleave sizes across the staggered starting grid.
    const depth = (i * 3) % 7;
    const layer = depth < 2 ? 0 : depth < 4 ? 1 : 2;
    const radius = layer === 0
      ? 3.5 + (i % 3) * 0.6
      : layer === 1
        ? 6 + (i % 3) * 0.8
        : 9 + (i % 3);
    const speed = layer === 0 ? 0.035 : layer === 1 ? 0.052 : 0.072;
    const col = i % 7;
    const row = Math.floor(i / 7);
    const startX = ((col + 0.5 + (row % 2) * 0.35) / 7) * spanX;
    const startY = ((row + 0.35 + ((i * 5) % 7) / 14) / 4) * spanY;
    const x = wrap(startX - timeMs * speed * 1.15 + Math.sin(timeMs / 650 + i * 1.7) * 10, spanX) - margin;
    const y = wrap(startY + timeMs * speed, spanY) - margin;
    const visibility = hudVisibility(x, y, radius);
    if (visibility <= 0) continue;

    ctx.save();
    ctx.globalAlpha = visibility;
    ctx.translate(x, y);
    ctx.rotate(Math.sin(timeMs / 1200 + i) * 0.35 + i * 0.4);
    const width = layer === 0 ? 1.5 : layer === 1 ? 2 : 2.4;

    // Bright icy snowflakes with a dark outline stand out on the dark green LCD background.
    ctx.strokeStyle = "rgba(9, 29, 57, 0.82)";
    ctx.lineWidth = width + 2.4;
    drawSnowflake(ctx, 0, 0, radius);
    ctx.strokeStyle = layer === 0 ? "rgba(229, 245, 255, 0.78)" : "rgba(240, 250, 255, 0.85)";
    ctx.lineWidth = width;
    drawSnowflake(ctx, 0, 0, radius);
    ctx.restore();
  }
  ctx.restore();
}

function drawGoldenBauble(ctx: CanvasRenderingContext2D, x: number, y: number, timeMs: number): void {
  const pulse = 0.5 + 0.5 * Math.sin(timeMs / 140);
  ctx.save();
  ctx.shadowColor = "#ffd24a";
  ctx.shadowBlur = 16 + 8 * pulse;
  const gradient = ctx.createRadialGradient(x - 5, y - 6, 1, x, y, BAUBLE_R + 1);
  gradient.addColorStop(0, "#fff6c8");
  gradient.addColorStop(0.4, "#ffd24a");
  gradient.addColorStop(1, "#c98412");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, BAUBLE_R + 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#7a4a08";
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = "#ffe9a0";
  roundRect(ctx, x - 5.4, y - BAUBLE_R - 8.5, 10.8, 9.4, 2);
  ctx.fill();

  ctx.fillStyle = "#fff8dc";
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? 7.2 : 3.2;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCrackerBauble(ctx: CanvasRenderingContext2D, x: number, y: number, timeMs: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.55);
  ctx.fillStyle = "#f4f0e4";
  roundRect(ctx, -16, -6, 32, 12, 3);
  ctx.fill();
  ctx.strokeStyle = "#3a2418";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  const stripes = ["#e23b4a", "#2f9a3a", "#e23b4a", "#2f9a3a"];
  stripes.forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.fillRect(-12 + i * 6.2, -5.2, 3.2, 10.4);
  });
  ctx.fillStyle = "#d8b15a";
  ctx.fillRect(-18.5, -4.2, 3.2, 8.4);
  ctx.fillRect(15.3, -4.2, 3.2, 8.4);
  ctx.strokeStyle = "#6a4a22";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.quadraticCurveTo(24, -4, 26, -9);
  ctx.stroke();
  ctx.translate(27, -11);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // A small flickering star and three nearby sparks.
  const angles = [-2.4, -1.05, 0.05];
  angles.forEach((angle, i) => {
    const flight = (timeMs / 480 + i / 3) % 1;
    const distance = 5.5 + flight * 3.5;
    ctx.save();
    ctx.globalAlpha *= 0.95 - flight * 0.45;
    ctx.beginPath();
    ctx.arc(Math.cos(angle) * distance, Math.sin(angle) * distance, 1.05, 0, Math.PI * 2);
    ctx.fillStyle = i === 1 ? "#fff3b0" : "#ffc34d";
    ctx.fill();
    ctx.strokeStyle = "rgba(65, 35, 15, 0.8)";
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
  });

  const outer = 4.4 + Math.sin(timeMs / 110) * 0.55;
  ctx.rotate(Math.sin(timeMs / 260) * 0.25);
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const angle = -Math.PI / 2 + i * Math.PI / 4;
    const radius = i % 2 === 0 ? outer : 1.8;
    const px = Math.cos(angle) * radius;
    const py = Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.strokeStyle = "rgba(65, 35, 15, 0.9)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = "#ffc640";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, 0, 1.5, 0, Math.PI * 2);
  ctx.fillStyle = "#fffbe0";
  ctx.fill();
  ctx.restore();
}

function drawCrackerConfetti(ctx: CanvasRenderingContext2D, state: GameSnapshot, timeMs: number): void {
  if (!state.crackerPopSide) return;
  const originX = state.crackerPopSide === "left" ? 150 : 640;
  const originY = 430;
  const colors = ["#ff4d6a", "#ffe14d", "#3dff78", "#3db7ff", "#ff9a32", "#ffffff"];
  ctx.save();
  for (let i = 0; i < 16; i += 1) {
    const angle = -Math.PI * 0.15 - (i / 16) * Math.PI * 0.7;
    const dist = 10 + ((timeMs / 8 + i * 11) % 46);
    const x = originX + Math.cos(angle) * dist * (state.crackerPopSide === "left" ? 1 : -1);
    const y = originY + Math.sin(angle) * dist + ((timeMs / 30 + i) % 8);
    ctx.fillStyle = colors[i % colors.length]!;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(i + timeMs / 180);
    ctx.fillRect(-2.2, -1.2, 4.4, 2.4);
    ctx.restore();
  }
  ctx.restore();
}

function drawFrostBauble(ctx: CanvasRenderingContext2D, x: number, y: number, timeMs: number): void {
  const pulse = 0.5 + 0.5 * Math.sin(timeMs / 180);
  ctx.save();
  ctx.shadowColor = "#bff4ff";
  ctx.shadowBlur = 14 + 10 * pulse;

  ctx.strokeStyle = "rgba(225, 250, 255, " + (0.55 + 0.4 * pulse) + ")";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, BAUBLE_R + 4 + 2 * pulse, 0, Math.PI * 2);
  ctx.stroke();

  const gradient = ctx.createRadialGradient(x - 5, y - 6, 1, x, y, BAUBLE_R + 1);
  gradient.addColorStop(0, "#ffffff");
  gradient.addColorStop(0.35, "#d9f8ff");
  gradient.addColorStop(0.75, "#8bdcf5");
  gradient.addColorStop(1, "#c8deeb");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, BAUBLE_R + 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#163c50";
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.fillStyle = "#e6f4fa";
  roundRect(ctx, x - 5.4, y - BAUBLE_R - 8.5, 10.8, 9.4, 2);
  ctx.fill();
  ctx.strokeStyle = "#31566a";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.strokeStyle = "#123f59";
  ctx.lineWidth = 2.1;
  ctx.lineCap = "round";
  drawSnowflake(ctx, x, y, 11);

  ctx.strokeStyle = "rgba(255,255,255," + (0.65 + 0.35 * pulse) + ")";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(x, y, BAUBLE_R - 2, Math.PI * 1.1, Math.PI * 1.4);
  ctx.stroke();
  ctx.restore();
}

function drawBauble(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, timeMs: number): void {
  const pulse = 0.92 + 0.08 * Math.sin(timeMs / 220);
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 26 * pulse;
  const glow = ctx.createRadialGradient(x, y, 4, x, y, BAUBLE_R + 18);
  glow.addColorStop(0, color);
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, BAUBLE_R + 16, 0, Math.PI * 2);
  ctx.fill();

  const gradient = ctx.createRadialGradient(x - 7, y - 8, 2, x, y, BAUBLE_R);
  gradient.addColorStop(0, "#ffffff");
  gradient.addColorStop(0.16, color);
  gradient.addColorStop(0.7, color);
  gradient.addColorStop(1, shade(color, -55));
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, BAUBLE_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(20,20,20,0.28)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#e0bc62";
  roundRect(ctx, x - 5.4, y - BAUBLE_R - 8.5, 10.8, 9.4, 2);
  ctx.fill();
  ctx.strokeStyle = "#8a6a28";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = "#f3d784";
  ctx.fillRect(x - 1.5, y - BAUBLE_R - 13, 3, 5.4);

  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(x - 6, y - 6, 8.5, Math.PI * 1.05, Math.PI * 1.65);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.78)";
  ctx.beginPath();
  ctx.ellipse(x - 6.5, y - 7, 4.6, 2.8, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMissShatter(ctx: CanvasRenderingContext2D, state: GameSnapshot): void {
  if (!state.crushedSide || (state.phase !== "miss" && state.phase !== "gameover")) return;
  const x = state.crushedSide === "left" ? 248 : 540;
  const y = 448;
  drawBrokenBauble(ctx, x, y, 1.2);
}

function drawCharacter(
  ctx: CanvasRenderingContext2D,
  state: GameSnapshot,
  face: FaceDrawState,
  timeMs: number,
): void {
  const pose = characterPose(state.basket);
  ctx.save();
  const jumping = state.jumpLeftMs > 0 && state.phase !== "idle" && state.phase !== "gameover";
  const jumpProgress = Math.min(1, Math.max(0, 1 - state.jumpLeftMs / CRACKER_JUMP_MS));
  const jumpOffset = jumping ? 34 * Math.sin(Math.PI * jumpProgress) : 0;
  // Translate the whole character, including the head, hat, arms and stocking.
  ctx.translate(pose.x, pose.y - jumpOffset);
  ctx.scale(pose.flip ? -CHAR_SCALE : CHAR_SCALE, CHAR_SCALE);
  paintCharacter(ctx, pose, face, timeMs, state.phase === "miss", pose.flip);
  ctx.restore();
}

function stockingTilt(basket: ChuteId): number {
  return basket.endsWith("Down") ? STOCKING_TILT_DOWN : STOCKING_TILT;
}

function characterPose(basket: ChuteId): { x: number; y: number; flip: boolean; stockX: number; stockY: number; tilt: number } {
  const body = BODY_POS[basket];
  const opening = CATCH_OPENING[basket];
  const flip = basket.startsWith("right");
  const dir = flip ? -1 : 1;
  return {
    x: body.x,
    y: body.y,
    flip,
    stockX: (dir * (opening.x - body.x)) / CHAR_SCALE - STOCKING_OPENING_LOCAL.x,
    stockY: (opening.y - body.y) / CHAR_SCALE - STOCKING_OPENING_LOCAL.y,
    tilt: stockingTilt(basket),
  };
}

export function paintCharacter(
  ctx: CanvasRenderingContext2D,
  pose: { stockX: number; stockY: number; tilt: number },
  face: FaceDrawState,
  timeMs: number,
  sad: boolean,
  flip: boolean,
): void {
  const bob = Math.sin(timeMs / 360) * 1.1;
  ctx.save();
  ctx.translate(0, bob);

  // Very short blue pants and flat wide dark soles, standing on the snow.
  ctx.fillStyle = PANTS_BLUE;
  roundRect(ctx, -30, 78, 20, 18, 4);
  ctx.fill();
  roundRect(ctx, 10, 78, 20, 18, 4);
  ctx.fill();
  ctx.fillStyle = SHOE_DARK;
  ctx.beginPath();
  ctx.ellipse(-22, 104, 23, 9, 0, 0, Math.PI * 2);
  ctx.ellipse(22, 104, 23, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Compact A-line jacket: narrow shoulders, slightly flared hem.
  ctx.fillStyle = JACKET_ORANGE;
  ctx.beginPath();
  ctx.moveTo(-34, 16);
  ctx.lineTo(34, 16);
  ctx.lineTo(48, 80);
  ctx.lineTo(-48, 80);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = JACKET_LINE;
  ctx.lineWidth = DETAIL_LINE;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(-11, 16);
  ctx.lineTo(0, 28);
  ctx.lineTo(11, 16);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 28);
  ctx.lineTo(0, 80);
  ctx.stroke();
  ctx.strokeRect(-36, 50, 16, 14);
  ctx.strokeRect(20, 50, 16, 14);

  // Idle arm resting at the side, with a round mitten.
  ctx.fillStyle = JACKET_ORANGE;
  ctx.beginPath();
  ctx.moveTo(30, 22);
  ctx.quadraticCurveTo(46, 36, 44, 58);
  ctx.lineTo(34, 60);
  ctx.quadraticCurveTo(36, 38, 24, 26);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = MITTEN_GREEN;
  ctx.beginPath();
  ctx.arc(40, 66, 11, 0, Math.PI * 2);
  ctx.fill();

  const openingLocal = {
    x: pose.stockX + STOCKING_OPENING_LOCAL.x,
    y: pose.stockY + STOCKING_OPENING_LOCAL.y,
  };
  const grip = rotateAround(
    { x: pose.stockX + STOCKING_GRIP_LOCAL.x, y: pose.stockY + STOCKING_GRIP_LOCAL.y },
    openingLocal,
    pose.tilt,
  );
  ctx.save();
  ctx.strokeStyle = JACKET_ORANGE;
  ctx.lineWidth = 16;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-30, 24);
  ctx.lineTo(grip.x, grip.y);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.translate(openingLocal.x, openingLocal.y);
  ctx.rotate(pose.tilt);
  ctx.translate(-STOCKING_OPENING_LOCAL.x, -STOCKING_OPENING_LOCAL.y);
  drawStocking(ctx);
  ctx.fillStyle = MITTEN_GREEN;
  ctx.beginPath();
  ctx.arc(24, 30, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Large round peach head, slightly wider than tall.
  ctx.fillStyle = FACE_PEACH;
  ctx.beginPath();
  ctx.ellipse(0, HEAD_CY, HEAD_RX, HEAD_RY, 0, 0, Math.PI * 2);
  ctx.fill();

  if (face.image) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, HEAD_CY, HEAD_RX - 1, HEAD_RY - 1, 0, 0, Math.PI * 2);
    ctx.clip();
    // Keep the user's photo orientation and rotation identical to the editor regardless of body flip.
    if (flip) ctx.scale(-1, 1);
    drawCroppedFace(
      ctx,
      face.image,
      0,
      HEAD_CY,
      HEAD_RX,
      face.profile.zoom,
      face.profile.offsetX,
      face.profile.offsetY,
      face.profile.rotation ?? 0,
    );
    ctx.restore();
  } else {
    drawDefaultFace(ctx, sad);
  }

  ctx.save();
  if (flip) ctx.scale(-1, 1);
  drawNewYearHat(ctx);
  ctx.restore();

  ctx.restore();
}

function drawNewYearHat(ctx: CanvasRenderingContext2D): void {
  const image = santaHatImage;
  if (!image || !image.complete || image.naturalWidth === 0) return;

  // Photo hat is 512×412: fluffy brim sits low, pompon hangs on the right.
  // Scale so the brim hugs the larger round forehead without covering the eyes.
  const drawW = 142;
  const drawH = drawW * (image.naturalHeight / image.naturalWidth);
  const brimBottomRatio = 268 / 412;
  const brimBottomY = -62;
  const drawX = -57.3;
  const drawY = brimBottomY - brimBottomRatio * drawH;

  ctx.save();
  ctx.translate(0, HEAD_CY);
  ctx.rotate(-0.03);
  ctx.translate(0, -HEAD_CY);
  ctx.drawImage(image, drawX, drawY, drawW, drawH);
  ctx.restore();
}

function drawDefaultFace(ctx: CanvasRenderingContext2D, sad: boolean): void {
  // Touching vertical white ovals, tilted slightly inward, with no outline.
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.ellipse(-14.2, HEAD_CY + 2, 14.6, 19.4, 0.16, 0, Math.PI * 2);
  ctx.ellipse(14.2, HEAD_CY + 2, 14.6, 19.4, -0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1a1a1a";
  ctx.beginPath();
  ctx.arc(-9.2, HEAD_CY + 4, 3.3, 0, Math.PI * 2);
  ctx.arc(9.6, HEAD_CY + 4, 3.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#3a2a22";
  ctx.lineWidth = DETAIL_LINE;
  ctx.lineCap = "round";
  ctx.beginPath();
  if (sad) ctx.arc(0, HEAD_CY + 32, 11, Math.PI * 1.15, Math.PI * 1.85);
  else ctx.arc(0, HEAD_CY + 20, 12, 0.22, Math.PI - 0.22);
  ctx.stroke();
}

function drawStocking(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-2, 4);
  ctx.lineTo(46, 4);
  ctx.quadraticCurveTo(54, 30, 48, 54);
  ctx.quadraticCurveTo(46, 80, 20, 86);
  ctx.quadraticCurveTo(-10, 84, -20, 60);
  ctx.quadraticCurveTo(-28, 38, -10, 18);
  ctx.closePath();
  ctx.fillStyle = "#d01828";
  ctx.fill();
  ctx.clip();

  ctx.strokeStyle = "rgba(120, 10, 18, 0.5)";
  ctx.lineWidth = 1.4;
  for (let y = 10; y < 82; y += 5) {
    ctx.beginPath();
    ctx.moveTo(-24, y);
    ctx.lineTo(54, y + 3);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(255, 190, 190, 0.3)";
  for (let x = -16; x < 50; x += 6) {
    ctx.beginPath();
    ctx.moveTo(x, 8);
    ctx.lineTo(x + 5, 84);
    ctx.stroke();
  }
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(-2, 4);
  ctx.lineTo(46, 4);
  ctx.quadraticCurveTo(54, 30, 48, 54);
  ctx.quadraticCurveTo(46, 80, 20, 86);
  ctx.quadraticCurveTo(-10, 84, -20, 60);
  ctx.quadraticCurveTo(-28, 38, -10, 18);
  ctx.closePath();
  ctx.strokeStyle = "rgba(120, 28, 34, 0.55)";
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = "#f4f1ea";
  ctx.beginPath();
  ctx.ellipse(-16, 54, 14, 16, -0.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#f7f4ee";
  ctx.beginPath();
  ctx.ellipse(24, 82, 18, 11, 0.15, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#f7f4ee";
  roundRect(ctx, -14, -20, 68, 28, 12);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  for (let i = 0; i < 8; i += 1) {
    ctx.beginPath();
    ctx.arc(-8 + i * 8.4, -10, 6.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(180,180,180,0.7)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-8, 4);
  ctx.lineTo(50, 4);
  ctx.stroke();
}

function drawHud(ctx: CanvasRenderingContext2D, state: GameSnapshot, timeMs: number, lang: Lang, musicBadge = ""): void {
  const tr = STRINGS[lang];
  const score = state.phase === "idle" && state.game == null
    ? Math.max(state.bestA, state.bestB)
    : state.score;
  drawSevenSegmentTimer(ctx, 172, 58, state.playElapsedMs);
  drawSevenSegment(ctx, 500, 58, score, 4);

  ctx.fillStyle = "#101210";
  ctx.font = "800 20px 'Trebuchet MS', sans-serif";
  ctx.fillText(tr.miss, 508, 120);

  const halves = missHalves(state.missCounter, state.halfMiss);
  for (let i = 0; i < 3; i += 1) {
    const slot = i * 2;
    const x = 518 + i * 36;
    const y = 154;
    if (halves >= slot + 2) drawBrokenBauble(ctx, x, y, 1.08);
    else if (halves === slot + 1) {
      const blink = Math.floor(timeMs / 280) % 2 === 0;
      if (blink) drawBrokenBauble(ctx, x, y, 1.08);
    }
  }

  ctx.fillStyle = "#101210";
  ctx.font = "800 18px 'Trebuchet MS', sans-serif";
  const modeLabel = state.game === "B" ? tr.gameB : tr.gameA;
  ctx.fillText(state.phase === "idle" ? tr.gameA : modeLabel, 36, 478);

  drawSoundIcon(ctx, 704, 474, state.soundOn);

  if (musicBadge) {
    // Music-mode badge just left of the speaker, slightly softer than the speaker icon.
    ctx.save();
    ctx.globalAlpha = 0.88;
    ctx.fillStyle = "#101210";
    ctx.font = "800 16px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(musicBadge, 694, 478);
    ctx.restore();
  }

  if (state.phase === "playing" && state.doubleScoreActive) {
    const x = 456;
    const y = 78;
    ctx.save();
    ctx.fillStyle = "rgba(70, 42, 8, 0.82)";
    ctx.strokeStyle = "#ffd56a";
    ctx.lineWidth = 1.5;
    roundRect(ctx, x - 18, y - 14, 36, 28, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ffe7a3";
    ctx.font = "800 16px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("×2", x, y + 1);
    ctx.restore();
  }

  if (state.phase === "playing" && state.frostSlowLeftMs > 0) {
    const ending = state.frostSlowLeftMs <= 3000;
    const blinkOn = !ending || Math.floor((3000 - state.frostSlowLeftMs) / 250) % 2 === 0;
    if (blinkOn) {
      const x = 672;
      const y = 79;
      ctx.save();
      ctx.fillStyle = "rgba(18, 45, 58, 0.78)";
      ctx.strokeStyle = "#bcefff";
      ctx.lineWidth = 1.5;
      roundRect(ctx, x - 19, y - 19, 72, 38, 8);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = "#e8fbff";
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      drawSnowflake(ctx, x, y, 12);

      ctx.fillStyle = "#e8fbff";
      ctx.font = "800 16px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(Math.ceil(state.frostSlowLeftMs / 1000)), x + 32, y + 1);
      ctx.restore();
    }
  }
}

function drawPhaseBanner(ctx: CanvasRenderingContext2D, state: GameSnapshot, paused: boolean, lang: Lang): void {
  const tr = STRINGS[lang];
  if (paused && state.phase !== "idle" && state.phase !== "gameover") {
    ctx.save();
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(20, 24, 18, 0.72)";
    roundRect(ctx, 244, 116, 180, 34, 8);
    ctx.fill();
    ctx.fillStyle = "#ffe14d";
    ctx.font = "900 16px 'Trebuchet MS', sans-serif";
    ctx.fillText(tr.pauseBanner, 334, 139);
    ctx.restore();
    return;
  }
  if (state.phase === "playing" || state.phase === "miss" || state.phase === "bonus") return;
  ctx.save();
  ctx.textAlign = "center";
  const best = Math.max(state.bestScore, state.bestA, state.bestB);
  if (state.phase === "gameover") {
    ctx.fillStyle = "rgba(20, 24, 18, 0.7)";
    roundRect(ctx, 176, 114, 316, state.newRecord ? 74 : 54, 10);
    ctx.fill();
    ctx.fillStyle = "#e8f0dc";
    ctx.font = "800 14px 'Trebuchet MS', sans-serif";
    ctx.fillText(tr.gameOver, 334, 133);
    ctx.font = "700 13px 'Trebuchet MS', sans-serif";
    ctx.fillText(tr.attemptAndBest(state.sessionAttempts, best), 334, 155);
    if (state.newRecord) {
      ctx.fillStyle = "#ffe14d";
      ctx.font = "900 16px 'Trebuchet MS', sans-serif";
      ctx.fillText(tr.newRecord, 334, 178);
    }
  } else {
    ctx.fillStyle = "rgba(20, 24, 18, 0.62)";
    roundRect(ctx, 188, 114, 292, 28, 8);
    ctx.fill();
    ctx.fillStyle = "#e8f0dc";
    ctx.font = "700 13px 'Trebuchet MS', sans-serif";
    ctx.fillText(tr.pressStart, 334, 133);
    const parts = [tr.bestLabel(best)];
    if (state.sessionAttempts > 0) parts.push(tr.attemptLabel(state.sessionAttempts));
    ctx.font = "700 12px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "rgba(232, 240, 220, 0.85)";
    ctx.fillText(parts.join(" · "), 334, 160);
  }
  ctx.restore();
}

function drawBrokenBauble(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = "#101210";
  ctx.beginPath();
  ctx.moveTo(-11.5, 0.5);
  ctx.quadraticCurveTo(-13.5, -12.5, 0, -14.5);
  ctx.quadraticCurveTo(13.5, -12.5, 11.5, 0.5);
  ctx.lineTo(6.5, -2.4);
  ctx.lineTo(3.2, 5.2);
  ctx.lineTo(-0.6, -1.6);
  ctx.lineTo(-5.4, 6.4);
  ctx.lineTo(-8.6, 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(-3.4, -20.2, 6.8, 5.8);
  ctx.fillRect(-5.6, -23.2, 11.2, 3.4);
  ctx.beginPath();
  ctx.moveTo(-17.5, 7.5);
  ctx.lineTo(-12.2, 11.4);
  ctx.lineTo(-19.4, 14.2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(13.6, 6.8);
  ctx.lineTo(20.4, 10.2);
  ctx.lineTo(14.2, 14.6);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-3.6, 11.4);
  ctx.lineTo(1.4, 17.6);
  ctx.lineTo(-6.8, 16.8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSoundIcon(ctx: CanvasRenderingContext2D, x: number, y: number, on: boolean): void {
  ctx.save();
  ctx.fillStyle = "#101210";
  ctx.beginPath();
  ctx.moveTo(x, y - 6);
  ctx.lineTo(x + 8, y - 6);
  ctx.lineTo(x + 16, y - 12);
  ctx.lineTo(x + 16, y + 12);
  ctx.lineTo(x + 8, y + 6);
  ctx.lineTo(x, y + 6);
  ctx.closePath();
  ctx.fill();
  if (on) {
    ctx.strokeStyle = "#101210";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x + 18, y, 7, -0.7, 0.7);
    ctx.stroke();
  } else {
    ctx.strokeStyle = "#101210";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x + 20, y - 8);
    ctx.lineTo(x + 32, y + 8);
    ctx.moveTo(x + 32, y - 8);
    ctx.lineTo(x + 20, y + 8);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSevenSegment(ctx: CanvasRenderingContext2D, x: number, y: number, value: number, digits: number): void {
  const text = String(Math.max(0, Math.floor(value))).padStart(digits, "0").slice(-digits);
  for (let i = 0; i < digits; i += 1) {
    drawDigit(ctx, x + i * 36, y, Number(text[i] ?? "0"));
  }
}

function drawSevenSegmentTimer(ctx: CanvasRenderingContext2D, x: number, y: number, elapsedMs: number): void {
  const totalSec = Math.max(0, Math.floor(elapsedMs / 1000));
  const mins = Math.min(99, Math.floor(totalSec / 60));
  const secs = totalSec % 60;
  const mm = String(mins).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  drawDigit(ctx, x, y, Number(mm[0]));
  drawDigit(ctx, x + 36, y, Number(mm[1]));
  // Classic 7-segment LCD colon between minutes and seconds.
  ctx.fillStyle = "#101210";
  roundRect(ctx, x + 69, y + 12, 4.5, 4.5, 1.2);
  ctx.fill();
  roundRect(ctx, x + 69, y + 26, 4.5, 4.5, 1.2);
  ctx.fill();
  drawDigit(ctx, x + 84, y, Number(ss[0]));
  drawDigit(ctx, x + 120, y, Number(ss[1]));
}

const SEGMENTS: Record<number, number[]> = {
  0: [1, 1, 1, 1, 1, 1, 0],
  1: [0, 1, 1, 0, 0, 0, 0],
  2: [1, 1, 0, 1, 1, 0, 1],
  3: [1, 1, 1, 1, 0, 0, 1],
  4: [0, 1, 1, 0, 0, 1, 1],
  5: [1, 0, 1, 1, 0, 1, 1],
  6: [1, 0, 1, 1, 1, 1, 1],
  7: [1, 1, 1, 0, 0, 0, 0],
  8: [1, 1, 1, 1, 1, 1, 1],
  9: [1, 1, 1, 1, 0, 1, 1],
};

function drawDigit(ctx: CanvasRenderingContext2D, x: number, y: number, digit: number | null): void {
  const segs = digit == null ? [0, 0, 0, 0, 0, 0, 0] : SEGMENTS[digit] ?? SEGMENTS[0]!;
  const w = 24;
  const h = 42;
  const t = 4.5;
  const parts: Array<[number, number, number, number]> = [
    [x + t, y, w - t * 2, t],
    [x + w - t, y + t, t, h / 2 - t],
    [x + w - t, y + h / 2, t, h / 2 - t],
    [x + t, y + h - t, w - t * 2, t],
    [x, y + h / 2, t, h / 2 - t],
    [x, y + t, t, h / 2 - t],
    [x + t, y + h / 2 - t / 2, w - t * 2, t],
  ];
  parts.forEach((rect, i) => {
    ctx.fillStyle = segs[i] ? "#101210" : "rgba(16,18,16,0.14)";
    roundRect(ctx, rect[0], rect[1], rect[2], rect[3], 1.5);
    ctx.fill();
  });
}

export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function shade(hex: string, amount: number): string {
  const n = hex.replace("#", "");
  const num = Number.parseInt(n, 16);
  const r = Math.min(255, Math.max(0, (num >> 16) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + amount));
  const b = Math.min(255, Math.max(0, (num & 255) + amount));
  return `rgb(${r}, ${g}, ${b})`;
}
