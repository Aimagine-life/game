// Четыре поведения врагов: стрелок, корнелом, дупло с пнями-бегунами, взрывник. Облик и названия — из биома уровня,
// урон умножается на угрозу уровня (level.threat).
// Все атаки телеграфируются красным кругом на земле.
import { CFG } from '../config';
import type { Game } from '../state';
import { rr } from '../rng';
import { sfx } from '../audio';
import {
  ALIVE,
  DEAD,
  damageTree,
  K_SHOOTER,
  K_SLAMMER,
  K_SPAWNER,
  K_STUMP,
  lowerBound,
  pushOutOfTrees,
  updateTreeTimers,
  type Tree,
} from './trees';
import { constrain, damageHero } from './hero';
import { spawnSparks, spawnSmoke } from './effects';
import { groundDist } from '../proj';

/**
 * Числа врагов в CFG заданы по ступеням зоны (у уровня кампании их три). Зон бывает больше (бесконечный забег) —
 * тогда берётся последняя ступень, а рост силы даёт threat зоны. Индексировать таблицы зоной напрямую нельзя:
 * за третьей зоной там undefined, и урон по бобру становился NaN.
 */
function byZone(arr: readonly number[], zone: number): number {
  return arr[Math.max(0, Math.min(zone, arr.length - 1))];
}

/** Множитель урона врагов зоны: угроза уровня × угроза зоны. */
function threatOf(g: Game, zone: number): number {
  return g.level.threat * (g.level.zones[zone]?.threat ?? 1);
}

/** Шишка в полёте: летит из (u0,v0) в (u1,v1), там красный круг. */
export interface Cone {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  t: number;
  dur: number;
  r: number;
  dmg: number;
  rot: number;
}

/** Удар корнями вокруг дерева: круг заполняется, затем бьёт. */
export interface Slam {
  u: number;
  v: number;
  t: number;
  dur: number;
  r: number;
  dmg: number;
  tree: Tree;
}

/** Пень-бегун: цель для стрельбы, бежит к герою и бьёт при касании. */
export interface Stump extends Tree {
  vu: number;
  vv: number;
  hitCd: number;
  walk: number;
  face: number;
  spawner: Tree;
}

function spawnStump(g: Game, src: Tree): void {
  const a = g.rng() * Math.PI * 2;
  spawnStumpAt(g, src.u + Math.cos(a) * 30, src.v + Math.sin(a) * 30, src.zone, src);
}

export function spawnStumpAt(g: Game, u: number, v: number, z: number, src: Tree | null = null): void {
  const E = CFG.enemies;
  const zd = g.level.zones[z];
  const hp = Math.round(((zd.hp[0] + zd.hp[1]) / 2) * E.spawner.hpK);
  const st: Stump = {
    id: -1,
    u,
    v,
    species: 1,
    variant: 0,
    scale: 1,
    flip: false,
    hp,
    maxHp: hp,
    reward: Math.round(zd.reward * E.spawner.rewardK),
    zone: z,
    state: ALIVE,
    hitT: 0,
    dieT: 0,
    bar: false,
    deco: false,
    lift: 0,
    kind: K_STUMP,
    atkT: 0,
    wind: 0,
    burnT: 0,
    burnDps: 0,
    burnTick: 0,
    withered: false,
    vu: 0,
    vv: 0,
    hitCd: 0.6,
    walk: 0,
    face: 1,
    spawner: src ?? (g.boss as Tree),
    fuse: 0,
    frozenT: 0,
    stunT: 0,
  };
  st.variant = g.level.biome.index; // облик пня — из биома уровня
  g.stumps.push(st);
  spawnSmoke(g, st.u, st.v, 10, 9);
}

/** Взрыв бум-гриба: валит соседей (цепочкой — другие бум-грибы тоже взрываются) и задевает бобра. */
export function boomerExplode(g: Game, t: Tree): void {
  const B = CFG.enemies.boomer;
  const R = B.radius;
  g.blasts.push({ u: t.u, v: t.v, t: 0, dur: CFG.ally.blastDur * 1.2, rot: g.fx() * 6.28 });
  const dmg = g.level.zones[t.zone].hp[1] * B.dmgK;
  const near = (o: Tree): boolean => o !== t && o.state === ALIVE && groundDist(o.u - t.u, o.v - t.v) < R + 18;
  for (const o of g.trees) if (Math.abs(o.u - t.u) < R + 30 && near(o)) damageTree(g, o, Math.round(dmg), false, '#ffb347');
  for (const o of g.stumps) if (near(o)) damageTree(g, o, Math.round(dmg), false, '#ffb347');
  if (g.boss && g.boss.state === ALIVE && groundDist(g.boss.u - t.u, g.boss.v - t.v) < R + 60) damageTree(g, g.boss, Math.round(dmg), false, '#ffb347');
  const h = g.hero;
  if (groundDist(h.u - t.u, h.v - t.v) < R + CFG.hero.radius * 0.5) damageHero(g, byZone(B.heroDmg, t.zone) * threatOf(g, t.zone), t.u, t.v, 'boom');
  spawnSparks(g, t.u, t.v, 20, 14, g.level.biome.fx.boomSparks, 240);
  for (let i = 0; i < 5; i++) spawnSmoke(g, t.u + rr(g.fx, -24, 24), t.v + rr(g.fx, -24, 24), rr(g.fx, 8, 30), rr(g.fx, 10, 16));
  g.shake = Math.max(g.shake, 0.18);
  sfx.explosion();
}

export function updateEnemies(g: Game, dt: number): void {
  if (g.level.heroHp === null) return;
  const E = CFG.enemies;
  const h = g.hero;
  const active = g.phase === 'play' && !g.chest.opened && !h.dead;

  // Атакующие деревья рядом с героем
  const trees = g.trees;
  const R = 340;
  for (let i = lowerBound(trees, h.u - R); i < trees.length; i++) {
    const t = trees[i];
    if (t.u > h.u + R) break;
    if (t.state !== ALIVE || t.kind === 0) continue;
    if (t.frozenT > 0 || t.stunT > 0) continue; // обездвижен волной
    const z = t.zone;
    const d = Math.hypot(t.u - h.u, t.v - h.v);
    if (t.wind > 0) {
      t.wind -= dt;
      if (t.wind <= 0) {
        t.wind = 0;
        if (t.kind === K_SHOOTER && active) {
          // Бросок в точку, где герой сейчас: стоишь — попадёт, идёшь — увернулся.
          g.cones.push({
            u0: t.u,
            v0: t.v,
            u1: h.u,
            v1: h.v,
            t: 0,
            dur: E.shooter.flight,
            r: E.shooter.radius,
            dmg: byZone(E.shooter.dmg, z) * threatOf(g, z),
            rot: g.fx() * 6,
          });
        }
      }
      continue;
    }
    t.atkT -= dt;
    if (t.atkT > 0 || !active) continue;
    if (t.kind === K_SHOOTER && d < E.shooter.range && g.cones.length < E.maxCones) {
      t.wind = E.shooter.windup;
      g.tipQueue.push('shooter');
      t.atkT = rr(g.rng, E.shooter.cd[0], E.shooter.cd[1]);
    } else if (t.kind === K_SLAMMER && d < E.slammer.trigger) {
      t.wind = E.slammer.windup;
      t.atkT = E.slammer.cd + E.slammer.windup;
      g.slams.push({ u: t.u, v: t.v, t: 0, dur: E.slammer.windup, r: E.slammer.radius, dmg: byZone(E.slammer.dmg, z) * threatOf(g, z), tree: t });
      g.tipQueue.push('slammer');
    } else if (t.kind === K_SPAWNER && d < E.spawner.range) {
      let alive = 0;
      for (const s of g.stumps) if (s.spawner === t && s.state === ALIVE) alive++;
      if (alive < E.spawner.maxAlive) {
        spawnStump(g, t);
        g.tipQueue.push('spawner');
      }
      t.atkT = E.spawner.cd;
    }
  }

  // Шишки
  let w = 0;
  for (let i = 0; i < g.cones.length; i++) {
    const c = g.cones[i];
    c.t += dt;
    c.rot += dt * 9;
    if (c.t >= c.dur) {
      if (groundDist(h.u - c.u1, h.v - c.v1) < c.r + CFG.hero.radius * 0.5) damageHero(g, c.dmg, c.u1, c.v1, 'cone');
      spawnSparks(g, c.u1, c.v1, 4, 7, g.level.biome.fx.coneSparks, 150);
      sfx.thud();
      continue;
    }
    g.cones[w++] = c;
  }
  g.cones.length = w;

  // Удары корнями
  w = 0;
  for (let i = 0; i < g.slams.length; i++) {
    const s = g.slams[i];
    if (s.tree.state !== ALIVE) continue; // дерево срублено — удар отменён
    s.t += dt;
    if (s.t >= s.dur) {
      if (groundDist(h.u - s.u, h.v - s.v) < s.r + CFG.hero.radius * 0.5) damageHero(g, s.dmg, s.u, s.v, 'slam');
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        spawnSparks(g, s.u + Math.cos(a) * s.r * 0.75, s.v + Math.sin(a) * s.r * 0.75, 2, 1, g.level.biome.fx.slamSparks, 90);
      }
      g.shake = Math.max(g.shake, 0.12);
      sfx.slam();
      continue;
    }
    g.slams[w++] = s;
  }
  g.slams.length = w;

  // Пни-бегуны
  const SR = CFG.enemies.stumpRadius;
  w = 0;
  for (let i = 0; i < g.stumps.length; i++) {
    const s = g.stumps[i];
    updateTreeTimers(g, s, dt);
    if (s.state === DEAD) continue;
    if (s.state === ALIVE) {
      s.hitCd = Math.max(0, s.hitCd - dt);
      const du = h.u - s.u;
      const dv = h.v - s.v;
      const d = Math.hypot(du, dv) || 1;
      const calm = s.stunT > 0 ? 0 : s.frozenT > 0 ? 0.3 : 1;
      const sp = active && !h.dead ? byZone(CFG.enemies.spawner.speed, s.zone) * calm : 0;
      // отскок затухает, затем бег к герою
      s.vu *= Math.exp(-6 * dt);
      s.vv *= Math.exp(-6 * dt);
      s.u += ((du / d) * sp + s.vu) * dt;
      s.v += ((dv / d) * sp + s.vv) * dt;
      pushOutOfTrees(g, s, SR);
      constrain(g, s, SR);
      if (sp > 0) s.walk += dt * 14;
      s.face = du >= 0 ? 1 : -1;
      if (d < SR + CFG.hero.radius + 3 && s.hitCd <= 0 && active && s.stunT <= 0) {
        damageHero(g, byZone(CFG.enemies.spawner.dmg, s.zone) * threatOf(g, s.zone), s.u, s.v, 'stump');
        s.hitCd = 0.9;
        s.vu = (-du / d) * 260;
        s.vv = (-dv / d) * 260;
      }
    }
    g.stumps[w++] = s;
  }
  g.stumps.length = w;
}
