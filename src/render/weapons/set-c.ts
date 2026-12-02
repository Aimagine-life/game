// Рисунки оружия, набор C: Указка, Рельсотрон, Чёрная дыра, Ядрёна шишка, Луна-грызун, Ластик вселенных.
import { OUT, ell, fs, line, poly, rrect, type ArtArgs, type WeaponArtDef } from './kit';

type Ctx = CanvasRenderingContext2D;

const TAU = Math.PI * 2;
const DASH_RING = [2, 1.6];
const DASH_CHAIN = [0.7, 0.5];
const DASH_SKETCH = [1.1, 0.9];
const NO_DASH: number[] = [];

const STEEL = '#c4cad6';
const STEEL_D = '#5b6273';
const DARK = '#3d4250';
const BRASS = '#f2b632';
const WOOD = '#8a5a33';
const RED = '#ff3b30';

// ——— общие помощники набора ———

/** Толстая линия с контуром по текущему пути: сначала контур, сверху цвет. */
function tube(ctx: Ctx, color: string, w: number): void {
  const lw = ctx.lineWidth;
  const ss = ctx.strokeStyle;
  ctx.lineWidth = w + lw;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.lineWidth = w;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.lineWidth = lw;
  ctx.strokeStyle = ss;
}

/** Обвести текущий путь тонкой линией без контура. */
function strokeAs(ctx: Ctx, color: string, w: number): void {
  const lw = ctx.lineWidth;
  const ss = ctx.strokeStyle;
  ctx.lineWidth = w;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.lineWidth = lw;
  ctx.strokeStyle = ss;
}

/** Полупрозрачное пятно без контура (ореол, стекло, поле). */
function halo(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string, alpha: number): void {
  const ga = ctx.globalAlpha;
  ctx.globalAlpha = ga * Math.max(0, Math.min(1, alpha));
  ell(ctx, x, y, rx, ry);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.globalAlpha = ga;
}

/** Добавить к текущему пути четырёхлучевую искру. */
function sparkle(ctx: Ctx, x: number, y: number, r: number): void {
  const q = r * 0.28;
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + q, y - q);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x + q, y + q);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - q, y + q);
  ctx.lineTo(x - r, y);
  ctx.lineTo(x - q, y - q);
  ctx.closePath();
}

/** Добавить к текущему пути пятиконечную звезду. */
function star5(ctx: Ctx, x: number, y: number, r: number): void {
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * 0.45 : r;
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    if (i === 0) ctx.moveTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr);
    else ctx.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr);
  }
  ctx.closePath();
}

// ——— 1. Указка для очень большого кота ———

/** Красная точка у дула: ореол, пятно, белое ядро; по heat ярче и шире. */
function laserDot(ctx: Ctx, x: number, r: number, a: ArtArgs): void {
  const pulse = 0.5 + 0.5 * Math.sin(a.time * 10);
  const hr = r * (2 + 1.6 * a.heat);
  halo(ctx, x, 0, hr, hr, RED, 0.25 + 0.12 * pulse + 0.5 * a.heat);
  ell(ctx, x, 0, r, r);
  ctx.fillStyle = RED;
  ctx.fill();
  ell(ctx, x, 0, r * 0.45, r * 0.45);
  ctx.fillStyle = '#fff0ee';
  ctx.fill();
}

function drawPointer(ctx: Ctx, a: ArtArgs): void {
  switch (a.tier) {
    case 0: {
      // ключ на кольце
      poly(ctx, [-9, 5.6, -7.5, 5.6, -7.5, 8.2, -6.2, 8.7, -7.5, 9.4, -7.5, 12.2, -9, 12.2]);
      fs(ctx, BRASS);
      ell(ctx, -8.2, 4.8, 2.1, 1.9);
      fs(ctx, BRASS);
      // кольцо для ключей
      ctx.beginPath();
      ctx.arc(-7.6, 0.4, 2.8, 0, TAU);
      tube(ctx, STEEL, 0.9);
      // крошечная указка-брелок
      rrect(ctx, -4.8, -1.7, 14.6, 3.4, 1.7);
      fs(ctx, STEEL);
      ctx.fillStyle = '#eef1f6';
      ctx.fillRect(-3, -1.1, 11, 0.7);
      rrect(ctx, 9.2, -2.1, 2.8, 4.2, 0.9);
      fs(ctx, STEEL_D);
      ell(ctx, 6.2, -1.75, 1.3, 0.8);
      ctx.fillStyle = RED;
      ctx.fill();
      laserDot(ctx, 12.4, 1, a);
      return;
    }
    case 1: {
      // указка-ручка: синий корпус, клипса, металлический носик
      rrect(ctx, -8.2, -2, 4, 4, 1.2);
      fs(ctx, STEEL);
      rrect(ctx, -5, -2.4, 21, 4.8, 2.2);
      fs(ctx, '#2f63c8');
      ctx.fillStyle = '#6f97e8';
      ctx.fillRect(-3, -1.7, 17, 0.8);
      rrect(ctx, -7, -4.2, 8, 1.6, 0.8);
      fs(ctx, STEEL);
      poly(ctx, [15.5, -2.4, 19.6, -1.3, 19.6, 1.3, 15.5, 2.4]);
      fs(ctx, STEEL);
      ell(ctx, 6, -2.5, 1.5, 0.9);
      fs(ctx, RED);
      // наклейка-лапка
      ell(ctx, 11.5, 0.1, 2.2, 2.2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(11.5, 0.7, 1, 0.8, 0, 0, TAU);
      ctx.moveTo(10.9, -0.8);
      ctx.arc(10.45, -0.8, 0.45, 0, TAU);
      ctx.moveTo(12, -1.25);
      ctx.arc(11.55, -1.25, 0.45, 0, TAU);
      ctx.moveTo(13.1, -0.8);
      ctx.arc(12.65, -0.8, 0.45, 0, TAU);
      ctx.fillStyle = '#ff6fa8';
      ctx.fill();
      laserDot(ctx, 20.4, 1.2, a);
      return;
    }
    case 2: {
      // удочка-дразнилка: гнётся под пёрышком
      const sw = Math.sin(a.time * 3) * 1.6;
      ctx.beginPath();
      ctx.moveTo(-5, -3);
      ctx.quadraticCurveTo(14, -4, 31, -12.5);
      tube(ctx, WOOD, 1.1);
      line(ctx, [31, -12.5, 32 + sw, -8], OUT, 0.35);
      // пёрышки
      ell(ctx, 33.8 + sw, -4.8, 1.3, 3.2, 0.55 + sw * 0.12);
      fs(ctx, '#5fd0c0');
      ell(ctx, 32 + sw, -4.6, 1.8, 3.9, sw * 0.12);
      fs(ctx, '#ff6fa8');
      line(ctx, [32 + sw, -8, 32 + sw * 1.1, -1.2], '#c04a80', 0.4);
      // корпус
      rrect(ctx, -7, -3.3, 28, 6.6, 3.3);
      fs(ctx, DARK);
      ctx.fillStyle = '#5d6476';
      ctx.fillRect(-4, -2.3, 22, 1);
      rrect(ctx, 19.5, -3.8, 6.5, 7.6, 1.6);
      fs(ctx, STEEL);
      rrect(ctx, 25.6, -2.7, 2, 5.4, 0.8);
      fs(ctx, STEEL_D);
      ell(ctx, 5, -3.4, 1.9, 1.1);
      fs(ctx, RED);
      // скотч держит удочку
      rrect(ctx, 8, -6.4, 2.8, 5.6, 0.4);
      fs(ctx, '#e8dcb0');
      laserDot(ctx, 28.4, 1.5, a);
      return;
    }
    default: {
      // хвост
      ctx.beginPath();
      ctx.moveTo(-7, 1.5);
      ctx.quadraticCurveTo(-15, 1.5, -12.5, -8);
      tube(ctx, '#d8dce6', 2.6);
      ell(ctx, -12.4, -8.6, 1.7, 1.7);
      fs(ctx, '#ff6fa8');
      // батарейный отсек снизу
      rrect(ctx, 7, 4, 10, 4.6, 1.2);
      fs(ctx, STEEL_D);
      // кошачьи уши
      poly(ctx, [13, -4, 16.5, -12.8, 21, -4]);
      fs(ctx, '#d8dce6');
      poly(ctx, [21, -4, 25.2, -12.6, 28.6, -4.5]);
      fs(ctx, '#d8dce6');
      poly(ctx, [15, -5, 16.6, -10, 19, -5, 23, -5, 25.2, -10, 26.8, -5]);
      ctx.fillStyle = '#ff8ab0';
      ctx.fill();
      // корпус-пушка
      rrect(ctx, -9, -5.5, 37, 11, 5.5);
      fs(ctx, '#d8dce6');
      ctx.fillStyle = '#ff5a8a';
      ctx.fillRect(-6, 1.4, 33, 2.2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-5, -3.8, 30, 1.2);
      ell(ctx, -3, -5.6, 2.6, 1.5);
      fs(ctx, RED);
      // оправа и горящая линза
      rrect(ctx, 27.2, -7, 6.5, 14, 2.2);
      fs(ctx, STEEL_D);
      const glow = 0.55 + 0.25 * Math.sin(a.time * 7) + 0.4 * a.heat;
      halo(ctx, 34, 0, 4.5, 7.5, RED, 0.25 * glow);
      ell(ctx, 33.6, 0, 2.5, 5.2);
      fs(ctx, '#d81f1f');
      halo(ctx, 34.1, -1.2, 1.2, 2.8, '#ffb0a8', glow);
      laserDot(ctx, 37, 2, a);
      return;
    }
  }
}

// ——— 2. Рельсотрон из трамвая ———

/** Кусок рельса двутавром: головка с накатанной полосой, шейка, подошва; y — верх головки, высота 5.8. */
function railBar(ctx: Ctx, x0: number, x1: number, y: number): void {
  const w = x1 - x0;
  poly(ctx, [
    x0, y, x1, y, x1, y + 2.5, x1 - 0.9, y + 2.5, x1 - 0.9, y + 4, x1 + 0.6, y + 4,
    x1 + 0.6, y + 5.8, x0 - 0.6, y + 5.8, x0 - 0.6, y + 4, x0 + 0.9, y + 4, x0 + 0.9, y + 2.5, x0, y + 2.5,
  ]);
  fs(ctx, '#7d6a60');
  ctx.fillStyle = '#54453e';
  ctx.fillRect(x0 + 0.9, y + 2.5, w - 1.8, 1.5);
  ctx.fillStyle = '#a0582a';
  ctx.fillRect(x0 + w * 0.3, y + 1.5, w * 0.12, 1);
  ctx.fillRect(x0 + w * 0.62, y + 4.3, w * 0.1, 1);
  ctx.fillStyle = '#eef1f6';
  ctx.fillRect(x0 + 0.4, y + 0.35, w - 0.8, 0.9);
  // болтовые отверстия у торца
  ctx.beginPath();
  ctx.arc(x1 - 2.4, y + 3.25, 0.5, 0, TAU);
  ctx.moveTo(x1 - 4.1, y + 3.25);
  ctx.arc(x1 - 4.6, y + 3.25, 0.5, 0, TAU);
  ctx.fillStyle = OUT;
  ctx.fill();
}

/** Медная катушка поперёк рельса: тёмные витки; glow 0–1 — витки светятся. */
function coil(ctx: Ctx, x: number, y: number, w: number, h: number, glow: number): void {
  rrect(ctx, x, y, w, h, 1.2);
  fs(ctx, '#d9822b');
  if (glow > 0) halo(ctx, x + w / 2, y + h / 2, w * 0.9, h * 0.6, '#9ad0ff', glow * 0.5);
  ctx.beginPath();
  for (let i = 1; i < 4; i++) {
    const xx = x + (w * i) / 4;
    ctx.moveTo(xx, y + 0.9);
    ctx.lineTo(xx, y + h - 0.9);
  }
  strokeAs(ctx, glow > 0.5 ? '#e8f6ff' : '#9a5218', 0.55);
}

/** Трамвайный звонок: латунный купол на ножке, x — центр, y — низ. */
function bell(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, Math.PI, 0);
  ctx.closePath();
  fs(ctx, BRASS);
  ell(ctx, x, y - r - 0.6, r * 0.32, r * 0.32);
  fs(ctx, BRASS);
  ctx.fillStyle = '#fff3a0';
  ctx.fillRect(x - r * 0.55, y - r * 0.7, r * 0.3, r * 0.45);
}

/** Красный фонарь: корпус, стекло, ручка; светится по времени. */
function lantern(ctx: Ctx, x: number, y: number, t: number): void {
  const g = 0.6 + 0.4 * Math.sin(t * 4);
  ctx.beginPath();
  ctx.arc(x, y - 2.8, 1.6, Math.PI, 0);
  strokeAs(ctx, DARK, 0.6);
  rrect(ctx, x - 2.3, y - 2.8, 4.6, 5.6, 1.1);
  fs(ctx, DARK);
  halo(ctx, x, y, 4, 4, RED, 0.25 * g);
  ell(ctx, x, y, 1.6, 1.9);
  ctx.fillStyle = RED;
  ctx.fill();
  ell(ctx, x - 0.4, y - 0.6, 0.6, 0.7);
  ctx.fillStyle = `rgba(255,220,200,${g})`;
  ctx.fill();
}

function drawRail(ctx: Ctx, a: ArtArgs): void {
  switch (a.tier) {
    case 0: {
      // палка
      rrect(ctx, -13, 0.6, 29, 3, 1.5);
      fs(ctx, '#b07a45');
      railBar(ctx, -1, 26, -5.4);
      // проволочные скрутки
      line(ctx, [5, -6.2, 6.2, 4.2, 7.4, -6.2, 8.6, 4.2], '#e2e6ee', 0.6);
      line(ctx, [12.5, -6.2, 13.7, 4.2, 14.9, -6.2, 16.1, 4.2], '#e2e6ee', 0.6);
      // одна катушка и провод с вилкой, воткнутой в никуда
      const sw = Math.sin(a.time * 2.5) * 0.8;
      ctx.beginPath();
      ctx.moveTo(22.5, 2);
      ctx.quadraticCurveTo(23, 8.5, 17 + sw, 8.5);
      tube(ctx, DARK, 0.7);
      coil(ctx, 19.8, -7.4, 5, 9.4, 0);
      rrect(ctx, 13.6 + sw, 7.2, 3.6, 2.6, 0.8);
      fs(ctx, DARK);
      ctx.fillStyle = STEEL;
      ctx.fillRect(12 + sw, 7.6, 1.7, 0.6);
      ctx.fillRect(12 + sw, 8.8, 1.7, 0.6);
      return;
    }
    case 1: {
      // армейская рама с рукоятью
      rrect(ctx, -2.5, 2, 5, 8, 1.5);
      fs(ctx, '#4a5a44');
      rrect(ctx, -12, 0.3, 31, 3.6, 1.2);
      fs(ctx, '#5f7a5a');
      railBar(ctx, -5, 29, -5.6);
      // провод от катушек
      ctx.beginPath();
      ctx.moveTo(16, 2);
      ctx.quadraticCurveTo(11, 8, 4, 4.5);
      tube(ctx, DARK, 0.6);
      coil(ctx, 14.5, -7.6, 4.4, 9.6, 0);
      coil(ctx, 23.4, -7.6, 4.4, 9.6, 0);
      bell(ctx, 5, -5.6, 2.8);
      return;
    }
    case 2: {
      // красная трамвайная рама с кремовой полосой
      rrect(ctx, -2.5, 2.4, 5, 8, 1.5);
      fs(ctx, '#8a2a24');
      rrect(ctx, -13, 0.3, 34, 4, 1.4);
      fs(ctx, '#c8423a');
      ctx.fillStyle = '#f4e4b8';
      ctx.fillRect(-11, 1.5, 30, 1.2);
      // фонарь сзади на кронштейне
      line(ctx, [-9, 0.5, -9, -6], DARK, 0.9);
      lantern(ctx, -9, -8.4, a.time);
      railBar(ctx, -6, 32, -5.8);
      const g = 0.25 + 0.15 * Math.sin(a.time * 5);
      coil(ctx, 12.6, -7.8, 4.4, 9.8, g);
      coil(ctx, 19.2, -7.8, 4.4, 9.8, g);
      coil(ctx, 25.8, -7.8, 4.4, 9.8, g);
      bell(ctx, 4, -5.8, 2.8);
      return;
    }
    default: {
      // рукоять и рама
      rrect(ctx, -2.5, 5, 5, 7.5, 1.5);
      fs(ctx, '#8a2a24');
      rrect(ctx, -13, 3.6, 36, 3.6, 1.2);
      fs(ctx, '#c8423a');
      railBar(ctx, -8, 37, -2.2);
      // катушки: бегущая волна свечения к дулу
      for (let i = 0; i < 3; i++) {
        const g = 0.5 + 0.5 * Math.sin(a.time * 8 - i * 1.3) + a.heat * 0.5;
        coil(ctx, 20.5 + i * 5.6, -5, 4.2, 10, Math.min(1, g));
      }
      // мини-трамвай (сдвинут вперёд, чтобы не закрывать бобру морду): колёса, кузов, окна, крыша
      ctx.save();
      ctx.translate(3.5, 0);
      ell(ctx, -1, -2.6, 1.8, 1.8);
      fs(ctx, DARK);
      ell(ctx, 10, -2.6, 1.8, 1.8);
      fs(ctx, DARK);
      rrect(ctx, -5, -10, 20, 7.8, 2);
      fs(ctx, '#f4e4b8');
      ctx.fillStyle = '#d94a3a';
      ctx.fillRect(-4.4, -5.6, 18.8, 2.8);
      ctx.fillStyle = '#8fd0ff';
      ctx.fillRect(-3.6, -8.8, 3.6, 2.6);
      ctx.fillRect(1.2, -8.8, 3.6, 2.6);
      ctx.fillRect(6, -8.8, 3.6, 2.6);
      ctx.fillRect(10.8, -8.8, 3.2, 2.6);
      rrect(ctx, -3.6, -11.2, 17, 1.6, 0.8);
      fs(ctx, '#8a93a6');
      // пантограф и искры с него при выстреле
      line(ctx, [1.5, -11.2, 5, -14.6, 8.5, -11.2], DARK, 0.7);
      line(ctx, [3, -15, 7, -15], DARK, 1.1);
      if (a.heat > 0.05) {
        ctx.beginPath();
        sparkle(ctx, 5 + Math.sin(a.time * 40) * 1.5, -15.6, 1.4 + a.heat);
        sparkle(ctx, 7.5, -14 + Math.cos(a.time * 33), 1 + a.heat * 0.6);
        ctx.fillStyle = '#fff3a0';
        ctx.fill();
        ctx.stroke();
      }
      // фонарь сзади, фара и звонок спереди
      halo(ctx, -5, -4.2, 2.6, 2.6, RED, 0.3 + 0.2 * Math.sin(a.time * 4));
      ell(ctx, -4.9, -4.2, 1, 1.2);
      ctx.fillStyle = RED;
      ctx.fill();
      ell(ctx, 15, -4.2, 0.9, 1.2);
      ctx.fillStyle = '#fff3a0';
      ctx.fill();
      bell(ctx, 12, -11.2, 1.8);
      ctx.restore();
      return;
    }
  }
}

// ——— 3. Карманная чёрная дыра ———

/** Половина аккреционного диска: контур, фиолетовая лента, бегущие оранжевые штрихи. */
function diskHalf(ctx: Ctx, x: number, y: number, rx: number, ry: number, tilt: number, a0: number, w: number, t: number): void {
  const lw = ctx.lineWidth;
  const ss = ctx.strokeStyle;
  const cap = ctx.lineCap;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, tilt, a0, a0 + Math.PI);
  ctx.lineWidth = w + lw;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.lineWidth = w;
  ctx.strokeStyle = '#9a4af0';
  ctx.stroke();
  ctx.setLineDash(DASH_RING);
  ctx.lineDashOffset = -t * 9;
  ctx.lineWidth = w * 0.5;
  ctx.strokeStyle = '#ffa040';
  ctx.stroke();
  ctx.setLineDash(NO_DASH);
  ctx.lineDashOffset = 0;
  ctx.lineCap = cap;
  ctx.lineWidth = lw;
  ctx.strokeStyle = ss;
}

/** Чёрная дыра: задняя половина диска, чёрный шар с фиолетовой каймой, передняя половина. */
function blackHole(ctx: Ctx, x: number, y: number, r: number, t: number, tilt: number): void {
  const rx = r * 1.75;
  const ry = r * 0.5;
  const w = Math.max(0.9, r * 0.4);
  diskHalf(ctx, x, y, rx, ry, tilt, Math.PI, w, t);
  ell(ctx, x, y, r, r);
  fs(ctx, '#120818');
  ell(ctx, x, y, r * 0.78, r * 0.78);
  strokeAs(ctx, '#7a3ad0', Math.max(0.4, r * 0.12));
  diskHalf(ctx, x, y, rx, ry, tilt, 0, w, t);
}

/** Носок: белый, с полосками на резинке и дыркой на пальце. */
function sock(ctx: Ctx, x: number, y: number, rot: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(1.3, 1.3);
  ctx.lineWidth /= 1.3;
  poly(ctx, [-1.7, -5, 1.7, -5, 1.7, 0.4, 4.6, 0.6, 5.4, 2.2, 4.6, 3.8, -0.6, 3.8, -1.7, 2.6]);
  fs(ctx, '#f4f4f4');
  ctx.fillStyle = '#e0403a';
  ctx.fillRect(-1.7, -4.3, 3.4, 1);
  ctx.fillRect(3.6, 0.9, 1.4, 2.6);
  ctx.fillStyle = '#3a6fd0';
  ctx.fillRect(-1.7, -2.7, 3.4, 1);
  ell(ctx, 4.2, 2.2, 0.6, 0.6);
  ctx.fillStyle = OUT;
  ctx.fill();
  ctx.restore();
}

function drawHole(ctx: Ctx, a: ArtArgs): void {
  switch (a.tier) {
    case 0: {
      // сама дырочка выглядывает из ящичка, вокруг фиолетовые искорки
      const wob = Math.sin(a.time * 3);
      blackHole(ctx, 12.6, -3.4, 2.2, a.time, -0.2);
      ctx.beginPath();
      sparkle(ctx, 10.6 + wob * 0.5, -7.6, 1);
      sparkle(ctx, 15 - wob * 0.5, -8.6, 0.8);
      ctx.fillStyle = '#d08aff';
      ctx.fill();
      // выдвинутый ящичек
      rrect(ctx, 9, -3, 7, 6.4, 0.6);
      fs(ctx, '#ecd8a4');
      // коробок: этикетка со звездой и тёрка снизу
      rrect(ctx, -3, -3.8, 14, 7.6, 0.8);
      fs(ctx, '#d9a05a');
      ctx.fillStyle = '#6b4426';
      ctx.fillRect(-2.4, 2.4, 12.8, 1);
      rrect(ctx, 3, -2.7, 5.6, 4.6, 0.5);
      ctx.fillStyle = '#c0392b';
      ctx.fill();
      ctx.beginPath();
      star5(ctx, 5.8, -0.4, 1.6);
      ctx.fillStyle = '#ffd23f';
      ctx.fill();
      // темнота сочится из щели по краю коробка и капает
      const dp = (a.time * 0.8) % 1;
      ctx.beginPath();
      ctx.moveTo(9.2, -4.1);
      ctx.lineTo(11.4, -4.1);
      ctx.lineTo(11.4, 3);
      ctx.quadraticCurveTo(11.6, 7.2, 10.6, 7.2);
      ctx.quadraticCurveTo(9.8, 7, 10.1, 4.6);
      ctx.quadraticCurveTo(9.7, 5.6, 9.3, 4.8);
      ctx.closePath();
      fs(ctx, '#1a0b24');
      ctx.fillStyle = '#7a3ad0';
      ctx.fillRect(10.5, -2.6, 0.5, 4.4);
      ell(ctx, 10.7, 8.4 + dp * 4.5, 0.7, 0.9 + dp * 0.4);
      ctx.fillStyle = '#1a0b24';
      ctx.fill();
      return;
    }
    case 1: {
      // банка из-под варенья: стекло, остатки варенья, дыра внутри
      rrect(ctx, -4, -7, 18, 14, 4.5);
      const ga = ctx.globalAlpha;
      ctx.globalAlpha = ga * 0.45;
      ctx.fillStyle = '#bfe6f0';
      ctx.fill();
      ctx.globalAlpha = ga;
      ctx.stroke();
      rrect(ctx, -2.4, 3.4, 14.4, 2.6, 1.3);
      ctx.fillStyle = '#c0283a';
      ctx.fill();
      blackHole(ctx, 5, -0.6, 3.4, a.time, -0.25);
      // горлышко с резьбой
      rrect(ctx, 13.4, -5, 3, 10, 0.8);
      ctx.globalAlpha = ga * 0.45;
      ctx.fillStyle = '#bfe6f0';
      ctx.fill();
      ctx.globalAlpha = ga;
      ctx.stroke();
      rrect(ctx, 16, -5.8, 2.6, 11.6, 1);
      ctx.globalAlpha = ga * 0.6;
      ctx.fill();
      ctx.globalAlpha = ga;
      ctx.stroke();
      // блик стекла
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.fillRect(-1, -5.8, 9, 1);
      // крышка в горошек на цепочке
      const sw = Math.sin(a.time * 2.4) * 1.2;
      ctx.beginPath();
      ctx.moveTo(17.3, 5.8);
      ctx.lineTo(18.3 + sw, 9.6);
      ctx.setLineDash(DASH_CHAIN);
      strokeAs(ctx, '#8a93a6', 0.7);
      ctx.setLineDash(NO_DASH);
      ell(ctx, 18.5 + sw, 11, 3.6, 1.7, sw * 0.08);
      fs(ctx, '#d94a3a');
      ctx.beginPath();
      ctx.arc(17.2 + sw, 10.8, 0.4, 0, TAU);
      ctx.moveTo(19.9 + sw, 11.2);
      ctx.arc(19.5 + sw, 11.2, 0.4, 0, TAU);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      return;
    }
    case 2: {
      // корпус установки удержания
      rrect(ctx, -10, -4.2, 18, 8.4, 2.2);
      fs(ctx, STEEL_D);
      ctx.fillStyle = '#8a93a6';
      ctx.fillRect(-8, -3, 14, 1);
      // нервный манометр
      ell(ctx, -5.5, -5.2, 2.6, 2.6);
      fs(ctx, '#f4f0e0');
      const n = -0.5 + 0.3 * Math.sin(a.time * 17);
      line(ctx, [-5.5, -5.2, -5.5 + Math.cos(n) * 2, -5.2 + Math.sin(n) * 2], '#d93a3a', 0.5);
      // зажимы-струбцины сверху и снизу
      poly(ctx, [6, -3.5, 11, -9, 25, -9, 25, -6.6, 13, -6.6, 9, -2]);
      fs(ctx, '#8a93a6');
      poly(ctx, [6, 3.5, 11, 9, 25, 9, 25, 6.6, 13, 6.6, 9, 2]);
      fs(ctx, '#8a93a6');
      line(ctx, [21, -9, 21, -11.6], DARK, 0.8);
      line(ctx, [18.8, -11.8, 23.2, -11.8], DARK, 1);
      line(ctx, [21, 9, 21, 11.6], DARK, 0.8);
      line(ctx, [18.8, 11.8, 23.2, 11.8], DARK, 1);
      // поле удержания и дыра
      halo(ctx, 21, 0, 7.5, 6.4, '#c06aff', 0.2 + 0.08 * Math.sin(a.time * 6));
      blackHole(ctx, 21, 0, 4, a.time, -0.2);
      rrect(ctx, 18, -6.6, 6, 2, 0.8);
      fs(ctx, DARK);
      rrect(ctx, 18, 4.6, 6, 2, 0.8);
      fs(ctx, DARK);
      // фиолетовые излучатели на концах
      ell(ctx, 25, -7.8, 1, 1);
      ctx.fillStyle = '#e0a0ff';
      ctx.fill();
      ell(ctx, 25, 7.8, 1, 1);
      ctx.fill();
      return;
    }
    default: {
      const jx = Math.sin(a.time * 31) * 0.35;
      const jy = Math.cos(a.time * 27) * 0.3;
      // корпус с мигалкой тревоги
      rrect(ctx, -11, -4.5, 21, 9, 2.5);
      fs(ctx, '#4a3a5a');
      ctx.fillStyle = '#ffd23f';
      ctx.fillRect(-9, 1.6, 17, 1.4);
      const blink = Math.sin(a.time * 10) > 0 ? 1 : 0.3;
      halo(ctx, -7.5, -7, 3.5, 3.5, RED, 0.35 * blink);
      ctx.beginPath();
      ctx.arc(-7.5, -5.6, 2, Math.PI, 0);
      ctx.closePath();
      fs(ctx, blink > 0.5 ? '#ff6a5a' : '#a02020');
      // клетка: верх и низ
      rrect(ctx, 8, -2, 4, 4, 1);
      fs(ctx, STEEL_D);
      rrect(ctx, 11, -12.4, 24, 2.4, 1.2);
      fs(ctx, '#8a93a6');
      rrect(ctx, 11, 10, 24, 2.4, 1.2);
      fs(ctx, '#8a93a6');
      // носок на орбите: сзади дыры, когда уходит назад
      const th = a.time * 2.3;
      const sx = 24 + 11 * Math.cos(th);
      const sy = 9 * Math.sin(th) - 1.5 * Math.cos(th);
      if (Math.sin(th) < 0) sock(ctx, sx, sy, th * 1.6);
      blackHole(ctx, 23 + jx, jy, 6.4, a.time * 1.4, -0.22);
      // прутья: крайние целы, средние выгнуты, один сломан
      ctx.beginPath();
      ctx.moveTo(12.5, -10);
      ctx.lineTo(12.5, 10);
      ctx.moveTo(18, -10);
      ctx.quadraticCurveTo(12.5, 0, 18, 10);
      ctx.moveTo(28, -10);
      ctx.quadraticCurveTo(33.5, 0, 28, 10);
      ctx.moveTo(33.5, -10);
      ctx.lineTo(33.5, 10);
      ctx.moveTo(23, -10);
      ctx.lineTo(25.5, -7.2);
      ctx.moveTo(23, 10);
      ctx.lineTo(20.8, 7.6);
      tube(ctx, STEEL, 0.9);
      if (Math.sin(th) >= 0) sock(ctx, sx, sy, th * 1.6);
      return;
    }
  }
}

// ——— 4. Ядрёна шишка ———

/** Путь шишки носом вперёд (+x): толстая у черешка, к носу сужается. */
function conePath(ctx: Ctx, x: number, y: number, rx: number, ry: number): void {
  ctx.beginPath();
  ctx.moveTo(x + rx, y);
  ctx.bezierCurveTo(x + rx * 0.55, y - ry * 0.95, x - rx * 1.05, y - ry * 1.4, x - rx, y);
  ctx.bezierCurveTo(x - rx * 1.05, y + ry * 1.4, x + rx * 0.55, y + ry * 0.95, x + rx, y);
}

/** Шишка-боеголовка: ореол, черешок, бурое тело, щели между чешуйками светятся цветом seam. */
function pineCone(ctx: Ctx, x: number, y: number, rx: number, ry: number, seam: string, glow: number): void {
  if (glow > 0) halo(ctx, x, y, rx * 1.4, ry * 1.6, '#b7ff4a', glow);
  rrect(ctx, x - rx - 1.8, y - 0.8, 2.6, 1.6, 0.6);
  fs(ctx, '#6b4426');
  conePath(ctx, x, y, rx, ry);
  ctx.fillStyle = '#8a5a30';
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  const step = ry * 0.9;
  for (let i = -3; i <= 3; i++) {
    const cx = x + i * step;
    ctx.moveTo(cx - ry * 1.4, y - ry * 1.4);
    ctx.lineTo(cx + ry * 1.4, y + ry * 1.4);
    ctx.moveTo(cx - ry * 1.4, y + ry * 1.4);
    ctx.lineTo(cx + ry * 1.4, y - ry * 1.4);
  }
  strokeAs(ctx, seam, Math.max(0.55, ry * 0.17));
  ctx.restore();
  conePath(ctx, x, y, rx, ry);
  ctx.stroke();
}

/** Знак радиации: жёлтый круг, три чёрных лепестка вокруг точки. */
function trefoil(ctx: Ctx, x: number, y: number, r: number): void {
  ell(ctx, x, y, r, r);
  fs(ctx, '#ffd23f');
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const c = (-5 * Math.PI) / 6 + (i * TAU) / 3;
    const a0 = c - Math.PI / 6;
    const a1 = c + Math.PI / 6;
    ctx.moveTo(x + Math.cos(a0) * r * 0.82, y + Math.sin(a0) * r * 0.82);
    ctx.arc(x, y, r * 0.82, a0, a1);
    ctx.arc(x, y, r * 0.32, a1, a0, true);
    ctx.closePath();
  }
  ctx.moveTo(x + r * 0.18, y);
  ctx.arc(x, y, r * 0.18, 0, TAU);
  ctx.fillStyle = '#1a1a1a';
  ctx.fill();
}

function drawNuke(ctx: Ctx, a: ArtArgs): void {
  switch (a.tier) {
    case 0: {
      // палка, фитиль с искрой
      rrect(ctx, -13, -1.3, 26, 2.6, 1.3);
      fs(ctx, WOOD);
      ctx.beginPath();
      ctx.moveTo(12.5, -2.5);
      ctx.quadraticCurveTo(10.5, -8.5, 6, -9);
      tube(ctx, '#e8d9a8', 0.6);
      const fl = 0.5 + 0.5 * Math.sin(a.time * 23);
      ctx.beginPath();
      sparkle(ctx, 6, -9, 1.6 + fl * 0.9);
      ctx.fillStyle = '#ffd23f';
      ctx.fill();
      ell(ctx, 6, -9, 0.6, 0.6);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      // шишка на скотче
      pineCone(ctx, 18.5, -0.3, 6.5, 4.4, '#7a9a3a', 0.12);
      poly(ctx, [11, -4.4, 13.2, -5.2, 16.2, 3.6, 14, 4.4]);
      fs(ctx, '#b8bcc6');
      trefoil(ctx, 22, -0.3, 1.8);
      return;
    }
    case 1: {
      // картонный тубус, из него торчит шишка
      rrect(ctx, -2.5, 2.5, 5, 7, 1.5);
      fs(ctx, '#6b4426');
      pineCone(ctx, 20, 0, 7.5, 4.8, '#9ae05a', 0.2 + 0.06 * Math.sin(a.time * 4) + 0.3 * a.heat);
      trefoil(ctx, 23.6, 0, 2.2);
      rrect(ctx, -11, -4.2, 25, 8.4, 1);
      fs(ctx, '#c89a5a');
      line(ctx, [-6, -4, -3, 4], '#a07440', 0.5);
      line(ctx, [2, -4, 5, 4], '#a07440', 0.5);
      line(ctx, [10, -4, 13, 4], '#a07440', 0.5);
      rrect(ctx, 12.4, -4.8, 2.6, 9.6, 0.8);
      fs(ctx, '#a07440');
      return;
    }
    case 2: {
      // пусковая труба: раструб, прицел, шишка с ореолом
      poly(ctx, [-14, -6.5, -9.5, -4, -9.5, 4, -14, 6.5]);
      fs(ctx, DARK);
      rrect(ctx, -2.5, 3, 5, 7.5, 1.5);
      fs(ctx, '#3d4a28');
      pineCone(ctx, 25, 0, 8.5, 5.6, '#b7ff4a', 0.28 + 0.08 * Math.sin(a.time * 4) + 0.3 * a.heat);
      trefoil(ctx, 28.4, 0, 2.6);
      rrect(ctx, -10, -5, 27, 10, 1.6);
      fs(ctx, '#5a6b3a');
      ctx.fillStyle = '#46552c';
      ctx.fillRect(-5, -4.2, 2, 8.4);
      ctx.fillRect(8, -4.2, 2, 8.4);
      rrect(ctx, 15.5, -5.8, 3, 11.6, 1);
      fs(ctx, '#46552c');
      rrect(ctx, 1, -9, 7, 3.2, 1.2);
      fs(ctx, DARK);
      ell(ctx, 8, -7.4, 0.8, 1.3);
      ctx.fillStyle = '#9fe0ff';
      ctx.fill();
      return;
    }
    default: {
      const pulse = 0.5 + 0.5 * Math.sin(a.time * 5);
      // раструб, рукояти
      poly(ctx, [-14, -9, -10, -6, -10, 6, -14, 9]);
      fs(ctx, DARK);
      rrect(ctx, -2.5, 4.5, 5, 8, 1.5);
      fs(ctx, DARK);
      rrect(ctx, 11, 5, 4, 6.5, 1.5);
      fs(ctx, DARK);
      // пульсирующая шишка
      const s = 1 + 0.05 * pulse;
      pineCone(ctx, 29, 0, 10 * s, 6.6 * s, pulse > 0.5 ? '#eaffb0' : '#b7ff4a', 0.3 + 0.25 * pulse + 0.3 * a.heat);
      trefoil(ctx, 32.4, 0, 3 * s);
      // труба в полосах опасности
      rrect(ctx, -11, -6.5, 33, 13, 2);
      ctx.fillStyle = '#ffd23f';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const x0 = -18 + i * 7.5;
        ctx.moveTo(x0, 7);
        ctx.lineTo(x0 + 3.4, 7);
        ctx.lineTo(x0 + 9.4, -7);
        ctx.lineTo(x0 + 6, -7);
        ctx.closePath();
      }
      ctx.fillStyle = '#2a2a2a';
      ctx.fill();
      ctx.restore();
      rrect(ctx, -11, -6.5, 33, 13, 2);
      ctx.stroke();
      rrect(ctx, 20, -7.6, 3.4, 15.2, 1.2);
      fs(ctx, DARK);
      // большой прицел и мигалка
      rrect(ctx, 0, -12, 10, 4, 1.5);
      fs(ctx, DARK);
      ell(ctx, 10, -10, 1, 1.7);
      ctx.fillStyle = '#b7ff4a';
      ctx.fill();
      ell(ctx, -6, -7.6, 1.4, 1.4);
      fs(ctx, Math.sin(a.time * 8) > 0 ? RED : '#7a1a1a');
      return;
    }
  }
}

// ——— 5. Луна-грызун (пульт управления личной луной) ———

/** Голограмма зубастой луны: шар крутится (кратеры уплывают за край), зубы всегда смотрят на бобра. */
function moonHolo(ctx: Ctx, x: number, y: number, r: number, t: number): void {
  const flick = 0.75 + 0.25 * Math.sin(t * 37);
  const ga = ctx.globalAlpha;
  ctx.globalAlpha = ga * 0.85 * flick;
  ell(ctx, x, y, r, r);
  ctx.fillStyle = '#c4f2ff';
  ctx.fill();
  strokeAs(ctx, '#0a8aa0', 0.9);
  // кратеры на вращающейся поверхности
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const ph = t * 1.6 + i * 2.1;
    const c = Math.cos(ph);
    if (c < 0.15) continue;
    const cr = r * (0.3 - i * 0.06);
    const cy = y + r * (-0.35 + i * 0.3);
    ctx.moveTo(x + Math.sin(ph) * r * 0.62 + cr * c, cy);
    ctx.ellipse(x + Math.sin(ph) * r * 0.62, cy, cr * c, cr, 0, 0, TAU);
  }
  ctx.fillStyle = '#6ab8e8';
  ctx.fill();
  // полоски развёртки
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillRect(x - r * 0.8, y - r * 0.15, r * 1.6, 0.35);
  ctx.fillRect(x - r * 0.6, y + r * 0.55, r * 1.2, 0.35);
  // ухмылка и два бобриных зуба, торчат за край
  ctx.beginPath();
  ctx.arc(x, y + r * 0.1, r * 0.5, Math.PI * 0.2, Math.PI * 0.8);
  strokeAs(ctx, '#1a7a8a', 0.5);
  rrect(ctx, x - r * 0.38, y + r * 0.56, r * 0.36, r * 0.7, 0.3);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  strokeAs(ctx, '#1a7a8a', 0.5);
  rrect(ctx, x + r * 0.02, y + r * 0.56, r * 0.36, r * 0.7, 0.3);
  ctx.fill();
  strokeAs(ctx, '#1a7a8a', 0.5);
  ctx.globalAlpha = ga;
}

function drawMoon(ctx: Ctx, a: ArtArgs): void {
  const press = a.heat > 0.3;
  switch (a.tier) {
    case 0: {
      // антенна из проволоки с шариком фольги
      ctx.beginPath();
      ctx.moveTo(6, -3);
      ctx.lineTo(8, -8.5);
      ctx.lineTo(4, -10);
      ctx.lineTo(7, -12.4);
      tube(ctx, STEEL, 0.6);
      ell(ctx, 7.2, -12.6, 1.6, 1.4);
      fs(ctx, '#e2e6ee');
      // длинный старый пульт, антенна на синей изоленте
      rrect(ctx, -7, -3.4, 32.4, 6.8, 2.4);
      fs(ctx, '#3a3d48');
      rrect(ctx, 4.6, -4.4, 3, 2.2, 0.4);
      fs(ctx, '#3a6fd0');
      ctx.fillStyle = '#8a93a6';
      ctx.fillRect(20.4, -2.2, 1.2, 1.2);
      ctx.fillRect(20.4, 1, 1.2, 1.2);
      ctx.fillRect(22.6, -2.2, 1.2, 1.2);
      ctx.fillRect(22.6, 1, 1.2, 1.2);
      // одна большая красная кнопка
      ell(ctx, 14.8, 0, press ? 2.2 : 2.6, press ? 2.2 : 2.6);
      fs(ctx, press ? '#b82020' : RED);
      ell(ctx, 14, -0.9, 0.8, 0.6);
      ctx.fillStyle = '#ffb0a8';
      ctx.fill();
      rrect(ctx, 25, -1.6, 1.6, 3.2, 0.6);
      ctx.fillStyle = '#7a1a1a';
      ctx.fill();
      return;
    }
    case 1: {
      // телескопическая антенна
      ctx.beginPath();
      ctx.moveTo(23, -4.5);
      ctx.lineTo(27.5, -12.5);
      tube(ctx, STEEL, 0.9);
      ell(ctx, 27.5, -12.5, 1, 1);
      fs(ctx, STEEL);
      // коробка
      rrect(ctx, -8, -4.6, 35, 9.2, 1.4);
      fs(ctx, '#d8c8a0');
      ctx.fillStyle = '#b8a880';
      ctx.fillRect(-7, 2.2, 33, 1.4);
      // джойстик качается
      const tl = Math.sin(a.time * 2.2) * 0.35 + a.heat * 0.4;
      const ex = 6.5 + Math.sin(tl) * 5;
      const ey = -5.5 - Math.cos(tl) * 5;
      ctx.beginPath();
      ctx.moveTo(6.5, -5.5);
      ctx.lineTo(ex, ey);
      tube(ctx, DARK, 0.9);
      rrect(ctx, 3.5, -6, 6, 1.8, 0.8);
      fs(ctx, DARK);
      ell(ctx, ex, ey, 1.9, 1.9);
      fs(ctx, RED);
      // кнопки
      ell(ctx, 15, -1.4, 1.5, 1.5);
      fs(ctx, '#ffd23f');
      ell(ctx, 17.4, 1.4, 1.3, 1.3);
      fs(ctx, '#5ac06a');
      rrect(ctx, 27, -1.8, 1.8, 3.6, 0.7);
      ctx.fillStyle = '#7a1a1a';
      ctx.fill();
      return;
    }
    case 2: {
      // тарелка-радар на стойке, качается
      const scan = Math.sin(a.time * 1.5) * 0.35;
      ctx.beginPath();
      ctx.moveTo(9, -4.6);
      ctx.lineTo(9, -8);
      tube(ctx, DARK, 0.9);
      ctx.save();
      ctx.translate(9, -8.6);
      ctx.rotate(scan);
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.2, 2.2, 0, 0, Math.PI);
      ctx.closePath();
      fs(ctx, '#e2e6ee');
      line(ctx, [0, 0, 0, -3], DARK, 0.6);
      ell(ctx, 0, -3.2, 0.8, 0.8);
      fs(ctx, RED);
      ctx.restore();
      // корпус
      rrect(ctx, -9, -4.6, 39, 9.2, 2.2);
      fs(ctx, '#4a5a7a');
      // экран радара с бегущим лучом
      rrect(ctx, 14.5, -3, 6.4, 6, 1.2);
      fs(ctx, '#123a2a');
      const sa = a.time * 4;
      line(ctx, [17.7, 0, 17.7 + Math.cos(sa) * 2.4, Math.sin(sa) * 2.4], '#7affc0', 0.5);
      ell(ctx, 19, -1.2, 0.5, 0.5);
      ctx.fillStyle = '#7affc0';
      ctx.fill();
      // красная кнопка куполом
      ell(ctx, 4.5, -4.6, press ? 1.8 : 2.2, press ? 0.9 : 1.4);
      fs(ctx, RED);
      rrect(ctx, 29.6, -1.8, 1.6, 3.6, 0.6);
      ctx.fillStyle = '#7a1a1a';
      ctx.fill();
      return;
    }
    default: {
      // джойстик
      const tl = Math.sin(a.time * 2.2) * 0.3;
      const jx = 8 + Math.sin(tl) * 4.5;
      const jy = -5 - Math.cos(tl) * 4.5;
      ctx.beginPath();
      ctx.moveTo(8, -5);
      ctx.lineTo(jx, jy);
      tube(ctx, DARK, 0.9);
      ell(ctx, jx, jy, 1.6, 1.6);
      fs(ctx, '#ffd23f');
      // откинутая жёлтая крышка над красной кнопкой
      rrect(ctx, -9.6, -11, 6.4, 6.4, 1);
      fs(ctx, '#ffd23f');
      ctx.fillStyle = '#2a2a2a';
      ctx.fillRect(-8.6, -9.6, 4.4, 1.2);
      ctx.fillRect(-8.6, -7.4, 4.4, 1.2);
      // тарелка, луч и голограмма зубастой луны
      ctx.beginPath();
      ctx.moveTo(19, -5);
      ctx.lineTo(19, -7);
      tube(ctx, DARK, 1);
      ctx.beginPath();
      ctx.ellipse(19, -7.6, 4.6, 2.2, 0, 0, Math.PI);
      ctx.closePath();
      fs(ctx, '#e2e6ee');
      poly(ctx, [19, -7.8, 14.6, -11.6, 23.4, -11.6]);
      ctx.fillStyle = 'rgba(122,240,255,0.35)';
      ctx.fill();
      moonHolo(ctx, 19, -11.6, 4.4, a.time);
      // консоль
      rrect(ctx, -11, -5, 44, 10, 2.5);
      fs(ctx, '#2e3550');
      const st = 0.5 + 0.5 * Math.sin(a.time * 6);
      ctx.fillStyle = `rgba(122,240,255,${0.5 + 0.5 * st})`;
      ctx.fillRect(-9, 2.2, 39, 1);
      // мигающие лампочки
      const ph = Math.floor(a.time * 4) % 3;
      ell(ctx, 16.6, -1.4, 1.1, 1.1);
      fs(ctx, ph === 0 ? '#7affc0' : '#2a6a5a');
      ell(ctx, 19.6, -1.4, 1.1, 1.1);
      fs(ctx, ph === 1 ? '#ffd23f' : '#6a5a2a');
      ell(ctx, 22.6, -1.4, 1.1, 1.1);
      fs(ctx, ph === 2 ? RED : '#6a2a2a');
      // большая красная кнопка
      ell(ctx, -6.4, -5, press ? 2.2 : 2.8, press ? 1 : 1.7);
      fs(ctx, RED);
      // глазок-излучатель
      rrect(ctx, 32.4, -2.4, 2, 4.8, 0.8);
      fs(ctx, '#7af0ff');
      return;
    }
  }
}

// ——— 6. Ластик вселенных ———

function drawEraser(ctx: Ctx, a: ArtArgs): void {
  switch (a.tier) {
    case 0: {
      // синий хвостик ластика, сверху следы бобриных зубов
      ctx.beginPath();
      ctx.moveTo(-8.6, -3.6);
      ctx.arc(-7.6, -3.6, 1.1, Math.PI, 0, true);
      ctx.arc(-5.3, -3.6, 1.1, Math.PI, 0, true);
      ctx.lineTo(-1, -3.6);
      ctx.lineTo(-2, 3.6);
      ctx.lineTo(-9.8, 3.6);
      ctx.closePath();
      fs(ctx, '#4a78d0');
      // розовая часть: нос стёрт до круглого
      ctx.beginPath();
      ctx.moveTo(-1, -3.6);
      ctx.lineTo(9, -3.6);
      ctx.quadraticCurveTo(12.6, -3.4, 12, 0.6);
      ctx.quadraticCurveTo(11.4, 3.6, 8.5, 3.6);
      ctx.lineTo(-2, 3.6);
      ctx.closePath();
      fs(ctx, '#ff9ab8');
      // графитовые разводы
      const ga = ctx.globalAlpha;
      ctx.globalAlpha = ga * 0.6;
      ell(ctx, 10.6, 0.6, 1.4, 2.6, 0.2);
      ctx.fillStyle = '#5a5a66';
      ctx.fill();
      line(ctx, [4, 1.4, 9, 2.4], '#6a6a76', 0.8);
      line(ctx, [5, -0.6, 8.6, 0], '#6a6a76', 0.6);
      ctx.globalAlpha = ga;
      // крошки
      const fall = (a.time * 1.2) % 1;
      ctx.fillStyle = '#d88aa0';
      ctx.fillRect(12.6, 3 + fall * 4, 1.1, 0.8);
      ctx.fillRect(10.6, 4.4 + fall * 3, 0.9, 0.7);
      return;
    }
    case 1: {
      // карандаш сверху, с собственным ластиком
      rrect(ctx, -12, -7.6, 2.4, 3, 0.8);
      fs(ctx, '#ff9ab8');
      rrect(ctx, -10, -7.9, 1.8, 3.6, 0.3);
      fs(ctx, STEEL);
      rrect(ctx, -8.4, -7.6, 22.6, 3, 0.5);
      fs(ctx, '#ffd23f');
      ctx.fillStyle = '#e0a820';
      ctx.fillRect(-8, -5.8, 22, 0.7);
      poly(ctx, [14, -7.6, 19.2, -6.1, 14, -4.6]);
      fs(ctx, '#f0d0a0');
      poly(ctx, [17.6, -6.6, 19.2, -6.1, 17.6, -5.6]);
      ctx.fillStyle = OUT;
      ctx.fill();
      // новенький ластик
      poly(ctx, [-8, -4.4, 2.2, -4.4, 0.2, 4.4, -10, 4.4]);
      fs(ctx, '#4a78d0');
      poly(ctx, [2.2, -4.4, 17, -4.4, 15, 4.4, 0.2, 4.4]);
      fs(ctx, '#ff9ab8');
      ctx.fillStyle = '#ffc8d8';
      ctx.fillRect(3, -3.6, 12.4, 0.9);
      // скотч
      rrect(ctx, 5, -8.6, 2.4, 5.6, 0.3);
      fs(ctx, '#f0e8c8');
      rrect(ctx, 11, -8.6, 2.4, 5.6, 0.3);
      fs(ctx, '#f0e8c8');
      return;
    }
    case 2: {
      // синяя часть — звёздное небо
      poly(ctx, [-11, -5.2, 3, -5.2, 0.6, 5.2, -13.4, 5.2]);
      fs(ctx, '#2f4aa8');
      ctx.beginPath();
      sparkle(ctx, -9, -1.6, 1.3);
      sparkle(ctx, -6, 2.6, 1);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      // розовая часть
      poly(ctx, [3, -5.2, 24, -5.2, 21.5, 5.2, 0.6, 5.2]);
      fs(ctx, '#ff9ab8');
      ctx.fillStyle = '#ffc8d8';
      ctx.fillRect(9, -4.4, 13.4, 1);
      // латунная оправа со звездой
      rrect(ctx, 2, -6.6, 6.4, 13.2, 1.2);
      fs(ctx, BRASS);
      ctx.fillStyle = '#d9a21b';
      ctx.fillRect(2.8, -5.8, 0.8, 11.6);
      ctx.beginPath();
      star5(ctx, 5.4, -0.4, 2.2);
      fs(ctx, '#fff3a0');
      return;
    }
    default: {
      const t = a.time;
      // синяя часть со звёздами
      poly(ctx, [-11.5, -7, 2, -7, -1, 7, -14, 7]);
      fs(ctx, '#2f4aa8');
      ctx.beginPath();
      sparkle(ctx, -9.6, -2.6, 1.6);
      sparkle(ctx, -6.5, 3.4, 1.2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      // розовая часть
      poly(ctx, [2, -7, 28, -7, 25, 7, -1, 7]);
      fs(ctx, '#ff9ab8');
      ctx.fillStyle = '#ffc8d8';
      ctx.fillRect(8, -6, 14, 1.2);
      // латунная оправа
      rrect(ctx, 1, -8.4, 7, 16.8, 1.4);
      fs(ctx, BRASS);
      ctx.beginPath();
      star5(ctx, 4.5, -3.6, 2);
      star5(ctx, 4.5, 3.4, 2);
      fs(ctx, '#fff3a0');
      // белая пустота с рваным краем: тетрадный лист, на котором нарисована вселенная
      const j = Math.sin(t * 9) * 0.4;
      const edge = [21, -9, 25 + j, -7, 23, -4, 26, -1.5 - j, 22.5, 2, 25, 5, 22 - j, 8.5, 30, 10, 37.5, 6, 38.5, -3, 34, -9.5];
      poly(ctx, edge);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.beginPath();
      for (let i = -2; i <= 2; i++) {
        ctx.moveTo(18, i * 3.6 + 0.6);
        ctx.lineTo(40, i * 3.6 + 0.6);
      }
      strokeAs(ctx, '#a8c8f0', 0.4);
      line(ctx, [27, -10, 27, 11], '#ff9a9a', 0.4);
      ctx.restore();
      // карандашный пунктир по краю дыры в мироздании
      poly(ctx, edge);
      ctx.setLineDash(DASH_SKETCH);
      strokeAs(ctx, '#6a7080', 0.55);
      ctx.setLineDash(NO_DASH);
      // кусочки ластика улетают в пустоту
      ctx.fillStyle = '#ff9ab8';
      for (let i = 0; i < 3; i++) {
        const ph = (t * 0.9 + i / 3) % 1;
        const sz = 1.8 * (1 - ph);
        ctx.fillRect(24 + ph * 9, -4.5 + i * 4 + Math.sin(ph * 6 + i) * 1.2, sz, sz);
      }
      // искры
      ctx.beginPath();
      for (let i = 0; i < 2; i++) {
        const ph = (t * 1.3 + i * 0.5) % 1;
        sparkle(ctx, 30 + i * 4, -5 + i * 8, 1.8 * Math.sin(ph * Math.PI) + 0.2);
      }
      ctx.fillStyle = '#ff6fa8';
      ctx.fill();
      // наполовину стёртая планетка: левая половина цела, правая — карандашный набросок
      const px = 30;
      const py = -11.6;
      ctx.beginPath();
      ctx.arc(px, py, 4, Math.PI * 0.5, Math.PI * 1.5);
      ctx.lineTo(px + 0.8, py - 2.6);
      ctx.lineTo(px - 0.4, py - 1);
      ctx.lineTo(px + 0.9, py + 0.8);
      ctx.lineTo(px - 0.2, py + 2.4);
      ctx.closePath();
      fs(ctx, '#ff9a3a');
      ctx.fillStyle = '#d0601a';
      ctx.fillRect(px - 3.6, py - 1.4, 3.4, 1);
      ctx.fillRect(px - 3.2, py + 1.2, 3, 0.9);
      ctx.beginPath();
      ctx.ellipse(px, py, 6.6, 1.6, -0.25, Math.PI * 0.5, Math.PI * 1.35);
      tube(ctx, '#7af0ff', 0.8);
      ctx.setLineDash(DASH_SKETCH);
      ctx.beginPath();
      ctx.arc(px, py, 4, -Math.PI * 0.5, Math.PI * 0.5);
      strokeAs(ctx, '#6a7080', 0.5);
      ctx.beginPath();
      ctx.ellipse(px, py, 6.6, 1.6, -0.25, Math.PI * 1.65, Math.PI * 2.5);
      strokeAs(ctx, '#6a7080', 0.5);
      ctx.setLineDash(NO_DASH);
      return;
    }
  }
}

export const SET_C: Record<string, WeaponArtDef> = {
  pointer: { len: [12, 20, 28, 37], draw: drawPointer },
  rail: { len: [27, 30, 33, 38], draw: drawRail },
  hole: { len: [16, 19, 26, 34], draw: drawHole },
  nuke: { len: [25, 28, 34, 39], draw: drawNuke },
  moon: { len: [26, 28, 31, 34], draw: drawMoon },
  eraser: { len: [12, 18, 24, 34], draw: drawEraser },
};
