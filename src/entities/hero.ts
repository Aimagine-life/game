import { CFG } from '../config';
import type { Game } from '../state';
import type { LevelDef } from '../levels';
import type { GadgetSlot } from '../content/gadgets';
import { WEAPONS, weaponCd, type WeaponId } from '../arsenal';
import { clamp } from '../util';
import { scrX, scrY, wldU, wldV } from '../proj';
import { sfx } from '../audio';
import { music } from '../music';
import { ALIVE, pickTarget, pushOutOfTrees, zoneOf, type Tree } from './trees';
import { logEvent } from '../log';
import { fireWeapon, weaponRange } from './weapons';
import { bossR } from './boss';
import { finishLevel } from '../state';
import { P_LEAF, spawnRing, spawnSparks, spawnText } from './effects';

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
  // --- здоровье (прототип) ---
  hp: number;
  maxHp: number;
  /** неуязвимость после удара */
  inv: number;
  /** время с последнего урона (для регенерации) */
  calm: number;
  /** красная вспышка урона */
  hurtT: number;
  /** оружие из арсенала и его отделка (0–3, по уровню прокачки) */
  weapon: WeaponId;
  trim: number;
  /**
   * Облик оружия (какой из четырёх рисунков): в игре — от уровня прокачки в мастерской и за забег не меняется.
   * null — как в рекламном демо: рисунок меняется вместе с мощностью (level).
   */
  look: number | null;
  /** перезарядка щита из коры (0 — щит готов) */
  shieldT: number;
  /** щит в руке: 0 — нет (разбит или перк не взят), 1 — поднят; между — анимация появления */
  shieldUp: number;
  dead: boolean;
  deadT: number;
  /** надетые примочки по слотам (id из src/content/gadgets.ts); движок их только хранит — рисует drawHero */
  gear: Record<GadgetSlot, string | null>;
}

export function createHero(level: LevelDef, weapon: WeaponId = 'cone', trim = 0): Hero {
  const hp = level.heroHp ?? 0;
  return {
    u: level.start.u,
    v: level.start.v,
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
    hp,
    maxHp: hp,
    inv: 0,
    calm: 0,
    hurtT: 0,
    weapon,
    trim,
    look: null,
    shieldT: 0,
    shieldUp: 0,
    dead: false,
    deadT: 0,
    gear: { head: null, back: null, charm: null },
  };
}

/** Удержание круга внутри тропы и вне сундука. */
export function constrain(g: Game, o: { u: number; v: number }, r: number): void {
  const hw = CFG.path.halfWidth;
  o.v = clamp(o.v, -hw + r - 2, hw - r + 2);
  o.u = clamp(o.u, CFG.hero.minU, g.level.length - 12);
  const pushOut = (cu: number, cv: number, R: number): void => {
    const du = o.u - cu;
    const dv = o.v - cv;
    const d2 = du * du + dv * dv;
    if (d2 < R * R) {
      const d = Math.sqrt(d2) || 0.001;
      o.u = cu + (du / d) * R;
      o.v = cv + (dv / d) * R;
    }
  };
  pushOut(g.chest.u, g.chest.v, CFG.chest.radius + r);
  const b = g.boss;
  if (b && b.state === ALIVE) pushOut(b.u, b.v, bossR(g) + r);
}

export function hasHp(g: Game): boolean {
  return g.level.heroHp !== null;
}

export function healHero(g: Game, n: number): void {
  const h = g.hero;
  if (!hasHp(g) || h.dead) return;
  h.hp = Math.min(h.maxHp, h.hp + n);
}

function die(g: Game): void {
  const h = g.hero;
  logEvent('death', { t: Math.round(g.playTime), tier: h.level, zone: zoneOf(g.level, h.u), by: g.stats.dmgBy });
  h.hp = 0;
  h.dead = true;
  h.deadT = 0;
  g.phase = 'lost';
  g.lostT = 0;
  g.stats.time = g.playTime;
  finishLevel(g, false);
  music.sting('lose');
}

/** Удар по герою из точки (fu, fv). Учитывает неуязвимость и щит. */
export function damageHero(g: Game, dmg: number, fu: number, fv: number, src = 'hit'): void {
  const h = g.hero;
  if (!hasHp(g) || h.dead || g.phase !== 'play' || g.chest.opened || h.inv > 0) return;
  if (g.perks.bark > 0 && h.shieldT <= 0) {
    h.shieldT = CFG.perks.barkCd / g.perks.bark;
    h.inv = 0.35;
    h.shieldUp = 0; // щит разлетается щепками и отрастает после перезарядки
    spawnSparks(g, h.u, h.v, 22, 10, ['#c89a5a', '#e0b070', '#6b4426'], 150, P_LEAF);
    spawnRing(g, h.u, h.v, 14, 46, 0.3, '#e0b070', 5);
    spawnText(g, h.u, h.v, 60, 'Блок!', '#f0c070', 18, 0.7);
    sfx.block();
    return;
  }
  h.hp -= dmg;
  h.inv = CFG.hero.iframes;
  h.hurtT = 0.35;
  h.calm = 0;
  g.stats.dmgTaken += dmg;
  g.stats.dmgBy[src] = (g.stats.dmgBy[src] || 0) + dmg;
  // отталкивание от источника
  const du = h.u - fu;
  const dv = h.v - fv;
  const d = Math.hypot(du, dv);
  if (d > 1) {
    h.u += (du / d) * CFG.hero.knockback;
    h.v += (dv / d) * CFG.hero.knockback;
    pushOutOfTrees(g, h, CFG.hero.radius);
    constrain(g, h, CFG.hero.radius);
  }
  spawnText(g, h.u, h.v, 64, '-' + Math.round(dmg), '#ff5a4a', 22, 0.8);
  spawnSparks(g, h.u, h.v, 24, 6, ['#ff5a4a', '#ffffff'], 140);
  g.shake = Math.max(g.shake, 0.2);
  sfx.hurt();
  if (h.hp <= 0) die(g);
}

/** Непрерывный урон (стена Поросли): без неуязвимости и щита. */
export function drainHero(g: Game, dps: number, dt: number): void {
  const h = g.hero;
  if (!hasHp(g) || h.dead || g.phase !== 'play' || g.chest.opened) return;
  h.hp -= dps * dt;
  h.calm = 0;
  h.hurtT = Math.max(h.hurtT, 0.2);
  g.stats.dmgTaken += dps * dt;
  g.stats.dmgBy.wall = (g.stats.dmgBy.wall || 0) + dps * dt;
  if (h.hp <= 0) die(g);
}

export function updateHero(g: Game, dt: number): void {
  const h = g.hero;
  const P = CFG.perks;
  const active = g.phase === 'play' && !g.chest.opened && !h.dead;
  const mx = active ? g.move.x : 0;
  const my = active ? g.move.y : 0;
  const mag = Math.hypot(mx, my);
  const speed = CFG.hero.speed * (1 + P.paws * g.perks.paws) * g.bonus.speed;
  if (mag > 0.001) {
    // Экранное направление -> мировое обратной проекцией; скорость по земле не зависит от направления.
    const wu = wldU(mx, my);
    const wv = wldV(mx, my);
    const k = (mag * speed) / Math.hypot(wu, wv);
    h.vu = wu * k;
    h.vv = wv * k;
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

  // Здоровье: неуязвимость, регенерация, щит
  h.inv = Math.max(0, h.inv - dt);
  h.hurtT = Math.max(0, h.hurtT - dt);
  h.shieldT = Math.max(0, h.shieldT - dt);
  const shieldReady = g.perks.bark > 0 && h.shieldT <= 0 && !h.dead;
  h.shieldUp = shieldReady ? Math.min(1, h.shieldUp + dt / 0.35) : 0;
  h.calm += dt;
  if (h.dead) h.deadT += dt;
  if (hasHp(g) && !h.dead && g.perks.regen > 0 && h.calm > P.regenDelay) healHero(g, P.regen * g.perks.regen * dt);
  // примочка с лечением (bonus.regen) работает всегда, без паузы после урона
  if (hasHp(g) && !h.dead && g.bonus.regen > 0) healHero(g, g.bonus.regen * dt);

  // Автострельба по ближайшему живому дереву.
  const weapon = WEAPONS[h.weapon];
  h.target = h.dead ? null : pickTarget(g, h.u, h.v, weaponRange(g, weapon));
  h.cd = Math.max(0, h.cd - dt);
  if (active && h.target && h.cd <= 0) {
    fireWeapon(g, h.target);
    h.cd = weaponCd(weapon, h.level) / ((1 + P.rapid * g.perks.rapid) * g.bonus.rate);
    h.recoil = 1;
    h.flashT = 0.05;
    if (h.weapon === 'cone') sfx.shot(h.level);
    else sfx.weapon(h.weapon, h.level);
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
  // вращающиеся части: у Шишкострела крутится только миниган, у остальных — пока есть цель
  if (h.target && (h.weapon !== 'cone' || h.level === 3)) h.spin += dt * (h.weapon === 'cone' ? 30 : 14);
}
