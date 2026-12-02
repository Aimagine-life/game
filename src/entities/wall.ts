// Ползущая стена Поросли: идёт по тропе следом за героем и поглощает всё позади.
import { CFG } from '../config';
import type { Game } from '../state';
import { ALIVE, lowerBound, witherTree } from './trees';
import { drainHero } from './hero';
import { spawnSparks } from './effects';

export interface Wall {
  u: number;
  active: boolean;
  /** для анимации фронта */
  t: number;
}

export function createWall(g: Game): Wall {
  return { u: g.level.wall ? g.level.wall.startU : -1e9, active: false, t: 0 };
}

export function wallSpeed(g: Game): number {
  const W = g.level.wall;
  if (!W) return 0;
  let sp = W.speedBase + W.speedPerU * Math.max(0, g.wall.u);
  if (g.hero.u - g.wall.u > W.maxGap) sp *= W.catchUp;
  return sp * Math.pow(1 - CFG.perks.slowWall, g.perks.slowWall);
}

export function updateWall(g: Game, dt: number): void {
  const W = g.level.wall;
  if (!W) return;
  const w = g.wall;
  w.t += dt;
  if (g.phase !== 'play' || g.chest.opened || g.hero.dead) return;
  if (!w.active) {
    if (!g.movedOnce) return;
    w.active = true;
  }
  w.u += wallSpeed(g) * dt;
  // на уровне с боссом стена останавливается у края поляны
  const B = g.level.boss;
  if (B) w.u = Math.min(w.u, B.u - B.arena - 170);

  // Поглощает деревья, пни, купюры и тайники позади фронта.
  const trees = g.trees;
  for (let i = lowerBound(trees, w.u - 60); i < trees.length; i++) {
    const t = trees[i];
    if (t.u > w.u) break;
    if (t.state === ALIVE) {
      witherTree(g, t);
      spawnSparks(g, t.u, t.v, 30, 4, g.level.biome.wall.sparks, 80);
    }
  }
  for (const s of g.stumps) if (s.state === ALIVE && s.u < w.u) witherTree(g, s);
  if (g.bills.length) g.bills = g.bills.filter((b) => b.u > w.u - 6);
  for (const c of g.caches) if (!c.opened && c.u < w.u) c.lost = true;

  if (g.hero.u < w.u + 6) drainHero(g, W.dps, dt);
  if (g.hero.u - w.u < 320) g.tipQueue.push('wall');
}
