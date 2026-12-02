// Снаряды и эффекты оружия из арсенала (всё, кроме Шишкострела: его пули рисует renderer.drawBullets).
// Правило перспективы (proj.ts): лежащее на земле — в мировой матрице cam.worldMatrix или эллипсом groundEllipse;
// летящее и стоящее — в экранных координатах в точке cam.sx/sy, поднятой на высоту z·S.
// Детерминизм: никакого Math.random/Date.now — «случайность» берётся из полей объектов через hash().
// Бюджет: до ~30 операций пути на снаряд, до ~60 на эффект поля; ни shadowBlur, ни градиентов в циклах.
import { COLORS, FONT, OUTLINE_PX } from '../config';
import type { Game } from '../state';
import type { Field, Shot, Zap } from '../entities/weapons';
import { WEAPONS } from '../arsenal';
import { weaponRange } from '../entities/weapons';
import { groundRx, groundRy, scrX, scrY } from '../proj';
import { easeOutBack, easeOutCubic } from '../util';
import type { Camera } from './camera';
import { groundEllipse, starPath, text } from './util';

type Ctx = CanvasRenderingContext2D;

const TAU = Math.PI * 2;
/** высота полёта снарядов над землёй, юниты */
const FLY_Z = 22;
/** верх дуги навесных снарядов и шара сингулярности над прямой «вылет — земля», юниты */
const LOB_H = 70;
const ORB_H = 14;
/** контур мелких снарядов, экранные px: тоньше OUTLINE_PX, чтобы мелкие детали не слипались в кляксу
 *  (как weaponOutline у рисунков в лапах); полный OUTLINE_PX — только у крупного: гриб, большая лужа */
const OL = 1.4;
const OUT = COLORS.outline;
/** полуугол конуса микроволновки (как STREAM_HALF в entities/weapons.ts), рад */
const STREAM_HALF = 0.42;
/** пауза гуся после клевка (как в entities/weapons.ts), с */
const PECK_WAIT = 0.16;
/** где висят над бобром луна и дискошар, юниты над землёй */
const MOON_Z = 114;
const BALL_Z = 104;
const DASH_CHAIN = [7, 6];
const LASER_RED = '#ff3b30';
const NO_DASH: number[] = [];
const HOLE_DASH = [0, 0];

// Общие «регистры», чтобы не создавать объекты в горячих циклах.
let M: [number, number, number, number, number, number] = [1, 0, 0, 1, 0, 0];
let DX = 1;
let DY = 0;
let PX = 0;
let PY = 0;

// ---------- Помощники ----------

/** Детерминированный шум 0..1. */
function hash(n: number): number {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

const RGB = new Map<string, [number, number, number]>();
function rgbOf(hex: string): [number, number, number] {
  let c = RGB.get(hex);
  if (!c) {
    const n = parseInt(hex.slice(1), 16);
    c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    RGB.set(hex, c);
  }
  return c;
}

const MIXED = new Map<string, string>();
/** Смесь двух цветов #rrggbb; доля квантуется по 1/32, результаты кэшируются (строки не плодятся каждый кадр). */
function mix(a: string, b: string, t: number): string {
  const tq = Math.round(Math.max(0, Math.min(1, t)) * 32);
  const key = a + b + tq;
  let c = MIXED.get(key);
  if (!c) {
    const p = rgbOf(a);
    const q = rgbOf(b);
    const f = tq / 32;
    c = `rgb(${Math.round(p[0] + (q[0] - p[0]) * f)},${Math.round(p[1] + (q[1] - p[1]) * f)},${Math.round(p[2] + (q[2] - p[2]) * f)})`;
    MIXED.set(key, c);
  }
  return c;
}

/** Экран без поворота. */
function screen(ctx: Ctx, dpr: number): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

/** Локальная система в точке экрана (x, y): ось X вдоль (c, s), масштаб k. */
function local(ctx: Ctx, dpr: number, x: number, y: number, c: number, s: number, k: number): void {
  ctx.setTransform(dpr * c * k, dpr * s * k, -dpr * s * k, dpr * c * k, dpr * x, dpr * y);
}

/** Мировая матрица, поднятая на высоту h: горизонтальная плоскость над землёй (h = 0 — сама земля). */
function world(ctx: Ctx, S: number, dpr: number, h = 0): void {
  ctx.setTransform(M[0], M[1], M[2], M[3], M[4], M[5] - h * S * dpr);
}

/** Высота навесного снаряда на доле пути k: от дула до земли с дугой. */
function arcZ(s: Shot, k: number): number {
  return FLY_Z * (1 - k) + Math.sin(k * Math.PI) * (s.kind === 'lob' ? LOB_H : ORB_H);
}

function shotZ(s: Shot): number {
  if (s.kind !== 'lob' && s.kind !== 'orb') return FLY_Z;
  return arcZ(s, Math.min(1, s.age / s.dur));
}

/** Точка навесной траектории на доле k — в PX, PY. */
function arcAt(cam: Camera, s: Shot, k: number): void {
  const u = s.u0 + (s.u1 - s.u0) * k;
  const v = s.v0 + (s.v1 - s.v0) * k;
  PX = cam.sx(u, v);
  PY = cam.sy(u, v) - arcZ(s, k) * cam.S;
}

/** Экранное направление полёта (нормированное) — в DX, DY. У навесных учитывает подъём и падение. */
function shotDir(s: Shot): void {
  let dx: number;
  let dy: number;
  if (s.kind === 'lob' || s.kind === 'orb') {
    const k = Math.min(1, s.age / s.dur);
    const du = s.u1 - s.u0;
    const dv = s.v1 - s.v0;
    const dz = -FLY_Z + Math.cos(k * Math.PI) * Math.PI * (s.kind === 'lob' ? LOB_H : ORB_H);
    dx = scrX(du, dv);
    dy = scrY(du, dv) - dz;
  } else {
    dx = scrX(s.du, s.dv);
    dy = scrY(s.du, s.dv);
  }
  const l = Math.hypot(dx, dy) || 1;
  DX = dx / l;
  DY = dy / l;
}

/** Четырёхлучевая звёздочка-блик (подпуть, без beginPath). */
function sparkle(ctx: Ctx, x: number, y: number, r: number, rot = 0): void {
  const q = r * 0.3;
  for (let i = 0; i < 8; i++) {
    const a = rot + (i * Math.PI) / 4;
    const rr = i % 2 === 0 ? r : q;
    if (i === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}

/** Круг подпутём (для объединения многих кругов в один путь). */
function dot(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.moveTo(x + r, y);
  ctx.arc(x, y, r, 0, TAU);
}

/** Язычок пламени, стоит вертикально: основание (x, y), высота h px, фаза мерцания ph. Экранные координаты. */
function flame(ctx: Ctx, x: number, y: number, h: number, ph: number, outer: string, inner: string): void {
  if (h < 3) return;
  const w = h * 0.36;
  const sway = Math.sin(ph) * w * 0.55;
  ctx.beginPath();
  ctx.moveTo(x - w, y);
  ctx.quadraticCurveTo(x - w * 1.15, y - h * 0.5, x + sway, y - h);
  ctx.quadraticCurveTo(x + w * 1.15, y - h * 0.5, x + w, y);
  ctx.quadraticCurveTo(x, y + w * 0.6, x - w, y);
  ctx.fillStyle = outer;
  ctx.fill();
  ctx.stroke();
  const h2 = h * (0.5 + 0.08 * Math.sin(ph * 1.7));
  const w2 = w * 0.5;
  ctx.beginPath();
  ctx.moveTo(x - w2, y);
  ctx.quadraticCurveTo(x - w2, y - h2 * 0.5, x + sway * 0.6, y - h2);
  ctx.quadraticCurveTo(x + w2, y - h2 * 0.5, x + w2, y);
  ctx.closePath();
  ctx.fillStyle = inner;
  ctx.fill();
}

/** Клякса: гладкая замкнутая кривая через n точек со случайными радиусами (подпуть с beginPath). */
function blob(ctx: Ctx, R: number, seed: number, n: number): void {
  ctx.beginPath();
  const pr = (i: number): number => R * (0.74 + 0.36 * hash(seed * 13.7 + (i % n) * 3.1));
  const pa = (i: number): number => (i / n) * TAU + seed;
  const x0 = Math.cos(pa(0)) * pr(0);
  const y0 = Math.sin(pa(0)) * pr(0);
  const xl = Math.cos(pa(n - 1)) * pr(n - 1);
  const yl = Math.sin(pa(n - 1)) * pr(n - 1);
  ctx.moveTo((x0 + xl) / 2, (y0 + yl) / 2);
  for (let i = 0; i < n; i++) {
    const xa = Math.cos(pa(i)) * pr(i);
    const ya = Math.sin(pa(i)) * pr(i);
    const xb = Math.cos(pa(i + 1)) * pr(i + 1);
    const yb = Math.sin(pa(i + 1)) * pr(i + 1);
    ctx.quadraticCurveTo(xa, ya, (xa + xb) / 2, (ya + yb) / 2);
  }
  ctx.closePath();
}

// =====================================================================
// Слой на земле
// =====================================================================

/** Слой на земле: поля (дыра, кольцо ластика, метка удара с орбиты, следы взрывов), кольцо пилы, тени навесных. */
export function drawWeaponGround(ctx: CanvasRenderingContext2D, g: Game, dpr: number): void {
  const cam = g.cam;
  M = cam.worldMatrix(dpr);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  drawRangeRing(ctx, g, dpr);
  drawSawRing(ctx, g, dpr);
  for (const f of g.fields) {
    if (!fieldOnScreen(cam, f)) continue;
    switch (f.wid) {
      case 'hole':
        drawHoleField(ctx, g, f, dpr);
        break;
      case 'eraser':
        drawEraseRing(ctx, g, f, dpr);
        break;
      case 'moon':
        if (f.kind === 'strike') drawMoonMark(ctx, g, f, dpr);
        else drawBlastGround(ctx, g, f, dpr);
        break;
      case 'resin':
        drawResinPuddle(ctx, g, f, dpr);
        break;
      case 'catbag':
        drawCatBlastGround(ctx, g, f, dpr);
        break;
      case 'nuke':
        drawNukeGround(ctx, g, f, dpr);
        break;
      default:
        if (f.kind === 'blast') drawBlastGround(ctx, g, f, dpr);
    }
  }
  // световые пятна на земле: дискошар и точка лазерной указки
  let laser: Zap | null = null;
  for (const z of g.zaps) {
    if (z.wid === 'disco') drawDiscoSpot(ctx, g, z, dpr);
    else if (z.wid === 'pointer' && (!laser || z.t < laser.t)) laser = z;
  }
  if (laser) drawLaserDot(ctx, g, laser, dpr);
  drawLobShadows(ctx, g, dpr);
  screen(ctx, dpr);
  ctx.globalAlpha = 1;
}

function fieldOnScreen(cam: Camera, f: Field): boolean {
  const x = cam.sx(f.u, f.v);
  const y = cam.sy(f.u, f.v);
  const m = groundRx(f.r * cam.S) + 160 * cam.S;
  return x > -m && x < cam.W + m && y > -m && y < cam.H + m;
}

/** Тени навесных снарядов: чем выше снаряд, тем тень меньше. */
function drawLobShadows(ctx: Ctx, g: Game, dpr: number): void {
  const cam = g.cam;
  const S = cam.S;
  screen(ctx, dpr);
  ctx.fillStyle = 'rgba(20,20,10,0.3)';
  for (const s of g.shots) {
    if (s.delay > 0 || (s.kind !== 'lob' && s.kind !== 'orb')) continue;
    const k = Math.min(1, s.age / s.dur);
    const base = s.wid === 'nuke' ? 12 : s.wid === 'catbag' ? 10 : 8;
    groundEllipse(ctx, cam.sx(s.u, s.v), cam.sy(s.u, s.v), base * S * (1 - 0.35 * Math.sin(k * Math.PI)));
    ctx.fill();
  }
}

// ---------- 4. Бензопила: кольцо зубьев вокруг бобра ----------
/**
 * Дальность оружия — тонкий пунктирный круг на земле вокруг бобра: видно, докуда он достаёт. За краем экрана
 * он не стреляет (onScreen в src/entities/trees.ts), поэтому круг, вышедший за экран, честно говорит «весь экран».
 * У пилы свой круг — цепь (drawSawRing).
 */
function drawRangeRing(ctx: Ctx, g: Game, dpr: number): void {
  const h = g.hero;
  if (h.weapon === 'saw' || h.dead || g.phase === 'menu' || g.phase === 'intro' || g.phase === 'won' || g.phase === 'lost') return;
  const R = weaponRange(g, WEAPONS[h.weapon]);
  world(ctx, g.cam.S, dpr);
  ctx.translate(h.u, h.v);
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, TAU);
  ctx.setLineDash([14, 12]);
  ctx.lineDashOffset = -g.time * 10;
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.32)';
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawSawRing(ctx: Ctx, g: Game, dpr: number): void {
  const h = g.hero;
  if (h.weapon !== 'saw' || h.dead || g.phase === 'menu' || g.phase === 'intro') return;
  // круг виден всегда, пока пила в лапах: он показывает, насколько близко надо подойти.
  // Пилит (яркие зубья, опилки, размытие) — только когда в круге есть дерево; без цели крутится вхолостую.
  const active = !!h.target;
  const def = WEAPONS.saw;
  const t = h.level;
  const R = weaponRange(g, def);
  world(ctx, g.cam.S, dpr);
  ctx.translate(h.u, h.v);
  if (active) {
    // размытие движения: светлая полоса под зубьями
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, R * 1.08, 0, TAU);
    ctx.arc(0, 0, R * 0.8, 0, TAU, true);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  // цепь: тёмная шина и бегущие звенья
  ctx.beginPath();
  ctx.arc(0, 0, R * 0.9, 0, TAU);
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#3e434d';
  ctx.stroke();
  ctx.setLineDash(DASH_CHAIN);
  ctx.lineDashOffset = -h.spin * 70;
  ctx.lineWidth = 3.6;
  ctx.strokeStyle = '#c9ced8';
  ctx.stroke();
  ctx.setLineDash(NO_DASH);
  ctx.lineDashOffset = 0;
  // зубья: крупные, скошены по ходу вращения
  const n = 12 + t * 2;
  const rot = h.spin * 1.7 + (active ? 0 : g.time * 0.5);
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * TAU;
    ctx.moveTo(Math.cos(a - 0.11) * R * 0.88, Math.sin(a - 0.11) * R * 0.88);
    ctx.lineTo(Math.cos(a + 0.1) * R * 1.2, Math.sin(a + 0.1) * R * 1.2);
    ctx.lineTo(Math.cos(a + 0.12) * R * 0.88, Math.sin(a + 0.12) * R * 0.88);
    ctx.closePath();
  }
  ctx.fillStyle = active ? def.colors[t] : '#b4bac4';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  if (!active) return;
  // опилки летят по касательной с кончиков зубьев
  ctx.beginPath();
  for (let i = 0; i < n; i += 2) {
    const a = rot + (i / n) * TAU + 0.1;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const fly = 8 + 10 * ((h.spin * 3 + i * 0.37) % 1);
    dot(ctx, c * R * 1.2 - s * fly + c * fly * 0.4, s * R * 1.2 + c * fly + s * fly * 0.4, 3.2);
  }
  ctx.fillStyle = '#e8c48a';
  ctx.fill();
}

// ---------- 3. Смоломёт: липкая горящая лужа ----------
function drawResinPuddle(ctx: Ctx, g: Game, f: Field, dpr: number): void {
  const def = WEAPONS.resin;
  const k = f.t / f.dur;
  const grow = easeOutCubic(Math.min(1, f.t / 0.1));
  const fade = k < 0.6 ? 1 : Math.max(0, 1 - (k - 0.6) / 0.4);
  const seed = f.u * 0.37 + f.v * 0.91;
  const R = f.r * 0.8 * grow;
  world(ctx, g.cam.S, dpr);
  ctx.translate(f.u, f.v);
  const col = def.colors[f.tier];
  ctx.globalAlpha = fade;
  blob(ctx, R, seed, 9);
  // брызги вокруг кляксы — в тот же путь
  for (let i = 0; i < 4; i++) {
    const a = seed * 3 + i * 1.7;
    const d = R * (1.12 + 0.25 * hash(seed + i));
    dot(ctx, Math.cos(a) * d, Math.sin(a) * d, R * 0.07 + 2);
  }
  // тёмная янтарная кромка, внутри — светлее: лужа густая
  ctx.fillStyle = mix(col, '#6a2a08', 0.4);
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  blob(ctx, R * 0.8, seed, 9);
  ctx.fillStyle = col;
  ctx.fill();
  ctx.globalAlpha = 0.75 * fade;
  blob(ctx, R * 0.42, seed + 5, 7);
  ctx.fillStyle = def.core;
  ctx.fill();
  // пузыри и блики: лужа кипит
  ctx.globalAlpha = fade;
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = seed * 5 + i * 2.1;
    const d = R * 0.55 * hash(seed * 2 + i);
    const r = (3 + 3 * Math.abs(Math.sin(g.time * 7 + i * 2))) * grow;
    ctx.moveTo(Math.cos(a) * d + r, Math.sin(a) * d);
    ctx.arc(Math.cos(a) * d, Math.sin(a) * d, r, 0, TAU);
  }
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#fff6d0';
  ctx.stroke();
  ctx.globalAlpha = 1;
}

// ---------- 10. Кот в мешке: следы на земле по варианту ----------
function drawCatBlastGround(ctx: Ctx, g: Game, f: Field, dpr: number): void {
  const cam = g.cam;
  const S = cam.S;
  const k = f.t / f.dur;
  const e = easeOutCubic(k);
  const x = cam.sx(f.u, f.v);
  const y = cam.sy(f.u, f.v);
  const R = f.r * S;
  screen(ctx, dpr);
  if (f.variant === 3) {
    // ор: звуковые кольца по земле, одно за другим
    for (let i = 0; i < 3; i++) {
      const q = k * 1.5 - i * 0.25;
      if (q <= 0 || q >= 1) continue;
      ctx.globalAlpha = 1 - q;
      groundEllipse(ctx, x, y, groundRx(R * (0.25 + q)));
      ctx.lineWidth = 6 * S * (1 - q) + 1;
      ctx.strokeStyle = WEAPONS.catbag.colors[3];
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    return;
  }
  const fill = f.variant === 1 ? '#dff6ff' : '#3a2412';
  const ring = f.variant === 1 ? '#ffffff' : f.variant === 2 ? '#ff7a2e' : '#ffb03a';
  ctx.globalAlpha = (f.variant === 1 ? 0.7 : 0.4) * (1 - k * k);
  groundEllipse(ctx, x, y, groundRx(R * (f.variant === 1 ? 0.9 : 0.6) * Math.min(1, e * 1.6)));
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.globalAlpha = 1 - k;
  groundEllipse(ctx, x, y, groundRx(R * (0.3 + 0.8 * e)));
  ctx.lineWidth = 7 * S * (1 - k) + 1;
  ctx.strokeStyle = ring;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

// ---------- 16. Карманная чёрная дыра ----------
function drawHoleField(ctx: Ctx, g: Game, f: Field, dpr: number): void {
  const cam = g.cam;
  const S = cam.S;
  const def = WEAPONS.hole;
  const t = f.tier;
  const col = def.colors[t];
  const left = f.dur - f.t;
  // рост в начале, схлопывание в конце
  const grow = easeOutBack(Math.min(1, f.t / 0.3));
  const q = Math.min(1, left / 0.35);
  const sc = grow * q * q * (3 - 2 * q);
  const R = f.r * sc;
  world(ctx, S, dpr);
  ctx.translate(f.u, f.v);
  // дымка — зона действия
  ctx.globalAlpha = 0.3;
  ctx.beginPath();
  ctx.arc(0, 0, f.r * Math.min(1, grow) * (0.4 + 0.6 * q), 0, TAU);
  ctx.fillStyle = '#2a0a40';
  ctx.fill();
  // спиральные штрихи, бегущие к центру: внешние бледнее, внутренние ярче
  const n = 10 + t * 2;
  ctx.lineWidth = 4.5;
  for (let pass = 0; pass < 2; pass++) {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const ph = (f.t * 0.85 + i * 0.618) % 1;
      if ((ph < 0.5) !== (pass === 0)) continue;
      const r0 = R * (1.05 - ph * 0.75);
      if (r0 < R * 0.3) continue;
      const a0 = (i / n) * TAU + f.t * 2.2 + ph * 3;
      const r1 = r0 * 0.72;
      const a1 = a0 + 0.75;
      ctx.moveTo(Math.cos(a0) * r0, Math.sin(a0) * r0);
      ctx.quadraticCurveTo(Math.cos(a0 + 0.42) * r0 * 0.95, Math.sin(a0 + 0.42) * r0 * 0.95, Math.cos(a1) * r1, Math.sin(a1) * r1);
    }
    ctx.globalAlpha = pass === 0 ? 0.7 : 1;
    ctx.strokeStyle = pass === 0 ? mix(col, '#ffffff', 0.3) : '#ffd0ff';
    ctx.stroke();
  }
  // аккреционное кольцо: фиолетовая шина и бегущие оранжевые сгустки
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(0, 0, R * 0.44, 0, TAU);
  ctx.lineWidth = R * 0.17;
  ctx.strokeStyle = col;
  ctx.stroke();
  HOLE_DASH[0] = R * 0.32;
  HOLE_DASH[1] = R * 0.2;
  ctx.setLineDash(HOLE_DASH);
  ctx.lineDashOffset = -f.t * 140;
  ctx.lineWidth = R * 0.08;
  ctx.strokeStyle = '#ff9a2e';
  ctx.stroke();
  ctx.setLineDash(NO_DASH);
  ctx.lineDashOffset = 0;
  // горизонт событий
  ctx.beginPath();
  ctx.arc(0, 0, R * 0.32, 0, TAU);
  ctx.fillStyle = def.core;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#ffd0ff';
  ctx.stroke();
  // вспышка схлопывания
  if (left < 0.14) {
    const p = 1 - left / 0.14;
    ctx.globalAlpha = 1 - p;
    ctx.beginPath();
    ctx.arc(0, 0, f.r * (0.15 + 0.6 * p), 0, TAU);
    ctx.lineWidth = 10 * (1 - p) + 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // носки из стирки: затягивает по спирали (со ступени 1)
  if (t > 0) drawSocks(ctx, g, f, dpr, sc);
}

/** Носки, уносимые в дыру: стоят (экранные координаты), крутятся и уменьшаются к центру. */
function drawSocks(ctx: Ctx, g: Game, f: Field, dpr: number, sc: number): void {
  const cam = g.cam;
  const S = cam.S;
  const colors = ['#ff5a8a', '#5ad0ff', '#ffd23f'];
  for (let i = 0; i < f.tier; i++) {
    const ph = (f.t * 0.5 + i * 0.37) % 1;
    const rr = f.r * (1 - ph) * 0.95 * sc;
    if (rr < f.r * 0.12) continue;
    const a = f.t * 2.6 + i * 2.1 + ph * 5;
    const k = S * (0.5 + 0.6 * (rr / f.r));
    const x = cam.sx(f.u + Math.cos(a) * rr, f.v + Math.sin(a) * rr);
    const y = cam.sy(f.u + Math.cos(a) * rr, f.v + Math.sin(a) * rr) - 10 * S;
    const rot = f.t * 7 + i;
    local(ctx, dpr, x, y, Math.cos(rot), Math.sin(rot), k);
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(0, 2);
    ctx.lineTo(5, 3.5);
    ctx.lineWidth = 5 + (2 * OL) / k;
    ctx.strokeStyle = OUT;
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.strokeStyle = colors[i % 3];
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(0, -3.2);
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }
}

// ---------- 19. Ластик вселенных: стирающее кольцо ----------
function drawEraseRing(ctx: Ctx, g: Game, f: Field, dpr: number): void {
  const def = WEAPONS.eraser;
  const t = f.tier;
  const k = Math.min(1, f.t / f.dur);
  const R = f.r * k;
  const fade = 1 - k * k;
  const band = (34 + 14 * t) * (0.6 + k);
  const r0 = Math.max(0, R - band);
  world(ctx, g.cam.S, dpr);
  ctx.translate(f.u, f.v);
  // белёсый след за фронтом: тут всё «стёрто»
  ctx.globalAlpha = 0.55 * fade;
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, TAU);
  if (r0 > 0) ctx.arc(0, 0, r0, 0, TAU, true);
  ctx.fillStyle = '#fff4f8';
  ctx.fill();
  // штрихи стирания: прерывистые дуги, будто ластиком тёрли по кругу
  if (r0 < R - 12) {
    ctx.globalAlpha = 0.8 * fade;
    ctx.beginPath();
    for (let j = 0; j < 3; j++) {
      const rr = r0 + (R - r0) * (0.25 + 0.25 * j);
      const a0 = j * 2.1 + f.u * 0.01;
      ctx.moveTo(Math.cos(a0) * rr, Math.sin(a0) * rr);
      ctx.arc(0, 0, rr, a0, a0 + 1.6 + j * 0.5);
      ctx.moveTo(Math.cos(a0 + 3) * rr, Math.sin(a0 + 3) * rr);
      ctx.arc(0, 0, rr, a0 + 3, a0 + 4.2);
    }
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }
  // катышки: свёрнутые комочки резинки в следе
  const n = 30 + 10 * t;
  const seed = f.u * 0.01 + f.v * 0.03;
  ctx.globalAlpha = fade;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + seed;
    const rr = R - 12 - hash(i * 7.1 + seed) * (R - r0);
    if (rr <= 8) continue;
    const len = 4 + hash(i * 3.3 + seed) * 5;
    const c = Math.cos(a);
    const s = Math.sin(a);
    ctx.moveTo(c * rr, s * rr);
    ctx.lineTo(c * rr - s * len + c * 2, s * rr + c * len + s * 2);
  }
  ctx.lineWidth = 6;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.lineWidth = 3.8;
  ctx.strokeStyle = mix(def.colors[t], '#b07088', 0.45);
  ctx.stroke();
  // фронт: розовая резинка с тёмной кромкой и белым бликом
  const bw = 18 + 5 * t;
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, TAU);
  ctx.lineWidth = bw + 5;
  ctx.strokeStyle = '#a0405e';
  ctx.stroke();
  ctx.lineWidth = bw;
  ctx.strokeStyle = def.colors[t];
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(0, R - bw * 0.2), 0, TAU);
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  // сами ластики едут по фронту и трут, стоят вертикально
  if (R > 20) drawErasers(ctx, g, f, R, fade, dpr);
  ctx.globalAlpha = 1;
}

function drawErasers(ctx: Ctx, g: Game, f: Field, R: number, fade: number, dpr: number): void {
  const cam = g.cam;
  const S = cam.S;
  const col = WEAPONS.eraser.colors[f.tier];
  const n = 3 + f.tier;
  const k = S * (1.7 + 0.1 * f.tier);
  ctx.globalAlpha = fade;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + f.u * 0.01 + (f.t / f.dur) * 0.9;
    const u = f.u + Math.cos(a) * R;
    const v = f.v + Math.sin(a) * R;
    const x = cam.sx(u, v);
    const y = cam.sy(u, v);
    if (x < -30 || x > cam.W + 30 || y < -30 || y > cam.H + 30) continue;
    const rot = Math.sin(g.time * 34 + i * 2) * 0.3;
    local(ctx, dpr, x, y - 9 * S, Math.cos(rot), Math.sin(rot), k);
    ctx.lineWidth = OL / k;
    ctx.strokeStyle = OUT;
    // брусок: верхняя грань светлее, передняя — цвет ступени, угол стёрт
    ctx.beginPath();
    ctx.moveTo(-9, -2);
    ctx.lineTo(-6, -6);
    ctx.lineTo(9, -6);
    ctx.lineTo(9, 4);
    ctx.lineTo(-9, 4);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-9, -2);
    ctx.lineTo(-6, -6);
    ctx.lineTo(9, -6);
    ctx.lineTo(9, -2);
    ctx.closePath();
    ctx.fillStyle = mix(col, '#ffffff', 0.5);
    ctx.fill();
    ctx.stroke();
  }
}

// ---------- 18. Луна: метка удара — сжимающийся прицел ----------
function drawMoonMark(ctx: Ctx, g: Game, f: Field, dpr: number): void {
  const def = WEAPONS.moon;
  const col = def.colors[f.tier];
  const k = Math.min(1, f.t / f.dur);
  const e = easeOutCubic(k);
  world(ctx, g.cam.S, dpr);
  ctx.translate(f.u, f.v);
  // заливка копится к удару
  ctx.globalAlpha = 0.12 + 0.2 * k;
  ctx.beginPath();
  ctx.arc(0, 0, f.r * e, 0, TAU);
  ctx.fillStyle = col;
  ctx.fill();
  // зона удара
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.arc(0, 0, f.r, 0, TAU);
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = col;
  ctx.stroke();
  // прицел: кольцо сжимается к краю зоны, засечки крутятся
  const rr = f.r * (1.7 - 0.7 * e);
  ctx.globalAlpha = 0.4 + 0.6 * k;
  ctx.beginPath();
  ctx.arc(0, 0, rr, 0, TAU);
  const rot = k * 1.6;
  for (let i = 0; i < 4; i++) {
    const a = rot + (i * Math.PI) / 2;
    ctx.moveTo(Math.cos(a) * rr * 0.55, Math.sin(a) * rr * 0.55);
    ctx.lineTo(Math.cos(a) * rr * 0.85, Math.sin(a) * rr * 0.85);
  }
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.globalAlpha = 1;
}

// ---------- 17. Ядрёна шишка: на земле ----------
function drawNukeGround(ctx: Ctx, g: Game, f: Field, dpr: number): void {
  const cam = g.cam;
  const S = cam.S;
  const col = WEAPONS.nuke.colors[f.tier];
  const k = f.t / f.dur;
  const x = cam.sx(f.u, f.v);
  const y = cam.sy(f.u, f.v);
  const R = f.r * S;
  screen(ctx, dpr);
  // выжженная поляна
  ctx.globalAlpha = 0.5 * (1 - k);
  groundEllipse(ctx, x, y, groundRx(R * 0.6 * easeOutCubic(Math.min(1, k * 5))));
  ctx.fillStyle = '#2e2410';
  ctx.fill();
  // ядовитое свечение в первые мгновения
  if (k < 0.4) {
    ctx.globalAlpha = 0.55 * (1 - k / 0.4);
    groundEllipse(ctx, x, y, groundRx(R * 0.75));
    ctx.fillStyle = col;
    ctx.fill();
  }
  // ударные волны по земле
  for (let i = 0; i < 1 + (f.tier >> 1); i++) {
    const w = Math.min(1, k * 1.7 - i * 0.18);
    if (w <= 0 || w >= 1) continue;
    const ew = easeOutCubic(w);
    ctx.globalAlpha = 1 - w;
    groundEllipse(ctx, x, y, groundRx(R * (0.15 + 1.05 * ew)));
    ctx.lineWidth = 14 * S * (1 - w) + 2;
    ctx.strokeStyle = i === 0 ? '#ffffff' : col;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// ---------- 20. Общий взрыв (Луна и прочие): вспышка и кольцо на земле ----------
function drawBlastGround(ctx: Ctx, g: Game, f: Field, dpr: number): void {
  const cam = g.cam;
  const S = cam.S;
  const col = WEAPONS[f.wid].colors[f.tier];
  const k = f.t / f.dur;
  const e = easeOutCubic(k);
  const x = cam.sx(f.u, f.v);
  const y = cam.sy(f.u, f.v);
  const R = f.r * S;
  screen(ctx, dpr);
  ctx.globalAlpha = 0.5 * (1 - k);
  groundEllipse(ctx, x, y, groundRx(R * 0.75 * Math.min(1, e * 1.5)));
  ctx.fillStyle = '#fff8e0';
  ctx.fill();
  ctx.globalAlpha = 1 - k;
  groundEllipse(ctx, x, y, groundRx(R * (0.3 + 0.8 * e)));
  ctx.lineWidth = 9 * S * (1 - k) + 1;
  ctx.strokeStyle = col;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

// ---------- 12. Дискошар: цветные пятна света под целями ----------
function drawDiscoSpot(ctx: Ctx, g: Game, z: Zap, dpr: number): void {
  const cam = g.cam;
  const a = Math.max(0, 1 - z.t / z.dur);
  screen(ctx, dpr);
  ctx.globalAlpha = 0.5 * a;
  groundEllipse(ctx, cam.sx(z.pts[2], z.pts[3]), cam.sy(z.pts[2], z.pts[3]), groundRx((13 + 2 * z.tier) * cam.S));
  ctx.fillStyle = WEAPONS.disco.colors[z.idx % 4];
  ctx.fill();
  ctx.globalAlpha = 1;
}

// ---------- 14. Указка: точка на земле «для кота» и тень огромной лапы ----------
let LU = 0;
let LV = 0;

/** Где луч указки касается земли — в LU, LV: у ног цели героя, если она на линии луча, иначе в конце луча. */
function laserLanding(g: Game, z: Zap): void {
  const u0 = z.pts[0];
  const v0 = z.pts[1];
  const du = z.pts[2] - u0;
  const dv = z.pts[3] - v0;
  const L = Math.hypot(du, dv) || 1;
  LU = z.pts[2];
  LV = z.pts[3];
  const tg = g.hero.target;
  if (!tg) return;
  const along = ((tg.u - u0) * du + (tg.v - v0) * dv) / L;
  const off = Math.abs((tg.u - u0) * dv - (tg.v - v0) * du) / L;
  if (along <= 0 || along >= L || off > 30) return;
  LU = u0 + (du / L) * along;
  LV = v0 + (dv / L) * along;
}

function drawLaserDot(ctx: Ctx, g: Game, z: Zap, dpr: number): void {
  const cam = g.cam;
  const S = cam.S;
  const def = WEAPONS.pointer;
  laserLanding(g, z);
  const eu = LU;
  const ev = LV;
  // дальше луч стелется по земле до конца дальности (он прожигает всех на линии)
  world(ctx, S, dpr);
  ctx.globalAlpha = 0.6;
  ctx.beginPath();
  ctx.moveTo(eu, ev);
  ctx.lineTo(z.pts[2], z.pts[3]);
  ctx.lineWidth = 4;
  ctx.strokeStyle = LASER_RED;
  ctx.stroke();
  ctx.globalAlpha = 1;
  // тень очень большого кота: лапа время от времени пытается прихлопнуть точку
  if (z.tier >= 2) {
    const p = (g.time * 0.8) % 1;
    if (p < 0.45) {
      const q = p / 0.45;
      const du = z.pts[2] - z.pts[0];
      const dv = z.pts[3] - z.pts[1];
      const d = Math.hypot(du, dv) || 1;
      // лапа заходит сбоку и накрывает точку
      const nu = -dv / d;
      const nv = du / d;
      const off = (1 - easeOutCubic(q)) * 70;
      const cu = eu + nu * off + (du / d) * 8;
      const cv = ev + nv * off + (dv / d) * 8;
      world(ctx, S, dpr);
      ctx.globalAlpha = 0.32 * Math.sin(q * Math.PI);
      ctx.beginPath();
      dot(ctx, cu, cv, 28);
      for (let i = 0; i < 4; i++) {
        const a = Math.atan2(-nv, -nu) + (i - 1.5) * 0.55;
        dot(ctx, cu + Math.cos(a) * 40, cv + Math.sin(a) * 40, 11);
      }
      ctx.fillStyle = '#1a1408';
      ctx.fill();
    }
  }
  const x = cam.sx(eu, ev);
  const y = cam.sy(eu, ev);
  const fl = 0.85 + 0.15 * Math.sin(g.time * 50);
  screen(ctx, dpr);
  ctx.globalAlpha = 0.45;
  groundEllipse(ctx, x, y, groundRx((13 + 2 * z.tier) * S * fl));
  ctx.fillStyle = def.colors[z.tier];
  ctx.fill();
  ctx.globalAlpha = 1;
  groundEllipse(ctx, x, y, groundRx(6 * S));
  ctx.fillStyle = LASER_RED;
  ctx.fill();
  groundEllipse(ctx, x, y, groundRx(2.8 * S));
  ctx.fillStyle = '#ffffff';
  ctx.fill();
}

// =====================================================================
// Слой в воздухе
// =====================================================================

/** Слой в воздухе: снаряды, разряды, стоящие части взрывов, волны микроволновки, луна и дискошар. */
export function drawWeaponAir(ctx: CanvasRenderingContext2D, g: Game, dpr: number): void {
  const cam = g.cam;
  M = cam.worldMatrix(dpr);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const f of g.fields) {
    if (!fieldOnScreen(cam, f)) continue;
    switch (f.wid) {
      case 'micro':
        drawMicroWave(ctx, g, f, dpr);
        break;
      case 'resin':
        drawResinFlames(ctx, g, f, dpr);
        break;
      case 'catbag':
        drawCatBlastAir(ctx, g, f, dpr);
        break;
      case 'nuke':
        drawNukeCloud(ctx, g, f, dpr);
        break;
      default:
        if (f.kind === 'blast') drawBlastAir(ctx, g, f, dpr);
    }
  }
  for (const z of g.zaps) {
    switch (z.wid) {
      case 'zeus':
        drawLightning(ctx, g, z, dpr);
        break;
      case 'disco':
        drawDiscoBeam(ctx, g, z, dpr);
        break;
      case 'pointer':
        drawLaser(ctx, g, z, dpr);
        break;
      case 'rail':
        drawRailTrail(ctx, g, z, dpr);
        break;
      case 'moon':
        drawMoonBeam(ctx, g, z, dpr);
        break;
      default:
        drawPlainZap(ctx, g, z, dpr);
    }
  }
  for (const s of g.shots) if (s.delay <= 0) drawShot(ctx, g, s, dpr);
  drawDiscoBall(ctx, g, dpr);
  drawMoon(ctx, g, dpr);
  screen(ctx, dpr);
  ctx.globalAlpha = 1;
}

function drawShot(ctx: Ctx, g: Game, s: Shot, dpr: number): void {
  const cam = g.cam;
  const x = cam.sx(s.u, s.v);
  const y = cam.sy(s.u, s.v) - shotZ(s) * cam.S;
  const m = 80 * cam.S;
  if (x < -m || x > cam.W + m || y < -m || y > cam.H + m) return;
  shotDir(s);
  ctx.globalAlpha = 1;
  ctx.lineWidth = OL;
  ctx.strokeStyle = OUT;
  switch (s.wid) {
    case 'acorn':
      drawAcorn(ctx, g, s, x, y, dpr);
      break;
    case 'bow':
      drawToothpick(ctx, g, s, x, y, dpr);
      break;
    case 'resin':
      drawResinBlob(ctx, g, s, x, y, dpr);
      break;
    case 'slipper':
      drawSlipper(ctx, g, s, x, y, dpr);
      break;
    case 'goose':
      drawGoose(ctx, g, s, x, y, dpr);
      break;
    case 'icicle':
      drawIcicle(ctx, g, s, x, y, dpr);
      break;
    case 'catbag':
      drawCatBag(ctx, g, s, x, y, dpr);
      break;
    case 'sword':
      drawSwordWave(ctx, g, s, dpr);
      break;
    case 'blaster':
      drawPlasma(ctx, g, s, x, y, dpr);
      break;
    case 'rail':
      drawRail(ctx, g, s, x, y, dpr);
      break;
    case 'hole':
      drawHoleOrb(ctx, g, s, x, y, dpr);
      break;
    case 'nuke':
      drawNukeCone(ctx, g, s, x, y, dpr);
      break;
    default:
      drawPlainShot(ctx, g, s, x, y, dpr);
  }
  ctx.globalAlpha = 1;
}

/** Запасной вид для оружия без своего рисунка. */
function drawPlainShot(ctx: Ctx, g: Game, s: Shot, x: number, y: number, dpr: number): void {
  screen(ctx, dpr);
  ctx.beginPath();
  ctx.arc(x, y, 5 * g.cam.S, 0, TAU);
  ctx.fillStyle = WEAPONS[s.wid].colors[s.tier];
  ctx.fill();
  ctx.stroke();
}

// ---------- 1. Дробовик «Жёлудь в лоб» ----------
function drawAcorn(ctx: Ctx, g: Game, s: Shot, x: number, y: number, dpr: number): void {
  const def = WEAPONS.acorn;
  const t = s.tier;
  const k = g.cam.S * (1.45 + t * 0.12);
  // след скорости
  screen(ctx, dpr);
  const tl = (13 + t * 3) * k;
  ctx.globalAlpha = 0.65;
  ctx.beginPath();
  ctx.moveTo(x - DX * 3 * k, y - DY * 3 * k);
  ctx.lineTo(x - DX * tl, y - DY * tl);
  ctx.lineWidth = 3 * k;
  ctx.strokeStyle = def.core;
  ctx.stroke();
  ctx.globalAlpha = 1;
  // жёлудь кувыркается; у каждой дробины своя фаза (по направлению веера)
  const a = s.age * 26 + s.du * 5 + s.dv * 11;
  local(ctx, dpr, x, y, Math.cos(a), Math.sin(a), k);
  ctx.lineWidth = OL / k;
  ctx.strokeStyle = OUT;
  ctx.beginPath();
  ctx.ellipse(0, 1.3, 3.7, 4.6, 0, 0, TAU);
  ctx.fillStyle = def.colors[t];
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-1.3, 1.8, 0.9, 1.9, 0, 0, TAU);
  ctx.fillStyle = def.core;
  ctx.fill();
  // шапочка с хвостиком
  ctx.beginPath();
  ctx.moveTo(0.3, -3.6);
  ctx.lineTo(1.3, -6.8);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, -1.1, 4.8, 3.4, 0, Math.PI, TAU);
  ctx.closePath();
  ctx.fillStyle = '#7a4a24';
  ctx.fill();
  ctx.stroke();
}

// ---------- 2. Арбалет «Зубочистка»: зубочистка с оливкой ----------
function drawToothpick(ctx: Ctx, g: Game, s: Shot, x: number, y: number, dpr: number): void {
  const def = WEAPONS.bow;
  const t = s.tier;
  const k = g.cam.S * 1.15;
  const L = 17 + t * 2;
  const tr = 26 + t * 12;
  local(ctx, dpr, x, y, DX, DY, k);
  // след скорости: клин и пара штрихов
  ctx.globalAlpha = 0.4;
  ctx.beginPath();
  ctx.moveTo(-L * 0.2, -2.6);
  ctx.lineTo(-L - tr, 0);
  ctx.lineTo(-L * 0.2, 2.6);
  ctx.fillStyle = def.colors[t];
  ctx.fill();
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.moveTo(-L - 2, -5);
  ctx.lineTo(-L - tr * 0.55, -5);
  ctx.moveTo(-L - 7, 5);
  ctx.lineTo(-L - tr * 0.8, 5);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.globalAlpha = 1;
  // зубочистка, заострённая спереди
  ctx.lineWidth = OL / k;
  ctx.strokeStyle = OUT;
  ctx.beginPath();
  ctx.moveTo(-L, -1.3);
  ctx.lineTo(L * 0.45, -1.3);
  ctx.lineTo(L * 0.7, 0);
  ctx.lineTo(L * 0.45, 1.3);
  ctx.lineTo(-L, 1.3);
  ctx.closePath();
  ctx.fillStyle = def.colors[t];
  ctx.fill();
  ctx.stroke();
  olive(ctx, L * 0.15, 5);
  if (t >= 2) olive(ctx, -L * 0.4, 4.2);
  if (t >= 3) {
    // коктейльный зонтик на хвосте — всегда куполом вверх по экрану
    const up = DX >= 0 ? -1 : 1;
    const ux = -L + 3;
    ctx.beginPath();
    ctx.moveTo(ux, 0);
    ctx.lineTo(ux, up * 7);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ux - 7, up * 7);
    ctx.quadraticCurveTo(ux, up * 15, ux + 7, up * 7);
    ctx.closePath();
    ctx.fillStyle = '#ff5a8a';
    ctx.fill();
    ctx.lineWidth = OL / k;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ux, up * 7);
    ctx.lineTo(ux, up * 11);
    ctx.moveTo(ux - 3.5, up * 7);
    ctx.lineTo(ux - 1.6, up * 10);
    ctx.moveTo(ux + 3.5, up * 7);
    ctx.lineTo(ux + 1.6, up * 10);
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }
}

function olive(ctx: Ctx, ox: number, r: number): void {
  ctx.beginPath();
  ctx.ellipse(ox, 0, r, r * 0.82, 0, 0, TAU);
  ctx.fillStyle = '#7d9a32';
  ctx.fill();
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(ox + r * 0.58, 0, r * 0.36, 0, TAU);
  ctx.fillStyle = '#e0402a';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(ox - r * 0.25, -r * 0.4, r * 0.32, r * 0.16, 0, 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fill();
}

// ---------- 3. Смоломёт: янтарный сгусток ----------
function drawResinBlob(ctx: Ctx, g: Game, s: Shot, x: number, y: number, dpr: number): void {
  const cam = g.cam;
  const def = WEAPONS.resin;
  const t = s.tier;
  const k = cam.S * (1 + t * 0.12);
  const col = def.colors[t];
  const kk = Math.min(1, s.age / s.dur);
  // капли-хвост в прошлых точках дуги, отстают и стекают вниз
  screen(ctx, dpr);
  ctx.lineWidth = OL;
  ctx.strokeStyle = OUT;
  ctx.fillStyle = col;
  const n = 3 + (t >> 1);
  for (let i = 1; i <= n; i++) {
    const q = kk - i * 0.06;
    if (q <= 0) break;
    arcAt(cam, s, q);
    ctx.beginPath();
    ctx.arc(PX, PY + i * i * 1.3 * k, (3.6 - i * 0.6) * k, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }
  // сгусток носом вперёд, дрожит
  local(ctx, dpr, x, y, DX, DY, k);
  const w = Math.sin(s.age * 34) * 0.12;
  ctx.scale(1 + w, 1 - w);
  ctx.lineWidth = OL / k;
  ctx.beginPath();
  ctx.moveTo(-14, 0);
  ctx.quadraticCurveTo(-4, -6.4, 0, -6.2);
  ctx.arc(0, 0, 6.2, -Math.PI / 2, Math.PI / 2);
  ctx.quadraticCurveTo(-4, 6.4, -14, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-1, 0.8, 3.8, 2.7, 0, 0, TAU);
  ctx.fillStyle = def.core;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(2.2, -2.8, 1.7, 1, -0.4, 0, TAU);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  // смола горит: язычки стоят вертикально
  screen(ctx, dpr);
  ctx.lineWidth = OL * 0.8;
  flame(ctx, x - 2 * k, y - 4 * k, (9 + t) * k, g.time * 20 + s.u0, '#ff7a2e', '#ffe14a');
  flame(ctx, x + 3 * k, y - 3 * k, (6 + t) * k, g.time * 23 + 2, '#ff7a2e', '#ffe14a');
}

/** Горящая лужа смолы: язычки пламени стоят в кляксе, растут и гаснут. */
function drawResinFlames(ctx: Ctx, g: Game, f: Field, dpr: number): void {
  const cam = g.cam;
  const k = f.t / f.dur;
  // вспыхивает сразу, гаснет к концу
  const life = Math.min(1, k * 7) * (k < 0.6 ? 1 : Math.max(0, 1 - (k - 0.6) / 0.4));
  const seed = f.u * 0.37 + f.v * 0.91;
  screen(ctx, dpr);
  ctx.lineWidth = OL;
  ctx.strokeStyle = OUT;
  const n = 5 + f.tier;
  for (let i = 0; i < n; i++) {
    const a = seed * 2 + i * 2.4;
    const d = f.r * 0.6 * Math.sqrt(hash(seed + i * 3.1));
    const u = f.u + Math.cos(a) * d;
    const v = f.v + Math.sin(a) * d;
    const h = (18 + 14 * hash(seed + i)) * cam.S * life * (1 + 0.12 * f.tier);
    flame(ctx, cam.sx(u, v), cam.sy(u, v), h, g.time * 18 + i * 2, WEAPONS.resin.colors[f.tier], '#ffe14a');
  }
}

// ---------- 5. Бабушкин тапок ----------
function drawSlipper(ctx: Ctx, g: Game, s: Shot, x: number, y: number, dpr: number): void {
  const def = WEAPONS.slipper;
  const t = s.tier;
  const k = g.cam.S * (1.2 + t * 0.1);
  const a = s.age * 22 + s.u0 * 0.1;
  local(ctx, dpr, x, y, Math.cos(a), Math.sin(a), k);
  // вихрь от вращения
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.arc(0, 0, 17, -2.7, -1.2);
  ctx.moveTo(Math.cos(0.44) * 17, Math.sin(0.44) * 17);
  ctx.arc(0, 0, 17, 0.44, 1.94);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.lineWidth = OL / k;
  ctx.strokeStyle = OUT;
  // тапок сбоку — самый узнаваемый силуэт: плоская подошва и пухлый нос в клетку
  // подошва
  ctx.beginPath();
  ctx.roundRect(-14, 2, 29, 4.4, 2.2);
  ctx.fillStyle = '#a0785a';
  ctx.fill();
  ctx.stroke();
  // стелька у открытой пятки
  ctx.beginPath();
  ctx.roundRect(-13, -0.6, 14, 3, 1.5);
  ctx.fillStyle = '#f4e2c4';
  ctx.fill();
  ctx.stroke();
  // верх в клетку
  ctx.beginPath();
  ctx.moveTo(-4, 2.2);
  ctx.bezierCurveTo(-4, -9, 9, -12, 15, 0.5);
  ctx.quadraticCurveTo(15.6, 2.2, 13.5, 2.2);
  ctx.closePath();
  ctx.fillStyle = def.colors[t];
  ctx.fill();
  ctx.stroke();
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  for (const cx of [0, 4.5, 9, 13.5]) {
    ctx.moveTo(cx, -10);
    ctx.lineTo(cx + 2, 3);
  }
  ctx.moveTo(-5, -4.2);
  ctx.lineTo(16, -4.2);
  ctx.moveTo(-5, -0.6);
  ctx.lineTo(16, -0.6);
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = 'rgba(30,10,0,0.32)';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(2.2, -10);
  ctx.lineTo(4.2, 3);
  ctx.moveTo(11.2, -10);
  ctx.lineTo(13.2, 3);
  ctx.moveTo(-5, -2.4);
  ctx.lineTo(16, -2.4);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.stroke();
  ctx.restore();
  // помпон на носу (со ступени 2)
  if (t >= 2) {
    ctx.beginPath();
    ctx.arc(7, -6.8, 3.4, 0, TAU);
    ctx.fillStyle = t === 3 ? '#ff5a8a' : '#ffffff';
    ctx.fill();
    ctx.lineWidth = OL / k;
    ctx.strokeStyle = OUT;
    ctx.stroke();
  }
}

// ---------- 6. Гусь возмездия ----------
function drawGoose(ctx: Ctx, g: Game, s: Shot, x: number, y: number, dpr: number): void {
  const def = WEAPONS.goose;
  const t = s.tier;
  const S = g.cam.S;
  const k = S * (1 + t * 0.08);
  const col = def.colors[t];
  // смотрит по полёту: отражаем по горизонтали и чуть наклоняем, чтобы не летал вверх ногами
  const fx = DX >= 0 ? 1 : -1;
  const tilt = Math.max(-0.7, Math.min(0.7, Math.atan2(DY, Math.abs(DX))));
  ctx.setTransform(dpr, 0, 0, dpr, dpr * x, dpr * y);
  ctx.scale(fx * k, k);
  ctx.rotate(tilt);
  const peck = s.wait > 0;
  const beak = t >= 2 ? '#d8401a' : '#ff9a2e';
  // лапы
  ctx.beginPath();
  ctx.moveTo(-3, 4);
  ctx.lineTo(-11, 8.5);
  ctx.moveTo(0, 5);
  ctx.lineTo(-8, 10.5);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = beak;
  ctx.stroke();
  ctx.lineWidth = OL / k;
  ctx.strokeStyle = OUT;
  // тело с хвостом
  ctx.beginPath();
  ctx.ellipse(-2, 0, 11, 6.6, -0.12, 0, TAU);
  ctx.moveTo(-10, -3);
  ctx.lineTo(-17.5, -6.5);
  ctx.lineTo(-11.5, 2.5);
  ctx.fillStyle = col;
  ctx.fill();
  ctx.stroke();
  // шея: толстый штрих с контуром
  const nk = peck ? 3 : 0;
  ctx.beginPath();
  ctx.moveTo(5, -2);
  ctx.quadraticCurveTo(13 + nk, -3, 12 + nk, -11 + nk);
  ctx.lineWidth = 5.4 + (2 * OL) / k;
  ctx.stroke();
  ctx.lineWidth = 5.4;
  ctx.strokeStyle = col;
  ctx.stroke();
  ctx.lineWidth = OL / k;
  ctx.strokeStyle = OUT;
  // голова
  const hx = 13 + nk;
  const hy = -13 + nk;
  ctx.beginPath();
  ctx.arc(hx, hy, 4.4, 0, TAU);
  ctx.fillStyle = col;
  ctx.fill();
  ctx.stroke();
  // клюв: при клевке раскрыт
  const op = peck ? 2.6 : 0.3;
  ctx.beginPath();
  ctx.moveTo(hx + 3, hy - 2);
  ctx.lineTo(hx + 10, hy + 0.3 - op);
  ctx.lineTo(hx + 3.5, hy + 0.6);
  ctx.lineTo(hx + 9, hy + 1 + op);
  ctx.lineTo(hx + 3, hy + 2.4);
  ctx.closePath();
  ctx.fillStyle = beak;
  ctx.fill();
  ctx.stroke();
  // глаз и злая бровь
  ctx.beginPath();
  ctx.arc(hx + 1.4, hy - 0.8, 1.1, 0, TAU);
  ctx.fillStyle = OUT;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(hx - 1.4, hy - 4);
  ctx.lineTo(hx + 3.4, hy - 1.9);
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // крыло машет: сплющивается по вертикали, на взмахе вниз переворачивается
  const flap = Math.sin(s.age * 26 + s.u0 * 0.1);
  ctx.save();
  ctx.translate(1, -3);
  ctx.scale(1, 0.3 + 0.9 * flap);
  ctx.beginPath();
  ctx.moveTo(3, 0);
  ctx.quadraticCurveTo(-3, -13, -16, -10);
  ctx.quadraticCurveTo(-8, -2, 3, 0);
  ctx.fillStyle = mix(col, '#9aa0aa', 0.25);
  ctx.fill();
  ctx.lineWidth = OL / k;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-5, -5);
  ctx.lineTo(-12, -8.5);
  ctx.moveTo(-3, -2.5);
  ctx.lineTo(-10, -4.5);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(40,30,20,0.35)';
  ctx.stroke();
  ctx.restore();
  if (peck) drawPeck(ctx, g, s, x, y, dpr, fx);
}

/** Перья и «ГА!» сразу после клевка. */
function drawPeck(ctx: Ctx, g: Game, s: Shot, x: number, y: number, dpr: number, fx: number): void {
  const S = g.cam.S;
  const p = 1 - s.wait / PECK_WAIT;
  screen(ctx, dpr);
  ctx.globalAlpha = 1 - p * 0.5;
  const fk = S * 1.35;
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + s.pecks * 0.9;
    const d = (10 + p * 20) * S;
    const rot = a + p * 4;
    local(ctx, dpr, x + Math.cos(a) * d, y + Math.sin(a) * d + p * p * 8 * S, Math.cos(rot), Math.sin(rot), fk);
    // перо: лопасть и стержень
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.quadraticCurveTo(-1, -3.4, 6, 0);
    ctx.quadraticCurveTo(-1, 3.4, -6, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 1.1 / fk;
    ctx.strokeStyle = OUT;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-7.5, 0);
    ctx.lineTo(4, 0);
    ctx.lineWidth = 0.8 / fk;
    ctx.stroke();
  }
  screen(ctx, dpr);
  text(ctx, 'ГА!', x + fx * 14 * S, y - 22 * S, 12 * S, '#ffffff', { lw: 3 });
  ctx.globalAlpha = 1;
}

// ---------- 7. Сосулька судьбы ----------
function drawIcicle(ctx: Ctx, g: Game, s: Shot, x: number, y: number, dpr: number): void {
  const def = WEAPONS.icicle;
  const t = s.tier;
  const k = g.cam.S * (1.15 + t * 0.1);
  local(ctx, dpr, x, y, DX, DY, k);
  // морозный клин
  ctx.globalAlpha = 0.4;
  ctx.beginPath();
  ctx.moveTo(-6, -2.8);
  ctx.lineTo(-30 - t * 5, 0);
  ctx.lineTo(-6, 2.8);
  ctx.fillStyle = def.colors[t];
  ctx.fill();
  // искрящийся след: звёздочки мерцают
  ctx.globalAlpha = 1;
  ctx.beginPath();
  const n = 3 + t;
  for (let i = 0; i < n; i++) {
    const tw = 0.45 + 0.55 * Math.abs(Math.sin(g.time * 19 + i * 1.9 + s.du * 3));
    sparkle(ctx, -12 - i * 7, Math.sin(i * 2.3 + s.age * 40) * 3.4, (3.2 - i * 0.35) * tw);
  }
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  // осколок
  ctx.lineWidth = OL / k;
  ctx.strokeStyle = OUT;
  ctx.beginPath();
  ctx.moveTo(13, 0);
  ctx.lineTo(3, -3.9);
  ctx.lineTo(-7, -2.7);
  ctx.lineTo(-11, 0);
  ctx.lineTo(-7, 2.7);
  ctx.lineTo(3, 3.9);
  ctx.closePath();
  ctx.fillStyle = mix(def.colors[t], '#3a8ad8', 0.3);
  ctx.fill();
  ctx.stroke();
  // светлая грань и блик
  ctx.beginPath();
  ctx.moveTo(13, 0);
  ctx.lineTo(3, -3.9);
  ctx.lineTo(-7, -2.7);
  ctx.lineTo(0, -0.3);
  ctx.closePath();
  ctx.fillStyle = def.core;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-5, 1.4);
  ctx.lineTo(6, 1.2);
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
}

// ---------- 10. Кот в мешке ----------
function drawCatBag(ctx: Ctx, g: Game, s: Shot, x: number, y: number, dpr: number): void {
  const def = WEAPONS.catbag;
  const t = s.tier;
  const k = g.cam.S * (1.4 + t * 0.1);
  const col = def.colors[t];
  const fur = '#6a6a74';
  // мешок кувыркается и брыкается
  const a = Math.sin(s.age * 9) * 0.45 + s.age * 2.5;
  local(ctx, dpr, x, y, Math.cos(a), Math.sin(a), k);
  const tw = Math.sin(s.age * 30);
  // хвост из дырки
  ctx.beginPath();
  ctx.moveTo(7, 6);
  ctx.quadraticCurveTo(16, 7, 14 + tw * 2.5, -2);
  ctx.lineWidth = 3.4 + (2 * OL) / k;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.lineWidth = 3.4;
  ctx.strokeStyle = fur;
  ctx.stroke();
  // уши пробили мешок
  ctx.lineWidth = OL / k;
  ctx.strokeStyle = OUT;
  ctx.beginPath();
  ctx.moveTo(-8, -2.5);
  ctx.lineTo(-11.5 - tw, -11);
  ctx.lineTo(-3, -6.5);
  ctx.moveTo(8, -2.5);
  ctx.lineTo(11.5 + tw, -11);
  ctx.lineTo(3, -6.5);
  ctx.fillStyle = fur;
  ctx.fill();
  ctx.stroke();
  // мешок
  ctx.beginPath();
  ctx.moveTo(-3.5, -8);
  ctx.quadraticCurveTo(-11.5, -4, -10.5, 4);
  ctx.quadraticCurveTo(-9.5, 11.5, 0, 11.5);
  ctx.quadraticCurveTo(9.5, 11.5, 10.5, 4);
  ctx.quadraticCurveTo(11.5, -4, 3.5, -8);
  ctx.closePath();
  ctx.fillStyle = col;
  ctx.fill();
  ctx.stroke();
  // горловина с оборкой и верёвкой
  ctx.beginPath();
  ctx.moveTo(-3.8, -8);
  ctx.lineTo(-5.5, -12.5);
  ctx.lineTo(-1.5, -10);
  ctx.lineTo(0.5, -13.2);
  ctx.lineTo(2, -10);
  ctx.lineTo(5.5, -12.5);
  ctx.lineTo(3.8, -8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-4.5, -7.8);
  ctx.lineTo(4.5, -7.8);
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = '#7a4a24';
  ctx.stroke();
  // знак вопроса: что внутри — неизвестно
  ctx.font = `900 11px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = OUT;
  ctx.fillText('?', 0, 3);
}

/** Взрыв кота в мешке над землёй: бабах, лёд, огонь или ор (по f.variant). */
function drawCatBlastAir(ctx: Ctx, g: Game, f: Field, dpr: number): void {
  const cam = g.cam;
  const S = cam.S;
  const k = f.t / f.dur;
  const x = cam.sx(f.u, f.v);
  const y = cam.sy(f.u, f.v);
  const seed = f.u * 0.41 + f.v * 0.77;
  screen(ctx, dpr);
  ctx.lineWidth = OL;
  ctx.strokeStyle = OUT;
  if (f.variant === 0) {
    // бабах: огненный шар и белая звезда
    const q = Math.min(1, k * 1.4);
    ctx.globalAlpha = 1 - q;
    ctx.beginPath();
    ctx.arc(x, y - 16 * S, f.r * S * 0.5 * (0.6 + 0.5 * easeOutCubic(q)), 0, TAU);
    ctx.fillStyle = '#ffb03a';
    ctx.fill();
    const r = f.r * S * 0.55 * (1 - q * 0.6);
    starPath(ctx, x, y - 16 * S, r, r * 0.4, 9, seed);
    ctx.fillStyle = '#fff6c0';
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (f.variant === 1) {
    // лёд: кристаллы вырастают из земли
    const grow = easeOutBack(Math.min(1, k * 5));
    ctx.globalAlpha = k < 0.7 ? 1 : Math.max(0, 1 - (k - 0.7) / 0.3);
    // кристаллы — одним путём (контуры поверх заливки дают грани), затем светлые грани
    ctx.beginPath();
    for (let i = 0; i < 7; i++) iceCrystal(ctx, cam, f, i, seed, grow, false);
    ctx.fillStyle = '#8ad0ff';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < 7; i++) iceCrystal(ctx, cam, f, i, seed, grow, true);
    ctx.fillStyle = '#e8f8ff';
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (f.variant === 2) {
    // огонь: столбы пламени
    const life = Math.sin(Math.min(1, k * 1.1) * Math.PI);
    for (let i = 0; i < 6; i++) {
      const a = seed + i * 2.4;
      const d = f.r * 0.6 * Math.sqrt(hash(seed + i * 1.7));
      const u = f.u + Math.cos(a) * d;
      const v = f.v + Math.sin(a) * d;
      flame(ctx, cam.sx(u, v), cam.sy(u, v), (18 + 14 * hash(seed + i)) * S * life, g.time * 16 + i * 2, '#ff5a2e', '#ffd23f');
    }
  } else drawCatYowl(ctx, g, f, x, y, dpr);
}

/** Ледяной кристалл i, стоит на земле внутри взрыва (подпуть); facet — только светлая грань. */
function iceCrystal(ctx: Ctx, cam: Camera, f: Field, i: number, seed: number, grow: number, facet: boolean): void {
  const S = cam.S;
  const a = Math.PI * 1.1 + (i / 7) * Math.PI * 0.8 + (i % 2) * Math.PI;
  const d = f.r * (0.25 + 0.4 * hash(seed + i * 1.3));
  const cx = cam.sx(f.u + Math.cos(a) * d, f.v + Math.sin(a) * d);
  const cy = cam.sy(f.u + Math.cos(a) * d, f.v + Math.sin(a) * d);
  const h = (24 + 18 * hash(seed + i)) * S * grow;
  const w = (6 + 3 * hash(i + seed * 2)) * S;
  const lean = (i - 3) * 2.5 * S;
  if (facet) {
    ctx.moveTo(cx - w * 0.8, cy - 1);
    ctx.lineTo(cx - w * 0.6 + lean * 0.6, cy - h * 0.68);
    ctx.lineTo(cx + lean, cy - h + 1);
    ctx.lineTo(cx - w * 0.1 + lean * 0.3, cy - h * 0.3);
  } else {
    ctx.moveTo(cx - w, cy);
    ctx.lineTo(cx - w * 0.75 + lean * 0.6, cy - h * 0.7);
    ctx.lineTo(cx + lean, cy - h);
    ctx.lineTo(cx + w * 0.75 + lean * 0.6, cy - h * 0.7);
    ctx.lineTo(cx + w, cy);
  }
  ctx.closePath();
}

/** Ор: кошачья морда орёт над местом взрыва и дрожит. */
function drawCatYowl(ctx: Ctx, g: Game, f: Field, x: number, y: number, dpr: number): void {
  const S = g.cam.S;
  const k = f.t / f.dur;
  const pop = easeOutBack(Math.min(1, k / 0.25));
  const sc = S * 1.6 * pop;
  if (sc <= 0.01) return;
  const jx = Math.sin(g.time * 90) * 1.2;
  ctx.globalAlpha = k < 0.7 ? 1 : Math.max(0, 1 - (k - 0.7) / 0.3);
  ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * (x + jx * S), dpr * (y - 44 * S));
  ctx.lineWidth = OL / sc;
  ctx.strokeStyle = OUT;
  const fur = '#8a8a96';
  // уши прижаты в стороны
  ctx.beginPath();
  ctx.moveTo(-9, -8);
  ctx.lineTo(-19, -14);
  ctx.lineTo(-13, -1);
  ctx.moveTo(9, -8);
  ctx.lineTo(19, -14);
  ctx.lineTo(13, -1);
  ctx.fillStyle = fur;
  ctx.fill();
  ctx.stroke();
  // голова
  ctx.beginPath();
  ctx.ellipse(0, 0, 15, 13, 0, 0, TAU);
  ctx.fill();
  ctx.stroke();
  // глаза-блюдца
  ctx.beginPath();
  ctx.arc(-6, -4, 4.2, 0, TAU);
  ctx.moveTo(10.2, -4);
  ctx.arc(6, -4, 4.2, 0, TAU);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-6, -4, 1.2, 0, TAU);
  ctx.moveTo(7.2, -4);
  ctx.arc(6, -4, 1.2, 0, TAU);
  ctx.fillStyle = OUT;
  ctx.fill();
  // пасть нараспашку
  const open = 1 + 0.15 * Math.sin(g.time * 40);
  ctx.beginPath();
  ctx.ellipse(0, 6, 5.5, 5.2 * open, 0, 0, TAU);
  ctx.fillStyle = '#5a1a2a';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 9, 3, 1.8, 0, 0, TAU);
  ctx.fillStyle = '#ff7a9a';
  ctx.fill();
  // клыки
  ctx.beginPath();
  ctx.moveTo(-3.2, 1.6);
  ctx.lineTo(-2.2, 4.4);
  ctx.lineTo(-1.2, 1.4);
  ctx.moveTo(3.2, 1.6);
  ctx.lineTo(2.2, 4.4);
  ctx.lineTo(1.2, 1.4);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  // усы
  ctx.beginPath();
  ctx.moveTo(-8, 3);
  ctx.lineTo(-20, 0);
  ctx.moveTo(-8, 5);
  ctx.lineTo(-20, 6);
  ctx.moveTo(8, 3);
  ctx.lineTo(20, 0);
  ctx.moveTo(8, 5);
  ctx.lineTo(20, 6);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

// ---------- 11. Меч-кладенец: рубящая волна ----------
function drawSwordWave(ctx: Ctx, g: Game, s: Shot, dpr: number): void {
  const def = WEAPONS.sword;
  const t = s.tier;
  const k = s.age / Math.max(0.01, s.age + s.life);
  const fade = 1 - k * k;
  const W = s.hitR * (0.55 + 0.45 * Math.min(1, k * 6));
  // волна лежит в горизонтальной плоскости над землёй: ширина совпадает с зоной удара
  world(ctx, g.cam.S, dpr, FLY_Z * 0.6);
  ctx.translate(s.u, s.v);
  ctx.rotate(Math.atan2(s.dv, s.du));
  // светящаяся кайма и призрачный шлейф — в цвет ступени с голубым отливом стали
  const glow = mix(def.colors[t], '#5a9cff', 0.45);
  ctx.fillStyle = glow;
  for (let i = 2; i >= 1; i--) {
    ctx.globalAlpha = fade * 0.22 * (3 - i);
    crescent(ctx, -i * 13, W * (1 - i * 0.08), 0.5, 0.15);
    ctx.fill();
  }
  ctx.globalAlpha = fade * 0.5;
  crescent(ctx, 2, W * 1.08, 0.7, -0.05);
  ctx.fill();
  ctx.globalAlpha = fade * 0.95;
  crescent(ctx, 0, W, 0.55, 0.08);
  ctx.fillStyle = def.colors[t];
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = OUT;
  ctx.globalAlpha = fade * 0.55;
  ctx.stroke();
  ctx.globalAlpha = fade;
  crescent(ctx, 3, W * 0.82, 0.5, 0.26);
  ctx.fillStyle = def.core;
  ctx.fill();
  // искры на концах
  ctx.beginPath();
  sparkle(ctx, -W * 0.35, -W, 5 + t, k * 6);
  sparkle(ctx, -W * 0.35, W, 5 + t, -k * 6);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** Серп поперёк оси X, выпуклостью вперёд: концы в (ox − 0.35W, ±W). */
function crescent(ctx: Ctx, ox: number, W: number, outer: number, inner: number): void {
  ctx.beginPath();
  ctx.moveTo(ox - W * 0.35, -W);
  ctx.quadraticCurveTo(ox + W * outer, 0, ox - W * 0.35, W);
  ctx.quadraticCurveTo(ox + W * inner, 0, ox - W * 0.35, -W);
  ctx.closePath();
}

// ---------- 13. Бластер «Гарантия истекла»: плазма ----------
function drawPlasma(ctx: Ctx, g: Game, s: Shot, x: number, y: number, dpr: number): void {
  const def = WEAPONS.blaster;
  const t = s.tier;
  const k = g.cam.S * (1.3 + t * 0.08);
  const col = def.colors[t];
  local(ctx, dpr, x, y, DX, DY, k);
  const pul = 1 + 0.12 * Math.sin(g.time * 40 + s.du * 9);
  ctx.globalAlpha = 0.4;
  ctx.beginPath();
  ctx.arc(0, 0, 8.5 * pul, 0, TAU);
  ctx.fillStyle = col;
  ctx.fill();
  ctx.globalAlpha = 1;
  // хвост-капля
  const L = 15 + t * 2;
  const r = 3.8;
  ctx.beginPath();
  ctx.moveTo(-L, 0);
  ctx.quadraticCurveTo(-L * 0.3, -r, 0, -r);
  ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
  ctx.quadraticCurveTo(-L * 0.3, r, -L, 0);
  ctx.closePath();
  ctx.fillStyle = col;
  ctx.fill();
  ctx.lineWidth = OL / k;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0.6, 0, 2.6, 0, TAU);
  ctx.fillStyle = def.core;
  ctx.fill();
}

// ---------- 15. Рельсотрон из трамвая: кусок рельса ----------
function drawRail(ctx: Ctx, g: Game, s: Shot, x: number, y: number, dpr: number): void {
  const def = WEAPONS.rail;
  const t = s.tier;
  const k = g.cam.S;
  const L = 20 + t * 2;
  local(ctx, dpr, x, y, DX, DY, k);
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.roundRect(-L - 5, -7.5, 2 * L + 10, 15, 7.5);
  ctx.fillStyle = def.colors[t];
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.lineWidth = OL / k;
  ctx.strokeStyle = OUT;
  // оторванные вместе с рельсом шпалы
  ctx.beginPath();
  ctx.rect(-L * 0.62 - 3, -9, 6, 18);
  ctx.rect(L * 0.38 - 3, -9, 6, 18);
  ctx.fillStyle = '#8a5a32';
  ctx.fill();
  ctx.stroke();
  // подошва
  ctx.beginPath();
  ctx.rect(-L, -4.2, 2 * L, 8.4);
  ctx.fillStyle = '#5c626e';
  ctx.fill();
  ctx.stroke();
  // начищенная головка
  ctx.beginPath();
  ctx.rect(-L, -1.8, 2 * L, 3.6);
  ctx.fillStyle = '#e0e6ee';
  ctx.fill();
  // болты стыка
  ctx.beginPath();
  for (const bx of [-L * 0.62, L * 0.38]) {
    dot(ctx, bx, -3, 1);
    dot(ctx, bx, 3, 1);
  }
  ctx.fillStyle = OUT;
  ctx.fill();
  // раскалённый торец спереди
  ctx.beginPath();
  ctx.rect(L - 3, -4.2, 3, 8.4);
  ctx.fillStyle = '#ffb03a';
  ctx.fill();
}

// ---------- 16. Шар сингулярности в полёте ----------
function drawHoleOrb(ctx: Ctx, g: Game, s: Shot, x: number, y: number, dpr: number): void {
  const def = WEAPONS.hole;
  const t = s.tier;
  const S = g.cam.S;
  const r = 7.5 * S * (1 + t * 0.08);
  const col = def.colors[t];
  screen(ctx, dpr);
  ctx.globalAlpha = 0.35;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.8, 0, TAU);
  ctx.fillStyle = col;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = def.core;
  ctx.fill();
  ctx.lineWidth = 2.4 * S;
  ctx.strokeStyle = col;
  ctx.stroke();
  // вихрь внутри
  const a = s.age * 9;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.55, a, a + 2.2);
  ctx.lineWidth = 1.6 * S;
  ctx.strokeStyle = '#ffd0ff';
  ctx.stroke();
  // спутник на горизонтальной орбите (орбита — эллипс по правилу перспективы)
  const oa = s.age * 11;
  const sx = Math.cos(oa) * groundRx(r * 1.9);
  const sy = Math.sin(oa) * groundRy(r * 1.9);
  ctx.beginPath();
  ctx.arc(x + sx, y + sy, 1.8 * S, 0, TAU);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
}

// ---------- 17. Ядрёна шишка: боеголовка ----------
function drawNukeCone(ctx: Ctx, g: Game, s: Shot, x: number, y: number, dpr: number): void {
  const cam = g.cam;
  const def = WEAPONS.nuke;
  const t = s.tier;
  const col = def.colors[t];
  const k = cam.S * (1.1 + t * 0.1);
  const kk = Math.min(1, s.age / s.dur);
  // дымный след в прошлых точках дуги
  screen(ctx, dpr);
  ctx.fillStyle = '#e8e8e0';
  for (let i = 1; i <= 3; i++) {
    const q = kk - i * 0.05;
    if (q <= 0) break;
    arcAt(cam, s, q);
    ctx.globalAlpha = 0.45 - i * 0.1;
    ctx.beginPath();
    ctx.arc(PX, PY, (3 + i * 1.6) * k, 0, TAU);
    ctx.fill();
  }
  local(ctx, dpr, x, y, DX, DY, k);
  // ядовитый ореол пульсирует
  ctx.globalAlpha = 0.3 + 0.15 * Math.sin(g.time * 20);
  ctx.beginPath();
  ctx.arc(0, 0, 15, 0, TAU);
  ctx.fillStyle = col;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.lineWidth = OL / k;
  ctx.strokeStyle = OUT;
  // стабилизаторы
  ctx.beginPath();
  ctx.moveTo(-8, -3.5);
  ctx.lineTo(-15.5, -9);
  ctx.lineTo(-13.5, -1);
  ctx.closePath();
  ctx.moveTo(-8, 3.5);
  ctx.lineTo(-15.5, 9);
  ctx.lineTo(-13.5, 1);
  ctx.closePath();
  ctx.fillStyle = '#8a929e';
  ctx.fill();
  ctx.stroke();
  // шишка
  ctx.beginPath();
  ctx.ellipse(0, 0, 11.5, 7.5, 0, 0, TAU);
  ctx.fillStyle = '#9a6232';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  for (const j of [-7, -3.5]) {
    ctx.moveTo(j - 2, -6);
    ctx.lineTo(j + 1.5, 0);
    ctx.lineTo(j - 2, 6);
  }
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = '#5a3618';
  ctx.stroke();
  // знак опасности
  const cx = 3.5;
  ctx.beginPath();
  ctx.arc(cx, 0, 4.8, 0, TAU);
  ctx.fillStyle = '#ffd23f';
  ctx.fill();
  ctx.lineWidth = OL / k;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = -Math.PI / 2 + (i * TAU) / 3;
    ctx.moveTo(cx + Math.cos(a - 0.5) * 1.3, Math.sin(a - 0.5) * 1.3);
    ctx.arc(cx, 0, 3.9, a - 0.5, a + 0.5);
    ctx.arc(cx, 0, 1.3, a + 0.5, a - 0.5, true);
    ctx.closePath();
  }
  dot(ctx, cx, 0, 0.8);
  ctx.fillStyle = OUT;
  ctx.fill();
  // светящийся нос
  ctx.beginPath();
  ctx.arc(11, 0, 2.4, 0, TAU);
  ctx.fillStyle = col;
  ctx.fill();
  ctx.stroke();
}

/** Клубы шляпки гриба: смещения и радиусы в долях радиуса шляпки. */
const CAP_OX = [-0.62, 0.62, -0.3, 0.3, 0, 0];
const CAP_OY = [0.05, 0.05, -0.38, -0.38, 0.08, -0.55];
const CAP_R = [0.55, 0.55, 0.6, 0.6, 0.62, 0.55];

/** Дуга клубов дыма, стоящих на земле по эллипсу радиуса ring (px) от угла a0 до a1. Контур только снаружи. */
function puffArc(ctx: Ctx, x: number, y: number, ring: number, pr: number, a0: number, a1: number, n: number, fill: string, seed: number): void {
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = a0 + ((i + 0.5) / n) * (a1 - a0);
    dot(ctx, x + Math.cos(a) * groundRx(ring), y + Math.sin(a) * groundRy(ring) - pr * 0.45, pr * (0.8 + 0.35 * hash(i + seed)));
  }
  ctx.lineWidth = OUTLINE_PX * 2;
  ctx.stroke();
  ctx.fillStyle = fill;
  ctx.fill();
}

/** Ядерный гриб: вспышка, затем ножка и шляпка растут и тают. Стоит вертикально. */
function drawNukeCloud(ctx: Ctx, g: Game, f: Field, dpr: number): void {
  const cam = g.cam;
  const S = cam.S;
  const t = f.tier;
  const col = WEAPONS.nuke.colors[t];
  const k = f.t / f.dur;
  const x = cam.sx(f.u, f.v);
  const y = cam.sy(f.u, f.v);
  screen(ctx, dpr);
  // вспышка
  if (k < 0.16) {
    const q = k / 0.16;
    ctx.globalAlpha = 1 - q;
    ctx.beginPath();
    ctx.arc(x, y - 30 * S, (36 + 70 * easeOutCubic(q)) * S, 0, TAU);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
  const grow = easeOutCubic(Math.min(1, k / 0.45));
  let fade = k < 0.72 ? 1 : Math.max(0, 1 - (k - 0.72) / 0.28);
  if (fade <= 0) return;
  const H = (120 + 16 * t) * S * grow * (1 + 0.15 * k);
  const capR = (40 + 6 * t) * S * (0.4 + 0.6 * grow);
  const wb = (26 + 3 * t) * S * (0.6 + 0.4 * grow);
  const wt = (12 + t) * S;
  const top = y - H;
  const stem = mix(col, '#fff6c0', 0.45);
  const under = mix(col, OUT, 0.45);
  const shade = mix(col, '#6a7a8a', 0.3);
  const dust = mix(col, '#b8a888', 0.55);
  // гриб не должен прятать бобра: если тот за грибом — гриб полупрозрачный
  const hx = cam.sx(g.hero.u, g.hero.v);
  const hy = cam.sy(g.hero.u, g.hero.v);
  if (Math.abs(hx - x) < capR * 1.3 + 20 * S && hy > top - capR && hy - 50 * S < y + 10 * S) fade *= 0.55;
  ctx.globalAlpha = fade;
  ctx.strokeStyle = OUT;
  // юбка пыли у основания: клубы стоят на земле по эллипсу и расползаются; задние — до ножки, передние — после
  const ring = wb * (1.2 + 0.9 * k);
  const pr = Math.max((12 + 2 * t) * S * (0.5 + 0.5 * grow), groundRx(ring) * 0.32);
  puffArc(ctx, x, y, ring, pr, Math.PI, TAU, 4, dust, t);
  // ножка
  ctx.lineWidth = OUTLINE_PX;
  ctx.beginPath();
  ctx.moveTo(x - wb, y);
  ctx.quadraticCurveTo(x - wt * 0.7, y - H * 0.45, x - wt, top);
  ctx.lineTo(x + wt, top);
  ctx.quadraticCurveTo(x + wt * 0.7, y - H * 0.45, x + wb, y);
  ctx.closePath();
  ctx.fillStyle = stem;
  ctx.fill();
  ctx.stroke();
  // тень на правом боку ножки — объём
  ctx.beginPath();
  ctx.moveTo(x + wb * 0.35, y);
  ctx.quadraticCurveTo(x + wt * 0.25, y - H * 0.45, x + wt * 0.35, top);
  ctx.lineTo(x + wt, top);
  ctx.quadraticCurveTo(x + wt * 0.7, y - H * 0.45, x + wb, y);
  ctx.closePath();
  ctx.fillStyle = shade;
  ctx.fill();
  // кольцо на ножке лежит горизонтально — эллипс по правилу перспективы
  groundEllipse(ctx, x, y - H * 0.5, groundRx(wt * 1.9));
  ctx.fillStyle = col;
  ctx.fill();
  ctx.stroke();
  puffArc(ctx, x, y, ring, pr, 0, Math.PI, 5, dust, t + 3);
  // шляпка: тёмная изнанка и клубы
  ctx.lineWidth = OUTLINE_PX;
  // изнанка шляпки — горизонтальный диск, поэтому эллипс по правилу перспективы
  groundEllipse(ctx, x, top + capR * 0.3, capR * 1.1);
  ctx.fillStyle = under;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < CAP_OX.length; i++) {
    dot(ctx, x + CAP_OX[i] * capR, top + CAP_OY[i] * capR, capR * (CAP_R[i] + 0.04 * Math.sin(g.time * 6 + i)));
  }
  ctx.lineWidth = OUTLINE_PX * 2;
  ctx.stroke();
  ctx.fillStyle = shade;
  ctx.fill();
  // освещённые клубы сверху-слева: шляпка двухтонная, читается и белой (на высшей ступени)
  ctx.beginPath();
  for (let i = 0; i < CAP_OX.length; i++) {
    dot(ctx, x + (CAP_OX[i] - 0.1) * capR, top + (CAP_OY[i] - 0.12) * capR, capR * (CAP_R[i] - 0.1 + 0.04 * Math.sin(g.time * 6 + i)));
  }
  ctx.fillStyle = col;
  ctx.fill();
  // блики
  ctx.globalAlpha = fade * 0.6;
  ctx.beginPath();
  dot(ctx, x - capR * 0.42, top - capR * 0.52, capR * 0.2);
  dot(ctx, x + capR * 0.02, top - capR * 0.78, capR * 0.13);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** Общая вспышка взрыва над землёй (Луна и прочие). */
function drawBlastAir(ctx: Ctx, g: Game, f: Field, dpr: number): void {
  const k = f.t / f.dur;
  if (k > 0.6) return;
  const q = k / 0.6;
  const cam = g.cam;
  const S = cam.S;
  const x = cam.sx(f.u, f.v);
  const y = cam.sy(f.u, f.v) - 12 * S;
  const r = (26 + 5 * f.tier) * S * (1 - q * 0.6);
  screen(ctx, dpr);
  ctx.globalAlpha = 1 - q;
  starPath(ctx, x, y, r, r * 0.38, 8, k * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.4, 0, TAU);
  ctx.fillStyle = WEAPONS[f.wid].colors[f.tier];
  ctx.fill();
  ctx.globalAlpha = 1;
}

// ---------- 9. Микроволновка: дуги-волны ----------
function drawMicroWave(ctx: Ctx, g: Game, f: Field, dpr: number): void {
  const cam = g.cam;
  const S = cam.S;
  const def = WEAPONS.micro;
  const t = f.tier;
  const k = Math.min(1, f.t / f.dur);
  const d = 14 + (f.r - 14) * k;
  const half = STREAM_HALF * (0.85 + 0.3 * k);
  const h = FLY_Z * 0.8;
  const col = mix(def.colors[t], '#ffe14a', k);
  // дуга лежит в горизонтальной плоскости на высоте h — как значок Wi-Fi в перспективе
  world(ctx, S, dpr, h);
  // тает к концу, но первые мгновения — в полную силу
  const al = k < 0.5 ? 1 : 1 - (k - 0.5) / 0.5;
  const w = (8 + t * 1.5) * (1 - 0.3 * k);
  ctx.beginPath();
  ctx.arc(f.u, f.v, d, f.a - half, f.a + half);
  ctx.globalAlpha = 0.7 * al;
  ctx.lineWidth = w + 2.6;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.globalAlpha = al;
  ctx.lineWidth = w;
  ctx.strokeStyle = col;
  ctx.stroke();
  ctx.lineWidth = w * 0.3;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  // сосиска, разогреваемая на лету (не в каждой волне); номер волны — по времени её рождения
  const seed = Math.round((g.time - f.t) * 30);
  if (hash(seed) > 0.4) {
    ctx.globalAlpha = al;
    const a = f.a + (hash(seed + 1) - 0.5) * 1.6 * half;
    const dd = d * 0.82;
    const sx = cam.sx(f.u + Math.cos(a) * dd, f.v + Math.sin(a) * dd);
    const sy = cam.sy(f.u + Math.cos(a) * dd, f.v + Math.sin(a) * dd) - h * S;
    const rot = seed + f.t * 12;
    const c = Math.cos(rot) * 4.4 * S;
    const s = Math.sin(rot) * 4.4 * S;
    screen(ctx, dpr);
    ctx.beginPath();
    ctx.moveTo(sx - c, sy - s);
    ctx.lineTo(sx + c, sy + s);
    ctx.lineWidth = 5 * S + 2 * OL;
    ctx.strokeStyle = OUT;
    ctx.stroke();
    ctx.lineWidth = 5 * S;
    ctx.strokeStyle = '#e0705a';
    ctx.stroke();
    ctx.lineWidth = 1.4 * S;
    ctx.strokeStyle = '#ffc0a8';
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// ---------- 8. Розетка Зевса: молния ----------
function drawLightning(ctx: Ctx, g: Game, z: Zap, dpr: number): void {
  const cam = g.cam;
  const S = cam.S;
  const def = WEAPONS.zeus;
  const t = z.tier;
  const a = Math.max(0, 1 - z.t / z.dur);
  const fr = Math.floor(z.t * 45);
  const np = z.pts.length >> 1;
  screen(ctx, dpr);
  // зубчатая ломаная: одна на все штрихи, дрожит раз в кадр-другой
  ctx.beginPath();
  let px = cam.sx(z.pts[0], z.pts[1]);
  let py = cam.sy(z.pts[0], z.pts[1]) - FLY_Z * S;
  ctx.moveTo(px, py);
  for (let j = 1; j < np; j++) {
    const qx = cam.sx(z.pts[j * 2], z.pts[j * 2 + 1]);
    const qy = cam.sy(z.pts[j * 2], z.pts[j * 2 + 1]) - FLY_Z * S;
    const dx = qx - px;
    const dy = qy - py;
    const L = Math.hypot(dx, dy) || 1;
    const nx = -dy / L;
    const ny = dx / L;
    const m = Math.max(2, Math.round(L / (14 * S)));
    const amp = Math.min(14 * S, L * 0.22) * (1 + t * 0.12);
    for (let i = 1; i < m; i++) {
      const fi = i / m;
      const o = (hash(j * 97 + i * 13 + fr * 7.3) - 0.5) * 2 * amp;
      const bx = px + dx * fi + nx * o;
      const by = py + dy * fi + ny * o;
      ctx.lineTo(bx, by);
      // ответвления (со ступени 1)
      if (t > 0 && hash(j * 31 + i * 17 + fr * 3.1) > 0.84 - t * 0.07) {
        const side = o > 0 ? 1 : -1;
        const bl = (9 + 7 * hash(i + fr)) * S;
        ctx.lineTo(bx + (dx / L) * bl * 0.5 + nx * side * bl * 0.5, by + (dy / L) * bl * 0.5 + ny * side * bl * 0.5);
        ctx.lineTo(bx + (dx / L) * bl * 0.7 + nx * side * bl, by + (dy / L) * bl * 0.7 + ny * side * bl);
        ctx.moveTo(bx, by);
      }
    }
    ctx.lineTo(qx, qy);
    px = qx;
    py = qy;
  }
  // молния гаснет не до конца: живёт доли секунды
  const al = 0.35 + 0.65 * a;
  ctx.globalAlpha = 0.35 * al;
  ctx.lineWidth = (20 + 4 * t) * S;
  ctx.strokeStyle = def.colors[t];
  ctx.stroke();
  ctx.globalAlpha = al;
  ctx.lineWidth = (9 + t) * S;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.lineWidth = (6.5 + t) * S;
  ctx.strokeStyle = def.colors[t];
  ctx.stroke();
  ctx.lineWidth = 2.4 * S;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  // вспышки в узлах
  ctx.beginPath();
  for (let j = 0; j < np; j++) {
    const r = (j === 0 ? 9 : 15 + 3 * t) * S * (0.55 + 0.45 * a);
    sparkle(ctx, cam.sx(z.pts[j * 2], z.pts[j * 2 + 1]), cam.sy(z.pts[j * 2], z.pts[j * 2 + 1]) - FLY_Z * S, r, z.t * 9 + j);
  }
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.globalAlpha = 1;
}

// ---------- 12. Дискошар: лучи и шар над бобром ----------
function ballPos(g: Game): void {
  const h = g.hero;
  const cam = g.cam;
  PX = cam.sx(h.u, h.v);
  PY = cam.sy(h.u, h.v) - (BALL_Z + Math.sin(g.time * 3) * 2) * cam.S;
}

function drawDiscoBeam(ctx: Ctx, g: Game, z: Zap, dpr: number): void {
  const cam = g.cam;
  const S = cam.S;
  const t = z.tier;
  const a = Math.max(0, 1 - z.t / z.dur);
  const col = WEAPONS.disco.colors[z.idx % 4];
  ballPos(g);
  const bx = PX;
  const by = PY;
  const ex = cam.sx(z.pts[2], z.pts[3]);
  const ey = cam.sy(z.pts[2], z.pts[3]) - FLY_Z * S;
  const dx = ex - bx;
  const dy = ey - by;
  const L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L;
  const ny = dx / L;
  const w0 = 2 * S;
  const w1 = (11 + t * 2) * S;
  screen(ctx, dpr);
  // конус света
  ctx.globalAlpha = 0.55 * a;
  ctx.beginPath();
  ctx.moveTo(bx + nx * w0, by + ny * w0);
  ctx.lineTo(ex + nx * w1, ey + ny * w1);
  ctx.lineTo(ex - nx * w1, ey - ny * w1);
  ctx.lineTo(bx - nx * w0, by - ny * w0);
  ctx.closePath();
  ctx.fillStyle = col;
  ctx.fill();
  // яркая середина
  ctx.globalAlpha = a;
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(ex, ey);
  ctx.lineWidth = 3.4 * S;
  ctx.strokeStyle = col;
  ctx.stroke();
  ctx.lineWidth = 1.4 * S;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  // блик-звезда на конце
  const r = (13 + 2 * t) * S * (0.6 + 0.4 * a);
  ctx.beginPath();
  ctx.arc(ex, ey, r * 0.42, 0, TAU);
  ctx.fillStyle = col;
  ctx.fill();
  ctx.beginPath();
  sparkle(ctx, ex, ey, r, z.idx * 0.7 + z.t * 8);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** Зеркальный шар висит над бобром, пока тот воюет дискошаром; вспыхивает, когда бьют лучи. */
function drawDiscoBall(ctx: Ctx, g: Game, dpr: number): void {
  const h = g.hero;
  if (h.weapon !== 'disco' || h.dead) return;
  let flash = 0;
  for (const z of g.zaps) if (z.wid === 'disco') flash = Math.max(flash, 1 - z.t / z.dur);
  if (!h.target && flash <= 0) return;
  const def = WEAPONS.disco;
  const S = g.cam.S;
  ballPos(g);
  const x = PX;
  const y = PY;
  const r = (11 + h.level * 0.8) * S * (1 + 0.15 * flash);
  screen(ctx, dpr);
  ctx.lineWidth = OL;
  ctx.strokeStyle = OUT;
  // нитка
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x, y - r - 12 * S);
  ctx.stroke();
  // шар
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = '#aeb8c8';
  ctx.fill();
  ctx.stroke();
  // зеркальные квадратики мигают цветами лучей
  const ph = Math.floor(g.time * 10);
  for (let i = 0; i < 4; i++) {
    const fx = x + (i % 2 === 0 ? -0.35 : 0.3) * r;
    const fy = y + (i < 2 ? -0.3 : 0.3) * r;
    ctx.fillStyle = def.colors[(i + ph) % 4];
    ctx.fillRect(fx - r * 0.18, fy - r * 0.18, r * 0.36, r * 0.36);
  }
  // сетка граней: меридиан крутится
  ctx.beginPath();
  ctx.ellipse(x, y, r * Math.abs(Math.cos(g.time * 3)) + 0.5, r, 0, 0, TAU);
  ctx.moveTo(x - r, y);
  ctx.lineTo(x + r, y);
  ctx.moveTo(x - r * 0.87, y - r * 0.5);
  ctx.lineTo(x + r * 0.87, y - r * 0.5);
  ctx.moveTo(x - r * 0.87, y + r * 0.5);
  ctx.lineTo(x + r * 0.87, y + r * 0.5);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(40,40,60,0.45)';
  ctx.stroke();
  // блик
  ctx.beginPath();
  ctx.ellipse(x - r * 0.4, y - r * 0.45, r * 0.25, r * 0.15, -0.6, 0, TAU);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  if (flash > 0) {
    ctx.globalAlpha = flash;
    ctx.beginPath();
    sparkle(ctx, x + r * 0.6, y - r * 0.6, r * 1.1 * flash, g.time * 5);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

// ---------- 14. Указка: луч ----------
function drawLaser(ctx: Ctx, g: Game, z: Zap, dpr: number): void {
  const cam = g.cam;
  const S = cam.S;
  const def = WEAPONS.pointer;
  const t = z.tier;
  // луч льётся непрерывно (новый каждые 0.07 с), поэтому гаснет не до нуля
  const a = 0.55 + 0.45 * Math.max(0, 1 - z.t / z.dur);
  // из лапы (на высоте выстрела) вниз до точки на земле у цели
  laserLanding(g, z);
  const x0 = cam.sx(z.pts[0], z.pts[1]);
  const y0 = cam.sy(z.pts[0], z.pts[1]) - FLY_Z * S;
  const x1 = cam.sx(LU, LV);
  const y1 = cam.sy(LU, LV);
  screen(ctx, dpr);
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  // ореол — в цвет ступени, сам луч всегда красный: это указка
  ctx.globalAlpha = 0.35 * a;
  ctx.lineWidth = (8 + t * 1.5) * S;
  ctx.strokeStyle = def.colors[t];
  ctx.stroke();
  ctx.globalAlpha = a;
  ctx.lineWidth = 3 * S;
  ctx.strokeStyle = LASER_RED;
  ctx.stroke();
  ctx.lineWidth = 1.2 * S;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  // яркая точка у дула
  ctx.beginPath();
  ctx.arc(x0, y0, 2.6 * S, 0, TAU);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.globalAlpha = 1;
}

// ---------- 15. Рельсотрон: светящийся след ----------
function drawRailTrail(ctx: Ctx, g: Game, z: Zap, dpr: number): void {
  const cam = g.cam;
  const S = cam.S;
  const def = WEAPONS.rail;
  const t = z.tier;
  const col = def.colors[t];
  const a = Math.max(0, 1 - z.t / z.dur);
  const x0 = cam.sx(z.pts[0], z.pts[1]);
  const y0 = cam.sy(z.pts[0], z.pts[1]) - FLY_Z * S;
  const x1 = cam.sx(z.pts[2], z.pts[3]);
  const y1 = cam.sy(z.pts[2], z.pts[3]) - FLY_Z * S;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L;
  const ny = dx / L;
  screen(ctx, dpr);
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.globalAlpha = 0.45 * a;
  ctx.lineWidth = (14 + 2 * t) * S * (0.6 + 0.4 * a);
  ctx.strokeStyle = col;
  ctx.stroke();
  ctx.globalAlpha = a;
  ctx.lineWidth = 3.5 * S * a + 0.5;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  // спираль вокруг следа расходится по мере угасания
  const n = Math.min(90, Math.floor(L / (5 * S)));
  const amp = (5 + t) * S * (1 + z.t * 5);
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    const o = Math.sin(i * 0.55 - z.t * 40) * amp;
    const px = x0 + dx * f + nx * o;
    const py = y0 + dy * f + ny * o;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.lineWidth = 2.2 * S;
  ctx.strokeStyle = mix(col, '#ffffff', 0.35);
  ctx.stroke();
  // искры по краям разлетаются в стороны
  const m = Math.floor(L / (26 * S));
  ctx.beginPath();
  for (let i = 0; i < m; i++) {
    const f = (i + 0.5) / m;
    const side = i % 2 === 0 ? 1 : -1;
    const o = side * (amp + z.t * (40 + 60 * hash(i + t)) * S);
    dot(ctx, x0 + dx * f + nx * o, y0 + dy * f + ny * o, 1.7 * S);
  }
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.globalAlpha = 1;
}

// ---------- 18. Луна-грызун ----------
function moonPos(g: Game): void {
  const h = g.hero;
  const cam = g.cam;
  PX = cam.sx(h.u, h.v) - 22 * cam.S;
  PY = cam.sy(h.u, h.v) - (MOON_Z + Math.sin(g.time * 2.2) * 3) * cam.S;
}

/** Луна над бобром: кратеры и два бобриных зуба. Перед ударом разевает рот, в момент удара — кусь. */
function drawMoon(ctx: Ctx, g: Game, dpr: number): void {
  const h = g.hero;
  if (h.weapon !== 'moon' || h.dead) return;
  const def = WEAPONS.moon;
  const t = h.level;
  let bite = 0;
  for (const z of g.zaps) if (z.wid === 'moon') bite = Math.max(bite, 1 - z.t / z.dur);
  let aim = 0;
  for (const f of g.fields) if (f.wid === 'moon' && f.kind === 'strike') aim = Math.max(aim, f.t / f.dur);
  moonPos(g);
  const k = g.cam.S * (1.25 + t * 0.08) * (1 + 0.2 * Math.sin(bite * Math.PI));
  ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * PX, dpr * PY);
  ctx.rotate(Math.sin(g.time * 1.7) * 0.12);
  // ореол
  ctx.globalAlpha = 0.25 + 0.45 * bite;
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, TAU);
  ctx.fillStyle = def.colors[t];
  ctx.fill();
  ctx.globalAlpha = 1;
  // свита: звёздочки на орбите (со ступени 1); орбита горизонтальна — эллипс по правилу перспективы
  if (t > 0) {
    ctx.beginPath();
    for (let i = 0; i < t + 1; i++) {
      const a = g.time * 1.6 + (i * TAU) / (t + 1);
      sparkle(ctx, Math.cos(a) * groundRx(21), Math.sin(a) * groundRy(21), 3.2, g.time * 3 + i);
    }
    ctx.fillStyle = '#fff6c0';
    ctx.fill();
  }
  ctx.lineWidth = 2 / k;
  ctx.strokeStyle = OUT;
  // диск
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, TAU);
  ctx.fillStyle = '#f3ecd2';
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = OL / k;
  // кратеры
  ctx.beginPath();
  dot(ctx, -6, -6, 2.6);
  dot(ctx, 7, -6.5, 1.7);
  dot(ctx, 8.5, 2.5, 1.4);
  dot(ctx, -9, 2, 1.3);
  ctx.fillStyle = '#d9cfa6';
  ctx.fill();
  // глаза: довольные дуги, перед ударом — прищур
  ctx.beginPath();
  if (aim > 0 && bite === 0) {
    ctx.moveTo(-6, -1.5);
    ctx.lineTo(-2, -0.5);
    ctx.moveTo(6, -1.5);
    ctx.lineTo(2, -0.5);
  } else {
    ctx.arc(-4, -0.5, 1.8, Math.PI * 1.1, Math.PI * 1.9);
    ctx.moveTo(4 + Math.cos(Math.PI * 1.1) * 1.8, -0.5 + Math.sin(Math.PI * 1.1) * 1.8);
    ctx.arc(4, -0.5, 1.8, Math.PI * 1.1, Math.PI * 1.9);
  }
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // рот: раскрывается перед ударом, при укусе захлопывается
  const open = bite > 0 ? 0 : aim;
  ctx.lineWidth = OL / k;
  if (open > 0.05) {
    ctx.beginPath();
    ctx.ellipse(0, 5.5, 4.5, 1 + open * 3.4, 0, 0, TAU);
    ctx.fillStyle = '#5a2a2a';
    ctx.fill();
    ctx.stroke();
  }
  // два бобриных зуба
  const ty = 3 + open * 0.5;
  const th = 4.2 - open * 1.2;
  ctx.beginPath();
  ctx.rect(-2.7, ty, 2.6, th);
  ctx.rect(0.1, ty, 2.6, th);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.stroke();
  if (bite > 0.2) {
    screen(ctx, dpr);
    ctx.globalAlpha = Math.min(1, (bite - 0.2) * 3);
    text(ctx, 'КУСЬ!', PX + 26 * g.cam.S, PY - 12 * g.cam.S, 11 * g.cam.S, '#ffffff', { lw: 3 });
    ctx.globalAlpha = 1;
  }
}

/** Удар с орбиты: толстый луч от луны в точку на земле. */
function drawMoonBeam(ctx: Ctx, g: Game, z: Zap, dpr: number): void {
  const cam = g.cam;
  const S = cam.S;
  const t = z.tier;
  const col = WEAPONS.moon.colors[t];
  const a = Math.max(0, 1 - z.t / z.dur);
  moonPos(g);
  const mx = PX;
  const my = PY;
  const ex = cam.sx(z.pts[0], z.pts[1]);
  const ey = cam.sy(z.pts[0], z.pts[1]);
  const dx = ex - mx;
  const dy = ey - my;
  const L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L;
  const ny = dx / L;
  const wa = 0.35 + 0.65 * a;
  const w0 = (8 + t) * S * wa;
  const w1 = (26 + 4 * t) * S * wa;
  screen(ctx, dpr);
  ctx.globalAlpha = 0.6 * a;
  ctx.beginPath();
  ctx.moveTo(mx + nx * w0, my + ny * w0);
  ctx.lineTo(ex + nx * w1, ey + ny * w1);
  ctx.lineTo(ex - nx * w1, ey - ny * w1);
  ctx.lineTo(mx - nx * w0, my - ny * w0);
  ctx.closePath();
  ctx.fillStyle = col;
  ctx.fill();
  ctx.globalAlpha = a;
  ctx.beginPath();
  ctx.moveTo(mx + nx * w0 * 0.35, my + ny * w0 * 0.35);
  ctx.lineTo(ex + nx * w1 * 0.35, ey + ny * w1 * 0.35);
  ctx.lineTo(ex - nx * w1 * 0.35, ey - ny * w1 * 0.35);
  ctx.lineTo(mx - nx * w0 * 0.35, my - ny * w0 * 0.35);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  // пятно удара на земле
  groundEllipse(ctx, ex, ey, groundRx(w1 * 1.3));
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** Запасной вид разряда: ломаная на высоте полёта. */
function drawPlainZap(ctx: Ctx, g: Game, z: Zap, dpr: number): void {
  const cam = g.cam;
  screen(ctx, dpr);
  ctx.globalAlpha = Math.max(0, 1 - z.t / z.dur);
  ctx.beginPath();
  for (let i = 0; i < z.pts.length; i += 2) {
    const x = cam.sx(z.pts[i], z.pts[i + 1]);
    const y = cam.sy(z.pts[i], z.pts[i + 1]) - FLY_Z * cam.S;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.lineWidth = 4 * cam.S;
  ctx.strokeStyle = WEAPONS[z.wid].colors[z.tier];
  ctx.stroke();
  ctx.globalAlpha = 1;
}
