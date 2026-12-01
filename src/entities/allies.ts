import { CFG } from '../config';
import type { Game } from '../state';
import { scrX, scrY } from '../proj';
import { pickTarget, pushOutOfTrees, type Tree } from './trees';
import { fireRocket } from './projectiles';
import { constrain } from './hero';
import { spawnSmoke } from './effects';
import { sfx } from '../audio';

export interface Ally {
  u: number;
  v: number;
  level: number;
  cd: number;
  target: Tree | null;
  face: number;
  aimX: number;
  aimY: number;
  recoil: number;
  flashT: number;
  walk: number;
  moving: boolean;
  spawnT: number;
}

export function addAlly(g: Game, level: number, u: number, v: number): Ally {
  const a: Ally = {
    u,
    v,
    level,
    cd: 0.35 + g.allies.length * 0.23,
    target: null,
    face: 1,
    aimX: 1,
    aimY: 0,
    recoil: 0,
    flashT: 0,
    walk: 0,
    moving: false,
    spawnT: 0,
  };
  g.allies.push(a);
  return a;
}

export function updateAllies(g: Game, dt: number): void {
  const A = CFG.ally;
  const h = g.hero;
  const active = g.phase === 'play' && !g.chest.opened;
  for (let k = 0; k < g.allies.length; k++) {
    const a = g.allies[k];
    a.spawnT += dt;
    const slot = A.slots[k % A.slots.length];
    const tu = h.u + slot[0];
    const tv = Math.max(-130, Math.min(130, h.v + slot[1]));
    const du = tu - a.u;
    const dv = tv - a.v;
    const d = Math.hypot(du, dv);
    const ou = a.u;
    if (d > 280) {
      a.u = tu;
      a.v = tv;
    } else if (d > 1.5) {
      // Плавно догоняет: скорость растёт с отставанием.
      const sp = Math.min(A.speed, d * 4.5);
      a.u += (du / d) * sp * dt;
      a.v += (dv / d) * sp * dt;
    }
    pushOutOfTrees(g, a, A.radius);
    constrain(g, a, A.radius);
    const moved = Math.abs(a.u - ou) / dt;
    a.moving = moved > 18 || d > 12;
    if (a.moving) a.walk += dt * 13;

    a.target = pickTarget(g, a.u, a.v, A.range);
    a.cd = Math.max(0, a.cd - dt);
    if (active && a.target && a.cd <= 0) {
      fireRocket(g, a.u, a.v, a.target, a.level);
      sfx.rocket();
      a.cd = A.cooldown;
      a.recoil = 1;
      a.flashT = 0.06;
      spawnSmoke(g, a.u - a.aimX * 8, a.v, 26, 7);
    }
    if (a.target) {
      const tu2 = a.target.u - a.u;
      const tv2 = a.target.v - a.v;
      const sx = scrX(tu2, tv2);
      const sy = scrY(tu2, tv2);
      const sd = Math.hypot(sx, sy) || 1;
      a.aimX = sx / sd;
      a.aimY = sy / sd;
      if (Math.abs(sx) > 3) a.face = sx > 0 ? 1 : -1;
    } else {
      const sx = scrX(h.u - a.u + 40, h.v - a.v);
      if (Math.abs(sx) > 4) a.face = sx > 0 ? 1 : -1;
      a.aimX = a.face;
      a.aimY = 0;
    }
    a.recoil = Math.max(0, a.recoil - dt * 7);
    a.flashT = Math.max(0, a.flashT - dt);
  }
}
