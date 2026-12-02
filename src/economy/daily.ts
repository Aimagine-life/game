// Ежедневное: календарь входа и сундук янтаря по таймеру. Всё по часам устройства, без сети.
// Календарь не наказывает за пропуск: награды идут по кругу из семи, пропущенный день просто не выдаётся.
import { logEvent } from '../log';
import { writeSave, type Save } from '../meta';
import { clockOk, dayIndex, now } from '../time';
import { addRewards, grant, type Reward } from './wallet';

/** Семь наград по кругу; седьмая — главная. */
export const CALENDAR: Reward[] = [
  { coins: 100 },
  { coins: 150 },
  { amber: 5 },
  { coins: 250 },
  { coins: 350 },
  { amber: 10 },
  { coins: 600, amber: 25 },
];

/** Сколько янтаря в сундуке по таймеру (за рекламу). */
export const CHEST_AMBER = 6;

export interface DailyState {
  /** какая по счёту награда на очереди, 0–6 */
  index: number;
  /** сегодня ещё не забирали */
  ready: boolean;
  /** часы устройства перевели назад — выдача приостановлена */
  blocked: boolean;
}

export function dailyState(s: Save): DailyState {
  const blocked = !clockOk(s);
  return { index: s.daily.count % CALENDAR.length, ready: !blocked && dayIndex() > s.daily.day, blocked };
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

/** Начало сессии: запомнить первую сессию (от неё считается стартовый набор) и счётчик заходов. */
export function startSession(s: Save): void {
  clockOk(s);
  if (!s.firstSeen) s.firstSeen = now();
  s.sessions++;
  logEvent('session', { n: s.sessions, coins: s.coins, amber: s.amber, premium: s.premium });
  writeSave(s);
}
