import { CFG, COLORS } from '../config';
import type { Game } from '../state';
import { fmt } from '../util';
import { ri } from '../rng';
import { spawnLeaves, spawnNumber, spawnText } from './effects';
import { spawnBills } from './money';
import { sfx } from '../audio';

export const ALIVE = 0;
export const DYING = 1;
export const DEAD = 2;

export interface Tree {
  id: number;
  u: number;
  v: number;
  species: number;
  variant: number;
  scale: number;
  flip: boolean;
  hp: number;
  maxHp: number;
  reward: number;
  zone: number;
  state: number;
  hitT: number;
  dieT: number;
  bar: boolean;
  deco: boolean;
  /** Высота над землёй, на которой рисуется (для деревьев на плато). */
  lift: number;
}

export interface TreePalette {
  base: string;
  dark: string;
  light: string;
  trunk: string;
  fruit?: string;
}

export interface Species {
  name: string;
  /** Высота кроны над «ножкой», юниты — для полоски HP. */
  top: number;
  variants: TreePalette[];
}

// 5 видов, по 2–3 цветовых варианта.
export const SPECIES: Species[] = [
  {
    name: 'oak-light',
    top: 100,
    variants: [
      { base: '#7cc35a', dark: '#5ea548', light: '#a6dd7b', trunk: '#8a5a33' },
      { base: '#93cf55', dark: '#72b03f', light: '#bce680', trunk: '#8a5a33' },
      { base: '#6dbe63', dark: '#4f9f4c', light: '#98d98a', trunk: '#7f5230' },
    ],
  },
  {
    name: 'oak-dark',
    top: 108,
    variants: [
      { base: '#3f8a3c', dark: '#2e6d31', light: '#5ba653', trunk: '#6e4527' },
      { base: '#2f7a4a', dark: '#215e38', light: '#4a9a63', trunk: '#6e4527' },
      { base: '#4d7f2e', dark: '#3a6422', light: '#689c43', trunk: '#654024' },
    ],
  },
  {
    name: 'willow',
    top: 108,
    variants: [
      { base: '#9cc84f', dark: '#7aa83a', light: '#c3e27d', trunk: '#7a5a3a' },
      { base: '#7fbf6a', dark: '#5f9f50', light: '#a8da92', trunk: '#7a5a3a' },
    ],
  },
  {
    name: 'spruce',
    top: 98,
    variants: [
      { base: '#2f8a57', dark: '#226b43', light: '#46a66e', trunk: '#6b4429' },
      { base: '#3a7f4c', dark: '#2a6339', light: '#539a64', trunk: '#6b4429' },
      { base: '#2a6f5a', dark: '#1f5546', light: '#408b73', trunk: '#6b4429' },
    ],
  },
  {
    name: 'fruit',
    top: 99,
    variants: [
      { base: '#63b052', dark: '#4a9142', light: '#8acd70', trunk: '#875632', fruit: '#e8463a' },
      { base: '#6fba4e', dark: '#549b3b', light: '#97d372', trunk: '#875632', fruit: '#f5a623' },
      { base: '#58a45a', dark: '#418845', light: '#7ec27d', trunk: '#875632', fruit: '#f4d23c' },
    ],
  },
];

/** Веса видов по зонам: светлые и плодовые в начале, тёмные и ели дальше. */
export const ZONE_SPECIES_WEIGHTS: number[][] = [
  [4, 0.5, 1, 1, 3],
  [1.2, 2, 3, 3, 1],
  [0.4, 4, 1.2, 3.5, 0.3],
];

export function zoneOf(u: number): number {
  const b = CFG.zones.bounds;
  return u < b[0] ? 0 : u < b[1] ? 1 : 2;
}

/** Деревья отсортированы по u: индекс первого с u >= x. */
export function lowerBound(trees: Tree[], x: number): number {
  let lo = 0;
  let hi = trees.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (trees[m].u < x) lo = m + 1;
    else hi = m;
  }
  return lo;
}

export function nearestTree(g: Game, u: number, v: number, range: number): Tree | null {
  const trees = g.trees;
  let best: Tree | null = null;
  let bd = range * range;
  for (let i = lowerBound(trees, u - range); i < trees.length; i++) {
    const t = trees[i];
    if (t.u > u + range) break;
    if (t.state !== ALIVE) continue;
    const du = t.u - u;
    const dv = t.v - v;
    const d = du * du + dv * dv;
    if (d < bd) {
      bd = d;
      best = t;
    }
  }
  return best;
}

/** Выталкивает круг (u,v,r) из стволов живых деревьев. */
export function pushOutOfTrees(g: Game, o: { u: number; v: number }, r: number): boolean {
  const R = CFG.trees.radius + r;
  const trees = g.trees;
  let hit = false;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = lowerBound(trees, o.u - R); i < trees.length; i++) {
      const t = trees[i];
      if (t.u > o.u + R) break;
      if (t.state !== ALIVE) continue;
      const du = o.u - t.u;
      const dv = o.v - t.v;
      const d2 = du * du + dv * dv;
      if (d2 < R * R) {
        const d = Math.sqrt(d2) || 0.001;
        const k = (R - d) / d;
        o.u += du * k;
        o.v += dv * k;
        hit = true;
      }
    }
  }
  return hit;
}

export function damageTree(g: Game, t: Tree, dmg: number, crit: boolean): void {
  if (t.state !== ALIVE) return;
  t.hp -= dmg;
  t.hitT = CFG.trees.hitT;
  t.bar = true;
  spawnNumber(g, t.u, t.v, dmg, crit);
  if (t.hp <= 0) killTree(g, t);
}

function killTree(g: Game, t: Tree): void {
  t.hp = 0;
  t.state = DYING;
  t.dieT = CFG.trees.dieT;
  spawnLeaves(g, t);
  spawnBills(g, t.u, t.v, t.reward, ri(g.fx, CFG.trees.billsMin, CFG.trees.billsMax));
  spawnText(g, t.u, t.v, 104, '+' + fmt(t.reward), COLORS.money, 22, 0.95);
  g.stats.trees++;
  sfx.treeDown();
}

export function updateTrees(g: Game, dt: number): void {
  for (const t of g.trees) {
    if (t.state === DEAD) continue;
    if (t.hitT > 0) t.hitT = Math.max(0, t.hitT - dt);
    if (t.state === DYING) {
      t.dieT -= dt;
      if (t.dieT <= 0) {
        t.dieT = 0;
        t.state = DEAD;
      }
    }
  }
}
