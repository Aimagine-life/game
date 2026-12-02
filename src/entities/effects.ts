import { CFG } from '../config';
import type { Game } from '../state';
import { rr } from '../rng';
import { paletteOf, type Tree } from './trees';

// Виды частиц
export const P_LEAF = 0;
export const P_SPARK = 1;
export const P_SMOKE = 2;
export const P_CONFETTI = 3;
export const P_STAR = 4;
export const P_COIN = 5;

export interface Particle {
  u: number;
  v: number;
  z: number;
  vu: number;
  vv: number;
  vz: number;
  grav: number;
  drag: number;
  life: number;
  max: number;
  size: number;
  color: string;
  kind: number;
  rot: number;
  vrot: number;
}

export interface DmgNum {
  u: number;
  v: number;
  z: number;
  dx: number;
  text: string;
  crit: boolean;
  /** цвет цифры (поджог, урон по герою); null — обычный */
  color: string | null;
  t: number;
}

export interface FloatText {
  u: number;
  v: number;
  z: number;
  text: string;
  color: string;
  size: number;
  t: number;
  dur: number;
}

export interface Ring {
  u: number;
  v: number;
  t: number;
  dur: number;
  r0: number;
  r1: number;
  color: string;
  width: number;
}

/** Купюра, летящая от героя на площадку при оплате (чисто визуальная). */
export interface PayBill {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  t: number;
  dur: number;
  rot: number;
}

const MAX_PARTS = 700;

function addPart(g: Game, p: Particle): void {
  if (g.parts.length >= MAX_PARTS) g.parts.shift();
  g.parts.push(p);
}

export function spawnNumber(g: Game, u: number, v: number, dmg: number, crit: boolean, color: string | null = null, zBase = 46): void {
  const nums = g.nums;
  if (nums.length >= CFG.damage.maxNumbers) nums.shift();
  nums.push({
    u,
    v,
    z: zBase + rr(g.fx, 0, 24),
    dx: rr(g.fx, -20, 20),
    text: String(Math.round(dmg)).replace(/\B(?=(\d{3})+(?!\d))/g, ','),
    crit,
    color,
    t: 0,
  });
}

export function spawnText(g: Game, u: number, v: number, z: number, text: string, color: string, size: number, dur: number): void {
  g.texts.push({ u, v, z, text, color, size, t: 0, dur });
}

export function spawnRing(g: Game, u: number, v: number, r0: number, r1: number, dur: number, color: string, width: number): void {
  g.rings.push({ u, v, t: 0, dur, r0, r1, color, width });
}

export function spawnLeaves(g: Game, t: Tree): void {
  const pal = paletteOf(t);
  const cols = [pal.base, pal.light, pal.dark];
  const r = g.fx;
  for (let i = 0; i < CFG.trees.leaves; i++) {
    const a = r() * Math.PI * 2;
    const sp = rr(r, 50, 150);
    addPart(g, {
      u: t.u + Math.cos(a) * 10,
      v: t.v + Math.sin(a) * 10,
      z: rr(r, 40, 85),
      vu: Math.cos(a) * sp,
      vv: Math.sin(a) * sp,
      vz: rr(r, 60, 190),
      grav: 340,
      drag: 1.8,
      life: rr(r, 0.55, 0.85),
      max: 0.85,
      size: rr(r, 5, 8),
      color: cols[i % cols.length],
      kind: P_LEAF,
      rot: r() * 6.28,
      vrot: rr(r, -9, 9),
    });
  }
}

export function spawnSparks(g: Game, u: number, v: number, z: number, n: number, colors: readonly string[], speed: number, kind = P_SPARK): void {
  const r = g.fx;
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const sp = rr(r, speed * 0.4, speed);
    const life = rr(r, 0.35, 0.7);
    addPart(g, {
      u,
      v,
      z,
      vu: Math.cos(a) * sp,
      vv: Math.sin(a) * sp,
      vz: rr(r, 40, 220),
      grav: 420,
      drag: 2.2,
      life,
      max: life,
      size: rr(r, 3, 6),
      color: colors[i % colors.length],
      kind,
      rot: r() * 6.28,
      vrot: rr(r, -8, 8),
    });
  }
}

export function spawnSmoke(g: Game, u: number, v: number, z: number, size: number): void {
  const r = g.fx;
  const life = rr(r, 0.3, 0.5);
  addPart(g, {
    u: u + rr(r, -2, 2),
    v: v + rr(r, -2, 2),
    z,
    vu: rr(r, -8, 8),
    vv: rr(r, -8, 8),
    vz: rr(r, 6, 20),
    grav: 0,
    drag: 1,
    life,
    max: life,
    size,
    color: '#e9e4da',
    kind: P_SMOKE,
    rot: 0,
    vrot: 0,
  });
}

const CONFETTI = ['#ff4d6d', '#ffd23f', '#3ec1ff', '#7ee05a', '#c77dff', '#ff9a2e', '#ffffff'];

export function spawnConfetti(g: Game, u: number, v: number, n: number): void {
  const r = g.fx;
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const sp = rr(r, 40, 190);
    const life = rr(r, 1.4, 2.6);
    addPart(g, {
      u,
      v,
      z: rr(r, 20, 40),
      vu: Math.cos(a) * sp,
      vv: Math.sin(a) * sp,
      vz: rr(r, 260, 520),
      grav: 300,
      drag: 1.6,
      life,
      max: life,
      size: rr(r, 5, 8),
      color: CONFETTI[i % CONFETTI.length],
      kind: P_CONFETTI,
      rot: r() * 6.28,
      vrot: rr(r, -12, 12),
    });
  }
}

export function spawnPayBill(g: Game, u0: number, v0: number, u1: number, v1: number): void {
  if (g.payFx.length > 40) g.payFx.shift();
  g.payFx.push({ u0, v0, u1, v1, t: 0, dur: 0.32, rot: g.fx() * 6.28 });
}

export function updateEffects(g: Game, dt: number): void {
  const parts = g.parts;
  let w = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    p.life -= dt;
    if (p.life <= 0) continue;
    const k = Math.exp(-p.drag * dt);
    p.vu *= k;
    p.vv *= k;
    p.vz -= p.grav * dt;
    p.u += p.vu * dt;
    p.v += p.vv * dt;
    p.z += p.vz * dt;
    if (p.kind === P_CONFETTI && p.vz < -60) p.vz = -60; // порхание
    if (p.z < 0) {
      p.z = 0;
      p.vz *= -0.3;
      p.vu *= 0.5;
      p.vv *= 0.5;
    }
    p.rot += p.vrot * dt;
    parts[w++] = p;
  }
  parts.length = w;

  const nums = g.nums;
  w = 0;
  for (let i = 0; i < nums.length; i++) {
    const n = nums[i];
    n.t += dt;
    if (n.t < CFG.damage.numberLife) nums[w++] = n;
  }
  nums.length = w;

  const texts = g.texts;
  w = 0;
  for (let i = 0; i < texts.length; i++) {
    const t = texts[i];
    t.t += dt;
    if (t.t < t.dur) texts[w++] = t;
  }
  texts.length = w;

  const rings = g.rings;
  w = 0;
  for (let i = 0; i < rings.length; i++) {
    const r = rings[i];
    r.t += dt;
    if (r.t < r.dur) rings[w++] = r;
  }
  rings.length = w;

  const pf = g.payFx;
  w = 0;
  for (let i = 0; i < pf.length; i++) {
    const p = pf[i];
    p.t += dt;
    if (p.t < p.dur) pf[w++] = p;
  }
  pf.length = w;
}
