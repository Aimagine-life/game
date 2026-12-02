import { CFG } from '../config';
import type { Game } from '../state';
import { rr } from '../rng';
import { BASE_DPS } from '../arsenal';
import { segCircle } from '../util';
import { sfx } from '../audio';
import { ALIVE, K_STUMP, damageTree, hitRadius, lowerBound, type Tree } from './trees';
import { spawnSmoke, spawnSparks, P_STAR } from './effects';

export interface Bullet {
  u: number;
  v: number;
  pu: number;
  pv: number;
  du: number;
  dv: number;
  dmg: number;
  crit: boolean;
  level: number;
  target: Tree;
  life: number;
  delay: number;
  /** сколько ещё раз пуля может отскочить (перк «Рикошет») */
  bounces: number;
}

export interface Rocket {
  u: number;
  v: number;
  pu: number;
  pv: number;
  du: number;
  dv: number;
  level: number;
  target: Tree;
  life: number;
  smokeT: number;
  t: number;
  dist: number;
}

export interface Blast {
  u: number;
  v: number;
  t: number;
  dur: number;
  rot: number;
}

export function rollHeroDamage(g: Game, base: number): { dmg: number; crit: boolean } {
  const D = CFG.damage;
  const P = CFG.perks;
  const pk = g.perks;
  let dmg = base * (1 + P.heavy * pk.heavy) * g.bonus.dmg * (1 + rr(g.rng, -D.spread, D.spread));
  const crit = g.rng() < D.critChance + P.critChance * pk.eye + g.bonus.crit;
  if (crit) dmg *= rr(g.rng, D.critMin, D.critMax) + P.critPower * pk.eye;
  return { dmg: Math.max(1, Math.round(dmg)), crit };
}

export function rollRocketDamage(g: Game, level: number): { dmg: number; crit: boolean } {
  const A = CFG.ally;
  let dmg = A.dmg[Math.min(level - 1, A.dmg.length - 1)] * rr(g.rng, A.spreadMin, A.spreadMax);
  const crit = g.rng() < A.critChance;
  if (crit) dmg *= A.critMult;
  return { dmg: Math.max(1, Math.round(dmg)), crit };
}

/** Залп героя: 1–3 пули в цель, с небольшим разносом и задержкой. */
export function fireBullets(g: Game, fromU: number, fromV: number, target: Tree, level: number): void {
  const W = CFG.weapons[level];
  const du = target.u - fromU;
  const dv = target.v - fromV;
  const d = Math.hypot(du, dv) || 1;
  const nu = du / d;
  const nv = dv / d;
  const n = W.bullets;
  for (let i = 0; i < n; i++) {
    const off = (i - (n - 1) / 2) * 7;
    const su = fromU + nu * 16 - nv * off;
    const sv = fromV + nv * 16 + nu * off;
    let bu = target.u - su;
    let bv = target.v - sv;
    const bd = Math.hypot(bu, bv) || 1;
    bu /= bd;
    bv /= bd;
    const { dmg, crit } = rollHeroDamage(g, W.dmg);
    g.bullets.push({
      u: su,
      v: sv,
      pu: su,
      pv: sv,
      du: bu,
      dv: bv,
      dmg,
      crit,
      level,
      target,
      life: CFG.bullet.life,
      delay: i * 0.035,
      bounces: g.perks.ricochet,
    });
  }
}

export function fireRocket(g: Game, fromU: number, fromV: number, target: Tree, level: number): void {
  const du = target.u - fromU;
  const dv = target.v - fromV;
  const d = Math.hypot(du, dv) || 1;
  g.rockets.push({
    u: fromU,
    v: fromV,
    pu: fromU,
    pv: fromV,
    du: du / d,
    dv: dv / d,
    level,
    target,
    life: CFG.ally.rocketLife,
    smokeT: 0,
    t: 0,
    dist: d,
  });
}

/** Первое живое дерево (или пень) на отрезке (u0,v0)-(u1,v1). */
export function firstTreeOnSegment(g: Game, u0: number, v0: number, u1: number, v1: number, r: number): Tree | null {
  const trees = g.trees;
  const lo = Math.min(u0, u1) - r;
  const hi = Math.max(u0, u1) + r;
  let best: Tree | null = null;
  let bt = 2;
  for (let i = lowerBound(trees, lo); i < trees.length; i++) {
    const t = trees[i];
    if (t.u > hi) break;
    if (t.state !== ALIVE) continue;
    const k = segCircle(u0, v0, u1, v1, t.u, t.v, r);
    if (k >= 0 && k < bt) {
      bt = k;
      best = t;
    }
  }
  for (const t of g.stumps) {
    if (t.state !== ALIVE) continue;
    const k = segCircle(u0, v0, u1, v1, t.u, t.v, r * 0.7);
    if (k >= 0 && k < bt) {
      bt = k;
      best = t;
    }
  }
  const b = g.boss;
  if (b && b.state === ALIVE) {
    const k = segCircle(u0, v0, u1, v1, b.u, b.v, hitRadius(b));
    if (k >= 0 && k < bt) best = b;
  }
  return best;
}

/** Ближайшая живая цель рядом с точкой, кроме exclude (для рикошета). */
function nearestOther(g: Game, u: number, v: number, range: number, exclude: Tree): Tree | null {
  let best: Tree | null = null;
  let bd = range * range;
  const consider = (t: Tree): void => {
    if (t === exclude || t.state !== ALIVE) return;
    const d = (t.u - u) * (t.u - u) + (t.v - v) * (t.v - v);
    if (d < bd) {
      bd = d;
      best = t;
    }
  };
  const trees = g.trees;
  for (let i = lowerBound(trees, u - range); i < trees.length && trees[i].u <= u + range; i++) consider(trees[i]);
  for (const t of g.stumps) consider(t);
  return best;
}

/**
 * Перк «Поджог»: любое попадание поджигает цель. Горящее дерево теряет в секунду burnK от урона-в-секунду
 * оружия текущей ступени. Считать от одного попадания нельзя: у скорострельного оружия (пила, указка,
 * микроволновка) попадание крошечное, и поджог был бы незаметен.
 */
export function applyBurnPerk(g: Game, hit: Tree): void {
  const P = CFG.perks;
  if (g.perks.burn <= 0 || hit.state !== ALIVE) return;
  const dps = BASE_DPS[g.hero.level] * g.bonus.dmg * P.burnK * g.perks.burn;
  hit.burnDps = Math.max(hit.burnT > 0 ? hit.burnDps : 0, dps);
  if (hit.burnT <= 0) hit.burnTick = 0.5;
  hit.burnT = P.burnDur;
}

/** Перк «Рикошет»: от цели отскакивает пуля в соседнее дерево (bounces — сколько отскоков осталось). */
export function ricochet(g: Game, hit: Tree, dmg: number, level: number, bounces: number): void {
  const P = CFG.perks;
  if (bounces <= 0) return;
  const next = nearestOther(g, hit.u, hit.v, P.ricochetRange, hit);
  if (!next) return;
  const du = next.u - hit.u;
  const dv = next.v - hit.v;
  const d = Math.hypot(du, dv) || 1;
  g.bullets.push({
    u: hit.u + (du / d) * 26,
    v: hit.v + (dv / d) * 26,
    pu: hit.u,
    pv: hit.v,
    du: du / d,
    dv: dv / d,
    dmg: Math.max(1, Math.round(dmg * P.ricochetK)),
    crit: false,
    level,
    target: next,
    life: CFG.bullet.life,
    delay: 0,
    bounces: bounces - 1,
  });
}

export function explode(g: Game, u: number, v: number, level: number): void {
  const A = CFG.ally;
  g.blasts.push({ u, v, t: 0, dur: A.blastDur, rot: g.fx() * 6.28 });
  const R = A.blast;
  const trees = g.trees;
  for (let i = lowerBound(trees, u - R); i < trees.length; i++) {
    const t = trees[i];
    if (t.u > u + R) break;
    if (t.state !== ALIVE) continue;
    const du = t.u - u;
    const dv = t.v - v;
    if (du * du + dv * dv <= R * R) {
      const { dmg, crit } = rollRocketDamage(g, level);
      damageTree(g, t, dmg, crit);
    }
  }
  for (const t of g.stumps) {
    if (t.state !== ALIVE) continue;
    if ((t.u - u) * (t.u - u) + (t.v - v) * (t.v - v) <= R * R) {
      const { dmg, crit } = rollRocketDamage(g, level);
      damageTree(g, t, dmg, crit);
    }
  }
  const bs = g.boss;
  if (bs && bs.state === ALIVE && Math.hypot(bs.u - u, bs.v - v) <= R + 50) {
    const { dmg, crit } = rollRocketDamage(g, level);
    damageTree(g, bs, dmg, crit);
  }
  spawnSparks(g, u, v, 24, 8, ['#ffd23f', '#ff7a3d', '#ffffff'], 170, P_STAR);
  for (let i = 0; i < 4; i++) spawnSmoke(g, u + rr(g.fx, -18, 18), v + rr(g.fx, -18, 18), rr(g.fx, 10, 34), rr(g.fx, 9, 14));
  sfx.explosion();
}

export function updateProjectiles(g: Game, dt: number): void {
  const B = CFG.bullet;
  const bullets = g.bullets;
  let w = 0;
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.delay > 0) {
      b.delay -= dt;
      if (b.delay > 0) {
        bullets[w++] = b;
        continue;
      }
    }
    if (b.target.kind === K_STUMP && b.target.state === ALIVE) steer(b, b.target);
    b.pu = b.u;
    b.pv = b.v;
    b.u += b.du * B.speed * dt;
    b.v += b.dv * B.speed * dt;
    b.life -= dt;
    let hit: Tree | null = null;
    if (b.target.state === ALIVE) {
      if (segCircle(b.pu, b.pv, b.u, b.v, b.target.u, b.target.v, hitRadius(b.target)) >= 0) hit = b.target;
    } else {
      hit = firstTreeOnSegment(g, b.pu, b.pv, b.u, b.v, B.hitR);
    }
    if (hit) {
      damageTree(g, hit, b.dmg, b.crit);
      applyBurnPerk(g, hit);
      ricochet(g, hit, b.dmg, b.level, b.bounces);
      const W = CFG.weapons[b.level];
      spawnSparks(g, b.u, b.v, B.height, 3, [W.color, W.core], 120);
      continue;
    }
    if (b.life > 0) bullets[w++] = b;
  }
  bullets.length = w;

  const A = CFG.ally;
  const rockets = g.rockets;
  w = 0;
  for (let i = 0; i < rockets.length; i++) {
    const r = rockets[i];
    if (r.target.kind === K_STUMP && r.target.state === ALIVE) steer(r, r.target);
    r.pu = r.u;
    r.pv = r.v;
    r.u += r.du * A.rocketSpeed * dt;
    r.v += r.dv * A.rocketSpeed * dt;
    r.life -= dt;
    r.t += dt;
    r.smokeT -= dt;
    if (r.smokeT <= 0) {
      r.smokeT = 0.03;
      spawnSmoke(g, r.pu, r.pv, rocketZ(r), 4.5);
    }
    let hit: Tree | null = null;
    if (r.target.state === ALIVE) {
      if (segCircle(r.pu, r.pv, r.u, r.v, r.target.u, r.target.v, hitRadius(r.target)) >= 0) hit = r.target;
    } else {
      hit = firstTreeOnSegment(g, r.pu, r.pv, r.u, r.v, B.hitR);
    }
    if (hit) {
      explode(g, hit.u, hit.v, r.level);
      continue;
    }
    if (r.life <= 0) {
      explode(g, r.u, r.v, r.level);
      continue;
    }
    rockets[w++] = r;
  }
  rockets.length = w;

  const blasts = g.blasts;
  w = 0;
  for (let i = 0; i < blasts.length; i++) {
    const b = blasts[i];
    b.t += dt;
    if (b.t < b.dur) blasts[w++] = b;
  }
  blasts.length = w;
}

/** Довернуть снаряд на движущуюся цель (пень-бегун). */
function steer(p: { u: number; v: number; du: number; dv: number }, t: Tree): void {
  const du = t.u - p.u;
  const dv = t.v - p.v;
  const d = Math.hypot(du, dv);
  if (d < 1) return;
  p.du = du / d;
  p.dv = dv / d;
}

/** Высота ракеты: лёгкая дуга над землёй. */
export function rocketZ(r: Rocket): number {
  const k = Math.min(1, (r.t * CFG.ally.rocketSpeed) / Math.max(40, r.dist));
  return CFG.ally.rocketHeight + Math.sin(k * Math.PI) * Math.min(26, r.dist * 0.12);
}
