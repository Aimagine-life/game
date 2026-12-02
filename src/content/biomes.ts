// Реестр биомов: как выглядит мир. Палитра земли, какие деревья растут в каких зонах, облики четырёх врагов,
// пня-бегуна и босса, цвета эффектов и тексты окон-подсказок. Поведение врагов живёт в движке, биом даёт им облик.
// Новый биом — файл в src/content/biomes/ (записи видов и BiomeSpec) и строка в списке BIOMES.
import { speciesIndex, type DrawFn, type TreePalette } from './species';
import { FOREST } from './biomes/forest';
import { MUSHROOM } from './biomes/mushroom';
import { CANYON } from './biomes/canyon';

/** Четыре поведения врагов из движка: стрелок, корнелом, дупло, взрывник. */
export type EnemyRole = 'shooter' | 'slammer' | 'spawner' | 'boomer';
export const ENEMY_ROLES: readonly EnemyRole[] = ['shooter', 'slammer', 'spawner', 'boomer'];

/** Приёмы босса (поведение в движке, src/entities/boss.ts). */
export type BossPattern = 'ring' | 'volley' | 'spikes' | 'summon';
export const BOSS_PATTERNS: readonly BossPattern[] = ['ring', 'volley', 'spikes', 'summon'];

/** Палитра земли: трава, плато за скалой, скала, обрыв, лианы. */
export interface GroundPalette {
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
}

/** Облик врага в биоме: название и тексты окна-подсказки, палитра (листва при гибели), рисунок. */
export interface EnemyLook {
  /** ключ в сохранении «окно уже показано»; у одинаковых обликов разных биомов — разный */
  id: string;
  /** название в окне-подсказке */
  name: string;
  /** описание в окне (2–3 строки) */
  text: string;
  /** короткое напоминание над игрой после окна */
  short: string;
  /** высота над основанием, юниты (полоска HP) */
  top: number;
  palette: TreePalette;
  draw: DrawFn;
}

/** Пень-бегун из дупла. Рисуется каждый кадр: sw — фаза шага (−1…1), bob — подпрыгивание. */
export interface StumpLook {
  top: number;
  palette: TreePalette;
  draw: (ctx: CanvasRenderingContext2D, ol: number, sw: number, bob: number) => void;
}

/** Босс мира (и мини-босс — тот же облик меньше). Глаза рисуются поверх спрайта: мигают и краснеют в ярости. */
export interface BossLook {
  top: number;
  palette: TreePalette;
  /** холст спрайта и точка основания в нём, юниты */
  sprite: { w: number; h: number; ax: number; ay: number };
  draw: DrawFn;
  /** правый глаз (левый — зеркально): центр, полуоси, наклон */
  eyes: { x: number; y: number; rx: number; ry: number; tilt: number };
  /** надпись, когда босс приходит в ярость */
  rage: string;
  /** как называются приёмы в окне-подсказке */
  moves: Record<BossPattern, string>;
  /** заливка поляны-арены */
  arena: string;
  /** искры при призыве помощников */
  sparks: string[];
}

/** Эффекты врагов, которые зависят от биома. */
export interface BiomeFx {
  /** трещины на земле при ударе корнелома и кольце босса */
  crack: string;
  /** снаряд стрелка в полёте (шишка, плевок): рисунок с центром в (0, 0) */
  drawCone: (ctx: CanvasRenderingContext2D, ol: number) => void;
  /** искры там, где упал снаряд */
  coneSparks: string[];
  /** искры по кругу удара корнелома */
  slamSparks: string[];
  /** искры взрыва взрывника */
  boomSparks: string[];
}

/**
 * Облик Поросли в этом мире. Ведёт себя она везде одинаково (ползёт следом и поглощает всё позади),
 * а выглядит по-своему: в лесу — лиловая масса с щупальцами, на грибной луне — светящаяся плесень.
 */
export interface WallLook {
  /** масса позади фронта и её светлая кромка */
  body: string;
  edge: string;
  /** глаза в глубине массы */
  eye: string;
  /** искры, когда Поросль поглощает дерево */
  sparks: string[];
  /**
   * Вырост по фронту: основание в (0, 0), растёт вверх на h; sway — на сколько верх качнуло в сторону,
   * S — масштаб (px на юнит), i — номер выроста (для разнообразия).
   */
  drawSprout: (ctx: CanvasRenderingContext2D, h: number, sway: number, S: number, i: number) => void;
}

/** Картинки в окнах-подсказках: фон травы и два вида деревьев по краям. */
export interface PictureLook {
  top: string;
  bottom: string;
  dots: string;
  species: [string, string];
}

/** Запись биома, как её пишет файл биома. */
export interface BiomeSpec {
  id: string;
  name: string;
  ground: GroundPalette;
  /** веса видов (id → вес) по трём зонам уровня */
  zones: [Record<string, number>, Record<string, number>, Record<string, number>];
  /** виды декоративной чащи за концами тропы */
  deco: string[];
  picture: PictureLook;
  enemies: Record<EnemyRole, EnemyLook>;
  stump: StumpLook;
  boss: BossLook;
  fx: BiomeFx;
  wall: WallLook;
}

/** Биом в реестре: запись плюс id видов, переведённые в индексы движка. */
export interface BiomeDef extends BiomeSpec {
  /** порядковый номер в реестре: только индекс в массивах спрайтов, не признак биома */
  index: number;
  /** веса видов по зонам, индексы — как в SPECIES */
  zoneSpecies: number[][];
  decoSpecies: number[];
  pictureSpecies: [number, number];
}

/** Веса по id → массив по индексам видов. Длина — до последнего ненулевого веса, без хвоста нулей. */
function weights(w: Record<string, number>): number[] {
  const out: number[] = [];
  for (const [id, x] of Object.entries(w)) {
    const i = speciesIndex(id);
    while (out.length <= i) out.push(0);
    out[i] = x;
  }
  while (out.length && out[out.length - 1] === 0) out.pop();
  return out;
}

function resolve(spec: BiomeSpec, index: number): BiomeDef {
  return {
    ...spec,
    index,
    zoneSpecies: spec.zones.map(weights),
    decoSpecies: spec.deco.map(speciesIndex),
    pictureSpecies: [speciesIndex(spec.picture.species[0]), speciesIndex(spec.picture.species[1])],
  };
}

// рекламному демо хватает леса: биомы остальных миров в его сборку не попадают
export const BIOMES: BiomeDef[] = (__GAME__ ? [FOREST, MUSHROOM, CANYON] : [FOREST]).map(resolve);

export function biomeById(id: string): BiomeDef {
  const b = BIOMES.find((x) => x.id === id);
  if (!b) throw new Error(`Нет биома «${id}»`);
  return b;
}
