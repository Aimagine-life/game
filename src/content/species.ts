// Реестр видов деревьев. Записи лежат в файлах своих биомов (src/content/biomes/), здесь они собраны в один список.
// Порядок записей задаёт числовой индекс вида в движке (Tree.species) и в массивах спрайтов; сохранение его не хранит.
import { FOREST_SPECIES } from './biomes/forest';
import { MUSHROOM_SPECIES } from './biomes/mushroom';
import { CANYON_SPECIES } from './biomes/canyon';

/** Палитра дерева: основной тон, тень, блик, ствол (у грибов — ножка), плоды. */
export interface TreePalette {
  base: string;
  dark: string;
  light: string;
  trunk: string;
  fruit?: string;
}

/** Рисунок в координатах спрайта: (0, 0) — основание на земле, вверх — минус y; ol — толщина контура. */
export type DrawFn = (ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette) => void;

export interface SpeciesDef {
  id: string;
  /** Высота кроны над основанием, юниты (по ней ставится полоска HP). */
  top: number;
  /** цветовые варианты; дерево берёт один случайно */
  variants: TreePalette[];
  draw: DrawFn;
}

// рекламному демо хватает леса: биомы остальных миров в его сборку не попадают
export const SPECIES: SpeciesDef[] = __GAME__ ? [...FOREST_SPECIES, ...MUSHROOM_SPECIES, ...CANYON_SPECIES] : FOREST_SPECIES;

const INDEX = new Map(SPECIES.map((s, i) => [s.id, i]));

/** Индекс вида по id. Неизвестный id — ошибка в данных биома. */
export function speciesIndex(id: string): number {
  const i = INDEX.get(id);
  if (i === undefined) throw new Error(`Нет вида дерева «${id}»`);
  return i;
}
