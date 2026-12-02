// Общие помощники для рисунков оружия. Оружие рисуется в «юнитах»: начало координат — рукоять в лапе,
// ствол смотрит вдоль +x, вверх — −y. Обводка — текущими ctx.lineWidth / strokeStyle (их ставит вызывающий).
import { COLORS } from '../../config';

export const OUT = COLORS.outline;

export interface ArtArgs {
  /** ступень 0–3: от бедной и смешной версии до нелепо навороченной */
  tier: number;
  /** время, с — для свечения и покачиваний */
  time: number;
  /** угол для вращающихся частей (растёт, пока бобёр стреляет) */
  spin: number;
  /** 0–1: только что выстрелило (затухает за ~0.1 с) */
  heat: number;
}

export interface WeaponArtDef {
  /** расстояние от рукояти до дула по ступеням, юниты — там рисуется вспышка и рождаются снаряды */
  len: readonly [number, number, number, number];
  draw: (ctx: CanvasRenderingContext2D, a: ArtArgs) => void;
}

/** Залить и обвести текущий путь. */
export function fs(ctx: CanvasRenderingContext2D, fill: string): void {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.stroke();
}

export function ell(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
}

export function rrect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Замкнутый многоугольник по точкам [x0, y0, x1, y1, …]. */
export function poly(ctx: CanvasRenderingContext2D, pts: readonly number[]): void {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
}

/** Тонкая деталь без общей обводки: линия цветом color толщиной w юнитов; обводка контура после неё восстановлена. */
export function line(ctx: CanvasRenderingContext2D, pts: readonly number[], color: string, w: number): void {
  const lw = ctx.lineWidth;
  const ss = ctx.strokeStyle;
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.lineWidth = w;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.lineWidth = lw;
  ctx.strokeStyle = ss;
}
