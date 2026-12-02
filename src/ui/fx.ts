// Эффекты интерфейса поверх окон: конфетти, искры и полёт награды в кошелёк.
// Награда попадает в сохранение сразу, но плашка валюты показывает старое число, пока монеты и янтарь
// не «долетят»: hold() придерживает сумму, flyToWallet() запускает полёт, и число растёт с каждым прилётом.
// Всё здесь — только картинка: на сохранение и расчёты эффекты не влияют.
import { sfx } from '../audio';
import { amberIcon, coin } from '../render/util';
import type { Screen } from './window';

export type Currency = 'coins' | 'amber';

const clock = (): number => performance.now() / 1000;

// ---------- кошелёк: где плашки и сколько ещё «в пути» ----------
const target: Record<Currency, { x: number; y: number; t: number } | null> = { coins: null, amber: null };
const pending: Record<Currency, number> = { coins: 0, amber: 0 };
const bumpT: Record<Currency, number> = { coins: -9, amber: -9 };

/** Плашка валюты сообщает, где её значок (каждый кадр, пока она на экране). */
export function walletTarget(kind: Currency, x: number, y: number): void {
  target[kind] = { x, y, t: clock() };
}

/** Придержать сумму: она уже в кошельке, но на экране ещё не показана. */
export function hold(kind: Currency, n: number): void {
  if (n > 0) pending[kind] += n;
}

/** Число для плашки: настоящее минус то, что ещё летит. */
export function shown(kind: Currency, real: number): number {
  return Math.max(0, real - Math.round(pending[kind]));
}

/** Во сколько раз увеличить значок плашки: подпрыгивает, когда в неё прилетает награда. */
export function bump(kind: Currency): number {
  const k = (clock() - bumpT[kind]) / 0.28;
  return k >= 1 || k < 0 ? 1 : 1 + 0.32 * Math.sin(Math.PI * k);
}

// ---------- частицы ----------
type Shape = 'rect' | 'spark' | Currency;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  size: number;
  color: string;
  shape: Shape;
  t0: number;
  life: number;
}

interface Flight {
  kind: Currency;
  x0: number;
  y0: number;
  /** куда монета сперва отскакивает от окна, прежде чем лететь в кошелёк */
  mx: number;
  my: number;
  t0: number;
  dur: number;
  amount: number;
  size: number;
}

const particles: Particle[] = [];
const flights: Flight[] = [];

const PARTY = ['#ff5a5a', '#ffd23f', '#58c25a', '#4aa3e0', '#b06be0', '#ff9a2e'];
const GOLD = ['#ffd23f', '#ffb84a', '#ff9a2e', '#fff1b8'];

/** Салют из точки: n частиц. gold — тёплые тона и искры (для янтаря), иначе разноцветное конфетти. */
export function burst(x: number, y: number, n: number, gold = false): void {
  const t = clock();
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.5;
    const v = 150 + Math.random() * 260;
    const colors = gold ? GOLD : PARTY;
    particles.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 60,
      rot: Math.random() * 6.28,
      vr: (Math.random() - 0.5) * 14,
      size: 4 + Math.random() * 5,
      color: colors[Math.floor(Math.random() * colors.length)],
      shape: gold && i % 3 === 0 ? 'spark' : 'rect',
      t0: t,
      life: 0.9 + Math.random() * 0.6,
    });
  }
}

/**
 * Награда летит из окна в плашку кошелька: несколько значков по дуге, с каждым прилётом число на плашке растёт.
 * amount — сколько придержано через hold(); плашки на экране нет — значки улетают в правый верхний угол.
 */
export function flyToWallet(kind: Currency, x: number, y: number, amount: number, W: number): void {
  if (amount <= 0) return;
  const n = Math.max(4, Math.min(kind === 'amber' ? 12 : 10, amount));
  const t = clock();
  if (!target[kind] || t - target[kind]!.t > 0.5) target[kind] = { x: W - 90, y: kind === 'coins' ? 25 : 59, t };
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.28;
    const d = 26 + Math.random() * 46;
    flights.push({ kind, x0: x, y0: y, mx: x + Math.cos(a) * d, my: y + Math.sin(a) * d * 0.7 - 18, t0: t + i * 0.05, dur: 0.6, amount: amount / n, size: kind === 'amber' ? 11 : 9 });
  }
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const rr = i % 2 ? r * 0.32 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}

/** Четырёхлучевая искра (для блеска на наградах). */
export function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number, color = '#ffffff'): void {
  if (alpha <= 0.02 || r <= 0.3) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.fillStyle = color;
  star(ctx, x, y, r);
  ctx.fill();
  ctx.restore();
}

/** Лучи за главной наградой: веер клиньев, медленно вращается и гаснет к краям. */
export function rays(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, t: number, rgb = '255,206,84', alpha = 0.6): void {
  const g = ctx.createRadialGradient(x, y, r * 0.15, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${alpha})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  const N = 12;
  ctx.beginPath();
  for (let i = 0; i < N; i++) {
    const a = t * 0.45 + (i * Math.PI * 2) / N;
    const w = (Math.PI / N) * 0.56;
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a - w) * r, y + Math.sin(a - w) * r);
    ctx.lineTo(x + Math.cos(a + w) * r, y + Math.sin(a + w) * r);
    ctx.closePath();
  }
  ctx.fill();
}

/** Нарисовать эффекты поверх всего. Зовёт отрисовщик в конце кадра. */
export function drawFx(sc: Screen): void {
  const { ctx, dpr, H } = sc;
  if (!particles.length && !flights.length) return;
  const t = clock();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    const age = t - p.t0;
    if (age >= p.life) {
      particles.splice(i, 1);
      continue;
    }
    // полёт считаем от времени, а не шагами: картинка не зависит от частоты кадров
    const drag = (1 - Math.exp(-2.2 * age)) / 2.2;
    const x = p.x + p.vx * drag;
    const y = p.y + p.vy * drag + 250 * age * age;
    if (y > H + 20) continue;
    const fade = Math.min(1, (p.life - age) / 0.3);
    if (p.shape === 'spark') sparkle(ctx, x, y, p.size * (0.7 + 0.5 * Math.sin(age * 16 + p.rot)), fade, p.color);
    else {
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(x, y);
      ctx.rotate(p.rot + p.vr * age);
      ctx.fillStyle = p.color;
      // «кувырок» бумажки: ширина пульсирует
      ctx.fillRect(-p.size / 2, -p.size / 3, p.size * Math.abs(Math.cos(age * 9 + p.rot)) + 1, p.size * 0.66);
      ctx.restore();
    }
  }
  for (let i = flights.length - 1; i >= 0; i--) {
    const f = flights[i];
    const k = (t - f.t0) / f.dur;
    if (k < 0) continue;
    const to = target[f.kind]!;
    if (k >= 1) {
      flights.splice(i, 1);
      pending[f.kind] = Math.max(0, pending[f.kind] - f.amount);
      bumpT[f.kind] = t;
      sfx.pickup();
      // последний прилёт снимает остаток от округления
      if (!flights.some((o) => o.kind === f.kind)) pending[f.kind] = 0;
      continue;
    }
    // первая треть — отскок от окна, дальше разгон к кошельку
    const a = Math.min(1, k / 0.3);
    const b = Math.max(0, (k - 0.3) / 0.7);
    const out = 1 - (1 - a) * (1 - a);
    const fly = b * b * (3 - 2 * b);
    const sx = f.x0 + (f.mx - f.x0) * out;
    const sy = f.y0 + (f.my - f.y0) * out;
    const x = sx + (to.x - sx) * fly;
    const y = sy + (to.y - sy) * fly - Math.sin(Math.PI * fly) * 26;
    const r = f.size * (1 - 0.25 * fly);
    if (f.kind === 'amber') amberIcon(ctx, x, y, r);
    else coin(ctx, x, y, r);
  }
}
