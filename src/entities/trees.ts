import { CFG, COLORS } from '../config';
import type { Game } from '../state';
import type { LevelDef } from '../levels';
import { SPECIES, type TreePalette } from '../content/species';
import { BIOMES, type EnemyRole } from '../content/biomes';
import { fmt } from '../util';
import { groundDist } from '../proj';
import { emit } from '../bus';
import { ri } from '../rng';
import { spawnLeaves, spawnNumber, spawnText } from './effects';
import { spawnBills } from './money';
import { healHero } from './hero';
import { boomerExplode } from './enemies';
import { bossDefeated } from './chest';
import { sfx } from '../audio';

export const ALIVE = 0;
export const DYING = 1;
export const DEAD = 2;

// Виды деревьев по поведению
export const K_NORMAL = 0;
export const K_SHOOTER = 1;
export const K_SLAMMER = 2;
export const K_SPAWNER = 3;
export const K_STUMP = 4;
/** бум-гриб: подстреленный раздувается и взрывается */
export const K_BOOMER = 5;
/** босс мира */
export const K_BOSS = 6;

export interface Tree {
  id: number;
  u: number;
  v: number;
  /** индекс вида в реестре SPECIES (только у обычных деревьев) */
  species: number;
  /** у обычного дерева — цветовой вариант вида; у врага, пня и босса — номер биома в реестре BIOMES */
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
  /** Поведение: обычное / шишкомёт / корнелом / дупло / пень-бегун */
  kind: number;
  /** перезарядка атаки и замах (замах > 0 — дерево готовится ударить) */
  atkT: number;
  wind: number;
  /** поджог */
  burnT: number;
  burnDps: number;
  burnTick: number;
  /** поглощено Порослью (без награды) */
  withered: boolean;
  /** запал бум-гриба (секунды до взрыва; 0 — не горит) */
  fuse: number;
  /** заморожен (ледяная волна) / парализован (шоковая волна): не атакует */
  frozenT: number;
  stunT: number;
}

/** Поведение врага по его роли в биоме (облик роли — в записи биома). */
export const ROLE_KIND: Record<EnemyRole, number> = { shooter: K_SHOOTER, slammer: K_SLAMMER, spawner: K_SPAWNER, boomer: K_BOOMER };
const KIND_ROLE: Record<number, EnemyRole> = { [K_SHOOTER]: 'shooter', [K_SLAMMER]: 'slammer', [K_SPAWNER]: 'spawner', [K_BOOMER]: 'boomer' };

/** Облик врага, пня или босса: у них variant — номер биома уровня в реестре. */
function lookOf(t: Tree): { palette: TreePalette; top: number } {
  const b = BIOMES[t.variant];
  if (t.kind === K_STUMP) return b.stump;
  if (t.kind === K_BOSS) return b.boss;
  return b.enemies[KIND_ROLE[t.kind]];
}

export function paletteOf(t: Tree): TreePalette {
  if (t.kind === K_NORMAL) return SPECIES[t.species].variants[t.variant];
  return lookOf(t).palette;
}

/** Верх кроны над «ножкой» (юниты, без масштаба дерева). */
export function treeTop(t: Tree): number {
  if (t.kind === K_NORMAL) return SPECIES[t.species].top;
  return lookOf(t).top;
}

export function zoneOf(level: LevelDef, u: number): number {
  let z = 0;
  for (let i = 0; i < level.zones.length; i++) if (u >= level.zones[i].from) z = i;
  return z;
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

/**
 * Цель видна игроку: её основание на экране. Бобёр и еноты стреляют только по видимому, какой бы ни была
 * дальность оружия: иначе дальнобойное оружие рубит лес за краем экрана, игрок не понимает, куда уходят
 * выстрелы, а енотам не остаётся целей. Рекламное демо не меняется.
 */
export function onScreen(g: Game, u: number, v: number): boolean {
  if (!__GAME__) return true;
  const c = g.cam;
  const x = c.sx(u, v);
  const y = c.sy(u, v);
  return x > 4 && x < c.W - 4 && y > 24 && y < c.H + 10;
}

/** Ближайшая живая цель (дерево или пень-бегун) в радиусе, видимая на экране. */
export function nearestTree(g: Game, u: number, v: number, range: number): Tree | null {
  const trees = g.trees;
  let best: Tree | null = null;
  let bd = range * range;
  for (let i = lowerBound(trees, u - range); i < trees.length; i++) {
    const t = trees[i];
    if (t.u > u + range) break;
    if (t.state !== ALIVE || !onScreen(g, t.u, t.v)) continue;
    const du = t.u - u;
    const dv = t.v - v;
    const d = du * du + dv * dv;
    if (d < bd) {
      bd = d;
      best = t;
    }
  }
  for (const t of g.stumps) {
    if (t.state !== ALIVE || !onScreen(g, t.u, t.v)) continue;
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

/**
 * Цель для стрельбы: сначала пень-бегун, если он близко (прямая угроза),
 * иначе ближайшее дерево.
 */
export function pickTarget(g: Game, u: number, v: number, range: number): Tree | null {
  const R = Math.min(range, CFG.enemies.stumpPriority);
  let best: Tree | null = null;
  let bd = R * R;
  for (const t of g.stumps) {
    if (t.state !== ALIVE || !onScreen(g, t.u, t.v)) continue;
    const d = (t.u - u) * (t.u - u) + (t.v - v) * (t.v - v);
    if (d < bd) {
      bd = d;
      best = t;
    }
  }
  if (best) return best;
  // босс на поляне важнее обычных деревьев
  const b = g.boss;
  if (b && b.state === ALIVE && b.active && onScreen(g, b.u, b.v) && Math.hypot(b.u - u, b.v - v) - 50 < range) return b;
  return nearestTree(g, u, v, range);
}

/** Все живые цели в радиусе R от точки по земле: деревья, пни, босс. */
export function targetsInRadius(g: Game, u: number, v: number, R: number): Tree[] {
  const out: Tree[] = [];
  const trees = g.trees;
  for (let i = lowerBound(trees, u - R - 20); i < trees.length && trees[i].u < u + R + 20; i++) {
    const t = trees[i];
    if (t.state === ALIVE && groundDist(t.u - u, t.v - v) < R) out.push(t);
  }
  for (const s of g.stumps) if (s.state === ALIVE && groundDist(s.u - u, s.v - v) < R) out.push(s);
  const b = g.boss;
  if (b && b.state === ALIVE && groundDist(b.u - u, b.v - v) < R + 50 * b.scale) out.push(b);
  return out;
}

/** Радиус попадания по цели. */
export function hitRadius(t: Tree): number {
  if (t.kind === K_BOSS) return 62 * t.scale;
  if (t.kind === K_STUMP) return CFG.bullet.hitR * 0.75;
  return CFG.bullet.hitR;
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

export function damageTree(g: Game, t: Tree, dmg: number, crit: boolean, color: string | null = null): void {
  if (t.state !== ALIVE) return;
  if (t.frozenT > 0) dmg = Math.round(dmg * 1.25); // по замороженному — больнее
  t.hp -= dmg;
  g.stats.dmgDealt += dmg;
  t.hitT = CFG.trees.hitT;
  t.bar = true;
  spawnNumber(g, t.u, t.v, dmg, crit, color, t.kind === K_STUMP ? 20 : 46);
  if (t.hp <= 0) killTree(g, t);
}

function killTree(g: Game, t: Tree): void {
  t.hp = 0;
  t.state = DYING;
  t.dieT = CFG.trees.dieT;
  if (t.kind === K_BOSS) {
    t.dieT = 1.2;
    bossDefeated(g);
  }
  if (t.kind === K_BOOMER) {
    t.fuse = CFG.enemies.boomer.fuse;
    t.dieT = t.fuse + CFG.trees.dieT;
    sfx.fuse();
    g.tipQueue.push('boomer');
  }
  t.wind = 0;
  t.burnT = 0;
  spawnLeaves(g, t);
  const reward = Math.round(t.reward * (1 + CFG.perks.greed * g.perks.greed) * g.bonus.billK);
  const small = t.kind === K_STUMP;
  spawnBills(g, t.u, t.v, reward, small ? 2 : ri(g.fx, CFG.trees.billsMin, CFG.trees.billsMax));
  spawnText(g, t.u, t.v, small ? 44 : 104, '+' + fmt(reward), COLORS.money, small ? 18 : 22, 0.95);
  if (g.perks.sap > 0) healHero(g, CFG.perks.sap * g.perks.sap);
  g.stats.trees++;
  if (g.level.heroHp !== null) emit(g.save, 'tree', 1, g.hero.weapon);
  sfx.treeDown();
}

/** Поросль поглощает дерево: без награды. */
export function witherTree(g: Game, t: Tree): void {
  if (t.state !== ALIVE) return;
  t.state = DYING;
  t.dieT = CFG.trees.dieT;
  t.withered = true;
  t.wind = 0;
  spawnLeaves(g, t);
}

export function updateTreeTimers(g: Game, t: Tree, dt: number): void {
  if (t.hitT > 0) t.hitT = Math.max(0, t.hitT - dt);
  if (t.frozenT > 0) t.frozenT = Math.max(0, t.frozenT - dt);
  if (t.stunT > 0) t.stunT = Math.max(0, t.stunT - dt);
  if (t.state === DYING) {
    if (t.fuse > 0) {
      t.fuse -= dt;
      if (t.fuse <= 0) {
        t.fuse = 0;
        boomerExplode(g, t);
      }
    }
    t.dieT -= dt;
    if (t.dieT <= 0) {
      t.dieT = 0;
      t.state = DEAD;
    }
    return;
  }
  if (t.burnT > 0 && t.state === ALIVE) {
    t.burnT -= dt;
    t.burnTick -= dt;
    if (t.burnTick <= 0) {
      t.burnTick = 0.5;
      damageTree(g, t, Math.max(1, Math.round(t.burnDps * 0.5)), false, '#ff9a2e');
    }
  }
}

export function updateTrees(g: Game, dt: number): void {
  for (const t of g.trees) {
    if (t.state === DEAD) continue;
    updateTreeTimers(g, t, dt);
  }
}
