import { CFG, COLORS, OUTLINE_PX } from '../config';
import type { Hero } from '../entities/hero';
import type { Ally } from '../entities/allies';
import type { Stump } from '../entities/enemies';
import type { Cache } from '../entities/caches';
import { easeOutBack } from '../util';
import { groundEllipse, starPath } from './util';

const OUT = COLORS.outline;
export const ALLY_LEVEL_COLORS = ['#7ee05a', '#5fd0ff', '#c77dff'];

function fs(ctx: CanvasRenderingContext2D, fill: string): void {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.stroke();
}

function ell(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
}

function rrect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Дульная вспышка. */
function flash(ctx: CanvasRenderingContext2D, x: number, k: number, color: string, size: number): void {
  if (k <= 0) return;
  ctx.globalAlpha = Math.min(1, k);
  starPath(ctx, x, 0, size, size * 0.42, 7, k * 3);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** Длина оружия до дула (юниты) и масштаб в лапах: каждое следующее крупнее. */
export const WEAPON_LEN = [17, 24, 30, 34];
export const WEAPON_SCALE = [1, 1.08, 1.18, 1.3];

/** Оружие героя по уровню; ось ствола — +x, начало — рукоять. Возвращает длину до дула. */
export function weaponArt(ctx: CanvasRenderingContext2D, level: number, spin: number, time: number): number {
  const glow = 0.6 + 0.4 * Math.sin(time * 6);
  switch (level) {
    case 0: {
      // Пистолет
      rrect(ctx, -2, 1, 4.5, 7.5, 1.5);
      fs(ctx, '#6b4426');
      rrect(ctx, -3, -4.2, 15, 6.6, 2);
      fs(ctx, '#8a93a6');
      rrect(ctx, 11, -3.4, 6, 4.4, 1);
      fs(ctx, '#5b6273');
      return 17;
    }
    case 1: {
      // Спарка: два ствола, прицел, голубая подсветка
      rrect(ctx, 3, 3, 4.5, 8, 1);
      fs(ctx, '#2f3f5c');
      rrect(ctx, 15, -4.6, 9, 3, 1);
      fs(ctx, '#9aa3b5');
      rrect(ctx, 15, 0.8, 9, 3, 1);
      fs(ctx, '#9aa3b5');
      rrect(ctx, -6, -5.5, 22, 10, 3);
      fs(ctx, '#2f3f5c');
      rrect(ctx, 2, -9, 7, 3.6, 1.2);
      fs(ctx, '#5b6273');
      ctx.fillStyle = '#5fd0ff';
      ctx.fillRect(-3, -3.6, 16, 2.6);
      ctx.globalAlpha *= glow;
      ctx.fillStyle = '#bff0ff';
      ctx.fillRect(-1, -3.1, 6, 1.6);
      ctx.globalAlpha /= glow;
      return 24;
    }
    case 2: {
      // Бластер: энергоячейка, рёбра охлаждения, светящееся сопло
      ctx.beginPath();
      ctx.moveTo(-6, -5);
      ctx.lineTo(-12, -9);
      ctx.lineTo(-9, -1);
      ctx.closePath();
      fs(ctx, '#d96f12');
      rrect(ctx, 4, 3.5, 7, 7, 1.5);
      fs(ctx, '#ffd23f');
      rrect(ctx, 19, -4.5, 11, 9, 2.5);
      fs(ctx, '#5a3a20');
      rrect(ctx, -7, -6.5, 28, 12, 5);
      fs(ctx, '#ff9a2e');
      ctx.fillStyle = '#d96f12';
      for (const x of [8, 11, 14]) ctx.fillRect(x, -5.5, 1.6, 10);
      rrect(ctx, 1, -11.5, 12, 5, 2);
      fs(ctx, '#3b2a1a');
      ell(ctx, -1, 0, 3.4, 3.4);
      ctx.fillStyle = `rgba(255,236,120,${0.6 + 0.4 * glow})`;
      ctx.fill();
      ell(ctx, 30, 0, 2.6, 3.8);
      ctx.fillStyle = '#fff3a0';
      ctx.fill();
      return 30;
    }
    default: {
      // Миниган: три вращающихся ствола, лента патронов, золотые кольца
      const ys = [0, 1, 2].map((k) => ({ y: Math.sin(spin + k * 2.094) * 3.4 - 1.3, z: Math.cos(spin + k * 2.094) }));
      ys.sort((a, b) => a.z - b.z);
      for (const b of ys) {
        rrect(ctx, 16, b.y, 17, 2.6, 1);
        fs(ctx, b.z > 0 ? '#c4cad6' : '#8a93a6');
      }
      rrect(ctx, 22, -6.2, 3, 12.4, 1);
      fs(ctx, '#f2b632');
      rrect(ctx, 29, -6, 3.4, 12, 1);
      fs(ctx, '#5b6273');
      // лента патронов
      const lw0 = ctx.lineWidth;
      ctx.beginPath();
      ctx.moveTo(-6, 6);
      ctx.quadraticCurveTo(-2, 16, 8, 9);
      ctx.lineWidth = 3.4;
      ctx.strokeStyle = '#8a6a2a';
      ctx.stroke();
      ctx.fillStyle = '#f2b632';
      for (let i = 0; i < 4; i++) {
        const t = i / 3;
        const x = -6 + (8 + 6) * t;
        const y = 6 + Math.sin(t * Math.PI) * 6.5;
        ctx.fillRect(x - 1, y - 2, 2, 4);
      }
      ctx.strokeStyle = OUT;
      ctx.lineWidth = lw0;
      ell(ctx, -3, 3, 7.5, 7.5);
      fs(ctx, '#8b1d3a');
      rrect(ctx, -1, -6.5, 19, 13, 4);
      fs(ctx, '#ff2f6d');
      ctx.fillStyle = '#c21d4f';
      ctx.fillRect(1, 2, 15, 2.6);
      ell(ctx, 8, -1, 2.6, 2.6);
      ctx.fillStyle = `rgba(255,220,230,${0.5 + 0.5 * glow})`;
      ctx.fill();
      rrect(ctx, 4, -11, 9, 4.5, 2);
      fs(ctx, '#3b2a1a');
      return 34;
    }
  }
}

export function drawHero(ctx: CanvasRenderingContext2D, h: Hero, x: number, y: number, S: number, dpr: number, time: number): void {
  const face = h.face;
  S *= 1.22;
  ctx.setTransform(dpr * S * face, 0, 0, dpr * S, dpr * x, dpr * y);
  ctx.lineWidth = OUTLINE_PX / S;
  ctx.strokeStyle = OUT;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const sw = Math.sin(h.walk);
  const bob = h.moving && !h.dead ? -Math.abs(sw) * 2.4 : h.dead ? 0 : Math.sin(time * 3) * 0.6;
  if (h.dead) {
    // упал навзничь
    const k = Math.min(1, h.deadT / 0.35);
    ctx.fillStyle = 'rgba(20,40,10,0.25)';
    groundEllipse(ctx, -8 * k, 0, 15 + 12 * k);
    ctx.fill();
    ctx.translate(-4 * k, -2 * k);
    ctx.rotate(-1.45 * k);
  }

  // тень
  if (!h.dead) {
    ctx.fillStyle = 'rgba(20,40,10,0.25)';
    groundEllipse(ctx, 0, 0, 15);
    ctx.fill();
  }

  // хвост-весло
  ctx.save();
  ctx.translate(-12, -8 + bob * 0.4);
  ctx.rotate(-0.45 + (h.moving ? sw * 0.12 : 0));
  rrect(ctx, -16, -5, 19, 10, 5);
  fs(ctx, '#6b4426');
  ctx.beginPath();
  ctx.moveTo(-12, -3);
  ctx.lineTo(-4, 3);
  ctx.moveTo(-6, -3);
  ctx.lineTo(-12, 3);
  ctx.lineWidth = 1.2 / S + 0.6;
  ctx.strokeStyle = '#4a2e18';
  ctx.stroke();
  ctx.restore();
  ctx.lineWidth = OUTLINE_PX / S;
  ctx.strokeStyle = OUT;

  // лапы
  const st = h.moving ? sw * 3.2 : 0;
  ell(ctx, -5 + st, -1.5, 5, 3.2);
  fs(ctx, '#5b3a22');
  ell(ctx, 6 - st, -1.5, 5, 3.2);
  fs(ctx, '#5b3a22');

  // тело
  ell(ctx, 0, -16 + bob, 13, 14);
  fs(ctx, '#a8693a');
  ell(ctx, 3.5, -14 + bob, 8, 9.5);
  ctx.fillStyle = '#f0d3a0';
  ctx.fill();

  // голова
  const hy = -34 + bob;
  ell(ctx, 2, hy, 12.5, 12);
  fs(ctx, '#a8693a');
  ell(ctx, 9.5, hy + 4, 6.6, 5);
  fs(ctx, '#f0d3a0');
  ell(ctx, 15, hy + 2, 2.9, 2.3);
  ctx.fillStyle = OUT;
  ctx.fill();
  rrect(ctx, 8.6, hy + 7.6, 4, 4.4, 1);
  fs(ctx, '#ffffff');
  ell(ctx, 7, hy - 3, 2.4, 2.6);
  ctx.fillStyle = '#1d140c';
  ctx.fill();
  ell(ctx, 7.8, hy - 3.9, 0.9, 0.9);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ell(ctx, 3.5, hy + 3.5, 2.6, 1.6);
  ctx.fillStyle = 'rgba(255,120,110,0.45)';
  ctx.fill();

  // каска
  ctx.beginPath();
  ctx.arc(1.5, hy - 4, 13, Math.PI, 0);
  ctx.closePath();
  fs(ctx, '#f4c430');
  ctx.fillStyle = '#d9a21b';
  ctx.fillRect(0, hy - 16.5, 3.4, 12);
  rrect(ctx, -13, hy - 5.5, 31, 4.6, 2.2);
  fs(ctx, '#f4c430');

  // щит из коры — настоящий щит в лапе (перк «Щит из коры»), появляется с отскоком
  if (h.shieldUp > 0 && !h.dead) drawBarkShield(ctx, -2, -15 + bob, easeOutBack(h.shieldUp), S, time);

  // оружие
  const ax = h.aimX * face;
  const ang = Math.max(-1.35, Math.min(1.35, Math.atan2(h.aimY, Math.max(0.0001, ax))));
  ctx.save();
  ctx.translate(4, -18 + bob);
  ctx.rotate(ang);
  ctx.translate(-h.recoil * 4, 0);
  const ws = WEAPON_SCALE[h.level] ?? 1;
  ctx.scale(ws, ws);
  ctx.lineWidth = OUTLINE_PX / (S * ws);
  const len = weaponArt(ctx, h.level, h.spin, time);
  ctx.lineWidth = OUTLINE_PX / (S * ws);
  ctx.strokeStyle = OUT;
  ell(ctx, 0, 1, 4.2 / ws, 4.2 / ws);
  fs(ctx, '#a8693a');
  flash(ctx, len + 4, h.flashT / 0.05, CFG.weapons[h.level].color, 8 + h.level * 1.5);
  ctx.restore();
}

/** Круглый щит-спил: кора по краю, годовые кольца, ремень. Стоит, а не лежит, — рисуется без наклона земли. */
function drawBarkShield(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, S: number, time: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  // защитное свечение — чтобы щит читался поверх такого же бурого бобра
  const glow = 0.55 + 0.25 * Math.sin(time * 5);
  ell(ctx, 0, 0, 14.5, 15.5);
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = `rgba(255,236,160,${glow})`;
  ctx.stroke();
  ctx.lineWidth = OUTLINE_PX / (S * Math.max(0.3, k));
  ctx.strokeStyle = OUT;
  ell(ctx, 0, 0, 12, 13);
  fs(ctx, '#5a3820');
  ell(ctx, 0.6, 0, 9.4, 10.4);
  ctx.fillStyle = '#f2d08c';
  ctx.fill();
  ctx.lineWidth = 1.1 / S + 0.5;
  ctx.strokeStyle = '#c4935a';
  for (const r of [6.8, 4]) {
    ell(ctx, 0.6, 0, r, r * 1.1);
    ctx.stroke();
  }
  ell(ctx, 0.6, 0, 1.6, 1.7);
  ctx.fillStyle = '#9a6a38';
  ctx.fill();
  // блик
  ell(ctx, -3.5, -6, 3, 1.8, -0.5);
  ctx.fillStyle = 'rgba(255,250,225,0.7)';
  ctx.fill();
  ctx.restore();
}

export function drawAlly(ctx: CanvasRenderingContext2D, a: Ally, x: number, y: number, S: number, dpr: number, time: number): void {
  const face = a.face;
  const pop = a.spawnT < 0.35 ? easeOutBack(a.spawnT / 0.35) : 1;
  const sc = S * 1.1 * pop;
  if (sc <= 0.01) return;
  ctx.setTransform(dpr * sc * face, 0, 0, dpr * sc, dpr * x, dpr * y);
  allyBody(ctx, a, sc, time, true);
}

/** Енот с базукой в текущей трансформации; sc — пикселей на юнит (для толщины контура). */
export function allyBody(ctx: CanvasRenderingContext2D, a: Ally, sc: number, time: number, shadow: boolean): void {
  const face = a.face;
  ctx.lineWidth = OUTLINE_PX / sc;
  ctx.strokeStyle = OUT;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const sw = Math.sin(a.walk);
  const bob = a.moving ? -Math.abs(sw) * 2.2 : Math.sin(time * 3 + a.level) * 0.6;
  const lc = ALLY_LEVEL_COLORS[(a.level - 1) % ALLY_LEVEL_COLORS.length];

  if (shadow) {
    ctx.fillStyle = 'rgba(20,40,10,0.25)';
    groundEllipse(ctx, 0, 0, 14);
    ctx.fill();
  }

  // полосатый хвост
  ctx.save();
  ctx.translate(-12, -12 + bob * 0.5);
  ctx.rotate(-0.7 + (a.moving ? sw * 0.15 : Math.sin(time * 2) * 0.06));
  ell(ctx, -9, 0, 12, 6);
  fs(ctx, '#8f939e');
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#3d3f47';
  ctx.fillRect(-15, -7, 4, 14);
  ctx.fillRect(-7, -7, 4, 14);
  ctx.restore();
  ell(ctx, -9, 0, 12, 6);
  ctx.stroke();
  ctx.restore();

  const st = a.moving ? sw * 3 : 0;
  ell(ctx, -5 + st, -1.5, 4.6, 3);
  fs(ctx, '#4a4c55');
  ell(ctx, 5.5 - st, -1.5, 4.6, 3);
  fs(ctx, '#4a4c55');

  ell(ctx, 0, -15 + bob, 12, 13);
  fs(ctx, '#8f939e');
  ell(ctx, 3.5, -13 + bob, 7, 8.5);
  ctx.fillStyle = '#dcdde3';
  ctx.fill();

  const hy = -31 + bob;
  // уши
  for (const ex of [-6, 8]) {
    ctx.beginPath();
    ctx.moveTo(ex - 5, hy - 6);
    ctx.lineTo(ex, hy - 15);
    ctx.lineTo(ex + 5, hy - 6);
    ctx.closePath();
    fs(ctx, '#8f939e');
  }
  ell(ctx, 2, hy, 11.5, 11);
  fs(ctx, '#8f939e');
  // повязка уровня
  ctx.beginPath();
  ctx.arc(2, hy + 2, 11.6, Math.PI * 1.12, Math.PI * 1.88);
  ctx.lineWidth = 3.6;
  ctx.strokeStyle = lc;
  ctx.stroke();
  ctx.lineWidth = OUTLINE_PX / sc;
  ctx.strokeStyle = OUT;
  // маска
  ell(ctx, 6.5, hy + 0.5, 8.6, 3.8, -0.05);
  ctx.fillStyle = '#3d3f47';
  ctx.fill();
  ell(ctx, 7.5, hy, 2, 2.1);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ell(ctx, 8, hy, 1, 1.1);
  ctx.fillStyle = '#111';
  ctx.fill();
  ell(ctx, 10, hy + 5, 5, 3.8);
  fs(ctx, '#dcdde3');
  ell(ctx, 14.5, hy + 3.6, 2.2, 1.9);
  ctx.fillStyle = OUT;
  ctx.fill();

  // базука на плече
  const ax = a.aimX * face;
  const ang = Math.max(-1.2, Math.min(1.2, Math.atan2(a.aimY, Math.max(0.0001, ax))));
  ctx.save();
  ctx.translate(1, -22 + bob);
  ctx.rotate(ang);
  ctx.translate(-a.recoil * 5, 0);
  rrect(ctx, -13, -5, 34, 10, 3.5);
  fs(ctx, '#5d7a3a');
  rrect(ctx, 13, -6, 5, 12, 1.5);
  fs(ctx, lc);
  rrect(ctx, -16, -6, 5, 12, 1.5);
  fs(ctx, '#3d3f47');
  rrect(ctx, 0, 4, 4, 6, 1);
  fs(ctx, '#3d3f47');
  ell(ctx, 3, 6, 4, 4);
  fs(ctx, '#8f939e');
  flash(ctx, 26, a.flashT / 0.06, '#ff7a3d', 9);
  ctx.restore();
}

/** Сундук. openK 0..1 — крышка поднимается. */
export function drawChest(ctx: CanvasRenderingContext2D, x: number, y: number, S: number, dpr: number, openK: number, time: number): void {
  ctx.setTransform(dpr * S, 0, 0, dpr * S, dpr * x, dpr * y);
  ctx.lineWidth = OUTLINE_PX / S;
  ctx.strokeStyle = OUT;
  ctx.lineJoin = 'round';

  if (openK > 0) {
    // лучи и свечение (вспышка — градиент допустим)
    ctx.save();
    ctx.translate(0, -34);
    ctx.rotate(time * 0.6);
    ctx.globalAlpha = 0.55 * Math.min(1, openK * 1.5);
    ctx.fillStyle = '#ffe680';
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 95, a, a + 0.16);
      ctx.closePath();
    }
    ctx.fill();
    ctx.restore();
    const gr = ctx.createRadialGradient(0, -34, 4, 0, -34, 70);
    gr.addColorStop(0, `rgba(255,236,140,${0.9 * Math.min(1, openK)})`);
    gr.addColorStop(1, 'rgba(255,200,60,0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(0, -34, 70, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  ctx.fillStyle = 'rgba(20,40,10,0.28)';
  groundEllipse(ctx, 0, 1, 30);
  ctx.fill();

  if (openK > 0) {
    // Откинутая назад крышка: видна её внутренняя сторона над корпусом.
    const lh = 30 * openK;
    ctx.beginPath();
    ctx.moveTo(-25, -29);
    ctx.lineTo(-28, -29 - lh);
    ctx.quadraticCurveTo(0, -29 - lh - 9 * openK, 28, -29 - lh);
    ctx.lineTo(25, -29);
    ctx.closePath();
    fs(ctx, '#7a4520');
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#5e3416';
    ctx.fillRect(-30, -29 - lh * 0.45, 60, 3);
    ctx.fillStyle = '#f2b632';
    ctx.fillRect(-21, -29 - lh - 12, 6, lh + 12);
    ctx.fillRect(15, -29 - lh - 12, 6, lh + 12);
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(-28, -29 - lh);
    ctx.quadraticCurveTo(0, -29 - lh - 9 * openK, 28, -29 - lh);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#f2b632';
    ctx.stroke();
    ctx.lineWidth = OUTLINE_PX / S;
    ctx.strokeStyle = OUT;
  }

  // корпус
  rrect(ctx, -25, -29, 50, 29, 4);
  fs(ctx, '#a0612d');
  ctx.strokeStyle = '#7a4520';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-23, -19);
  ctx.lineTo(23, -19);
  ctx.moveTo(-23, -9);
  ctx.lineTo(23, -9);
  ctx.stroke();
  ctx.lineWidth = OUTLINE_PX / S;
  ctx.strokeStyle = OUT;
  rrect(ctx, -20, -29, 6, 29, 1);
  fs(ctx, '#f2b632');
  rrect(ctx, 14, -29, 6, 29, 1);
  fs(ctx, '#f2b632');

  if (openK > 0) {
    // проём и горка монет
    rrect(ctx, -24, -33, 48, 7, 3);
    fs(ctx, '#3d2210');
    const coins: [number, number, number][] = [
      [-15, -32, 6],
      [15, -32, 6],
      [-7, -36, 6.5],
      [7, -36, 6.5],
      [0, -40, 7],
      [-10, -30, 5.5],
      [10, -30, 5.5],
      [0, -31, 6],
    ];
    for (const [cx, cy, r] of coins) {
      ell(ctx, cx, cy, r, r * 0.82);
      fs(ctx, '#ffcc33');
      ell(ctx, cx - r * 0.25, cy - r * 0.25, r * 0.3, r * 0.2);
      ctx.fillStyle = '#fff3b0';
      ctx.fill();
    }
    ctx.lineWidth = OUTLINE_PX / S;
    ctx.strokeStyle = OUT;
  } else {
    // закрытая крышка
    ctx.save();
    ctx.translate(0, -29);
    ctx.beginPath();
    ctx.moveTo(-26, 0);
    ctx.lineTo(-26, -10);
    ctx.quadraticCurveTo(0, -24, 26, -10);
    ctx.lineTo(26, 0);
    ctx.closePath();
    fs(ctx, '#b06a30');
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#f2b632';
    ctx.fillRect(-20, -30, 6, 32);
    ctx.fillRect(14, -30, 6, 32);
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(-26, 0);
    ctx.lineTo(-26, -10);
    ctx.quadraticCurveTo(0, -24, 26, -10);
    ctx.lineTo(26, 0);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  if (openK <= 0) {
    // замок
    rrect(ctx, -5.5, -35, 11, 12, 2.5);
    fs(ctx, '#f2b632');
    ctx.fillStyle = OUT;
    ell(ctx, 0, -30.5, 1.8, 1.8);
    ctx.fill();
    ctx.fillRect(-0.8, -30.5, 1.6, 4);
  }
}

/** Пень-бегун. */
export function drawStump(ctx: CanvasRenderingContext2D, st: Stump, x: number, y: number, S: number, dpr: number): void {
  let sx = 1;
  let sy = 1;
  if (st.hitT > 0) {
    const k = st.hitT / 0.18;
    const w = Math.sin((1 - k) * Math.PI * 2.2) * k * 0.15;
    sx += w;
    sy -= w;
  }
  if (st.state === 1) {
    const k = st.dieT / 0.2;
    sx *= k;
    sy *= k;
  }
  if (sx <= 0.01) return;
  const k = S * 1.15;
  ctx.setTransform(dpr * k * sx * st.face, 0, 0, dpr * k * sy, dpr * x, dpr * y);
  ctx.lineWidth = OUTLINE_PX / k;
  ctx.strokeStyle = OUT;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const sw = Math.sin(st.walk);
  ctx.fillStyle = 'rgba(20,40,10,0.25)';
  groundEllipse(ctx, 0, 0, 12);
  ctx.fill();
  if (st.variant === 1) {
    // грибочек-бегун: ножка с глазами и красная шляпка в крапинку
    rrect(ctx, -6 + sw * 2.5, -6, 4.5, 7, 2);
    fs(ctx, '#d8c8a8');
    rrect(ctx, 2 - sw * 2.5, -6, 4.5, 7, 2);
    fs(ctx, '#d8c8a8');
    const bob = -Math.abs(sw) * 1.5;
    rrect(ctx, -8, -24 + bob, 16, 20, 6);
    fs(ctx, '#f1e6cf');
    for (const ex of [-3.5, 3.5]) {
      ell(ctx, ex + 1.5, -15 + bob, 2.6, 3);
      fs(ctx, '#ffffff');
      ell(ctx, ex + 2.3, -14.5 + bob, 1.3, 1.5);
      ctx.fillStyle = '#111';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(-14, -22 + bob);
    ctx.bezierCurveTo(-14, -42 + bob, 14, -42 + bob, 14, -22 + bob);
    ctx.quadraticCurveTo(0, -19 + bob, -14, -22 + bob);
    ctx.closePath();
    fs(ctx, '#e8463a');
    ctx.fillStyle = '#fff8ee';
    for (const [x, y, r] of [
      [-6, -30, 2.4],
      [4, -34, 2.8],
      [8, -26, 1.8],
    ]) {
      ell(ctx, x, y + bob, r, r * 0.75);
      ctx.fill();
    }
    return;
  }
  // ножки
  rrect(ctx, -7 + sw * 2.5, -7, 5, 8, 2);
  fs(ctx, '#5b3a22');
  rrect(ctx, 2 - sw * 2.5, -7, 5, 8, 2);
  fs(ctx, '#5b3a22');
  const bob = -Math.abs(sw) * 1.5;
  // тело-пень
  rrect(ctx, -11, -30 + bob, 22, 25, 4);
  fs(ctx, '#a8743f');
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(3, -28 + bob, 7, 22);
  ell(ctx, 0, -30 + bob, 11, 4.4);
  fs(ctx, '#d8b07a');
  ctx.beginPath();
  ctx.ellipse(0, -30 + bob, 6, 2.3, 0, 0, Math.PI * 2);
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#a8743f';
  ctx.stroke();
  ctx.lineWidth = OUTLINE_PX / k;
  ctx.strokeStyle = OUT;
  // росток
  ctx.beginPath();
  ctx.moveTo(2, -33 + bob);
  ctx.quadraticCurveTo(4, -40 + bob, 9, -41 + bob);
  ctx.quadraticCurveTo(6, -36 + bob, 2, -33 + bob);
  fs(ctx, '#7ee05a');
  // глаза
  for (const ex of [-4.5, 4.5]) {
    ell(ctx, ex + 2, -19 + bob, 3.2, 3.6);
    fs(ctx, '#ffffff');
    ell(ctx, ex + 3, -18.5 + bob, 1.5, 1.7);
    ctx.fillStyle = '#111';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(-5, -25 + bob);
  ctx.lineTo(1, -22.5 + bob);
  ctx.moveTo(11, -25 + bob);
  ctx.lineTo(5, -22.5 + bob);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-1, -12 + bob);
  ctx.quadraticCurveTo(3, -14 + bob, 7, -12 + bob);
  ctx.stroke();
}

/** Тайник: ящик со светящимся «?». */
export function drawCache(ctx: CanvasRenderingContext2D, c: Cache, x: number, y: number, S: number, dpr: number, time: number): void {
  ctx.setTransform(dpr * S, 0, 0, dpr * S, dpr * x, dpr * y);
  ctx.lineWidth = OUTLINE_PX / S;
  ctx.strokeStyle = OUT;
  ctx.lineJoin = 'round';
  ctx.fillStyle = 'rgba(20,40,10,0.25)';
  groundEllipse(ctx, 0, 0, 17);
  ctx.fill();
  rrect(ctx, -15, -20, 30, 20, 3);
  fs(ctx, '#b8833f');
  ctx.strokeStyle = '#7a4f22';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-13, -13);
  ctx.lineTo(13, -13);
  ctx.moveTo(-13, -6);
  ctx.lineTo(13, -6);
  ctx.moveTo(-13, -18);
  ctx.lineTo(13, -2);
  ctx.stroke();
  ctx.lineWidth = OUTLINE_PX / S;
  ctx.strokeStyle = OUT;
  rrect(ctx, -15, -20, 30, 20, 3);
  ctx.stroke();
  if (c.opened) {
    rrect(ctx, -16, -24, 32, 5, 2);
    fs(ctx, '#7a4f22');
    return;
  }
  rrect(ctx, -16, -24, 32, 6, 2);
  fs(ctx, '#c99459');
  const bob = Math.sin(time * 3.2) * 3;
  const glow = 0.55 + Math.sin(time * 5) * 0.25;
  ctx.globalAlpha *= glow;
  ell(ctx, 0, -42 + bob, 12, 12);
  ctx.fillStyle = '#ffe680';
  ctx.fill();
  ctx.globalAlpha /= glow;
  ctx.font = `900 19px ${'"Trebuchet MS", system-ui, sans-serif'}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4;
  ctx.strokeText('?', 0, -41 + bob);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('?', 0, -41 + bob);
}
