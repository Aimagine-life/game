// Примочки бобра: что надето, кроме оружия. Три слота — голова, спина, талисман; в каждом по одной вещи.
// Запись — это данные: слот, эффект, цена. Рисунок на бобре — в src/render/gadgets.ts под тем же id.
// Эффекты складываются с прокачкой в metaBonus() (src/meta.ts); движок про примочки не знает.

import { byId } from '../util';

export type GadgetSlot = 'head' | 'back' | 'charm';
export const GADGET_SLOTS: readonly GadgetSlot[] = ['head', 'back', 'charm'];
export const SLOT_NAMES: Record<GadgetSlot, string> = { head: 'Голова', back: 'Спина', charm: 'Талисман' };

/** Что примочка меняет. Все поля — прибавки; множители задаются долей (0.1 = +10%). */
export interface GadgetFx {
  /** здоровье */
  hp?: number;
  /** урон, скорострельность, скорость бега: +доля */
  dmg?: number;
  rate?: number;
  speed?: number;
  /** купюр на старте уровня */
  cash?: number;
  /** монет за уровень: +доля */
  coinK?: number;
  /** купюр с дерева: +доля */
  billK?: number;
  /** тяга к купюрам: раньше срываются с места и быстрее летят, +доля */
  magnet?: number;
  /** здоровья в секунду */
  regen?: number;
  /** шанс крита: +доля */
  crit?: number;
  /** опыта бобра: +доля */
  xpK?: number;
}

export interface GadgetDef {
  id: string;
  slot: GadgetSlot;
  name: string;
  /** шутка в карточке */
  joke: string;
  /** что даёт, одной строкой — должно совпадать с fx */
  how: string;
  rarity: 0 | 1 | 2 | 3;
  /** цена одной валютой: монеты или янтарь (вещей «только за деньги» нет — см. docs/architecture.md, экономика) */
  cost: { coins?: number; amber?: number };
  fx: GadgetFx;
}

const G = (d: GadgetDef): GadgetDef => d;

export const GADGETS: GadgetDef[] = [
  // --- голова ---
  G({ id: 'hat_pot', slot: 'head', name: 'Кастрюля', joke: 'Суп доели, шлем остался. Крышка в комплект не входит.', how: '+20 здоровья', rarity: 0, cost: { coins: 400 }, fx: { hp: 20 } }),
  G({ id: 'hat_ushanka', slot: 'head', name: 'Ушанка', joke: 'В лесу жарко, зато стильно. Уши развеваются на бегу.', how: '+8% скорости бега', rarity: 0, cost: { coins: 900 }, fx: { speed: 0.08 } }),
  G({ id: 'hat_foil', slot: 'head', name: 'Корона из фольги', joke: 'Защищает от лучей, налогов и здравого смысла.', how: '+12% монет за уровень', rarity: 1, cost: { amber: 60 }, fx: { coinK: 0.12 } }),
  G({ id: 'hat_viking', slot: 'head', name: 'Рога викинга', joke: 'Историки говорят, что рогов не было. Историков в лесу нет.', how: '+10% урона', rarity: 2, cost: { amber: 120 }, fx: { dmg: 0.1 } }),
  // --- спина ---
  G({ id: 'back_vacuum', slot: 'back', name: 'Рюкзак-пылесос', joke: 'Сосёт купюры с полутора полян. Шумит, но окупается.', how: 'Купюры срываются к бобру раньше и летят в 1.6 раза быстрее', rarity: 0, cost: { coins: 600 }, fx: { magnet: 0.6 } }),
  G({ id: 'back_thermos', slot: 'back', name: 'Термос с чаем', joke: 'Чай с малиной лечит всё, кроме Поросли.', how: '+1 здоровья в секунду', rarity: 1, cost: { coins: 1400 }, fx: { regen: 1 } }),
  G({ id: 'back_jet', slot: 'back', name: 'Ранец на тяге', joke: 'Не летает. Но подталкивает и красиво дымит.', how: '+12% скорости бега', rarity: 2, cost: { amber: 90 }, fx: { speed: 0.12 } }),
  G({ id: 'back_safe', slot: 'back', name: 'Сейф за спиной', joke: 'Тяжёлый, зато всё своё ношу с собой. Код — день рождения бобра.', how: '+15% купюр с каждого дерева', rarity: 2, cost: { amber: 110 }, fx: { billK: 0.15 } }),
  // --- талисман ---
  G({ id: 'charm_acorn', slot: 'charm', name: 'Счастливый жёлудь', joke: 'Счастлив уже тем, что его не зарядили в дробовик.', how: '+15% опыта бобра', rarity: 0, cost: { coins: 500 }, fx: { xpK: 0.15 } }),
  G({ id: 'charm_ticket', slot: 'charm', name: 'Билет на трамвай', joke: 'Трамвай №7 больше не ходит. Билет действителен вечно.', how: '+200 купюр на старте уровня', rarity: 0, cost: { coins: 800 }, fx: { cash: 200 } }),
  G({ id: 'charm_horseshoe', slot: 'charm', name: 'Подкова', joke: 'Найдена в лесу. Лошадь не найдена, вопросов больше, чем ответов.', how: '+8% к шансу крита', rarity: 1, cost: { coins: 1800 }, fx: { crit: 0.08 } }),
  G({ id: 'charm_clover', slot: 'charm', name: 'Четырёхлистный кактус', joke: 'Редкость. Приносит удачу и занозы в равных долях.', how: '+10% скорострельности', rarity: 2, cost: { amber: 100 }, fx: { rate: 0.1 } }),
  // --- лежит в стартовом наборе, но продаётся и за янтарь ---
  G({ id: 'hat_gold', slot: 'head', name: 'Золотая каска', joke: 'Выдаётся бобрам, которые поддержали стройку. Блестит даже ночью.', how: '+25 здоровья и +10% монет за уровень', rarity: 3, cost: { amber: 250 }, fx: { hp: 25, coinK: 0.1 } }),
];

export const GADGET_BY_ID: Record<string, GadgetDef> = /*#__PURE__*/ byId(GADGETS);

/** Сложить эффекты надетых примочек. */
export function gearFx(gear: Record<GadgetSlot, string | null>): Required<GadgetFx> {
  const out: Required<GadgetFx> = { hp: 0, dmg: 0, rate: 0, speed: 0, cash: 0, coinK: 0, billK: 0, magnet: 0, regen: 0, crit: 0, xpK: 0 };
  for (const slot of GADGET_SLOTS) {
    const def = gear[slot] ? GADGET_BY_ID[gear[slot]!] : undefined;
    if (!def) continue;
    for (const k of Object.keys(def.fx) as (keyof GadgetFx)[]) out[k] += def.fx[k] ?? 0;
  }
  return out;
}
