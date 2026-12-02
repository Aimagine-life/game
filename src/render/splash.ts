// Экран загрузки: ключевой арт во весь экран (src/assets/splash.webp — бобёр с бластером на пне на фоне взрыва,
// летящие злые деревья, купюры и монеты), сверху логотип, снизу полоска загрузки и смешная строка состояния.
// Арт вытянут под самые длинные телефоны и кладётся без полей на любом экране (drawArt). Показывается при запуске
// игры (не в рекламном демо); тап после первой секунды пропускает. Состояние — в splash; отрисовка — drawSplash().
import { COLORS } from '../config';
import { zone } from '../ui/kit';
import { drawFlat, text } from './util';
import artUrl from '../assets/splash.webp';

/** Сколько длится загрузка, с: столько хватает на прогрев спрайтов и чтобы игрок рассмотрел арт. */
const LOAD_SEC = 2.6;
/** Тап пропускает загрузку не раньше этого. */
const SKIP_AFTER = 1;
const FADE_SEC = 0.45;

/** Строки состояния: меняются по ходу загрузки. Серьёзным тоном о нелепом. */
const STATUS = [
  'Бобёр точит резцы',
  'Лес подписывает отказ от претензий',
  'Поросль делает вид, что её нет',
  'Шишки проходят техосмотр',
  'Гусь возмездия подписывает контракт',
  'Купюры пересчитываются вручную',
  'Каска застёгивается на подбородке',
  'Дубы разминают корни',
  'Бухгалтерия леса уходит в отпуск',
  'Еноты заряжают базуки',
];

export const splash = {
  /** экран загрузки ещё на экране (включая уход) */
  active: false,
  t0: 0,
  /** когда начался уход, −1 — ещё не начался */
  out: -1,
  /** порядок строк состояния: свой у каждого запуска */
  order: STATUS.map((_, i) => i),
};

const clock = (): number => performance.now() / 1000;

/** Показать экран загрузки. */
export function startSplash(): void {
  splash.active = true;
  if (!art) {
    art = new Image();
    art.src = artUrl;
  }
  // отсчёт — с первого нарисованного кадра: до него браузер ещё грузит и прогревает спрайты
  splash.t0 = 0;
  splash.out = -1;
  // перемешать строки, чтобы при каждом запуске они шли по-новому
  const o = splash.order;
  for (let i = o.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [o[i], o[j]] = [o[j], o[i]];
  }
}

/** Экран загрузки закрывает всё под собой (игра под ним стоит, нажатия не проходят). */
export function splashBusy(): boolean {
  return splash.active;
}

function finish(): void {
  if (splash.out < 0) splash.out = clock();
}

/** Ключевой арт: грузится при запуске экрана загрузки (не на уровне модуля — иначе картинка попала бы в демо). */
let art: HTMLImageElement | null = null;

/**
 * Полоса арта (в пикселях картинки), которая должна быть видна на любом экране: от неба над деревьями до низа
 * пня. Картинка вытянута под самые длинные телефоны (9:19.5) и кладётся «на весь экран» по ширине или высоте;
 * на экранах пошире сверху и снизу срезается небо и земля, а эта полоса остаётся по центру.
 */
const FOCUS = { top: 440, bottom: 1275 };
/** Кадр для широких экранов (планшет боком, браузер): небо под логотип, бобёр целиком, земля под полоску. */
const FRAME = { top: 330, bottom: 1310 };

/** Нарисовать экран загрузки поверх всего. */
export function drawSplash(ctx: CanvasRenderingContext2D, W: number, H: number, dpr: number): void {
  if (!splash.active) return;
  const now = clock();
  // отсчёт — с первого кадра, где арт уже готов: игрок должен успеть его рассмотреть
  const ready = !!art && art.complete && art.naturalWidth > 0;
  if (!splash.t0 && ready) splash.t0 = now;
  const t = splash.t0 ? now - splash.t0 : 0;
  if (splash.t0 && t >= LOAD_SEC) finish();
  const outK = splash.out < 0 ? 0 : Math.min(1, (now - splash.out) / FADE_SEC);
  if (outK >= 1) {
    splash.active = false;
    return;
  }
  // уход — одним слоем (правило 4)
  if (outK > 0) drawFlat(ctx, dpr, { x: 0, y: 0, w: W, h: H }, 1 - outK, (c) => paint(c, W, H, dpr, t, ready));
  else paint(ctx, W, H, dpr, t, ready);
  // весь экран — одна зона: после первой секунды тап начинает игру, до неё просто поглощается
  zone('splash', { x: 0, y: 0, w: W, h: H }, () => {
    if (splash.t0 && clock() - splash.t0 > SKIP_AFTER) finish();
  });
}

/**
 * Арт на весь экран без полей: масштаб «покрыть», полоса FOCUS — по центру; медленный наезд камеры.
 * Если экран такой широкий, что полоса FOCUS не помещается по высоте, арт ставится целиком по кадру FRAME
 * по центру, а по бокам — тот же арт, размытый и притемнённый: без полей и без обрезанного бобра.
 */
function drawArt(ctx: CanvasRenderingContext2D, img: HTMLImageElement, W: number, H: number, t: number): void {
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const zoom = 1 + 0.035 * Math.min(1, t / LOAD_SEC);
  const cover = Math.max(W / iw, H / ih);
  if ((FOCUS.bottom - FOCUS.top) * cover <= H) {
    const k = cover * zoom;
    const y = Math.min(0, Math.max(H - ih * k, H / 2 - ((FOCUS.top + FOCUS.bottom) / 2) * k));
    ctx.drawImage(img, (W - iw * k) / 2, y, iw * k, ih * k);
    return;
  }
  // широкий экран: фон — размытый арт на весь экран
  ctx.save();
  ctx.filter = 'blur(14px) brightness(0.55)';
  ctx.drawImage(img, (W - iw * cover) / 2, H / 2 - ((FOCUS.top + FOCUS.bottom) / 2) * cover, iw * cover, ih * cover);
  ctx.restore();
  const k = (H / (FRAME.bottom - FRAME.top)) * zoom;
  const w = iw * k;
  const x = (W - w) / 2;
  const y = H / 2 - ((FRAME.top + FRAME.bottom) / 2) * k;
  ctx.drawImage(img, x, y, w, ih * k);
  // мягкие края, чтобы арт не обрывался ступенькой
  for (const side of [0, 1]) {
    const ex = side ? x + w : x;
    const g = ctx.createLinearGradient(ex, 0, ex + (side ? -40 : 40), 0);
    g.addColorStop(0, 'rgba(20,10,24,0.7)');
    g.addColorStop(1, 'rgba(20,10,24,0)');
    ctx.fillStyle = g;
    ctx.fillRect(side ? ex - 40 : ex, 0, 40, H);
  }
}

/** Сам кадр экрана загрузки, непрозрачно; t — секунды с начала. */
function paint(ctx: CanvasRenderingContext2D, W: number, H: number, dpr: number, t: number, ready: boolean): void {
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // пока арт не готов — закатное небо того же цвета
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#2646aa');
  sky.addColorStop(0.5, '#ff9a3c');
  sky.addColorStop(1, '#1a0e1e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  if (ready && art) drawArt(ctx, art, W, H, t);
  // затемнение сверху под логотип и снизу под полоску: текст читается на любом куске арта
  const top = ctx.createLinearGradient(0, 0, 0, H * 0.3);
  top.addColorStop(0, 'rgba(16,24,60,0.45)');
  top.addColorStop(1, 'rgba(16,24,60,0)');
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, W, H * 0.3);
  const bot = ctx.createLinearGradient(0, H * 0.78, 0, H);
  bot.addColorStop(0, 'rgba(20,10,24,0)');
  bot.addColorStop(1, 'rgba(20,10,24,0.85)');
  ctx.fillStyle = bot;
  ctx.fillRect(0, H * 0.78, W, H * 0.22);
  const cx = W / 2;

  // --- логотип: выскакивает и слегка покачивается ---
  {
    const pop = Math.min(1, t / 0.45);
    const k = pop < 1 ? 0.6 + 0.4 * (1 + 2.6 * Math.pow(pop - 1, 3) + 1.6 * Math.pow(pop - 1, 2)) : 1 + Math.sin(t * 2.2) * 0.015;
    // на планшете логотип крупнее, чем на телефоне: растёт и с высотой экрана
    const size = Math.min(W / 6.2, Math.max(52, H * 0.07));
    const ly = Math.max(56, H * 0.1) + size * 0.45;
    ctx.save();
    ctx.translate(cx, ly);
    ctx.scale(k, k);
    ctx.rotate(-0.04);
    const lg = ctx.createLinearGradient(0, -size / 2, 0, size / 2);
    lg.addColorStop(0, '#fff3a0');
    lg.addColorStop(0.55, '#ffc93a');
    lg.addColorStop(1, '#ff8a1e');
    // название в две строки: так оно крупнее, чем одной длинной строкой
    text(ctx, 'БЕРЕЖЁМ', 0, -size * 0.5, size, lg, { lw: size * 0.26, maxW: W - 32 });
    text(ctx, 'ПРИРОДУ', 0, size * 0.5, size, lg, { lw: size * 0.26, maxW: W - 32 });
    ctx.restore();
    // лента под логотипом: сарказм названия раскрывается здесь
    const rw = Math.min(size * 4.4, W - 80);
    const ry = ly + size * 1.4;
    ctx.beginPath();
    const rh = Math.max(30, size * 0.5);
    ctx.roundRect(cx - rw / 2, ry - rh / 2, rw, rh, rh / 2);
    ctx.fillStyle = '#58ad5a';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    text(ctx, 'бобёр против леса', cx, ry + 1, Math.max(16, size * 0.27), '#ffffff', { lw: 3, maxW: rw - 20 });
  }

  // --- полоска загрузки и строка состояния ---
  {
    const k = Math.min(1, t / LOAD_SEC);
    const prog = 1 - Math.pow(1 - k, 2.2);
    const bw = Math.min(300, W - 70);
    const by = H - Math.max(56, H * 0.07);
    const line = splash.order[Math.floor(t / 0.75) % splash.order.length];
    text(ctx, STATUS[line] + '…', cx, by - 24, 15, '#ffffff', { lw: 3.2, weight: 800, maxW: W - 40 });
    ctx.beginPath();
    ctx.roundRect(cx - bw / 2, by - 9, bw, 18, 9);
    ctx.fillStyle = 'rgba(30,14,40,0.8)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    if (prog > 0.02) {
      ctx.beginPath();
      ctx.roundRect(cx - bw / 2 + 3, by - 6, Math.max(12, (bw - 6) * prog), 12, 6);
      const pg = ctx.createLinearGradient(0, by - 6, 0, by + 6);
      pg.addColorStop(0, '#ffe680');
      pg.addColorStop(1, '#ff9a2e');
      ctx.fillStyle = pg;
      ctx.fill();
    }
    if (t > SKIP_AFTER) text(ctx, 'коснись, чтобы начать', cx, by + 26, 12, 'rgba(255,255,255,0.8)', { stroke: null, weight: 700, maxW: W - 40 });
  }
  ctx.restore();
}
