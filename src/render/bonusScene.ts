import { STRINGS, type Lang } from "../i18n";
import { FACE_PEACH, LCD_H, LCD_W, STOCKING_TILT, paintCharacter, roundRect } from "./lcd";
import type { GameSnapshot } from "../game/types";
import type { FaceDrawState } from "./lcd";

// ---------------------------------------------------------------------------
// Bonus mini-cartoons on every 100 points: 9 distinct stories for 100..900,
// cycling afterwards, plus the legendary carnival on every 1000.
// ---------------------------------------------------------------------------

export const BONUS_THEMES = [
  { title: "ШАМПАНСКОЕ В ПОТОЛОК!", sky: "#1d2a4a" },
  { title: "ХОРОВОД У ЁЛКИ!", sky: "#1a2440" },
  { title: "СНЕЖНЫЙ БОЙ!", sky: "#2b4a6f" },
  { title: "ТУРБО-САНИ!", sky: "#0d1530" },
  { title: "ДИСКОТЕКА 2027!", sky: "#1a0f33" },
  { title: "ЛАВИНА ПОДАРКОВ!", sky: "#2a2348" },
  { title: "РОК-БЭНД СНЕГОВИКА!", sky: "#241433" },
  { title: "РАКЕТА 2027!", sky: "#070b22" },
  { title: "КУРАНТЫ И САЛЮТ!", sky: "#101a3a" },
] as const;

/** 0..8 for 100..900 (then cycles 1000+n00), 9 = legendary finale on every 1000. */
export function bonusThemeIndex(milestone: number): number {
  if (milestone > 0 && milestone % 1000 === 0) return 9;
  return (((Math.floor(milestone / 100) - 1) % 9) + 9) % 9;
}

const TAU = Math.PI * 2;
const GROUND = 432;
const GIFT_COLORS = ["#ff3b4a", "#3dff78", "#3db7ff", "#ffe14d", "#d56bff", "#ff9a32", "#ff5ad2"];

function seeded(seed: number): () => number {
  let s = (seed * 9301 + 49297) % 233280;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOut(v: number): number {
  const c = clamp01(v);
  return 1 - (1 - c) * (1 - c);
}

function color(i: number): string {
  return GIFT_COLORS[((i % GIFT_COLORS.length) + GIFT_COLORS.length) % GIFT_COLORS.length]!;
}

interface SantaOpts {
  glasses?: boolean;
  armsUp?: boolean;
  holdBall?: boolean;
  jump?: number;
  rot?: number;
}

function drawBonusSanta(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  flip: boolean,
  timeMs: number,
  opts: SantaOpts = {},
): void {
  ctx.save();
  ctx.translate(x, y - (opts.jump ?? 0) + (opts.jump ? 0 : Math.sin(timeMs / 180) * 3));
  ctx.scale(flip ? -scale : scale, scale);
  if (opts.rot) ctx.rotate(opts.rot);
  // legs
  ctx.fillStyle = "#2a2a2a";
  ctx.fillRect(-14, 52, 10, 14);
  ctx.fillRect(4, 52, 10, 14);
  // coat
  ctx.fillStyle = "#d01828";
  ctx.beginPath();
  ctx.moveTo(-26, 8);
  ctx.lineTo(26, 8);
  ctx.lineTo(30, 54);
  ctx.lineTo(-30, 54);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#f4f4f4";
  ctx.fillRect(-4, 10, 8, 44);
  ctx.fillStyle = "#1a1a1a";
  ctx.fillRect(-30, 32, 60, 6);
  ctx.fillStyle = "#f2c230";
  ctx.fillRect(-5, 31, 10, 8);
  // arms
  const wave = Math.sin(timeMs / 150) * 0.5;
  ctx.strokeStyle = "#d01828";
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ctx.beginPath();
  if (opts.armsUp) {
    ctx.moveTo(-24, 16);
    ctx.lineTo(-36, -18 - wave * 6);
    ctx.moveTo(24, 16);
    ctx.lineTo(36, -18 + wave * 6);
  } else {
    ctx.moveTo(-24, 16);
    ctx.lineTo(-40, 4 - wave * 14);
    ctx.moveTo(24, 16);
    ctx.lineTo(40, 4 + wave * 14);
  }
  ctx.stroke();
  ctx.fillStyle = "#1a1a1a";
  const hands: Array<[number, number]> = opts.armsUp ? [[-36, -18], [36, -18]] : [[-40, 4], [40, 4]];
  for (const [hx, hy] of hands) {
    ctx.beginPath();
    ctx.arc(hx, hy, 5.5, 0, TAU);
    ctx.fill();
  }
  if (opts.holdBall) {
    ctx.fillStyle = "#f4fbff";
    ctx.strokeStyle = "#b9d4ea";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(42, 2, 11, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }
  // head + beard
  ctx.fillStyle = FACE_PEACH;
  ctx.beginPath();
  ctx.ellipse(0, -8, 21, 19, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#f6f6f6";
  ctx.beginPath();
  ctx.moveTo(-18, -6);
  ctx.quadraticCurveTo(0, 30, 18, -6);
  ctx.quadraticCurveTo(0, 4, -18, -6);
  ctx.fill();
  if (opts.glasses) {
    drawShades(ctx, 0, -11, 1);
  } else {
    ctx.fillStyle = "#1a1a1a";
    ctx.beginPath();
    ctx.arc(-7, -11, 2.2, 0, TAU);
    ctx.arc(7, -11, 2.2, 0, TAU);
    ctx.fill();
  }
  // hat
  ctx.fillStyle = "#d01828";
  ctx.beginPath();
  ctx.moveTo(-20, -20);
  ctx.quadraticCurveTo(-6, -50, 22, -40);
  ctx.lineTo(16, -22);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#f6f6f6";
  ctx.fillRect(-22, -25, 42, 8);
  ctx.beginPath();
  ctx.arc(24, -41, 6, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawShades(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.fillStyle = "#111118";
  roundRect(ctx, -17, -5, 15, 10, 3);
  ctx.fill();
  roundRect(ctx, 2, -5, 15, 10, 3);
  ctx.fill();
  ctx.fillRect(-3, -2, 6, 2.5);
  ctx.fillStyle = "rgba(120,220,255,0.75)";
  ctx.fillRect(-14, -3, 5, 2);
  ctx.fillRect(5, -3, 5, 2);
  ctx.restore();
}

interface HeroOpts {
  scale?: number;
  flip?: boolean;
  rot?: number;
  glasses?: boolean;
  alpha?: number;
}

/** Hero with the user's photo and plush Santa hat; (x, feetY) is where the shoes touch. */
function drawHero(ctx: CanvasRenderingContext2D, x: number, feetY: number, face: FaceDrawState, t: number, o: HeroOpts = {}): void {
  const s = o.scale ?? 1;
  ctx.save();
  if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;
  ctx.translate(x, feetY);
  ctx.scale(o.flip ? -s : s, s);
  if (o.rot) ctx.rotate(o.rot);
  ctx.translate(0, -110);
  paintCharacter(ctx, { stockX: -96, stockY: -28, tilt: STOCKING_TILT }, face, t, false, false);
  if (o.glasses) drawShades(ctx, 0, -24, 1.25);
  ctx.restore();
}

function drawGift(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, c: string, rot: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = c;
  ctx.fillRect(-size / 2, -size / 2, size, size);
  ctx.strokeStyle = "rgba(0,0,0,0.25)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-size / 2, -size / 2, size, size);
  ctx.fillStyle = "#ffe14d";
  ctx.fillRect(-size * 0.1, -size / 2, size * 0.2, size);
  ctx.fillRect(-size / 2, -size * 0.1, size, size * 0.2);
  // bow
  ctx.beginPath();
  ctx.ellipse(-size * 0.16, -size * 0.58, size * 0.16, size * 0.09, -0.4, 0, TAU);
  ctx.ellipse(size * 0.16, -size * 0.58, size * 0.16, size * 0.09, 0.4, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawFirework(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, c: string, rays = 12, size = 1): void {
  if (t <= 0 || t >= 1) return;
  const radius = (12 + t * 70) * size;
  ctx.save();
  ctx.globalAlpha = 1 - t;
  ctx.strokeStyle = c;
  ctx.fillStyle = c;
  ctx.lineWidth = 3;
  for (let i = 0; i < rays; i += 1) {
    const a = (i / rays) * TAU;
    const x2 = x + Math.cos(a) * radius;
    const y2 = y + Math.sin(a) * radius + t * t * 20;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * radius * 0.55, y + Math.sin(a) * radius * 0.55);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x2, y2, 2.6, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawStars(ctx: CanvasRenderingContext2D, rand: () => number, count: number, t: number, scroll = 0, bottom = 440): void {
  for (let i = 0; i < count; i += 1) {
    const sx = 30 + rand() * (LCD_W - 60);
    const base = rand() * (bottom - 30);
    const sy = ((base + scroll) % (bottom - 30)) + 24;
    const tw = 0.45 + 0.55 * Math.abs(Math.sin(t / 300 + i));
    ctx.globalAlpha = tw;
    ctx.fillStyle = i % 5 === 0 ? "#ffe9a8" : "#ffffff";
    const r = 1.2 + rand() * 1.8;
    ctx.fillRect(sx - r, sy - r * 0.4, r * 2, r * 0.8);
    ctx.fillRect(sx - r * 0.4, sy - r, r * 0.8, r * 2);
  }
  ctx.globalAlpha = 1;
}

function drawAurora(ctx: CanvasRenderingContext2D, t: number, top = 110): void {
  const cols = ["rgba(80,255,170,0.28)", "rgba(120,160,255,0.24)", "rgba(220,110,255,0.22)"];
  for (let b = 0; b < 3; b += 1) {
    ctx.fillStyle = cols[b]!;
    ctx.beginPath();
    ctx.moveTo(20, top + 90);
    for (let x = 20; x <= LCD_W - 20; x += 16) {
      const y = top + b * 22 + Math.sin(x / 70 + t / 700 + b) * 22 + Math.sin(x / 31 - t / 450) * 8;
      ctx.lineTo(x, y);
    }
    for (let x = LCD_W - 20; x >= 20; x -= 16) {
      const y = top + b * 22 + 46 + Math.sin(x / 70 + t / 700 + b) * 22;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }
}

function drawSnowGround(ctx: CanvasRenderingContext2D, y: number, c = "#e8f2ff"): void {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.moveTo(16, LCD_H - 16);
  ctx.lineTo(16, y + 10);
  for (let x = 16; x <= LCD_W - 16; x += 24) {
    ctx.quadraticCurveTo(x + 12, y - 4 + Math.sin(x / 50) * 4, x + 24, y + 8);
  }
  ctx.lineTo(LCD_W - 16, LCD_H - 16);
  ctx.closePath();
  ctx.fill();
}

function drawSnowfall(ctx: CanvasRenderingContext2D, rand: () => number, t: number, count = 40): void {
  ctx.fillStyle = "#ffffff";
  for (let i = 0; i < count; i += 1) {
    const sx = rand() * LCD_W + Math.sin(t / 600 + i) * 8;
    const speed = 0.04 + rand() * 0.08;
    const sy = ((rand() * LCD_H + t * speed) % (LCD_H - 40)) + 20;
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.arc(sx, sy, 1.6 + rand() * 1.6, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawConfetti(ctx: CanvasRenderingContext2D, rand: () => number, t: number, count = 36): void {
  for (let i = 0; i < count; i += 1) {
    const sx = rand() * LCD_W;
    const speed = 0.05 + rand() * 0.09;
    const sy = ((rand() * LCD_H + t * speed) % (LCD_H - 40)) + 20;
    ctx.fillStyle = color(i);
    ctx.globalAlpha = 0.85;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(t / 300 + i);
    ctx.fillRect(-3, -5, 6, 10);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawSparkler(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, rand: () => number): void {
  ctx.save();
  for (let k = 0; k < 16; k += 1) {
    const a = rand() * TAU;
    const rr = 5 + rand() * 22;
    ctx.fillStyle = k % 2 ? "#fff6b0" : "#ffd24a";
    ctx.globalAlpha = 0.45 + rand() * 0.55;
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(x, y, 3 + Math.sin(t / 40) * 1.2, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawNote(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, c: string, rot: number, dbl = false): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(s, s);
  ctx.fillStyle = c;
  ctx.strokeStyle = c;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(0, 0, 6, 4.5, -0.3, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(5.5, -1);
  ctx.lineTo(5.5, -24);
  if (dbl) {
    ctx.moveTo(23.5, -1);
    ctx.lineTo(23.5, -24);
    ctx.lineTo(5.5, -24);
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(18, 0, 6, 4.5, -0.3, 0, TAU);
    ctx.fill();
    ctx.moveTo(5.5, -1);
    ctx.lineTo(5.5, -22);
    ctx.moveTo(23.5, -1);
    ctx.lineTo(23.5, -22);
    ctx.moveTo(4, -22);
    ctx.lineTo(25, -22);
  } else {
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(5.5, -24);
    ctx.quadraticCurveTo(15, -20, 12, -10);
    ctx.stroke();
    ctx.restore();
    return;
  }
  ctx.stroke();
  ctx.restore();
}

function drawSnowman(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, t: number, drum = false): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = "#f4fbff";
  ctx.strokeStyle = "#9fc3e0";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, -28, 30, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -72, 21, 0, TAU);
  ctx.fill();
  ctx.stroke();
  // buttons
  ctx.fillStyle = "#222";
  for (const by of [-36, -24, -12]) {
    ctx.beginPath();
    ctx.arc(0, by, 2.6, 0, TAU);
    ctx.fill();
  }
  // eyes, carrot, smile
  ctx.beginPath();
  ctx.arc(-7, -77, 2.4, 0, TAU);
  ctx.arc(7, -77, 2.4, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#ff8a1f";
  ctx.beginPath();
  ctx.moveTo(0, -73);
  ctx.lineTo(18, -69);
  ctx.lineTo(0, -67);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#222";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, -66, 8, 0.3, Math.PI - 0.3);
  ctx.stroke();
  // bucket hat
  ctx.fillStyle = "#c0202a";
  ctx.fillRect(-17, -104, 34, 16);
  ctx.fillRect(-23, -90, 46, 5);
  ctx.fillStyle = "#ffe14d";
  ctx.fillRect(-17, -93, 34, 3);
  // scarf
  ctx.fillStyle = "#2f9e44";
  ctx.fillRect(-18, -58, 36, 8);
  ctx.fillRect(8, -54, 8, 22);
  // stick arms
  const beat = Math.sin(t / 90);
  ctx.strokeStyle = "#6b4423";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-26, -40);
  ctx.lineTo(-52, -50 + beat * 14);
  ctx.moveTo(26, -40);
  ctx.lineTo(52, -50 - beat * 14);
  ctx.stroke();
  if (drum) {
    ctx.strokeStyle = "#f1d7a0";
    ctx.lineWidth = 3;
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sgn * 52, -50 + sgn * beat * 14);
      ctx.lineTo(sgn * 44, -40 + sgn * beat * 14);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawTree(ctx: CanvasRenderingContext2D, cx: number, baseY: number, s: number, t: number): void {
  ctx.save();
  ctx.translate(cx, baseY);
  ctx.scale(s, s);
  // trunk
  ctx.fillStyle = "#6b3f1d";
  ctx.fillRect(-14, -30, 28, 32);
  const tiers: Array<[number, number, number]> = [
    [-20, -150, 120],
    [-70, -120, 95],
    [-115, -80, 70],
  ];
  tiers.forEach(([yb, yt, w], i) => {
    ctx.fillStyle = i % 2 ? "#1f8a3c" : "#187a34";
    ctx.beginPath();
    ctx.moveTo(0, yt);
    ctx.lineTo(w, yb);
    ctx.quadraticCurveTo(0, yb + 16, -w, yb);
    ctx.closePath();
    ctx.fill();
    // garland
    ctx.strokeStyle = "#ffd84a";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-w * 0.85, yb - 6);
    ctx.quadraticCurveTo(0, yb + 14, w * 0.85, yb - 6);
    ctx.stroke();
  });
  // ornaments + blinking lights
  const orn: Array<[number, number, number]> = [
    [-60, -40, 0], [40, -48, 1], [0, -30, 3], [-45, -90, 4], [38, -84, 5], [8, -104, 2],
    [-22, -140, 6], [18, -132, 0], [0, -62, 1], [-70, -28, 2], [70, -26, 4],
  ];
  orn.forEach(([ox, oy, ci], i) => {
    ctx.fillStyle = color(ci);
    ctx.beginPath();
    ctx.arc(ox, oy, 8, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.beginPath();
    ctx.arc(ox - 2.5, oy - 3, 2.4, 0, TAU);
    ctx.fill();
    const on = Math.sin(t / 160 + i * 1.7) > 0;
    ctx.fillStyle = on ? "#fff7a0" : "#7a6a20";
    ctx.beginPath();
    ctx.arc(ox + 16 > 100 ? ox - 14 : ox + 14, oy + 8, 3.5, 0, TAU);
    ctx.fill();
  });
  // star
  ctx.save();
  ctx.translate(0, -168);
  ctx.rotate(t / 900);
  const pulse = 1 + Math.sin(t / 200) * 0.08;
  ctx.scale(pulse, pulse);
  ctx.fillStyle = "#ffe14d";
  ctx.strokeStyle = "#ff9a1f";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 ? 8 : 19;
    const a = -Math.PI / 2 + (i / 10) * TAU;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

function drawSleigh(ctx: CanvasRenderingContext2D, flames: number, t: number): void {
  // flames behind
  if (flames > 0) {
    for (let i = 0; i < 3; i += 1) {
      const len = (40 + Math.sin(t / 40 + i * 2) * 14) * flames;
      const fy = -2 + i * 7;
      ctx.fillStyle = i === 1 ? "#fff27a" : i === 0 ? "#ff9a1f" : "#ff3b1f";
      ctx.beginPath();
      ctx.moveTo(-50, fy - 5);
      ctx.lineTo(-50 - len, fy + (i - 1) * 4);
      ctx.lineTo(-50, fy + 5);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.fillStyle = "#b3262e";
  ctx.beginPath();
  ctx.moveTo(-52, -22);
  ctx.quadraticCurveTo(-62, 6, -40, 14);
  ctx.lineTo(44, 14);
  ctx.quadraticCurveTo(62, 12, 60, -8);
  ctx.lineTo(40, -6);
  ctx.lineTo(36, -20);
  ctx.lineTo(-30, -20);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#f2c230";
  ctx.fillRect(-50, 8, 104, 4);
  // rocket booster
  if (flames > 0) {
    ctx.fillStyle = "#8a8f9c";
    roundRect(ctx, -62, -6, 16, 16, 4);
    ctx.fill();
  }
  // runners
  ctx.strokeStyle = "#f2c230";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-56, 26);
  ctx.lineTo(50, 26);
  ctx.quadraticCurveTo(66, 26, 64, 12);
  ctx.moveTo(-40, 14);
  ctx.lineTo(-40, 26);
  ctx.moveTo(36, 14);
  ctx.lineTo(36, 26);
  ctx.stroke();
}

function drawReindeer(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, t: number): void {
  ctx.save();
  ctx.translate(x, y + Math.sin(t / 120) * 3);
  ctx.scale(s, s);
  const gallop = Math.sin(t / 80);
  // legs
  ctx.strokeStyle = "#7a4a22";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-14, 8);
  ctx.lineTo(-20 - gallop * 8, 30);
  ctx.moveTo(-6, 8);
  ctx.lineTo(-2 + gallop * 8, 30);
  ctx.moveTo(14, 8);
  ctx.lineTo(10 - gallop * 8, 30);
  ctx.moveTo(20, 8);
  ctx.lineTo(28 + gallop * 8, 30);
  ctx.stroke();
  // body
  ctx.fillStyle = "#9a6234";
  ctx.beginPath();
  ctx.ellipse(0, 0, 30, 15, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#f4e6d0";
  ctx.beginPath();
  ctx.ellipse(-28, -4, 6, 6, 0, 0, TAU);
  ctx.fill();
  // neck + head
  ctx.fillStyle = "#9a6234";
  ctx.beginPath();
  ctx.moveTo(18, -8);
  ctx.lineTo(30, -34);
  ctx.lineTo(42, -30);
  ctx.lineTo(30, 2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(40, -34, 14, 9, -0.3, 0, TAU);
  ctx.fill();
  // antlers
  ctx.strokeStyle = "#d8b070";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(34, -40);
  ctx.lineTo(30, -60);
  ctx.lineTo(22, -66);
  ctx.moveTo(30, -52);
  ctx.lineTo(38, -58);
  ctx.moveTo(40, -41);
  ctx.lineTo(44, -62);
  ctx.lineTo(52, -68);
  ctx.moveTo(43, -53);
  ctx.lineTo(36, -60);
  ctx.stroke();
  // eye
  ctx.fillStyle = "#1a1a1a";
  ctx.beginPath();
  ctx.arc(40, -37, 2, 0, TAU);
  ctx.fill();
  // blinking red nose
  const on = Math.sin(t / 110) > -0.2;
  if (on) {
    ctx.fillStyle = "rgba(255,60,60,0.35)";
    ctx.beginPath();
    ctx.arc(54, -31, 12, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = on ? "#ff2a2a" : "#8a1a1a";
  ctx.beginPath();
  ctx.arc(54, -31, 5, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawDiscoBall(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, t: number): void {
  ctx.strokeStyle = "#aaaaaa";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, 16);
  ctx.lineTo(x, y - r);
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.clip();
  ctx.fillStyle = "#8d95a8";
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  const cell = r / 4;
  const shift = (t / 40) % cell;
  for (let row = -5; row <= 5; row += 1) {
    for (let col = -6; col <= 6; col += 1) {
      const k = Math.abs(Math.sin(row * 1.3 + col * 0.7 + t / 250));
      ctx.fillStyle = k > 0.85 ? "#ffffff" : k > 0.6 ? "#d6e6ff" : k > 0.35 ? "#aab4c8" : "#7c859a";
      ctx.fillRect(x + col * cell + shift - cell, y + row * cell, cell - 1, cell - 1);
    }
  }
  ctx.restore();
  ctx.strokeStyle = "#e8eefc";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
}

// ---------------------------------------------------------------------------
// Scenes
// ---------------------------------------------------------------------------

interface SceneCtx {
  ctx: CanvasRenderingContext2D;
  t: number;
  face: FaceDrawState;
  rand: () => number;
  milestone: number;
  lang: Lang;
}

/** 100: giant champagne bottle, cork blast, golden fountain. */
function sceneChampagne(s: SceneCtx): void {
  const { ctx, t, face } = s;
  drawConfetti(ctx, seeded(11), t, 26);
  const bx = LCD_W / 2;
  const base = GROUND + 8;
  const shakeEnd = 1300;
  const popAt = 1400;
  const shake = t < shakeEnd ? Math.sin(t / 35) * (2 + (t / shakeEnd) * 6) : 0;
  const popped = t >= popAt;

  // fountain behind the neck once popped
  if (popped) {
    const ft = (t - popAt) / 1000;
    const grow = easeOut(ft);
    for (let i = 0; i < 46; i += 1) {
      const ph = ((t - popAt) / 900 + i / 46) % 1;
      const dir = (i % 2 ? 1 : -1) * (0.25 + ((i * 37) % 100) / 100) ;
      const px = bx + dir * ph * 190 * grow + Math.sin(i) * 6;
      const py = 236 - Math.sin(ph * Math.PI) * 120 * grow + ph * ph * 150;
      ctx.fillStyle = i % 3 === 0 ? "#fff4b0" : i % 3 === 1 ? "#ffd24a" : "#ffffff";
      ctx.globalAlpha = 0.9 * grow;
      ctx.beginPath();
      ctx.arc(px, py, 3 + (i % 4), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // foam cloud at the neck
    ctx.fillStyle = "rgba(255,250,220,0.92)";
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * TAU + t / 500;
      ctx.beginPath();
      ctx.arc(bx + Math.cos(a) * 22 * grow, 232 + Math.sin(a) * 10 * grow - 6, (12 + (i % 3) * 4) * grow, 0, TAU);
      ctx.fill();
    }
  }

  // bottle
  ctx.save();
  ctx.translate(bx + shake, base);
  ctx.rotate(shake * 0.004);
  ctx.fillStyle = "#1f6b35";
  ctx.beginPath();
  ctx.moveTo(-58, 0);
  ctx.lineTo(-58, -120);
  ctx.quadraticCurveTo(-58, -170, -18, -190);
  ctx.lineTo(-18, -236);
  ctx.lineTo(18, -236);
  ctx.lineTo(18, -190);
  ctx.quadraticCurveTo(58, -170, 58, -120);
  ctx.lineTo(58, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  roundRect(ctx, -46, -120, 10, 100, 5);
  ctx.fill();
  // foil
  ctx.fillStyle = "#f2c230";
  ctx.fillRect(-20, -236, 40, 44);
  ctx.fillStyle = "#c99a14";
  ctx.fillRect(-20, -206, 40, 4);
  // label
  ctx.fillStyle = "#fff4d6";
  roundRect(ctx, -42, -112, 84, 70, 6);
  ctx.fill();
  ctx.fillStyle = "#b3262e";
  ctx.font = "900 30px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("2027", 0, -68);
  ctx.restore();

  // cork
  const corkY0 = base - 240;
  let cx = bx;
  let cy = corkY0;
  let crot = 0;
  if (popped) {
    const ct = (t - popAt) / 1000;
    // Blasts up to the ceiling, bounces off it and tumbles away to the right.
    cx = bx + 40 + ct * 230;
    crot = ct * 11;
    if (ct < 0.42) {
      cy = corkY0 - (corkY0 - 104) * Math.sin((ct / 0.42) * Math.PI * 0.5);
    } else {
      const ft = ct - 0.42;
      cy = Math.min(GROUND - 6, 104 + 520 * ft * ft + 60 * ft);
    }
  } else if (t > shakeEnd - 200) {
    cy -= (t - (shakeEnd - 200)) / 12;
  }
  if (!(popped && cx > LCD_W - 30)) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(crot);
    ctx.fillStyle = "#c8955a";
    roundRect(ctx, -13, -26, 26, 30, 6);
    ctx.fill();
    ctx.strokeStyle = "#8a8f9c";
    ctx.lineWidth = 2;
    for (let i = -8; i <= 8; i += 8) {
      ctx.beginPath();
      ctx.moveTo(i, -26);
      ctx.lineTo(i, 4);
      ctx.stroke();
    }
    ctx.restore();
  }
  // "POP!" burst
  const popText = s.lang === "en" ? "POP!" : "ПОП!";
  if (popped && t < popAt + 700) {
    const p = (t - popAt) / 700;
    ctx.save();
    ctx.globalAlpha = 1 - p;
    ctx.translate(bx + 70, corkY0 - 40 - p * 30);
    ctx.rotate(-0.2);
    ctx.font = "900 " + (34 + p * 20) + "px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#7a0d12";
    ctx.strokeText(popText, 0, 0);
    ctx.fillStyle = "#ffe14d";
    ctx.fillText(popText, 0, 0);
    ctx.restore();
  }

  // hero & Santa shaking the bottle from both sides
  const lean = t < shakeEnd ? 0.12 : popped ? -0.05 : 0.05;
  const hop = popped ? Math.abs(Math.sin(t / 150)) * 16 : Math.abs(Math.sin(t / 90)) * 4;
  drawHero(ctx, bx - 118 + shake * 0.5, GROUND + 6 - hop, face, t, { scale: 0.95, rot: lean });
  drawBonusSanta(ctx, bx + 122 + shake * 0.5, GROUND - 62 - hop, 1.15, true, t, { rot: -lean, armsUp: popped });
  // arms reaching to bottle
  ctx.strokeStyle = "#e8742a";
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(bx - 96, GROUND - 70 - hop);
  ctx.lineTo(bx - 52 + shake, GROUND - 96);
  ctx.stroke();
  ctx.strokeStyle = "#d01828";
  ctx.beginPath();
  ctx.moveTo(bx + 98, GROUND - 70 - hop);
  ctx.lineTo(bx + 54 + shake, GROUND - 96);
  ctx.stroke();
}

/** 200: horovod around the tree, depth-sorted. */
function sceneHorovod(s: SceneCtx): void {
  const { ctx, t, face } = s;
  // disco spotlights
  for (let i = 0; i < 4; i += 1) {
    const ox = 120 + i * 180;
    const ang = Math.PI / 2 + Math.sin(t / 600 + i * 1.3) * 0.55;
    ctx.fillStyle = color(i * 2) + "44";
    ctx.beginPath();
    ctx.moveTo(ox, 20);
    ctx.lineTo(ox + Math.cos(ang - 0.12) * 520, 20 + Math.sin(ang - 0.12) * 520);
    ctx.lineTo(ox + Math.cos(ang + 0.12) * 520, 20 + Math.sin(ang + 0.12) * 520);
    ctx.closePath();
    ctx.fill();
  }
  drawSnowfall(ctx, seeded(22), t, 30);
  drawSnowGround(ctx, GROUND - 4, "#dfeeff");

  const cx = LCD_W / 2;
  const cy = 372;
  const rx = 190;
  const ry = 46;
  type Dancer = { depth: number; draw: () => void };
  const dancers: Dancer[] = [];
  const n = 4;
  for (let i = 0; i < n; i += 1) {
    const a = t / 750 + (i / n) * TAU;
    const x = cx + Math.cos(a) * rx;
    const y = cy + Math.sin(a) * ry;
    const depth = Math.sin(a); // <0 behind the tree
    const persp = 0.82 + (depth + 1) * 0.12;
    const hop = Math.abs(Math.sin(t / 140 + i)) * 12;
    const dir = Math.cos(a + 0.1) >= Math.cos(a) ? -1 : 1; // moving left?
    if (i % 2 === 0) {
      dancers.push({ depth, draw: () => drawHero(ctx, x, y - hop, face, t, { scale: 0.78 * persp, flip: dir < 0, rot: Math.sin(t / 140 + i) * 0.08 }) });
    } else {
      dancers.push({ depth, draw: () => drawBonusSanta(ctx, x, y - 66 * persp - hop, 0.95 * persp, dir < 0, t) });
    }
  }
  dancers.sort((p, q) => p.depth - q.depth);
  let treeDrawn = false;
  for (const d of dancers) {
    if (!treeDrawn && d.depth >= 0) {
      drawTree(ctx, cx, GROUND + 4, 1.05, t);
      treeDrawn = true;
    }
    d.draw();
  }
  if (!treeDrawn) drawTree(ctx, cx, GROUND + 4, 1.05, t);
  // gifts under the tree
  drawGift(ctx, cx - 70, GROUND + 2, 26, "#ff3b4a", 0);
  drawGift(ctx, cx + 66, GROUND + 4, 22, "#3db7ff", 0.1);
}

/** 300: snowball fight from snow forts. */
function sceneSnowFight(s: SceneCtx): void {
  const { ctx, t, face } = s;
  drawSnowfall(ctx, seeded(33), t, 45);
  drawSnowGround(ctx, GROUND - 10, "#eaf4ff");

  const hitAt = 2300;
  const hit = t >= hitAt;
  const santaJump = hit && t < hitAt + 600 ? Math.sin(((t - hitAt) / 600) * Math.PI) * 46 : 0;

  // hero peeking from left fort, Santa from right fort
  const heroDuck = Math.sin(t / 420) > 0.6 ? 14 : 0;
  drawHero(ctx, 150, GROUND + 10 + heroDuck, face, t, { scale: 0.9 });
  drawBonusSanta(ctx, 640, GROUND - 104, 1.2, true, t, { jump: santaJump, armsUp: hit && t < hitAt + 900 });

  // forts (in front of the characters' lower bodies)
  const fort = (x: number, flip: boolean) => {
    ctx.save();
    ctx.translate(x, GROUND + 12);
    ctx.scale(flip ? -1 : 1, 1);
    ctx.fillStyle = "#f4fbff";
    ctx.strokeStyle = "#b9d4ea";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-110, 30);
    ctx.lineTo(-100, -40);
    ctx.quadraticCurveTo(0, -70, 100, -40);
    ctx.lineTo(112, 30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "rgba(120,160,200,0.5)";
    for (let r = 0; r < 2; r += 1) {
      ctx.beginPath();
      ctx.moveTo(-104 + r * 4, -10 + r * 24);
      ctx.lineTo(106 - r * 4, -10 + r * 24);
      ctx.stroke();
    }
    for (let k = 0; k < 5; k += 1) {
      ctx.beginPath();
      ctx.moveTo(-80 + k * 40, -10);
      ctx.lineTo(-80 + k * 40, 14);
      ctx.stroke();
    }
    ctx.restore();
  };
  fort(150, false);
  fort(640, true);

  // snowballs in parabolic arcs, alternating throwers
  const period = 650;
  for (let k = 0; k < 4; k += 1) {
    const start = 300 + k * period;
    if (t < start) continue;
    const flight = 620;
    const p = (t - start) / flight;
    if (p > 1.25) continue;
    const fromHero = k % 2 === 0;
    const isHitBall = start + flight >= hitAt - 50 && start + flight <= hitAt + 50 && fromHero;
    if (p <= 1) {
      const x0 = fromHero ? 190 : 600;
      const x1 = fromHero ? 640 : 160;
      const y0 = GROUND - 120;
      const y1 = fromHero ? GROUND - 200 : GROUND - 110;
      const x = x0 + (x1 - x0) * p;
      const y = y0 + (y1 - y0) * p - Math.sin(p * Math.PI) * 130;
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#b9d4ea";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, isHitBall ? 12 : 9, 0, TAU);
      ctx.fill();
      ctx.stroke();
    } else if (!isHitBall) {
      // splat puff
      const q = (p - 1) / 0.25;
      const x1 = fromHero ? 640 : 160;
      ctx.globalAlpha = 1 - q;
      ctx.fillStyle = "#ffffff";
      for (let j = 0; j < 6; j += 1) {
        const a = (j / 6) * TAU;
        ctx.beginPath();
        ctx.arc(x1 + Math.cos(a) * q * 30, GROUND - 110 + Math.sin(a) * q * 30, 5, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  // snowball splat on Santa's hat
  if (hit) {
    const q = clamp01((t - hitAt) / 900);
    ctx.globalAlpha = 1 - q * 0.8;
    ctx.fillStyle = "#ffffff";
    for (let j = 0; j < 10; j += 1) {
      const a = -Math.PI + (j / 9) * Math.PI;
      const rr = 10 + q * 50;
      ctx.beginPath();
      ctx.arc(636 + Math.cos(a) * rr, GROUND - 218 - santaJump + Math.sin(a) * rr + q * q * 30, 6 - q * 2, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // snow stuck on the hat
    if (q < 1) {
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(628, GROUND - 212 - santaJump, 13, 0, TAU);
      ctx.arc(642, GROUND - 206 - santaJump, 9, 0, TAU);
      ctx.fill();
    }
    if (t < hitAt + 1100) {
      ctx.save();
      ctx.translate(560, GROUND - 230 - q * 20);
      ctx.rotate(-0.15);
      ctx.font = "900 30px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      ctx.lineWidth = 6;
      ctx.strokeStyle = "#1d3d66";
      ctx.strokeText(s.lang === "en" ? "OOPS!" : "ОЙ!", 0, 0);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(s.lang === "en" ? "OOPS!" : "ОЙ!", 0, 0);
      ctx.restore();
    }
  }

  // giant rolling snowball
  const rollStart = 3100;
  if (t > rollStart) {
    const rt = (t - rollStart) / 1000;
    const r = 34;
    const x = 250 + rt * 170;
    const y = GROUND + 12 - r + 22;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((x - 250) / r);
    ctx.fillStyle = "#f4fbff";
    ctx.strokeStyle = "#b9d4ea";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "rgba(120,160,200,0.6)";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.55, 0.3, 2.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r + 4, 0);
    ctx.lineTo(-r * 0.5, 6);
    ctx.stroke();
    ctx.restore();
    // snow trail puffs
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    for (let j = 0; j < 4; j += 1) {
      ctx.beginPath();
      ctx.arc(x - r - 10 - j * 16, GROUND + 26 - (j % 2) * 6, 5 - j, 0, TAU);
      ctx.fill();
    }
  }
}

/** 400: turbo sleigh with aurora, reindeer and parachute gifts. */
function sceneTurboSleigh(s: SceneCtx): void {
  const { ctx, t, face } = s;
  drawStars(ctx, seeded(44), 60, t, 0, 400);
  drawAurora(ctx, t, 110);
  // moon
  ctx.fillStyle = "#fff4c2";
  ctx.beginPath();
  ctx.arc(690, 150, 26, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#0d1530";
  ctx.beginPath();
  ctx.arc(680, 142, 22, 0, TAU);
  ctx.fill();

  const fly = easeOut(t / 900);
  const sx = -260 + fly * 560 + Math.max(0, t - 900) * 0.012;
  const sy = 300 + Math.sin(t / 260) * 16;

  // parachute gifts dropped behind
  for (let k = 0; k < 4; k += 1) {
    const drop = 1200 + k * 750;
    if (t < drop) continue;
    const dt = (t - drop) / 1000;
    const gx = sx - 70 - k * 6 - dt * 20;
    const gy = sy + 30 + dt * 70;
    if (gy > 470) continue;
    const sway = Math.sin(t / 250 + k) * 8;
    ctx.strokeStyle = "#eeeeee";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(gx + sway - 20, gy - 30);
    ctx.lineTo(gx + sway, gy);
    ctx.moveTo(gx + sway + 20, gy - 30);
    ctx.lineTo(gx + sway, gy);
    ctx.stroke();
    ctx.fillStyle = color(k + 1);
    ctx.beginPath();
    ctx.arc(gx + sway, gy - 30, 22, Math.PI, TAU);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(gx + sway, gy - 30, 22, Math.PI, Math.PI * 1.25);
    ctx.lineTo(gx + sway, gy - 30);
    ctx.fill();
    drawGift(ctx, gx + sway, gy + 12, 24, color(k + 3), 0);
  }

  ctx.save();
  ctx.translate(sx, sy);
  // reins
  ctx.strokeStyle = "#d8b070";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(50, -6);
  ctx.lineTo(150, -10);
  ctx.stroke();
  drawSleigh(ctx, 1, t);
  // riders inside: hero behind, Santa driving
  ctx.save();
  ctx.beginPath();
  ctx.rect(-120, -220, 200, 226);
  ctx.clip();
  drawHero(ctx, -26, sy * 0 - 8, face, t, { scale: 0.62 });
  ctx.restore();
  drawBonusSanta(ctx, 18, -50, 0.72, false, t);
  // sleigh front lip over riders
  ctx.fillStyle = "#c42d36";
  ctx.beginPath();
  ctx.moveTo(-50, -14);
  ctx.lineTo(44, -14);
  ctx.quadraticCurveTo(62, -12, 60, 4);
  ctx.lineTo(-50, 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#f2c230";
  ctx.fillRect(-50, -16, 96, 3);
  drawReindeer(ctx, 170, -8, 1, t);
  ctx.restore();

  // speed lines
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i += 1) {
    const lx = ((t * 0.6 + i * 140) % (LCD_W + 100)) ;
    const ly = 150 + i * 42;
    ctx.beginPath();
    ctx.moveTo(LCD_W - lx, ly);
    ctx.lineTo(LCD_W - lx + 50, ly);
    ctx.stroke();
  }
  drawSnowGround(ctx, 440, "#d6e6fb");
}

/** 500: disco. */
function sceneDisco(s: SceneCtx): void {
  const { ctx, t, face } = s;
  // dance floor
  const fy = 372;
  const cols = 12;
  const rows = 4;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const x0 = 20 + (c / cols) * (LCD_W - 40) - r * 0;
      const w = (LCD_W - 40) / cols;
      const y0 = fy + r * 22;
      const lit = (c + r + Math.floor(t / 220)) % 3 === 0;
      ctx.fillStyle = lit ? color(c + r) : (c + r) % 2 ? "#2a2140" : "#3a2d58";
      ctx.globalAlpha = lit ? 0.9 : 1;
      ctx.fillRect(x0, y0, w - 2, 20);
    }
  }
  ctx.globalAlpha = 1;

  // neon beams from top corners
  for (const [ox, dir] of [[30, 1], [LCD_W - 30, -1]] as Array<[number, number]>) {
    for (let b = 0; b < 3; b += 1) {
      const ang = Math.PI / 2 + dir * (0.25 + b * 0.22) + Math.sin(t / 500 + b + (dir > 0 ? 0 : 1.5)) * 0.3;
      ctx.fillStyle = color(b * 2 + (dir > 0 ? 0 : 1)) + "55";
      ctx.beginPath();
      ctx.moveTo(ox, 18);
      ctx.lineTo(ox + Math.cos(ang - 0.07) * 600, 18 + Math.sin(ang - 0.07) * 600);
      ctx.lineTo(ox + Math.cos(ang + 0.07) * 600, 18 + Math.sin(ang + 0.07) * 600);
      ctx.closePath();
      ctx.fill();
    }
  }

  const ballY = 110 + easeOut(t / 1000) * 50;
  drawDiscoBall(ctx, LCD_W / 2, ballY, 38, t);
  // sparkle dots from the ball
  for (let i = 0; i < 14; i += 1) {
    const a = (i / 14) * TAU + t / 1200;
    const rr = 90 + ((t / 8 + i * 30) % 220);
    ctx.fillStyle = color(i);
    ctx.globalAlpha = 0.7;
    ctx.fillRect(LCD_W / 2 + Math.cos(a) * rr - 3, ballY + Math.abs(Math.sin(a)) * rr * 0.8 - 3, 6, 6);
  }
  ctx.globalAlpha = 1;

  // funky dancers: side-step then moonwalk
  const beat = t / 230;
  const step = Math.sin(beat * Math.PI);
  const moon = (t % 3000) / 3000;
  const moonwalk = t > 2400 ? Math.sin(moon * Math.PI) * 40 : 0;
  const bounce = Math.abs(Math.sin(beat * Math.PI)) * 8;
  drawHero(ctx, 290 + step * 26 - moonwalk, GROUND + 18 - bounce, face, t, { scale: 0.95, glasses: true, rot: step * 0.08, flip: moonwalk > 5 });
  drawBonusSanta(ctx, 500 - step * 26 + moonwalk, GROUND - 48 - bounce, 1.15, true, t, { glasses: true, rot: -step * 0.08, armsUp: Math.sin(beat * Math.PI) > 0.3 });
  // music notes
  for (let i = 0; i < 5; i += 1) {
    const ny = 380 - ((t * 0.08 + i * 60) % 240);
    drawNote(ctx, 120 + i * 140 + Math.sin(t / 300 + i) * 12, ny, 1, color(i), Math.sin(t / 400 + i) * 0.3, i % 2 === 0);
  }
}

/** 600: gift avalanche and a wobbling tower on the hero's head. */
function sceneGiftAvalanche(s: SceneCtx): void {
  const { ctx, t, face } = s;
  drawSnowfall(ctx, seeded(66), t, 30);
  drawSnowGround(ctx, GROUND, "#e6f1ff");

  // raining gifts
  const rr = seeded(67);
  for (let i = 0; i < 16; i += 1) {
    const gx = 30 + rr() * (LCD_W - 60);
    const sp = 0.12 + rr() * 0.12;
    const gy = ((rr() * 500 + t * sp) % 520) - 40;
    if (gx > 250 && gx < 560 && gy > 150) continue; // keep the tower readable
    drawGift(ctx, gx, gy, 24 + rr() * 12, color(i), t / 500 + i);
  }

  const hx = 380;
  const feet = GROUND + 12;
  const wob = Math.sin(t / 170);
  drawHero(ctx, hx + wob * 4, feet, face, t, { scale: 0.9, rot: wob * 0.04 });

  // tower growing on the head: head top ≈ feet - 0.9*175
  const headTop = feet - 160;
  const count = Math.min(7, 1 + Math.floor(t / 520));
  let y = headTop;
  for (let i = 0; i < count; i += 1) {
    const size = 46 - i * 3;
    const sway = Math.sin(t / 170 - i * 0.55) * (3 + i * 3.2);
    const land = clamp01((t - i * 520) / 200);
    y -= size / 2;
    drawGift(ctx, hx + sway, y - (1 - land) * 60, size, color(i * 2 + 1), sway * 0.01 + Math.sin(t / 170 - i * 0.55) * 0.06);
    y -= size / 2;
  }
  // Santa tossing gifts from the right
  const toss = (t % 520) / 520;
  drawBonusSanta(ctx, 640, GROUND - 56, 1.1, true, t, { armsUp: toss < 0.3 });
  if (count < 7 || toss < 0.9) {
    const gx = 600 - toss * 190;
    const gy = GROUND - 130 - Math.sin(toss * Math.PI) * 150 + toss * (y - (GROUND - 130));
    drawGift(ctx, gx, gy, 30, color(count * 2 + 1), toss * 4);
  }
  // pile on the floor to the left
  drawGift(ctx, 150, GROUND + 4, 40, "#3dff78", 0);
  drawGift(ctx, 196, GROUND + 6, 34, "#ff9a32", 0.1);
  drawGift(ctx, 172, GROUND - 32, 32, "#d56bff", -0.08);
}

/** 700: snowman rock band on a concert stage. */
function sceneRockBand(s: SceneCtx): void {
  const { ctx, t, face, rand } = s;
  // stage lights
  for (let i = 0; i < 5; i += 1) {
    const ox = 90 + i * 150;
    const ang = Math.PI / 2 + Math.sin(t / 380 + i) * 0.6;
    ctx.fillStyle = color(i) + "4d";
    ctx.beginPath();
    ctx.moveTo(ox, 18);
    ctx.lineTo(ox + Math.cos(ang - 0.1) * 520, 18 + Math.sin(ang - 0.1) * 520);
    ctx.lineTo(ox + Math.cos(ang + 0.1) * 520, 18 + Math.sin(ang + 0.1) * 520);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#333";
    ctx.fillRect(ox - 10, 16, 20, 12);
  }
  // stage
  ctx.fillStyle = "#5a2d1a";
  ctx.fillRect(30, GROUND - 6, LCD_W - 60, 40);
  ctx.fillStyle = "#7a3f24";
  for (let x = 30; x < LCD_W - 30; x += 48) ctx.fillRect(x, GROUND - 6, 2, 40);
  ctx.fillStyle = "#f2c230";
  ctx.fillRect(30, GROUND - 8, LCD_W - 60, 4);

  // drum kit + snowman drummer (back)
  const dx = LCD_W / 2;
  ctx.fillStyle = "#c0202a";
  ctx.beginPath();
  ctx.ellipse(dx, GROUND - 30, 52, 30, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#f4f4f4";
  ctx.beginPath();
  ctx.ellipse(dx, GROUND - 52, 52, 12, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#ffe14d";
  ctx.font = "900 18px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("2027", dx, GROUND - 22);
  for (const cxo of [-70, 70]) {
    ctx.fillStyle = "#f2c230";
    ctx.beginPath();
    ctx.ellipse(dx + cxo, GROUND - 92, 30, 7, cxo < 0 ? -0.15 : 0.15, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#999";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(dx + cxo, GROUND - 88);
    ctx.lineTo(dx + cxo, GROUND - 10);
    ctx.stroke();
  }
  drawSnowman(ctx, dx, GROUND - 50, 0.95, t, true);

  // hero with electric guitar (left)
  const bob = Math.sin(t / 120) * 4;
  drawHero(ctx, 190, GROUND - 4 + bob, face, t, { scale: 0.92, rot: Math.sin(t / 240) * 0.06 });
  ctx.save();
  ctx.translate(200, GROUND - 62 + bob);
  ctx.rotate(-0.35 + Math.sin(t / 240) * 0.06);
  ctx.fillStyle = "#ff3bd0";
  ctx.beginPath();
  ctx.ellipse(-10, 0, 30, 22, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#1a1a1a";
  ctx.beginPath();
  ctx.arc(-6, 0, 8, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#f1d7a0";
  ctx.fillRect(14, -5, 70, 10);
  ctx.fillStyle = "#8a4b1f";
  ctx.fillRect(80, -8, 16, 16);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1;
  for (let k = -2; k <= 2; k += 2) {
    ctx.beginPath();
    ctx.moveTo(-20, k);
    ctx.lineTo(90, k);
    ctx.stroke();
  }
  // strumming hand motion lines
  ctx.strokeStyle = "#fff6b0";
  ctx.lineWidth = 2;
  const strum = Math.sin(t / 60) * 6;
  ctx.beginPath();
  ctx.moveTo(-4, -16 + strum);
  ctx.lineTo(-4, 16 + strum);
  ctx.stroke();
  ctx.restore();

  // Santa with saxophone (right)
  drawBonusSanta(ctx, 600, GROUND - 70 + bob, 1.1, true, t);
  ctx.save();
  ctx.translate(566, GROUND - 62 + bob);
  ctx.rotate(0.2);
  ctx.strokeStyle = "#f2c230";
  ctx.lineWidth = 11;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(10, -30);
  ctx.quadraticCurveTo(0, 10, -20, 30);
  ctx.quadraticCurveTo(-44, 50, -60, 26);
  ctx.quadraticCurveTo(-70, 8, -56, -2);
  ctx.stroke();
  ctx.fillStyle = "#d9a514";
  ctx.beginPath();
  ctx.ellipse(-58, -8, 14, 9, -0.6, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#7a5a00";
  for (let k = 0; k < 3; k += 1) {
    ctx.beginPath();
    ctx.arc(-8 + k * 2, -4 + k * 12, 3, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  // flying notes
  for (let i = 0; i < 12; i += 1) {
    const life = ((t / 1800) + i / 12) % 1;
    const nx = 80 + ((i * 97) % 640) + Math.sin(life * 8 + i) * 18;
    const ny = GROUND - 60 - life * 250;
    ctx.globalAlpha = 1 - life * 0.7;
    drawNote(ctx, nx, ny, 0.9 + (i % 3) * 0.2, color(i), Math.sin(life * 6 + i) * 0.4, i % 3 === 0);
  }
  ctx.globalAlpha = 1;
  // sparklers at stage edges
  for (const sx of [60, LCD_W - 60]) {
    ctx.strokeStyle = "#bbbbbb";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, GROUND - 6);
    ctx.lineTo(sx, GROUND - 50);
    ctx.stroke();
    drawSparkler(ctx, sx, GROUND - 52, t, rand);
  }
}

/** 800: firework rocket "2027" blasting upward. */
function sceneRocket(s: SceneCtx): void {
  const { ctx, t, face } = s;
  drawStars(ctx, seeded(88), 70, t, t * 0.25, 470);

  const launch = clamp01((t - 500) / 1200);
  const ry = 515 - easeOut(launch) * 95 + Math.sin(t / 200) * 6 * launch;
  const rx = LCD_W / 2 + Math.sin(t / 330) * 10 * launch;
  const shake = t < 500 ? 0 : Math.sin(t / 30) * 2 * (1 - launch * 0.5);

  // smoke clouds
  for (let i = 0; i < 14; i += 1) {
    const born = 500 + i * 180;
    if (t < born) continue;
    const age = (t - born) / 1000;
    const px = rx + Math.sin(i * 2.3) * 30 * age * 2 + ((t - born) * 0.0);
    const py = ry + 150 + age * 60;
    if (py > 490) continue;
    ctx.fillStyle = "rgba(220,225,240," + Math.max(0, 0.55 - age * 0.18).toFixed(3) + ")";
    ctx.beginPath();
    ctx.arc(px, py, 16 + age * 22, 0, TAU);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(rx + shake, ry);
  // flame
  if (t > 300) {
    const fl = 70 + Math.sin(t / 35) * 25;
    ctx.fillStyle = "#ff8a1f";
    ctx.beginPath();
    ctx.moveTo(-26, 110);
    ctx.lineTo(0, 110 + fl * 1.3);
    ctx.lineTo(26, 110);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#fff27a";
    ctx.beginPath();
    ctx.moveTo(-13, 110);
    ctx.lineTo(0, 110 + fl * 0.8);
    ctx.lineTo(13, 110);
    ctx.closePath();
    ctx.fill();
  }
  // fins
  ctx.fillStyle = "#2f9e44";
  ctx.beginPath();
  ctx.moveTo(-44, 40);
  ctx.lineTo(-80, 120);
  ctx.lineTo(-44, 112);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(44, 40);
  ctx.lineTo(80, 120);
  ctx.lineTo(44, 112);
  ctx.closePath();
  ctx.fill();
  // body
  ctx.fillStyle = "#e8ecf5";
  roundRect(ctx, -46, -110, 92, 226, 20);
  ctx.fill();
  ctx.fillStyle = "#c0202a";
  ctx.fillRect(-46, 70, 92, 22);
  ctx.fillRect(-46, -40, 92, 10);
  // nose cone
  ctx.fillStyle = "#c0202a";
  ctx.beginPath();
  ctx.moveTo(-46, -100);
  ctx.quadraticCurveTo(-30, -190, 0, -215);
  ctx.quadraticCurveTo(30, -190, 46, -100);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffe14d";
  ctx.beginPath();
  ctx.arc(0, -214, 7, 0, TAU);
  ctx.fill();
  // window
  ctx.fillStyle = "#3db7ff";
  ctx.beginPath();
  ctx.arc(0, -66, 17, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "#f2c230";
  ctx.lineWidth = 4;
  ctx.stroke();
  // label
  ctx.save();
  ctx.translate(0, 30);
  ctx.rotate(-Math.PI / 2);
  ctx.font = "900 40px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "#1d2a4a";
  ctx.fillText("2027", 0, 14);
  ctx.restore();
  ctx.restore();

  // riders on the nose cone, waving
  const wave = Math.sin(t / 120);
  drawHero(ctx, rx - 62 + shake, ry - 118, face, t, { scale: 0.62, rot: -0.25 + wave * 0.05 });
  drawBonusSanta(ctx, rx + 62 + shake, ry - 176, 0.78, false, t, { armsUp: true, rot: 0.25 });

  // sparks
  for (let i = 0; i < 18; i += 1) {
    const life = ((t / 500) + i / 18) % 1;
    const px = rx + Math.sin(i * 3.1) * (20 + life * 70);
    const py = ry + 130 + life * 160;
    ctx.fillStyle = i % 2 ? "#ffe14d" : "#ff9a32";
    ctx.globalAlpha = 1 - life;
    ctx.fillRect(px, py, 4, 4);
  }
  ctx.globalAlpha = 1;
}

/** 900: Kremlin-style clock striking midnight + fan of fireworks. */
function sceneMidnight(s: SceneCtx): void {
  const { ctx, t, face, rand } = s;
  drawStars(ctx, seeded(99), 40, t, 0, 300);
  // fireworks fan
  const strikes = t > 2000;
  const bursts = strikes ? 9 : 3;
  for (let i = 0; i < bursts; i += 1) {
    const a = -Math.PI + (i + 0.5) * (Math.PI / bursts);
    const rr = 250;
    const fx = LCD_W / 2 + Math.cos(a) * rr * 1.25;
    const fy = 300 + Math.sin(a) * rr * 0.75;
    const phase = ((t / (strikes ? 650 : 900)) + i * 0.23) % 1;
    drawFirework(ctx, fx, fy, phase, color(i), strikes ? 16 : 10, strikes ? 1.1 : 0.8);
  }

  // tower
  const cx = LCD_W / 2;
  ctx.fillStyle = "#8e2a2a";
  ctx.fillRect(cx - 95, 150, 190, 300);
  ctx.fillStyle = "#a3372f";
  for (let y = 160; y < 440; y += 26) ctx.fillRect(cx - 95, y, 190, 3);
  ctx.fillStyle = "#f1e3c0";
  ctx.fillRect(cx - 104, 142, 208, 12);
  // spire
  ctx.fillStyle = "#2f6b3a";
  ctx.beginPath();
  ctx.moveTo(cx - 80, 142);
  ctx.lineTo(cx, 104);
  ctx.lineTo(cx + 80, 142);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#f2c230";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx, 104);
  ctx.lineTo(cx, 118 - 14);
  ctx.stroke();
  // clock dial
  const cyk = 250;
  const R = 72;
  const pulse = strikes ? 1 + Math.abs(Math.sin(t / 120)) * 0.04 : 1;
  ctx.save();
  ctx.translate(cx, cyk);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = "#f2c230";
  ctx.beginPath();
  ctx.arc(0, 0, R + 8, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#1b2340";
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#f2c230";
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * TAU;
    ctx.save();
    ctx.rotate(a);
    ctx.fillRect(-2, -R + 6, 4, i % 3 === 0 ? 14 : 9);
    ctx.restore();
  }
  // hands: minute hand from ~11:55 to 12, hour hand likewise
  const p = easeOut((t - 300) / 1700);
  const minute = -Math.PI / 2 - (1 - p) * 0.55;
  const hour = -Math.PI / 2 + (1 - p) * 0.35;
  ctx.strokeStyle = "#ffe9a8";
  ctx.lineCap = "round";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(hour) * R * 0.55, Math.sin(hour) * R * 0.55);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(minute) * R * 0.82, Math.sin(minute) * R * 0.82);
  ctx.stroke();
  ctx.fillStyle = "#ffe9a8";
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, TAU);
  ctx.fill();
  ctx.restore();
  if (strikes && t < 3300) {
    ctx.save();
    ctx.font = "900 28px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#7a0d12";
    const k = Math.floor((t - 2000) / 220) % 2;
    ctx.globalAlpha = k ? 0.6 : 1;
    ctx.strokeText(s.lang === "en" ? "BONG! 12:00" : "БОМ! 12:00", cx, 372);
    ctx.fillStyle = "#ffe14d";
    ctx.fillText(s.lang === "en" ? "BONG! 12:00" : "БОМ! 12:00", cx, 372);
    ctx.restore();
  }
  drawSnowGround(ctx, 440, "#dbe9fb");

  // jumping hero & Santa with sparklers
  const jh = Math.abs(Math.sin(t / 170)) * (strikes ? 34 : 18);
  drawHero(ctx, 170, GROUND + 14 - jh, face, t, { scale: 0.9 });
  drawBonusSanta(ctx, 620, GROUND - 54 - Math.abs(Math.cos(t / 170)) * (strikes ? 30 : 16), 1.1, true, t, { armsUp: true });
  for (const [sx, sy] of [[232, GROUND - 120 - jh], [556, GROUND - 150 - Math.abs(Math.cos(t / 170)) * 20]] as Array<[number, number]>) {
    ctx.strokeStyle = "#c8c8c8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx + (sx < 400 ? -20 : 20), sy + 60);
    ctx.lineTo(sx, sy);
    ctx.stroke();
    drawSparkler(ctx, sx, sy, t, rand);
  }
}

/** 1000: legendary carnival. */
function sceneFinale(s: SceneCtx): void {
  const { ctx, t, face, milestone } = s;
  drawStars(ctx, seeded(100), 40, t, 0, 260);
  drawAurora(ctx, t, 105);
  drawConfetti(ctx, seeded(101), t, 40);
  for (let i = 0; i < 8; i += 1) {
    const fx = 70 + ((i * 131) % (LCD_W - 140));
    const fy = 130 + ((i * 53) % 120);
    const phase = ((t / 560) + i * 0.17) % 1;
    drawFirework(ctx, fx, fy, phase, color(i), 16, 0.9);
  }
  // flying sleigh
  const sx = ((t * 0.2) % (LCD_W + 360)) - 180;
  const sy = 150 + Math.sin(t / 260) * 12;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(0.7, 0.7);
  drawSleigh(ctx, 0.6, t);
  drawBonusSanta(ctx, -4, -50, 0.7, false, t);
  drawReindeer(ctx, 130, -6, 0.8, t);
  ctx.restore();

  drawDiscoBall(ctx, 110, 150 + easeOut(t / 900) * 20, 30, t);
  drawDiscoBall(ctx, LCD_W - 110, 150 + easeOut(t / 900) * 20, 30, t);

  // trophy
  const cx = LCD_W / 2;
  const bob = Math.sin(t / 300) * 5;
  ctx.save();
  ctx.translate(cx, 300 + bob);
  const glow = 0.35 + Math.abs(Math.sin(t / 250)) * 0.25;
  ctx.fillStyle = "rgba(255,225,77," + glow.toFixed(3) + ")";
  ctx.beginPath();
  ctx.arc(0, -10, 110, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#f2c230";
  ctx.strokeStyle = "#b8860b";
  ctx.lineWidth = 3;
  // handles
  ctx.lineWidth = 9;
  ctx.strokeStyle = "#f2c230";
  ctx.beginPath();
  ctx.arc(-62, -30, 26, Math.PI * 0.5, Math.PI * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(62, -30, 26, -Math.PI * 0.5, Math.PI * 0.5);
  ctx.stroke();
  ctx.fillStyle = "#f2c230";
  ctx.beginPath();
  ctx.moveTo(-58, -70);
  ctx.lineTo(58, -70);
  ctx.quadraticCurveTo(54, 0, 16, 16);
  ctx.lineTo(16, 40);
  ctx.lineTo(-16, 40);
  ctx.lineTo(-16, 16);
  ctx.quadraticCurveTo(-54, 0, -58, -70);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(-46, 40, 92, 14);
  ctx.fillStyle = "#c99a14";
  ctx.fillRect(-56, 54, 112, 12);
  ctx.fillStyle = "#7a4a00";
  ctx.font = "900 34px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(String(milestone), 0, -22);
  // shine
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.beginPath();
  ctx.ellipse(-30, -40, 7, 22, 0.3, 0, TAU);
  ctx.fill();
  ctx.restore();

  drawSnowGround(ctx, GROUND - 4, "#e3efff");
  // dancers: hero, snowman, Santa
  const hop = (ph: number) => Math.abs(Math.sin(t / 150 + ph)) * 18;
  drawHero(ctx, 230, GROUND + 10 - hop(0), face, t, { scale: 0.9, rot: Math.sin(t / 150) * 0.1 });
  drawSnowman(ctx, cx + 118, GROUND + 14 - hop(1) * 0.6, 1.0, t);
  drawBonusSanta(ctx, 560, GROUND - 56 - hop(2), 1.1, true, t, { armsUp: true });
  // notes
  for (let i = 0; i < 6; i += 1) {
    const ny = 420 - ((t * 0.07 + i * 50) % 200);
    drawNote(ctx, 70 + i * 130, ny, 0.9, color(i + 2), Math.sin(t / 300 + i) * 0.3, i % 2 === 0);
  }
}

const SCENES: Array<(s: SceneCtx) => void> = [
  sceneChampagne,
  sceneHorovod,
  sceneSnowFight,
  sceneTurboSleigh,
  sceneDisco,
  sceneGiftAvalanche,
  sceneRockBand,
  sceneRocket,
  sceneMidnight,
  sceneFinale,
];

export function drawBonusScene(
  ctx: CanvasRenderingContext2D,
  state: GameSnapshot,
  face: FaceDrawState,
  lang: Lang = "en",
): void {
  const milestone = state.bonusMilestone || 100;
  const themeIndex = bonusThemeIndex(milestone);
  const legendary = themeIndex === 9;
  const theme = BONUS_THEMES[Math.min(themeIndex, 8)]!;
  const t = state.bonusElapsed;
  const intro = Math.min(1, t / 350);

  ctx.save();
  // Festive backdrop, clipped to the LCD panel
  roundRect(ctx, 14, 14, LCD_W - 28, LCD_H - 28, 18);
  ctx.save();
  ctx.clip();
  ctx.globalAlpha = 0.92 * intro;
  ctx.fillStyle = legendary ? "#1c1038" : theme.sky;
  ctx.fillRect(0, 0, LCD_W, LCD_H);
  ctx.globalAlpha = 1;

  const scene = SCENES[themeIndex] ?? sceneChampagne;
  ctx.save();
  ctx.globalAlpha = intro;
  scene({ ctx, t, face, rand: seeded(milestone), milestone, lang });
  ctx.restore();

  // Title banner
  const pop = 0.8 + 0.2 * intro + Math.sin(t / 200) * 0.02;
  ctx.save();
  ctx.translate(LCD_W / 2, 76);
  ctx.scale(pop, pop);
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  const tr = STRINGS[lang];
  const themeTitle = tr.bonusThemes[themeIndex] ?? theme.title;
  const headline = legendary
    ? (milestone === 1000 ? tr.legendaryHeadline : String(milestone) + "! " + tr.legendaryHeadline.replace(/^\d+!\s*/, ""))
    : String(milestone) + "! " + themeTitle;
  let size = legendary ? 44 : 46;
  ctx.font = "900 " + size + "px 'Trebuchet MS', sans-serif";
  while (ctx.measureText(headline).width > LCD_W - 90 && size > 24) {
    size -= 2;
    ctx.font = "900 " + size + "px 'Trebuchet MS', sans-serif";
  }
  ctx.lineWidth = 8;
  ctx.strokeStyle = "#7a0d12";
  ctx.strokeText(headline, 0, 0);
  ctx.fillStyle = legendary ? "#ffe14d" : "#ffffff";
  ctx.fillText(headline, 0, 0);
  if (legendary) {
    ctx.font = "800 22px 'Trebuchet MS', sans-serif";
    ctx.lineWidth = 5;
    ctx.strokeText(tr.legendarySub, 0, 32);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(tr.legendarySub, 0, 32);
  }
  ctx.restore();

  // Bottom teaser
  ctx.save();
  ctx.textAlign = "center";
  ctx.font = "800 22px 'Trebuchet MS', sans-serif";
  ctx.lineWidth = 5;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(40,10,20,0.75)";
  ctx.strokeText(tr.nextSurprise(milestone + 100), LCD_W / 2, LCD_H - 34);
  ctx.fillStyle = "#ffe9a8";
  ctx.fillText(tr.nextSurprise(milestone + 100), LCD_W / 2, LCD_H - 34);
  if (t >= 1200) {
    ctx.font = "700 15px 'Trebuchet MS', sans-serif";
    ctx.globalAlpha = 0.6 + 0.4 * Math.abs(Math.sin(t / 300));
    ctx.fillStyle = "#ffffff";
    ctx.fillText(tr.pressAnyContinue, LCD_W / 2, LCD_H - 12);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  ctx.restore();
  ctx.restore();
}
