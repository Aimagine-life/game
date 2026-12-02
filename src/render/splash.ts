// Экран загрузки: ключевой арт во весь экран — бобёр с оружием в лапах на фоне взрыва, из которого разлетаются
// деревья, купюры и монеты; сверху логотип, снизу полоска загрузки и смешная строка состояния.
// Показывается при запуске игры (не в рекламном демо), пока прогреваются спрайты; тап после первой секунды
// пропускает. Состояние — в splash; отрисовка — drawSplash() поверх всего кадра.
import { COLORS } from '../config';
import { trimRank, weaponLook } from '../arsenal';
import { createHero } from '../entities/hero';
import type { Game } from '../state';
import { zone } from '../ui/kit';
import { drawHero } from './characters';
import { drawBill, type SpriteBank } from './sprites';
import { coin, drawFlat, text } from './util';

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

/** Псевдослучайное число 0…1 от целого: разлёт предметов одинаков от кадра к кадру. */
const rnd = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Нарисовать экран загрузки поверх всего. */
export function drawSplash(ctx: CanvasRenderingContext2D, g: Game, bank: SpriteBank, W: number, H: number, dpr: number): void {
  if (!splash.active) return;
  const now = clock();
  if (!splash.t0) splash.t0 = now;
  const t = now - splash.t0;
  if (t >= LOAD_SEC) finish();
  const outK = splash.out < 0 ? 0 : Math.min(1, (now - splash.out) / FADE_SEC);
  if (outK >= 1) {
    splash.active = false;
    return;
  }
  // уход — одним слоем (правило 4): иначе бобёр и деревья просвечивают сами сквозь себя
  if (outK > 0) drawFlat(ctx, dpr, { x: 0, y: 0, w: W, h: H }, 1 - outK, (c) => paint(c, g, bank, W, H, dpr, t));
  else paint(ctx, g, bank, W, H, dpr, t);
  // весь экран — одна зона: после первой секунды тап начинает игру, до неё просто поглощается
  zone('splash', { x: 0, y: 0, w: W, h: H }, () => {
    if (splash.t0 && clock() - splash.t0 > SKIP_AFTER) finish();
  });
}

/** Сам кадр экрана загрузки, непрозрачно; t — секунды с начала. */
function paint(ctx: CanvasRenderingContext2D, g: Game, bank: SpriteBank, W: number, H: number, dpr: number, t: number): void {
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // --- небо на закате ---
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#2b8fe8');
  sky.addColorStop(0.42, '#ffb347');
  sky.addColorStop(0.75, '#ff6a3d');
  sky.addColorStop(1, '#4a2470');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // --- взрыв за бобром: свет, лучи, клубы ---
  const cx = W / 2;
  const cy = H * 0.56;
  const R = Math.max(W, H) * 0.75;
  const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, R);
  glow.addColorStop(0, 'rgba(255,250,210,1)');
  glow.addColorStop(0.18, 'rgba(255,214,90,0.95)');
  glow.addColorStop(0.45, 'rgba(255,130,50,0.5)');
  glow.addColorStop(1, 'rgba(255,90,40,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(t * 0.15);
  ctx.fillStyle = 'rgba(255,240,180,0.28)';
  ctx.beginPath();
  for (let i = 0; i < 14; i++) {
    const a = (i * Math.PI * 2) / 14;
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a - 0.09) * R, Math.sin(a - 0.09) * R);
    ctx.lineTo(Math.cos(a + 0.09) * R, Math.sin(a + 0.09) * R);
    ctx.closePath();
  }
  ctx.fill();
  ctx.restore();
  // клубы дыма и огня по краю взрыва
  for (let i = 0; i < 18; i++) {
    const a = rnd(i) * Math.PI * 2;
    const d = W * (0.32 + rnd(i + 40) * 0.22);
    const r = W * (0.09 + rnd(i + 80) * 0.07) * (1 + 0.06 * Math.sin(t * 2 + i));
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d * 0.7 + 30;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,214,90,0.85)' : i % 3 === 1 ? 'rgba(255,140,60,0.8)' : 'rgba(150,70,120,0.55)';
    ctx.fill();
  }

  // --- разлетаются деревья, купюры и монеты; деревья — того мира, что открыт на карте ---
  const S = Math.min(W / 393, H / 760);
  const kinds = g.level.biome.zoneSpecies.flatMap((z) => z.map((w, i) => (w > 0 ? i : -1))).filter((i, j, a) => i >= 0 && a.indexOf(i) === j && bank.trees[i]);
  for (let i = 0; i < 22; i++) {
    const life = 2.4 + rnd(i + 7) * 1.6;
    const p = ((t + rnd(i + 3) * life) % life) / life;
    const a = -Math.PI / 2 + (rnd(i + 11) - 0.5) * Math.PI * 1.7;
    const v = (260 + rnd(i + 13) * 260) * S;
    const x = cx + Math.cos(a) * v * p * 1.4;
    const y = cy - 20 * S + Math.sin(a) * v * p + 340 * S * p * p;
    if (y > H + 60 || x < -60 || x > W + 60) continue;
    const spin = (rnd(i + 17) - 0.5) * 10 * t;
    const kind = i % 4;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(spin);
    if (kind === 0 && kinds.length) {
      const sp = bank.trees[kinds[i % kinds.length]][0];
      const k = 0.55 * S;
      ctx.scale(k, k);
      ctx.drawImage(sp.c, -sp.ax, -sp.ay * 0.6, sp.w, sp.h);
    } else if (kind === 1 || kind === 2) {
      ctx.scale(1.8 * S, 1.8 * S);
      drawBill(ctx, 1.4);
    } else coin(ctx, 0, 0, 11 * S);
    ctx.restore();
  }

  // --- бобёр с оружием, которое у него в лапах, палит вверх ---
  {
    const sv = g.save;
    const lvl = sv.wlv[sv.weapon] ?? 1;
    const h = createHero(g.level, sv.weapon, trimRank(lvl));
    h.look = weaponLook(lvl);
    h.gear = { ...sv.gear };
    h.level = 3;
    h.aimX = 1;
    h.aimY = -0.55;
    h.spin = t * 8;
    const ph = t % 0.42;
    if (ph < 0.08) {
      h.recoil = 1 - ph / 0.08;
      h.flashT = 0.05 * (1 - ph / 0.08);
    }
    const bob = Math.sin(t * 3) * 4 * S;
    drawHero(ctx, h, cx - 14 * S, H * 0.7 + bob, 2.9 * S, dpr, t);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // --- лес на переднем плане: тёмные силуэты по нижнему краю ---
  if (kinds.length) {
    for (let i = 0; i < 9; i++) {
      const vs = bank.trees[kinds[(i * 3) % kinds.length]];
      const sp = vs[i % vs.length];
      const k = (0.9 + rnd(i + 21) * 0.5) * S;
      const x = (i / 8) * W + (rnd(i + 23) - 0.5) * 30;
      const y = H * 0.86 + rnd(i + 29) * 40 * S;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(k * (i % 2 ? -1 : 1), k);
      ctx.drawImage(sp.c, -sp.ax, -sp.ay, sp.w, sp.h);
      ctx.restore();
    }
    const fog = ctx.createLinearGradient(0, H * 0.8, 0, H);
    fog.addColorStop(0, 'rgba(40,16,60,0)');
    fog.addColorStop(1, 'rgba(40,16,60,0.85)');
    ctx.fillStyle = fog;
    ctx.fillRect(0, H * 0.8, W, H * 0.2);
  }

  // --- логотип: выскакивает и слегка покачивается ---
  {
    const pop = Math.min(1, t / 0.45);
    const k = pop < 1 ? 0.6 + 0.4 * (1 + 2.6 * Math.pow(pop - 1, 3) + 1.6 * Math.pow(pop - 1, 2)) : 1 + Math.sin(t * 2.2) * 0.015;
    const ly = H * 0.15;
    ctx.save();
    ctx.translate(cx, ly);
    ctx.scale(k, k);
    ctx.rotate(-0.04);
    const size = Math.min(58, W / 6.6);
    const lg = ctx.createLinearGradient(0, -size / 2, 0, size / 2);
    lg.addColorStop(0, '#fff3a0');
    lg.addColorStop(0.55, '#ffc93a');
    lg.addColorStop(1, '#ff8a1e');
    text(ctx, 'ЛЕСОПРОРЫВ', 0, 0, size, lg, { lw: size * 0.26, maxW: W - 32 });
    ctx.restore();
    // лента под логотипом
    const rw = Math.min(260, W - 80);
    const ry = ly + size * 0.78;
    ctx.beginPath();
    ctx.roundRect(cx - rw / 2, ry - 15, rw, 30, 15);
    ctx.fillStyle = '#58ad5a';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    text(ctx, 'бобёр против леса', cx, ry + 1, 16, '#ffffff', { lw: 3, maxW: rw - 20 });
  }

  // --- полоска загрузки и строка состояния ---
  {
    const k = Math.min(1, t / LOAD_SEC);
    const prog = 1 - Math.pow(1 - k, 2.2);
    const bw = Math.min(280, W - 70);
    const by = H - 70;
    const line = splash.order[Math.floor(t / 0.75) % splash.order.length];
    text(ctx, STATUS[line] + '…', cx, by - 22, 14.5, '#ffffff', { lw: 3, weight: 800, maxW: W - 40 });
    ctx.beginPath();
    ctx.roundRect(cx - bw / 2, by - 9, bw, 18, 9);
    ctx.fillStyle = 'rgba(30,14,40,0.75)';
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
    if (t > SKIP_AFTER) text(ctx, 'коснись, чтобы начать', cx, by + 26, 11.5, 'rgba(255,255,255,0.75)', { stroke: null, weight: 700, maxW: W - 40 });
  }
  ctx.restore();
}
