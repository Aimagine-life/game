// Рисунки оружия, набор B: Розетка Зевса, Микроволновка, Кот в мешке, Меч-кладенец, Дискошар, Бластер.
import { OUT, ell, fs, line, poly, rrect, type ArtArgs, type WeaponArtDef } from './kit';

type C = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

// общие цвета
const WOOD = '#a8743f';
const WOOD_D = '#7a4f28';
const CREAM = '#f2ede0';
const CREAM_D = '#cfc6b0';
const GOLD = '#ffd23f';
const GOLD_D = '#d9a21b';
const STEEL = '#c4cad6';
const STEEL_D = '#8a93a6';
const TAPE = '#b8bcc4';
const DARK = '#24160f';
const RED = '#e0453a';

// ─── общие помощники ───

/** Псевдослучайное 0–1 по зерну — дрожание молний. */
function rnd(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Залить текущий путь полупрозрачно — свечение без обводки. */
function glow(ctx: C, color: string, alpha: number): void {
  const ga = ctx.globalAlpha;
  ctx.globalAlpha = ga * Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = color;
  ctx.fill();
  ctx.globalAlpha = ga;
}

/** Толстый шнур с контуром: из (x0,y0) в (x1,y1) через (cx,cy). */
function cord(ctx: C, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, color: string, w: number): void {
  const lw = ctx.lineWidth;
  const ss = ctx.strokeStyle;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(cx, cy, x1, y1);
  ctx.lineWidth = w + lw * 2;
  ctx.stroke();
  ctx.lineWidth = w;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.lineWidth = lw;
  ctx.strokeStyle = ss;
}

/** Молния-зигзаг из (x0,y0) в (x1,y1): n изломов размахом amp, seed меняет рисунок. Цветной ореол и белая сердцевина. */
function bolt(ctx: C, x0: number, y0: number, x1: number, y1: number, n: number, amp: number, seed: number, color: string, w: number): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const l = Math.hypot(dx, dy) || 1;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  for (let i = 1; i < n; i++) {
    const o = (rnd(seed * 7.3 + i) - 0.5) * 2 * amp;
    ctx.lineTo(x0 + (dx * i) / n - (dy / l) * o, y0 + (dy * i) / n + (dx / l) * o);
  }
  ctx.lineTo(x1, y1);
  const lw = ctx.lineWidth;
  const ss = ctx.strokeStyle;
  ctx.lineWidth = w * 2.6;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.lineWidth = w;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.lineWidth = lw;
  ctx.strokeStyle = ss;
}

/** Вилка: корпус и два штыря вдоль +x, повёрнута на rot. */
function plug(ctx: C, x: number, y: number, rot: number, body: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.rect(1.4, -1.9, 2.8, 1);
  ctx.rect(1.4, 0.9, 2.8, 1);
  fs(ctx, STEEL);
  rrect(ctx, -2.4, -2.5, 4.2, 5, 1.4);
  fs(ctx, body);
  ctx.restore();
}

/** Звёздочка-искра о четырёх лучах, без контура. */
function sparkle(ctx: C, x: number, y: number, r: number, color: string): void {
  if (r < 0.25) return;
  const q = r * 0.26;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + q, y - q);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x + q, y + q);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - q, y + q);
  ctx.lineTo(x - r, y);
  ctx.lineTo(x - q, y - q);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

const TAG = [0, 0, 2.4, 1.8, 2.4, 8, -2.4, 8, -2.4, 1.8];

/** Бирка на верёвочке из (x,y), качается. mark: 0 — каракули цены, 1 — цена зачёркнута, новая ниже, 2 — бирка перечёркнута крест-накрест. */
function tag(ctx: C, x: number, y: number, time: number, s: number, mark: number, paper: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(time * 2.6) * 0.3);
  line(ctx, [0, 0, 0, 3.2], '#8a6a3a', 0.45);
  ctx.translate(0, 3.2);
  ctx.rotate(0.3);
  ctx.scale(s, s);
  ctx.lineWidth /= s;
  poly(ctx, TAG);
  fs(ctx, paper);
  ctx.fillStyle = OUT;
  ctx.fillRect(-0.45, 1.4, 0.9, 0.9);
  line(ctx, [-1.5, 4, -0.8, 3.3, 0, 4.1, 0.8, 3.3, 1.5, 4], OUT, 0.42);
  line(ctx, [-1.5, 6.1, -0.5, 5.6, 0.5, 6.3, 1.3, 5.8], OUT, 0.42);
  if (mark === 1) {
    line(ctx, [-1.9, 3.9, 1.9, 3.5], RED, 0.55);
    line(ctx, [-1.5, 7.2, -0.6, 6.7, 0.3, 7.3, 1.2, 6.8], RED, 0.42);
  } else if (mark === 2) {
    line(ctx, [-1.9, 2.6, 1.9, 7.5], RED, 0.65);
    line(ctx, [1.9, 2.6, -1.9, 7.5], RED, 0.65);
  }
  ctx.restore();
}

// ─── 1. Розетка Зевса ───

const BOLT_ORN = [0, 0, -3, -5.6, -0.6, -5.3, -3.2, -11.5, 4, -4, 1.2, -4.2, 3, 0];

/** Круглое гнездо розетки: две дырки смотрят испуганными глазами. */
function socket(ctx: C, x: number, y: number, r: number, face: string): void {
  ell(ctx, x, y, r, r);
  fs(ctx, face);
  ctx.fillStyle = OUT;
  ctx.beginPath();
  ctx.ellipse(x - r * 0.38, y, r * 0.16, r * 0.27, 0, 0, TAU);
  ctx.moveTo(x + r * 0.54, y);
  ctx.ellipse(x + r * 0.38, y, r * 0.16, r * 0.27, 0, 0, TAU);
  ctx.fill();
}

/** Лавровый венок вокруг (x,y): листья по кругу с тонкой обводкой, спереди разрыв, сзади лента. */
function wreath(ctx: C, x: number, y: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const th = 0.8 + i * ((TAU - 1.6) / 9);
    const rr = r + (i % 2 ? 1.3 : 0);
    const lx = x + Math.cos(th) * rr;
    const ly = y + Math.sin(th) * rr;
    const rot = th + Math.PI / 2 + (i % 2 ? 0.6 : -0.6);
    ctx.moveTo(lx + 2.4 * Math.cos(rot), ly + 2.4 * Math.sin(rot));
    ctx.ellipse(lx, ly, 2.4, 1.05, rot, 0, TAU);
  }
  const lw = ctx.lineWidth;
  ctx.lineWidth = lw * 0.55;
  fs(ctx, '#6cc04a');
  ctx.lineWidth = lw;
  // красная лента сзади
  poly(ctx, [x - r - 0.6, y + 1, x - r - 2.6, y + 4.4, x - r - 0.8, y + 3.8, x - r + 0.6, y + 5.2]);
  fs(ctx, RED);
}

/** Удлинитель на палке (ступени 1–2); fancy — лавры, золото и молнии-украшения. */
function extension(ctx: C, a: ArtArgs, fancy: boolean, sw: number, seed: number, crackle: boolean): void {
  const pulse = 0.5 + 0.5 * Math.sin(a.time * 7);
  if (fancy) {
    // ореол и молнии-украшения веером сзади
    ell(ctx, 27, 0, 7 + a.heat * 4, 8 + a.heat * 3);
    glow(ctx, '#f0e4ff', 0.22 + 0.15 * pulse + 0.4 * a.heat);
    ctx.save();
    ctx.translate(7, -3.6);
    ctx.rotate(-0.65);
    poly(ctx, BOLT_ORN);
    fs(ctx, GOLD);
    ctx.restore();
    ctx.save();
    ctx.translate(7, 3.6);
    ctx.scale(1, -1);
    ctx.rotate(-0.65);
    poly(ctx, BOLT_ORN);
    fs(ctx, GOLD);
    ctx.restore();
  }
  // шнур назад к вилке
  const wire = fancy ? GOLD : CREAM;
  cord(ctx, 4.5, 2.5, -2, 12, -8 + sw, 8.5, wire, 1.3);
  plug(ctx, -9.5 + sw, 8, Math.PI - 0.6 + sw * 0.2, wire);
  // палка-ручка
  rrect(ctx, -6, -1.8, 12, 3.6, 1);
  fs(ctx, fancy ? WOOD_D : WOOD);
  // корпус удлинителя
  rrect(ctx, 4, -4.5, 28, 9, 3);
  fs(ctx, fancy ? '#fff6e0' : CREAM);
  ctx.fillStyle = fancy ? GOLD : CREAM_D;
  ctx.fillRect(6, 2.3, 24, 1.5);
  // клавиша с огоньком
  rrect(ctx, 5.4, -6.9, 4.4, 2.6, 1);
  fs(ctx, RED);
  ctx.fillStyle = `rgba(255,220,200,${0.4 + 0.6 * pulse})`;
  ctx.fillRect(6.4, -6.2, 2.4, 1);
  if (fancy) wreath(ctx, 27, -0.2, 4.6);
  socket(ctx, 8.2, -0.2, 2.8, CREAM_D);
  socket(ctx, 17, -0.2, 2.8, CREAM_D);
  socket(ctx, 27, -0.2, 2.8, fancy ? GOLD : CREAM_D);
  if (fancy) bolt(ctx, 10.5, -1.5, 14.6, -1.5, 3, 1.2, seed, '#c9a0ff', 0.4);
  if (crackle) bolt(ctx, 29, -0.2, 34, -1 + sw, 3, 1.3, seed + 3, fancy ? '#c9a0ff' : '#bff0ff', 0.5);
}

function zeus(ctx: C, a: ArtArgs): void {
  const sw = Math.sin(a.time * 3.1);
  const seed = Math.floor(a.time * 14);
  const crackle = a.heat > 0.05 || seed % 4 === 0;
  switch (a.tier) {
    case 0: {
      // шнур с вилкой болтается под розеткой
      cord(ctx, 15, 4.5, 16 + sw, 11.5, 10 + sw * 1.5, 10.5, CREAM, 1.2);
      plug(ctx, 8.6 + sw * 1.5, 10.2, Math.PI + 0.25 + sw * 0.2, CREAM);
      // доска-рукоять
      rrect(ctx, -6, -2, 19, 4, 0.8);
      fs(ctx, WOOD);
      line(ctx, [-4, -0.5, 3, -0.7, 9, 0.1], WOOD_D, 0.45);
      // накладка розетки, прибита криво; дёргается при выстреле
      ctx.save();
      ctx.translate(16.5, 0);
      ctx.rotate(-0.14 + a.heat * 0.2);
      rrect(ctx, -5, -5.2, 10, 10.4, 2);
      fs(ctx, CREAM);
      socket(ctx, 0, 0, 3.4, CREAM_D);
      ctx.fillStyle = '#6b6b6b';
      ctx.fillRect(-4.3, -4.4, 1.3, 1.3);
      ctx.fillRect(3, 3.1, 1.3, 1.3);
      ctx.restore();
      if (crackle) bolt(ctx, 19, 0, 23.5, -1.5 + sw, 3, 1.2, seed, '#ffe14a', 0.5);
      return;
    }
    case 1:
      extension(ctx, a, false, sw, seed, crackle);
      return;
    case 2:
      extension(ctx, a, true, sw, seed, crackle);
      return;
    default: {
      // Капитель греческой колонны с розетками и контактами-шарами
      const pulse = 0.5 + 0.5 * Math.sin(a.time * 9);
      // золотой шнур с вилкой от базы
      cord(ctx, -11, 4, -15, 11, -9 + sw, 12, GOLD, 1.4);
      plug(ctx, -7.6 + sw, 12, 0.1 + sw * 0.2, GOLD);
      // сияние вокруг контактов
      ell(ctx, 29, 0, 9 + a.heat * 5, 12 + a.heat * 3);
      glow(ctx, '#bff0ff', 0.2 + 0.15 * pulse + 0.45 * a.heat);
      // база колонны
      rrect(ctx, -13, -5.8, 3.4, 11.6, 1.4);
      fs(ctx, GOLD);
      // мраморный ствол с каннелюрами
      rrect(ctx, -10, -4.2, 24, 8.4, 0.8);
      fs(ctx, '#f3eee2');
      ctx.fillStyle = '#ddd3bd';
      ctx.fillRect(-9.4, 1.4, 22.8, 2.2);
      line(ctx, [-8, -2, 12, -2], '#cbbf9f', 0.6);
      line(ctx, [-8, 0.4, 12, 0.4], '#cbbf9f', 0.6);
      line(ctx, [-8, 2.6, 12, 2.6], '#cbbf9f', 0.6);
      // эхин и волюты
      rrect(ctx, 13, -6.4, 4, 12.8, 1.5);
      fs(ctx, GOLD_D);
      ell(ctx, 15.6, -9, 3.5, 3.5);
      fs(ctx, GOLD);
      ell(ctx, 15.6, 9, 3.5, 3.5);
      fs(ctx, GOLD);
      ctx.beginPath();
      ctx.arc(16, -8.6, 1.6, 0.3, 4.8);
      ctx.moveTo(17.3, 9.8);
      ctx.arc(16, 8.6, 1.6, -0.3, -4.8, true);
      ctx.stroke();
      // абака с тремя розетками
      rrect(ctx, 17.5, -12.5, 6.5, 25, 1.8);
      fs(ctx, GOLD);
      socket(ctx, 20.75, -7.4, 2.4, CREAM);
      socket(ctx, 20.75, 0, 2.4, CREAM);
      socket(ctx, 20.75, 7.4, 2.4, CREAM);
      // контакты-шары
      ctx.beginPath();
      ctx.rect(24, -6.2, 5.5, 1.6);
      ctx.rect(24, 4.6, 5.5, 1.6);
      fs(ctx, GOLD_D);
      ell(ctx, 30.5, -5.4, 2.3, 2.3);
      fs(ctx, GOLD);
      ell(ctx, 30.5, 5.4, 2.3, 2.3);
      fs(ctx, GOLD);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(29.4, -6.8, 1, 1);
      ctx.fillRect(29.4, 4, 1, 1);
      // дуги трещат между контактами
      bolt(ctx, 30.5, -3.2, 30.5, 3.2, 4, 1.6 + pulse, seed, '#5ad0ff', 0.55);
      bolt(ctx, 31.5, -4, 32, 4, 3, 2.4, seed + 11, '#c9a0ff', 0.4);
      if (a.heat > 0.05) bolt(ctx, 31, 0, 40, -1 + sw * 2, 4, 2, seed + 5, '#ffffff', 0.7);
      return;
    }
  }
}

// ─── 2. Микроволновка «Разогрев» ───

const MICRO0 = [-7, -7.4, 3.5, -8, 5.5, -6.3, 7.5, -8.1, 19, -7.6, 19.5, -1.2, 18.6, 0.4, 19.4, 5.8, -6.6, 6.2, -7.3, 0];

/** Распахнутая к зрителю дверца: петли по краю (0,0)…(0,−h), свободный край ближе и потому выше. */
function microDoor(ctx: C, h: number, w: number, frame: string, glass: string): void {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -h);
  ctx.lineTo(w, -h - 2);
  ctx.lineTo(w, 2);
  ctx.closePath();
  fs(ctx, frame);
  ctx.beginPath();
  ctx.moveTo(1.2, -1.3);
  ctx.lineTo(1.2, -h + 1.3);
  ctx.lineTo(w - 1.3, -h - 0.8);
  ctx.lineTo(w - 1.3, 0.8);
  ctx.closePath();
  fs(ctx, glass);
}

/** Грустная мордочка: две точки-глаза и рот скобкой вниз. */
function sadFace(ctx: C, x: number, y: number, k: number): void {
  ctx.fillStyle = OUT;
  ctx.fillRect(x - 1.2 * k, y - 0.7 * k, 0.65 * k, 0.75 * k);
  ctx.fillRect(x + 0.55 * k, y - 0.7 * k, 0.65 * k, 0.75 * k);
  const lw = ctx.lineWidth;
  ctx.lineWidth = 0.4 * k;
  ctx.beginPath();
  ctx.arc(x, y + 1.2 * k, 0.65 * k, Math.PI + 0.6, -0.6);
  ctx.stroke();
  ctx.lineWidth = lw;
}

/** Тарелка в камере и еда на ней, крутится по spin: грустная сосиска или курица. */
function microFood(ctx: C, cx: number, py: number, pr: number, spin: number, chicken: boolean): void {
  ell(ctx, cx, py, pr, pr * 0.24);
  fs(ctx, '#dfe6f2');
  const c = Math.cos(spin);
  const s = Math.sin(spin);
  if (!chicken) {
    const w = 3 + 5 * Math.abs(c);
    const x = cx + s * 0.9;
    rrect(ctx, x - w / 2, py - 3.9, w, 3.4, 1.7);
    fs(ctx, '#d9735a');
    ctx.fillStyle = '#f0a08a';
    ctx.fillRect(x - w / 2 + 1, py - 3.1, w - 2, 0.6);
    if (c > -0.2) sadFace(ctx, x, py - 2.2, 0.75);
    return;
  }
  // курица: две ножки торчат вверх, тушка и печальные глаза
  const lx = 1.7 * c;
  ell(ctx, cx - lx, py - 5.4, 1.1, 2, -0.35);
  fs(ctx, '#c9702a');
  ell(ctx, cx + lx, py - 5.4, 1.1, 2, 0.35);
  fs(ctx, '#c9702a');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx - lx - 1.6, py - 8, 1.1, 1.1);
  ctx.fillRect(cx + lx + 0.5, py - 8, 1.1, 1.1);
  ell(ctx, cx, py - 2.8, 2.5 + 1.2 * Math.abs(c), 2.5);
  fs(ctx, '#d98a3a');
  ctx.fillStyle = '#f0b060';
  ctx.fillRect(cx - 1.4, py - 4.4, 2, 0.7);
  if (c > -0.2) sadFace(ctx, cx + s * 0.8, py - 2.4, 0.75);
}

function micro(ctx: C, a: ArtArgs): void {
  const sw = Math.sin(a.time * 2.7);
  const pulse = 0.5 + 0.5 * Math.sin(a.time * 6);
  switch (a.tier) {
    case 0: {
      // Мятая, дверца отвалилась и висит на одной петле
      cord(ctx, -6.5, 3, -11, 9, -7 + sw, 11, '#555a63', 1.1);
      plug(ctx, -5.6 + sw, 11, 0.4 + sw * 0.2, '#555a63');
      poly(ctx, MICRO0);
      fs(ctx, '#e6dfcc');
      rrect(ctx, -5.6, -6, 5, 10.4, 1);
      fs(ctx, '#bdb59f');
      ell(ctx, -3.1, -2.8, 1.5, 1.5);
      fs(ctx, '#7a7a7a');
      ctx.fillStyle = OUT;
      ctx.fillRect(-4.3, 1, 2.4, 1.1);
      // камера
      rrect(ctx, 0.8, -6.2, 16.6, 10.6, 1.2);
      fs(ctx, DARK);
      ell(ctx, 9.1, -1.4, 7, 4.2);
      glow(ctx, '#ffcf6a', 0.12 + 0.5 * a.heat);
      microFood(ctx, 9.1, 2.6, 6, a.spin, false);
      // вмятина
      line(ctx, [4, -7.4, 6, -5.6, 8, -7.4], '#b8b09a', 0.5);
      // дверца на одной петле
      ctx.save();
      ctx.translate(19.2, 5.4);
      ctx.rotate(0.8 + sw * 0.15 + a.heat * 0.4);
      microDoor(ctx, 10, 5.4, '#d6cfbc', '#5d6b70');
      ctx.restore();
      return;
    }
    case 1: {
      // Мятная, дверца подвязана скотчем, на ножках
      cord(ctx, -6.5, 3, -11, 9, -7 + sw, 11, '#555a63', 1.1);
      plug(ctx, -5.6 + sw, 11, 0.4 + sw * 0.2, '#555a63');
      ctx.beginPath();
      ctx.rect(-5, 5.5, 3, 2);
      ctx.rect(15, 5.5, 3, 2);
      fs(ctx, '#4a4a4a');
      rrect(ctx, -7, -8, 28, 14, 2);
      fs(ctx, '#9fd4c0');
      ctx.fillStyle = '#7fbca6';
      ctx.fillRect(-5.5, 3.6, 25, 1.4);
      rrect(ctx, -5.6, -6.4, 5.2, 10.4, 1);
      fs(ctx, '#6fae9a');
      ell(ctx, -3, -3.2, 1.5, 1.5);
      fs(ctx, CREAM);
      ctx.beginPath();
      ctx.rect(-4.4, 0.2, 2.6, 1.2);
      ctx.rect(-4.4, 2, 2.6, 1.2);
      fs(ctx, CREAM);
      // камера
      rrect(ctx, 0.8, -6.4, 18.2, 10.6, 1.2);
      fs(ctx, DARK);
      ell(ctx, 9.9, -1.4, 7.6, 4.4);
      glow(ctx, '#ffcf6a', 0.22 + 0.1 * pulse + 0.5 * a.heat);
      microFood(ctx, 9.9, 2.4, 6.6, a.spin, false);
      // дверца на скотче
      ctx.save();
      ctx.translate(21, 5.2);
      ctx.rotate(0.12 + sw * 0.05 + a.heat * 0.3);
      microDoor(ctx, 12.4, 5.6, '#bfe6d6', '#5d6b70');
      ctx.restore();
      ctx.save();
      ctx.translate(21, -3.5);
      ctx.rotate(-0.5);
      rrect(ctx, -2.4, -1, 4.8, 2, 0.3);
      fs(ctx, TAPE);
      ctx.restore();
      return;
    }
    case 2: {
      // Нержавейка: светящаяся камера, табло, курица
      cord(ctx, -7.5, 3, -12, 10, -8 + sw, 11.5, '#3a3a44', 1.2);
      plug(ctx, -6.4 + sw, 11.5, 0.4 + sw * 0.2, '#3a3a44');
      ctx.beginPath();
      ctx.rect(-6, 6.5, 3.4, 2);
      ctx.rect(18, 6.5, 3.4, 2);
      fs(ctx, '#3a3a44');
      rrect(ctx, -8, -9, 32, 16, 2);
      fs(ctx, STEEL);
      ctx.fillStyle = '#e4e8f0';
      ctx.fillRect(-6, -7.8, 28, 1.2);
      rrect(ctx, -6.6, -7, 6, 12, 1);
      fs(ctx, '#4a5060');
      rrect(ctx, -5.8, -6, 4.4, 2.2, 0.6);
      ctx.fillStyle = `rgba(122,255,154,${0.55 + 0.45 * pulse})`;
      ctx.fill();
      ctx.fillStyle = STEEL;
      ctx.fillRect(-5.6, -2.2, 1.5, 1.2);
      ctx.fillRect(-3.4, -2.2, 1.5, 1.2);
      ctx.fillRect(-5.6, 0.2, 1.5, 1.2);
      ctx.fillRect(-3.4, 0.2, 1.5, 1.2);
      // камера светится
      rrect(ctx, 0.8, -7, 21, 12, 1.4);
      fs(ctx, '#5a2e1c');
      ell(ctx, 11.3, -1, 9, 5.4);
      glow(ctx, '#ffb03a', 0.45 + 0.2 * pulse + 0.35 * a.heat);
      microFood(ctx, 11.3, 2.6, 7.4, a.spin, true);
      // распахнутая дверца с ручкой
      ctx.save();
      ctx.translate(24, 6.2);
      ctx.rotate(0.06 + a.heat * 0.25);
      microDoor(ctx, 15, 6, STEEL_D, '#7fa8b8');
      rrect(ctx, 4.2, -11, 1.4, 7, 0.6);
      fs(ctx, '#e4e8f0');
      ctx.restore();
      return;
    }
    default: {
      // Промышленная печь: тарелка-антенна, мигалка, полосы опасности, тревожное свечение
      ell(ctx, 28, -1, 10 + a.heat * 3, 12 + a.heat * 2);
      glow(ctx, '#fff0a0', 0.2 + 0.2 * pulse + 0.4 * a.heat);
      cord(ctx, -9.5, 3, -14, 10, -9 + sw, 12.5, '#2a2a30', 1.4);
      plug(ctx, -7.6 + sw, 12.5, 0.3 + sw * 0.2, '#2a2a30');
      // тарелка-антенна на мачте смотрит вперёд-вверх и шарит по сторонам
      line(ctx, [1, -10, 1, -12.6], STEEL_D, 1.1);
      ctx.save();
      ctx.translate(1, -13);
      ctx.rotate(-0.75 + Math.sin(a.time * 1.3) * 0.3);
      ell(ctx, 0, 0, 2, 4.8);
      fs(ctx, '#e4e8f0');
      ell(ctx, 0.5, 0, 1.2, 3.4);
      ctx.fillStyle = STEEL;
      ctx.fill();
      line(ctx, [0.5, 0, 4.6, 0], STEEL_D, 0.55);
      ell(ctx, 5, 0, 1, 1);
      fs(ctx, RED);
      ctx.restore();
      // мигалка
      const on = Math.sin(a.time * 10) > 0;
      if (on) {
        ell(ctx, 15.5, -12.5, 4.5, 4.5);
        glow(ctx, '#ffd23f', 0.35);
      }
      rrect(ctx, 13, -12, 5, 2.4, 0.6);
      fs(ctx, '#3a3a44');
      ctx.beginPath();
      ctx.arc(15.5, -12, 2.2, Math.PI, 0);
      ctx.closePath();
      fs(ctx, on ? '#ffb03a' : '#c0501a');
      // корпус
      rrect(ctx, -10, -10, 37, 18, 2);
      fs(ctx, '#7d8698');
      // полосы опасности
      ctx.save();
      rrect(ctx, -9, 4.4, 35, 2.8, 0.4);
      ctx.fillStyle = GOLD;
      ctx.fill();
      ctx.clip();
      ctx.beginPath();
      for (let x = -9; x < 27; x += 3.4) {
        ctx.moveTo(x, 7.2);
        ctx.lineTo(x + 1.7, 7.2);
        ctx.lineTo(x + 3.4, 4.4);
        ctx.lineTo(x + 1.7, 4.4);
        ctx.closePath();
      }
      ctx.fillStyle = '#2a2a30';
      ctx.fill();
      ctx.restore();
      // заклёпки
      ctx.fillStyle = '#4a5060';
      ctx.fillRect(-9, -9, 1.2, 1.2);
      ctx.fillRect(25, -9, 1.2, 1.2);
      ctx.fillRect(-9, 2.4, 1.2, 1.2);
      // пульт: табло и большая красная кнопка
      rrect(ctx, -8.4, -8, 6.4, 11.2, 1);
      fs(ctx, '#3a3f4c');
      rrect(ctx, -7.6, -7, 4.8, 2.2, 0.6);
      ctx.fillStyle = `rgba(255,90,58,${0.5 + 0.5 * pulse})`;
      ctx.fill();
      ell(ctx, -5.2, -0.6, 1.9, 1.9);
      fs(ctx, RED);
      // камера раскалена
      rrect(ctx, -0.6, -8, 25, 11.4, 1.4);
      fs(ctx, '#6a1e14');
      ell(ctx, 12, -2.2, 11, 5.8);
      glow(ctx, '#ffd23f', 0.5 + 0.3 * pulse + 0.2 * a.heat);
      microFood(ctx, 12, 1.4, 8.6, a.spin * 1.5, true);
      // толстая дверца
      ctx.save();
      ctx.translate(27, 5.6);
      ctx.rotate(0.05 + a.heat * 0.25);
      microDoor(ctx, 15.4, 6, '#5b6273', '#ffcf6a');
      rrect(ctx, 4.1, -11.4, 1.6, 7.4, 0.6);
      fs(ctx, GOLD);
      ctx.restore();
      return;
    }
  }
}

// ─── 3. Кот в мешке ───

const FUR = '#e8903a';
const FUR_D = '#b8602a';
const BLACK_CAT = '#2a2230';
const EYES1 = [-1.5, -1.4, 1.1, 1.6, -1.4, 1.1];
const EYES2 = [-1.5, -1.6, 1.1, 1.6, -1.6, 1.1, -0.9, 2.4, 0.7, 1.4, 2.2, 0.7];
const EYES3 = [
  -1.6, -1.4, 1.1, 1.7, -1.6, 1.2, 0.1, 1.6, 0.85, -2.6, 2.6, 0.6, 2.6, 2.4, 0.7, 0.4, -4.4, 0.6, -2.7, -4, 0.45,
  3, -3.6, 0.5, 0.2, 4.6, 0.5, -3.2, 0.4, 0.4,
];

const STITCH = [0.9, 0.8];
const NO_DASH: number[] = [];

/** Тело мешка за лапой: горловина у (3.5,0), брюхо провисает назад, на спине — кошачий бугор; k — размер. */
function sackBody(ctx: C, k: number, cloth: string, shade: string): void {
  ctx.beginPath();
  ctx.moveTo(3.5, -2.6);
  ctx.bezierCurveTo(0, -3.6, -1.5, -8 * k, -5.5 * k, -8.4 * k);
  ctx.quadraticCurveTo(-8.2 * k, -11 * k, -10.8 * k, -8 * k);
  ctx.bezierCurveTo(-14 * k, -6.4 * k, -14.8 * k, -1 * k, -14 * k, 2.5 * k);
  ctx.bezierCurveTo(-13.5 * k, 8 * k, -7 * k, 10.5 * k, -2.5, 7 * k);
  ctx.bezierCurveTo(0, 5, 1.5, 3, 3.5, 2.8);
  ctx.closePath();
  fs(ctx, cloth);
  // тень внизу и складки
  ell(ctx, -7 * k, 4.6 * k, 5.6 * k, 2.6 * k);
  ctx.fillStyle = shade;
  ctx.fill();
  line(ctx, [-1, -3.4, -4.6, -6 * k], shade, 0.45);
  // шов крупными стежками
  const cap = ctx.lineCap;
  ctx.lineCap = 'butt';
  ctx.setLineDash(STITCH);
  line(ctx, [-1.5, 3.6, -6 * k, 6.8 * k, -11.5 * k, 5.4 * k], '#5e4426', 0.5);
  ctx.setLineDash(NO_DASH);
  ctx.lineCap = cap;
}

/** Раструб горловины и тёмный зев с центром (ox,0), кромка махрится; перевязка верёвкой у лапы. */
function sackMouth(ctx: C, ox: number, rx: number, ry: number, cloth: string, lip: string, rope: string): void {
  ctx.beginPath();
  ctx.moveTo(5.5, -2.5);
  ctx.quadraticCurveTo(ox - rx, -2.8, ox - 0.4, -ry);
  ctx.ellipse(ox, 0, rx, ry, 0, -Math.PI / 2, Math.PI / 2);
  ctx.quadraticCurveTo(ox - rx, 2.8, 5.5, 2.5);
  ctx.closePath();
  fs(ctx, cloth);
  line(ctx, [7, -1.4, ox - rx + 0.4, -ry * 0.55], lip, 0.45);
  line(ctx, [7, 1.4, ox - rx + 0.4, ry * 0.55], lip, 0.45);
  ctx.beginPath();
  for (let i = 0; i < 20; i++) {
    const th = (i / 20) * TAU;
    const w = i % 2 ? 1.1 : 0.97;
    ctx.lineTo(ox + Math.cos(th) * rx * w, Math.sin(th) * ry * w);
  }
  ctx.closePath();
  fs(ctx, lip);
  ell(ctx, ox + 0.4, 0.2, rx - 1.1, ry - 1.2);
  ctx.fillStyle = '#1e120c';
  ctx.fill();
  // верёвка на горловине
  rrect(ctx, 3.2, -3.3, 2.8, 6.6, 1.1);
  fs(ctx, rope);
}

/** Уши торчат из зева над (x,y); одно подёргивается. */
function catEars(ctx: C, x: number, y: number, fur: string, time: number): void {
  const tw = Math.max(0, Math.sin(time * 5)) * 0.8;
  ctx.beginPath();
  ctx.moveTo(x - 3.2, y);
  ctx.lineTo(x - 2.4 - tw, y - 4);
  ctx.lineTo(x - 0.5, y - 0.6);
  ctx.closePath();
  ctx.moveTo(x + 0.5, y - 0.6);
  ctx.lineTo(x + 2.3, y - 4);
  ctx.lineTo(x + 3.2, y);
  ctx.closePath();
  fs(ctx, fur);
  ctx.beginPath();
  ctx.moveTo(x - 2.5, y - 0.4);
  ctx.lineTo(x - 2.3 - tw, y - 2.8);
  ctx.lineTo(x - 1.2, y - 0.8);
  ctx.moveTo(x + 1.2, y - 0.8);
  ctx.lineTo(x + 2.2, y - 2.8);
  ctx.lineTo(x + 2.5, y - 0.4);
  ctx.fillStyle = '#ff9aa8';
  ctx.fill();
}

/** Светящиеся глаза в темноте: тройки [dx,dy,r] от (x,y); пары моргают вместе, pairs=false — каждый сам по себе. */
function catEyes(ctx: C, x: number, y: number, eyes: readonly number[], time: number, pairs: boolean, color: string): void {
  // ореол
  ctx.beginPath();
  for (let i = 0; i < eyes.length; i += 3) {
    ctx.moveTo(x + eyes[i] + eyes[i + 2] * 1.9, y + eyes[i + 1]);
    ctx.ellipse(x + eyes[i], y + eyes[i + 1], eyes[i + 2] * 1.9, eyes[i + 2] * 1.9, 0, 0, TAU);
  }
  glow(ctx, color, 0.28);
  ctx.beginPath();
  for (let i = 0; i < eyes.length; i += 3) {
    const g = pairs ? Math.floor(i / 6) : i;
    const open = (time * 0.9 + g * 0.71) % 2.4 < 0.14 ? 0.15 : 1;
    const r = eyes[i + 2];
    ctx.moveTo(x + eyes[i] + r, y + eyes[i + 1]);
    ctx.ellipse(x + eyes[i], y + eyes[i + 1], r, r * 1.2 * open, 0, 0, TAU);
  }
  ctx.fillStyle = color;
  ctx.fill();
  ctx.fillStyle = '#140c08';
  for (let i = 0; i < eyes.length; i += 3) {
    const g = pairs ? Math.floor(i / 6) : i;
    if ((time * 0.9 + g * 0.71) % 2.4 < 0.14) continue;
    const r = eyes[i + 2];
    ctx.fillRect(x + eyes[i] - r * 0.17, y + eyes[i + 1] - r * 0.95, r * 0.34, r * 1.9);
  }
}

/** Полосатый хвост торчит из дыры в мешке и машет; ph — сдвиг фазы. */
function catTail(ctx: C, x: number, y: number, time: number, ph: number, fur: string, stripe: string): void {
  const s = Math.sin(time * 4 + ph);
  ell(ctx, x, y, 1.8, 1.6);
  ctx.fillStyle = '#1e120c';
  ctx.fill();
  const cx = x - 6;
  const cy = y + 0.5 + s;
  const ex = x - 3.5 + s * 2.4;
  const ey = y - 7.5;
  cord(ctx, x, y, cx, cy, ex, ey, fur, 2.3);
  // поперечные полоски по кривой хвоста
  ctx.beginPath();
  for (let i = 1; i <= 3; i++) {
    const t = 0.25 + i * 0.2;
    const u = 1 - t;
    const px = u * u * x + 2 * u * t * cx + t * t * ex;
    const py = u * u * y + 2 * u * t * cy + t * t * ey;
    const dx = 2 * u * (cx - x) + 2 * t * (ex - cx);
    const dy = 2 * u * (cy - y) + 2 * t * (ey - cy);
    const l = (Math.hypot(dx, dy) || 1) / 1.1;
    ctx.moveTo(px + dy / l, py - dx / l);
    ctx.lineTo(px - dy / l, py + dx / l);
  }
  const lw = ctx.lineWidth;
  const ss = ctx.strokeStyle;
  ctx.lineWidth = 0.7;
  ctx.strokeStyle = stripe;
  ctx.stroke();
  ctx.lineWidth = lw;
  ctx.strokeStyle = ss;
}

/** Лапа с когтями тянется из зева и машет. */
function catPaw(ctx: C, x: number, y: number, time: number, fur: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(0.35 + Math.sin(time * 4.5) * 0.25);
  rrect(ctx, -1, -1.5, 7, 3, 1.5);
  fs(ctx, fur);
  ctx.beginPath();
  ctx.moveTo(7.4, -2);
  ctx.lineTo(10, -2.8);
  ctx.lineTo(8, -0.9);
  ctx.closePath();
  ctx.moveTo(8.2, -0.5);
  ctx.lineTo(10.9, 0);
  ctx.lineTo(8.2, 0.6);
  ctx.closePath();
  ctx.moveTo(8, 1);
  ctx.lineTo(10, 2.8);
  ctx.lineTo(7.4, 2);
  ctx.closePath();
  fs(ctx, '#ffffff');
  ell(ctx, 6.6, 0, 2.5, 2.4);
  fs(ctx, fur);
  ctx.restore();
}

/** Золотая кисть на шнурке, качается. */
function tassel(ctx: C, x: number, y: number, l: number, time: number, ph: number): void {
  const s = Math.sin(time * 3 + ph) * 1.2;
  line(ctx, [x, y, x + s, y + l], GOLD_D, 0.6);
  poly(ctx, [x + s - 0.9, y + l, x + s + 0.9, y + l, x + s + 1.9, y + l + 3.4, x + s - 1.9, y + l + 3.4]);
  fs(ctx, GOLD);
  ell(ctx, x + s, y + l, 1.1, 1.1);
  fs(ctx, GOLD_D);
}

function catbag(ctx: C, a: ArtArgs): void {
  const t = a.time;
  const h = a.heat;
  switch (a.tier) {
    case 0: {
      // Холщовый мешок: уши, пара глаз, хвост из дыры
      sackBody(ctx, 1, '#c9a06a', '#a8814f');
      catTail(ctx, -12.6, 3.6, t, 0, FUR, FUR_D);
      sackMouth(ctx, 15, 3.6 + h, 6.2 + h, '#d4ad74', '#e0c08a', '#7a5a32');
      catEars(ctx, 15.2, -4.4 - h, FUR, t);
      catEyes(ctx, 15.4, 0, EYES1, t, true, '#d8ff5a');
      return;
    }
    case 1: {
      // В заплатках, глаз две пары
      sackBody(ctx, 1.02, '#c9a06a', '#a8814f');
      ctx.save();
      ctx.translate(-8.5, -3.5);
      ctx.rotate(-0.25);
      rrect(ctx, -2.6, -2.1, 5.2, 4.2, 0.5);
      fs(ctx, '#7f9a5a');
      line(ctx, [-1.8, -2.8, -1.8, -1.4, -0.4, -2.8, -0.4, -1.4], OUT, 0.35);
      ctx.restore();
      ctx.save();
      ctx.translate(-4, 4.4);
      ctx.rotate(0.3);
      rrect(ctx, -2, -1.7, 4, 3.4, 0.5);
      fs(ctx, '#c0605a');
      line(ctx, [1.4, -2.3, 1.4, -1.1, 2.6, -2.3], OUT, 0.35);
      ctx.restore();
      catTail(ctx, -12.8, 3.6, t, 0, FUR, FUR_D);
      sackMouth(ctx, 15.4, 3.8 + h, 6.6 + h, '#d4ad74', '#e0c08a', '#7a5a32');
      catEars(ctx, 15.6, -4.8 - h, FUR, t);
      catEyes(ctx, 15.8, 0, EYES2, t, true, '#d8ff5a');
      return;
    }
    case 2: {
      // Лапа с когтями наружу, клеймо-лапка на боку
      sackBody(ctx, 1.05, '#c9a06a', '#a8814f');
      ctx.beginPath();
      ctx.ellipse(-7, 0.6, 1.8, 1.5, 0, 0, TAU);
      ctx.moveTo(-8.3, -2);
      ctx.ellipse(-9, -2, 0.7, 0.8, 0, 0, TAU);
      ctx.moveTo(-6.3, -2.8);
      ctx.ellipse(-7, -2.8, 0.7, 0.8, 0, 0, TAU);
      ctx.moveTo(-4.3, -2);
      ctx.ellipse(-5, -2, 0.7, 0.8, 0, 0, TAU);
      ctx.fillStyle = '#7a5a32';
      ctx.fill();
      catTail(ctx, -13.2, 3.8, t, 0, FUR, FUR_D);
      sackMouth(ctx, 15.8, 4 + h, 7 + h, '#d4ad74', '#e0c08a', '#7a5a32');
      catEars(ctx, 16, -5.2 - h, FUR, t);
      catEyes(ctx, 16.2, -0.6, EYES2, t, true, '#d8ff5a');
      catPaw(ctx, 17, 3, t, FUR);
      return;
    }
    default: {
      // Бархат, золотые кисти, три хвоста, глаз — слишком много
      ell(ctx, 18, 0, 8 + h * 3, 10 + h * 2);
      glow(ctx, '#aaff5a', 0.14 + 0.1 * Math.sin(t * 4) + 0.3 * h);
      sackBody(ctx, 1.08, '#7a2a8a', '#5a1a6a');
      // золотая вышивка-точки
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const ang = 2 + i * 0.42;
        const x = -7.6 + Math.cos(ang) * 5.4;
        const y = 0.4 + Math.sin(ang) * 5.4;
        ctx.moveTo(x + 0.6, y);
        ctx.arc(x, y, 0.6, 0, TAU);
      }
      ctx.fillStyle = GOLD;
      ctx.fill();
      catTail(ctx, -13.4, 0.6, t, 0, BLACK_CAT, '#5a4a66');
      catTail(ctx, -12.6, 5.8, t, 2.1, BLACK_CAT, '#5a4a66');
      catTail(ctx, -9.6, -6.6, t, 4.2, BLACK_CAT, '#5a4a66');
      sackMouth(ctx, 16.6, 4.8 + h, 8.2 + h, '#9a40aa', GOLD, GOLD_D);
      tassel(ctx, 4, 3, 4, t, 0);
      tassel(ctx, 5.4, 3, 6.5, t, 1.7);
      catEars(ctx, 16.8, -6.4 - h, BLACK_CAT, t);
      catEyes(ctx, 17, 0, EYES3, t, false, '#d8ff5a');
      catPaw(ctx, 18, 4, t, BLACK_CAT);
      return;
    }
  }
}

// ─── 4. Меч-кладенец, б/у ───

const BLADE0 = [
  5, -2.4, 9, -2.4, 10, -1.2, 11, -2.4, 15, -2.3, 16.2, -0.9, 17.2, -2.2, 22, -2, 23, -1, 23.8, -1.8, 27, -1.2, 30.2, 0.8, 27,
  2.1, 20, 2.2, 19, 1.1, 18, 2.3, 5, 2.4,
];
const BLADE1A = [5, -2.5, 10, -2.5, 11, -1.5, 12, -2.5, 18.5, -2.4, 18.5, 2.4, 5, 2.5];
const BLADE1B = [17.5, -2.4, 26, -2.1, 27, -1, 28, -2, 32, 0, 28, 2.1, 17.5, 2.4];
const BLADE2 = [5, -2.7, 30.5, -2.1, 35, 0, 30.5, 2.1, 5, 2.7];
const BLADE3 = [5, -4.4, 32, -3.4, 41, 0, 32, 3.4, 5, 4.4];
const BLADE3_IN = [7, -2.4, 32, -1.6, 37.5, 0, 32, 1.6, 7, 2.4];
const WING = [3, -3, 0.6, -8.4, 3.6, -12.4, 5.2, -8.4, 7.4, -4.2];

/** Светящийся узор вдоль клинка: ромбики через крестики — магия, а не буквы. */
function runes(ctx: C, x0: number, x1: number, color: string, alpha: number, w: number): void {
  ctx.beginPath();
  for (let x = x0, i = 0; x < x1; x += 3.6, i++) {
    if (i % 2) {
      ctx.moveTo(x, -1.1);
      ctx.lineTo(x + 0.9, 0);
      ctx.lineTo(x, 1.1);
      ctx.lineTo(x - 0.9, 0);
      ctx.closePath();
    } else {
      ctx.moveTo(x - 0.7, -0.7);
      ctx.lineTo(x + 0.7, 0.7);
      ctx.moveTo(x + 0.7, -0.7);
      ctx.lineTo(x - 0.7, 0.7);
    }
  }
  const lw = ctx.lineWidth;
  const ss = ctx.strokeStyle;
  const ga = ctx.globalAlpha;
  ctx.strokeStyle = color;
  ctx.globalAlpha = ga * alpha * 0.35;
  ctx.lineWidth = w * 2.6;
  ctx.stroke();
  ctx.globalAlpha = ga * alpha;
  ctx.lineWidth = w;
  ctx.stroke();
  ctx.globalAlpha = ga;
  ctx.lineWidth = lw;
  ctx.strokeStyle = ss;
}

function sword(ctx: C, a: ArtArgs): void {
  const t = a.time;
  const pulse = 0.5 + 0.5 * Math.sin(t * 4);
  switch (a.tier) {
    case 0: {
      // Ржавый, зазубренный, кончик погнут
      tag(ctx, -8.6, 1, t, 1, 0, '#f4ecd0');
      rrect(ctx, -7, -1.7, 10.5, 3.4, 1);
      fs(ctx, '#8a7a5a');
      line(ctx, [-5, -1.6, -3.8, 1.6], '#5e5038', 0.5);
      line(ctx, [-2, -1.6, -0.8, 1.6], '#5e5038', 0.5);
      ell(ctx, -8, 0, 1.9, 1.9);
      fs(ctx, '#6b6b6b');
      poly(ctx, BLADE0);
      fs(ctx, '#a8643a');
      line(ctx, [7, 0, 24, 0.2], '#8a4a2a', 0.6);
      ctx.beginPath();
      ctx.ellipse(12, 0.9, 1.4, 0.8, 0, 0, TAU);
      ctx.moveTo(21.6, -0.8);
      ctx.ellipse(20.4, -0.8, 1.2, 0.7, 0, 0, TAU);
      ctx.moveTo(26.6, 0.6);
      ctx.ellipse(25.8, 0.6, 0.8, 0.6, 0, 0, TAU);
      ctx.fillStyle = '#d9823a';
      ctx.fill();
      ctx.fillStyle = '#d8c8b0';
      ctx.fillRect(7, -1.7, 3, 0.6);
      rrect(ctx, 3.2, -4.8, 2.2, 9.6, 0.8);
      fs(ctx, '#6b6b6b');
      if (a.heat > 0.05) sparkle(ctx, 28, -1.5, 2.5 * a.heat, '#ffffff');
      return;
    }
    case 1: {
      // Сломан пополам и подклеен скотчем, чуть вкривь
      tag(ctx, -8.6, 1, t, 1, 0, '#f4ecd0');
      rrect(ctx, -7, -1.7, 10.5, 3.4, 1);
      fs(ctx, '#4a6aa8');
      line(ctx, [-5, -1.6, -3.8, 1.6], '#33507f', 0.5);
      line(ctx, [-2, -1.6, -0.8, 1.6], '#33507f', 0.5);
      ell(ctx, -8, 0, 1.9, 1.9);
      fs(ctx, '#7a7a7a');
      ctx.save();
      ctx.translate(18, 0);
      ctx.rotate(0.07);
      ctx.translate(-18, 0);
      poly(ctx, BLADE1B);
      fs(ctx, '#b9aa96');
      line(ctx, [19, 0, 28, 0.1], '#8f7f6a', 0.55);
      ctx.restore();
      poly(ctx, BLADE1A);
      fs(ctx, '#b9aa96');
      line(ctx, [7, 0, 17, 0], '#8f7f6a', 0.55);
      ctx.fillStyle = '#c47a4a';
      ctx.fillRect(13, 0.6, 1.8, 0.9);
      // скотч крест-накрест
      ctx.save();
      ctx.translate(18, 0.2);
      ctx.rotate(0.35);
      rrect(ctx, -1.6, -4.2, 3.2, 8.4, 0.3);
      fs(ctx, TAPE);
      ctx.rotate(-0.7);
      rrect(ctx, -1.4, -3.8, 2.8, 7.6, 0.3);
      fs(ctx, TAPE);
      ctx.restore();
      rrect(ctx, 3.2, -5, 2.2, 10, 0.8);
      fs(ctx, '#7a7a7a');
      if (a.heat > 0.05) sparkle(ctx, 30, -1.5, 2.5 * a.heat, '#ffffff');
      return;
    }
    case 2: {
      // Отполирован, светятся руны, золотая гарда
      tag(ctx, -8.8, 1, t, 1, 0, '#f4ecd0');
      rrect(ctx, -7, -1.8, 10.5, 3.6, 1);
      fs(ctx, '#6b3a2a');
      line(ctx, [-5, -1.7, -3.8, 1.7], GOLD, 0.5);
      line(ctx, [-2, -1.7, -0.8, 1.7], GOLD, 0.5);
      ell(ctx, -8.2, 0, 2.1, 2.1);
      fs(ctx, GOLD);
      poly(ctx, BLADE2);
      fs(ctx, '#dfe6f2');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(7, -2, 23, 0.8);
      ctx.fillStyle = '#aab4c4';
      ctx.fillRect(7, 0.9, 23, 0.7);
      runes(ctx, 8, 30, '#5affff', 0.5 + 0.5 * pulse, 0.55);
      // гарда с завитками
      rrect(ctx, 3, -6, 2.6, 12, 1.2);
      fs(ctx, GOLD);
      ell(ctx, 5.2, -6.2, 1.3, 1.3);
      fs(ctx, GOLD);
      ell(ctx, 5.2, 6.2, 1.3, 1.3);
      fs(ctx, GOLD);
      if (a.heat > 0.05) sparkle(ctx, 33, -1.5, 3 * a.heat, '#ffffff');
      return;
    }
    default: {
      // Огромный сияющий клинок, крылатая гарда, самоцвет — а ценник всё висит
      ell(ctx, 23, 0, 20 + a.heat * 3, 8 + a.heat * 2);
      glow(ctx, '#bfe8ff', 0.22 + 0.14 * pulse + 0.3 * a.heat);
      tag(ctx, -9.4, 1.2, t, 1.25, 1, '#fff4d8');
      rrect(ctx, -7.4, -2, 11, 4, 1.2);
      fs(ctx, '#6a2a8a');
      line(ctx, [-5.4, -1.9, -4.2, 1.9], GOLD, 0.55);
      line(ctx, [-2.4, -1.9, -1.2, 1.9], GOLD, 0.55);
      poly(ctx, [-10.6, 0, -8.6, -2.6, -6.6, 0, -8.6, 2.6]);
      fs(ctx, '#5ad0ff');
      poly(ctx, BLADE3);
      fs(ctx, '#bfe8ff');
      poly(ctx, BLADE3_IN);
      ctx.fillStyle = '#f6fbff';
      ctx.fill();
      runes(ctx, 10, 33, '#ff5ad0', 0.6 + 0.4 * pulse, 0.6);
      // крылатая гарда
      poly(ctx, WING);
      fs(ctx, GOLD);
      ctx.save();
      ctx.scale(1, -1);
      poly(ctx, WING);
      fs(ctx, GOLD);
      ctx.restore();
      rrect(ctx, 2.6, -4.6, 5.4, 9.2, 1.6);
      fs(ctx, GOLD_D);
      // самоцвет
      poly(ctx, [2.4, 0, 5.3, -3.3, 8.2, 0, 5.3, 3.3]);
      fs(ctx, '#ff4a8a');
      ctx.fillStyle = '#ffd0e4';
      ctx.fillRect(4.2, -1.8, 1.2, 1.2);
      // искры по клинку
      const ph = (t * 0.8) % 1;
      sparkle(ctx, 12 + ph * 24, -2.6 + Math.sin(ph * 9) * 1.2, 2.2 * Math.sin(ph * Math.PI), '#ffffff');
      sparkle(ctx, 38, -3, 1.2 + 1.2 * pulse + 2 * a.heat, '#ffffff');
      return;
    }
  }
}

// ─── 5. Дискошар ───

const LATS = [-0.92, -0.71, -0.38, 0, 0.38, 0.71, 0.92];
// блики-грани: [широта, долгота, номер цвета]
const GLINTS = [0.3, 0, 0, -0.5, 1.1, 1, 0.1, 2.2, 2, -0.2, 3.3, 3, 0.6, 4.2, 4, -0.7, 5.2, 0, 0.9, 1.6, 1, -0.95, 3.8, 2];
const GLINT_COLORS = ['#ff5ad0', '#5ad0ff', '#aaff5a', '#ffd23f', '#ffffff'];
const RAINBOW = ['#ff5a5a', '#ffb03a', '#ffe14a', '#aaff5a', '#5ad0ff', '#c97aff'];

/** Зеркальный шар: тень, сетка граней (широты и бегущие меридианы), цветные блики по spin. hole — одна грань выпала. */
function mirrorBall(ctx: C, cx: number, cy: number, r: number, spin: number, base: string, hole: boolean): void {
  ell(ctx, cx, cy, r, r);
  fs(ctx, base);
  ctx.save();
  ctx.clip();
  ell(ctx, cx + r * 0.4, cy + r * 0.45, r, r);
  ctx.fillStyle = '#7d8698';
  ctx.fill();
  // сетка граней
  ctx.beginPath();
  for (let i = 0; i < LATS.length; i++) {
    ctx.moveTo(cx - r, cy + r * LATS[i]);
    ctx.lineTo(cx + r, cy + r * LATS[i]);
  }
  for (let k = 0; k < 8; k++) {
    const ph = spin * 0.5 + (k * Math.PI) / 4;
    if (Math.cos(ph) <= 0) continue;
    const s = Math.sin(ph);
    ctx.moveTo(cx, cy - r);
    ctx.ellipse(cx, cy, Math.abs(s) * r, r, 0, -Math.PI / 2, Math.PI / 2, s < 0);
  }
  const lw = ctx.lineWidth;
  const ss = ctx.strokeStyle;
  ctx.lineWidth = r * 0.07;
  ctx.strokeStyle = '#5b6273';
  ctx.stroke();
  ctx.lineWidth = lw;
  ctx.strokeStyle = ss;
  // бегущие цветные блики
  for (let i = 0; i < GLINTS.length; i += 3) {
    const ph = GLINTS[i + 1] + spin * 0.5;
    const z = Math.cos(ph);
    if (z < 0.15) continue;
    const cl = Math.cos(GLINTS[i]);
    const x = cx + r * cl * Math.sin(ph);
    const y = cy + r * Math.sin(GLINTS[i]);
    const q = r * 0.24 * z * cl + 0.3;
    ctx.fillStyle = hole && i === 9 ? '#2a2a34' : GLINT_COLORS[GLINTS[i + 2]];
    ctx.fillRect(x - q / 2, y - q / 2, q, q);
  }
  // большой блик
  ell(ctx, cx - r * 0.38, cy - r * 0.42, r * 0.26, r * 0.16, -0.6);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();
  ell(ctx, cx, cy, r, r);
  ctx.stroke();
}

/** Колонка: коробка и динамик, который бьёт в такт (beat 0–1). */
function speaker(ctx: C, x: number, y: number, beat: number): void {
  rrect(ctx, x - 3, y - 3.4, 6, 6.8, 1);
  fs(ctx, '#2f2f3a');
  const rr = 2 + beat * 0.6;
  ell(ctx, x, y + 0.7, rr, rr);
  fs(ctx, STEEL_D);
  ell(ctx, x, y + 0.7, 0.8, 0.8);
  ctx.fillStyle = '#2f2f3a';
  ctx.fill();
  ctx.fillStyle = STEEL;
  ctx.fillRect(x - 0.6, y - 2.8, 1.2, 1.2);
}

const FRINGE = [0.35, 0.3];

/** Мишура: пушистая гирлянда волной по ручке от x0 до x1 и петлёй под шаром (bx, r). Пух — пунктир поперёк толстой линии в два блеска. */
function tinsel(ctx: C, x0: number, x1: number, bx: number, r: number, time: number, c1: string, c2: string): void {
  const sw = Math.sin(time * 3) * 1.2;
  ctx.beginPath();
  if (x1 > x0) {
    ctx.moveTo(x0, 0);
    for (let x = x0 + 0.6; x <= x1; x += 0.6) ctx.lineTo(x, Math.sin((x - x0) * 0.9) * 2);
  }
  ctx.moveTo(bx - r * 0.85, r * 0.5);
  ctx.quadraticCurveTo(bx - r * 0.2 + sw, r + 5, bx + r * 0.6, r * 0.8);
  const lw = ctx.lineWidth;
  const ss = ctx.strokeStyle;
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = c1;
  ctx.stroke();
  const cap = ctx.lineCap;
  ctx.lineCap = 'butt';
  ctx.setLineDash(FRINGE);
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.lineDashOffset = 0.32;
  ctx.strokeStyle = c2;
  ctx.stroke();
  ctx.setLineDash(NO_DASH);
  ctx.lineDashOffset = 0;
  ctx.lineCap = cap;
  ctx.lineWidth = lw;
  ctx.strokeStyle = ss;
}

function disco(ctx: C, a: ArtArgs): void {
  const t = a.time;
  const beat = Math.pow(Math.max(0, Math.sin(t * 9)), 6);
  switch (a.tier) {
    case 0: {
      // Шар на черенке от швабры, с крюком от потолка и выпавшей гранью
      rrect(ctx, -6, -1.4, 19, 2.8, 1.4);
      fs(ctx, WOOD);
      ell(ctx, 18, -7.6, 1.3, 1.3);
      ctx.stroke();
      line(ctx, [18, -8.9, 18.9, -11.2], '#6b6b6b', 0.6);
      mirrorBall(ctx, 18, 0, 6.6, a.spin, '#aab4c4', true);
      ctx.save();
      ctx.translate(11.6, 0);
      ctx.rotate(0.2);
      rrect(ctx, -1.3, -2.6, 2.6, 5.2, 0.3);
      fs(ctx, TAPE);
      ctx.restore();
      if (a.heat > 0.05) sparkle(ctx, 20, -3, 3 * a.heat, '#ffffff');
      return;
    }
    case 1: {
      // С мишурой
      rrect(ctx, -6, -1.5, 20, 3, 1.5);
      fs(ctx, '#e0453a');
      mirrorBall(ctx, 19, 0, 7, a.spin, '#b4bece', false);
      tinsel(ctx, 4, 12.5, 19, 7, t, '#ff5ad0', '#ffe14a');
      sparkle(ctx, 23, -4, 1 + 1.2 * Math.max(0, Math.sin(t * 5)) + 2.5 * a.heat, '#ffffff');
      return;
    }
    case 2: {
      // С маленькими колонками, бьющими в такт
      ell(ctx, 22, 0, 10 + beat * 1.5, 10 + beat * 1.5);
      glow(ctx, '#ffd0f0', 0.16 + 0.14 * beat + 0.3 * a.heat);
      line(ctx, [7, -3.6, 7, 3.6], '#2f2f3a', 1.2);
      rrect(ctx, -6, -1.6, 22, 3.2, 1.6);
      fs(ctx, '#3a3a48');
      ctx.fillStyle = STEEL;
      ctx.fillRect(-4, -0.9, 6, 0.8);
      speaker(ctx, 7, -6.6, beat);
      speaker(ctx, 7, 6.6, beat);
      mirrorBall(ctx, 22, 0, 8, a.spin, '#b4bece', false);
      tinsel(ctx, 9.5, 14, 22, 8, t, '#5ad0ff', '#ffffff');
      sparkle(ctx, 26, -5, 1 + 1.4 * Math.max(0, Math.sin(t * 5)) + 2.5 * a.heat, '#ffffff');
      return;
    }
    default: {
      // Двойной шар, радужные лучи, звёздочки, колонки
      for (let k = 0; k < 6; k++) {
        const ang = a.spin * 0.35 + (k * TAU) / 6;
        const l = 18 + a.heat * 4;
        ctx.beginPath();
        ctx.moveTo(28, 0);
        ctx.arc(28, 0, l, ang - 0.075, ang + 0.075);
        ctx.closePath();
        glow(ctx, RAINBOW[k], 0.55 + 0.3 * a.heat);
      }
      line(ctx, [6, -3.8, 6, 3.8], '#2f2f3a', 1.2);
      rrect(ctx, -6, -1.7, 16, 3.4, 1.7);
      fs(ctx, GOLD);
      ctx.fillStyle = GOLD_D;
      ctx.fillRect(-4, 0.3, 12, 0.8);
      speaker(ctx, 6, -6.6, beat);
      speaker(ctx, 6, 6.6, beat);
      mirrorBall(ctx, 15, 0, 6, -a.spin * 1.3, '#d8c8e8', false);
      rrect(ctx, 19.4, -2.4, 2.4, 4.8, 0.8);
      fs(ctx, GOLD);
      mirrorBall(ctx, 28, 0, 8.6, a.spin, '#b4bece', false);
      tinsel(ctx, 0, 0, 28, 8.6, t, '#ff5ad0', '#ffd23f');
      for (let k = 0; k < 3; k++) {
        const tw = Math.max(0, Math.sin(t * 5 + k * 2.1));
        sparkle(ctx, 28 + Math.cos(k * 2.3 + 0.6) * 13, Math.sin(k * 2.3 + 0.6) * 12, 0.8 + 2 * tw + 2 * a.heat, k === 1 ? GOLD : '#ffffff');
      }
      return;
    }
  }
}

// ─── 6. Бластер «Гарантия истекла» ───

const GRIP = [-3, 0.6, 1.8, 0.6, 0.8, 8.6, -3.8, 8];
const FIN_UP = [-4.5, -3.6, -10, -8.8, -11.2, -7.6, -7.6, -1.6];
const FIN_DN = [-4.5, 1.2, -10, 6.4, -11.2, 5.2, -7.6, -0.6];
const FIN3_UP = [-3, -4, -10, -12.6, -13.4, -12, -9.4, -1.6];
const FIN3_DN = [-3, 1.4, -10, 10, -13.4, 9.4, -9.4, -0.4];

/** Стеклянный купол-лампа над (x,y) радиусом r; lit — сила свечения. */
function dome(ctx: C, x: number, y: number, r: number, lit: number, core: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, Math.PI, 0);
  ctx.closePath();
  fs(ctx, '#bfeaff');
  ell(ctx, x, y - r * 0.35, r * 0.5, r * 0.45);
  glow(ctx, core, lit);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - r * 0.6, y - r * 0.7, r * 0.3, r * 0.3);
}

/** Светящаяся пружина-катушка: n витков от x0 вдоль +x. */
function coil(ctx: C, x0: number, y: number, n: number, color: string, w: number): void {
  ctx.beginPath();
  for (let i = 0; i <= n * 10; i++) {
    const th = (i / 10) * TAU;
    const px = x0 + (i / 10) * 1.7 - Math.cos(th) * 0.6;
    const py = y + Math.sin(th) * 1.15;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  const lw = ctx.lineWidth;
  const ss = ctx.strokeStyle;
  ctx.lineWidth = w;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.lineWidth = lw;
  ctx.strokeStyle = ss;
}

/** Кольца-диски на стволе. */
function rings(ctx: C, x0: number, step: number, n: number, ry: number, color: string): void {
  for (let i = 0; i < n; i++) {
    ell(ctx, x0 + i * step, -1, 1.05, ry - i * 0.35);
    fs(ctx, color);
  }
}

function blaster(ctx: C, a: ArtArgs): void {
  const t = a.time;
  const h = a.heat;
  const pulse = 0.5 + 0.5 * Math.sin(t * 6);
  switch (a.tier) {
    case 0: {
      // Облезлая жестянка: один плавник отвалился, купол треснул, скотч
      tag(ctx, -6.5, 2.4, t, 1, 2, CREAM);
      poly(ctx, GRIP);
      fs(ctx, '#5a4a48');
      poly(ctx, FIN_UP);
      fs(ctx, CREAM);
      rrect(ctx, 8, -2.6, 10.5, 3.2, 1.2);
      fs(ctx, STEEL);
      rings(ctx, 11.5, 3.8, 2, 3.2, CREAM);
      ell(ctx, 19.5, -1, 1.7 + h, 1.7 + h);
      fs(ctx, h > 0.05 ? '#ffffff' : '#7affc0');
      ell(ctx, 1.5, -1.5, 8.2, 4.8);
      fs(ctx, '#c9584a');
      ctx.fillStyle = '#e88a7a';
      ctx.fillRect(-2, -5, 5, 1);
      ctx.fillStyle = '#8a3a30';
      ctx.fillRect(4.5, 0.6, 1.4, 1.2);
      ctx.fillRect(-3.5, 0, 1, 1);
      dome(ctx, 0.5, -5.6, 3, 0.15, '#7affc0');
      line(ctx, [-0.4, -8.4, 0.6, -6.8, -0.2, -5.8], OUT, 0.4);
      // скотч вокруг корпуса
      ctx.save();
      ctx.translate(5, -1.5);
      ctx.rotate(0.18);
      rrect(ctx, -1.3, -5.6, 2.6, 11.2, 0.3);
      fs(ctx, TAPE);
      ctx.restore();
      // огрызок второго плавника под скотчем
      ctx.save();
      ctx.translate(-6.6, 1.6);
      ctx.rotate(0.7);
      rrect(ctx, -1.4, -1.2, 3.6, 2.4, 0.3);
      fs(ctx, TAPE);
      ctx.restore();
      return;
    }
    case 1: {
      // Плавник прикручен обратно, купол светится, три кольца
      tag(ctx, -6.5, 2.4, t, 1, 2, CREAM);
      poly(ctx, GRIP);
      fs(ctx, '#4a3a3a');
      poly(ctx, FIN_UP);
      fs(ctx, CREAM);
      poly(ctx, FIN_DN);
      fs(ctx, CREAM);
      rrect(ctx, 8, -2.7, 16, 3.4, 1.2);
      fs(ctx, STEEL);
      rings(ctx, 12, 4.2, 3, 3.6, GOLD);
      ell(ctx, 25, -1, 1.9 + h * 1.2, 1.9 + h * 1.2);
      fs(ctx, '#7affc0');
      ell(ctx, 1.5, -1.5, 8.4, 5);
      fs(ctx, '#d9503f');
      ctx.fillStyle = '#f09a8a';
      ctx.fillRect(-2.2, -5.2, 5.4, 1);
      dome(ctx, 0.5, -5.8, 3.2, 0.35 + 0.35 * pulse + h * 0.3, '#7affc0');
      ctx.save();
      ctx.translate(-7.2, 1.4);
      ctx.rotate(0.7);
      rrect(ctx, -1.6, -1.3, 3.2, 2.6, 0.3);
      fs(ctx, TAPE);
      ctx.restore();
      ctx.save();
      ctx.translate(5.4, -1.5);
      ctx.rotate(0.18);
      rrect(ctx, -1.2, -5.8, 2.4, 11.6, 0.3);
      fs(ctx, TAPE);
      ctx.restore();
      return;
    }
    case 2: {
      // Бирюзовый корпус, окно с катушкой, четыре кольца, антенна на куполе
      tag(ctx, -7, 2.6, t, 1, 2, CREAM);
      poly(ctx, GRIP);
      fs(ctx, '#3a3a48');
      poly(ctx, FIN_UP);
      fs(ctx, RED);
      poly(ctx, FIN_DN);
      fs(ctx, RED);
      rrect(ctx, 9, -2.8, 18, 3.6, 1.2);
      fs(ctx, CREAM);
      rings(ctx, 12.5, 3.8, 4, 4, GOLD);
      ell(ctx, 28, -1, 2.2 + h * 1.4, 2.2 + h * 1.4);
      fs(ctx, '#5affff');
      ell(ctx, 2, -1.6, 9.4, 5.4);
      fs(ctx, '#3fb0a0');
      // окошко с катушкой
      rrect(ctx, -3.5, -2.4, 8, 3, 1.2);
      fs(ctx, '#1e2a30');
      coil(ctx, -1.6, -0.9, 3.4, `rgba(90,255,255,${0.5 + 0.5 * pulse})`, 0.5);
      line(ctx, [0.5, -7.4, -0.6, -11], STEEL_D, 0.6);
      ell(ctx, -0.7, -11.4, 1, 1);
      fs(ctx, RED);
      dome(ctx, 0.5, -6, 3.6, 0.4 + 0.4 * pulse + h * 0.3, '#5affff');
      ctx.save();
      ctx.translate(6.2, -1.6);
      ctx.rotate(0.18);
      rrect(ctx, -1.2, -6, 2.4, 12, 0.3);
      fs(ctx, TAPE);
      ctx.restore();
      return;
    }
    default: {
      // Хромированный пистолет с ракетными плавниками, светящаяся катушка, искры из трещины
      ell(ctx, 33, -1, 5 + h * 4, 5 + h * 4);
      glow(ctx, '#f0d0ff', 0.3 + 0.2 * pulse + 0.4 * h);
      // ракетное сопло сзади — зачем-то работает
      const f = 1.2 + rnd(Math.floor(t * 20)) * 1.6 + h * 1.5;
      ctx.beginPath();
      ctx.moveTo(-10.4, -3);
      ctx.lineTo(-12.6 - f, -1.3);
      ctx.lineTo(-10.4, 0.4);
      ctx.closePath();
      fs(ctx, '#ffb03a');
      ctx.beginPath();
      ctx.moveTo(-10.4, -2.1);
      ctx.lineTo(-11.4 - f * 0.6, -1.3);
      ctx.lineTo(-10.4, -0.5);
      ctx.fillStyle = '#fff3a0';
      ctx.fill();
      rrect(ctx, -11, -3.2, 3, 3.8, 0.8);
      fs(ctx, STEEL_D);
      tag(ctx, -8, 3, t, 1.1, 2, CREAM);
      poly(ctx, GRIP);
      fs(ctx, '#2f2f3a');
      poly(ctx, FIN3_UP);
      fs(ctx, RED);
      poly(ctx, FIN3_DN);
      fs(ctx, RED);
      rrect(ctx, 10, -3, 20, 4, 1.4);
      fs(ctx, '#e4e8f0');
      rings(ctx, 14, 4, 4, 4.6, GOLD);
      // излучатель
      poly(ctx, [29, -3.2, 33, -4.6, 33, 2.6, 29, 1.2]);
      fs(ctx, STEEL_D);
      ell(ctx, 34, -1, 2.3 + h * 1.4, 2.3 + h * 1.4);
      fs(ctx, h > 0.05 ? '#ffffff' : '#e0b0ff');
      ell(ctx, 2, -1.5, 10.4, 6);
      fs(ctx, '#d8dee8');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-4, -5.6, 9, 1.2);
      ctx.fillStyle = STEEL_D;
      ctx.fillRect(-6, 2.6, 15, 1);
      // окно со светящейся катушкой
      rrect(ctx, -4.6, -3, 10, 3.6, 1.4);
      fs(ctx, '#1e1a2a');
      ctx.fillStyle = `rgba(208,122,255,${0.35 + 0.35 * pulse + 0.3 * h})`;
      ctx.fillRect(-3.6, -2.2, 8, 2);
      coil(ctx, -2.6, -1.2, 4.3, '#f4dcff', 0.55);
      // трещина и сыплющиеся искры
      line(ctx, [7, -6.2, 8, -4.4, 7.2, -3.4, 8.4, -1.8], OUT, 0.45);
      for (let i = 0; i < 3; i++) {
        const ph = (t * 1.7 + i / 3) % 1;
        sparkle(ctx, 8.4 + ph * (2 + i * 1.5), -1.8 + ph * ph * 11, 1.6 * (1 - ph), i === 1 ? '#ffffff' : GOLD);
      }
      dome(ctx, 0.5, -6.4, 4.2, 0.5 + 0.4 * pulse + h * 0.3, '#d07aff');
      ctx.save();
      ctx.translate(-5.6, -1.6);
      ctx.rotate(-0.15);
      rrect(ctx, -1.2, -5.4, 2.4, 10.8, 0.3);
      fs(ctx, TAPE);
      ctx.restore();
      return;
    }
  }
}

export const SET_B: Record<string, WeaponArtDef> = {
  zeus: { len: [21, 30, 31, 34], draw: zeus },
  micro: { len: [21, 23, 27, 31], draw: micro },
  catbag: { len: [17, 18, 19, 20], draw: catbag },
  sword: { len: [30, 32, 35, 40], draw: sword },
  disco: { len: [23, 25, 29, 34], draw: disco },
  blaster: { len: [21, 27, 30, 35], draw: blaster },
};
