// Чертежи: вторая половина прокачки оружия. Улучшение стоит монет и чертежей этого оружия, а чертежи падают
// из наград — за победу, из кладов, за задания, календарь и события. Поэтому каждая награда двигает какую-то
// полоску в мастерской, и прогресс виден всегда. Чертежи закрытого оружия копятся тоже: набрал BP_UNLOCK —
// собираешь оружие из чертежей бесплатно, даже если бобёр до него ещё не дорос.
import { WEAPONS, WEAPON_IDS, WEAPON_MAX_LEVEL, type WeaponId } from '../arsenal';
import { mulberry32 } from '../rng';
import type { Save } from '../meta';

/** Сколько чертежей нужно, чтобы поднять оружие с уровня i на i + 1 (индекс — текущий уровень). */
export const BP_NEED = [0, 4, 6, 9, 13, 18, 24, 32, 42, 55] as const;
/** Сколько чертежей закрытого оружия нужно, чтобы собрать его бесплатно. */
export const BP_UNLOCK = 10;
/** Повторно выпавшее оружие превращается в столько его чертежей. */
export const BP_DUPLICATE = 10;

/** Сколько чертежей нужно до следующего шага: улучшения (у открытого) или сборки (у закрытого); 0 — уровень высший. */
export function bpNeed(s: Save, id: WeaponId): number {
  const lvl = s.wlv[id];
  if (lvl <= 0) return BP_UNLOCK;
  return lvl >= WEAPON_MAX_LEVEL ? 0 : BP_NEED[lvl];
}

export function bpHave(s: Save, id: WeaponId): number {
  return s.bp[id] ?? 0;
}

/** Закрытое оружие можно собрать из чертежей. */
export function canAssemble(s: Save, id: WeaponId): boolean {
  return s.wlv[id] === 0 && bpHave(s, id) >= BP_UNLOCK;
}

/**
 * Чьи чертежи выпали: половина — оружия в лапах (его качают), треть — другого открытого,
 * остальное — ближайшего закрытого (зовёт открыть следующее). Выбор детерминирован счётчиком бросков в сохранении.
 */
export function pickBlueprint(s: Save): WeaponId {
  s.bpRolls = (s.bpRolls ?? 0) + 1;
  const r = mulberry32((s.bpRolls * 2654435761 + s.sessions * 97) >>> 0);
  const owned = WEAPON_IDS.filter((id) => s.wlv[id] > 0 && s.wlv[id] < WEAPON_MAX_LEVEL);
  const locked = WEAPON_IDS.filter((id) => s.wlv[id] === 0).sort((a, b) => WEAPONS[a].needLevel - WEAPONS[b].needLevel);
  const x = r();
  const inPaws = s.wlv[s.weapon] > 0 && s.wlv[s.weapon] < WEAPON_MAX_LEVEL;
  if (x < 0.5 && inPaws) return s.weapon;
  if (x < 0.8 && owned.length) return owned[Math.floor(r() * owned.length)];
  if (locked.length) return locked[0];
  return owned.length ? owned[Math.floor(r() * owned.length)] : s.weapon;
}
