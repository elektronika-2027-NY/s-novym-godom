import { STRINGS, type Lang } from "../i18n";
import { FACE_PEACH, LCD_H, LCD_W, ORNAMENT_COLORS, STOCKING_TILT, paintCharacter, roundRect } from "./lcd";
import type { GameSnapshot } from "../game/types";
import type { FaceDrawState } from "./lcd";

// ---------------------------------------------------------------------------
// Bonus mini-scenes on every 100 points (and the legendary 1000 celebration).
// ---------------------------------------------------------------------------

export const BONUS_THEMES = [
  { title: "ФЕЙЕРВЕРК!", sky: "#1d2a4a" },
  { title: "ТАНЦЫ У ЁЛКИ!", sky: "#233a2c" },
  { title: "ПОДАРКИ С НЕБА!", sky: "#3a2340" },
  { title: "САНИ ДЕДА МОРОЗА!", sky: "#1b2f4f" },
  { title: "БЕНГАЛЬСКИЕ ОГНИ!", sky: "#3b2a1c" },
] as const;

function seeded(seed: number): () => number {
  let s = (seed * 9301 + 49297) % 233280;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function drawBonusSanta(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  flip: boolean,
  timeMs: number,
): void {
  ctx.save();
  ctx.translate(x, y + Math.sin(timeMs / 180) * 3);
  ctx.scale(flip ? -scale : scale, scale);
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
  // arms waving
  const wave = Math.sin(timeMs / 150) * 0.5;
  ctx.strokeStyle = "#d01828";
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-24, 16);
  ctx.lineTo(-40, 4 - wave * 14);
  ctx.moveTo(24, 16);
  ctx.lineTo(40, 4 + wave * 14);
  ctx.stroke();
  // head + beard
  ctx.fillStyle = FACE_PEACH;
  ctx.beginPath();
  ctx.ellipse(0, -8, 21, 19, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f6f6f6";
  ctx.beginPath();
  ctx.moveTo(-18, -6);
  ctx.quadraticCurveTo(0, 30, 18, -6);
  ctx.quadraticCurveTo(0, 4, -18, -6);
  ctx.fill();
  ctx.fillStyle = "#1a1a1a";
  ctx.beginPath();
  ctx.arc(-7, -11, 2.2, 0, Math.PI * 2);
  ctx.arc(7, -11, 2.2, 0, Math.PI * 2);
  ctx.fill();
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
  ctx.arc(24, -41, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawGift(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, rot: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.fillRect(-size / 2, -size / 2, size, size);
  ctx.fillStyle = "#ffe14d";
  ctx.fillRect(-size * 0.1, -size / 2, size * 0.2, size);
  ctx.fillRect(-size / 2, -size * 0.1, size, size * 0.2);
  ctx.restore();
}

function drawFirework(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, color: string, rays = 12): void {
  if (t <= 0 || t >= 1) return;
  const radius = 12 + t * 70;
  ctx.save();
  ctx.globalAlpha = 1 - t;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3;
  for (let i = 0; i < rays; i += 1) {
    const a = (i / rays) * Math.PI * 2;
    const x2 = x + Math.cos(a) * radius;
    const y2 = y + Math.sin(a) * radius + t * t * 20;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * radius * 0.55, y + Math.sin(a) * radius * 0.55);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x2, y2, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawBonusScene(
  ctx: CanvasRenderingContext2D,
  state: GameSnapshot,
  face: FaceDrawState,
  lang: Lang = "ru",
): void {
  const milestone = state.bonusMilestone || 100;
  const legendary = milestone === 1000;
  const themeIndex = (Math.floor(milestone / 100) - 1) % BONUS_THEMES.length;
  const theme = BONUS_THEMES[themeIndex]!;
  const energy = Math.min(2.2, 1 + Math.floor(milestone / 100) * 0.12) * (legendary ? 1.4 : 1);
  const t = state.bonusElapsed;
  const rand = seeded(milestone);
  const intro = Math.min(1, t / 350);

  ctx.save();
  // Festive backdrop
  ctx.globalAlpha = 0.9 * intro;
  ctx.fillStyle = legendary ? "#2a1840" : theme.sky;
  roundRect(ctx, 14, 14, LCD_W - 28, LCD_H - 28, 18);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Snow / confetti
  const flakes = Math.round(40 * energy);
  for (let i = 0; i < flakes; i += 1) {
    const sx = rand() * LCD_W;
    const speed = 0.04 + rand() * 0.08;
    const sy = ((rand() * LCD_H + t * speed) % (LCD_H - 40)) + 20;
    const confetti = i % 3 !== 0;
    ctx.fillStyle = confetti ? ORNAMENT_COLORS[i % ORNAMENT_COLORS.length]! : "#ffffff";
    ctx.globalAlpha = 0.85;
    if (confetti) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(t / 300 + i);
      ctx.fillRect(-3, -5, 6, 10);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // Fireworks (more with energy / legendary)
  const bursts = Math.round((legendary ? 9 : 3) * energy);
  for (let i = 0; i < bursts; i += 1) {
    const fx = 80 + rand() * (LCD_W - 160);
    const fy = 60 + rand() * 170;
    const phase = ((t / (legendary ? 520 : 760)) + rand()) % 1;
    drawFirework(ctx, fx, fy, phase, ORNAMENT_COLORS[(i + themeIndex) % ORNAMENT_COLORS.length]!, legendary ? 16 : 12);
  }

  const ground = 420;
  const dance = Math.sin(t / 140) ;

  if (legendary || themeIndex === 3) {
    // Flying sleigh across the sky
    const sx = ((t * (legendary ? 0.22 : 0.16)) % (LCD_W + 260)) - 130;
    const sy = 120 + Math.sin(t / 260) * 14;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.fillStyle = "#8a4b1f";
    roundRect(ctx, -46, -10, 92, 26, 8);
    ctx.fill();
    ctx.fillStyle = "#f2c230";
    ctx.fillRect(-46, 16, 92, 4);
    ctx.fillRect(-40, 20, 6, 10);
    ctx.fillRect(34, 20, 6, 10);
    drawBonusSanta(ctx, 0, -34, 0.55, false, t);
    ctx.strokeStyle = "#d8b070";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(46, 0);
    ctx.lineTo(110, -8);
    ctx.stroke();
    for (let d = 0; d < 2; d += 1) {
      const dx = 118 + d * 44;
      ctx.fillStyle = "#a0703c";
      ctx.beginPath();
      ctx.ellipse(dx, -6 + Math.sin(t / 120 + d) * 3, 18, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#d01828";
      ctx.beginPath();
      ctx.arc(dx + 14, -16, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  if (themeIndex === 2 || legendary) {
    // Gifts falling from the sky
    for (let i = 0; i < 7; i += 1) {
      const gx = 70 + rand() * (LCD_W - 140);
      const gy = ((rand() * 300 + t * (0.08 + rand() * 0.06)) % 330) + 30;
      drawGift(ctx, gx, gy, 26 + rand() * 12, ORNAMENT_COLORS[i % ORNAMENT_COLORS.length]!, Math.sin(t / 400 + i) * 0.5);
    }
  }

  if (themeIndex === 4 || legendary) {
    // Sparklers in hands area
    for (const sx of [250, 540]) {
      ctx.save();
      ctx.strokeStyle = "#c8c8c8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, ground - 40);
      ctx.lineTo(sx + 10, ground - 120);
      ctx.stroke();
      for (let k = 0; k < 14; k += 1) {
        const a = rand() * Math.PI * 2;
        const rr = 6 + rand() * 22;
        ctx.fillStyle = k % 2 ? "#fff6b0" : "#ffd24a";
        ctx.globalAlpha = 0.5 + rand() * 0.5;
        ctx.beginPath();
        ctx.arc(sx + 10 + Math.cos(a) * rr, ground - 120 + Math.sin(a) * rr, 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  // Ground line
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.fillRect(40, ground + 44, LCD_W - 80, 3);

  // Our hero (custom photo + plush Santa hat) dancing on the left
  const hop = Math.abs(Math.sin(t / 170)) * (10 + 6 * energy);
  ctx.save();
  ctx.translate(300 + dance * 10, ground - hop);
  ctx.scale(1.25, 1.25);
  ctx.rotate(dance * 0.08);
  paintCharacter(ctx, { stockX: -96, stockY: -28, tilt: STOCKING_TILT }, face, t, false, false);
  ctx.restore();

  // South Park Santa dancing on the right
  drawBonusSanta(ctx, 490 - dance * 10, ground - 70 - Math.abs(Math.cos(t / 170)) * (8 + 5 * energy), 1.35, true, t);

  // Title banner
  const pop = 0.8 + 0.2 * intro + Math.sin(t / 200) * 0.02;
  ctx.save();
  ctx.translate(LCD_W / 2, 78);
  ctx.scale(pop, pop);
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  const tr = STRINGS[lang];
  const themeTitle = tr.bonusThemes[themeIndex] ?? theme.title;
  const headline = legendary ? tr.legendaryHeadline : String(milestone) + "! " + themeTitle;
  ctx.font = "900 " + (legendary ? 46 : 50) + "px 'Trebuchet MS', sans-serif";
  ctx.lineWidth = 8;
  ctx.strokeStyle = "#7a0d12";
  ctx.strokeText(headline, 0, 0);
  ctx.fillStyle = legendary ? "#ffe14d" : "#ffffff";
  ctx.fillText(headline, 0, 0);
  if (legendary) {
    ctx.font = "800 24px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(tr.legendarySub, 0, 36);
  }
  ctx.restore();

  // Bottom teaser
  ctx.save();
  ctx.textAlign = "center";
  ctx.font = "800 22px 'Trebuchet MS', sans-serif";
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
}
