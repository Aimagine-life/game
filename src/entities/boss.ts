// Босс мира на поляне в конце тропы (облик и надписи — из биома уровня). Просыпается, когда бобёр входит на поляну.
// Приёмы по кругу: кольцо корней, залп шишек, дорожка шипов, призыв пней. На 50% HP — ярость.
import { CFG } from '../config';
import type { Game } from '../state';
import { rr } from '../rng';
import { sfx } from '../audio';
import { ALIVE, K_BOSS, type Tree } from './trees';
import { spawnStumpAt } from './enemies';
import { spawnRing, spawnSparks, spawnText } from './effects';

export interface Boss extends Tree {
  active: boolean;
  cd: number;
  step: number;
  enraged: boolean;
  /** анимация рыка при пробуждении/ярости */
  roarT: number;
}

export const BOSS_R = 58;

/** Радиус столкновения босса с учётом размера. */
export function bossR(g: Game): number {
  return BOSS_R * (g.level.boss?.scale ?? 1);
}

export function createBoss(g: Game): Boss | null {
  const B = g.level.boss;
  if (!B) return null;
  const z = g.level.zones.length - 1;
  return {
    id: -2,
    u: B.u,
    v: 0,
    species: 1,
    variant: g.level.biome.index, // облик босса — из биома уровня
    scale: B.scale ?? 1,
    flip: false,
    hp: B.hp,
    maxHp: B.hp,
    reward: 3000,
    zone: z,
    state: ALIVE,
    hitT: 0,
    dieT: 0,
    bar: true,
    deco: false,
    lift: 0,
    kind: K_BOSS,
    atkT: 0,
    wind: 0,
    burnT: 0,
    burnDps: 0,
    burnTick: 0,
    withered: false,
    fuse: 0,
    frozenT: 0,
    stunT: 0,
    active: false,
    cd: 1.6,
    step: 0,
    enraged: false,
    roarT: 0,
  };
}

export function updateBoss(g: Game, dt: number): void {
  const b = g.boss;
  if (!b || b.state !== ALIVE) return;
  const h = g.hero;
  const D = CFG.boss;
  b.roarT = Math.max(0, b.roarT - dt);
  const dist = Math.hypot(h.u - b.u, h.v - b.v);
  if (!b.active) {
    if (dist < g.level.boss!.arena + 70 && g.phase === 'play') {
      b.active = true;
      b.roarT = 1;
      b.cd = 1.6;
      g.shake = Math.max(g.shake, 0.4);
      spawnText(g, b.u, b.v, 170, g.level.boss!.name + ' проснулся!', '#ff6a5a', 26, 1.6);
      sfx.roar();
      g.tipQueue.push('boss');
    }
    return;
  }
  if (g.phase !== 'play' || h.dead) return;
  if (b.stunT > 0) return; // парализован шоковой волной
  if (!b.enraged && b.hp < b.maxHp * 0.5) {
    b.enraged = true;
    b.roarT = 1;
    b.cd = Math.min(b.cd, 1);
    g.shake = Math.max(g.shake, 0.4);
    spawnText(g, b.u, b.v, 170, g.level.biome.boss.rage, '#ff3b30', 26, 1.4);
    spawnRing(g, b.u, b.v, 30, 220, 0.6, '#ff3b30', 8);
    sfx.roar();
  }
  b.cd -= dt;
  if (b.cd > 0) return;
  const e = b.enraged;
  const threat = g.level.threat;
  b.cd = e ? D.cdEnraged : D.cd;
  const P = g.level.boss!.patterns;
  const pattern = P[b.step % P.length];
  b.step++;
  if (pattern === 'ring') {
    const rr0 = D.ringR * (0.85 + 0.15 * (g.level.boss!.scale ?? 1));
    g.slams.push({ u: b.u, v: b.v, t: 0, dur: e ? 0.95 : 1.2, r: rr0, dmg: (e ? D.ringDmg * 1.25 : D.ringDmg) * threat, tree: b });
  } else if (pattern === 'volley') {
    const n = e ? 5 : 3;
    for (let i = 0; i < n; i++) {
      const ou = i === 0 ? 0 : rr(g.rng, -75, 75);
      const ov = i === 0 ? 0 : rr(g.rng, -75, 75);
      g.cones.push({
        u0: b.u,
        v0: b.v,
        u1: h.u + ou,
        v1: Math.max(-135, Math.min(135, h.v + ov)),
        t: -i * 0.12,
        dur: 1.0,
        r: 40,
        dmg: D.coneDmg * threat,
        rot: g.fx() * 6,
      });
    }
  } else if (pattern === 'spikes') {
    // дорожка шипов от дуба к бобру: каждый следующий бьёт чуть позже
    const du = h.u - b.u;
    const dv = h.v - b.v;
    const d = Math.hypot(du, dv) || 1;
    const n = 4;
    for (let i = 1; i <= n; i++) {
      const R0 = bossR(g);
      const k = Math.min(1.15, (R0 + 30 + ((d - R0 - 30) * i) / n) / d);
      g.slams.push({
        u: b.u + du * k,
        v: Math.max(-140, Math.min(140, b.v + dv * k)),
        t: 0,
        dur: (e ? 0.55 : 0.7) + i * 0.14,
        r: 50,
        dmg: D.spikeDmg * threat,
        tree: b,
      });
    }
  } else {
    const n = e ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const a = Math.atan2(h.v - b.v, h.u - b.u) + (i - (n - 1) / 2) * 0.9;
      spawnStumpAt(g, b.u + Math.cos(a) * (bossR(g) + 26), b.v + Math.sin(a) * (bossR(g) + 26), b.zone);
    }
    spawnSparks(g, b.u, b.v, 20, 10, g.level.biome.boss.sparks, 160);
  }
  b.roarT = Math.max(b.roarT, 0.3);
}
