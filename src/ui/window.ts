// Появление и уход окон — одно правило на все окна интерфейса: панели, служебные окна, мастерская, настройки.
// Окно рисует себя как обычно и про анимацию не знает. win() сам затемняет экран под окном, а пока окно
// появляется или уходит, рисует его в отдельный слой и кладёт слой на экран с масштабом, сдвигом и прозрачностью.
// Слой нужен по двум причинам: рисунки внутри окон ставят transform холста напрямую (иконки оружия и примочек),
// а полупрозрачным составной рисунок можно делать только одним слоем (правило оформления 4).
// Уход окна отдельного кода не требует: окно, которое перестали рисовать, ещё долю секунды доигрывает само —
// его последняя функция отрисовки вызывается ещё несколько кадров с выключенными зонами нажатия.
import { logEvent } from '../log';
import { muteZones } from './kit';

/** Куда и в каком масштабе рисовать (подходит Frame из kit.ts). */
export interface Screen {
  ctx: CanvasRenderingContext2D;
  W: number;
  H: number;
  dpr: number;
}

type Draw = (ctx: CanvasRenderingContext2D) => void;

export interface WinOpts {
  /** окно доигрывает уход (по умолчанию да); нет — если его отрисовка меняет состояние игры */
  ghost?: boolean;
  /** появляться с «подпрыгиванием» (по умолчанию да); нет — только проявление, для окон во весь экран */
  pop?: boolean;
}

/** Затемнение экрана под обычным окном. */
export const DIM = 0.68;
const OPEN_SEC = 0.26;
const CLOSE_SEC = 0.16;

interface Entry {
  t0: number;
  /** кадр, в котором окно появилось, и последний кадр, в котором его рисовали */
  born: number;
  frame: number;
  closeT: number | null;
  dim: number;
  draw: Draw;
  ghost: boolean;
  pop: boolean;
}

const wins = new Map<string, Entry>();
let frame = 0;
let layer: HTMLCanvasElement | null = null;

const clock = (): number => performance.now() / 1000;
const backOut = (k: number): number => 1 + 2.3 * Math.pow(k - 1, 3) + 1.3 * Math.pow(k - 1, 2);
const cubicOut = (k: number): number => 1 - Math.pow(1 - k, 3);

function layerFor(ctx: CanvasRenderingContext2D): HTMLCanvasElement {
  layer ??= document.createElement('canvas');
  if (layer.width !== ctx.canvas.width || layer.height !== ctx.canvas.height) {
    layer.width = ctx.canvas.width;
    layer.height = ctx.canvas.height;
  }
  return layer;
}

/** Положить окно на экран: k — прогресс появления (opening) или ухода, 0…1. */
function put(sc: Screen, e: Entry, k: number, opening: boolean): void {
  const { ctx, W, H, dpr } = sc;
  const vis = opening ? Math.min(1, k / 0.5) : 1 - k;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;
  if (e.dim > 0) {
    ctx.fillStyle = `rgba(10,14,8,${(e.dim * vis).toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (opening && k >= 1) {
    ctx.save();
    e.draw(ctx);
    ctx.restore();
    return;
  }
  const L = layerFor(ctx);
  const lc = L.getContext('2d')!;
  lc.setTransform(1, 0, 0, 1, 0, 0);
  lc.globalAlpha = 1;
  lc.clearRect(0, 0, L.width, L.height);
  lc.setTransform(dpr, 0, 0, dpr, 0, 0);
  lc.save();
  e.draw(lc);
  lc.restore();
  // появление: из 86% с лёгким перелётом и подъёмом снизу; уход: чуть сжимается и опускается
  const s = !e.pop ? 1 : opening ? 0.86 + 0.14 * backOut(k) : 1 - 0.08 * k * k;
  const dy = !e.pop ? 0 : opening ? (1 - cubicOut(k)) * 26 : k * k * 30;
  ctx.save();
  ctx.globalAlpha = vis;
  ctx.setTransform(dpr * s, 0, 0, dpr * s, (dpr * W * (1 - s)) / 2, dpr * ((H * (1 - s)) / 2 + dy));
  ctx.drawImage(L, 0, 0, W, H);
  ctx.restore();
}

/**
 * Нарисовать окно. Вызывать каждый кадр, пока окно открыто; key — имя окна (у каждого своего экземпляра своё:
 * две награды подряд — два окна). dim — затемнение экрана под окном (0 — без него), своё затемнение окно не рисует.
 */
export function win(sc: Screen, key: string, dim: number, draw: Draw, opts: WinOpts = {}): void {
  const t = clock();
  let e = wins.get(key);
  if (!e || e.closeT !== null || e.frame < frame - 1) {
    e = { t0: t, born: frame, frame, closeT: null, dim, draw, ghost: true, pop: true };
    wins.set(key, e);
  }
  e.frame = frame;
  e.dim = dim;
  e.draw = draw;
  e.ghost = opts.ghost ?? true;
  e.pop = opts.pop ?? true;
  put(sc, e, Math.min(1, (t - e.t0) / OPEN_SEC), true);
}

/** Сколько секунд прошло с появления окна (для того, что оживает внутри: счётчики, искры); окна нет — 0. */
export function winAge(key: string): number {
  const e = wins.get(key);
  return e ? clock() - e.t0 : 0;
}

/** Окно появилось именно в этом кадре (чтобы один раз сыграть звук или пустить конфетти). */
export function winBorn(key: string): boolean {
  const e = wins.get(key);
  return !!e && e.born === frame && e.closeT === null;
}

/** Конец кадра: доиграть уход окон, которые в этом кадре уже не рисовали. Зовёт отрисовщик после всех окон. */
export function endWindows(sc: Screen): void {
  const t = clock();
  for (const [key, e] of wins) {
    if (e.frame === frame) continue;
    if (e.closeT === null) {
      if (!e.ghost || e.frame < frame - 1) {
        wins.delete(key);
        continue;
      }
      e.closeT = t;
    }
    const k = (t - e.closeT) / CLOSE_SEC;
    if (k >= 1) {
      wins.delete(key);
      continue;
    }
    // уходящее окно только рисуется: нажать в нём ничего нельзя
    muteZones(true);
    try {
      put(sc, e, k, false);
    } catch (err) {
      // состояние под уходящим окном могло измениться так, что дорисовать его нельзя: убираем сразу, но след оставляем
      logEvent('winError', { key, err: String(err) });
      wins.delete(key);
    } finally {
      muteZones(false);
    }
  }
  frame++;
}
