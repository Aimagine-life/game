// Шина событий игры. Бой и мета сообщают сюда, что произошло; задания, достижения, события недели и счётчики
// подписываются и сами решают, что с этим делать. Бой ничего не знает о заданиях — только emit().
import type { Save } from './meta';

/**
 * Что может произойти (n — сколько, tag — уточнение):
 * tree — срублено дерево (tag — оружие); bills — собрано купюр (n — сумма); station — куплена станция;
 * cache — открыт тайник; win / lose — итог уровня (tag — id уровня); stars — получено звёзд (n);
 * boss — побеждён босс; perfect — уровень без урона; zen — пройдено в дзене (n — метры за забег);
 * weaponUnlock / weaponUp — открыто или улучшено оружие; gadget — получена примочка; ad — просмотрена реклама;
 * purchase — совершена покупка.
 */
export type GameEvent =
  | 'tree'
  | 'bills'
  | 'station'
  | 'cache'
  | 'win'
  | 'lose'
  | 'stars'
  | 'boss'
  | 'perfect'
  | 'zen'
  | 'weaponUnlock'
  | 'weaponUp'
  | 'gadget'
  | 'ad'
  | 'purchase';

export type Handler = (save: Save, e: GameEvent, n: number, tag: string) => void;

const handlers: Handler[] = [];

/** Подписаться на события игры (один раз, при загрузке модуля). */
export function on(h: Handler): void {
  handlers.push(h);
}

/** Сообщить о событии. Рекламное демо мету не ведёт — там подписчиков нет. */
export function emit(save: Save, e: GameEvent, n = 1, tag = ''): void {
  for (const h of handlers) h(save, e, n, tag);
}
