// Событие недели: каждую неделю (с понедельника) — своё, по кругу. Всё по часам устройства, без сети.
// Событие — запись: за что идут очки, какое оружие дают попробовать и какие награды на вехах.
// Оружие события можно брать в бой всю неделю, даже если оно не открыто: так игрок пробует то, чего у него нет.
import { WEAPONS, WEAPON_IDS, type WeaponId } from '../arsenal';
import { on, type GameEvent } from '../bus';
import { writeSave, type Save } from '../meta';
import { msToWeekEnd, weekIndex, weekPassed } from '../time';
import { grant, type Reward } from './wallet';

export interface EventDef {
  id: string;
  name: string;
  /** описание в тоне игры */
  desc: string;
  /** правило очков словами */
  rule: string;
  /** за какое событие игры идут очки и сколько за единицу */
  event: GameEvent;
  per: number;
  /** оружие недели: его дают попробовать, и очки идут только с ним */
  weapon?: WeaponId;
  /** вехи: очки → награда */
  milestones: { pts: number; reward: Reward }[];
}

const MILESTONES = (k: number, last: Reward): EventDef['milestones'] => [
  { pts: 100 * k, reward: { coins: 200, bpAny: 5 } },
  { pts: 300 * k, reward: { amber: 5 } },
  { pts: 700 * k, reward: { coins: 600, bpAny: 12 } },
  { pts: 1300 * k, reward: { amber: 15 } },
  { pts: 2200 * k, reward: last },
];

export const EVENTS: EventDef[] = [
  {
    id: 'goose',
    name: 'Гусиная неделя',
    desc: 'Гусь вышел на тропу войны и согласен работать бесплатно. Но только эту неделю.',
    rule: 'Очко за каждое дерево, срубленное Гусём возмездия. Гусь на эту неделю открыт всем.',
    event: 'tree',
    per: 1,
    weapon: 'goose',
    milestones: MILESTONES(1, { amber: 30, gadgets: ['charm_horseshoe'] }),
  },
  {
    id: 'lumber',
    name: 'Неделя лесоповала',
    desc: 'План по древесине горит. Лес тоже скоро загорится.',
    rule: 'Очко за каждое срубленное дерево, любым оружием.',
    event: 'tree',
    per: 0.5,
    milestones: MILESTONES(1, { amber: 30, gadgets: ['back_thermos'] }),
  },
  {
    id: 'saw',
    name: 'Неделя нежности',
    desc: 'Бензопила «Нежность» раздаёт объятия всем желающим. Желающих нет, но кто их спрашивает.',
    rule: 'Очко за каждое дерево, спиленное Бензопилой. Пила на эту неделю открыта всем.',
    event: 'tree',
    per: 1,
    weapon: 'saw',
    milestones: MILESTONES(1, { amber: 30, gadgets: ['hat_ushanka'] }),
  },
  {
    id: 'stars',
    name: 'Звёздная неделя',
    desc: 'Комиссия по звёздам приехала с проверкой. Улыбаемся и рубим аккуратно.',
    rule: '40 очков за каждую заработанную звезду.',
    event: 'stars',
    per: 40,
    milestones: MILESTONES(1, { amber: 30, gadgets: ['hat_foil'] }),
  },
  {
    id: 'zen',
    name: 'Неделя тишины',
    desc: 'Бобёр ушёл в себя и в лес. Вернётся не скоро, зато спокойным.',
    rule: 'Очко за каждые 2 метра в дзене.',
    event: 'zen',
    per: 0.5,
    milestones: MILESTONES(1, { amber: 30, gadgets: ['back_vacuum'] }),
  },
];

/** Событие текущей недели. */
export function currentEvent(): EventDef {
  return EVENTS[((weekIndex() % EVENTS.length) + EVENTS.length) % EVENTS.length];
}

/** Сколько осталось до конца события из сохранения, мс. */
export function eventLeft(s: Save): number {
  return msToWeekEnd(savedWeek(s));
}

/** Номер недели, к которой привязано сохранение (нет записи — раньше любой недели). */
function savedWeek(s: Save): number {
  const w = Number(s.event.id.split('@')[1]);
  return Number.isFinite(w) ? w : -Infinity;
}

/**
 * Событие, к которому привязано сохранение. Очки, вехи и оружие недели считаются от него, а не от часов:
 * иначе после смены недели можно забрать вехи нового события за очки старого.
 */
export function eventOf(s: Save): EventDef {
  const id = s.event.id.split('@')[0];
  return EVENTS.find((e) => e.id === id) ?? currentEvent();
}

/**
 * Привести сохранение к событию текущей недели: новая неделя — очки с нуля, чужое оружие недели — на склад.
 * Неделя идёт только вперёд: перевод часов назад или смена часового пояса событие не сбрасывают.
 */
export function syncEvent(s: Save): void {
  // событие, которого больше нет в реестре (убрали в обновлении), — тоже повод начать с нуля
  if (weekPassed(savedWeek(s)) || !EVENTS.some((e) => e.id === s.event.id.split('@')[0])) {
    s.event = { id: `${currentEvent().id}@${weekIndex()}`, pts: 0, claimed: 0 };
    writeSave(s);
  }
  heldWeapon(s);
}

/** Оружие недели можно брать в бой, даже если оно не открыто. */
export function trialWeapon(s: Save): WeaponId | null {
  return eventOf(s).weapon ?? null;
}

/** Можно ли взять оружие в бой: открыто или это оружие недели. */
export function weaponUsable(s: Save, id: WeaponId): boolean {
  return s.wlv[id] > 0 || trialWeapon(s) === id;
}

/**
 * Оружие, с которым бобёр идёт в бой. Неделя кончилась, а в лапах осталось чужое оружие недели —
 * оно возвращается на склад, бобёр берёт свой первый открытый ствол.
 */
export function heldWeapon(s: Save): WeaponId {
  if (!weaponUsable(s, s.weapon)) {
    s.weapon = WEAPON_IDS.find((id) => s.wlv[id] > 0) ?? WEAPON_IDS[0];
    writeSave(s);
  }
  return s.weapon;
}

/** Веха, которую можно забрать прямо сейчас (индекс) или −1. */
export function eventReady(s: Save): number {
  const ms = eventOf(s).milestones;
  return s.event.claimed < ms.length && s.event.pts >= ms[s.event.claimed].pts ? s.event.claimed : -1;
}

export function claimEvent(s: Save): Reward | null {
  const i = eventReady(s);
  if (i < 0) return null;
  s.event.claimed = i + 1;
  return grant(s, eventOf(s).milestones[i].reward, `event:${s.event.id}:${i + 1}`);
}

/** Название оружия недели для подписи. */
export function eventWeaponName(s: Save): string | null {
  const w = trialWeapon(s);
  return w ? WEAPONS[w].name : null;
}

// в рекламном демо меты нет: без подписки модуль в его сборку не попадает
if (__GAME__) on((s, e, n, tag) => {
  const ev = eventOf(s);
  if (ev.event !== e) return;
  if (ev.weapon && tag !== ev.weapon) return;
  s.event.pts += n * ev.per;
});
