import { COLORS, FONT } from '../config';

export function lowerBoundU(arr: { u: number }[], x: number): number {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (arr[m].u < x) lo = m + 1;
    else hi = m;
  }
  return lo;
}

export interface TextOpts {
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  stroke?: string | null;
  lw?: number;
  weight?: number;
}

/** Текст с толстой тёмной обводкой (мультяшный стиль). */
export function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, fill: string, o: TextOpts = {}): void {
  ctx.font = `${o.weight ?? 900} ${size}px ${FONT}`;
  ctx.textAlign = o.align ?? 'center';
  ctx.textBaseline = o.baseline ?? 'middle';
  ctx.lineJoin = 'round';
  const stroke = o.stroke === undefined ? COLORS.outline : o.stroke;
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = o.lw ?? Math.max(2, size * 0.2);
    ctx.strokeText(s, x, y);
  }
  ctx.fillStyle = fill;
  ctx.fillText(s, x, y);
}

/** Пятиконечная/многолучевая звезда. */
export function starPath(ctx: CanvasRenderingContext2D, x: number, y: number, r0: number, r1: number, n: number, rot = 0): void {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 === 0 ? r0 : r1;
    const a = rot + (i * Math.PI) / n;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function coin(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.goldDark;
  ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.2);
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x - r * 0.08, y - r * 0.1, r * 0.78, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.gold;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.48, 0, Math.PI * 2);
  ctx.lineWidth = Math.max(1.4, r * 0.13);
  ctx.strokeStyle = COLORS.goldDark;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.4, y - r * 0.42, r * 0.2, r * 0.12, -0.7, 0, Math.PI * 2);
  ctx.fill();
}

/** Плашка (скруглённый прямоугольник без обводки). */
export function plate(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

/** Кнопка: объёмная (тень снизу), с обводкой и белой надписью. */
export function button(ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number, label: string, fill: string, shade: string, pulse: number, size = 22): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(pulse, pulse);
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2 + 4, w, h, 16);
  ctx.fillStyle = shade;
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 16);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  text(ctx, label, 0, 1, size, '#ffffff', { lw: 5 });
  ctx.restore();
}
