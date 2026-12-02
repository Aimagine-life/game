// Окно-подсказка при первой встрече (пауза, картинка, описание, «Понятно») и кнопки мин.
import { COLORS, FONT } from '../config';
import type { Game } from '../state';
import { hasHp } from '../entities/hero';
import { infoView, type InfoKey } from '../onboard';
import { MINE_COLORS, MINE_KINDS, mineCap, type MineKind } from '../entities/mines';
import { K_BOOMER, K_SHOOTER, K_SLAMMER, K_SPAWNER } from '../entities/trees';
import type { Stump } from '../entities/enemies';
import type { Cache } from '../entities/caches';
import type { Hero } from '../entities/hero';
import { drawCache, drawHero, drawStump } from './characters';
import { drawPerkIcon } from './icons';
import type { Sprite, SpriteBank } from './sprites';
import { button, drawFlat, groundEllipse, plate, pressTint, starPath, text } from './util';
import type { Rect } from './hud';

// ---------- кнопки мин ----------

/** Одна кнопка мины: круг заполнения по краю, иконка, число готовых мин. */
export function drawMineButton(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  R: number,
  kind: MineKind,
  ready: number,
  frac: number,
  t: number,
  dpr: number,
): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const col = MINE_COLORS[kind];
  const r = R * (ready > 0 ? 1 + 0.06 * Math.max(0, Math.sin(t * 6)) : 1);
  const circle = (x: number, y: number, rr: number): void => {
    ctx.beginPath();
    ctx.arc(x, y, rr, 0, Math.PI * 2);
  };
  circle(cx, cy + 4, r);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fill();
  if (ready > 0) {
    circle(cx, cy, r + 8);
    ctx.globalAlpha = 0.3 + 0.15 * Math.sin(t * 6);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  circle(cx, cy, r);
  ctx.fillStyle = ready > 0 ? '#3d2f22' : 'rgba(30,22,14,0.82)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  pressTint(ctx, cx - r, cy - r, r * 2, r * 2, r);
  // дорожка и заполнение
  ctx.lineCap = 'round';
  circle(cx, cy, r - 6);
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.stroke();
  if (frac > 0.002) {
    ctx.beginPath();
    ctx.arc(cx, cy, r - 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, frac));
    ctx.strokeStyle = col;
    ctx.stroke();
  }
  if (ready > 0) drawPerkIcon(ctx, kind, cx, cy + 1, r * 1.2, dpr, t);
  else drawFlat(ctx, dpr, { x: cx - r, y: cy - r, w: r * 2, h: r * 2 }, 0.45, (c, ox, oy) => drawPerkIcon(c, kind, cx - ox, cy + 1 - oy, r * 1.2, dpr, t));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (ready > 0) {
    const bx = cx + r * 0.74;
    const by = cy - r * 0.74;
    circle(bx, by, 11);
    ctx.fillStyle = '#ffd23f';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    text(ctx, String(ready), bx, by + 1, 14, COLORS.outline, { stroke: null, maxW: 16 });
  }
}

/** Кнопки взятых мин в правом нижнем углу. */
export function drawMineButtons(ctx: CanvasRenderingContext2D, g: Game, mines: { r: Rect; kind: MineKind }[], W: number, H: number, dpr: number): void {
  mines.length = 0;
  if (!hasHp(g) || g.phase === 'menu' || g.phase === 'intro' || g.phase === 'won' || g.phase === 'lost' || g.hero.dead) return;
  const R = 33;
  MINE_KINDS.filter((k) => g.perks[k] > 0).forEach((k, i) => {
    const cx = W - 18 - R;
    const cy = H - 30 - R - i * (R * 2 + 20);
    const charge = g.mineCharge[k];
    const ready = Math.floor(charge + 1e-6);
    const frac = ready >= mineCap(g.perks[k]) ? 1 : charge - ready;
    drawMineButton(ctx, cx, cy, R, k, ready, frac, g.time, dpr);
    if (g.phase === 'play') mines.push({ r: { x: cx - R - 10, y: cy - R - 10, w: R * 2 + 20, h: R * 2 + 20 }, kind: k });
  });
}

// ---------- окно-подсказка ----------

function wrap(ctx: CanvasRenderingContext2D, s: string, maxW: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const w of s.split(' ')) {
    const tryL = line ? `${line} ${w}` : w;
    if (ctx.measureText(tryL).width > maxW && line) {
      out.push(line);
      line = w;
    } else line = tryL;
  }
  if (line) out.push(line);
  return out;
}

export function drawInfoCard(ctx: CanvasRenderingContext2D, g: Game, bank: SpriteBank, W: number, H: number, dpr: number): Rect | null {
  const inf = g.info;
  if (!inf) return null;
  const v = infoView(g.level, inf.key);
  const k = Math.min(1, inf.t / 0.25);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 0.6 * k;
  ctx.fillStyle = '#10180c';
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = k;

  const cw = Math.min(340, W - 32);
  const size = 17;
  ctx.font = `800 ${size}px ${FONT}`;
  const lines = wrap(ctx, v.text, cw - 44);
  const lh = 23;
  const picH = Math.min(150, Math.max(110, H * 0.2));
  const ch = 88 + picH + 18 + (lines.length - 1) * lh + 24 + 52 + 20;
  const x0 = W / 2 - cw / 2;
  const y0 = Math.max(8, H / 2 - ch / 2) + (1 - k) * (1 - k) * 36;

  ctx.beginPath();
  ctx.roundRect(x0, y0, cw, ch, 24);
  ctx.fillStyle = '#fff6e0';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();

  // ярлык и заголовок
  ctx.font = `900 13px ${FONT}`;
  const tag = v.tag.toUpperCase();
  const tw = ctx.measureText(tag).width + 26;
  plate(ctx, W / 2 - tw / 2, y0 + 14, tw, 26, 13, v.tagColor);
  text(ctx, tag, W / 2, y0 + 28, 13, '#ffffff', { stroke: null, maxW: tw - 12 });
  text(ctx, v.title, W / 2, y0 + 62, 26, COLORS.outline, { stroke: null, maxW: cw - 32 });

  // картинка
  const px = x0 + 16;
  const py = y0 + 82;
  const pw = cw - 32;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(px, py, pw, picH, 16);
  ctx.clip();
  drawPicture(ctx, g, bank, inf.key, px, py, pw, picH, dpr, g.time);
  ctx.restore();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = k;
  ctx.beginPath();
  ctx.roundRect(px, py, pw, picH, 16);
  ctx.lineWidth = 3;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();

  // описание
  let y = py + picH + 18 + 4;
  for (const l of lines) {
    text(ctx, l, W / 2, y, size, '#6b4a2b', { stroke: null, weight: 800, maxW: cw - 32 });
    y += lh;
  }
  // кнопка
  const bw = Math.min(220, cw - 60);
  const by = y0 + ch - 20 - 52;
  const ok = inf.t > 0.3;
  if (!ok) ctx.globalAlpha = k * 0.6;
  button(ctx, W / 2, by + 26, bw, 52, 'Понятно', '#58c25a', '#2f7a32', ok ? 1 + Math.sin(g.time * 5) * 0.025 : 1, 22);
  ctx.globalAlpha = 1;
  return ok ? { x: W / 2 - bw / 2, y: by, w: bw, h: 52 } : null;
}

// ---------- картинки ----------

function drawPicture(ctx: CanvasRenderingContext2D, g: Game, bank: SpriteBank, key: InfoKey, px: number, py: number, pw: number, ph: number, dpr: number, t: number): void {
  const set = (): void => ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  set();
  // враги, деревья и трава — из биома уровня
  const B = g.level.biome;
  const bi = B.index;
  const gr = ctx.createLinearGradient(0, py, 0, py + ph);
  gr.addColorStop(0, B.picture.top);
  gr.addColorStop(1, B.picture.bottom);
  ctx.fillStyle = gr;
  ctx.fillRect(px, py, pw, ph);
  ctx.fillStyle = B.picture.dots;
  for (let i = 0; i < 9; i++) {
    const x = px + ((i * 53) % pw);
    const y = py + 18 + ((i * 37) % (ph - 30));
    ctx.beginPath();
    ctx.ellipse(x, y, 7, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const gy = py + ph - 20; // линия «земли» для ног
  const X = (f: number): number => px + pw * f;
  const spr = (sp: Sprite | undefined, x: number, y: number, s: number): void => {
    if (!sp) return;
    set();
    ctx.drawImage(sp.c, x - sp.ax * s, y - sp.ay * s, sp.w * s, sp.h * s);
  };
  const enemy = (kind: number): Sprite | undefined => bank.enemy[kind]?.[bi];
  const tree = (species: number): Sprite | undefined => bank.trees[species]?.[0];
  const [ta, tb] = B.pictureSpecies;
  const mark = (x: number, y: number, r: number, col: string): void => {
    set();
    const pulse = 1 + 0.06 * Math.sin(t * 7);
    groundEllipse(ctx, x, y, r * pulse);
    ctx.fillStyle = col === 'red' ? 'rgba(255,59,48,0.28)' : 'rgba(255,140,40,0.3)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = col === 'red' ? '#ff3b30' : '#ff8a28';
    ctx.stroke();
    groundEllipse(ctx, x, y, r * 0.55);
    ctx.lineWidth = 2;
    ctx.stroke();
  };
  const beaver = (x: number, y: number, face: number, s = 1.15): void => {
    const h: Hero = { ...g.hero, face, moving: true, walk: t * 12, dead: false, hurtT: 0, flashT: 0, inv: 0, recoil: 0, aimX: face, aimY: 0 };
    drawHero(ctx, h, x, y, s, dpr, t);
    set();
  };
  const arrow = (x0: number, y0: number, x1: number, y1: number): void => {
    set();
    const a = Math.atan2(y1 - y0, x1 - x0);
    const wob = Math.sin(t * 6) * 3;
    const ex = x1 + Math.cos(a) * wob;
    const ey = y1 + Math.sin(a) * wob;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const [w, c] of [
      [9, COLORS.outline],
      [5, '#ffffff'],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(ex, ey);
      ctx.moveTo(ex - Math.cos(a - 0.6) * 12, ey - Math.sin(a - 0.6) * 12);
      ctx.lineTo(ex, ey);
      ctx.lineTo(ex - Math.cos(a + 0.6) * 12, ey - Math.sin(a + 0.6) * 12);
      ctx.lineWidth = w;
      ctx.strokeStyle = c;
      ctx.stroke();
    }
  };
  const ts = Math.min(1, ph / 140); // масштаб деревьев

  if (key === 'shooter') {
    const tx = X(0.24);
    const mx = X(0.66);
    mark(mx, gy - 2, 30, 'red');
    set();
    ctx.save();
    ctx.setLineDash([7, 7]);
    ctx.lineDashOffset = -t * 30;
    ctx.beginPath();
    ctx.moveTo(tx + 8, gy - 96 * ts);
    ctx.quadraticCurveTo((tx + mx) / 2, gy - 150 * ts, mx, gy - 6);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ff3b30';
    ctx.stroke();
    ctx.restore();
    spr(enemy(K_SHOOTER), tx, gy, ts);
    beaver(X(0.86), gy - 2, 1);
    arrow(X(0.7), gy - 52, X(0.8), gy - 52);
  } else if (key === 'slammer') {
    const tx = X(0.4);
    mark(tx, gy - 4, 68, 'red');
    set();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#7a1e18';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      ctx.beginPath();
      ctx.moveTo(tx + Math.cos(a) * 18, gy - 4 + Math.sin(a) * 10);
      ctx.lineTo(tx + Math.cos(a + 0.15) * 38, gy - 4 + Math.sin(a + 0.15) * 22);
      ctx.lineTo(tx + Math.cos(a - 0.05) * 56, gy - 4 + Math.sin(a - 0.05) * 32);
      ctx.stroke();
    }
    const shake = Math.sin(t * 70) * 1.5;
    spr(enemy(K_SLAMMER), tx + shake, gy - 4, ts);
    beaver(X(0.88), gy - 2, 1);
    arrow(X(0.66), gy - 50, X(0.78), gy - 50);
  } else if (key === 'spawner') {
    spr(enemy(K_SPAWNER), X(0.2), gy - 2, ts);
    for (const [f, o] of [
      [0.47, 0],
      [0.62, 1.7],
    ]) {
      const run = ((t * 0.12 + o * 0.05) % 0.08) * pw;
      const st = { hitT: 0, state: 0, dieT: 0, walk: t * 14 + o, face: 1, variant: bi } as unknown as Stump;
      drawStump(ctx, st, X(f) + run, gy - 2, 1.25, dpr);
    }
    set();
    beaver(X(0.88), gy - 2, -1);
  } else if (key === 'boomer') {
    const bx = X(0.5);
    mark(bx, gy - 4, 64, 'orange');
    spr(tree(ta), X(0.16), gy - 6, ts * 0.85);
    spr(tree(tb), X(0.84), gy - 6, ts * 0.85);
    const sw = 1 + 0.12 * Math.abs(Math.sin(t * 4));
    spr(enemy(K_BOOMER), bx, gy - 4, ts * sw);
  } else if (key === 'wall') {
    const front = (y: number): number => X(0.34) + Math.sin(y * 0.09 + t * 2.1) * 7 + Math.sin(y * 0.21 - t * 3.3) * 4;
    set();
    const path = (dx: number): void => {
      ctx.beginPath();
      ctx.moveTo(px - 20, py - 10);
      for (let y = py - 10; y <= py + ph + 10; y += 8) ctx.lineTo(front(y) + dx, y);
      ctx.lineTo(px - 20, py + ph + 10);
      ctx.closePath();
    };
    path(0);
    ctx.fillStyle = '#3a2346';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    path(-12);
    ctx.lineWidth = 12;
    ctx.strokeStyle = '#563268';
    ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const y = py + 20 + i * ((ph - 30) / 4);
      const x = front(y) - 26 - (i % 2) * 30;
      const blink = Math.sin(t * 1.7 + i * 2.3) > 0.93 ? 0.2 : 1;
      ctx.beginPath();
      ctx.ellipse(x, y, 4.5 * blink + 0.5, 6, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd23f';
      ctx.fill();
    }
    for (let y = py + 24; y < py + ph; y += 26) {
      const x = front(y);
      const sway = Math.sin(t * 2.6 + y) * 7;
      ctx.beginPath();
      ctx.moveTo(x - 4, y + 6);
      ctx.quadraticCurveTo(x + 12 + sway, y - 2, x + 22 + sway, y - 10);
      ctx.quadraticCurveTo(x + 10 + sway, y + 4, x + 4, y + 10);
      ctx.closePath();
      ctx.fillStyle = '#6b3d80';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = COLORS.outline;
      ctx.stroke();
    }
    beaver(X(0.66), gy - 2, 1);
    arrow(X(0.76), gy - 46, X(0.92), gy - 46);
  } else if (key === 'cache') {
    spr(tree(tb), X(0.17), gy - 4, ts * 0.9);
    spr(tree(ta), X(0.83), gy - 4, ts * 0.9);
    const c: Cache = { u: 0, v: 0, opened: false, lost: false, t };
    drawCache(ctx, c, X(0.5), gy - 6, 2.2, dpr, t);
    set();
    for (let i = 0; i < 5; i++) {
      const a = t * 1.5 + (i / 5) * Math.PI * 2;
      const r = 6 + 2 * Math.sin(t * 5 + i);
      starPath(ctx, X(0.5) + Math.cos(a) * 58, gy - 40 + Math.sin(a) * 30, r, r * 0.45, 4, t);
      ctx.fillStyle = '#ffe14a';
      ctx.fill();
    }
  } else if (key === 'boss') {
    const bx = X(0.42);
    const s = (ph - 16) / 300;
    mark(bx, gy - 2, 80, 'red');
    spr(bank.boss[bi], bx, gy - 2, s);
    set();
    const pulse = 0.75 + 0.25 * Math.sin(t * 5);
    const E = B.boss.eyes;
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(bx + sx * E.x * s, gy - 2 + E.y * s, E.rx * s * pulse, E.ry * s, sx * E.tilt, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd23f';
      ctx.fill();
    }
    beaver(X(0.86), gy - 2, -1);
  } else if (key === 'mines') {
    const kind = MINE_KINDS.find((m) => g.perks[m] > 0) ?? 'mineBlast';
    const bx = X(0.22);
    const by = py + ph / 2 - 4;
    drawMineButton(ctx, bx, by, 32, kind, 1, 1, t, dpr);
    set();
    // палец нажимает
    const tap = Math.max(0, Math.sin(t * 4));
    ctx.beginPath();
    ctx.arc(bx + 26, by + 28 - tap * 6, 11, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    arrow(X(0.4), by, X(0.54), by);
    const mx = X(0.74);
    const my = gy - 4;
    // мина у ног бобра и вспышка
    const ring = (t * 0.8) % 1;
    groundEllipse(ctx, mx + 22, my, 18 + ring * 50);
    ctx.lineWidth = 3;
    ctx.strokeStyle = MINE_COLORS[kind];
    ctx.globalAlpha *= 1 - ring;
    ctx.stroke();
    ctx.globalAlpha = 1;
    beaver(mx - 8, my, 1);
    ctx.beginPath();
    ctx.ellipse(mx + 22, my, 12, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#3d3f47';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(mx + 22, my - 2, 7.5, 4.3, 0, 0, Math.PI * 2);
    ctx.fillStyle = MINE_COLORS[kind];
    ctx.fill();
  }
  set();
}
