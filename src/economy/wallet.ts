// Кошелёк: единственное место, где игроку что-то выдаётся или списывается.
// Любая награда — за уровень, задание, рекламу, покупку — идёт через grant(); любая трата — через pay().
// Обе функции пишут в журнал и сохраняют, поэтому «куда делись монеты» всегда видно по записям.
import { WEAPONS, WEAPON_MAX_LEVEL, type WeaponId } from '../arsenal';
import { GADGET_BY_ID } from '../content/gadgets';
import { emit } from '../bus';
import { logEvent } from '../log';
import { addXp, writeSave, type Save } from '../meta';
import { fmt, plural } from '../util';
import { BP_DUPLICATE, pickBlueprint } from './blueprints';

/** Что можно выдать. Одна запись может содержать несколько полей. */
export interface Reward {
  coins?: number;
  amber?: number;
  xp?: number;
  /** открыть оружие (если уже открыто — половина его цены монетами) */
  weapon?: WeaponId;
  /** примочки по id (если уже есть — компенсация монетами) */
  gadgets?: string[];
  /** включить «Бобёр-премиум» */
  premium?: boolean;
  /** чертежи конкретного оружия */
  bp?: Partial<Record<WeaponId, number>>;
  /** столько чертежей случайного оружия (чьи — решает pickBlueprint при выдаче) */
  bpAny?: number;
}

export interface Cost {
  coins?: number;
  amber?: number;
  /** чертежи конкретного оружия */
  bp?: Partial<Record<WeaponId, number>>;
}

/** Компенсация за примочку, которая у игрока уже есть. */
const DUP_GADGET_COINS = 300;

/**
 * Выдать награду. source — откуда она (для журнала): 'level', 'quest:trees', 'ad:chest', 'store:starter'…
 * Возвращает то, что игрок получил на самом деле (повторное оружие превращается в его чертежи, а если оно
 * уже на высшем уровне и чертежи ему не нужны — в монеты).
 */
export function grant(s: Save, r: Reward, source: string): Reward {
  const got: Reward = {};
  let coins = r.coins ?? 0;
  const bp: Partial<Record<WeaponId, number>> = { ...(r.bp ?? {}) };
  if (r.bpAny && r.bpAny > 0) {
    const id = pickBlueprint(s);
    bp[id] = (bp[id] ?? 0) + Math.round(r.bpAny);
  }
  if (r.weapon) {
    // повторное оружие превращается в его чертежи
    if (s.wlv[r.weapon] >= WEAPON_MAX_LEVEL) coins += Math.round(WEAPONS[r.weapon].price / 2);
    else if (s.wlv[r.weapon] > 0) bp[r.weapon] = (bp[r.weapon] ?? 0) + BP_DUPLICATE;
    else {
      s.wlv[r.weapon] = 1;
      got.weapon = r.weapon;
      emit(s, 'weaponUnlock', 1, r.weapon);
    }
  }
  for (const id of r.gadgets ?? []) {
    if (!GADGET_BY_ID[id]) continue;
    if (s.gadgets[id]) coins += DUP_GADGET_COINS;
    else {
      s.gadgets[id] = 1;
      (got.gadgets ??= []).push(id);
      emit(s, 'gadget', 1, id);
    }
  }
  if (coins > 0) {
    s.coins += Math.round(coins);
    got.coins = Math.round(coins);
  }
  if (r.amber) {
    s.amber += Math.round(r.amber);
    got.amber = Math.round(r.amber);
  }
  if (r.xp) {
    addXp(s, Math.round(r.xp));
    got.xp = Math.round(r.xp);
  }
  for (const [id, n] of Object.entries(bp) as [WeaponId, number][]) {
    if (!WEAPONS[id] || !(n > 0)) continue;
    s.bp[id] = (s.bp[id] ?? 0) + Math.round(n);
    (got.bp ??= {})[id] = Math.round(n);
  }
  if (r.premium && !s.premium) {
    s.premium = true;
    got.premium = true;
  }
  logEvent('grant', { src: source, ...got, coinsNow: s.coins, amberNow: s.amber });
  writeSave(s);
  return got;
}

export function canPay(s: Save, c: Cost): boolean {
  return s.coins >= (c.coins ?? 0) && s.amber >= (c.amber ?? 0) && Object.entries(c.bp ?? {}).every(([id, n]) => (s.bp[id as WeaponId] ?? 0) >= (n ?? 0));
}

/** Списать цену. what — на что (для журнала). false — не хватило, ничего не списано. */
export function pay(s: Save, c: Cost, what: string): boolean {
  if (!canPay(s, c)) return false;
  s.coins -= c.coins ?? 0;
  s.amber -= c.amber ?? 0;
  for (const [id, n] of Object.entries(c.bp ?? {}) as [WeaponId, number][]) s.bp[id] = (s.bp[id] ?? 0) - n;
  logEvent('pay', { what, ...c, coinsNow: s.coins, amberNow: s.amber });
  writeSave(s);
  return true;
}

/** Сложить две награды (для «×2 за рекламу» и сводных окон). */
export function addRewards(a: Reward, b: Reward): Reward {
  return {
    coins: (a.coins ?? 0) + (b.coins ?? 0) || undefined,
    amber: (a.amber ?? 0) + (b.amber ?? 0) || undefined,
    xp: (a.xp ?? 0) + (b.xp ?? 0) || undefined,
    weapon: a.weapon ?? b.weapon,
    gadgets: [...(a.gadgets ?? []), ...(b.gadgets ?? [])].length ? [...(a.gadgets ?? []), ...(b.gadgets ?? [])] : undefined,
    premium: a.premium || b.premium || undefined,
    bp: a.bp || b.bp ? { ...(a.bp ?? {}), ...Object.fromEntries(Object.entries(b.bp ?? {}).map(([k, v]) => [k, (v ?? 0) + (a.bp?.[k as WeaponId] ?? 0)])) } : undefined,
    bpAny: (a.bpAny ?? 0) + (b.bpAny ?? 0) || undefined,
  };
}

/** Награда словами: «300 монет, 5 янтаря, Гусь возмездия». */
export function rewardText(r: Reward): string {
  const parts: string[] = [];
  if (r.coins) parts.push(`${fmt(r.coins)} монет`);
  if (r.amber) parts.push(`${fmt(r.amber)} янтаря`);
  if (r.weapon) parts.push(WEAPONS[r.weapon].name);
  for (const id of r.gadgets ?? []) parts.push(GADGET_BY_ID[id]?.name ?? id);
  if (r.premium) parts.push('Бобёр-премиум');
  for (const [id, n] of Object.entries(r.bp ?? {}) as [WeaponId, number][]) if (n) parts.push(`${n} ${plural(n, 'чертёж', 'чертежа', 'чертежей')}: ${WEAPONS[id].name}`);
  if (r.bpAny) parts.push(`${r.bpAny} ${plural(r.bpAny, 'чертёж', 'чертежа', 'чертежей')}`);
  if (r.xp) parts.push(`${fmt(r.xp)} опыта`);
  return parts.join(', ');
}
