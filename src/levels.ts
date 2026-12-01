// Описания уровней: всё, что отличает один уровень от другого.
// Глобальные константы (оружие, физика купюр, камера) — в config.ts.

export interface ZoneDef {
  /** u, с которого начинается зона */
  from: number;
  hp: [number, number];
  reward: number;
  /** веса видов деревьев (индексы SPECIES) */
  species: number[];
  /** доли атакующих деревьев среди деревьев зоны */
  enemies?: { shooter: number; slammer: number; spawner: number };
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

export interface LevelDef {
  id: string;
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
  stations: { u: number; price: number }[];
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

/**
 * Прототип «с угрозой»: здоровье героя, атакующие деревья, ползущая стена,
 * карточки улучшений на станциях и в тайниках.
 */
export const PROTO: LevelDef = {
  id: 'proto',
  subtitle: 'Сзади ползёт Поросль — не медли!',
  length: 3500,
  start: { u: 40, v: 0 },
  zones: [
    { from: 0, hp: [45, 80], reward: 100, species: SPECIES_W.z0, enemies: { shooter: 0.1, slammer: 0.06, spawner: 0 } },
    { from: 1300, hp: [700, 1200], reward: 200, species: SPECIES_W.z1, enemies: { shooter: 0.12, slammer: 0.12, spawner: 0.05 } },
    { from: 2400, hp: [6500, 11000], reward: 300, species: SPECIES_W.z2, enemies: { shooter: 0.14, slammer: 0.14, spawner: 0.07 } },
  ],
  trees: { countMin: 195, countMax: 210, emptyUntil: 170, upperOnlyUntil: 0, enemyFrom: 380, stationClearing: 118 },
  stations: [
    { u: 560, price: 500 },
    { u: 1300, price: 1500 },
    { u: 1860, price: 2600 },
    { u: 2400, price: 4000 },
    { u: 2930, price: 5500 },
  ],
  stationMode: 'cards',
  chest: { u: 3320, v: 0, price: 5000 },
  caches: [
    [980, 112],
    [1850, -112],
    [2850, 112],
  ],
  heroHp: 100,
  wall: { startU: -260, speedBase: 26, speedPerU: 0.011, maxGap: 520, catchUp: 3, dps: 34 },
};

export const LEVELS: Record<string, LevelDef> = { demo: DEMO, proto: PROTO };
