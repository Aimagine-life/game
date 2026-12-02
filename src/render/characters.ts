import { COLORS, OUTLINE_PX } from '../config';
import type { Hero } from '../entities/hero';
import type { Ally } from '../entities/allies';
import type { Stump } from '../entities/enemies';
import type { Cache } from '../entities/caches';
import { easeOutBack } from '../util';
import { groundEllipse, starPath } from './util';
import { ell, fs, rrect } from './draw';
import { BIOMES } from '../content/biomes';
import { WEAPONS } from '../arsenal';
import { WEAPON_ART, WEAPON_SCALE, drawTrim, drawTrimBack, weaponOutline } from './weapons';
import { drawGear, type GearPose } from './gadgets';

const OUT = COLORS.outline;
export const ALLY_LEVEL_COLORS = ['#7ee05a', '#5fd0ff', '#c77dff'];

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

  // Примочки (только в игре — рекламное демо не меняется): спина — до тела, талисман — после тела, голова — вместо каски.
  const pose: GearPose = { S, time, walk: h.walk, moving: h.moving, bob, face, dead: h.dead };
  if (__GAME__ && h.gear.back) drawGear(ctx, 'back', h.gear.back, pose);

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
  // талисман на шнурке: голова ниже по слою закроет концы шнурка — он «на шее»
  if (__GAME__ && h.gear.charm) drawGear(ctx, 'charm', h.gear.charm, pose);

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

  // каска; надетый головной убор рисуется вместо неё (золотая каска — тоже убор)
  if (!(__GAME__ && h.gear.head && drawGear(ctx, 'head', h.gear.head, pose))) {
    ctx.beginPath();
    ctx.arc(1.5, hy - 4, 13, Math.PI, 0);
    ctx.closePath();
    fs(ctx, '#f4c430');
    ctx.fillStyle = '#d9a21b';
    ctx.fillRect(0, hy - 16.5, 3.4, 12);
    rrect(ctx, -13, hy - 5.5, 31, 4.6, 2.2);
    fs(ctx, '#f4c430');
  }

  // щит из коры — настоящий щит в лапе (перк «Щит из коры»), появляется с отскоком
  if (h.shieldUp > 0 && !h.dead) drawBarkShield(ctx, -2, -15 + bob, easeOutBack(h.shieldUp), S, time);

  // оружие
  const ax = h.aimX * face;
  const ang = Math.max(-1.35, Math.min(1.35, Math.atan2(h.aimY, Math.max(0.0001, ax))));
  ctx.save();
  ctx.translate(4, -18 + bob);
  ctx.rotate(ang);
  ctx.translate(-h.recoil * 4, 0);
  // рисунок — по облику; в игре станции на уровне рисунок не меняют, зато оружие заметно крупнеет с мощностью
  const look = h.look ?? h.level;
  const ws = (WEAPON_SCALE[look] ?? 1) * (h.look === null ? 1 : 1 + 0.07 * h.level);
  ctx.scale(ws, ws);
  const art = WEAPON_ART[h.weapon];
  const len = art.len[look];
  const pen = (): void => {
    ctx.lineWidth = weaponOutline(S * ws);
    ctx.strokeStyle = OUT;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
  };
  pen();
  drawTrimBack(ctx, len, h.trim, time);
  ctx.save();
  art.draw(ctx, { tier: look, time, spin: h.spin, heat: Math.min(1, h.recoil) });
  ctx.restore();
  pen();
  drawTrim(ctx, len, h.trim, time);
  pen();
  // лапа — часть бобра, контур как у него
  ctx.lineWidth = OUTLINE_PX / (S * ws);
  ell(ctx, 0, 1, 4.2 / ws, 4.2 / ws);
  fs(ctx, '#a8693a');
  flash(ctx, len + 4, h.flashT / 0.05, WEAPONS[h.weapon].colors[h.level], 8 + h.level * 1.5);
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

/** Пень-бегун: общая анимация (удар, гибель, шаг) здесь, тело — облик пня из биома уровня (variant — номер биома). */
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
  BIOMES[st.variant].stump.draw(ctx, OUTLINE_PX / k, sw, -Math.abs(sw) * 1.5);
}

/**
 * Клад: пузатый горшок с золотом под тряпицей. Нарочно не сундук: сундук — цель уровня в конце тропы,
 * и два похожих предмета игрок путал бы. Закрытый зовёт лучами и искрами; открытый пуст, тряпица рядом.
 */
export function drawCache(ctx: CanvasRenderingContext2D, c: Cache, x: number, y: number, S0: number, dpr: number, time: number): void {
  // клад крупнее обычных предметов на тропе: его должно быть видно издалека
  const S = S0 * 1.5;
  ctx.setTransform(dpr * S, 0, 0, dpr * S, dpr * x, dpr * y);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const pen = (): void => {
    ctx.lineWidth = OUTLINE_PX / S;
    ctx.strokeStyle = OUT;
  };
  pen();
  const since = c.opened ? c.t - c.openT : -1;
  if (!c.opened) {
    // лучи за закрытым кладом
    ctx.save();
    ctx.translate(0, -18);
    ctx.rotate(time * 0.5);
    ctx.fillStyle = 'rgba(255,222,110,0.42)';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a - 0.13) * 46, Math.sin(a - 0.13) * 46);
      ctx.lineTo(Math.cos(a + 0.13) * 46, Math.sin(a + 0.13) * 46);
      ctx.closePath();
    }
    ctx.fill();
    ctx.restore();
  } else if (since < 1.1) {
    // столб света в момент открытия
    const k = since / 1.1;
    const w = 24 * (1 - k * 0.5);
    const g = ctx.createLinearGradient(0, -28, 0, -160);
    g.addColorStop(0, `rgba(255,236,150,${0.85 * (1 - k)})`);
    g.addColorStop(1, 'rgba(255,236,150,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-w / 2, -28);
    ctx.lineTo(-w, -160);
    ctx.lineTo(w, -160);
    ctx.lineTo(w / 2, -28);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(20,40,10,0.26)';
  groundEllipse(ctx, 0, 0, 20);
  ctx.fill();
  const hop = c.opened ? 0 : Math.max(0, Math.sin(time * 3.1)) ** 6 * 5;
  ctx.translate(0, -hop);
  // пузо горшка
  ctx.beginPath();
  ctx.moveTo(-9, -27);
  ctx.bezierCurveTo(-26, -22, -24, -1, -10, -1);
  ctx.lineTo(10, -1);
  ctx.bezierCurveTo(24, -1, 26, -22, 9, -27);
  ctx.closePath();
  fs(ctx, '#c8703c');
  // узор по пузу и блик
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#f0c060';
  ctx.beginPath();
  for (let i = -3; i <= 3; i++) {
    ctx.moveTo(i * 5 - 2.5, -11);
    ctx.lineTo(i * 5, -15);
    ctx.lineTo(i * 5 + 2.5, -11);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ell(ctx, -12, -17, 3.2, 6);
  ctx.fill();
  pen();
  // горло и венчик
  rrect(ctx, -10, -32, 20, 6, 2);
  fs(ctx, '#a85a2c');
  rrect(ctx, -12.5, -35, 25, 5, 2.2);
  fs(ctx, '#d98a52');
  if (c.opened) {
    // пустое нутро, тряпица валяется рядом
    ell(ctx, 0, -33, 9.5, 2.6);
    ctx.fillStyle = '#3a2210';
    ctx.fill();
    if (since < 1.6) {
      ctx.globalAlpha *= 1 - since / 1.6;
      ell(ctx, 0, -34, 15, 7);
      ctx.fillStyle = '#fff6c2';
      ctx.fill();
      ctx.globalAlpha /= 1 - since / 1.6;
    }
    ctx.beginPath();
    ctx.moveTo(18, -3);
    ctx.quadraticCurveTo(24, -10, 31, -4);
    ctx.quadraticCurveTo(33, 0, 27, 1);
    ctx.lineTo(19, 1);
    ctx.closePath();
    fs(ctx, '#e8dcc0');
    return;
  }
  // тряпица на горле, перевязана верёвкой; из-под неё пробивается золото
  ctx.beginPath();
  ctx.moveTo(-14, -32);
  ctx.quadraticCurveTo(-13, -45, 0, -45);
  ctx.quadraticCurveTo(13, -45, 14, -32);
  ctx.quadraticCurveTo(7, -29, 0, -31);
  ctx.quadraticCurveTo(-7, -29, -14, -32);
  ctx.closePath();
  fs(ctx, '#e8dcc0');
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#8a6a3b';
  ctx.beginPath();
  ctx.moveTo(-12.5, -34);
  ctx.quadraticCurveTo(0, -31, 12.5, -34);
  ctx.stroke();
  pen();
  for (const [cx, cy] of [[-17, -31], [17, -30]]) {
    ell(ctx, cx, cy, 3.4, 2.4);
    fs(ctx, '#ffd23f');
  }
  // искры вокруг
  ctx.fillStyle = '#fff6c2';
  for (let i = 0; i < 4; i++) {
    const tw = Math.max(0, Math.sin(time * 3.4 + i * 1.9));
    const sx = [-27, 25, -15, 21][i];
    const sy = [-38, -42, -54, -14][i];
    const r = 5 * tw;
    if (r < 0.6) continue;
    ctx.beginPath();
    for (let j = 0; j < 8; j++) {
      const a = (j * Math.PI) / 4;
      const rr2 = j % 2 ? r * 0.3 : r;
      ctx.lineTo(sx + Math.cos(a) * rr2, sy + Math.sin(a) * rr2);
    }
    ctx.closePath();
    ctx.fill();
  }
}
