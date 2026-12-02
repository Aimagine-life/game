import { CFG } from './config';

// ЕДИНСТВЕННОЕ правило перспективы проекта.
// Мир: u вдоль тропы, v поперёк (v>0 — к обрыву); всё, что в (u, v), лежит на земле.
// На экран: поворот на -angleDeg, затем сжатие по вертикали экрана в TILT раз (камера смотрит на землю сверху
// под углом) и общий множитель ZOOM, сохраняющий экранную длину шага вдоль тропы. Поэтому:
//  • всё, что ЛЕЖИТ на земле (тропа, площадки, кольца, метки атак, следы взрывов и волн), рисуется в мировых
//    координатах через cam.worldMatrix() — и само ложится в перспективу. Круг радиуса r в мире —
//    эллипс r·ZOOM × r·ZOOM·TILT на экране (см. groundEllipse);
//  • всё, что СТОИТ (деревья, персонажи, сундук, купюры, подписи, иконки над объектами), рисуется
//    в экранных координатах в точке cam.sx/sy своего основания и не сжимается;
//  • высота над землёй (скала, обрыв) — экранная вертикаль; в мировых координатах это вектор upU/upV.
const ANG = (CFG.view.angleDeg * Math.PI) / 180;
export const TILT = CFG.view.tilt;
const C = Math.cos(ANG);
const Sn = Math.sin(ANG);
/** длина экранного шага вдоль тропы не зависит от наклона */
export const ZOOM = 1 / Math.hypot(C, Sn * TILT);

/** Матрица проекции мир -> экран (без масштаба камеры): x = a·u + c·v, y = b·u + d·v. */
export const PROJ = { a: C * ZOOM, b: -Sn * TILT * ZOOM, c: Sn * ZOOM, d: C * TILT * ZOOM } as const;
const DET = PROJ.a * PROJ.d - PROJ.b * PROJ.c;

/** Мировой вектор -> экранный (без масштаба камеры). */
export const scrX = (du: number, dv: number): number => du * PROJ.a + dv * PROJ.c;
export const scrY = (du: number, dv: number): number => du * PROJ.b + dv * PROJ.d;

/** Экранный вектор -> мировой (обратная проекция). */
export const wldU = (dx: number, dy: number): number => (dx * PROJ.d - dy * PROJ.c) / DET;
export const wldV = (dx: number, dy: number): number => (-dx * PROJ.b + dy * PROJ.a) / DET;

/** Мировой вектор, который на экране выглядит как подъём вверх на h. */
export const upU = (h: number): number => wldU(0, -h);
export const upV = (h: number): number => wldV(0, -h);

/** Полуоси экранного эллипса, которым выглядит мировой круг радиуса r (r уже в пикселях экрана: r·S). */
export const groundRx = (r: number): number => r * ZOOM;
export const groundRy = (r: number): number => r * ZOOM * TILT;

/** Расстояние по земле. Метка радиуса r и её зона попадания — один и тот же мировой круг. */
export const groundDist = (du: number, dv: number): number => Math.hypot(du, dv);
