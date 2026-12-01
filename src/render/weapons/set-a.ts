// Рисунки оружия, набор A: дробовик, арбалет, смоломёт, бензопила, тапок, гусь, сосулька.
import { OUT, ell, fs, line, poly, rrect, type ArtArgs, type WeaponArtDef } from './kit';

type Ctx = CanvasRenderingContext2D;
const PI = Math.PI;

const WOOD = '#a86b3c';
const WOOD_D = '#7a4a26';
const STEEL = '#8a93a6';
const STEEL_L = '#c4cad6';
const STEEL_D = '#5b6273';
const GUN = '#3d4250';
const GOLD = '#ffd23f';
const GOLD_D = '#d9a21b';
const PINK = '#ff8fc8';
const RED = '#d64545';

// ——— общие мелочи ———

/** Пульс 0–1 для свечения. */
function pulse(t: number, speed: number): number {
  return 0.5 + 0.5 * Math.sin(t * speed);
}

/** Полупрозрачный ореол без обводки. */
function halo(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string, alpha: number): void {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ell(ctx, x, y, rx, ry);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

/** Обвести текущий путь «трубкой»: тёмный кант и цветная сердцевина толщиной w. */
function tube(ctx: Ctx, color: string, w: number): void {
  const lw = ctx.lineWidth;
  const ss = ctx.strokeStyle;
  ctx.lineWidth = w + lw;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.lineWidth = Math.max(w * 0.45, w - lw);
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.lineWidth = lw;
  ctx.strokeStyle = ss;
}

/** Жёлудь шапочкой вверх: (x, y) — низ шапочки, s — масштаб. */
function nut(ctx: Ctx, x: number, y: number, s: number, body: string, cap: string): void {
  ctx.beginPath();
  ctx.moveTo(x - 1.9 * s, y);
  ctx.quadraticCurveTo(x - 2 * s, y + 2.6 * s, x, y + 3.6 * s);
  ctx.quadraticCurveTo(x + 2 * s, y + 2.6 * s, x + 1.9 * s, y);
  ctx.closePath();
  fs(ctx, body);
  ctx.beginPath();
  ctx.arc(x, y + 0.3 * s, 2.2 * s, PI, 0);
  ctx.closePath();
  fs(ctx, cap);
}

/** Контур сердечка с центром (x, y), полуразмер s. */
function heart(ctx: Ctx, x: number, y: number, s: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y + 0.95 * s);
  ctx.bezierCurveTo(x - 1.3 * s, y + 0.1 * s, x - 1.1 * s, y - 1.2 * s, x, y - 0.45 * s);
  ctx.bezierCurveTo(x + 1.1 * s, y - 1.2 * s, x + 1.3 * s, y + 0.1 * s, x, y + 0.95 * s);
  ctx.closePath();
}

/** Бантик: петли, хвостики (tail — колыхание), узелок. */
function ribbon(ctx: Ctx, x: number, y: number, s: number, color: string, tail: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x - 1.4 * s + tail, y + 2 * s, x - 1.8 * s + tail, y + 3.2 * s);
  ctx.lineTo(x - 0.6 * s + tail, y + 3 * s);
  ctx.closePath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + 1.4 * s - tail, y + 2 * s, x + 1.6 * s - tail, y + 3.3 * s);
  ctx.lineTo(x + 2.6 * s - tail, y + 2.8 * s);
  ctx.closePath();
  fs(ctx, color);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.bezierCurveTo(x - 1 * s, y - 2.2 * s, x - 3.2 * s, y - 1.8 * s, x - 2.9 * s, y);
  ctx.bezierCurveTo(x - 3.1 * s, y + 1.6 * s, x - 1 * s, y + 1.2 * s, x, y);
  ctx.bezierCurveTo(x + 1 * s, y - 2.2 * s, x + 3.2 * s, y - 1.8 * s, x + 2.9 * s, y);
  ctx.bezierCurveTo(x + 3.1 * s, y + 1.6 * s, x + 1 * s, y + 1.2 * s, x, y);
  fs(ctx, color);
  ell(ctx, x, y, 0.85 * s, 0.95 * s);
  fs(ctx, '#ff5fa8');
}

/** Четырёхлучевая искорка без обводки. */
function twinkle(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fillStyle = color;
  ctx.fill();
}

/** Язык пламени из (x, y) по углу ang, длина l, полуширина w; дрожит по времени. */
function flame(ctx: Ctx, x: number, y: number, ang: number, l: number, w: number, t: number): void {
  const f = l * (0.8 + 0.2 * Math.sin(t * 31 + x * 3));
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(0, -w);
  ctx.quadraticCurveTo(f * 0.55, -w * 1.4, f, 0);
  ctx.quadraticCurveTo(f * 0.55, w * 1.4, 0, w);
  ctx.closePath();
  fs(ctx, '#ff9a2e');
  ctx.beginPath();
  ctx.moveTo(0, -w * 0.5);
  ctx.quadraticCurveTo(f * 0.35, -w * 0.7, f * 0.62, 0);
  ctx.quadraticCurveTo(f * 0.35, w * 0.7, 0, w * 0.5);
  ctx.closePath();
  ctx.fillStyle = '#fff3a0';
  ctx.fill();
  ctx.restore();
}

/** Пушистый комок (помпон, мех): фестоны по эллипсу. */
function fluff(ctx: Ctx, x: number, y: number, rx: number, ry: number, n: number, color: string): void {
  const r = Math.min(rx, ry) * 0.6;
  ctx.beginPath();
  for (let k = 0; k < n; k++) {
    const an = (k * 2 * PI) / n;
    ctx.arc(x + Math.cos(an) * rx, y + Math.sin(an) * ry, r, an - 1.3, an + 1.3);
  }
  ctx.closePath();
  fs(ctx, color);
}

// ——— 1. Дробовик «Жёлудь в лоб» ———
const NUT = '#ecb862';
const CAP = '#6b4426';
const TAPE = '#2f6fd6';

function acorn(ctx: Ctx, a: ArtArgs): void {
  switch (a.tier) {
    case 0: {
      // обрез: отпиленный приклад с рваным срезом
      poly(ctx, [-1, -2.6, 6, -2.6, 6, 2, 2, 2.6, -5.5, 8.5, -7.4, 7.6, -6.8, 6.8, -8, 5.6, -7.2, 4.8, -8, 3.5]);
      fs(ctx, WOOD);
      line(ctx, [-7.4, 4, -6.7, 4.9, -7.3, 5.7, -6.3, 6.8], '#e8c08a', 0.7);
      // курок
      poly(ctx, [0, -2.8, -2.4, -5.4, -1.2, -5.8, 1.6, -2.8]);
      fs(ctx, STEEL_D);
      rrect(ctx, -1, -3.4, 8, 5, 1);
      fs(ctx, STEEL_D);
      // единственный ствол
      rrect(ctx, 6, -3, 11.5, 3.4, 0.8);
      fs(ctx, STEEL);
      ctx.fillStyle = STEEL_L;
      ctx.fillRect(7, -2.3, 5, 0.7);
      // жёлудь выглядывает из дула
      ell(ctx, 18.2, -1.3, 1.5, 1.4);
      fs(ctx, NUT);
      rrect(ctx, 16.6, -3.5, 1.6, 4.4, 0.5);
      fs(ctx, STEEL_D);
      // синяя изолента крест-накрест, хвостик болтается
      const sw = Math.sin(a.time * 7) * 0.7;
      poly(ctx, [14.4, 1, 15.4, 1, 15.8 + sw, 4.8, 14.6 + sw, 4.9]);
      fs(ctx, TAPE);
      poly(ctx, [12.2, -3.9, 13.8, -3.9, 15.9, 1.3, 14.3, 1.3]);
      fs(ctx, TAPE);
      poly(ctx, [14.3, -3.9, 15.9, -3.9, 13.8, 1.3, 12.2, 1.3]);
      fs(ctx, TAPE);
      return;
    }
    case 1: {
      // двустволка: приклад с клеймом-желудем, две трубы, цевьё
      poly(ctx, [-1, -3, -12, -1.4, -13, 5.6, -10.4, 6.4, -1, 3.2]);
      fs(ctx, WOOD);
      poly(ctx, [-12, -1.4, -13.8, -1.1, -14.4, 5.4, -13, 5.6]);
      fs(ctx, '#3b2a1a');
      nut(ctx, -7.2, 0, 0.8, NUT, CAP);
      poly(ctx, [-0.5, -3.6, -3, -6.2, -1.8, -6.6, 1.2, -3.6]);
      fs(ctx, STEEL_D);
      rrect(ctx, -2, -4.8, 8, 8.2, 1.6);
      fs(ctx, STEEL_D);
      rrect(ctx, 5, -4.8, 19, 3.1, 1);
      fs(ctx, '#9aa3b5');
      rrect(ctx, 5, -1.6, 19, 3.1, 1);
      fs(ctx, STEEL);
      ctx.fillStyle = STEEL_L;
      ctx.fillRect(6, -4.1, 15, 0.7);
      rrect(ctx, 6, 0.8, 10, 3.4, 1.6);
      fs(ctx, WOOD);
      rrect(ctx, 23, -5, 1.8, 6.6, 0.6);
      fs(ctx, STEEL_D);
      // мушка
      ell(ctx, 22.2, -5.6, 0.8, 0.7);
      fs(ctx, GOLD);
      return;
    }
    case 2: {
      // помповое: приклад с патронташем из желудей
      poly(ctx, [-2, -3.2, -12, -2, -13, 6, -10, 7, -2, 3.4]);
      fs(ctx, WOOD);
      poly(ctx, [-12, -2, -13.8, -1.8, -14.4, 5.8, -13, 6]);
      fs(ctx, '#3b2a1a');
      for (let i = 0; i < 3; i++) nut(ctx, -10.4 + i * 3.2, -3.9, 0.82, NUT, CAP);
      rrect(ctx, -12, -2.6, 9.6, 3, 0.8);
      fs(ctx, '#4a2f1a');
      rrect(ctx, -2.5, -4.6, 10, 8.2, 1.6);
      fs(ctx, GUN);
      ctx.fillStyle = STEEL;
      ctx.fillRect(1, -3.4, 4, 1.4);
      rrect(ctx, 7, -4.2, 23, 3, 0.8);
      fs(ctx, STEEL);
      ctx.fillStyle = STEEL_L;
      ctx.fillRect(8, -3.6, 19, 0.6);
      rrect(ctx, 7, -0.8, 19, 2.6, 1);
      fs(ctx, STEEL_D);
      // цевьё-помпа отъезжает назад при выстреле
      const px = 11 - a.heat * 3;
      rrect(ctx, px, -1.7, 9, 4.4, 1.8);
      fs(ctx, WOOD);
      ctx.fillStyle = WOOD_D;
      for (let i = 0; i < 3; i++) ctx.fillRect(px + 2 + i * 2.2, -1, 0.9, 3);
      rrect(ctx, 28.4, -5.8, 1.3, 1.8, 0.4);
      fs(ctx, GOLD);
      return;
    }
    default: {
      // четырёхстволка: лист-мушка, светящийся барабан-жёлудь, золотой патронташ
      const glow = pulse(a.time, 5);
      poly(ctx, [-2, -3.6, -12, -2.6, -13, 6.6, -9.6, 7.6, -2, 3.8]);
      fs(ctx, WOOD_D);
      poly(ctx, [-12, -2.6, -13.8, -2.4, -14.4, 6.4, -13, 6.6]);
      fs(ctx, GOLD);
      for (let i = 0; i < 3; i++) nut(ctx, -10.6 + i * 3.2, -4.4, 0.82, GOLD, GOLD_D);
      rrect(ctx, -12, -3.1, 9.6, 3, 0.8);
      fs(ctx, '#4a2f1a');
      // коробка
      rrect(ctx, -3, -7, 13, 11, 2.6);
      fs(ctx, GUN);
      ctx.fillStyle = GOLD;
      ctx.fillRect(-1, -1.2, 9, 1.2);
      // четыре ствола
      for (let i = 0; i < 4; i++) {
        rrect(ctx, 9, -7.4 + i * 2.8, 27, 2.6, 1);
        fs(ctx, i % 2 ? STEEL : '#aab3c2');
      }
      rrect(ctx, 33.4, -8.2, 2.8, 12.4, 0.9);
      fs(ctx, GOLD);
      // барабан-жёлудь под стволами: светится и крутится
      halo(ctx, 16, 9.4, 8, 7.4, '#fff3a0', 0.3 + 0.35 * glow);
      ctx.beginPath();
      ctx.moveTo(10.6, 6.4);
      ctx.bezierCurveTo(10.2, 11.4, 13.4, 14, 16, 15.4);
      ctx.bezierCurveTo(18.6, 14, 21.8, 11.4, 21.4, 6.4);
      ctx.closePath();
      fs(ctx, '#ffb03a');
      ctx.beginPath();
      for (let k = 0; k < 3; k++) {
        const an = a.spin + k * 2.094;
        const x = 16 + Math.cos(an) * 2.6;
        const y = 9.8 + Math.sin(an) * 2.4;
        ctx.moveTo(x + 1.1, y);
        ctx.arc(x, y, 1.1, 0, 2 * PI);
      }
      ctx.fillStyle = `rgba(255,252,220,${0.55 + 0.45 * glow})`;
      ctx.fill();
      // шапочка с чешуйками
      ctx.beginPath();
      ctx.moveTo(9.6, 6.8);
      ctx.quadraticCurveTo(10, 2, 16, 2);
      ctx.quadraticCurveTo(22, 2, 22.4, 6.8);
      ctx.closePath();
      fs(ctx, CAP);
      line(ctx, [16, 2, 16.6, 0.2], CAP, 1.2);
      const lw = ctx.lineWidth;
      ctx.lineWidth = lw * 0.5;
      ctx.beginPath();
      ctx.moveTo(12, 3.4);
      ctx.lineTo(14.6, 6.6);
      ctx.moveTo(15.4, 2.6);
      ctx.lineTo(18.6, 6.6);
      ctx.moveTo(20, 3.4);
      ctx.lineTo(17.2, 6.6);
      ctx.moveTo(16.4, 2.6);
      ctx.lineTo(13, 6.6);
      ctx.stroke();
      ctx.lineWidth = lw;
      // дубовый лист вместо мушки
      ctx.save();
      ctx.translate(26.4, -7.4);
      ctx.rotate(-0.42);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(0.2, -2.8, 2.2, -2.6);
      ctx.quadraticCurveTo(3.2, -1.4, 3.8, -1.8);
      ctx.quadraticCurveTo(4.6, -4.2, 6.6, -3.4);
      ctx.quadraticCurveTo(7.2, -2, 7.8, -2.4);
      ctx.quadraticCurveTo(10.6, -3, 10.8, 0);
      ctx.quadraticCurveTo(10.6, 3, 7.8, 2.4);
      ctx.quadraticCurveTo(7.2, 2, 6.6, 3.4);
      ctx.quadraticCurveTo(4.6, 4.2, 3.8, 1.8);
      ctx.quadraticCurveTo(3.2, 1.4, 2.2, 2.6);
      ctx.quadraticCurveTo(0.2, 2.8, 0, 0);
      fs(ctx, '#5aa84a');
      line(ctx, [0, 0, 9.4, 0], '#3f7a3a', 0.5);
      ctx.restore();
      twinkle(ctx, 30.5 + Math.sin(a.time * 2) * 3, -5.8, 1.6 * glow, '#ffffff');
      return;
    }
  }
}

// ——— 2. Арбалет «Зубочистка» ———
const PICK = '#f6dca0';

/** Зубочистка от x0 до острия x1 на высоте y. */
function toothpick(ctx: Ctx, x0: number, x1: number, y: number): void {
  poly(ctx, [x0 - 1.4, y, x0, y - 0.7, x1 - 2.4, y - 0.7, x1, y, x1 - 2.4, y + 0.7, x0, y + 0.7]);
  fs(ctx, PICK);
}

/** Колесо со спицами, повёрнутое на rot. */
function wheel(ctx: Ctx, x: number, y: number, r: number, rot: number): void {
  ell(ctx, x, y, r, r);
  fs(ctx, GOLD);
  ell(ctx, x, y, r * 0.7, r * 0.7);
  ctx.fillStyle = '#8a5a2e';
  ctx.fill();
  ctx.beginPath();
  for (let k = 0; k < 3; k++) {
    const c = Math.cos(rot + (k * PI) / 3) * r * 0.7;
    const s = Math.sin(rot + (k * PI) / 3) * r * 0.7;
    ctx.moveTo(x - c, y - s);
    ctx.lineTo(x + c, y + s);
  }
  tube(ctx, GOLD, r * 0.16);
  ell(ctx, x, y, r * 0.24, r * 0.24);
  fs(ctx, GOLD_D);
}

/** Шестерня из n зубьев. */
function gear(ctx: Ctx, x: number, y: number, r: number, rot: number, n: number, color: string): void {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const an = rot + (i * PI) / n;
    const rr = i % 2 ? r * 0.76 : r;
    ctx.lineTo(x + Math.cos(an - 0.14) * rr, y + Math.sin(an - 0.14) * rr);
    ctx.lineTo(x + Math.cos(an + 0.14) * rr, y + Math.sin(an + 0.14) * rr);
  }
  ctx.closePath();
  fs(ctx, color);
}

function bow(ctx: Ctx, a: ArtArgs): void {
  const loaded = a.heat < 0.5;
  switch (a.tier) {
    case 0: {
      // линейка-ложе с делениями
      rrect(ctx, -9, -1.6, 27, 3.4, 0.4);
      fs(ctx, '#e6c68e');
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const x = -7 + i * 2;
        ctx.moveTo(x, -1.6);
        ctx.lineTo(x, i % 2 ? -0.6 : 0.3);
      }
      const lw = ctx.lineWidth;
      ctx.lineWidth = lw * 0.45;
      ctx.stroke();
      ctx.lineWidth = lw;
      if (loaded) toothpick(ctx, 0.5, 22, -3.55);
      // прищепка держит хвост зубочистки
      rrect(ctx, -8, -5.8, 10, 1.8, 0.7);
      fs(ctx, '#e8b878');
      rrect(ctx, -8, -3.3, 10, 1.7, 0.7);
      fs(ctx, '#e8b878');
      ell(ctx, -3.4, -3.6, 1.4, 1.4);
      fs(ctx, STEEL_L);
      // резинка от карандаша к прищепке
      const nx = 2.4 + a.heat * 12;
      line(ctx, [16.1, -8.4, nx, -3.55, 16.1, 6.2], '#d9534f', 0.9);
      // карандаш поперёк — вместо плеч
      rrect(ctx, 14.8, -9, 2.6, 15.8, 0.3);
      fs(ctx, '#f4c430');
      ctx.fillStyle = '#d9a21b';
      ctx.fillRect(16.3, -8.6, 0.7, 15);
      poly(ctx, [14.8, -9, 17.4, -9, 16.1, -12.4]);
      fs(ctx, '#f2d08c');
      poly(ctx, [15.6, -11.1, 16.6, -11.1, 16.1, -12.4]);
      ctx.fillStyle = '#3b2a1a';
      ctx.fill();
      rrect(ctx, 14.6, 6.4, 3, 1.4, 0.3);
      fs(ctx, STEEL_L);
      rrect(ctx, 14.8, 7.8, 2.6, 2.2, 0.8);
      fs(ctx, '#ff8fa0');
      return;
    }
    case 1: {
      // деревянный арбалет
      poly(ctx, [-13, -1.4, -4, -2.6, 21, -2.6, 21, 0.8, 4, 0.8, 2.4, 2.2, -4, 4.6, -13, 5.2]);
      fs(ctx, '#b07a44');
      ctx.fillStyle = '#d29a5e';
      ctx.fillRect(-3, -2.1, 23, 0.8);
      line(ctx, [2.6, 1, -1.4, 6.8], OUT, 1.3);
      const nx = 2 + a.heat * 13;
      line(ctx, [15.2, -11.1, nx, -3.3, 15.2, 11.1], '#3b2a1a', 0.7);
      if (loaded) toothpick(ctx, 1.5, 27, -3.3);
      ctx.beginPath();
      ctx.moveTo(16, -11.4);
      ctx.quadraticCurveTo(25.4, 0, 16, 11.4);
      ctx.lineTo(14.4, 10.8);
      ctx.quadraticCurveTo(22.4, 0, 14.4, -10.8);
      ctx.closePath();
      fs(ctx, '#8a5a2e');
      rrect(ctx, 18.2, -1.8, 2.8, 3.6, 0.6);
      fs(ctx, '#e8d9b0');
      return;
    }
    case 2: {
      // стальные плечи с блоками, прицел, стремя
      poly(ctx, [-13, -1.6, -4, -2.8, 23, -2.8, 23, 0.8, 4.4, 0.8, 3, 2, -1, 2, -4, 5, -13, 5.6]);
      fs(ctx, '#6b4426');
      rrect(ctx, -3, -3.8, 26, 1.4, 0.4);
      fs(ctx, GUN);
      line(ctx, [2.6, 1, -1.4, 6.8], OUT, 1.3);
      ctx.beginPath();
      ctx.ellipse(25.4, 0, 2.4, 3.6, 0, -PI / 2, PI / 2);
      tube(ctx, STEEL, 0.9);
      // прицел
      ctx.fillStyle = GUN;
      ctx.fillRect(1, -6.6, 1.4, 3);
      ctx.fillRect(7, -6.6, 1.4, 3);
      rrect(ctx, -1, -9.4, 12, 3, 1.4);
      fs(ctx, GUN);
      rrect(ctx, -2.8, -10, 2.4, 4.2, 0.8);
      fs(ctx, '#2a2e38');
      rrect(ctx, 10, -10.2, 2.6, 4.6, 0.8);
      fs(ctx, GUN);
      ell(ctx, 12.8, -7.9, 0.6, 1.7);
      ctx.fillStyle = '#5fd0ff';
      ctx.fill();
      const nx = 2.4 + a.heat * 14;
      line(ctx, [17.2, -12, nx, -4.4, 17.2, 12], '#2a2e38', 0.7);
      if (loaded) toothpick(ctx, 2, 31, -4.4);
      ctx.beginPath();
      ctx.moveTo(18.4, -12.4);
      ctx.quadraticCurveTo(28, 0, 18.4, 12.4);
      ctx.lineTo(17, 11.6);
      ctx.quadraticCurveTo(25, 0, 17, -11.6);
      ctx.closePath();
      fs(ctx, '#aab3c2');
      ell(ctx, 17.2, -12, 1.6, 1.6);
      fs(ctx, STEEL_D);
      ell(ctx, 17.2, 12, 1.6, 1.6);
      fs(ctx, STEEL_D);
      return;
    }
    default: {
      // позолоченная баллиста на колесе, а снаряд — всё та же зубочистка с оливкой на бархатной подушечке
      const glow = pulse(a.time, 4);
      wheel(ctx, 12, 8, 4.8, a.spin);
      // шестерня ворота и рукоять
      gear(ctx, -7, 0.5, 5.4, a.spin * 0.5, 9, GOLD_D);
      ell(ctx, -7, 0.5, 1.6, 1.6);
      fs(ctx, '#8a5a2e');
      line(ctx, [-7, 0.5, -11, -4.6], OUT, 1.1);
      ell(ctx, -11.2, -5, 1.3, 1.3);
      fs(ctx, RED);
      // ложе
      rrect(ctx, -6, -3, 45, 6, 1.8);
      fs(ctx, GOLD);
      ctx.fillStyle = GOLD_D;
      ctx.fillRect(-4, 0.6, 40, 1);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        ctx.moveTo(-1.4 + i * 6.4, -1);
        ctx.arc(-2 + i * 6.4, -1, 0.6, 0, 2 * PI);
      }
      ctx.fill();
      rrect(ctx, 4.4, -5.2, 10, 2.4, 1.2);
      fs(ctx, '#c0304a');
      // рама с торсионами
      rrect(ctx, 25, -12.4, 6, 24.8, 1.6);
      fs(ctx, '#8a5a2e');
      ell(ctx, 28, -7.2, 2.2, 3);
      fs(ctx, '#e8d9b0');
      ell(ctx, 28, 7.2, 2.2, 3);
      fs(ctx, '#e8d9b0');
      rrect(ctx, 24, -13.8, 8, 2.6, 1);
      fs(ctx, GOLD);
      rrect(ctx, 24, 11.2, 8, 2.6, 1);
      fs(ctx, GOLD);
      // плечи
      poly(ctx, [27, -9, 29.2, -7.4, 17.6, -14.2, 15.6, -15.6]);
      fs(ctx, GOLD);
      poly(ctx, [27, 9, 29.2, 7.4, 17.6, 14.2, 15.6, 15.6]);
      fs(ctx, GOLD);
      const nx = 5 + a.heat * 17;
      line(ctx, [16.2, -15, nx, -4.6, 16.2, 15], '#3b2a1a', 0.9);
      if (loaded) {
        toothpick(ctx, 6.2, 13.4, -5.9);
        ell(ctx, 9.6, -5.9, 1.9, 1.6);
        fs(ctx, '#8a9a3a');
        ell(ctx, 10.6, -5.9, 0.6, 0.75);
        ctx.fillStyle = RED;
        ctx.fill();
      }
      // наконечник с камнем
      ell(ctx, 39.4, 0, 3.2, 3.2);
      fs(ctx, GOLD);
      halo(ctx, 39.4, 0, 3.8, 3.8, '#ff4a6a', 0.25 + 0.35 * glow);
      ell(ctx, 39.4, 0, 1.5, 1.5);
      fs(ctx, '#e0304a');
      twinkle(ctx, 30 + Math.sin(a.time * 1.7) * 6, -1.4, 1.8 * glow, '#ffffff');
      twinkle(ctx, 28, -13 + glow, 1.4 * (1 - glow), '#ffffff');
      return;
    }
  }
}

// ——— 3. Смоломёт «Липкий четверг» ———
const RESIN = '#f0a020';
const RESIN_L = '#ffe08a';
const RESIN_D = '#b8650f';
const COPPER = '#c87a3a';

/** Капля смолы на кромке (x, y): набухает, тянется и падает по времени; hot — светится. */
function drip(ctx: Ctx, x: number, y: number, t: number, hot: boolean): void {
  const ph = (((t * 1.1) % 1) + 1) % 1;
  const hang = ph < 0.6 ? ph / 0.6 : 0.15;
  const col = hot ? '#ffd04a' : RESIN;
  if (hot) halo(ctx, x, y + 2.4, 2.6, 3.4, '#fff3a0', 0.5);
  ctx.beginPath();
  ctx.moveTo(x - 1.3, y);
  ctx.quadraticCurveTo(x - 1.6, y + 1.4 + hang * 2, x, y + 2 + hang * 2.6);
  ctx.quadraticCurveTo(x + 1.6, y + 1.4 + hang * 2, x + 1.3, y);
  ctx.closePath();
  fs(ctx, col);
  if (ph > 0.6) {
    const f = (ph - 0.6) / 0.4;
    const dy = y + 5.2 + f * f * 7;
    if (hot) halo(ctx, x, dy, 2, 2.4, '#fff3a0', 0.5);
    ell(ctx, x, dy, 1.1, 1.4 + f * 0.4);
    fs(ctx, col);
  }
}

/** Жерло раструба с выпирающим сгустком смолы: (x, y) — центр жерла, h — его полувысота. */
function glob(ctx: Ctx, x: number, y: number, h: number, col: string): void {
  ell(ctx, x, y, 1.2, h);
  fs(ctx, RESIN_D);
  ctx.beginPath();
  ctx.moveTo(x, y - h * 0.75);
  ctx.quadraticCurveTo(x + 3.4, y - h * 0.6, x + 2.8, y + h * 0.15);
  ctx.quadraticCurveTo(x + 2.4, y + h * 0.85, x, y + h * 0.8);
  ctx.closePath();
  fs(ctx, col);
  ell(ctx, x + 1.5, y - h * 0.3, 0.55, 0.9);
  ctx.fillStyle = RESIN_L;
  ctx.fill();
}

/** Манометр: латунный ободок, циферблат, красная зона, стрелка под углом ang. */
function gauge(ctx: Ctx, x: number, y: number, r: number, ang: number): void {
  ell(ctx, x, y, r, r);
  fs(ctx, GOLD_D);
  ell(ctx, x, y, r * 0.7, r * 0.7);
  ctx.fillStyle = '#f2efe6';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, r * 0.7, -0.8, 0.2);
  ctx.closePath();
  ctx.fillStyle = '#ff6a5a';
  ctx.fill();
  line(ctx, [x, y, x + Math.cos(ang) * r * 0.7, y + Math.sin(ang) * r * 0.7], OUT, r * 0.2);
}

function resin(ctx: Ctx, a: ArtArgs): void {
  switch (a.tier) {
    case 0: {
      // чайник в горошек: ручка, носик с примотанной воронкой, груша-насос на крышке
      ctx.beginPath();
      ctx.ellipse(1.8, -1, 3.6, 4.2, 0, PI * 0.5, PI * 1.5);
      tube(ctx, RED, 1.6);
      ctx.beginPath();
      ctx.moveTo(12.5, -2.8);
      ctx.quadraticCurveTo(15.5, -3.2, 17.6, -4.6);
      ctx.lineTo(18.2, -2.2);
      ctx.quadraticCurveTo(15.5, -0.6, 12.8, 2);
      ctx.closePath();
      fs(ctx, RED);
      rrect(ctx, 3.4, 3.4, 8.4, 1.8, 0.8);
      fs(ctx, '#a83030');
      ell(ctx, 7.6, -1, 6.6, 5.4);
      fs(ctx, RED);
      // горошек и скол эмали
      ctx.beginPath();
      ctx.moveTo(5.2, -3);
      ctx.arc(4.4, -3, 0.8, 0, 2 * PI);
      ctx.moveTo(7.4, 0.8);
      ctx.arc(6.6, 0.8, 0.8, 0, 2 * PI);
      ctx.moveTo(12, 0.2);
      ctx.arc(11.2, 0.2, 0.8, 0, 2 * PI);
      ctx.moveTo(3.6, 1.8);
      ctx.arc(2.8, 1.8, 0.8, 0, 2 * PI);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ell(ctx, 9.6, 2.4, 1.1, 0.7, 0.4);
      ctx.fillStyle = '#3b2a1a';
      ctx.fill();
      // крышка, из-под неё лезет смола
      ctx.beginPath();
      ctx.ellipse(7.6, -6.1, 3.6, 1.5, 0, PI, 0);
      ctx.closePath();
      fs(ctx, RED);
      ctx.beginPath();
      ctx.moveTo(8, -6.4);
      ctx.quadraticCurveTo(11.8, -6.6, 11.6, -4.4);
      ctx.lineTo(11.4, -2.2);
      ctx.quadraticCurveTo(10.6, -1, 10.2, -2.4);
      ctx.quadraticCurveTo(9.8, -4.8, 8, -5.4);
      ctx.closePath();
      fs(ctx, RESIN);
      ell(ctx, 7.6, -9.2, 2.2, 2.6);
      fs(ctx, '#3d4250');
      ell(ctx, 6.9, -10, 0.6, 0.9);
      ctx.fillStyle = STEEL;
      ctx.fill();
      poly(ctx, [17.4, -4.8, 22.6, -8, 22.6, 0.4, 17.6, -2.2]);
      fs(ctx, STEEL_L);
      rrect(ctx, 16.6, -5.6, 2, 4, 0.4);
      fs(ctx, '#9aa3b5');
      glob(ctx, 22.6, -3.8, 4.2, RESIN);
      drip(ctx, 21.8, 0.2, a.time, false);
      return;
    }
    case 1: {
      // ведро с дужкой на трубе, велосипедный насос, смола переливается через край
      rrect(ctx, -1.6, 0.6, 3.6, 7.6, 1.2);
      fs(ctx, WOOD);
      rrect(ctx, -4, -2.4, 23, 3.8, 1);
      fs(ctx, STEEL);
      // дужка
      ctx.beginPath();
      ctx.ellipse(1.4, -9.4, 6.6, 3.4, 0, PI, 0);
      tube(ctx, STEEL_D, 0.6);
      poly(ctx, [-4.8, -9.2, 7.6, -9.2, 6.3, -2.2, -3.5, -2.2]);
      fs(ctx, '#aab3c2');
      ctx.fillStyle = STEEL;
      ctx.fillRect(-4.1, -6.4, 10.9, 0.9);
      ctx.fillRect(-3.8, -4.2, 10.3, 0.9);
      rrect(ctx, -5.4, -10, 13.6, 1.6, 0.8);
      fs(ctx, STEEL_L);
      ctx.beginPath();
      ctx.moveTo(-5.2, -9.4);
      ctx.quadraticCurveTo(1.4, -12.6, 8, -9.4);
      ctx.lineTo(7.8, -6.2);
      ctx.quadraticCurveTo(7.2, -4.4, 6.6, -6.2);
      ctx.lineTo(6.5, -8.6);
      ctx.lineTo(-3.6, -8.6);
      ctx.lineTo(-4.1, -7.2);
      ctx.quadraticCurveTo(-4.7, -5.6, -5.3, -7.2);
      ctx.closePath();
      fs(ctx, RESIN);
      ell(ctx, -0.6, -10.6, 1.4, 0.5);
      ctx.fillStyle = RESIN_L;
      ctx.fill();
      // велосипедный насос сбоку ведра
      line(ctx, [10.4, -10.2, 10.4, -12], STEEL_D, 0.8);
      rrect(ctx, 8.6, -12.8, 3.6, 1.2, 0.6);
      fs(ctx, GUN);
      rrect(ctx, 9.2, -10.4, 2.4, 8.2, 1);
      fs(ctx, '#3a7bd5');
      poly(ctx, [18, -2.6, 24.4, -6.4, 24.4, 3.6, 18, 1.6]);
      fs(ctx, STEEL_L);
      glob(ctx, 24.4, -1.4, 5, RESIN);
      drip(ctx, 23.6, 3.4, a.time, false);
      return;
    }
    case 2: {
      // медный бак, рычаг насоса, манометр, широкий раструб
      rrect(ctx, -1.6, 0.6, 3.6, 7.6, 1.2);
      fs(ctx, WOOD_D);
      rrect(ctx, -5, -2.2, 26, 3.8, 1);
      fs(ctx, STEEL_D);
      const pa = Math.sin(a.time * 3) * 1.2;
      ctx.beginPath();
      ctx.moveTo(-4, -9.6);
      ctx.lineTo(4, -12.2 + pa);
      tube(ctx, STEEL_D, 1);
      ell(ctx, 4.4, -12.2 + pa, 1.3, 1.3);
      fs(ctx, RED);
      rrect(ctx, 6, -3.6, 2.6, 1.8, 0.4);
      fs(ctx, GOLD_D);
      rrect(ctx, -7, -10.6, 17, 7.6, 3.8);
      fs(ctx, COPPER);
      ctx.fillStyle = '#a05a2a';
      ctx.fillRect(-3, -10.2, 1.2, 6.8);
      ctx.fillRect(5, -10.2, 1.2, 6.8);
      ctx.fillStyle = '#f0b080';
      ctx.fillRect(-4.6, -9.6, 12, 0.9);
      gauge(ctx, 10.2, -8.6, 2.4, -0.6 + Math.sin(a.time * 2) * 0.4);
      poly(ctx, [20, -2.6, 28, -7.6, 28, 5.2, 20, 1.6]);
      fs(ctx, COPPER);
      rrect(ctx, 19.2, -3.2, 1.8, 5.2, 0.5);
      fs(ctx, GOLD_D);
      glob(ctx, 28, -1.2, 6.4, RESIN);
      drip(ctx, 27.2, 5, a.time, false);
      drip(ctx, 24.6, 3, a.time + 0.45, false);
      return;
    }
    default: {
      // баллон под давлением, два манометра, змеевик, светящиеся капли
      const glow = pulse(a.time, 6);
      rrect(ctx, -1.6, 0.6, 3.6, 7.6, 1.2);
      fs(ctx, GUN);
      rrect(ctx, -6, -2.4, 30, 4, 1.2);
      fs(ctx, GUN);
      ctx.fillStyle = GOLD;
      ctx.fillRect(8, -2, 1.4, 3.2);
      ctx.fillRect(16, -2, 1.4, 3.2);
      ctx.beginPath();
      ctx.moveTo(12, -7.6);
      ctx.bezierCurveTo(19, -12, 20.5, -4, 16.6, -5.2);
      ctx.bezierCurveTo(13.4, -6.4, 15.6, -1.2, 22, -2.2);
      tube(ctx, COPPER, 1.1);
      // штуцеры манометров
      ctx.fillStyle = GOLD_D;
      ctx.fillRect(-5.2, -11.4, 1.2, 1.4);
      ctx.fillRect(2, -11.4, 1.2, 1.4);
      rrect(ctx, -11, -10.6, 21, 7.8, 3.9);
      fs(ctx, '#e03a3a');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-6, -10.2, 2.2, 7);
      ctx.fillStyle = '#ff8a8a';
      ctx.fillRect(-2.8, -9.6, 9, 0.9);
      rrect(ctx, 9.4, -9.2, 3, 4.4, 0.8);
      fs(ctx, GOLD_D);
      const jit = Math.sin(a.time * 29) * 0.25;
      gauge(ctx, -4.6, -12.4, 2.4, -0.2 + jit + a.heat * 0.4);
      gauge(ctx, 2.6, -12.6, 2.1, -0.5 - jit);
      ctx.beginPath();
      ctx.moveTo(23, -2.6);
      ctx.quadraticCurveTo(28, -3, 33, -8.6);
      ctx.lineTo(33, 6.8);
      ctx.quadraticCurveTo(28, 1.8, 23, 1.6);
      ctx.closePath();
      fs(ctx, GOLD);
      halo(ctx, 34, -0.9, 4, 8.6, '#fff3a0', 0.35 + 0.35 * glow);
      glob(ctx, 33, -0.9, 7.6, '#ffc94a');
      drip(ctx, 32.2, 6.4, a.time, true);
      drip(ctx, 28.6, 3.6, a.time + 0.5, true);
      return;
    }
  }
}

// ——— 4. Бензопила «Нежность» ———

/** Шина с цепью: зубья сверху бегут вперёд, снизу — назад; у ржавой части зубьев нет. */
function sawBar(ctx: Ctx, x: number, y: number, w: number, h: number, off: number, rusty: boolean): void {
  rrect(ctx, x, y, w, h, h / 2);
  fs(ctx, rusty ? '#a8907a' : STEEL_L);
  ctx.fillStyle = rusty ? '#8a6a5a' : STEEL;
  ctx.fillRect(x + 1.5, y + h / 2 - 0.4, w - 4, 0.8);
  const sp = 2.4;
  const o = ((off % sp) + sp) % sp;
  ctx.beginPath();
  let n = 0;
  for (let tx = x + 0.6 + o; tx < x + w - 2.4; tx += sp) {
    n++;
    if (rusty && n % 3 === 0) continue;
    ctx.moveTo(tx, y + 0.3);
    ctx.lineTo(tx + 1.5, y - 1.4);
    ctx.lineTo(tx + 1.9, y + 0.3);
  }
  for (let tx = x + w - 0.6 - o; tx > x + 2.4; tx -= sp) {
    ctx.moveTo(tx, y + h - 0.3);
    ctx.lineTo(tx - 1.5, y + h + 1.4);
    ctx.lineTo(tx - 1.9, y + h - 0.3);
  }
  ctx.fillStyle = rusty ? '#8a6a5a' : '#e8ecf2';
  ctx.fill();
  ctx.stroke();
}

/** Задняя рукоять-скоба с дыркой. */
function rearHandle(ctx: Ctx, color: string): void {
  ctx.beginPath();
  ctx.roundRect(-7, -4, 9.5, 8, 3);
  ctx.roundRect(-4.8, -1.8, 5.6, 3.8, 1.4);
  ctx.fillStyle = color;
  ctx.fill('evenodd');
  ctx.stroke();
}

/** Верхняя скоба-ручка над корпусом. */
function topHandle(ctx: Ctx, x0: number, x1: number, top: number, color: string): void {
  ctx.beginPath();
  ctx.moveTo(x0, -6);
  ctx.quadraticCurveTo((x0 + x1) / 2, top, x1, -6);
  tube(ctx, color, 1.3);
}

function saw(ctx: Ctx, a: ArtArgs): void {
  const off = a.spin * 1.6;
  const tail = Math.sin(a.time * 5) * 0.4;
  switch (a.tier) {
    case 0: {
      // ржавая, короткая шина, шнур стартера, сизый дымок
      for (let i = 0; i < 2; i++) {
        const ph = (a.time * 0.7 + i * 0.5) % 1;
        halo(ctx, 1 - ph * 4, -7.5 - ph * 5, 1 + ph * 1.6, 1 + ph * 1.6, '#b8bcc8', 0.75 * (1 - ph));
      }
      sawBar(ctx, 11, -2.4, 11, 4.6, off, true);
      rearHandle(ctx, '#5a4a3a');
      rrect(ctx, 1, -6.4, 12.4, 10, 3);
      fs(ctx, '#b0623a');
      ctx.beginPath();
      ctx.ellipse(4, -3.6, 1.4, 0.9, 0.3, 0, 2 * PI);
      ctx.moveTo(12.4, 1.6);
      ctx.ellipse(11, 1.6, 1.4, 1, 0, 0, 2 * PI);
      ctx.moveTo(4.6, 2);
      ctx.ellipse(3.8, 2, 0.8, 0.6, 0, 0, 2 * PI);
      ctx.fillStyle = '#7a3a1a';
      ctx.fill();
      topHandle(ctx, 3.6, 12, -13.4, '#5a4a3a');
      ribbon(ctx, 7.8, -9.8, 1, '#f0a8c4', tail);
      // наклейка-сердечко отклеилась уголком
      heart(ctx, 7.6, -1, 2.3);
      fs(ctx, '#ff7a96');
      poly(ctx, [8.6, 1, 9.8, -0.4, 10.4, 1.6]);
      fs(ctx, '#ffffff');
      // шнур стартера
      const sw = Math.sin(a.time * 3) * 1.2;
      line(ctx, [4, 3.6, 4.6 + sw * 0.5, 7, 4 + sw, 9.2], '#e8d9b0', 0.5);
      rrect(ctx, 2.4 + sw, 9.2, 3.2, 1.4, 0.7);
      fs(ctx, '#3d4250');
      return;
    }
    case 1: {
      // обычная оранжевая, розовый бантик, сердечко
      sawBar(ctx, 11, -2.6, 16, 5, off, false);
      rearHandle(ctx, GUN);
      rrect(ctx, 1, -6.6, 13, 10.4, 3);
      fs(ctx, '#ff8a2e');
      ctx.fillStyle = '#e06a1a';
      ctx.fillRect(2.4, 1.4, 10, 1.2);
      topHandle(ctx, 3.6, 12.4, -14, GUN);
      ribbon(ctx, 8, -10.2, 1.15, PINK, tail);
      heart(ctx, 7.6, -1.6, 2.4);
      fs(ctx, '#ff4a6a');
      return;
    }
    case 2: {
      // розовая с хромом: длинная шина, выхлопная труба, два сердечка
      sawBar(ctx, 12, -2.8, 20, 5.4, off, false);
      rearHandle(ctx, GUN);
      ctx.beginPath();
      ctx.moveTo(2, -5);
      ctx.lineTo(-1.6, -9);
      tube(ctx, STEEL_L, 1.4);
      rrect(ctx, 1, -7, 13.6, 11, 3.2);
      fs(ctx, '#ff7ab0');
      ctx.fillStyle = '#e0508a';
      ctx.fillRect(2.4, 1.8, 10.6, 1.2);
      ctx.fillStyle = STEEL_L;
      ctx.fillRect(3, -5.4, 9, 0.9);
      topHandle(ctx, 3.6, 13, -14.4, STEEL_D);
      ribbon(ctx, 8.3, -10.6, 1.3, '#ff4a9a', tail);
      heart(ctx, 6.2, -1.6, 2.2);
      fs(ctx, '#ff2f6d');
      heart(ctx, 10.6, -1.2, 1.5);
      fs(ctx, '#ffffff');
      return;
    }
    default: {
      // двойная шина, огонь из выхлопа, сердечки летят
      const glow = pulse(a.time, 6);
      flame(ctx, -1.6, -10.6, -2.3, 4.6 + a.heat * 2, 1.1, a.time);
      flame(ctx, 2, -11.6, -1.9, 4.2 + a.heat * 2, 1, a.time + 0.3);
      ctx.beginPath();
      ctx.moveTo(2, -5);
      ctx.lineTo(-1.2, -10);
      ctx.moveTo(4.6, -5);
      ctx.lineTo(2.4, -11);
      tube(ctx, STEEL_L, 1.4);
      sawBar(ctx, 13, -7.2, 23, 4.6, off, false);
      sawBar(ctx, 13, 1.4, 23, 4.6, -off, false);
      rearHandle(ctx, GOLD_D);
      rrect(ctx, 0.6, -8, 15, 13, 3.6);
      fs(ctx, '#ff3d8e');
      ctx.fillStyle = GOLD;
      ctx.fillRect(2, 2.4, 12.2, 1.4);
      topHandle(ctx, 4, 14, -15, GOLD);
      ribbon(ctx, 9, -11.2, 1.5, '#ff9ad0', tail);
      heart(ctx, 8, -2.2, 2.8);
      fs(ctx, '#ffffff');
      heart(ctx, 8, -2.2, 1.8);
      ctx.fillStyle = `rgba(255,47,109,${0.7 + 0.3 * glow})`;
      ctx.fill();
      for (let i = 0; i < 3; i++) {
        const ph = (a.time * 0.6 + i / 3) % 1;
        ctx.save();
        ctx.globalAlpha *= 1 - ph;
        heart(ctx, 18 + i * 6 + Math.sin(ph * 7 + i) * 1.2, -9 - ph * 6, 1.3);
        fs(ctx, '#ff5fa8');
        ctx.restore();
      }
      return;
    }
  }
}

// ——— 5. Бабушкин тапок ———

/** Путь верха тапка: задник у пятки, край выреза, подъём, носок вперёд по +x. */
function upper(ctx: Ctx): void {
  ctx.beginPath();
  ctx.moveTo(-4.6, 1.2);
  ctx.quadraticCurveTo(-5.8, -2.8, -3.4, -3.8);
  ctx.quadraticCurveTo(2.4, -1.6, 8.4, -4);
  ctx.quadraticCurveTo(15.6, -7.8, 21.6, -4.8);
  ctx.quadraticCurveTo(25, -2.8, 24.4, 1.2);
  ctx.closePath();
}

/** Клетчатый верх: тёмное нутро в вырезе, основа, полосы двух направлений, светлая сетка. */
function plaidUpper(ctx: Ctx, base: string, dark: string, light: string, inside: string): void {
  ell(ctx, 2.6, -3.3, 6.4, 2);
  fs(ctx, inside);
  upper(ctx);
  ctx.fillStyle = base;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.globalAlpha *= 0.5;
  ctx.fillStyle = dark;
  ctx.beginPath();
  for (let x = -4.6; x < 25; x += 3.4) ctx.rect(x, -8, 1.5, 10);
  ctx.fill();
  ctx.beginPath();
  for (let y = -7.2; y < 1.5; y += 3.4) ctx.rect(-6, y, 31, 1.5);
  ctx.fill();
  ctx.globalAlpha /= 0.5;
  ctx.beginPath();
  for (let x = -2.1; x < 25; x += 3.4) {
    ctx.moveTo(x, -8);
    ctx.lineTo(x, 2);
  }
  for (let y = -4.8; y < 1.5; y += 3.4) {
    ctx.moveTo(-6, y);
    ctx.lineTo(25, y);
  }
  ctx.lineWidth *= 0.3;
  ctx.strokeStyle = light;
  ctx.stroke();
  ctx.restore();
  upper(ctx);
  ctx.stroke();
}

/** Подошва толщиной th. */
function sole(ctx: Ctx, th: number, color: string): void {
  ctx.beginPath();
  ctx.moveTo(-4.6, 1.2);
  ctx.lineTo(20, 1.2);
  ctx.quadraticCurveTo(24.8, 1.2, 24.6, 1.2 + th * 0.5);
  ctx.quadraticCurveTo(24.4, 1.2 + th, 20, 1.2 + th);
  ctx.lineTo(-3, 1.2 + th);
  ctx.quadraticCurveTo(-5, 1.2 + th, -4.6, 1.2);
  ctx.closePath();
  fs(ctx, color);
}

/** Пушистая оторочка по краю выреза: кружки вдоль кривой, снаружи общий контур. */
function furCollar(ctx: Ctx, color: string): void {
  ctx.beginPath();
  for (let i = 0; i <= 7; i++) {
    const t = i / 7;
    const u = 1 - t;
    const x = u * u * -3.4 + 2 * u * t * 2.4 + t * t * 8.4;
    const y = u * u * -3.8 + 2 * u * t * -1.6 + t * t * -4;
    ctx.moveTo(x + 1.25, y);
    ctx.arc(x, y, 1.25, 0, 2 * PI);
  }
  const lw = ctx.lineWidth;
  ctx.lineWidth = lw * 2;
  ctx.stroke();
  ctx.lineWidth = lw;
  ctx.fillStyle = color;
  ctx.fill();
}

function slipper(ctx: Ctx, a: ArtArgs): void {
  const bob = Math.sin(a.time * 4) * 0.4;
  switch (a.tier) {
    case 0: {
      // драный красный тапок: подошва «просит каши», из пасти торчат гвозди, заплатка
      const th = 0.22 + a.heat * 0.25 + Math.max(0, Math.sin(a.time * 5)) * 0.12;
      const c = Math.cos(th);
      const s = Math.sin(th);
      poly(ctx, [9, 1.2, 24, 1.2, 9 + 15 * c, 1.2 + 15 * s]);
      ctx.fillStyle = '#5a1a1a';
      ctx.fill();
      rrect(ctx, -4.6, 1.2, 15, 3, 1.4);
      fs(ctx, '#6b4426');
      ctx.save();
      ctx.translate(9, 1.2);
      ctx.rotate(th);
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const x = 4 + i * 3.4;
        ctx.moveTo(x, 0.2);
        ctx.lineTo(x + 0.5, -2.1);
        ctx.lineTo(x + 1, 0.2);
      }
      ctx.fillStyle = STEEL_L;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(11, 0);
      ctx.quadraticCurveTo(15.6, 0, 15.4, 1.5);
      ctx.quadraticCurveTo(15.2, 3, 11, 3);
      ctx.lineTo(0, 3);
      ctx.closePath();
      fs(ctx, '#6b4426');
      ctx.restore();
      plaidUpper(ctx, '#c0564a', '#6a1e1a', '#f2d08c', '#4a2418');
      rrect(ctx, 14.4, -4.4, 4, 3.4, 0.5);
      fs(ctx, '#4a8ac0');
      line(ctx, [15, -5, 15.6, -3.8, 17.4, -5, 18, -3.8], '#f2efe6', 0.4);
      return;
    }
    case 1: {
      // синий в клетку с помпоном
      sole(ctx, 3, '#5a3a20');
      plaidUpper(ctx, '#4a8ac0', '#1e3a6a', '#e8f0ff', '#2a2a4a');
      fluff(ctx, 15.3, -7.4 + bob, 2, 2, 7, '#ffffff');
      return;
    }
    case 2: {
      // фиолетовый: подбитая гвоздиками подошва, меховая оторочка, большой помпон
      sole(ctx, 4.4, '#3b2a1a');
      ctx.beginPath();
      for (let x = -2.4; x < 23; x += 3) {
        ctx.moveTo(x + 0.7, 3.4);
        ctx.arc(x, 3.4, 0.7, 0, 2 * PI);
      }
      ctx.fillStyle = STEEL_L;
      ctx.fill();
      plaidUpper(ctx, '#7a4ac0', '#3a1a6a', '#ffd6f0', '#fff6e8');
      furCollar(ctx, '#fff6e8');
      fluff(ctx, 15.3, -8 + bob, 2.5, 2.5, 8, '#ff9ad0');
      return;
    }
    default: {
      // золотой: ракетный ускоритель у пятки, нимб над помпоном
      const glow = pulse(a.time, 5);
      flame(ctx, -12.8, -2.4, PI, 4 + a.heat * 2.5, 1.5, a.time);
      poly(ctx, [-11.8, -4.4, -13, -6.2, -8.8, -4.4]);
      fs(ctx, RED);
      poly(ctx, [-11.8, -0.4, -13, 1.4, -8.8, -0.4]);
      fs(ctx, RED);
      rrect(ctx, -12.2, -4.8, 9, 4.8, 2.4);
      fs(ctx, '#e8ecf2');
      ctx.fillStyle = RED;
      ctx.fillRect(-8.2, -4.6, 1.3, 4.4);
      sole(ctx, 4, '#b07a1a');
      plaidUpper(ctx, GOLD, '#b07a1a', '#fff8d0', '#fff3a0');
      furCollar(ctx, '#ffffff');
      halo(ctx, 15.3, -8.6, 5.4, 5.4, '#fff3a0', 0.3 + 0.3 * glow);
      fluff(ctx, 15.3, -8 + bob, 2.5, 2.5, 8, '#ffffff');
      ctx.beginPath();
      ctx.ellipse(15.3, -13.4 + bob, 3.8, 1.2, 0, 0, 2 * PI);
      tube(ctx, GOLD, 0.9 + 0.3 * glow);
      twinkle(ctx, 21, -3.4 + bob, 1.8 * glow, '#ffffff');
      twinkle(ctx, 9.4, -9.4 - bob, 1.4 * (1 - glow), '#ffffff');
      return;
    }
  }
}

// ——— 6. Гусь возмездия ———
const FEATHER = '#f7f5ee';
const FEATHER_D = '#e2ddd0';
const BEAK = '#ff9a2e';

/** Голова гуся в своих координатах (центр головы — начало): клюв-«дуло» раскрыт на open, бровь злая. */
function gooseHead(ctx: Ctx, t: number, open: number, time: number): void {
  const glow = pulse(time, 7);
  if (t === 1) {
    // хвосты банданы по ветру — за головой
    const fl = Math.sin(time * 9) * 0.8;
    poly(ctx, [-4.6, -2.2, -9.2, -4 + fl, -8.6, -2 + fl * 0.6]);
    fs(ctx, RED);
    poly(ctx, [-4.6, -1.8, -9, 0.4 - fl, -7.8, 1.4 - fl * 0.6]);
    fs(ctx, RED);
  }
  ell(ctx, 0, 0, 5, 4.4);
  fs(ctx, FEATHER);
  // клюв: нижняя половина опускается, внутри — зубчики
  const lx = 3.4 + 7.4 * Math.cos(open);
  const ly = 1.3 + 7.4 * Math.sin(open);
  poly(ctx, [3.4, 1.3, 11.4, 0.7, lx, ly]);
  ctx.fillStyle = '#7a1a2a';
  ctx.fill();
  poly(ctx, [3, 0.9, lx, ly, 3.2, 3.2]);
  fs(ctx, '#f07a1e');
  ctx.beginPath();
  ctx.moveTo(2.8, -2);
  ctx.quadraticCurveTo(8.6, -2.6, 11.8, 0.7);
  ctx.lineTo(3.2, 1.6);
  ctx.closePath();
  fs(ctx, BEAK);
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const x = 4.2 + i * 1.4;
    ctx.moveTo(x, 1.1);
    ctx.lineTo(x + 0.5, 2.1);
    ctx.lineTo(x + 1, 1.1);
  }
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ell(ctx, 6.4, -0.9, 0.6, 0.3);
  ctx.fillStyle = '#7a3a10';
  ctx.fill();
  // глаз
  if (t === 3) {
    halo(ctx, 0.9, -1.2, 3, 3, '#ff2a2a', 0.35 + 0.4 * glow);
    ell(ctx, 0.9, -1.2, 1.35, 1.35);
    ctx.fillStyle = '#ff2a2a';
    ctx.fill();
    ell(ctx, 1.1, -1.3, 0.55, 0.55);
    ctx.fillStyle = '#fff3a0';
    ctx.fill();
  } else if (t !== 2) {
    ell(ctx, 0.9, -1.2, 1.25, 1.35);
    ctx.fillStyle = '#1e1a16';
    ctx.fill();
    ell(ctx, 1.3, -1.7, 0.4, 0.4);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
  switch (t) {
    case 0: {
      // взъерошенный хохолок и пластырь крест-накрест
      poly(ctx, [-3.4, -3, -5.8, -6.4, -3.2, -4.9, -2.8, -7.4, -1.4, -4.2]);
      fs(ctx, FEATHER);
      ctx.save();
      ctx.translate(-1.2, -3.6);
      ctx.rotate(0.5);
      rrect(ctx, -2, -0.6, 4, 1.2, 0.4);
      fs(ctx, '#f2c08c');
      ctx.rotate(-1.1);
      rrect(ctx, -2, -0.6, 4, 1.2, 0.4);
      fs(ctx, '#f2c08c');
      ctx.restore();
      line(ctx, [-2.6, -4, 3, -2], OUT, 1.5);
      return;
    }
    case 1: {
      // бандана в горошек натянута на брови
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.3, 4.7, 0, PI + 0.5, 2 * PI - 0.36);
      ctx.closePath();
      fs(ctx, RED);
      ctx.beginPath();
      ctx.arc(-1.8, -3.4, 0.55, 0, 2 * PI);
      ctx.moveTo(2.4, -3.3);
      ctx.arc(1.85, -3.3, 0.55, 0, 2 * PI);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ell(ctx, -4.8, -2, 1.2, 1.2);
      fs(ctx, RED);
      line(ctx, [-2.4, -3, 3.2, -1.7], OUT, 1.5);
      return;
    }
    case 2: {
      // армейская каска и тёмные очки со злым скосом
      ctx.beginPath();
      ctx.ellipse(-0.4, -2, 5.6, 5, 0, PI, 0);
      ctx.closePath();
      fs(ctx, '#5a7a3a');
      rrect(ctx, -6.6, -2.7, 12.6, 1.5, 0.7);
      fs(ctx, '#4a6a2e');
      line(ctx, [-4, -1.2, -3.6, 2.2], '#1e1a16', 0.6);
      poly(ctx, [-1.6, -1.8, 4, -0.6, 3.4, 1.1, -0.8, 0.8]);
      fs(ctx, '#1e1a16');
      line(ctx, [-0.2, -0.9, 1.6, -0.4], '#ffffff', 0.45);
      return;
    }
    default: {
      // корона с рубином и злая бровь над горящим глазом
      poly(ctx, [-3.8, -3.4, -4.3, -8.4, -2, -6, 0, -9.4, 2, -6, 4, -8.4, 3.4, -3.4]);
      fs(ctx, GOLD);
      ell(ctx, 0, -4.6, 0.8, 0.8);
      ctx.fillStyle = RED;
      ctx.fill();
      line(ctx, [-2.6, -3, 3, -1.8], OUT, 1.5);
      return;
    }
  }
}

function goose(ctx: Ctx, a: ArtArgs): void {
  const t = a.tier;
  const hx = 22 + t + a.heat * 3;
  const hy = -4;
  const sw = Math.sin(a.time * 4) * 0.6;
  // лапы болтаются
  ctx.beginPath();
  ctx.moveTo(-5.4, 5);
  ctx.lineTo(-5.8 + sw, 9);
  ctx.moveTo(-1.8, 5.6);
  ctx.lineTo(-1.6 + sw, 9.4);
  tube(ctx, BEAK, 0.9);
  ctx.beginPath();
  ctx.moveTo(-5.8 + sw, 8.6);
  ctx.lineTo(-8.8 + sw, 10.6);
  ctx.lineTo(-4.6 + sw, 10.8);
  ctx.closePath();
  ctx.moveTo(-1.6 + sw, 9);
  ctx.lineTo(-4.6 + sw, 11);
  ctx.lineTo(-0.4 + sw, 11.2);
  ctx.closePath();
  fs(ctx, BEAK);
  // хвост
  poly(ctx, [-11, -1.6, -15, -3.8, -14, -0.6, -15.4, 1.6, -11, 3]);
  fs(ctx, FEATHER);
  if (t === 3) {
    // реактивный ранец на спине
    flame(ctx, -11.6, -8, PI + 0.2, 4.4 + a.heat * 2, 1.3, a.time);
    rrect(ctx, -12, -10.8, 11, 3.6, 1.8);
    fs(ctx, STEEL_L);
    rrect(ctx, -11, -7.6, 9, 3, 1.5);
    fs(ctx, STEEL);
  }
  ell(ctx, -3, 1, 10, 6.4);
  fs(ctx, FEATHER);
  // крыло
  ctx.beginPath();
  ctx.moveTo(-9.6, -1);
  ctx.quadraticCurveTo(-3, -5.4, 4.4, -1.4);
  ctx.quadraticCurveTo(1.6, 3.6, -5, 3.8);
  ctx.lineTo(-7, 2.4);
  ctx.lineTo(-9.4, 3.2);
  ctx.lineTo(-8.6, 1.4);
  ctx.lineTo(-11, 1.2);
  ctx.closePath();
  fs(ctx, FEATHER_D);
  if (t === 3) line(ctx, [-8, -6, -6, 4], '#3b2a1a', 1);
  // шея — «ствол»
  ctx.beginPath();
  ctx.moveTo(1.6, -3.4);
  ctx.quadraticCurveTo(11, -7.6, hx - 1, hy - 3.2);
  ctx.lineTo(hx - 1, hy + 2.8);
  ctx.quadraticCurveTo(12, -0.4, 5, 4);
  ctx.closePath();
  fs(ctx, FEATHER);
  ctx.save();
  ctx.translate(hx, hy);
  gooseHead(ctx, t, 0.14 + a.heat * 0.55, a.time);
  ctx.restore();
  if (t === 0) {
    // выпавшее перо улетает
    const ph = (a.time * 0.5) % 1;
    ctx.save();
    ctx.globalAlpha *= 1 - ph;
    ell(ctx, -6 - ph * 6, -7 - ph * 4, 1.6, 0.6, Math.sin(ph * 9) * 0.6);
    fs(ctx, FEATHER);
    ctx.restore();
  }
}

// ——— 7. Сосулька судьбы ———
const ICE = '#bfeaff';
const ICE_L = '#f0fbff';
const ICE_D = '#7cc8ef';

/** Варежка натянута на торец посоха: пальцы назад, большой палец вверх, манжета в резинку. */
function mitten(ctx: Ctx): void {
  ell(ctx, -6.6, -3.6, 1.4, 2.4, -0.5);
  fs(ctx, RED);
  rrect(ctx, -13.2, -3.2, 11, 6.4, 3.2);
  fs(ctx, RED);
  // вязка: две белые полосы с горошинами между ними и петельки «ёлочкой»
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-9.9, -2.8, 0.8, 5.6);
  ctx.fillRect(-5.9, -2.8, 0.8, 5.6);
  ctx.beginPath();
  ctx.arc(-7.5, -1.6, 0.55, 0, 2 * PI);
  ctx.moveTo(-6.95, 1.6);
  ctx.arc(-7.5, 1.6, 0.55, 0, 2 * PI);
  ctx.moveTo(-6.95, 0);
  ctx.arc(-7.5, 0, 0.55, 0, 2 * PI);
  ctx.fill();
  ctx.beginPath();
  for (let i = 0; i < 2; i++) {
    const y = -1.2 + i * 2.4;
    ctx.moveTo(-12, y - 0.7);
    ctx.lineTo(-11.2, y);
    ctx.lineTo(-12, y + 0.7);
    ctx.moveTo(-4.2, y - 0.7);
    ctx.lineTo(-3.4, y);
    ctx.lineTo(-4.2, y + 0.7);
  }
  const lw = ctx.lineWidth;
  const ss = ctx.strokeStyle;
  ctx.lineWidth = lw * 0.4;
  ctx.strokeStyle = 'rgba(80,10,10,0.6)';
  ctx.stroke();
  ctx.strokeStyle = ss;
  // манжета в резинку
  rrect(ctx, -2.8, -3.7, 2.8, 7.4, 1);
  fs(ctx, '#f2efe6');
  ctx.beginPath();
  ctx.moveTo(-2.4, -1.4);
  ctx.lineTo(-0.4, -1.4);
  ctx.moveTo(-2.4, 1.4);
  ctx.lineTo(-0.4, 1.4);
  ctx.stroke();
  ctx.lineWidth = lw;
}

/** Сосулька от основания x0 (полувысота h) до острия x1. */
function spike(ctx: Ctx, x0: number, h: number, x1: number): void {
  const d = x1 - x0;
  ctx.beginPath();
  ctx.moveTo(x0, -h);
  ctx.lineTo(x0 + d * 0.3, -h * 0.8);
  ctx.lineTo(x0 + d * 0.45, -h * 0.86);
  ctx.lineTo(x1, -0.2);
  ctx.lineTo(x1 - 0.4, 0.3);
  ctx.lineTo(x0 + d * 0.6, h * 0.5);
  ctx.lineTo(x0 + d * 0.42, h * 0.72);
  ctx.lineTo(x0 + d * 0.26, h * 0.6);
  ctx.lineTo(x0 + d * 0.14, h);
  ctx.lineTo(x0, h * 0.9);
  ctx.closePath();
  fs(ctx, ICE);
  poly(ctx, [x0 + 0.6, h * 0.3, x1 - 1, 0.1, x0 + d * 0.42, h * 0.6, x0 + d * 0.14, h * 0.8, x0 + 0.6, h * 0.8]);
  ctx.fillStyle = ICE_D;
  ctx.fill();
  line(ctx, [x0 + 1.2, -h * 0.5, x0 + d * 0.62, -h * 0.25], ICE_L, 0.8);
}

/** Кристалл-призма из (x, y) по углу ang, длина l, полуширина w. */
function crystal(ctx: Ctx, x: number, y: number, ang: number, l: number, w: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(0, -w);
  ctx.lineTo(l * 0.72, -w);
  ctx.lineTo(l, 0);
  ctx.lineTo(l * 0.72, w);
  ctx.lineTo(0, w);
  ctx.closePath();
  fs(ctx, ICE);
  ctx.fillStyle = ICE_L;
  ctx.fillRect(l * 0.15, -w * 0.6, l * 0.5, w * 0.45);
  ctx.restore();
}

/** Снежинка из трёх палочек. */
function flake(ctx: Ctx, x: number, y: number, r: number, rot: number): void {
  ctx.beginPath();
  for (let k = 0; k < 3; k++) {
    const c = Math.cos(rot + (k * PI) / 3) * r;
    const s = Math.sin(rot + (k * PI) / 3) * r;
    ctx.moveTo(x - c, y - s);
    ctx.lineTo(x + c, y + s);
  }
  tube(ctx, '#ffffff', r * 0.34);
}

function icicle(ctx: Ctx, a: ArtArgs): void {
  const orb = a.time * 2.2;
  switch (a.tier) {
    case 0: {
      // кривая палка с сучком, сосулька примотана бечёвкой и подтекает
      poly(ctx, [-12, -0.6, -4, -1.3, 4, -0.5, 11, -1.5, 11.4, 1, 4, 1.7, -4, 0.9, -12, 1.6]);
      fs(ctx, WOOD);
      poly(ctx, [3, -0.6, 5.4, -4.6, 6.2, -4.2, 4.4, -0.6]);
      fs(ctx, WOOD);
      ell(ctx, 6.6, -5.6, 1.5, 0.8, -0.6);
      fs(ctx, '#c8a040');
      mitten(ctx);
      // дырка на пальцах
      ell(ctx, -11.6, 1, 0.9, 0.7);
      ctx.fillStyle = '#3b2a1a';
      ctx.fill();
      spike(ctx, 10, 3.6, 25);
      rrect(ctx, 9.4, -2.6, 2.8, 5.2, 0.6);
      fs(ctx, '#c8a878');
      const ph = (a.time * 0.9) % 1;
      ell(ctx, 17, 2.4 + ph * ph * 8, 0.7, 0.9 + ph * 0.3);
      fs(ctx, '#8ad8ff');
      return;
    }
    case 1: {
      // ровный посох, сосулька с двумя кристаллами, кружит снежинка
      rrect(ctx, -12, -1.2, 23, 2.4, 1.2);
      fs(ctx, WOOD);
      mitten(ctx);
      crystal(ctx, 12, -2, -0.75, 6, 1.2);
      crystal(ctx, 12, 2, 0.7, 5, 1.1);
      spike(ctx, 11, 4.2, 29);
      rrect(ctx, 9.6, -2, 2, 4, 0.6);
      fs(ctx, STEEL_L);
      flake(ctx, 20 + Math.cos(orb) * 9, Math.sin(orb) * 8, 1.6, a.time * 3);
      return;
    }
    case 2: {
      // посох с серебром, гроздь кристаллов, морозное сияние
      const glow = pulse(a.time, 4);
      halo(ctx, 22, 0, 13, 8.5, ICE_L, 0.18 + 0.15 * glow);
      rrect(ctx, -12, -1.3, 24, 2.6, 1.3);
      fs(ctx, '#6b4426');
      ctx.fillStyle = STEEL_L;
      ctx.fillRect(4, -1.3, 1.2, 2.6);
      mitten(ctx);
      crystal(ctx, 12.4, -2.4, -1.05, 7, 1.3);
      crystal(ctx, 12.4, 2.4, 0.95, 6.4, 1.2);
      crystal(ctx, 14, -3, -0.42, 8, 1.2);
      crystal(ctx, 14, 3, 0.4, 7, 1.2);
      spike(ctx, 11.6, 4.8, 33);
      rrect(ctx, 10, -2.2, 2.2, 4.4, 0.6);
      fs(ctx, STEEL_L);
      flake(ctx, 22 + Math.cos(orb) * 11, Math.sin(orb) * 9, 1.8, a.time * 3);
      return;
    }
    default: {
      // огромный кристалл с вмёрзшей рыбой, корона из кристаллов, две снежинки
      const glow = pulse(a.time, 4);
      halo(ctx, 25, 0, 17, 11.5, ICE_L, 0.25 + 0.25 * glow);
      rrect(ctx, -12, -1.3, 24, 2.6, 1.3);
      fs(ctx, '#5a3a20');
      ctx.fillStyle = GOLD;
      ctx.fillRect(4, -1.3, 1.2, 2.6);
      mitten(ctx);
      crystal(ctx, 12, -3, -1.15, 8, 1.4);
      crystal(ctx, 12, 3, 1.1, 7.6, 1.4);
      crystal(ctx, 14, -5, -0.6, 9, 1.3);
      crystal(ctx, 14, 5, 0.6, 9, 1.3);
      poly(ctx, [11, -6.4, 17, -8.4, 31, -6.4, 39, 0, 31, 6.4, 17, 8.4, 11, 6.4]);
      fs(ctx, ICE);
      // рыба внутри
      const lw = ctx.lineWidth;
      ctx.lineWidth = lw * 0.7;
      poly(ctx, [19.4, 0.4, 16, -2.8, 16.8, 0.4, 16, 3.6]);
      fs(ctx, '#8aa4ba');
      ell(ctx, 24.4, 0.4, 5.6, 2.8);
      fs(ctx, '#9ab8cc');
      ell(ctx, 27.4, -0.4, 1.5, 1.5);
      fs(ctx, '#ffffff');
      ell(ctx, 27.7, -0.3, 0.45, 0.45);
      ctx.fillStyle = '#1e1a16';
      ctx.fill();
      ell(ctx, 29.6, 1, 0.6, 0.7);
      ctx.stroke();
      ctx.lineWidth = lw;
      // лёд поверх рыбы: дымка и грани
      ctx.save();
      ctx.globalAlpha *= 0.35;
      poly(ctx, [11, -6.4, 17, -8.4, 31, -6.4, 39, 0, 31, 6.4, 17, 8.4, 11, 6.4]);
      ctx.fillStyle = ICE_L;
      ctx.fill();
      ctx.restore();
      line(ctx, [17, -8.4, 22, 0, 17, 8.4], ICE_L, 0.6);
      line(ctx, [31, -6.4, 35, 0, 31, 6.4], ICE_L, 0.6);
      line(ctx, [13, -5, 30, -5.4], '#ffffff', 0.9);
      rrect(ctx, 10, -2.4, 2.4, 4.8, 0.6);
      fs(ctx, GOLD);
      flake(ctx, 25 + Math.cos(orb) * 14, Math.sin(orb) * 11, 2, a.time * 3);
      flake(ctx, 25 - Math.cos(orb * 0.8) * 12, -Math.sin(orb * 0.8) * 9, 1.5, -a.time * 2);
      return;
    }
  }
}

export const SET_A: Record<string, WeaponArtDef> = {
  acorn: { len: [18, 24, 30, 36], draw: acorn },
  bow: { len: [22, 27, 31, 40], draw: bow },
  resin: { len: [23, 25, 29, 34], draw: resin },
  saw: { len: [22, 27, 32, 36], draw: saw },
  slipper: { len: [24, 24, 25, 25], draw: slipper },
  goose: { len: [34, 35, 36, 37], draw: goose },
  icicle: { len: [25, 29, 33, 39], draw: icicle },
};
