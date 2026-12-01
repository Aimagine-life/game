import { CFG } from './config';

// Мир: u вдоль тропы, v поперёк (v>0 — к обрыву). На экран — поворот на -25°:
// e_u = (cos, -sin) — вправо-вверх, e_v = (sin, cos) — вниз-вправо.
export const ANG = (CFG.angleDeg * Math.PI) / 180;
export const COS = Math.cos(ANG);
export const SIN = Math.sin(ANG);

/** Мировой вектор -> экранный (без масштаба). */
export const scrX = (du: number, dv: number): number => du * COS + dv * SIN;
export const scrY = (du: number, dv: number): number => -du * SIN + dv * COS;

/** Экранный вектор -> мировой (обратный поворот). */
export const wldU = (dx: number, dy: number): number => dx * COS - dy * SIN;
export const wldV = (dx: number, dy: number): number => dx * SIN + dy * COS;

/**
 * Метки на земле (зоны атак) рисуются приплюснутыми по вертикали экрана, как тени, —
 * так они читаются лежащими на земле. Зона попадания совпадает с нарисованным эллипсом.
 */
export const GROUND_SQUASH = 0.58;

/** «Расстояние» в метрике наземного эллипса: < r — точка внутри метки радиуса r. */
export const groundDist = (du: number, dv: number): number => Math.hypot(scrX(du, dv), scrY(du, dv) / GROUND_SQUASH);
