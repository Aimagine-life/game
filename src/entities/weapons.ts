// Поведение оружия из арсенала: кто как стреляет и как летят снаряды.
// Шишкострел идёт старым путём (projectiles.ts), остальные — через снаряды Shot, мгновенные разряды Zap и поля Field.
// Урон каждого выстрела — доля «бюджета» ступени (см. arsenal.ts), поэтому все 20 оружий сравнимы по силе.
import type { Game } from '../state';
import { rr } from '../rng';
import { segCircle } from '../util';
import { sfx } from '../audio';
import { WEAPONS, countOf, shotBudget, weaponCd, type WeaponDef, type WeaponId, effectK } from '../arsenal';
import { ALIVE, K_BOSS, K_STUMP, damageTree, hitRadius, lowerBound, targetsInRadius, type Tree } from './trees';
import { applyBurnPerk, fireBullets, firstTreeOnSegment, ricochet, rollHeroDamage } from './projectiles';
import { spawnRing, spawnSmoke, spawnSparks, spawnText, P_LEAF, P_STAR } from './effects';

export type ShotKind = 'pellet' | 'pierce' | 'homing' | 'boom' | 'lob' | 'orb';

/** Летящий снаряд. Одна структура на все виды; лишние поля у вида просто не используются. */
export interface Shot {
  wid: WeaponId;
  tier: number;
  kind: ShotKind;
  u: number;
  v: number;
  pu: number;
  pv: number;
  du: number;
  dv: number;
  speed: number;
  /** сколько ещё живёт, с; возраст с вылета, с; задержка перед вылетом, с */
  life: number;
  age: number;
  delay: number;
  dmg: number;
  crit: boolean;
  hitR: number;
  /** уже задетые цели (пробивающие и бумеранг) */
  hits: Tree[];
  target: Tree | null;
  /** сколько раз ещё может отскочить (перк «Рикошет») */
  bounces: number;
  /** навесной полёт и шар чёрной дыры: из (u0,v0) в (u1,v1) за dur */
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  dur: number;
  /** бумеранг летит назад */
  back: boolean;
  /** гусь: осталось клевков; пауза после клевка, с */
  pecks: number;
  wait: number;
  /** кот в мешке: 0 взрыв, 1 лёд, 2 огонь, 3 ор */
  variant: number;
}

/** Мгновенный разряд: молния, лучи дискошара, луч указки, след рельсы, удар с орбиты. Только картинка. */
export interface Zap {
  wid: WeaponId;
  tier: number;
  /** ломаная в мире: [u0, v0, u1, v1, …]; у удара с орбиты — одна точка (куда бьёт) */
  pts: number[];
  t: number;
  dur: number;
  /** номер луча (цвет у дискошара) */
  idx: number;
}

export type FieldKind = 'hole' | 'erase' | 'strike' | 'blast' | 'heat';

/** Поле на земле: сингулярность, стирающее кольцо, метка удара с орбиты, вспышка взрыва, волна микроволновки. */
export interface Field {
  wid: WeaponId;
  tier: number;
  kind: FieldKind;
  u: number;
  v: number;
  /** радиус действия (у кольца — конечный) */
  r: number;
  t: number;
  dur: number;
  /** до следующего тика урона, с */
  tick: number;
  dmg: number;
  crit: boolean;
  hits: Tree[];
  /** направление (волна микроволновки), рад в мире; вариант взрыва у кота в мешке */
  a: number;
  variant: number;
}

/** Бонус «дальше и шире»: на столько за каждую взятую карточку. */
const AREA_STEP = 0.3;

/** Сколько раз взят бонус «дальше и шире» и действует ли он на это оружие способом kind. */
function reachOf(g: Game, def: WeaponDef, kind: WeaponDef['reach']['kind']): number {
  return def.reach.kind === kind ? g.perks.ricochet : 0;
}

/** Радиус действия оружия (взрыв, аура, сингулярность, ширина волны) с учётом бонуса. */
export function weaponRadius(g: Game, def: WeaponDef): number {
  return (def.radius ?? def.range) * effectK(def) * (1 + AREA_STEP * reachOf(g, def, 'area'));
}

/** Бонус «дальность»: на столько за каждую взятую карточку. */
const RANGE_STEP = 0.2;

/** Дальность оружия с учётом бонусов: на ней бобёр выбирает цель, столько летит снаряд, такой длины луч. */
export function weaponRange(g: Game, def: WeaponDef): number {
  const far = 1 + RANGE_STEP * g.perks.range;
  if (def.kind === 'aura') return weaponRadius(g, def) * far;
  if (def.kind === 'stream') return def.range * far * (1 + 0.15 * reachOf(g, def, 'wide'));
  return def.range * far;
}

const HOLE_TICK = 0.2;
const HOLE_DUR = 2.4;
const STRIKE_DELAY = 0.45;
const ERASE_DUR = 0.7;
/** полуугол конуса микроволновки, рад */
const STREAM_HALF = 0.42;
/** гусь клюёт столько раз за вылет */
const PECKS = [3, 3, 4, 4] as const;
const CAT_WORDS = ['БАБАХ!', 'Бр-р-р!', 'ПШ-Ш-Ш!', 'МЯ-А-АУ!'] as const;

function shot(g: Game, def: WeaponDef, kind: ShotKind, u: number, v: number, du: number, dv: number, speed: number, life: number, dmg: number, crit: boolean): Shot {
  const s: Shot = {
    wid: def.id,
    tier: g.hero.level,
    kind,
    u,
    v,
    pu: u,
    pv: v,
    du,
    dv,
    speed,
    life,
    age: 0,
    delay: 0,
    dmg,
    crit,
    hitR: 16,
    hits: [],
    target: null,
    bounces: reachOf(g, def, 'bounce'),
    u0: u,
    v0: v,
    u1: u,
    v1: v,
    dur: 0,
    back: false,
    pecks: 0,
    wait: 0,
    variant: 0,
  };
  g.shots.push(s);
  return s;
}

/** Все живые цели, которых касается отрезок толщиной r. */
function targetsOnLine(g: Game, u0: number, v0: number, u1: number, v1: number, r: number): Tree[] {
  const out: Tree[] = [];
  const lo = Math.min(u0, u1) - r - 30;
  const hi = Math.max(u0, u1) + r + 30;
  const trees = g.trees;
  for (let i = lowerBound(trees, lo); i < trees.length && trees[i].u <= hi; i++) {
    const t = trees[i];
    if (t.state === ALIVE && segCircle(u0, v0, u1, v1, t.u, t.v, r + 14) >= 0) out.push(t);
  }
  for (const s of g.stumps) if (s.state === ALIVE && segCircle(u0, v0, u1, v1, s.u, s.v, r + 10) >= 0) out.push(s);
  const b = g.boss;
  if (b && b.state === ALIVE && segCircle(u0, v0, u1, v1, b.u, b.v, r + hitRadius(b)) >= 0) out.push(b);
  return out;
}

/** Ближайшая живая цель к точке в радиусе range, кроме перечисленных. */
function nearestExcept(g: Game, u: number, v: number, range: number, except: readonly Tree[]): Tree | null {
  let best: Tree | null = null;
  let bd = range * range;
  for (const t of targetsInRadius(g, u, v, range)) {
    if (except.includes(t)) continue;
    const d = (t.u - u) * (t.u - u) + (t.v - v) * (t.v - v);
    if (d < bd) {
      bd = d;
      best = t;
    }
  }
  return best;
}

function setBurn(t: Tree, dps: number): void {
  if (t.state !== ALIVE) return;
  t.burnDps = Math.max(t.burnT > 0 ? t.burnDps : 0, dps);
  if (t.burnT <= 0) t.burnTick = 0.5;
  t.burnT = Math.max(t.burnT, 2.5);
}

/** Обездвижить: лёд (не атакует, получает больше урона) или оглушение. Боссу обычное оружие нипочём. */
function hold(t: Tree, frozen: number, stun: number): void {
  if (t.state !== ALIVE || t.kind === K_BOSS) return;
  if (frozen > 0) t.frozenT = Math.max(t.frozenT, frozen);
  if (stun > 0) t.stunT = Math.max(t.stunT, stun);
  t.wind = 0;
}

/** Урон в секунду, из которого получен урон dmg одного выстрела (для поджога). */
function perSecond(def: WeaponDef, tier: number, dmg: number): number {
  return dmg / (weaponCd(def, tier) * def.power);
}

/** Попадание одиночным снарядом: урон, особенности оружия, перки. */
function strike(g: Game, s: Shot, t: Tree): void {
  const def = WEAPONS[s.wid];
  damageTree(g, t, s.dmg, s.crit);
  if (def.freeze) hold(t, def.freeze * effectK(def), 0);
  applyBurnPerk(g, t);
  if (s.bounces > 0) {
    ricochet(g, t, s.dmg, s.tier, s.bounces);
    s.bounces = 0;
  }
  if (def.id === 'blaster' && def.radius) {
    // брызги плазмы по соседям
    const splash = Math.max(1, Math.round(s.dmg * 0.35));
    for (const o of targetsInRadius(g, t.u, t.v, def.radius * effectK(def))) if (o !== t) damageTree(g, o, splash, false, def.colors[s.tier]);
  }
  spawnSparks(g, t.u, t.v, 24, 3, [def.colors[s.tier], def.core], 120);
}

/** Взрыв навесного снаряда. */
function burst(g: Game, s: Shot): void {
  const def = WEAPONS[s.wid];
  const R = weaponRadius(g, def);
  const list = targetsInRadius(g, s.u1, s.v1, R);
  const dps = perSecond(def, s.tier, s.dmg);
  let k = 1;
  let frozen = 0;
  let stun = 0;
  let burn = (def.burn ?? 0) * effectK(def);
  if (s.wid === 'catbag') {
    k = [1.6, 0.8, 0.7, 0.8][s.variant];
    frozen = s.variant === 1 ? 2.2 : 0;
    stun = s.variant === 3 ? 2.2 : 0;
    burn = s.variant === 2 ? 1 : 0;
    spawnText(g, s.u1, s.v1, 70, CAT_WORDS[s.variant], def.colors[3], 22, 0.9);
  }
  for (const t of list) {
    damageTree(g, t, Math.max(1, Math.round(s.dmg * k)), s.crit, s.wid === 'nuke' ? def.colors[0] : null);
    hold(t, frozen, stun);
    if (burn > 0) setBurn(t, dps * burn * (1 + 0.4 * g.perks.burn));
    else applyBurnPerk(g, t);
  }
  const big = s.wid === 'nuke';
  g.fields.push({ wid: s.wid, tier: s.tier, kind: 'blast', u: s.u1, v: s.v1, r: R, t: 0, dur: big ? 1.5 : 0.45, tick: 0, dmg: 0, crit: false, hits: [], a: 0, variant: s.variant });
  spawnRing(g, s.u1, s.v1, 10, R, big ? 0.6 : 0.3, def.colors[s.tier], big ? 9 : 5);
  spawnSparks(g, s.u1, s.v1, 20, big ? 26 : 8, [def.colors[s.tier], def.core, '#ffffff'], big ? 320 : 170, P_STAR);
  for (let i = 0; i < (big ? 9 : 3); i++) spawnSmoke(g, s.u1 + rr(g.fx, -R, R) * 0.4, s.v1 + rr(g.fx, -R, R) * 0.4, rr(g.fx, 10, 40), rr(g.fx, 9, big ? 22 : 13));
  if (big) {
    g.shake = Math.max(g.shake, 0.55);
    g.flash = Math.max(g.flash, 0.5);
  }
  sfx.explosion();
}

/** Выстрел героя из его оружия по цели. Перезарядку ставит вызывающий. */
export function fireWeapon(g: Game, target: Tree): void {
  const h = g.hero;
  const def = WEAPONS[h.weapon];
  const tier = h.level;
  // в рекламном демо есть только Шишкострел — остальное поведение в его сборку не попадает
  if (!__GAME__ || def.id === 'cone') {
    fireBullets(g, h.u, h.v, target, tier);
    return;
  }
  const du0 = target.u - h.u;
  const dv0 = target.v - h.v;
  const d0 = Math.hypot(du0, dv0) || 1;
  const nu = du0 / d0;
  const nv = dv0 / d0;
  const mu = h.u + nu * 16;
  const mv = h.v + nv * 16;
  const budget = shotBudget(def, tier);
  const n = countOf(def, tier);
  const roll = (base: number): { dmg: number; crit: boolean } => rollHeroDamage(g, base);

  switch (def.kind) {
    case 'bullet': {
      // прицельные снаряды с разносом: сосулька, бластер
      for (let i = 0; i < n; i++) {
        const off = (i - (n - 1) / 2) * 8;
        const r = roll(budget / n);
        const s = shot(g, def, 'pellet', mu - nv * off, mv + nu * off, nu, nv, def.id === 'blaster' ? 1050 : 820, 0.6, r.dmg, r.crit);
        s.target = target;
        s.delay = i * 0.04;
      }
      break;
    }
    case 'fan': {
      const spread = 0.34;
      const a0 = Math.atan2(nv, nu);
      for (let i = 0; i < n; i++) {
        const a = a0 + (n > 1 ? (i / (n - 1) - 0.5) * 2 * spread : 0) + rr(g.rng, -0.03, 0.03);
        const r = roll(budget / n);
        shot(g, def, 'pellet', mu, mv, Math.cos(a), Math.sin(a), 880, weaponRange(g, def) / 880, r.dmg, r.crit);
      }
      break;
    }
    case 'pierce': {
      const speed = def.id === 'rail' ? 2600 : def.id === 'sword' ? 520 : 1100;
      const r = roll(budget);
      const s = shot(g, def, 'pierce', mu, mv, nu, nv, speed, weaponRange(g, def) / speed, r.dmg, r.crit);
      s.hitR = def.radius ? weaponRadius(g, def) : 12;
      if (def.id === 'rail') {
        g.zaps.push({ wid: def.id, tier, pts: [mu, mv, mu + nu * weaponRange(g, def), mv + nv * weaponRange(g, def)], t: 0, dur: 0.28, idx: 0 });
        g.shake = Math.max(g.shake, 0.12);
      }
      break;
    }
    case 'lob': {
      const r = roll(budget);
      const s = shot(g, def, 'lob', mu, mv, nu, nv, 0, 9, r.dmg, r.crit);
      s.u1 = target.u;
      s.v1 = target.v;
      s.dur = Math.max(0.35, Math.min(0.85, d0 / (def.id === 'nuke' ? 300 : 430)));
      if (def.id === 'catbag') s.variant = Math.floor(g.rng() * 4) % 4;
      break;
    }
    case 'aura': {
      for (const t of targetsInRadius(g, h.u, h.v, weaponRange(g, def))) {
        const r = roll(budget);
        damageTree(g, t, r.dmg, r.crit);
        applyBurnPerk(g, t);
      }
      spawnSparks(g, mu + nu * 18, mv + nv * 18, 22, 2, [def.colors[tier], '#ffffff'], 190, P_LEAF);
      break;
    }
    case 'boomerang': {
      const r = roll(budget);
      const s = shot(g, def, 'boom', mu, mv, nu, nv, 560, 3, r.dmg, r.crit);
      s.hitR = 22;
      break;
    }
    case 'swarm': {
      // бонус добавляет клевки сверх обычных; урон одного клевка считается от обычного числа
      const basePecks = PECKS[tier];
      const pecks = basePecks + reachOf(g, def, 'pecks');
      for (let i = 0; i < n; i++) {
        const r = roll(budget / (n * basePecks));
        const side = n > 1 ? (i - (n - 1) / 2) * 1.1 : rr(g.rng, -0.5, 0.5);
        const s = shot(g, def, 'homing', mu, mv, nu * Math.cos(side) - nv * Math.sin(side), nv * Math.cos(side) + nu * Math.sin(side), 430, 4, r.dmg, r.crit);
        s.target = target;
        s.pecks = pecks;
      }
      break;
    }
    case 'chain': {
      const pts = [mu, mv];
      const done: Tree[] = [];
      let cur: Tree | null = target;
      let r = roll(budget);
      const jumps = n + 2 * reachOf(g, def, 'count');
      for (let j = 0; cur && j <= jumps; j++) {
        pts.push(cur.u, cur.v);
        done.push(cur);
        damageTree(g, cur, r.dmg, r.crit, def.colors[tier]);
        applyBurnPerk(g, cur);
        spawnSparks(g, cur.u, cur.v, 30, 2, [def.colors[tier], '#ffffff'], 150, P_STAR);
        r = { dmg: Math.max(1, Math.round(r.dmg * 0.7)), crit: false };
        cur = nearestExcept(g, cur.u, cur.v, 125, done);
      }
      g.zaps.push({ wid: def.id, tier, pts, t: 0, dur: 0.16, idx: 0 });
      break;
    }
    case 'stream': {
      const a0 = Math.atan2(nv, nu);
      const reachW = reachOf(g, def, 'wide');
      const range = weaponRange(g, def);
      const half = STREAM_HALF * (1 + 0.35 * reachW);
      for (const t of targetsInRadius(g, h.u, h.v, range)) {
        let da = Math.atan2(t.v - h.v, t.u - h.u) - a0;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        if (Math.abs(da) > half && Math.hypot(t.u - h.u, t.v - h.v) > 40) continue;
        const r = roll(budget);
        damageTree(g, t, r.dmg, r.crit);
        if (def.burn) setBurn(t, perSecond(def, tier, r.dmg) * def.burn * effectK(def) * (1 + 0.4 * g.perks.burn));
      }
      g.fields.push({ wid: def.id, tier, kind: 'heat', u: mu, v: mv, r: range, t: 0, dur: 0.3, tick: 0, dmg: 0, crit: false, hits: [], a: a0, variant: 0 });
      break;
    }
    case 'rays': {
      // лучи по ближайшим целям; если целей меньше, чем лучей, — лучи складываются
      const list = targetsInRadius(g, h.u, h.v, weaponRange(g, def)).sort((a, b) => Math.hypot(a.u - h.u, a.v - h.v) - Math.hypot(b.u - h.u, b.v - h.v));
      if (!list.includes(target)) list.unshift(target);
      // бонус добавляет лучи сверх обычных; урон одного луча считается от обычного числа
      const rays = n + 2 * reachOf(g, def, 'count');
      const pick = list.slice(0, rays);
      for (let i = 0; i < rays; i++) {
        const t = pick[i % pick.length];
        const r = roll(budget / n);
        damageTree(g, t, r.dmg, r.crit, def.colors[i % 4]);
        applyBurnPerk(g, t);
        g.zaps.push({ wid: def.id, tier, pts: [h.u, h.v, t.u, t.v], t: 0, dur: 0.2, idx: i });
      }
      break;
    }
    case 'beam': {
      const eu = mu + nu * weaponRange(g, def);
      const ev = mv + nv * weaponRange(g, def);
      for (const t of targetsOnLine(g, mu, mv, eu, ev, 10 + 20 * reachOf(g, def, 'wide'))) {
        const r = roll(budget);
        damageTree(g, t, r.dmg, r.crit, def.colors[tier]);
        applyBurnPerk(g, t);
      }
      g.zaps.push({ wid: def.id, tier, pts: [mu, mv, eu, ev], t: 0, dur: 0.1, idx: 0 });
      break;
    }
    case 'hole': {
      const r = roll(budget);
      const s = shot(g, def, 'orb', mu, mv, nu, nv, 0, 9, r.dmg, r.crit);
      s.u1 = target.u;
      s.v1 = target.v;
      s.dur = Math.max(0.3, d0 / 380);
      break;
    }
    case 'orbital': {
      const r = roll(budget);
      g.fields.push({ wid: def.id, tier, kind: 'strike', u: target.u, v: target.v, r: weaponRadius(g, def), t: 0, dur: STRIKE_DELAY, tick: 0, dmg: r.dmg, crit: r.crit, hits: [], a: 0, variant: 0 });
      break;
    }
    case 'erase': {
      const r = roll(budget);
      g.fields.push({ wid: def.id, tier, kind: 'erase', u: h.u, v: h.v, r: weaponRadius(g, def), t: 0, dur: ERASE_DUR, tick: 0, dmg: r.dmg, crit: r.crit, hits: [], a: 0, variant: 0 });
      g.shake = Math.max(g.shake, 0.25);
      break;
    }
  }
}

function updateShot(g: Game, s: Shot, dt: number): boolean {
  if (s.delay > 0) {
    s.delay -= dt;
    return true;
  }
  s.age += dt;
  s.life -= dt;
  s.pu = s.u;
  s.pv = s.v;
  const h = g.hero;
  switch (s.kind) {
    case 'pellet': {
      if (s.target && s.target.kind === K_STUMP && s.target.state === ALIVE) aimAt(s, s.target, 1);
      s.u += s.du * s.speed * dt;
      s.v += s.dv * s.speed * dt;
      let hit: Tree | null = null;
      if (s.target && s.target.state === ALIVE) {
        if (segCircle(s.pu, s.pv, s.u, s.v, s.target.u, s.target.v, hitRadius(s.target)) >= 0) hit = s.target;
      } else hit = firstTreeOnSegment(g, s.pu, s.pv, s.u, s.v, 20);
      if (hit) {
        strike(g, s, hit);
        return false;
      }
      return s.life > 0;
    }
    case 'pierce': {
      s.u += s.du * s.speed * dt;
      s.v += s.dv * s.speed * dt;
      for (const t of targetsOnLine(g, s.pu, s.pv, s.u, s.v, s.hitR)) {
        if (s.hits.includes(t)) continue;
        s.hits.push(t);
        strike(g, s, t);
      }
      return s.life > 0;
    }
    case 'boom': {
      const def = WEAPONS[s.wid];
      if (!s.back && s.age * s.speed >= weaponRange(g, def)) {
        s.back = true;
        s.hits.length = 0;
      }
      if (s.back) {
        aimAt(s, h, 1);
        if (Math.hypot(h.u - s.u, h.v - s.v) < 22) return false;
      }
      s.u += s.du * s.speed * dt;
      s.v += s.dv * s.speed * dt;
      for (const t of targetsOnLine(g, s.pu, s.pv, s.u, s.v, s.hitR)) {
        if (s.hits.includes(t)) continue;
        s.hits.push(t);
        strike(g, s, t);
      }
      return s.life > 0;
    }
    case 'homing': {
      if (s.wait > 0) {
        // отскочил после клевка и ищет, кого клюнуть дальше
        s.wait -= dt;
        s.u += s.du * s.speed * 0.5 * dt;
        s.v += s.dv * s.speed * 0.5 * dt;
        if (s.wait <= 0) s.target = nearestExcept(g, s.u, s.v, 190, s.target ? [s.target] : []) ?? (s.target && s.target.state === ALIVE ? s.target : null);
        return s.life > 0 && (s.wait > 0 || s.target !== null);
      }
      if (!s.target || s.target.state !== ALIVE) {
        s.target = nearestExcept(g, s.u, s.v, 220, []);
        if (!s.target) return false;
      }
      aimAt(s, s.target, Math.min(1, dt * 9));
      s.u += s.du * s.speed * dt;
      s.v += s.dv * s.speed * dt;
      if (Math.hypot(s.target.u - s.u, s.target.v - s.v) < hitRadius(s.target) + 6) {
        strike(g, s, s.target);
        s.pecks--;
        if (s.pecks <= 0) return false;
        s.du = -s.du;
        s.dv = -s.dv;
        s.wait = 0.16;
      }
      return s.life > 0;
    }
    case 'lob':
    case 'orb': {
      const k = Math.min(1, s.age / s.dur);
      s.u = s.u0 + (s.u1 - s.u0) * k;
      s.v = s.v0 + (s.v1 - s.v0) * k;
      if (k < 1) return true;
      if (s.kind === 'lob') burst(g, s);
      else {
        const def = WEAPONS[s.wid];
        const ticks = Math.round(HOLE_DUR / HOLE_TICK);
        g.fields.push({ wid: s.wid, tier: s.tier, kind: 'hole', u: s.u1, v: s.v1, r: weaponRadius(g, def), t: 0, dur: HOLE_DUR, tick: 0, dmg: Math.max(1, Math.round(s.dmg / ticks)), crit: s.crit, hits: [], a: 0, variant: 0 });
        sfx.zap(false);
      }
      return false;
    }
  }
}

/** Довернуть снаряд на точку; k = 1 — сразу, меньше — плавно (гусь закладывает вираж). */
function aimAt(s: Shot, p: { u: number; v: number }, k: number): void {
  const du = p.u - s.u;
  const dv = p.v - s.v;
  const d = Math.hypot(du, dv);
  if (d < 1) return;
  const nu = s.du + (du / d - s.du) * k;
  const nv = s.dv + (dv / d - s.dv) * k;
  const n = Math.hypot(nu, nv) || 1;
  s.du = nu / n;
  s.dv = nv / n;
}

function updateField(g: Game, f: Field, dt: number): boolean {
  f.t += dt;
  const def = WEAPONS[f.wid];
  switch (f.kind) {
    case 'hole': {
      f.tick -= dt;
      if (f.tick <= 0) {
        f.tick += HOLE_TICK;
        for (const t of targetsInRadius(g, f.u, f.v, f.r)) {
          damageTree(g, t, f.dmg, false, def.colors[f.tier]);
          applyBurnPerk(g, t);
        }
      }
      break;
    }
    case 'erase': {
      const r = f.r * Math.min(1, f.t / f.dur);
      for (const t of targetsInRadius(g, f.u, f.v, r)) {
        if (f.hits.includes(t)) continue;
        f.hits.push(t);
        damageTree(g, t, f.dmg, f.crit, def.colors[f.tier]);
        applyBurnPerk(g, t);
      }
      break;
    }
    case 'strike': {
      if (f.t >= f.dur) {
        for (const t of targetsInRadius(g, f.u, f.v, f.r)) {
          damageTree(g, t, f.dmg, f.crit, def.colors[f.tier]);
          applyBurnPerk(g, t);
        }
        g.zaps.push({ wid: f.wid, tier: f.tier, pts: [f.u, f.v], t: 0, dur: 0.3, idx: 0 });
        g.fields.push({ wid: f.wid, tier: f.tier, kind: 'blast', u: f.u, v: f.v, r: f.r, t: 0, dur: 0.45, tick: 0, dmg: 0, crit: false, hits: [], a: 0, variant: 0 });
        spawnRing(g, f.u, f.v, 10, f.r, 0.3, def.colors[f.tier], 6);
        spawnSparks(g, f.u, f.v, 20, 10, [def.colors[f.tier], '#ffffff'], 220, P_STAR);
        g.shake = Math.max(g.shake, 0.2);
        sfx.explosion();
      }
      break;
    }
    default:
      break;
  }
  return f.t < f.dur;
}

export function updateWeapons(g: Game, dt: number): void {
  if (!__GAME__) return;
  const shots = g.shots;
  let w = 0;
  for (let i = 0; i < shots.length; i++) if (updateShot(g, shots[i], dt)) shots[w++] = shots[i];
  shots.length = w;

  // поля могут порождать новые поля (удар с орбиты → вспышка): идём по снимку длины
  const fields = g.fields;
  const n = fields.length;
  const keep: Field[] = [];
  for (let i = 0; i < n; i++) if (updateField(g, fields[i], dt)) keep.push(fields[i]);
  for (let i = n; i < fields.length; i++) keep.push(fields[i]);
  g.fields = keep;

  const zaps = g.zaps;
  w = 0;
  for (let i = 0; i < zaps.length; i++) {
    zaps[i].t += dt;
    if (zaps[i].t < zaps[i].dur) zaps[w++] = zaps[i];
  }
  zaps.length = w;
}
