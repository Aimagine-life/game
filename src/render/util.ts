import { COLORS, FONT } from '../config';
import { TILT } from '../proj';
import { pressedIn } from '../press';

/**
 * Путь плоского круглого предмета на земле (тень, мина, лужа) в локальных экранных координатах:
 * эллипс rx × rx·TILT — по правилу перспективы из proj.ts. Для мирового радиуса передавай groundRx(r·S).
 */
export function groundEllipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number): void {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.5, rx), Math.max(0.5, rx * TILT), 0, 0, Math.PI * 2);
}

/**
 * ПРАВИЛО ОФОРМЛЕНИЯ: у любой кнопки есть вид «нажата». Нажат ли прямоугольник, заданный в ТЕКУЩИХ
 * координатах ctx (сдвиги и масштаб учитываются): под пальцем сейчас или только что.
 */
export function isPressed(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): boolean {
  const m = ctx.getTransform();
  if (m.b !== 0 || m.c !== 0) return false;
  // холст рисуется в пикселях устройства, палец — в CSS-пикселях
  const k = ctx.canvas.width / (ctx.canvas.clientWidth || ctx.canvas.width);
  const x0 = (m.a * x + m.e) / k;
  const y0 = (m.d * y + m.f) / k;
  const x1 = (m.a * (x + w) + m.e) / k;
  const y1 = (m.d * (y + h) + m.f) / k;
  return pressedIn(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
}

/** Затемнить нажатый плоский элемент (плитку, вкладку, круглую кнопку): вызвать сразу после его отрисовки. */
export function pressTint(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  if (!isPressed(ctx, x, y, w, h)) return;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = 'rgba(20,12,4,0.24)';
  ctx.fill();
}

/** Сдвиг объёмной кнопки вниз при нажатии: она «садится» на свою тень. */
export const PRESS_SINK = 3;

let scratch: HTMLCanvasElement | null = null;

/**
 * ПРАВИЛО ОФОРМЛЕНИЯ: составной рисунок (несколько перекрывающихся фигур — бобёр, оружие, иконка) делается
 * полупрозрачным или силуэтом только ОДНИМ слоем. Если просто выставить globalAlpha, каждая фигура просвечивает
 * сквозь соседнюю и рисунок превращается в грязь.
 * draw рисует непрозрачно в буфер; буфер кладётся на холст с прозрачностью alpha. tint — залить силуэт цветом.
 * box — прямоугольник в CSS-пикселях экрана, куда рисунок заведомо помещается. draw получает контекст буфера
 * и сдвиг (ox, oy): рисовать нужно в тех же экранных координатах минус этот сдвиг.
 */
export function drawFlat(
  ctx: CanvasRenderingContext2D,
  dpr: number,
  box: { x: number; y: number; w: number; h: number },
  alpha: number,
  draw: (c: CanvasRenderingContext2D, ox: number, oy: number) => void,
  tint?: string,
): void {
  const w = Math.ceil(box.w * dpr);
  const h = Math.ceil(box.h * dpr);
  if (w <= 0 || h <= 0 || alpha <= 0) return;
  scratch ??= document.createElement('canvas');
  if (scratch.width < w) scratch.width = w;
  if (scratch.height < h) scratch.height = h;
  const c = scratch.getContext('2d')!;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, w, h);
  // буфер встаёт на целый пиксель устройства — без размытия
  const px = Math.round(box.x * dpr);
  const py = Math.round(box.y * dpr);
  c.save();
  draw(c, px / dpr, py / dpr);
  c.restore();
  if (tint) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = tint;
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'source-over';
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = alpha;
  ctx.drawImage(scratch, 0, 0, w, h, px, py, w, h);
  ctx.restore();
}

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
  /** ширина элемента, в который вписан текст (в текущих координатах); текст не выйдет за неё */
  maxW?: number;
}

/** Отступ текста от края экрана, CSS-пиксели. */
const SCREEN_PAD = 8;

/**
 * ПРАВИЛО ОФОРМЛЕНИЯ: текст никогда не выходит за край экрана и за край своего элемента.
 * Если строка не помещается в maxW или в экран (с учётом выравнивания и обводки), шрифт уменьшается до влезания.
 * Возвращает итоговый размер шрифта (чтобы соседние надписи можно было выровнять по нему).
 */
export function fitTextSize(ctx: CanvasRenderingContext2D, s: string, x: number, size: number, o: TextOpts = {}): number {
  const weight = o.weight ?? 900;
  ctx.font = `${weight} ${size}px ${FONT}`;
  const lw = o.stroke === null ? 0 : (o.lw ?? Math.max(2, size * 0.2));
  const w = ctx.measureText(s).width + lw;
  let limit = o.maxW ?? Infinity;
  const m = ctx.getTransform();
  // край экрана проверяем, только если текст не повёрнут (надписи, лежащие на земле, вписываются через maxW)
  if (m.b === 0 && m.c === 0 && m.a > 0) {
    const dpr = m.a; // экранные слои рисуются в масштабе dpr; для вложенных масштабов отступ тоже масштабируется
    const left = (-m.e + SCREEN_PAD * dpr) / m.a;
    const right = (ctx.canvas.width - m.e - SCREEN_PAD * dpr) / m.a;
    const align = o.align ?? 'center';
    const room = align === 'left' || align === 'start' ? right - x : align === 'right' || align === 'end' ? x - left : 2 * Math.min(x - left, right - x);
    limit = Math.min(limit, room);
  }
  if (w <= limit || limit <= 0) return size;
  return Math.max(1, Math.floor(size * (limit / w) * 10) / 10);
}

/** Текст с толстой тёмной обводкой (мультяшный стиль). Подчиняется правилу fitTextSize. */
export function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size0: number, fill: string, o: TextOpts = {}): number {
  const size = fitTextSize(ctx, s, x, size0, o);
  ctx.font = `${o.weight ?? 900} ${size}px ${FONT}`;
  ctx.textAlign = o.align ?? 'center';
  ctx.textBaseline = o.baseline ?? 'middle';
  ctx.lineJoin = 'round';
  const stroke = o.stroke === undefined ? COLORS.outline : o.stroke;
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = (o.lw ?? Math.max(2, size0 * 0.2)) * (size / size0);
    ctx.strokeText(s, x, y);
  }
  ctx.fillStyle = fill;
  ctx.fillText(s, x, y);
  return size;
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

/**
 * Янтарь — твёрдая валюта: огранённый камень. Грани видны с радиуса около 6; мельче — силуэт и блик,
 * иначе на мелком значке всё сливается (правило оформления 3).
 */
export function amberIcon(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const P = (px: number, py: number): [number, number] => [x + px * r, y + py * r];
  const top = P(0, -1);
  const rs = P(0.82, -0.18);
  const br = P(0.5, 0.86);
  const bl = P(-0.5, 0.86);
  const ls = P(-0.82, -0.18);
  const tt = P(0, -0.6);
  const tr = P(0.4, -0.1);
  const tb = P(0, 0.34);
  const tl = P(-0.4, -0.1);
  const poly = (pts: [number, number][], fill: string): void => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  const body: [number, number][] = [top, rs, br, bl, ls];
  poly(body, '#ff9a2e');
  if (r >= 6) {
    poly([top, tt, tl, ls], '#ffb347');
    poly([top, rs, tr, tt], '#ff9f2c');
    poly([ls, tl, tb, bl], '#f58414');
    poly([rs, br, tb, tr], '#e86c0a');
    poly([bl, tb, br], '#d85e06');
  }
  poly([tt, tr, tb, tl], '#ffd27a');
  if (r >= 6) poly([tt, P(0.2, -0.24), P(-0.2, -0.24)], '#fff1c4');
  ctx.beginPath();
  ctx.moveTo(body[0][0], body[0][1]);
  for (let i = 1; i < body.length; i++) ctx.lineTo(body[i][0], body[i][1]);
  ctx.closePath();
  ctx.lineWidth = Math.max(1.4, r * 0.17);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  if (r >= 6) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.34, y - r * 0.4, r * 0.13, r * 0.07, -0.9, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Пульс главной кнопки окна. Один на всю игру: все «дышащие» кнопки дышат в одном ритме и с одним размахом.
 * На одном окне пульсирует только одна кнопка — главное действие.
 */
export function ctaPulse(t: number): number {
  return 1 + Math.sin(t * 5) * 0.03;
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
  const down = isPressed(ctx, cx - w / 2, cy - h / 2, w, h + 4);
  ctx.save();
  ctx.translate(cx, cy);
  if (down) ctx.translate(0, PRESS_SINK);
  else ctx.scale(pulse, pulse);
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2 + (down ? 4 - PRESS_SINK : 4), w, h, 16);
  ctx.fillStyle = shade;
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 16);
  ctx.fillStyle = fill;
  ctx.fill();
  if (down) {
    ctx.fillStyle = 'rgba(20,12,4,0.16)';
    ctx.fill();
  }
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  text(ctx, label, 0, 1, size, '#ffffff', { lw: 5, maxW: w - 24 });
  ctx.restore();
}
