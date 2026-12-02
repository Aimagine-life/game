import { CFG, COLORS } from '../config';
import type { Game } from '../state';
import { sfx } from '../audio';
import { addAlly } from './allies';
import { spawnRing, spawnSparks, spawnText, P_STAR } from './effects';
import { zoneOf } from './trees';
import { WEAPONS, tierName, type WeaponId, powerName } from '../arsenal';
import { logEvent } from '../log';

/** Счётчики взятых перков (стакаются). */
export interface Perks {
  ricochet: number;
  burn: number;
  rapid: number;
  eye: number;
  greed: number;
  hide: number;
  regen: number;
  paws: number;
  bark: number;
  heavy: number;
  /** дальность оружия */
  range: number;
  sap: number;
  /** Поросль ползёт медленнее (только на уровнях, где она есть) */
  slowWall: number;
  waveBlast: number;
  waveFrost: number;
  waveShock: number;
  waveVoid: number;
}

export type PerkId = keyof Perks;
export type CardId = 'ally' | PerkId;

export interface CardDef {
  title: string;
  desc: string;
  /** «силовая» карточка станции (оружие/союзник) */
  power: boolean;
  color: string;
}

export const CARDS: Record<CardId, CardDef> = {
  ally: { title: 'Союзник', desc: 'Енот с базукой: ракеты бьют по площади', power: true, color: '#5fd0ff' },
  ricochet: { title: 'Рикошет', desc: 'Снаряд отскакивает в соседнее дерево (50% урона)', power: false, color: '#9ad0ff' },
  burn: { title: 'Поджог', desc: 'Попадания поджигают: дерево горит и теряет 40% твоего урона в секунду', power: false, color: '#ff7a3d' },
  rapid: { title: 'Скорострельность', desc: 'Срабатывает на 30% чаще', power: false, color: '#ffd23f' },
  eye: { title: 'Меткий глаз', desc: 'Шанс крита +15%, сила крита +50%', power: false, color: '#ffe14a' },
  greed: { title: 'Жадность', desc: '+40% денег с деревьев', power: false, color: '#7ee05a' },
  hide: { title: 'Толстая шкура', desc: '+40 к здоровью и полное лечение', power: false, color: '#ff6b7a' },
  regen: { title: 'Регенерация', desc: '+4 здоровья в секунду, если 2 с без урона', power: false, color: '#ff8fa0' },
  paws: { title: 'Быстрые лапы', desc: '+15% к скорости бега', power: false, color: '#c7f06a' },
  bark: { title: 'Щит из коры', desc: 'Блокирует один удар раз в 6 с', power: false, color: '#c89a5a' },
  heavy: { title: 'Тяжёлые пули', desc: '+35% урона', power: false, color: '#ff5a8a' },
  range: { title: 'Дальнобойность', desc: 'Достаёт на 20% дальше', power: false, color: '#7ee05a' },
  sap: { title: 'Сок жизни', desc: 'Каждое срубленное дерево лечит 3', power: false, color: '#9be07a' },
  slowWall: { title: 'Соль на хвост', desc: 'Поросль ползёт на 18% медленнее. Суеверие, но работает', power: false, color: '#b48ad8' },
  waveBlast: { title: 'Взрывная волна', desc: 'Кнопка: огненный вал уходит вперёд и бьёт всех на пути', power: false, color: '#ff7a3d' },
  waveFrost: { title: 'Ледяная волна', desc: 'Кнопка: вал холода морозит всех впереди — деревья не атакуют', power: false, color: '#7ad8ff' },
  waveShock: { title: 'Шоковая волна', desc: 'Кнопка: разряд бьёт всех впереди и парализует на 3 с', power: false, color: '#ffe14a' },
  waveVoid: { title: 'Волна пустоты', desc: 'Редкая. Кнопка: обычные деревья впереди просто перестают быть', power: false, color: '#c77dff' },
};

export const PERK_IDS: PerkId[] = [
  'ricochet',
  'burn',
  'rapid',
  'eye',
  'greed',
  'hide',
  'regen',
  'paws',
  'bark',
  'heavy',
  'range',
  'sap',
  'slowWall',
  'waveBlast',
  'waveFrost',
  'waveShock',
  'waveVoid',
];

/** Сколько раз можно взять «Соль на хвост». */
export const SLOW_WALL_MAX = 3;

/** Вес выпадения: волна пустоты — редкая. */
const PERK_WEIGHT: Partial<Record<PerkId, number>> = { waveVoid: 0.35 };

export function emptyPerks(): Perks {
  return {
    ricochet: 0,
    burn: 0,
    rapid: 0,
    eye: 0,
    greed: 0,
    hide: 0,
    regen: 0,
    paws: 0,
    bark: 0,
    heavy: 0,
    range: 0,
    sap: 0,
    slowWall: 0,
    waveBlast: 0,
    waveFrost: 0,
    waveShock: 0,
    waveVoid: 0,
  };
}

export interface Choice {
  cards: CardId[];
  station: number;
  /** станция только что улучшила оружие (для заголовка окна) */
  upgraded: boolean;
  /** бонусы уже перевыбирали (за рекламу) — второй раз нельзя */
  rerolled: boolean;
  t: number;
}

function randomPerks(g: Game, n: number, exclude: CardId[]): CardId[] {
  // «Соль на хвост» — только там, где есть Поросль, и не больше трёх раз: дальше она бы встала
  const pool = PERK_IDS.filter((p) => !exclude.includes(p) && (p !== 'slowWall' || (!!g.level.wall && g.perks.slowWall < SLOW_WALL_MAX)));
  const out: CardId[] = [];
  while (out.length < n && pool.length) {
    const ws = pool.map((p) => PERK_WEIGHT[p] ?? 1);
    let x = g.rng() * ws.reduce((a, b) => a + b, 0);
    let i = 0;
    while (i < pool.length - 1 && x > ws[i]) x -= ws[i++];
    out.push(pool[i]);
    pool.splice(i, 1);
  }
  return out;
}

/** Предел силы на станции: оружие не выше «зона станции + 1» (как в демо: сила соответствует зоне). */
export function stationCap(g: Game, station: number): number {
  const st = g.stations[station];
  return Math.min(CFG.weapons.length - 1, (st ? zoneOf(g.level, st.u) : 0) + 1);
}

/**
 * Станция сама поднимает ступень оружия до предела станции. Сила оружия — не выбор: деревья следующей зоны
 * вдесятеро крепче, и игрок, взявший вместо оружия бонус, застревал. Возвращает true, если оружие улучшено.
 */
export function upgradeWeaponAt(g: Game, station: number): boolean {
  const h = g.hero;
  if (h.level >= stationCap(g, station)) return false;
  h.level++;
  // в игре станция поднимает мощность (облик — из мастерской); в рекламном демо меняется само оружие
  spawnText(g, h.u, h.v, 92, (h.look === null ? tierName(WEAPONS[h.weapon], h.level) : powerName(h.level)) + '!', '#ffe14a', 24, 1.4);
  g.stats.purchases.push('weapon');
  return true;
}

/** Карточки станции — бонус сверх оружия: союзник и два случайных перка. */
export function rollStationCards(g: Game): CardId[] {
  const cards: CardId[] = [];
  if (g.allies.length < 3) cards.push('ally');
  return cards.concat(randomPerks(g, 3 - cards.length, cards));
}

/** Бонус из клада: один случайный перк, без выбора. */
export function rollLootPerk(g: Game): CardId {
  return randomPerks(g, 1, [])[0];
}

export function openChoice(g: Game, cards: CardId[], station: number, upgraded = false): void {
  g.choice = { cards, station, upgraded, rerolled: false, t: 0 };
  g.phase = 'cards';
  sfx.card();
}

export function applyCard(g: Game, id: CardId, station: number): void {
  const h = g.hero;
  if (id === 'ally') {
    addAlly(g, station >= 0 ? stationCap(g, station) : 1, h.u - 30, h.v);
  } else {
    g.perks[id]++;
    if (id === 'waveBlast' || id === 'waveFrost' || id === 'waveShock' || id === 'waveVoid') {
      // первая волна готова сразу, чтобы попробовать кнопку
      g.waveCharge[id] = Math.max(g.waveCharge[id], 1);
      g.tipQueue.push('waves');
    }
    if (id === 'hide') {
      h.maxHp += CFG.perks.hide;
      h.hp = h.maxHp;
    }
    if (id === 'bark') h.shieldT = 0;
  }
  const c = CARDS[id];
  spawnText(g, h.u, h.v, 70, cardView(g, id, station).title + '!', COLORS.crit, 22, 1.2);
  spawnRing(g, h.u, h.v, 16, 110, 0.5, '#ffffff', 6);
  spawnSparks(g, h.u, h.v, 20, 18, [c.color, '#ffffff'], 240, P_STAR);
  g.stats.purchases.push(id);
  sfx.purchase();
}

/** Выбор карточки i; игра продолжается. */
export function choose(g: Game, i: number): void {
  const ch = g.choice;
  if (!ch || g.phase !== 'cards' || i < 0 || i >= ch.cards.length) return;
  logEvent('card', { pick: ch.cards[i], from: ch.cards.join(',') });
  applyCard(g, ch.cards[i], ch.station);
  g.choice = null;
  g.phase = 'play';
  g.hero.inv = Math.max(g.hero.inv, 0.6);
}

/** Что показать на плитке: картинка, название, описание, звёзды уровня. */
/** boost — бонус урона или темпа: рисуется самим оружием со значком */
export type BoostPerk = 'heavy' | 'rapid' | 'ricochet' | 'range';
export type CardArt = { kind: 'ally'; level: number } | { kind: 'perk'; id: PerkId } | { kind: 'boost'; weapon: WeaponId; tier: number; perk: BoostPerk };

export interface CardView {
  title: string;
  desc: string;
  art: CardArt;
  /** уровень силы (звёзды) или 0 */
  stars: number;
  /** сколько раз перк уже взят */
  owned: number;
}

export function cardView(g: Game, id: CardId, station: number): CardView {
  if (id === 'ally') {
    const level = station >= 0 ? stationCap(g, station) : 1;
    const dmg = CFG.ally.dmg[level - 1];
    return {
      title: 'Енот-ракетчик',
      desc: `Ракеты по площади: ${dmg.toLocaleString('en-US')} урона`,
      art: { kind: 'ally', level },
      stars: level,
      owned: 0,
    };
  }
  const c = CARDS[id];
  if (id === 'heavy' || id === 'rapid' || id === 'ricochet' || id === 'range') {
    // оружейные бонусы у каждого оружия свои: называются, описываются и рисуются под оружие в лапах
    const w = WEAPONS[g.hero.weapon];
    const title = id === 'ricochet' ? w.reach.title : id === 'range' ? w.far : w[id];
    const desc = id === 'ricochet' ? w.reach.desc : c.desc;
    return { title, desc, art: { kind: 'boost', weapon: w.id, tier: g.hero.look ?? g.hero.level, perk: id }, stars: 0, owned: g.perks[id] };
  }
  return { title: c.title, desc: c.desc, art: { kind: 'perk', id }, stars: 0, owned: g.perks[id] };
}
