import { CFG } from '../config';
import type { Game } from '../state';
import { clamp } from '../util';
import { scrX, scrY, wldU, wldV } from '../proj';
import { sfx } from '../audio';
import { nearestTree, pushOutOfTrees, type Tree } from './trees';
import { fireBullets } from './projectiles';

export interface Hero {
  u: number;
  v: number;
  vu: number;
  vv: number;
  level: number;
  cd: number;
  target: Tree | null;
  face: number;
  /** Экранное направление прицела (нормированное). */
  aimX: number;
  aimY: number;
  recoil: number;
  flashT: number;
  walk: number;
  moving: boolean;
  spin: number;
}

export function createHero(): Hero {
  return {
    u: CFG.hero.startU,
    v: CFG.hero.startV,
    vu: 0,
    vv: 0,
    level: 0,
    cd: 0.2,
    target: null,
    face: 1,
    aimX: 1,
    aimY: 0,
    recoil: 0,
    flashT: 0,
    walk: 0,
    moving: false,
    spin: 0,
  };
}

/** Удержание круга внутри тропы и вне сундука. */
export function constrain(g: Game, o: { u: number; v: number }, r: number): void {
  const hw = CFG.path.halfWidth;
  o.v = clamp(o.v, -hw + r - 2, hw - r + 2);
  o.u = clamp(o.u, CFG.hero.minU, CFG.hero.maxU);
  const c = g.chest;
  const du = o.u - c.u;
  const dv = o.v - c.v;
  const R = CFG.chest.radius + r;
  const d2 = du * du + dv * dv;
  if (d2 < R * R) {
    const d = Math.sqrt(d2) || 0.001;
    o.u = c.u + (du / d) * R;
    o.v = c.v + (dv / d) * R;
  }
}

export function updateHero(g: Game, dt: number): void {
  const h = g.hero;
  const active = g.phase === 'play' && !g.chest.opened;
  const mx = active ? g.move.x : 0;
  const my = active ? g.move.y : 0;
  const mag = Math.hypot(mx, my);
  if (mag > 0.001) {
    // Экранное направление -> мировое обратным поворотом.
    h.vu = wldU(mx, my) * CFG.hero.speed;
    h.vv = wldV(mx, my) * CFG.hero.speed;
    h.moving = true;
    g.movedOnce = true;
  } else {
    h.vu = 0;
    h.vv = 0;
    h.moving = false;
  }
  h.u += h.vu * dt;
  h.v += h.vv * dt;
  pushOutOfTrees(g, h, CFG.hero.radius);
  constrain(g, h, CFG.hero.radius);
  if (h.moving) h.walk += dt * 13 * Math.min(1, mag + 0.3);

  // Автострельба по ближайшему живому дереву.
  h.target = nearestTree(g, h.u, h.v, CFG.bullet.range);
  h.cd = Math.max(0, h.cd - dt);
  if (active && h.target && h.cd <= 0) {
    fireBullets(g, h.u, h.v, h.target, h.level);
    h.cd = CFG.weapons[h.level].cd;
    h.recoil = 1;
    h.flashT = 0.05;
    sfx.shot(h.level);
  }
  if (h.target) {
    const du = h.target.u - h.u;
    const dv = h.target.v - h.v;
    const sx = scrX(du, dv);
    const sy = scrY(du, dv);
    const d = Math.hypot(sx, sy) || 1;
    h.aimX = sx / d;
    h.aimY = sy / d;
    if (Math.abs(sx) > 3) h.face = sx > 0 ? 1 : -1;
  } else {
    if (h.moving && Math.abs(mx) > 0.05) h.face = mx > 0 ? 1 : -1;
    h.aimX = h.face;
    h.aimY = 0;
  }
  h.recoil = Math.max(0, h.recoil - dt * 9);
  h.flashT = Math.max(0, h.flashT - dt);
  if (h.level === 3 && h.target) h.spin += dt * 30;
}
