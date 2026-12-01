// Мета-прогресс: монеты, звёзды за уровни, постоянная прокачка бобра в «Мастерской».
// Сохраняется в этом браузере (localStorage); без хранилища игра работает, но не помнит прогресс.
import type { LevelDef } from './levels';

export type UpgId = 'hp' | 'dmg' | 'rate' | 'speed' | 'cash';

export interface UpgDef {
  id: UpgId;
  name: string;
  max: number;
  /** прибавка за уровень */
  step: number;
  /** базовая цена; дальше ×1.45 за уровень */
  base: number;
  /** текст эффекта для уровня lvl */
  effect: (lvl: number) => string;
  /** иконка — один из перков (переиспользуем картинки) */
  icon: 'hide' | 'heavy' | 'rapid' | 'paws' | 'greed';
}

export const UPGRADES: UpgDef[] = [
  { id: 'hp', name: 'Крепкая шкура', max: 8, step: 12, base: 60, effect: (l) => `+${l * 12} здоровья`, icon: 'hide' },
  { id: 'dmg', name: 'Острые пули', max: 10, step: 0.08, base: 70, effect: (l) => `+${l * 8}% урона`, icon: 'heavy' },
  { id: 'rate', name: 'Ловкие лапы', max: 8, step: 0.05, base: 70, effect: (l) => `+${l * 5}% скорострельности`, icon: 'rapid' },
  { id: 'speed', name: 'Быстрый бег', max: 6, step: 0.04, base: 50, effect: (l) => `+${l * 4}% скорости`, icon: 'paws' },
  { id: 'cash', name: 'Заначка', max: 6, step: 150, base: 50, effect: (l) => `+${l * 150} денег на старте`, icon: 'greed' },
];

export interface Save {
  coins: number;
  /** уровень бобра и опыт на текущем уровне */
  level: number;
  xp: number;
  /** лучшие звёзды по уровням (0 — не пройден) */
  stars: Record<string, number>;
  upg: Record<UpgId, number>;
  /** уже показанные окна-подсказки (враги, механики) */
  seen: string[];
}

const KEY = 'lesoproryv.save.v1';

function empty(): Save {
  return { coins: 0, level: 1, xp: 0, stars: {}, upg: { hp: 0, dmg: 0, rate: 0, speed: 0, cash: 0 }, seen: [] };
}

export function loadSave(): Save {
  const s = empty();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return s;
    const d = JSON.parse(raw) as Partial<Save>;
    if (typeof d.coins === 'number' && d.coins >= 0) s.coins = Math.floor(d.coins);
    if (typeof d.level === 'number' && d.level >= 1) s.level = Math.min(99, Math.floor(d.level));
    if (typeof d.xp === 'number' && d.xp >= 0) s.xp = Math.floor(d.xp);
    if (d.stars && typeof d.stars === 'object') {
      for (const [k, v] of Object.entries(d.stars)) if (typeof v === 'number') s.stars[k] = Math.max(0, Math.min(3, v));
    }
    if (d.upg && typeof d.upg === 'object') {
      for (const u of UPGRADES) {
        const v = (d.upg as Record<string, unknown>)[u.id];
        if (typeof v === 'number') s.upg[u.id] = Math.max(0, Math.min(u.max, Math.floor(v)));
      }
    }
    if (Array.isArray(d.seen)) s.seen = d.seen.filter((x): x is string => typeof x === 'string').slice(0, 64);
  } catch {
    /* хранилище недоступно */
  }
  return s;
}

export function writeSave(s: Save): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* хранилище недоступно — не страшно */
  }
}

export function upgCost(u: UpgDef, lvl: number): number {
  return Math.round((u.base * Math.pow(1.45, lvl)) / 10) * 10;
}

/** Купить следующий уровень улучшения; true — куплено. */
export function buyUpgrade(s: Save, id: UpgId): boolean {
  const u = UPGRADES.find((x) => x.id === id)!;
  const lvl = s.upg[id];
  if (lvl >= u.max) return false;
  const cost = upgCost(u, lvl);
  if (s.coins < cost) return false;
  s.coins -= cost;
  s.upg[id] = lvl + 1;
  writeSave(s);
  return true;
}

/** Множители и прибавки от мастерской для забега. */
export interface MetaBonus {
  hp: number;
  dmg: number;
  rate: number;
  speed: number;
  cash: number;
}

export function metaBonus(s: Save): MetaBonus {
  const get = (id: UpgId): number => s.upg[id] * UPGRADES.find((u) => u.id === id)!.step;
  const lv = s.level - 1;
  return {
    hp: get('hp') + lv * LEVEL_HP,
    dmg: (1 + get('dmg')) * (1 + lv * LEVEL_DMG),
    rate: 1 + get('rate'),
    speed: 1 + get('speed'),
    cash: get('cash'),
  };
}

// ---------- Уровень бобра ----------
/** за каждый уровень бобра: +здоровье, +урон (сами по себе, без покупок) */
export const LEVEL_HP = 5;
export const LEVEL_DMG = 0.03;

/** Опыт до следующего уровня. */
export function xpNeed(level: number): number {
  return Math.round(60 * Math.pow(level, 1.35));
}

export function levelReward(level: number): number {
  return 40 + level * 20;
}

/** Начислить опыт; возвращает новые уровни (монеты за них уже начислены). */
export function addXp(s: Save, xp: number): number[] {
  const ups: number[] = [];
  s.xp += xp;
  while (s.xp >= xpNeed(s.level) && s.level < 99) {
    s.xp -= xpNeed(s.level);
    s.level++;
    s.coins += levelReward(s.level);
    ups.push(s.level);
  }
  return ups;
}

/** Уровень открыт, если пройден предыдущий в мире. */
export function unlocked(s: Save, world: string[], id: string): boolean {
  const i = world.indexOf(id);
  return i <= 0 || (s.stars[world[i - 1]] ?? 0) > 0;
}

export interface LevelResult {
  win: boolean;
  stars: number;
  coins: number;
  /** побит рекорд звёзд */
  best: boolean;
  xp: number;
  /** новые уровни бобра за этот забег */
  levelUps: number[];
}

/**
 * Звёзды: ★ — пройти; ★★ — и закончить с половиной здоровья;
 * ★★★ — ещё и без «Ещё шанса», открыв все тайники (на уровне без тайников — с 80% здоровья).
 */
export function starsFor(level: LevelDef, hpFrac: number, revived: boolean, cachesOpened: number): number {
  let s = 1;
  if (hpFrac >= 0.5) s = 2;
  const allCaches = level.caches.length > 0 ? cachesOpened >= level.caches.length : hpFrac >= 0.8;
  if (s === 2 && !revived && allCaches) s = 3;
  return s;
}

/** Награда за победу: больше за звёзды; повторное прохождение — половина. */
export function winCoins(level: LevelDef, stars: number, firstWin: boolean): number {
  return Math.round(level.coins * (1 + 0.25 * (stars - 1)) * (firstWin ? 1 : 0.5));
}

/** Утешительные монеты за поражение — по пройденной доле пути. */
export function loseCoins(level: LevelDef, progress: number): number {
  return Math.round(level.coins * 0.3 * Math.max(0, Math.min(1, progress)));
}
