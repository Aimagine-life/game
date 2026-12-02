// Сессия: старт игры и приведение меты к текущим суткам и неделе.
import { logEvent } from '../log';
import { writeSave, type Save } from '../meta';
import { DAY, dayIndex, now } from '../time';
import { syncEvent } from './events';
import { rollQuests } from './quests';
import { syncMill } from './sawmill';

/** Отметить начало сессии (первая сессия запускает срок стартового набора). */
export function startSession(s: Save): void {
  if (!s.firstSeen) s.firstSeen = now();
  s.sessions++;
  logEvent('session', { n: s.sessions, coins: s.coins, amber: s.amber, premium: s.premium });
  writeSave(s);
}

/** Запись в сохранении дальше стольких суток в будущем — это уже не часовой пояс, а ошибка часов. */
const AHEAD_DAYS = 7;
/** Сколько раз за жизнь сохранения чиним такую запись: больше — значит, часы крутят нарочно. */
const CLOCK_FIXES = 2;

/**
 * Часы когда-то стояли далеко в будущем (опечатка в годе), и сохранение запомнило те сутки. По правилу
 * «только вперёд» награды ждали бы той даты. Перепривязываем записи к сегодняшнему дню как уже полученные:
 * ничего не выдаётся и не сбрасывается, завтра всё пойдёт как обычно. Число починок ограничено, чтобы
 * переводом часов туда-сюда нельзя было крутить награды.
 */
export function repairClock(s: Save): void {
  const today = dayIndex();
  // сутки вперёд: у дневных записей — номер суток, у лесопилки — момент, с которого она копит
  const ahead = Math.max(Math.max(s.daily.day, s.quests.day, s.ads.day) - today, Math.floor((s.mill.since - now()) / DAY));
  if (ahead <= AHEAD_DAYS || s.clockFixes >= CLOCK_FIXES) return;
  s.clockFixes++;
  s.daily.day = Math.min(s.daily.day, today);
  s.quests.day = Math.min(s.quests.day, today);
  s.ads.day = Math.min(s.ads.day, today);
  for (const id of Object.keys(s.ads.last)) s.ads.last[id] = Math.min(s.ads.last[id], now());
  s.firstSeen = Math.min(s.firstSeen, now());
  s.mill.since = Math.min(s.mill.since, now());
  // событие той, будущей недели здесь не доиграть: начинаем событие текущей (очки зарабатываются заново)
  s.event = { id: '', pts: 0, claimed: 0 };
  logEvent('clockFix', { n: s.clockFixes, ahead });
  writeSave(s);
}

/**
 * Привести мету к текущим суткам и неделе: задания дня, событие, оружие недели.
 * Зовётся на старте, при создании каждого забега (createGame) и каждый кадр карты: приложение на телефоне возвращается из фона
 * без перезапуска, и полночь может наступить, пока игра открыта. Пока сутки и неделя те же, это пара сравнений.
 */
export function syncMeta(s: Save): void {
  repairClock(s);
  rollQuests(s);
  syncEvent(s);
  syncMill(s);
}
