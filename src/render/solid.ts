// Объём для главных предметов меты — оружия, янтаря, призов. Игра рисуется в 2D, поэтому объём — это приём:
// плоский рисунок один раз запекается с боковым светом, получает «толщину» (тёмные копии со сдвигом, как торец
// у монеты) и медленно покачивается вокруг вертикальной оси: передняя грань сжимается, торец выезжает сбоку,
// по грани пробегает блик, под предметом лежит тень. Свет во всей мете один — слева сверху.
// Предмет рисуется функцией draw в буфер w×h (начало координат — левый верхний угол буфера) и кэшируется по key.
import { tone } from './util';

interface Baked {
  front: HTMLCanvasElement;
  side: HTMLCanvasElement;
  shine: HTMLCanvasElement;
}

export type SolidDraw = (c: CanvasRenderingContext2D, w: number, h: number) => void;

export interface SolidOpts {
  /** размах покачивания, радианы (0 — стоит неподвижно) */
  turn?: number;
  /** толщина предмета, px */
  depth?: number;
  /** общий масштаб (для появления «с подскоком») */
  scale?: number;
  /** тень под предметом */
  shadow?: boolean;
  /** блик, пробегающий по грани */
  shine?: boolean;
  /** сдвиг фазы покачивания: соседние предметы не качаются строем */
  phase?: number;
}

const cache = new Map<string, Baked>();
const MAX_BAKED = 96;

function bake(key: string, w: number, h: number, dpr: number, draw: SolidDraw): Baked {
  const hit = cache.get(key);
  if (hit) return hit;
  if (cache.size >= MAX_BAKED) cache.delete(cache.keys().next().value as string);
  const mk = (): HTMLCanvasElement => {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w * dpr));
    c.height = Math.max(1, Math.ceil(h * dpr));
    return c;
  };
  const front = mk();
  const fc = front.getContext('2d')!;
  fc.setTransform(dpr, 0, 0, dpr, 0, 0);
  fc.lineJoin = 'round';
  fc.lineCap = 'round';
  draw(fc, w, h);
  // свет слева сверху, тень справа снизу — в границах самого рисунка
  fc.setTransform(1, 0, 0, 1, 0, 0);
  fc.globalAlpha = 1;
  fc.globalCompositeOperation = 'source-atop';
  const light = fc.createLinearGradient(front.width * 0.1, 0, front.width * 0.9, front.height);
  light.addColorStop(0, 'rgba(255,252,226,0.42)');
  light.addColorStop(0.44, 'rgba(255,252,226,0)');
  light.addColorStop(0.6, 'rgba(24,14,48,0)');
  light.addColorStop(1, 'rgba(24,14,48,0.36)');
  fc.fillStyle = light;
  fc.fillRect(0, 0, front.width, front.height);
  fc.globalCompositeOperation = 'source-over';
  // торец — тот же рисунок, затемнённый; блик — его силуэт белым. Оба берутся только с плотного тела предмета:
  // свечения и ореолы в рисунке полупрозрачны, и без этого они превращались бы в «блюдо» позади оружия
  const body = solidPart(front);
  const derive = (op: GlobalCompositeOperation, fill: string): HTMLCanvasElement => {
    const c = mk();
    const x = c.getContext('2d')!;
    x.drawImage(body, 0, 0);
    x.globalCompositeOperation = op;
    x.fillStyle = fill;
    x.fillRect(0, 0, c.width, c.height);
    return c;
  };
  const baked: Baked = { front, side: derive('source-atop', 'rgba(44,22,10,0.66)'), shine: derive('source-in', '#ffffff') };
  cache.set(key, baked);
  return baked;
}

/** Плотное тело рисунка: пиксели прозрачнее порога (свечения, ореолы, мягкие края) убраны. */
function solidPart(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const x = c.getContext('2d')!;
  x.drawImage(src, 0, 0);
  const img = x.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  for (let i = 3; i < d.length; i += 4) d[i] = d[i] >= 170 ? 255 : 0;
  x.putImageData(img, 0, 0);
  return c;
}

const shapes = new Map<string, HTMLCanvasElement>();

/**
 * Силуэт предмета одним цветом (закрытое оружие): плотное тело рисунка без свечений, запекается один раз.
 * (cx, cy) — центр, w×h — место под рисунок.
 */
export function drawSilhouette(ctx: CanvasRenderingContext2D, dpr: number, key: string, cx: number, cy: number, w: number, h: number, draw: SolidDraw, color: string): void {
  const k = `${key}@${Math.round(w)}x${Math.round(h)}@${dpr}@${color}`;
  let c = shapes.get(k);
  if (!c) {
    if (shapes.size >= MAX_BAKED) shapes.delete(shapes.keys().next().value as string);
    const raw = document.createElement('canvas');
    raw.width = Math.max(1, Math.ceil(w * dpr));
    raw.height = Math.max(1, Math.ceil(h * dpr));
    const rc = raw.getContext('2d')!;
    rc.setTransform(dpr, 0, 0, dpr, 0, 0);
    rc.lineJoin = 'round';
    rc.lineCap = 'round';
    draw(rc, w, h);
    c = solidPart(raw);
    const x = c.getContext('2d')!;
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color;
    x.fillRect(0, 0, c.width, c.height);
    shapes.set(k, c);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.drawImage(c, cx - w / 2, cy - h / 2, w, h);
}

/**
 * Нарисовать предмет объёмным. (cx, cy) — центр, w×h — место под рисунок, t — время в секундах.
 * После вызова transform холста сброшен к обычному (dpr).
 */
export function drawSolid(ctx: CanvasRenderingContext2D, dpr: number, key: string, cx: number, cy: number, w: number, h: number, draw: SolidDraw, t: number, o: SolidOpts = {}): void {
  const k = o.scale ?? 1;
  if (k <= 0.02 || w < 2 || h < 2) return;
  const b = bake(`${key}@${Math.round(w)}x${Math.round(h)}@${dpr}`, w, h, dpr, draw);
  const ph = o.phase ?? 0;
  const a = Math.sin(t * 1.15 + ph) * (o.turn ?? 0.5);
  const sx = Math.cos(a) * k;
  const D = (o.depth ?? Math.max(2.5, Math.min(w, h) * 0.075)) * k;
  // торец выезжает с той стороны, которая «уходит от зрителя», и всегда чуть вниз — смотрим немного сверху
  const ex = -Math.sin(a) * D;
  const ey = D * 0.42;
  const bob = (o.turn ?? 0.5) > 0 ? Math.sin(t * 1.7 + ph) * 1.6 : 0;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (o.shadow !== false) {
    const rx = w * 0.36 * Math.abs(sx);
    ctx.beginPath();
    ctx.ellipse(cx + ex * 0.5, cy + (h / 2) * k + 3, rx, Math.max(2, rx * 0.2), 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(46,30,12,0.2)';
    ctx.fill();
  }
  const n = Math.max(2, Math.ceil((D * dpr) / 1.4));
  for (let i = n; i >= 1; i--) {
    ctx.setTransform(dpr * sx, 0, 0, dpr * k, dpr * (cx + (ex * i) / n), dpr * (cy + bob + (ey * i) / n));
    ctx.drawImage(b.side, -w / 2, -h / 2, w, h);
  }
  ctx.setTransform(dpr * sx, 0, 0, dpr * k, dpr * cx, dpr * (cy + bob));
  ctx.drawImage(b.front, -w / 2, -h / 2, w, h);
  if (o.shine !== false) {
    // косая полоса света проходит слева направо раз в несколько секунд
    const p = ((t * 0.42 + ph * 0.13) % 2.4) / 0.9;
    if (p < 1) {
      const x = -w / 2 - w * 0.35 + p * w * 1.7;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x, -h / 2);
      ctx.lineTo(x + w * 0.2, -h / 2);
      ctx.lineTo(x + w * 0.2 - h * 0.45, h / 2);
      ctx.lineTo(x - h * 0.45, h / 2);
      ctx.closePath();
      ctx.clip();
      ctx.globalAlpha = 0.5 * Math.sin(Math.PI * p);
      ctx.drawImage(b.shine, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;
}

/**
 * Постамент под предметом: круглая площадка с толщиной и светом сверху. (cx, cy) — центр верхней грани,
 * r — её радиус по горизонтали.
 */
export function pedestal(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, top: string, side: string): void {
  const ry = r * 0.3;
  const th = Math.max(5, r * 0.16);
  // тень от постамента
  ctx.beginPath();
  ctx.ellipse(cx, cy + th + 3, r * 1.04, ry * 1.04, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(46,30,12,0.16)';
  ctx.fill();
  // боковая стенка
  ctx.beginPath();
  ctx.ellipse(cx, cy + th, r, ry, 0, 0, Math.PI);
  ctx.lineTo(cx - r, cy);
  ctx.ellipse(cx, cy, r, ry, 0, Math.PI, 0, true);
  ctx.closePath();
  const sg = ctx.createLinearGradient(cx - r, 0, cx + r, 0);
  sg.addColorStop(0, top);
  sg.addColorStop(0.45, side);
  sg.addColorStop(1, side);
  ctx.fillStyle = sg;
  ctx.fill();
  // верхняя грань: светлее к центру
  ctx.beginPath();
  ctx.ellipse(cx, cy, r, ry, 0, 0, Math.PI * 2);
  const tg = ctx.createRadialGradient(cx - r * 0.25, cy - ry * 0.3, r * 0.05, cx, cy, r);
  tg.addColorStop(0, tone(top, 0.45));
  tg.addColorStop(0.5, top);
  tg.addColorStop(1, top);
  ctx.fillStyle = tg;
  ctx.fill();
}
