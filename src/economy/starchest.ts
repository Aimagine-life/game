// Сундуки звёзд: у каждого мира на карте шкала звёзд с сундуками (награды — `chests` в записи мира).
// Сундук i открывается, когда звёзд в мире набрано на (i + 1)-ю долю от всех: при трёх сундуках —
// треть, две трети и все. Забирается по порядку, один раз.
import type { WorldDef } from '../content/worlds';
import { logEvent } from '../log';
import { writeSave, type Save } from '../meta';
import { grant, type Reward } from './wallet';

/** Звёзд набрано в мире. */
export function worldStars(s: Save, w: WorldDef): number {
  return w.levels.reduce((a, id) => a + (s.stars[id] ?? 0), 0);
}

/** Сколько звёзд мира нужно для сундука i. */
export function chestNeed(w: WorldDef, i: number): number {
  return Math.round((w.levels.length * 3 * (i + 1)) / w.chests.length);
}

/** Сколько сундуков мира уже забрано. */
export function chestsClaimed(s: Save, w: WorldDef): number {
  return s.starChests[w.id] ?? 0;
}

/** Следующий сундук мира можно забрать прямо сейчас. */
export function chestReady(s: Save, w: WorldDef): boolean {
  const i = chestsClaimed(s, w);
  return i < w.chests.length && worldStars(s, w) >= chestNeed(w, i);
}

/** Забрать следующий сундук мира. null — забирать нечего. */
export function claimStarChest(s: Save, w: WorldDef): Reward | null {
  if (!chestReady(s, w)) return null;
  const i = chestsClaimed(s, w);
  s.starChests[w.id] = i + 1;
  logEvent('starChest', { world: w.id, i });
  const got = grant(s, w.chests[i], `starChest:${w.id}:${i}`);
  writeSave(s);
  return got;
}
