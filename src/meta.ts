// Мета-прогресс: монеты, звёзды за уровни, арсенал и постоянная прокачка бобра в «Мастерской».
// Сохраняется в этом браузере (localStorage); без хранилища игра работает, но не помнит прогресс.
import type { LevelDef } from './levels';
import { emit } from './bus';
import { logEvent } from './log';
import { BP_UNLOCK, bpHave, bpNeed, canAssemble } from './economy/blueprints';
import { canPay, grant, pay } from './economy/wallet';
import { GADGETS, GADGET_BY_ID, GADGET_SLOTS, gearFx, type GadgetSlot } from './content/gadgets';
import { WEAPONS, WEAPON_IDS, WEAPON_MAX_LEVEL, WLV_DMG, WLV_RATE, weaponUpCost, type WeaponId } from './arsenal';

export type UpgId = 'hp' | 'speed' | 'cash';

export interface UpgDef {
  id: UpgId;
  name: string;
  max: number;
  /** прибавка за уровень */
  step: number;
  /** базовая цена; дальше ×1.45 за уровень */
  base: number;
  /** текст эффекта для уровня lvl */
  effect: (lvl: number) => string;
  /** иконка — один из перков (переиспользуем картинки) */
  icon: 'hide' | 'paws' | 'greed';
}

export const UPGRADES: UpgDef[] = [
  { id: 'hp', name: 'Крепкая шкура', max: 8, step: 12, base: 60, effect: (l) => `+${l * 12} здоровья`, icon: 'hide' },
  { id: 'speed', name: 'Быстрый бег', max: 6, step: 0.04, base: 50, effect: (l) => `+${l * 4}% скорости`, icon: 'paws' },
  { id: 'cash', name: 'Заначка', max: 6, step: 150, base: 50, effect: (l) => `+${l * 150} денег на старте`, icon: 'greed' },
];

export interface Save {
  coins: number;
  /** уровень бобра и опыт на текущем уровне */
  level: number;
  xp: number;
  /** лучшие звёзды по уровням (0 — не пройден) */
  stars: Record<string, number>;
  upg: Record<UpgId, number>;
  /** оружие в лапах и уровни оружия (0 — ещё не открыто, 1–10 — прокачка) */
  weapon: WeaponId;
  wlv: Record<WeaponId, number>;
  /** чертежи оружия (src/economy/blueprints.ts) и счётчик бросков, по которому выбирается, чьи чертежи выпали */
  bp: Partial<Record<WeaponId, number>>;
  bpRolls: number;
  /** сколько сундуков звёзд забрано в каждом мире (src/economy/starchest.ts) */
  starChests: Record<string, number>;
  /** лесопилка (src/economy/sawmill.ts): уровень, с какого момента копит (мс), что уже лежит на складе */
  mill: { lvl: number; since: number; bank: number };
  /** уже показанные окна-подсказки (враги, механики) */
  seen: string[];
  /** клады, которые уже отдали янтарь за первое открытие: id уровня → биты по номерам кладов уровня */
  chests: Record<string, number>;
  // ---------- экономика и мета (src/economy/) ----------
  /** янтарь — твёрдая валюта */
  amber: number;
  /** купленные примочки (id → 1) и что надето по слотам */
  gadgets: Record<string, number>;
  gear: Record<GadgetSlot, string | null>;
  /** «Бобёр-премиум»: награды за рекламу без просмотра */
  premium: boolean;
  /** сколько раз куплен товар (id → число) */
  bought: Record<string, number>;
  /** выданные покупки магазина (purchaseId): по ним оплаченное выдаётся ровно один раз */
  receipts: string[];
  /** первая сессия, мс, и число сессий — для стартового набора */
  firstSeen: number;
  sessions: number;
  /** сколько раз сохранение перепривязывали к часам после записи «из будущего» (см. repairClock) */
  clockFixes: number;
  /** календарь входа: сутки последней выдачи и сколько наград уже выдано */
  daily: { day: number; count: number };
  /** задания дня: сутки, на которые они выданы, прогресс по каждому, забран ли сундук за все три */
  quests: { day: number; list: { id: string; n: number; claimed: boolean }[]; chest: boolean };
  /** достижения: id → сколько ступеней уже забрано */
  ach: Record<string, number>;
  /** счётчики за всё время (срублено, побед, боссов…) */
  stat: Record<string, number>;
  /** реклама: сутки счёта, показов за сутки и время последнего показа по размещениям */
  ads: { day: number; n: Record<string, number>; last: Record<string, number> };
  /** событие недели: какое, очки, сколько наград забрано */
  event: { id: string; pts: number; claimed: number };
}

const KEY = 'lesoproryv.save.v1';
/** сколько последних квитанций магазина хранить: старые уже подтверждены магазину и второй раз не придут */
export const RECEIPTS_MAX = 100;

function empty(): Save {
  const wlv = Object.fromEntries(WEAPON_IDS.map((id) => [id, id === 'cone' ? 1 : 0])) as Record<WeaponId, number>;
  return {
    coins: 0,
    level: 1,
    xp: 0,
    stars: {},
    upg: { hp: 0, speed: 0, cash: 0 },
    weapon: 'cone',
    wlv,
    seen: [],
    amber: 0,
    gadgets: {},
    gear: { head: null, back: null, charm: null },
    premium: false,
    bought: {},
    receipts: [],
    firstSeen: 0,
    sessions: 0,
    clockFixes: 0,
    bp: {},
    bpRolls: 0,
    starChests: {},
    mill: { lvl: 1, since: 0, bank: 0 },
    chests: {},
    daily: { day: -1, count: 0 },
    quests: { day: -1, list: [], chest: false },
    ach: {},
    stat: {},
    ads: { day: -1, n: {}, last: {} },
    event: { id: '', pts: 0, claimed: 0 },
  };
}

/**
 * Старые сохранения: «Острые пули» и «Ловкие лапы» были общими улучшениями. Теперь урон и скорострельность
 * качаются у каждого оружия, поэтому купленное переходит в уровень Шишкострела — не слабее, чем было.
 */
function legacyConeLevel(dmg: number, rate: number): number {
  const was = (1 + 0.08 * dmg) * (1 + 0.05 * rate);
  let lvl = 1;
  while (lvl < WEAPON_MAX_LEVEL && (1 + WLV_DMG * (lvl - 1)) * (1 + WLV_RATE * (lvl - 1)) < was - 1e-9) lvl++;
  return lvl;
}

export function loadSave(): Save {
  const s = empty();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return s;
    const d = JSON.parse(raw) as Partial<Save>;
    if (typeof d.coins === 'number' && d.coins >= 0) s.coins = Math.floor(d.coins);
    if (typeof d.level === 'number' && d.level >= 1) s.level = Math.min(99, Math.floor(d.level));
    if (typeof d.xp === 'number' && d.xp >= 0) s.xp = Math.floor(d.xp);
    if (d.stars && typeof d.stars === 'object') {
      for (const [k, v] of Object.entries(d.stars)) if (typeof v === 'number') s.stars[k] = Math.max(0, Math.min(3, v));
    }
    if (d.upg && typeof d.upg === 'object') {
      for (const u of UPGRADES) {
        const v = (d.upg as Record<string, unknown>)[u.id];
        if (typeof v === 'number') s.upg[u.id] = Math.max(0, Math.min(u.max, Math.floor(v)));
      }
    }
    const old = (d.upg ?? {}) as Record<string, unknown>;
    if (d.wlv && typeof d.wlv === 'object') {
      for (const id of WEAPON_IDS) {
        const v = (d.wlv as Record<string, unknown>)[id];
        if (typeof v === 'number') s.wlv[id] = Math.max(0, Math.min(WEAPON_MAX_LEVEL, Math.floor(v)));
      }
    } else if (typeof old.dmg === 'number' || typeof old.rate === 'number') {
      s.wlv.cone = legacyConeLevel(Math.max(0, Math.min(10, Number(old.dmg) || 0)), Math.max(0, Math.min(8, Number(old.rate) || 0)));
    }
    s.wlv.cone = Math.max(1, s.wlv.cone);
    if (typeof d.weapon === 'string' && (WEAPON_IDS as readonly string[]).includes(d.weapon)) s.weapon = d.weapon as WeaponId; // можно ли его держать, решает heldWeapon()
    if (Array.isArray(d.seen)) s.seen = d.seen.filter((x): x is string => typeof x === 'string').slice(0, 64);
    loadMeta(s, d);
  } catch {
    /* хранилище недоступно */
  }
  return s;
}

const num = (v: unknown, min = 0): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= min ? v : null);

/** Словарь чисел из сохранения: чужие типы и отрицательные значения отбрасываются. */
function numMap(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (num(x) !== null) out[k] = x as number;
  return out;
}

/** Поля экономики и меты: всё проверяется, битое сохранение не ломает игру. */
function loadMeta(s: Save, d: Partial<Save>): void {
  s.amber = Math.floor(num(d.amber) ?? 0);
  s.gadgets = Object.fromEntries(Object.entries(numMap(d.gadgets)).filter(([id, n]) => n > 0 && GADGET_BY_ID[id]));
  const gear = (d.gear ?? {}) as Record<string, unknown>;
  for (const slot of GADGET_SLOTS) {
    const id = gear[slot];
    s.gear[slot] = typeof id === 'string' && s.gadgets[id] && GADGET_BY_ID[id].slot === slot ? id : null;
  }
  s.premium = d.premium === true;
  s.bought = numMap(d.bought);
  s.receipts = Array.isArray(d.receipts) ? d.receipts.filter((x): x is string => typeof x === 'string').slice(-RECEIPTS_MAX) : [];
  s.firstSeen = num(d.firstSeen) ?? 0;
  s.sessions = Math.floor(num(d.sessions) ?? 0);
  s.clockFixes = Math.floor(num(d.clockFixes) ?? 0);
  s.bp = Object.fromEntries(Object.entries(numMap(d.bp)).filter(([id, n]) => (WEAPON_IDS as readonly string[]).includes(id) && n > 0).map(([id, n]) => [id, Math.floor(n)])) as Save['bp'];
  s.bpRolls = Math.floor(num(d.bpRolls) ?? 0);
  {
    const m = (d.mill ?? {}) as Record<string, unknown>;
    s.mill = { lvl: Math.max(1, Math.floor(num(m.lvl) ?? 1)), since: Math.max(0, num(m.since) ?? 0), bank: Math.max(0, Math.floor(num(m.bank) ?? 0)) };
  }
  s.starChests = Object.fromEntries(Object.entries(numMap(d.starChests)).filter(([, n]) => n > 0).map(([id, n]) => [id, Math.floor(n)]));
  s.chests = numMap(d.chests);
  // до chests был счётчик loot («сколько кладов уровня отдали янтарь»): считаем, что это были первые по порядку
  for (const [id, n] of Object.entries(numMap((d as { loot?: unknown }).loot))) if (s.chests[id] === undefined && n > 0) s.chests[id] = (1 << Math.min(8, Math.floor(n))) - 1;
  if (d.daily && typeof d.daily === 'object') s.daily = { day: num(d.daily.day, -1) ?? -1, count: Math.floor(num(d.daily.count) ?? 0) };
  if (d.quests && typeof d.quests === 'object' && Array.isArray(d.quests.list)) {
    s.quests = {
      day: num(d.quests.day, -1) ?? -1,
      list: d.quests.list
        .filter((q) => q && typeof q.id === 'string')
        .slice(0, 6)
        .map((q) => ({ id: q.id, n: num(q.n) ?? 0, claimed: q.claimed === true })),
      chest: d.quests.chest === true,
    };
  }
  s.ach = numMap(d.ach);
  s.stat = numMap(d.stat);
  if (d.ads && typeof d.ads === 'object') s.ads = { day: num(d.ads.day, -1) ?? -1, n: numMap(d.ads.n), last: numMap(d.ads.last) };
  if (d.event && typeof d.event === 'object' && typeof d.event.id === 'string') s.event = { id: d.event.id, pts: num(d.event.pts) ?? 0, claimed: Math.floor(num(d.event.claimed) ?? 0) };
}

export function writeSave(s: Save): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* хранилище недоступно — не страшно */
  }
}

export function upgCost(u: UpgDef, lvl: number): number {
  return Math.round((u.base * Math.pow(1.45, lvl)) / 10) * 10;
}

/** Купить следующий уровень улучшения; true — куплено. */
export function buyUpgrade(s: Save, id: UpgId): boolean {
  const u = UPGRADES.find((x) => x.id === id)!;
  const lvl = s.upg[id];
  if (lvl >= u.max) return false;
  if (!pay(s, { coins: upgCost(u, lvl) }, `upgrade:${id}`)) return false;
  s.upg[id] = lvl + 1;
  writeSave(s);
  return true;
}

// ---------- Арсенал ----------
/** Можно ли открыть оружие: хватает монет и уровня бобра. */
export function canUnlock(s: Save, id: WeaponId): boolean {
  const w = WEAPONS[id];
  return s.wlv[id] === 0 && s.level >= w.needLevel && s.coins >= w.price;
}

/** Открыть оружие и сразу взять его в лапы; true — открыто. */
export function unlockWeapon(s: Save, id: WeaponId): boolean {
  if (!canUnlock(s, id) || !pay(s, { coins: WEAPONS[id].price }, `weapon:${id}`)) return false;
  s.wlv[id] = 1;
  s.weapon = id;
  emit(s, 'weaponUnlock', 1, id);
  writeSave(s);
  return true;
}

/** Цена досрочного открытия оружия янтарём: бобёр ещё не дорос, но очень хочется. */
export function earlyPrice(id: WeaponId): { amber: number } {
  return { amber: Math.max(20, Math.round(WEAPONS[id].price / 250) * 10) };
}

/** Досрочно — только то, до чего бобёр не дорос: доросшему оружие продаётся за монеты. */
export function canUnlockEarly(s: Save, id: WeaponId): boolean {
  return s.wlv[id] === 0 && s.level < WEAPONS[id].needLevel && canPay(s, earlyPrice(id));
}

/** Открыть оружие досрочно за янтарь и сразу взять в лапы; true — открыто. */
export function unlockEarly(s: Save, id: WeaponId): boolean {
  if (!canUnlockEarly(s, id) || !pay(s, earlyPrice(id), `weaponEarly:${id}`)) return false;
  s.wlv[id] = 1;
  s.weapon = id;
  emit(s, 'weaponUnlock', 1, id);
  writeSave(s);
  return true;
}

export function canUpgradeWeapon(s: Save, id: WeaponId): boolean {
  const lvl = s.wlv[id];
  return lvl > 0 && lvl < WEAPON_MAX_LEVEL && s.coins >= weaponUpCost(WEAPONS[id], lvl) && bpHave(s, id) >= bpNeed(s, id);
}

/** Собрать закрытое оружие из чертежей (бесплатно, даже если бобёр до него не дорос) и взять в лапы. */
export function assembleWeapon(s: Save, id: WeaponId): boolean {
  if (!canAssemble(s, id)) return false;
  if (!pay(s, { bp: { [id]: BP_UNLOCK } }, `assemble:${id}`)) return false;
  s.wlv[id] = 1;
  s.weapon = id;
  logEvent('assemble', { id });
  emit(s, 'weaponUnlock', 1, id);
  writeSave(s);
  return true;
}

/** Поднять уровень оружия; true — куплено. */
export function upgradeWeapon(s: Save, id: WeaponId): boolean {
  if (!canUpgradeWeapon(s, id)) return false;
  if (!pay(s, { coins: weaponUpCost(WEAPONS[id], s.wlv[id]), bp: { [id]: bpNeed(s, id) } }, `weaponUp:${id}`)) return false;
  s.wlv[id]++;
  emit(s, 'weaponUp', 1, id);
  writeSave(s);
  return true;
}

/** Взять оружие в лапы. usable — можно ли его держать (открыто или это оружие недели). */
export function equipWeapon(s: Save, id: WeaponId, usable = s.wlv[id] > 0): boolean {
  if (!usable || s.weapon === id) return false;
  s.weapon = id;
  writeSave(s);
  return true;
}

/** Что в мастерской можно купить прямо сейчас, по вкладкам. */
export interface ShopOffers {
  arsenal: WeaponId[];
  beaver: UpgId[];
  gear: string[];
}

/**
 * Что можно купить прямо сейчас. Один источник для всей цепочки подсказок: значок на кнопке мастерской →
 * значок на вкладке → значок на плитке → зелёная кнопка покупки. Значок, по которому непонятно, куда идти,
 * хуже, чем никакого.
 */
/**
 * Есть ли у этого оружия что купить: новое — можно открыть, оружие в лапах — можно улучшить. Улучшение остального
 * оружия значком не зовём: при запасе монет значок горел бы на каждой плитке и ничего бы не подсказывал.
 * По этому условию ставится значок и на плитке оружия, и на вкладке «Арсенал», и на кнопке мастерской.
 */
export function weaponOffer(s: Save, id: WeaponId): boolean {
  return canUnlock(s, id) || canAssemble(s, id) || (id === s.weapon && canUpgradeWeapon(s, id));
}

export function shopOffers(s: Save): ShopOffers {
  return {
    arsenal: WEAPON_IDS.filter((id) => weaponOffer(s, id)),
    beaver: UPGRADES.filter((u) => s.upg[u.id] < u.max && s.coins >= upgCost(u, s.upg[u.id])).map((u) => u.id),
    gear: GADGETS.filter((d) => !s.gadgets[d.id] && canPay(s, d.cost)).map((d) => d.id),
  };
}

/** Есть ли в мастерской что купить прямо сейчас (для значка на кнопке). */
export function shopHasOffer(s: Save): boolean {
  const o = shopOffers(s);
  return o.arsenal.length + o.beaver.length + o.gear.length > 0;
}

/** Множители и прибавки от мастерской для забега. */
export interface MetaBonus {
  hp: number;
  dmg: number;
  rate: number;
  speed: number;
  cash: number;
  /** множители: монеты за уровень, купюры с дерева, радиус сбора купюр, опыт */
  coinK: number;
  billK: number;
  magnet: number;
  xpK: number;
  /** здоровья в секунду и прибавка к шансу крита */
  regen: number;
  crit: number;
}

/** Забег без меты (рекламное демо). */
export const NO_BONUS: MetaBonus = { hp: 0, dmg: 1, rate: 1, speed: 1, cash: 0, coinK: 1, billK: 1, magnet: 1, xpK: 1, regen: 0, crit: 0 };

export function metaBonus(s: Save): MetaBonus {
  const get = (id: UpgId): number => s.upg[id] * UPGRADES.find((u) => u.id === id)!.step;
  const lv = s.level - 1;
  const wl = Math.max(1, s.wlv[s.weapon]) - 1;
  const fx = gearFx(s.gear);
  return {
    hp: get('hp') + lv * LEVEL_HP + fx.hp,
    dmg: (1 + WLV_DMG * wl) * (1 + lv * LEVEL_DMG) * (1 + fx.dmg),
    rate: (1 + WLV_RATE * wl) * (1 + fx.rate),
    speed: (1 + get('speed')) * (1 + fx.speed),
    cash: get('cash') + fx.cash,
    coinK: 1 + fx.coinK,
    billK: 1 + fx.billK,
    magnet: 1 + fx.magnet,
    xpK: 1 + fx.xpK,
    regen: fx.regen,
    crit: fx.crit,
  };
}

// ---------- Уровень бобра ----------
/** за каждый уровень бобра: +здоровье, +урон (сами по себе, без покупок) */
export const LEVEL_HP = 5;
export const LEVEL_DMG = 0.03;

/** Опыт до следующего уровня. */
export function xpNeed(level: number): number {
  return Math.round(60 * Math.pow(level, 1.35));
}

export function levelReward(level: number): number {
  return 40 + level * 20;
}

/** Начислить опыт; возвращает новые уровни (монеты за них уже начислены). */
export function addXp(s: Save, xp: number): number[] {
  const ups: number[] = [];
  s.xp += xp;
  while (s.xp >= xpNeed(s.level) && s.level < 99) {
    s.xp -= xpNeed(s.level);
    s.level++;
    grant(s, { coins: levelReward(s.level) }, 'levelup');
    ups.push(s.level);
  }
  return ups;
}

/** Уровень открыт, если пройден предыдущий в мире. */
export function unlocked(s: Save, world: string[], id: string): boolean {
  const i = world.indexOf(id);
  return i <= 0 || (s.stars[world[i - 1]] ?? 0) > 0;
}

export interface LevelResult {
  win: boolean;
  stars: number;
  coins: number;
  /** из них — за собранные на уровне купюры */
  bills: number;
  /** побит рекорд звёзд */
  best: boolean;
  xp: number;
  /** новые уровни бобра за этот забег */
  levelUps: number[];
  /** чертежи за итог забега: чьи и сколько */
  bp?: Partial<Record<WeaponId, number>>;
}

/**
 * Звёзды: ★ — пройти; ★★ — и закончить с половиной здоровья;
 * ★★★ — ещё и без «Ещё шанса», открыв все клады (на уровне без кладов — с 80% здоровья).
 */
export function starsFor(level: LevelDef, hpFrac: number, revived: boolean, cachesOpened: number): number {
  let s = 1;
  if (hpFrac >= 0.5) s = 2;
  const allCaches = level.caches.length > 0 ? cachesOpened >= level.caches.length : hpFrac >= 0.8;
  if (s === 2 && !revived && allCaches) s = 3;
  return s;
}

/** Награда за победу: больше за звёзды; повторное прохождение — половина. */
export function winCoins(level: LevelDef, stars: number, firstWin: boolean): number {
  return Math.round(level.coins * (1 + 0.25 * (stars - 1)) * (firstWin ? 1 : 0.5));
}

/** Столько купюр уровня дают одну монету. */
export const BILLS_PER_COIN = 400;

/**
 * Монеты за купюры, собранные на уровне: чем больше нарубил, тем больше монет.
 * Не больше половины награды за уровень, чтобы выгоднее было идти дальше, а не топтаться; повтор — половина.
 */
export function billCoins(level: LevelDef, earned: number, firstWin: boolean): number {
  return Math.round(Math.min(level.coins * 0.5, Math.floor(earned / BILLS_PER_COIN)) * (firstWin ? 1 : 0.5));
}

/** Утешительные монеты за поражение — по пройденной доле пути. */
export function loseCoins(level: LevelDef, progress: number): number {
  return Math.round(level.coins * 0.3 * Math.max(0, Math.min(1, progress)));
}
