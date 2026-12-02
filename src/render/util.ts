import { COLORS, FONT } from '../config';
import { TILT } from '../proj';
import { pressedIn } from '../press';

/**
 * Путь плоского круглого предмета на земле (тень, метка, лужа) в локальных экранных координатах:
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

/** Сдвиг объёмной кнопки вниз при нажатии: она «садится» на свою стенку. */
export const PRESS_SINK = 4;
/**
 * Контур элементов интерфейса меты: кнопок, плиток, окон, вкладок. Тоньше, чем у персонажей (OUTLINE_PX):
 * у плоского элемента толстая обводка выглядит грязно. Тело обводится одним контуром по силуэту;
 * грань от стенки отделяет цвет, а не вторая линия.
 */
export const UI_LINE = 1;
/** Обводка белой подписи на цветной кнопке: тоньше прежней, чтобы буквы не слипались. */
export const UI_TEXT_LW = 2.2;

/** Высота стенки объёмной кнопки (на столько грань приподнята над поверхностью). */
export const BTN_SIDE = 6;

/** Цвет светлее (k > 0, к белому) или темнее (k < 0, к чёрному). hex — «#rrggbb». */
export function tone(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number): number => Math.round(k >= 0 ? c + (255 - c) * k : c * (1 + k));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

/** Смесь двух цветов «#rrggbb»: k = 0 — первый, 1 — второй. */
export function mix(a: string, b: string, k: number): string {
  const x = parseInt(a.slice(1), 16);
  const y = parseInt(b.slice(1), 16);
  const f = (sh: number): string => Math.round(((x >> sh) & 255) * (1 - k) + ((y >> sh) & 255) * k).toString(16).padStart(2, '0');
  return `#${f(16)}${f(8)}${f(0)}`;
}

/**
 * Тело объёмной кнопки в координатах её центра: тень на поверхности, стенка, выпуклая грань с глянцем, контур.
 * Свет в мете один — сверху слева. down — кнопка под пальцем: грань садится на стенку.
 * gloss = false — матовая (недоступные и «уже выбрано»). Подпись рисует вызывающий.
 */
export function solidBody(ctx: CanvasRenderingContext2D, w: number, h: number, r: number, fill: string, shade: string, down: boolean, gloss = true, lw = UI_LINE): void {
  const side = down ? BTN_SIDE - PRESS_SINK : BTN_SIDE;
  const x = -w / 2;
  const y = -h / 2;
  if (!down) {
    ctx.beginPath();
    ctx.roundRect(x + 3, y + side + 4, w - 6, h - 2, r);
    ctx.fillStyle = 'rgba(30,18,6,0.2)';
    ctx.fill();
  }
  // тело целиком (грань и стенка под ней) — одним силуэтом с одним контуром
  ctx.beginPath();
  ctx.roundRect(x, y, w, h + side, r);
  const sg = ctx.createLinearGradient(0, y + h * 0.6, 0, y + h + side);
  sg.addColorStop(0, shade);
  sg.addColorStop(1, tone(shade, -0.24));
  ctx.fillStyle = sg;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  // грань: сверху светлее, снизу плотнее; от стенки её отделяет только цвет
  ctx.beginPath();
  ctx.roundRect(x + lw / 2, y + lw / 2, w - lw, h - lw / 2, Math.max(2, r - lw / 2));
  const fg = ctx.createLinearGradient(0, y, 0, y + h);
  fg.addColorStop(0, tone(fill, gloss ? 0.22 : 0.1));
  fg.addColorStop(0.55, fill);
  fg.addColorStop(1, tone(fill, -0.12));
  ctx.fillStyle = fg;
  ctx.fill();
  if (down) {
    ctx.fillStyle = 'rgba(20,12,4,0.16)';
    ctx.fill();
  }
  if (gloss) {
    // глянец: светлая «линза» в верхней половине
    const gh = h * 0.44;
    ctx.beginPath();
    ctx.roundRect(x + 4.5, y + 3.5, w - 9, gh, [Math.max(2, r - 4), Math.max(2, r - 4), gh * 0.5, gh * 0.5]);
    const gg = ctx.createLinearGradient(0, y + 3.5, 0, y + 3.5 + gh);
    gg.addColorStop(0, 'rgba(255,255,255,0.4)');
    gg.addColorStop(1, 'rgba(255,255,255,0.04)');
    ctx.fillStyle = gg;
    ctx.fill();
  }
}

/**
 * Круглая объёмная кнопка («леденец»): тень, стенка снизу, выпуклая грань со светом сверху слева и бликом.
 * rim — цвет контура (у текущего уровня на карте он жёлтый). Значок или цифру рисует вызывающий.
 */
export function solidOrb(ctx: CanvasRenderingContext2D, cx: number, cy: number, R: number, fill: string, down = false, lw = UI_LINE, rim: string = COLORS.outline): void {
  const side = down ? 1.5 : Math.max(3.5, R * 0.16);
  const y = cy + (down ? side : 0);
  if (!down) {
    ctx.beginPath();
    ctx.ellipse(cx, cy + side + R * 0.9, R * 0.86, R * 0.26, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(10,8,4,0.26)';
    ctx.fill();
  }
  // тело целиком — грань плюс стенка под ней — обводится одним контуром: два обведённых круга со сдвигом
  // читаются как двойное кольцо, а не как толщина
  ctx.beginPath();
  ctx.arc(cx, y, R, Math.PI, 0);
  ctx.arc(cx, y + side, R, 0, Math.PI);
  ctx.closePath();
  ctx.fillStyle = tone(fill, -0.36);
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = rim;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, y, R - lw * 0.5, 0, Math.PI * 2);
  const g = ctx.createRadialGradient(cx - R * 0.35, y - R * 0.4, R * 0.1, cx, y, R);
  g.addColorStop(0, tone(fill, 0.34));
  g.addColorStop(0.6, fill);
  g.addColorStop(1, tone(fill, -0.14));
  ctx.fillStyle = g;
  ctx.fill();
  if (down) {
    ctx.fillStyle = 'rgba(20,12,4,0.18)';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.ellipse(cx - R * 0.18, y - R * 0.5, R * 0.52, R * 0.24, -0.25, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.32)';
  ctx.fill();
}

/** Плитка с объёмом (без стенки): выпуклая грань, светлая кромка сверху, тёмная снизу. Контур — вызывающий. */
export function solidTile(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string): void {
  ctx.beginPath();
  ctx.roundRect(x, y + 2.5, w, h, r);
  ctx.fillStyle = 'rgba(30,18,6,0.16)';
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, tone(fill, 0.3));
  g.addColorStop(0.5, fill);
  g.addColorStop(1, tone(fill, -0.1));
  ctx.fillStyle = g;
  ctx.fill();
}

/**
 * Тело окна: тень на экране, толстая нижняя кромка (окно — плита, а не лист бумаги), светлая грань.
 * Контур рисуется здесь же.
 */
export function panelBody(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 12, w - 8, h, r);
  ctx.fillStyle = 'rgba(10,8,4,0.28)';
  ctx.fill();
  // плита: кромка снизу и лицо — один силуэт, один контур
  ctx.beginPath();
  ctx.roundRect(x, y, w, h + 6, r);
  ctx.fillStyle = '#c9ad7c';
  ctx.fill();
  ctx.lineWidth = UI_LINE + 0.5;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(x + 1.2, y + 1.2, w - 2.4, h - 1.2, Math.max(4, r - 1.2));
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#fffaf0');
  g.addColorStop(1, '#fdf0d4');
  ctx.fillStyle = g;
  ctx.fill();
}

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
export function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size0: number, fill: string | CanvasGradient, o: TextOpts = {}): number {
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
  if (__GAME__) {
    if (down) ctx.translate(0, PRESS_SINK);
    else ctx.scale(pulse, pulse);
    solidBody(ctx, w, h, 16, fill, shade, down, true);
  } else {
    // рекламное демо: прежняя плоская кнопка
    if (down) ctx.translate(0, 3);
    else ctx.scale(pulse, pulse);
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2 + (down ? 1 : 4), w, h, 16);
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
  }
  text(ctx, label, 0, 1, size, '#ffffff', { lw: __GAME__ ? UI_TEXT_LW + 0.5 : 5, maxW: w - 24 });
  ctx.restore();
}
