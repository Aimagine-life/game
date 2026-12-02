// Лесопилка: копит монеты, пока игрок не играет. Склад ограничен (заполнился — простаивает), поэтому
// заходить стоит несколько раз в день. Улучшение за монеты поднимает выработку и склад.
// Время — только из src/time.ts и только вперёд: часы перевели назад — ничего не копится, пока время не догонит
// записанное, и забор не отодвигает отсчёт назад. Перевод вперёд лишь берёт выработку взаймы у будущего.
// Запись далеко в будущем (часы ошибались) чинит repairClock() в src/economy/session.ts — с общим лимитом починок.
import { logEvent } from '../log';
import { writeSave, type Save } from '../meta';
import { HOUR, now } from '../time';
import { grant, pay, type Reward } from './wallet';

export interface MillLevel {
  /** монет в час */
  rate: number;
  /** сколько часов выработки помещается на склад */
  capH: number;
  /** цена улучшения до этого уровня (у первого — 0) */
  cost: number;
}

export const MILL: readonly MillLevel[] = [
  { rate: 60, capH: 5, cost: 0 },
  { rate: 100, capH: 6, cost: 800 },
  { rate: 150, capH: 7, cost: 1500 },
  { rate: 220, capH: 8, cost: 2600 },
  { rate: 300, capH: 9, cost: 4200 },
  { rate: 400, capH: 10, cost: 6500 },
  { rate: 520, capH: 11, cost: 9500 },
  { rate: 680, capH: 12, cost: 14000 },
];

const lvlOf = (s: Save): MillLevel => MILL[Math.max(0, Math.min(MILL.length, s.mill.lvl) - 1)];

export function millRate(s: Save): number {
  return lvlOf(s).rate;
}

export function millCap(s: Save): number {
  const L = lvlOf(s);
  return L.rate * L.capH;
}

/** Сколько монет на складе сейчас. */
export function millStored(s: Save, t = now()): number {
  const dt = Math.max(0, t - s.mill.since);
  return Math.min(millCap(s), Math.floor(s.mill.bank + (millRate(s) * dt) / HOUR));
}

/** Через сколько мс склад заполнится (0 — уже полон). */
export function millFullIn(s: Save, t = now()): number {
  const left = millCap(s) - millStored(s, t);
  return left <= 0 ? 0 : Math.ceil((left * HOUR) / millRate(s));
}

/** Есть что забрать: накопилось хотя бы на час работы. Это условие значка на кнопке. */
export function millReady(s: Save): boolean {
  return millStored(s) >= millRate(s);
}

/** Запустить лесопилку при первом заходе. Зовёт syncMeta(). */
export function syncMill(s: Save): void {
  if (s.mill.since > 0) return;
  s.mill.since = now();
  writeSave(s);
}

/** Забрать монеты со склада. null — пусто. */
export function collectMill(s: Save): Reward | null {
  const n = millStored(s);
  if (n <= 0) return null;
  s.mill.bank = 0;
  // отсчёт только вперёд: если часы стоят раньше записанного, он остаётся там, где был
  s.mill.since = Math.max(s.mill.since, now());
  logEvent('mill', { act: 'collect', n, lvl: s.mill.lvl });
  const got = grant(s, { coins: n }, 'mill');
  writeSave(s);
  return got;
}

/** Цена следующего улучшения; 0 — уровень высший. */
export function millUpCost(s: Save): number {
  return s.mill.lvl >= MILL.length ? 0 : MILL[s.mill.lvl].cost;
}

export function canUpgradeMill(s: Save): boolean {
  const c = millUpCost(s);
  return c > 0 && s.coins >= c;
}

/** Улучшить: накопленное остаётся на складе, дальше копится по новой выработке. */
export function upgradeMill(s: Save): boolean {
  if (!canUpgradeMill(s)) return false;
  const stored = millStored(s);
  if (!pay(s, { coins: millUpCost(s) }, 'millUp')) return false;
  s.mill.bank = stored;
  s.mill.since = Math.max(s.mill.since, now());
  s.mill.lvl++;
  logEvent('mill', { act: 'upgrade', lvl: s.mill.lvl });
  writeSave(s);
  return true;
}
