import { emit } from '../bus';
import { CFG } from '../config';
import type { Game } from '../state';
import { rr } from '../rng';
import { sfx } from '../audio';

export const B_FLY = 0;
export const B_REST = 1;
export const B_MAGNET = 2;

export interface Bill {
  u: number;
  v: number;
  z: number;
  vu: number;
  vv: number;
  vz: number;
  value: number;
  state: number;
  t: number;
  speed: number;
  rot: number;
  vrot: number;
}

/** Купюры вылетают из дерева по дуге; сумма total делится на n купюр. */
export function spawnBills(g: Game, u: number, v: number, total: number, n: number): void {
  const r = g.fx;
  const each = Math.floor(total / n);
  let rest = total - each * n;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rr(r, -0.4, 0.4);
    const sp = rr(r, 55, 130);
    let value = each;
    if (rest > 0) {
      value++;
      rest--;
    }
    g.bills.push({
      u,
      v,
      z: rr(r, 34, 54),
      vu: Math.cos(a) * sp,
      vv: Math.sin(a) * sp,
      vz: rr(r, 170, 270),
      value,
      state: B_FLY,
      t: rr(r, CFG.money.restMin, CFG.money.restMax),
      speed: 0,
      rot: r() * 6.28,
      vrot: rr(r, -14, 14),
    });
  }
}

export function updateBills(g: Game, dt: number): void {
  const M = CFG.money;
  const h = g.hero;
  const bills = g.bills;
  let w = 0;
  for (let i = 0; i < bills.length; i++) {
    const b = bills[i];
    let keep = true;
    if (b.state === B_FLY) {
      b.vz -= M.gravity * dt;
      b.u += b.vu * dt;
      b.v += b.vv * dt;
      b.z += b.vz * dt;
      b.rot += b.vrot * dt;
      if (b.z <= 0 && b.vz < 0) {
        b.z = 0;
        b.state = B_REST;
        b.rot = Math.round(b.rot / Math.PI) * Math.PI + (b.vrot > 0 ? 0.25 : -0.25);
      }
    } else if (b.state === B_REST) {
      // примочка-«пылесос» (bonus.magnet): купюры срываются с места раньше и летят быстрее
      b.t -= dt * g.bonus.magnet;
      if (b.t <= 0) {
        b.state = B_MAGNET;
        b.speed = M.magnetStart;
      }
    } else {
      b.speed = Math.min(M.magnetMax * g.bonus.magnet, b.speed + M.magnetAccel * g.bonus.magnet * dt);
      const du = h.u - b.u;
      const dv = h.v - b.v;
      const dz = 18 - b.z;
      const d = Math.hypot(du, dv, dz);
      const step = b.speed * dt;
      if (d <= M.pickup || step >= d) {
        g.money += b.value;
        g.earned += b.value;
        if (g.level.heroHp !== null) emit(g.save, 'bills', b.value);
        g.moneyPop = 1;
        sfx.pickup();
        keep = false;
      } else {
        b.u += (du / d) * step;
        b.v += (dv / d) * step;
        b.z += (dz / d) * step;
        b.rot += dt * 10;
      }
    }
    if (keep) bills[w++] = b;
  }
  bills.length = w;
}
