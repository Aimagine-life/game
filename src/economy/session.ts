// Сессия: старт игры и приведение меты к текущим суткам и неделе.
import { logEvent } from '../log';
import { writeSave, type Save } from '../meta';
import { now } from '../time';
import { syncEvent } from './events';
import { rollQuests } from './quests';

/** Отметить начало сессии (первая сессия запускает срок стартового набора). */
export function startSession(s: Save): void {
  if (!s.firstSeen) s.firstSeen = now();
  s.sessions++;
  logEvent('session', { n: s.sessions, coins: s.coins, amber: s.amber, premium: s.premium });
  writeSave(s);
}

/**
 * Привести мету к текущим суткам и неделе: задания дня, событие, оружие недели.
 * Зовётся на старте, при создании каждого забега (createGame) и каждый кадр карты: приложение на телефоне возвращается из фона
 * без перезапуска, и полночь может наступить, пока игра открыта. Пока сутки и неделя те же, это пара сравнений.
 */
export function syncMeta(s: Save): void {
  rollQuests(s);
  syncEvent(s);
}
