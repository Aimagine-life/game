// Описания уровней: всё, что отличает один уровень от другого.
// Глобальные константы (оружие, физика купюр, камера) — в config.ts.
import { mulberry32, rr } from './rng';

/** Внешний вид мира: палитра земли и наборы деревьев. */
export interface Biome {
  /** 0 — лес, 1 — грибы (выбор спрайтов врагов, пней, снарядов) */
  index: number;
  grass: string;
  grassLight: string;
  tuft: string;
  plateau: string;
  bush: string;
  bushLight: string;
  rock: string;
  rockDark: string;
  cliff: string;
  cliffDark: string;
  void: string;
  vine: string;
  vineLeaf: string;
  /** виды для декоративной чащи за концами тропы */
  decoSpecies: [number, number];
}

export const FOREST: Biome = {
  index: 0,
  grass: '#58ad5a',
  grassLight: '#66b965',
  tuft: '#479a49',
  plateau: '#55652d',
  bush: '#47561f',
  bushLight: '#5c6e31',
  rock: '#4b3a20',
  rockDark: '#3e3019',
  cliff: '#4a2f25',
  cliffDark: '#3d261e',
  void: '#2e5a2b',
  vine: '#3f8a3c',
  vineLeaf: '#5aa84a',
  decoSpecies: [1, 3],
};

/** Грибная луна: бирюзовый мох, фиолетовые скалы, светящиеся грибницы. */
export const MUSHROOM: Biome = {
  index: 1,
  grass: '#5aa597',
  grassLight: '#68b3a4',
  tuft: '#468c80',
  plateau: '#4a3f6e',
  bush: '#3a3159',
  bushLight: '#5a4a86',
  rock: '#3b2e57',
  rockDark: '#2d2344',
  cliff: '#33274b',
  cliffDark: '#271d3a',
  void: '#1d1a33',
  vine: '#8b6ad8',
  vineLeaf: '#c3a6ff',
  decoSpecies: [5, 7],
};

export interface ZoneDef {
  /** u, с которого начинается зона */
  from: number;
  hp: [number, number];
  reward: number;
  /** веса видов деревьев (индексы SPECIES) */
  species: number[];
  /** доли атакующих деревьев среди деревьев зоны */
  enemies?: { shooter: number; slammer: number; spawner: number; boomer?: number };
}

export interface WallDef {
  /** где стоит стена в начале */
  startU: number;
  /** скорость: base + perU * u */
  speedBase: number;
  speedPerU: number;
  /** если отстала больше чем на maxGap — догоняет быстрее */
  maxGap: number;
  catchUp: number;
  /** урон в секунду, пока герой внутри */
  dps: number;
}

export interface BossDef {
  name: string;
  /** центр арены */
  u: number;
  hp: number;
  /** радиус поляны-арены */
  arena: number;
  /** размер (мини-босс меньше) */
  scale: number;
  /** приёмы по кругу */
  patterns: ('ring' | 'volley' | 'spikes' | 'summon')[];
}

export interface LevelDef {
  id: string;
  /** Номер и название для меню и интро */
  number: number;
  name: string;
  biome: Biome;
  /** id следующего уровня (кнопка «Дальше») */
  next?: string;
  /** монеты за прохождение (мета); звёзды увеличивают */
  coins: number;
  /** сдвиг сида: у каждого уровня свой лес */
  seedOffset?: number;
  /** босс в конце тропы вместо сундука */
  boss?: BossDef;
  /** Подзаголовок интро (вторая строка) */
  subtitle: string | null;
  length: number;
  start: { u: number; v: number };
  zones: ZoneDef[];
  trees: {
    countMin: number;
    countMax: number;
    emptyUntil: number;
    /** до этого u лес только в верхней половине (0 — нет правила) */
    upperOnlyUntil: number;
    /** атакующие деревья не ближе этого u */
    enemyFrom: number;
    stationClearing: number;
  };
  /** side — с какой стороны тропы стоит площадка (−1 — у скалы, 1 — у обрыва); по умолчанию у скалы */
  stations: { u: number; price: number; side?: -1 | 1 }[];
  /** pads — две площадки «союзник/оружие»; cards — одна площадка и выбор из карточек */
  stationMode: 'pads' | 'cards';
  chest: { u: number; v: number; price: number };
  /** тайники в чаще: [u, v] */
  caches: [number, number][];
  /** здоровье героя; null — герой неуязвим (демо) */
  heroHp: number | null;
  wall: WallDef | null;
}

const SPECIES_W = {
  z0: [4, 0.5, 1, 1, 3],
  z1: [1.2, 2, 3, 3, 1],
  z2: [0.4, 4, 1.2, 3.5, 0.3],
};

/** Рекламное демо: без угроз, две площадки на станции. Числа из ТЗ. */
export const DEMO: LevelDef = {
  id: 'demo',
  number: 0,
  name: 'Демо',
  biome: FOREST,
  coins: 0,
  subtitle: null,
  length: 3330,
  start: { u: 46, v: 18 },
  zones: [
    { from: 0, hp: [40, 72], reward: 100, species: SPECIES_W.z0 },
    { from: 1150, hp: [450, 810], reward: 200, species: SPECIES_W.z1 },
    { from: 2150, hp: [5000, 9000], reward: 300, species: SPECIES_W.z2 },
  ],
  trees: { countMin: 180, countMax: 200, emptyUntil: 250, upperOnlyUntil: 700, enemyFrom: Infinity, stationClearing: 132 },
  stations: [
    { u: 150, price: 800 },
    { u: 1150, price: 2400 },
    { u: 2150, price: 3600 },
  ],
  stationMode: 'pads',
  chest: { u: 3150, v: 0, price: 5000 },
  caches: [],
  heroHp: null,
  wall: null,
};

const SPECIES_M = {
  // индексы 5–7: шляпник, светогриб, пухляк
  z0: [0, 0, 0, 0, 0, 4, 1.5, 3],
  z1: [0, 0, 0, 0, 0, 2.5, 3, 2.5],
  z2: [0, 0, 0, 0, 0, 2, 3, 3],
};

/**
 * Уровень 2 «Грибная луна»: новый пейзаж и бум-грибы — подстреленный гриб раздувается
 * и взрывается, валя соседей цепочкой и задевая бобра, если он рядом.
 */
export const PROTO2: LevelDef = {
  id: 'w2-1',
  number: 1,
  name: 'Грибная луна',
  biome: MUSHROOM,
  coins: 200,
  subtitle: 'Бум-грибы взрываются — держись подальше!',
  length: 3600,
  start: { u: 40, v: 0 },
  zones: [
    { from: 0, hp: [50, 90], reward: 110, species: SPECIES_M.z0, enemies: { shooter: 0.08, slammer: 0.05, spawner: 0, boomer: 0.12 } },
    { from: 1350, hp: [750, 1300], reward: 220, species: SPECIES_M.z1, enemies: { shooter: 0.12, slammer: 0.1, spawner: 0.05, boomer: 0.12 } },
    { from: 2450, hp: [7000, 12000], reward: 330, species: SPECIES_M.z2, enemies: { shooter: 0.14, slammer: 0.12, spawner: 0.06, boomer: 0.12 } },
  ],
  trees: { countMin: 205, countMax: 220, emptyUntil: 170, upperOnlyUntil: 0, enemyFrom: 330, stationClearing: 118 },
  stations: [
    { u: 560, price: 550 },
    { u: 1350, price: 1650 },
    { u: 1900, price: 2900 },
    { u: 2450, price: 4400 },
    { u: 3000, price: 6000 },
  ],
  stationMode: 'cards',
  chest: { u: 3420, v: 0, price: 6000 },
  caches: [
    [1000, -112],
    [1650, 112],
    [2750, -112],
  ],
  heroHp: 100,
  wall: { startU: -260, speedBase: 27, speedPerU: 0.011, maxGap: 520, catchUp: 3, dps: 34 },
};

// ---------------- Мир 1 «Верда»: 15 уровней ----------------
// Угрозы вводятся волнами: 1 — без врагов и Поросли, 2 — шишкомёты, 3 — Поросль, 4 — корнеломы, дальше по одной; на 8-м — мини-босс, на 15-м — босс мира.
// Доли атакующих деревьев по зонам: [шишкомёт, корнелом, дупло, смоляк].

type Mix = [number, number, number, number];

interface PlanRow {
  name: string;
  len: number;
  /** доли врагов по зонам (2 или 3 зоны) */
  en: Mix[];
  caches: number;
  /** 0–3: скорость стены Поросли; null — Поросли нет */
  wall: number | null;
  subtitle?: string;
  boss?: { name: string; hp: number; arena: number; scale: number; patterns: BossDef['patterns'] };
}

const W1_PLAN: PlanRow[] = [
  // 1–2: без Поросли — освоиться и влюбиться; угрозы вводятся по одной
  { name: 'Опушка', subtitle: 'Лес первым начал. Стреляй и копи на сундук!', len: 2650, en: [[0, 0, 0, 0], [0, 0, 0, 0]], caches: 1, wall: null },
  { name: 'Тропинка', subtitle: 'Ель целится шишкой. Уйди с красного круга!', len: 2900, en: [[0.05, 0, 0, 0], [0.07, 0, 0, 0]], caches: 1, wall: null },
  { name: 'Чаща', subtitle: 'Сзади ползёт Поросль. Она не спешит — спеши ты.', len: 3150, en: [[0.07, 0, 0, 0], [0.09, 0, 0, 0], [0.11, 0, 0, 0]], caches: 2, wall: 0 },
  { name: 'Овраг', subtitle: 'Фиолетовые дубы бьют корнями. Обниматься не лезь.', len: 3250, en: [[0.08, 0.06, 0, 0], [0.1, 0.12, 0, 0], [0.12, 0.14, 0, 0]], caches: 2, wall: 1 },
  { name: 'Бурелом', subtitle: 'Поросль выпила кофе. Беги быстрее обычного!', len: 3300, en: [[0.09, 0.07, 0, 0], [0.12, 0.12, 0, 0], [0.13, 0.15, 0, 0]], caches: 2, wall: 2 },
  { name: 'Дупла', subtitle: 'Из дупел бегут пни. У них к тебе вопросы.', len: 3500, en: [[0.1, 0.06, 0, 0], [0.12, 0.12, 0.05, 0], [0.14, 0.14, 0.07, 0]], caches: 3, wall: 1 },
  { name: 'Старый лес', subtitle: 'Этот лес старше твоих проблем. И злее.', len: 3500, en: [[0.1, 0.07, 0.02, 0], [0.12, 0.12, 0.06, 0], [0.14, 0.14, 0.08, 0]], caches: 3, wall: 1 },
  {
    name: 'Страж', subtitle: 'Впереди Корневой Страж. Чувства юмора у него нет.',
    len: 2500,
    en: [[0.06, 0.04, 0, 0], [0.1, 0.08, 0.04, 0], [0.1, 0.1, 0.04, 0]],
    caches: 1,
    wall: 1,
    boss: { name: 'Корневой Страж', hp: 190000, arena: 230, scale: 0.78, patterns: ['ring', 'volley', 'summon'] },
  },
  { name: 'Смоляной бор', subtitle: 'Смоляки взрываются. Подстрели издалека и не дыши.', len: 3550, en: [[0.08, 0.05, 0, 0.12], [0.12, 0.1, 0.05, 0.12], [0.14, 0.12, 0.06, 0.12]], caches: 3, wall: 1 },
  { name: 'Янтарная роща', subtitle: 'Здесь взрывается почти всё. Остальное — тоже.', len: 3550, en: [[0.08, 0.05, 0, 0.16], [0.11, 0.1, 0.05, 0.16], [0.13, 0.12, 0.06, 0.16]], caches: 3, wall: 1 },
  { name: 'Сумрак', subtitle: 'В Сумраке не видно, кто тебя не любит. Все.', len: 3600, en: [[0.11, 0.08, 0, 0.08], [0.14, 0.12, 0.05, 0.1], [0.16, 0.14, 0.06, 0.1]], caches: 3, wall: 2 },
  { name: 'Гнилые топи', subtitle: 'Топи пахнут носками. Поросль пахнет хуже.', len: 3600, en: [[0.09, 0.06, 0.04, 0.08], [0.12, 0.1, 0.09, 0.1], [0.13, 0.12, 0.1, 0.1]], caches: 3, wall: 2 },
  { name: 'Корни', subtitle: 'Корни повсюду. Под ногами тоже корни.', len: 3650, en: [[0.09, 0.1, 0.02, 0.08], [0.12, 0.15, 0.06, 0.1], [0.13, 0.17, 0.07, 0.1]], caches: 3, wall: 2 },
  { name: 'Предгорье', subtitle: 'Последний рывок. Лес собрал всех, кого ты обидел.', len: 3700, en: [[0.11, 0.09, 0.03, 0.1], [0.14, 0.13, 0.07, 0.12], [0.16, 0.15, 0.08, 0.12]], caches: 3, wall: 3 },
  {
    name: 'Логово', subtitle: 'Гнилой Дуб ждёт. Он готовил речь триста лет.',
    len: 2600,
    en: [[0.06, 0.04, 0, 0.08], [0.1, 0.08, 0.04, 0.08], [0.1, 0.1, 0.04, 0.08]],
    caches: 1,
    wall: 1,
    boss: { name: 'Гнилой Дуб', hp: 520000, arena: 250, scale: 1, patterns: ['ring', 'volley', 'spikes', 'summon'] },
  },
];

const WALLS: WallDef[] = [
  { startU: -300, speedBase: 20, speedPerU: 0.008, maxGap: 600, catchUp: 2.5, dps: 25 },
  { startU: -260, speedBase: 26, speedPerU: 0.009, maxGap: 520, catchUp: 3, dps: 34 },
  { startU: -260, speedBase: 29, speedPerU: 0.0095, maxGap: 490, catchUp: 3, dps: 36 },
  { startU: -260, speedBase: 31, speedPerU: 0.01, maxGap: 470, catchUp: 3, dps: 38 },
];

/** Собрать уровень мира 1 из строки плана: раскладка зон, станций, тайников, цены. */
function forestLevel(n: number, row: PlanRow, last: boolean): LevelDef {
  const L = row.len;
  const f = 1 + 0.015 * (n - 1); // деревья понемногу крепчают к концу мира
  const hp = (a: number, b: number): [number, number] => [Math.round(a * f), Math.round(b * f)];
  const zw = [SPECIES_W.z0, SPECIES_W.z1, SPECIES_W.z2];
  const enemies = (m: Mix): ZoneDef['enemies'] => ({ shooter: m[0], slammer: m[1], spawner: m[2], boomer: m[3] });
  const boss = !!row.boss;
  const three = row.en.length === 3;
  const z1 = Math.round(L * (boss ? 0.315 : three ? 0.37 : 0.49));
  const z2 = Math.round(L * (boss ? 0.54 : 0.685));
  const zones: ZoneDef[] = [
    { from: 0, hp: hp(45, 80), reward: boss ? 120 : 100, species: zw[0], enemies: enemies(row.en[0]) },
    { from: z1, hp: hp(three ? 700 : 450, three ? 1200 : 810), reward: boss ? 240 : 200, species: zw[1], enemies: enemies(row.en[1]) },
  ];
  if (three) zones.push({ from: z2, hp: hp(6500, 11000), reward: boss ? 360 : 300, species: zw[2], enemies: enemies(row.en[2]) });
  const pk = 1 + 0.02 * (n - 1);
  const price = (x: number): number => Math.round((x * pk) / 50) * 50;
  let stations: { u: number; price: number }[];
  if (boss) {
    stations = [
      { u: Math.round(L * 0.215), price: price(400) },
      { u: z1, price: price(1000) },
      { u: z2, price: price(2400) },
      { u: z2 + Math.round(L * 0.146), price: price(4000) },
    ];
  } else if (!three) {
    stations = [
      { u: Math.round(L * 0.2), price: price(500) },
      { u: z1, price: price(1500) },
      { u: z1 + Math.round(L * 0.23), price: price(2400) },
    ];
  } else {
    stations = [
      { u: Math.round(L * 0.16), price: price(500) },
      { u: z1, price: price(1500) },
      { u: Math.round((z1 + z2) / 2), price: price(2600) },
      { u: z2, price: price(4000) },
    ];
    if (n >= 6) stations.push({ u: z2 + Math.round(L * 0.16), price: price(5500) });
  }
  const caches: [number, number][] = [];
  for (let i = 0; i < row.caches; i++) {
    const u = row.caches === 1 ? L * (boss ? 0.4 : 0.37) : L * (0.28 + (0.5 * i) / (row.caches - 1));
    caches.push([Math.round(u), i % 2 === 0 ? 112 : -112]);
  }
  const chestPrice = boss ? 0 : !three ? price(3000) : price(4500 + 100 * Math.max(0, n - 3));
  return {
    id: `w1-${n}`,
    number: n,
    name: row.name,
    biome: FOREST,
    next: last ? undefined : `w1-${n + 1}`,
    coins: boss ? (last ? 320 : 220) : 100 + 10 * (n - 1),
    seedOffset: n * 7919,
    subtitle: row.subtitle ?? 'Сзади ползёт Поросль — не медли!',
    length: L,
    start: { u: 40, v: 0 },
    zones,
    trees: {
      countMin: Math.round((L - 170) * 0.058),
      countMax: Math.round((L - 170) * 0.062),
      emptyUntil: 170,
      upperOnlyUntil: 0,
      enemyFrom: n <= 2 ? 420 : 360,
      stationClearing: boss ? 112 : 118,
    },
    stations,
    stationMode: 'cards',
    chest: { u: L - (boss ? 180 : 170), v: 0, price: chestPrice },
    caches,
    heroHp: boss ? 120 : 100,
    wall: row.wall === null ? null : WALLS[row.wall],
    boss: row.boss ? { ...row.boss, u: L - 360 } : undefined,
  };
}

export const WORLD1_LEVELS: LevelDef[] = W1_PLAN.map((row, i) => forestLevel(i + 1, row, i === W1_PLAN.length - 1));

export const LEVELS: Record<string, LevelDef> = {
  demo: DEMO,
  'w2-1': PROTO2,
};
for (const lv of WORLD1_LEVELS) LEVELS[lv.id] = lv;
// старый адрес прототипа — уровень с дуплами
LEVELS.proto = LEVELS['w1-6'];

/** Мир 1 по порядку (карта мира) */
export const WORLD1 = WORLD1_LEVELS.map((l) => l.id);

/**
 * Раскладка уровня для конкретного забега. Один и тот же уровень каждый раз выглядит по-разному: лес и враги
 * уже зависят от сида, а здесь от него зависят сторона площадок станций и места тайников.
 * Положение станций вдоль тропы не трогаем: от него зависит, какую ступень оружия даёт станция.
 * Рекламное демо всегда одинаковое.
 */
export function layoutLevel(level: LevelDef, seed: number): LevelDef {
  if (level.heroHp === null) return level;
  const r = mulberry32((seed ^ 0x7f4a7c15) >>> 0);
  const L = level.length;
  // тайник не должен попасть на поляну станции, сундука или босса
  const busy = [...level.stations.map((st) => st.u), level.chest.u];
  if (level.boss) busy.push(level.boss.u);
  const caches = level.caches.map(([u]): [number, number] => {
    let cu = u;
    for (let k = 0; k < 10; k++) {
      const nu = Math.round(u + rr(r, -0.08, 0.08) * L);
      if (nu > level.trees.emptyUntil + 220 && nu < L - 430 && busy.every((b) => Math.abs(b - nu) > 200)) {
        cu = nu;
        break;
      }
    }
    busy.push(cu);
    return [cu, (r() < 0.5 ? -1 : 1) * Math.round(rr(r, 96, 118))];
  });
  const stations = level.stations.map((st) => ({ ...st, side: (r() < 0.5 ? -1 : 1) as -1 | 1 }));
  return { ...level, caches, stations };
}
