// Реестр рисунков оружия: как каждое из 20 выглядит в лапах бобра и на иконках.
import { OUTLINE_PX } from '../../config';
import { WEAPON_IDS, type WeaponId } from '../../arsenal';
import { CONE } from './cone';
import type { WeaponArtDef } from './kit';
import { SET_A } from './set-a';
import { SET_B } from './set-b';
import { SET_C } from './set-c';

// В рекламном демо есть только Шишкострел: остальные рисунки в его сборку не попадают.
const ALL: Record<string, WeaponArtDef> = __GAME__ ? { cone: CONE, ...SET_A, ...SET_B, ...SET_C } : { cone: CONE };

export const WEAPON_ART = Object.fromEntries(
  WEAPON_IDS.map((id) => {
    const art = ALL[id] ?? (__GAME__ ? null : CONE);
    if (!art) throw new Error(`нет рисунка оружия: ${id}`);
    return [id, art];
  }),
) as Record<WeaponId, WeaponArtDef>;

/**
 * Толщина контура оружия в юнитах рисунка при масштабе pxPerUnit (экранных пикселей на юнит).
 * Контур пропорционален масштабу (0.62 юнита), а не постоянен в пикселях: иначе на мелком рисунке —
 * в лапах бобра, на плитках коллекции — он съедает детали. Тоньше 1.1 px и толще общего контура не бывает.
 */
export function weaponOutline(pxPerUnit: number): number {
  return Math.max(1.1, Math.min(OUTLINE_PX, 0.62 * pxPerUnit)) / pxPerUnit;
}

/**
 * Контур оружия, примочек и призов в мете — на плитках, витрине, в наградах. Тоньше, чем в бою: в мастерской
 * предмет крупный и разглядывается, толстая обводка там выглядит грязно. От 0.8 до 1.6 px на экране.
 */
export function iconOutline(pxPerUnit: number): number {
  return Math.max(0.8, Math.min(1.6, 0.36 * pxPerUnit)) / pxPerUnit;
}

/** Масштаб оружия в лапах по ступеням: каждая следующая крупнее. */
export const WEAPON_SCALE = [1, 1.08, 1.18, 1.3] as const;

export { drawTrim, drawTrimBack } from './trim';
export type { ArtArgs, WeaponArtDef } from './kit';
