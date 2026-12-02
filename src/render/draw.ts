// Общие кирпичики рисунков деревьев, грибов, врагов и боссов: кроны, стволы, шляпки, глаза.
// Рисунки самих сущностей лежат рядом с их записями в src/content/biomes/; здесь только то, из чего их собирают.
import { COLORS } from '../config';
import { groundEllipse } from './util';
import type { TreePalette } from '../content/species';

export type Circle = [number, number, number];

export function blobPath(ctx: CanvasRenderingContext2D, cs: Circle[], dx = 0, dy = 0, dr = 0): void {
  ctx.beginPath();
  for (const [x, y, r] of cs) {
    ctx.moveTo(x + dx + r + dr, y + dy);
    ctx.arc(x + dx, y + dy, Math.max(1, r + dr), 0, Math.PI * 2);
  }
}

/** Крона-объединение кругов: контур (обводка снизу), тёмная база, основной тон со сдвигом, блики. */
export function crown(ctx: CanvasRenderingContext2D, ol: number, cs: Circle[], pal: TreePalette): void {
  blobPath(ctx, cs);
  ctx.lineWidth = ol * 2;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  ctx.fillStyle = pal.dark;
  ctx.fill();
  ctx.save();
  blobPath(ctx, cs);
  ctx.clip();
  ctx.fillStyle = pal.base;
  blobPath(ctx, cs, -3, -4.5, -1.5);
  ctx.fill();
  ctx.fillStyle = pal.light;
  const cy = cs.reduce((s, c) => s + c[1], 0) / cs.length;
  ctx.beginPath();
  for (const [x, y, r] of cs) {
    if (y > cy + 2) continue;
    ctx.moveTo(x - r * 0.38 + r * 0.3, y - r * 0.42);
    ctx.ellipse(x - r * 0.38, y - r * 0.42, r * 0.3, r * 0.22, -0.5, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.restore();
}

export function trunk(ctx: CanvasRenderingContext2D, ol: number, h: number, w: number, color: string): void {
  const hw = w / 2;
  ctx.beginPath();
  ctx.moveTo(-hw - 4, 0);
  ctx.quadraticCurveTo(-hw, -3, -hw + 0.5, -h);
  ctx.lineTo(hw - 0.5, -h);
  ctx.quadraticCurveTo(hw, -3, hw + 4, 0);
  ctx.closePath();
  ctx.lineWidth = ol * 2;
  ctx.strokeStyle = COLORS.outline;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(hw * 0.25, -h, hw * 2, h);
  ctx.restore();
}

/** Тень под деревом: лежит на земле, поэтому эллипс по проекции. */
export function shadow(ctx: CanvasRenderingContext2D, rx: number): void {
  ctx.fillStyle = 'rgba(20,40,10,0.22)';
  groundEllipse(ctx, 0, 1, rx);
  ctx.fill();
}

/** Сердитые глаза: белки, зрачки, брови. */
export function angryEyes(ctx: CanvasRenderingContext2D, ol: number, x: number, y: number, gap: number, size: number, iris: string): void {
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(x + sx * gap, y, size, size * 1.15, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = ol;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + sx * gap - sx * size * 0.15, y + size * 0.25, size * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = iris;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + sx * (gap + size * 1.3), y - size * 1.5);
    ctx.lineTo(x + sx * (gap - size * 0.9), y - size * 0.75);
    ctx.lineWidth = ol * 1.6;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

/** Контур-обводка снизу + заливка (как у крон): path строится колбэком. */
export function solid(ctx: CanvasRenderingContext2D, ol: number, path: () => void, fill: string): void {
  path();
  ctx.lineWidth = ol * 2;
  ctx.strokeStyle = COLORS.outline;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fillStyle = fill;
  ctx.fill();
}

/** Ножка гриба: ширина w, высота h, расширение у земли flare. */
export function stem(ctx: CanvasRenderingContext2D, ol: number, w: number, h: number, color: string, flare = 3): void {
  const hw = w / 2;
  solid(
    ctx,
    ol,
    () => {
      ctx.beginPath();
      ctx.moveTo(-hw - flare, 0);
      ctx.quadraticCurveTo(-hw + 1, -h * 0.5, -hw + 2, -h);
      ctx.lineTo(hw - 2, -h);
      ctx.quadraticCurveTo(hw - 1, -h * 0.5, hw + flare, 0);
      ctx.closePath();
    },
    color,
  );
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(hw * 0.2, -h, hw * 2, h);
  ctx.restore();
}

/** Шляпка-купол: ширина w, высота h, низ на y0. Тёмная кромка, светлый блик. */
export function cap(ctx: CanvasRenderingContext2D, ol: number, w: number, h: number, y0: number, pal: TreePalette): void {
  const hw = w / 2;
  const path = (): void => {
    ctx.beginPath();
    ctx.moveTo(-hw, y0);
    ctx.bezierCurveTo(-hw * 0.95, y0 - h * 1.3, hw * 0.95, y0 - h * 1.3, hw, y0);
    ctx.quadraticCurveTo(0, y0 + h * 0.18, -hw, y0);
    ctx.closePath();
  };
  solid(ctx, ol, path, pal.base);
  ctx.save();
  path();
  ctx.clip();
  ctx.fillStyle = pal.dark;
  ctx.beginPath();
  ctx.ellipse(hw * 0.35, y0 + h * 0.1, hw * 1.0, h * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = pal.light;
  ctx.beginPath();
  ctx.ellipse(-hw * 0.38, y0 - h * 0.72, hw * 0.26, h * 0.16, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Пятна на шляпке: [x, y, r]. */
export function spots(ctx: CanvasRenderingContext2D, ol: number, list: [number, number, number][], color: string): void {
  for (const [x, y, r] of list) {
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.72, 0, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = ol * 0.55;
    ctx.strokeStyle = 'rgba(59,42,26,0.55)';
    ctx.stroke();
  }
}

// ---------- мелкие помощники для персонажей (контур уже выставлен в ctx) ----------

/** Залить текущий путь и обвести текущим контуром. */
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
