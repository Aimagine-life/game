// Ежедневное: календарь входа и сундук янтаря по таймеру. Всё по часам устройства, без сети.
// Календарь не наказывает за пропуск: награды идут по кругу из семи, пропущенный день просто не выдаётся.
import { writeSave, type Save } from '../meta';
import { dayIndex, dayPassed } from '../time';
import { addRewards, grant, type Reward } from './wallet';

/** Семь наград по кругу; седьмая — главная. */
export const CALENDAR: Reward[] = [
  { coins: 100 },
  { coins: 150, bpAny: 6 },
  { amber: 5 },
  { coins: 250, bpAny: 8 },
  { coins: 350 },
  { amber: 10, bpAny: 12 },
  { coins: 600, amber: 25 },
];

/** Сколько янтаря в сундуке по таймеру (за рекламу). */
export const CHEST_AMBER = 6;

export interface DailyState {
  /** какая по счёту награда на очереди, 0–6 */
  index: number;
  /** сегодня ещё не забирали */
  ready: boolean;
}

export function dailyState(s: Save): DailyState {
  return { index: s.daily.count % CALENDAR.length, ready: dayPassed(s.daily.day) };
}

/** Забрать награду дня. doubled — игрок удвоил её (реклама или премиум). */
export function claimDaily(s: Save, doubled: boolean): Reward | null {
  const st = dailyState(s);
  if (!st.ready) return null;
  const base = CALENDAR[st.index];
  const got = grant(s, doubled ? addRewards(base, base) : base, doubled ? 'daily×2' : 'daily');
  s.daily = { day: dayIndex(), count: s.daily.count + 1 };
  writeSave(s);
  return got;
}

