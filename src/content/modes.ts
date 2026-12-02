// Режимы игры помимо кампании. Режим — это способ собрать уровень и правило, чем кончается забег.
// Движок про режимы не знает: всё отличие лежит в полях уровня (LevelDef), которые он и так читает.
// Новый режим — запись в MODES: кнопка на карте и запуск появятся сами.
import type { LevelDef, ZoneDef } from '../levels';
import type { WorldDef } from './worlds';

/**
 * Дзен: бесконечная тропа на рекорд. Первый участок спокойный, дальше сзади ползёт Поросль и разгоняется
 * с каждым пройденным метром, а среди деревьев появляются враги — по виду за участок, всё гуще. Лес крепчает,
 * станции дают усиления. Забег кончается, когда Поросль или лес одолели бобра (можно «Ещё шанс»)
 * или игрок сам ушёл домой. Награда — за пройденные метры.
 */
export const ZEN = {
  /** длина тропы, юниты: её хватает на час с лишним, дальше тропа кончается «краем света» */
  length: 80000,
  /** длина одного участка (зоны) */
  zone: 900,
  /** юнитов в одном метре (для счёта и наград) */
  unitsPerMeter: 5,
  /** монет за метр */
  coinsPerMeter: 0.22,
  /** первые три участка крепчают как в кампании (под ступени оружия), дальше — во столько раз за участок */
  hpTiers: [
    [45, 80],
    [700, 1200],
    [6500, 11000],
    [42000, 70000],
  ] as [number, number][],
  hpGrowth: 1.18,
  /** купюры с дерева: по участкам первых ступеней и рост дальше */
  rewardTiers: [100, 200, 300, 420],
  rewardGrowth: 1.14,
  /** станция в начале каждого участка стоит столько деревьев этого участка */
  stationTrees: 9,
  /** клад — каждые столько участков */
  cacheEvery: 3,
  /** дзен открывается после стольких пройденных уровней первого мира */
  unlockAfter: 5,
  /**
   * Поросль: стартует далеко позади и разгоняется с пройденным путём (скорость base + perU·u); к ~6 км она
   * быстрее бобра, так что рекорд упирается в то, как быстро он прорубается.
   */
  wall: { startU: -520, speedBase: 24, speedPerU: 0.0036, maxGap: 650, catchUp: 2.4, dps: 30 },
  /**
   * Враги: с какого участка появляется каждый вид (стрелок, корнелом, дупло, взрывник), доля таких деревьев
   * в первом участке вида, прибавка за участок и потолок.
   */
  enemies: { from: [1, 2, 4, 6], start: 0.04, step: 0.012, cap: 0.14 },
  /** прибавка к урону врагов за каждый участок после четвёртого */
  threatGrowth: 0.12,
} as const;

/** Пройденные метры по координате вдоль тропы. */
export function zenMeters(level: LevelDef, u: number): number {
  return Math.max(0, Math.floor((u - level.start.u) / ZEN.unitsPerMeter));
}

/** Собрать уровень дзена в биоме выбранного мира. */
export function zenLevel(world: WorldDef): LevelDef {
  const L = ZEN.length;
  const zones: ZoneDef[] = [];
  const stations: LevelDef['stations'] = [];
  const caches: LevelDef['caches'] = [];
  const zw = world.biome.zoneSpecies;
  const n = Math.floor((L - 400) / ZEN.zone);
  for (let i = 0; i < n; i++) {
    const tier = Math.min(i, ZEN.hpTiers.length - 1);
    const grow = Math.pow(ZEN.hpGrowth, i - tier);
    const [a, b] = ZEN.hpTiers[tier];
    const reward = Math.round(ZEN.rewardTiers[tier] * Math.pow(ZEN.rewardGrowth, i - tier));
    const from = i * ZEN.zone;
    const E = ZEN.enemies;
    const mix = E.from.map((f) => (i >= f ? Math.min(E.cap, E.start + E.step * (i - f)) : 0));
    zones.push({
      from,
      hp: [Math.round(a * grow), Math.round(b * grow)],
      reward,
      species: zw[Math.min(i, zw.length - 1)],
      enemies: { shooter: mix[0], slammer: mix[1], spawner: mix[2], boomer: mix[3] },
      // первые участки с врагами бьют мягче кампании, с четвёртого — как кампания и дальше больнее
      threat: i <= 3 ? 0.55 + 0.15 * i : 1 + ZEN.threatGrowth * (i - 3),
    });
    // станция в начале участка: первая — на середине первого, чтобы успеть накопить
    stations.push({ u: i === 0 ? Math.round(ZEN.zone * 0.5) : from, price: Math.round((reward * ZEN.stationTrees) / 50) * 50 });
    if (i % ZEN.cacheEvery === 1) caches.push([from + Math.round(ZEN.zone * 0.55), i % 2 ? 112 : -112]);
  }
  return {
    id: 'zen',
    world: world.id,
    number: 0,
    name: 'Дзен',
    biome: world.biome,
    coins: 0,
    subtitle: 'Сзади Поросль, впереди лес. Сохраняй спокойствие.',
    length: L,
    start: { u: 40, v: 0 },
    zones,
    trees: {
      countMin: Math.round((L - 170) * 0.056),
      countMax: Math.round((L - 170) * 0.06),
      emptyUntil: 170,
      upperOnlyUntil: 0,
      enemyFrom: ZEN.zone,
      stationClearing: 118,
    },
    stations,
    stationMode: 'cards',
    chest: { u: L - 170, v: 0, price: 0 },
    caches,
    heroHp: 100,
    threat: 1,
    wall: { ...ZEN.wall },
    endless: { unitsPerMeter: ZEN.unitsPerMeter, coinsPerMeter: ZEN.coinsPerMeter },
  };
}

/** Режим игры: кнопка на карте, условие открытия и способ собрать уровень. */
export interface ModeDef {
  id: string;
  name: string;
  /** цвет кнопки на карте (значок — в src/ui/mapbar.ts под тем же id) */
  color: string;
  /** сколько уровней первого мира нужно пройти, чтобы режим открылся */
  unlockAfter: number;
  /** что сказать игроку, пока режим закрыт */
  locked: { title: string; text: string };
  /** собрать уровень режима в биоме выбранного мира */
  build(world: WorldDef): LevelDef;
}

export const MODES: ModeDef[] = [
  {
    id: 'zen',
    name: 'Дзен',
    color: '#3fa58c',
    unlockAfter: ZEN.unlockAfter,
    locked: { title: 'Дзен пока закрыт', text: `Сначала пройди ${ZEN.unlockAfter} уровней первого мира. Просветление не терпит спешки.` },
    build: zenLevel,
  },
];
