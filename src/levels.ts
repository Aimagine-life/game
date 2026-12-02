// Описания уровней: всё, что отличает один уровень от другого.
// Уровни миров строятся из реестра src/content/worlds.ts; здесь — типы, рекламное демо и словарь всех уровней.
// Глобальные константы (оружие, физика купюр, камера) — в config.ts.
import { mulberry32, rr } from './rng';
import { biomeById, type BiomeDef, type BossPattern } from './content/biomes';
import { WORLDS, buildLevel } from './content/worlds';

export interface ZoneDef {
  /** u, с которого начинается зона */
  from: number;
  hp: [number, number];
  reward: number;
  /** веса видов деревьев (индексы SPECIES) */
  species: number[];
  /** доли атакующих деревьев среди деревьев зоны */
  enemies?: { shooter: number; slammer: number; spawner: number; boomer?: number };
  /** во сколько раз враги этой зоны бьют больнее (бесконечный забег крепчает); по умолчанию 1 */
  threat?: number;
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
  patterns: BossPattern[];
}

export interface LevelDef {
  id: string;
  /** id мира из реестра WORLDS; у демо нет */
  world?: string;
  /** Номер и название для меню и интро */
  number: number;
  name: string;
  biome: BiomeDef;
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
  /** клады в чаще: [u, v] */
  caches: [number, number][];
  /** здоровье героя; null — герой неуязвим (демо) */
  heroHp: number | null;
  /** множитель урона врагов и босса по бобру */
  threat: number;
  wall: WallDef | null;
  /**
   * Бесконечный забег (дзен): кончается, когда игрок уходит сам; звёзд нет, награда — за пройденные метры.
   */
  endless?: { unitsPerMeter: number; coinsPerMeter: number };
}

const FOREST = biomeById('forest');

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
    { from: 0, hp: [40, 72], reward: 100, species: FOREST.zoneSpecies[0] },
    { from: 1150, hp: [450, 810], reward: 200, species: FOREST.zoneSpecies[1] },
    { from: 2150, hp: [5000, 9000], reward: 300, species: FOREST.zoneSpecies[2] },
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
  threat: 1,
  wall: null,
};

/** Все уровни по id: демо и уровни всех миров из реестра. */
export const LEVELS: Record<string, LevelDef> = { demo: DEMO };
for (const w of WORLDS) for (let n = 1; n <= w.plan.length; n++) LEVELS[w.levels[n - 1]] = buildLevel(w, n);
// старый адрес прототипа — уровень с дуплами
if (__GAME__) LEVELS.proto = LEVELS['w1-6'];

/** Мир 1 по порядку (карта мира). */
export const WORLD1 = WORLDS[0]?.levels ?? [];

/** Во сколько раз длина уровня может отличаться от плана мира: обычный уровень и уровень с боссом. */
export const LENGTH_K = { level: [0.8, 1.3], boss: [0.9, 1.15] } as const;

/**
 * Раскладка уровня для конкретного забега. Один и тот же уровень каждый раз выглядит по-разному: лес и враги
 * уже зависят от сида, а здесь от него зависят длина уровня, сторона площадок станций и места кладов.
 * Станции, клады и сундук стоят в долях длины, поэтому уровень растягивается целиком и порядок зон не меняется.
 * Рекламное демо всегда одинаковое.
 */
export function layoutLevel(base: LevelDef, seed: number): LevelDef {
  if (base.heroHp === null) return base;
  const r = mulberry32((seed ^ 0x7f4a7c15) >>> 0);
  // длина уровня у каждого забега своя: короткая пробежка или долгий поход. Уровень с боссом гуляет меньше:
  // там важна арена. Бесконечный забег (дзен) свою длину задаёт сам.
  const world = WORLDS.find((w) => w.id === base.world);
  const k = base.boss ? rr(r, LENGTH_K.boss[0], LENGTH_K.boss[1]) : rr(r, LENGTH_K.level[0], LENGTH_K.level[1]);
  const level = world && base.number > 0 && !base.endless ? buildLevel(world, base.number, k) : base;
  const L = level.length;
  // клад не должен попасть на поляну станции, сундука или босса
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
