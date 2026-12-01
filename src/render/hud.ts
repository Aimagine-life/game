import { CFG, COLORS, FONT } from '../config';
import { hintTarget, type Game } from '../state';
import { hasHp } from '../entities/hero';
import { CARDS, type CardId } from '../entities/perks';
import type { Input } from '../input';
import { sfx } from '../audio';
import { fmt, easeOutBack } from '../util';
import { coin, text } from './util';
import { drawBill, type SpriteBank } from './sprites';
import { drawChest } from './characters';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface UiRects {
  sound: Rect;
  replay: Rect | null;
  revive: Rect | null;
  cards: Rect[];
}

export function hit(r: Rect | null, x: number, y: number): boolean {
  return !!r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

function plate(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function drawHud(ctx: CanvasRenderingContext2D, g: Game, input: Input, ui: UiRects, _bank: SpriteBank, dpr: number): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const W = g.cam.W;
  const H = g.cam.H;
  const t = g.time;

  // Красная виньетка при уроне, фиолетовая — когда Поросль рядом
  const h = g.hero;
  if (hasHp(g)) {
    const hurt = Math.min(1, h.hurtT / 0.35);
    const near = g.level.wall && g.wall.active && !h.dead ? Math.max(0, 1 - (h.u - g.wall.u) / 220) : 0;
    if (hurt > 0) vignette(ctx, W, H, `rgba(255,40,30,${0.5 * hurt})`);
    if (near > 0) vignette(ctx, W, H, `rgba(120,40,160,${0.55 * near * (0.8 + 0.2 * Math.sin(t * 8))})`);
  }

  // Вспышка экрана
  if (g.flash > 0) {
    ctx.globalAlpha = Math.min(0.5, g.flash * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }

  // Джойстик
  if (input.active && g.phase === 'play') {
    const J = CFG.joystick;
    const k = input.knob();
    ctx.beginPath();
    ctx.arc(input.ox, input.oy, J.ring, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(input.ox + k.x, input.oy + k.y, J.knob, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(59,42,26,0.35)';
    ctx.stroke();
  }

  // Счётчик денег (правый верх)
  {
    const pad = 12;
    const hgt = 44;
    const val = fmt(g.moneyShown);
    const size = 25;
    ctx.font = `900 ${size}px ${FONT}`;
    const tw = Math.max(ctx.measureText(val).width, 30);
    const w = tw + 64;
    const x = W - pad - w;
    const y = pad;
    plate(ctx, x, y, w, hgt, hgt / 2, 'rgba(30,22,14,0.78)');
    coin(ctx, x + 22, y + hgt / 2, 15);
    const pop = 1 + g.moneyPop * 0.14;
    ctx.save();
    ctx.translate(x + 44 + tw / 2, y + hgt / 2 + 1);
    ctx.scale(pop, pop);
    text(ctx, val, 0, 0, size, '#ffffff', { lw: 5 });
    ctx.restore();
  }

  // Кнопка звука (левый верх)
  {
    const r = 22;
    const cx = 12 + r;
    const cy = 12 + r;
    ui.sound = { x: cx - r - 6, y: cy - r - 6, w: r * 2 + 12, h: r * 2 + 12 };
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(30,22,14,0.78)';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx - 11, cy - 5);
    ctx.lineTo(cx - 5, cy - 5);
    ctx.lineTo(cx + 2, cy - 11);
    ctx.lineTo(cx + 2, cy + 11);
    ctx.lineTo(cx - 5, cy + 5);
    ctx.lineTo(cx - 11, cy + 5);
    ctx.closePath();
    ctx.fill();
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#ffffff';
    if (sfx.muted) {
      ctx.strokeStyle = '#ff6b5a';
      ctx.beginPath();
      ctx.moveTo(cx + 6, cy - 6);
      ctx.lineTo(cx + 14, cy + 6);
      ctx.moveTo(cx + 14, cy - 6);
      ctx.lineTo(cx + 6, cy + 6);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(cx + 3, cy, 6, -0.8, 0.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 3, cy, 11, -0.8, 0.8);
      ctx.stroke();
    }
  }

  // Интро: цель
  if (g.phase === 'intro') {
    const k = Math.min(1, g.introT / 0.3) * Math.min(1, (CFG.intro.duration - g.introT) / 0.3);
    ctx.globalAlpha = Math.max(0, k);
    const y = 92;
    const label = 'Цель: открыть сундук за ';
    const val = fmt(g.chest.price);
    // Подбираем кегль, чтобы плашка влезла по ширине экрана.
    ctx.font = `900 100px ${FONT}`;
    const unit = (ctx.measureText(label).width + ctx.measureText(val).width) / 100 + 1.3;
    const size = Math.max(12, Math.min(26, (W - 60) / unit));
    ctx.font = `900 ${size}px ${FONT}`;
    const w1 = ctx.measureText(label).width;
    const w2 = ctx.measureText(val).width;
    const iw = size * 1.3;
    const total = w1 + iw + w2;
    const pw = total + 36;
    plate(ctx, W / 2 - pw / 2, y - size, pw, size * 2, size, 'rgba(30,22,14,0.8)');
    let x = W / 2 - total / 2;
    text(ctx, label, x, y + 1, size, '#ffffff', { align: 'left', lw: size * 0.2 });
    x += w1;
    ctx.save();
    ctx.translate(x + iw / 2, y);
    const bs = size / 14;
    ctx.scale(bs, bs);
    drawBill(ctx, 2);
    ctx.restore();
    x += iw;
    text(ctx, val, x, y + 1, size, COLORS.gold, { align: 'left', lw: size * 0.2 });
    let yy = y + size + 18;
    if (g.level.subtitle) {
      text(ctx, g.level.subtitle, W / 2, yy + 4, Math.min(18, W / 22), COLORS.yellow, { lw: 4 });
      yy += 30;
    }
    text(ctx, 'Нажми, чтобы пропустить', W / 2, yy, 13, 'rgba(255,255,255,0.85)', { lw: 3 });
    ctx.globalAlpha = 1;
  }

  // Прогресс по уровню: герой, стена, станции, тайники, сундук
  if (g.level.wall && g.phase !== 'intro') drawProgress(ctx, g, W);

  // Совет
  if (g.tip && g.phase === 'play') {
    const k = Math.min(1, g.tip.t / 0.25) * Math.min(1, (3.4 - g.tip.t) / 0.3);
    ctx.globalAlpha = Math.max(0, k);
    ctx.font = `900 100px ${FONT}`;
    const size = Math.max(11, Math.min(18, ((W - 56) / ctx.measureText(g.tip.text).width) * 100));
    ctx.font = `900 ${size}px ${FONT}`;
    const pw = ctx.measureText(g.tip.text).width + 34;
    const y = 128;
    plate(ctx, W / 2 - pw / 2, y - size, pw, size * 2, size, 'rgba(30,22,14,0.82)');
    text(ctx, g.tip.text, W / 2, y + 1, size, COLORS.yellow, { lw: size * 0.2 });
    ctx.globalAlpha = 1;
  }

  // «Нужно улучшение»
  if (g.phase === 'play' && g.needHint && hintTarget(g)?.need) {
    const size = Math.min(19, W / 21);
    const y = g.level.wall ? 128 : 92;
    const l1 = 'Деревья тут крепче!';
    const l2 = 'Вернись и купи улучшение';
    ctx.font = `900 ${size}px ${FONT}`;
    const pw = Math.max(ctx.measureText(l1).width, ctx.measureText(l2).width) + 36;
    const pulse = 1 + Math.sin(t * 6) * 0.03;
    ctx.save();
    ctx.translate(W / 2, y);
    ctx.scale(pulse, pulse);
    plate(ctx, -pw / 2, -size * 1.6, pw, size * 3.2, 18, 'rgba(30,22,14,0.8)');
    text(ctx, l1, 0, -size * 0.55, size, '#ffffff', { lw: size * 0.2 });
    text(ctx, l2, 0, size * 0.65, size, COLORS.yellow, { lw: size * 0.2 });
    ctx.restore();
  }

  // Подсказка управления до первого движения
  if (g.phase === 'play' && !g.movedOnce) {
    const size = Math.min(19, W / 21);
    const y = H - 96;
    const a = 0.85 + Math.sin(t * 4) * 0.15;
    ctx.globalAlpha = a;
    const l1 = 'Води пальцем по экрану, чтобы идти.';
    const l2 = 'Герой стреляет сам';
    ctx.font = `900 ${size}px ${FONT}`;
    const pw = Math.max(ctx.measureText(l1).width, ctx.measureText(l2).width) + 36;
    plate(ctx, W / 2 - pw / 2, y - size * 1.6, pw, size * 3.2, 18, 'rgba(30,22,14,0.72)');
    text(ctx, l1, W / 2, y - size * 0.55, size, '#ffffff', { lw: size * 0.2 });
    text(ctx, l2, W / 2, y + size * 0.65, size, COLORS.yellow, { lw: size * 0.2 });
    ctx.globalAlpha = 1;
    // анимированный палец
    const fx = W / 2 + Math.sin(t * 2.4) * 46;
    const fy = y - size * 1.6 - 40;
    ctx.beginPath();
    ctx.arc(W / 2, fy, 30, 0, Math.PI * 2);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(fx, fy, 14, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    if (!input.touchUsed) {
      text(ctx, 'или WASD / стрелки', W / 2, y + size * 2.4, 13, 'rgba(255,255,255,0.85)', { lw: 3 });
    }
  }

  ui.replay = null;
  ui.revive = null;
  ui.cards = [];
  if (g.phase === 'won') drawWinCard(ctx, g, ui, dpr, W, H);
  if (g.phase === 'lost') drawLoseCard(ctx, g, ui, W, H);
  if (g.phase === 'cards') drawChoice(ctx, g, ui, W, H);
}

function vignette(ctx: CanvasRenderingContext2D, W: number, H: number, color: string): void {
  const r = Math.hypot(W, H) / 2;
  const gr = ctx.createRadialGradient(W / 2, H / 2, r * 0.55, W / 2, H / 2, r);
  gr.addColorStop(0, 'rgba(0,0,0,0)');
  gr.addColorStop(1, color);
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, W, H);
}

function fmtTime(sec: number): string {
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function button(ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number, label: string, fill: string, shade: string, pulse: number, size = 22): void {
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

function ribbon(ctx: CanvasRenderingContext2D, cw: number, ch: number, label: string, color: string): void {
  ctx.beginPath();
  ctx.roundRect(-cw / 2 + 14, -ch / 2 + 14, cw - 28, 52, 16);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  text(ctx, label, 0, -ch / 2 + 41, 28, '#ffffff', { lw: 6 });
}

function statRows(ctx: CanvasRenderingContext2D, rows: [string, string, boolean][], cw: number, y0: number): void {
  rows.forEach(([a, b, withCoin], i) => {
    const yy = y0 + i * 32;
    text(ctx, a, -cw / 2 + 30, yy, 19, '#6b4a2b', { align: 'left', stroke: null });
    if (withCoin) {
      ctx.font = `900 21px ${FONT}`;
      coin(ctx, cw / 2 - 30 - ctx.measureText(b).width - 16, yy, 10);
    }
    text(ctx, b, cw / 2 - 30, yy, 21, COLORS.outline, { align: 'right', stroke: null });
  });
}

function drawWinCard(ctx: CanvasRenderingContext2D, g: Game, ui: UiRects, dpr: number, W: number, H: number): void {
  const t = g.time;
  const k = Math.min(1, g.winT / 0.4);
  ctx.globalAlpha = 0.5 * k;
  ctx.fillStyle = '#10180c';
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
  const rows: [string, string, boolean][] = [
    ['Заработано', fmt(g.earned), true],
    ['Время', fmtTime(g.stats.time), false],
  ];
  if (hasHp(g)) rows.push(['Получено урона', String(Math.round(g.stats.dmgTaken)), false]);
  const cw = Math.min(330, W - 36);
  const ch = 268 + rows.length * 16;
  const s = easeOutBack(k);
  const cx = W / 2;
  const cy = H / 2;
  const card = (): void => {
    ctx.beginPath();
    ctx.roundRect(cx - (cw / 2) * s, cy - (ch / 2) * s, cw * s, ch * s, 24 * s);
  };
  card();
  ctx.fillStyle = '#fff6e0';
  ctx.fill();
  // сундук с сиянием, обрезанным по карточке
  ctx.save();
  card();
  ctx.clip();
  drawChest(ctx, cx, cy - (ch / 2) * s + 134 * s, 1.05 * s, dpr, 1, t);
  ctx.restore();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  card();
  ctx.lineWidth = 4;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ribbon(ctx, cw, ch, 'Сундук открыт!', '#58ad5a');
  statRows(ctx, rows, cw, -ch / 2 + 160);
  const bw = cw - 60;
  const bh = 54;
  const by = ch / 2 - bh - 22;
  button(ctx, 0, by + bh / 2, bw, bh, 'Сыграть ещё раз', '#58c25a', '#2f7a32', 1 + Math.sin(t * 5) * 0.03);
  ctx.restore();
  if (k >= 1) ui.replay = { x: cx - bw / 2, y: cy + by, w: bw, h: bh };
}

function drawLoseCard(ctx: CanvasRenderingContext2D, g: Game, ui: UiRects, W: number, H: number): void {
  const t = g.time;
  const k = Math.min(1, Math.max(0, g.lostT - 0.6) / 0.4);
  if (k <= 0) return;
  ctx.globalAlpha = 0.55 * k;
  ctx.fillStyle = '#140b18';
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
  const h = g.hero;
  const byWall = !!g.level.wall && h.u < g.wall.u + 12;
  const progress = Math.round(Math.max(0, Math.min(1, (h.u - g.level.start.u) / (g.chest.u - g.level.start.u))) * 100);
  const cw = Math.min(330, W - 36);
  const canRevive = !g.revived;
  const ch = canRevive ? 330 : 270;
  const s = easeOutBack(k);
  const cx = W / 2;
  const cy = H / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.roundRect(-cw / 2, -ch / 2, cw, ch, 24);
  ctx.fillStyle = '#fff6e0';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  ribbon(ctx, cw, ch, 'Поражение', '#d9534a');
  text(ctx, byWall ? 'Поросль настигла бобра' : 'Бобёр выбился из сил', 0, -ch / 2 + 92, 18, '#6b4a2b', { stroke: null });
  statRows(
    ctx,
    [
      ['Пройдено', `${progress}%`, false],
      ['Время', fmtTime(g.stats.time), false],
    ],
    cw,
    -ch / 2 + 130,
  );
  const bw = cw - 60;
  const bh = 52;
  let y = -ch / 2 + 196;
  if (canRevive) {
    button(ctx, 0, y + bh / 2, bw, bh, '▶ Ещё шанс', '#58c25a', '#2f7a32', 1 + Math.sin(t * 5) * 0.03);
    if (k >= 1) ui.revive = { x: cx - bw / 2, y: cy + y, w: bw, h: bh };
    y += bh + 14;
  }
  button(ctx, 0, y + bh / 2, bw, bh, 'Заново', '#f0a03a', '#a8661c', 1, 21);
  if (k >= 1) ui.replay = { x: cx - bw / 2, y: cy + y, w: bw, h: bh };
  ctx.restore();
}

function wrap(ctx: CanvasRenderingContext2D, s: string, maxW: number): string[] {
  const words = s.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const tryLine = cur ? cur + ' ' + w : w;
    if (ctx.measureText(tryLine).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = tryLine;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Простая иконка перка белым по цветному кругу. */
function glyph(ctx: CanvasRenderingContext2D, id: CardId, r: number): void {
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = r * 0.16;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const k = r / 10;
  const heart = (s: number, oy = 0): void => {
    ctx.beginPath();
    ctx.moveTo(0, (6 + oy) * s);
    ctx.bezierCurveTo(-9 * s, (-1 + oy) * s, -5 * s, (-8 + oy) * s, 0, (-3 + oy) * s);
    ctx.bezierCurveTo(5 * s, (-8 + oy) * s, 9 * s, (-1 + oy) * s, 0, (6 + oy) * s);
    ctx.fill();
  };
  switch (id) {
    case 'weapon':
      ctx.beginPath();
      ctx.roundRect(-8 * k, -5 * k, 14 * k, 5 * k, k);
      ctx.roundRect(5 * k, -4.2 * k, 5 * k, 3.4 * k, k * 0.5);
      ctx.roundRect(-7 * k, -1 * k, 4 * k, 8 * k, k);
      ctx.fill();
      break;
    case 'ally':
      ctx.beginPath();
      ctx.arc(0, 1 * k, 7 * k, 0, Math.PI * 2);
      ctx.moveTo(-5 * k, -4 * k);
      ctx.lineTo(-3 * k, -10 * k);
      ctx.lineTo(0, -5 * k);
      ctx.lineTo(3 * k, -10 * k);
      ctx.lineTo(5 * k, -4 * k);
      ctx.fill();
      ctx.fillStyle = '#3d3f47';
      ctx.fillRect(-6 * k, -1 * k, 12 * k, 3.4 * k);
      break;
    case 'ricochet':
      ctx.beginPath();
      ctx.moveTo(-8 * k, 6 * k);
      ctx.lineTo(-2 * k, -5 * k);
      ctx.lineTo(3 * k, 4 * k);
      ctx.lineTo(8 * k, -6 * k);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(8 * k, -6 * k, 2.2 * k, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'burn':
      ctx.beginPath();
      ctx.moveTo(0, -9 * k);
      ctx.quadraticCurveTo(8 * k, 0, 5 * k, 5 * k);
      ctx.quadraticCurveTo(0, 10 * k, -5 * k, 5 * k);
      ctx.quadraticCurveTo(-8 * k, 0, 0, -9 * k);
      ctx.fill();
      break;
    case 'rapid':
      ctx.beginPath();
      ctx.moveTo(-7 * k, -6 * k);
      ctx.lineTo(-1 * k, 0);
      ctx.lineTo(-7 * k, 6 * k);
      ctx.moveTo(1 * k, -6 * k);
      ctx.lineTo(7 * k, 0);
      ctx.lineTo(1 * k, 6 * k);
      ctx.stroke();
      break;
    case 'eye':
      ctx.beginPath();
      ctx.moveTo(-9 * k, 0);
      ctx.quadraticCurveTo(0, -9 * k, 9 * k, 0);
      ctx.quadraticCurveTo(0, 9 * k, -9 * k, 0);
      ctx.fill();
      ctx.fillStyle = COLORS.outline;
      ctx.beginPath();
      ctx.arc(0, 0, 3 * k, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'greed':
      ctx.beginPath();
      ctx.arc(0, 0, 7.5 * k, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLORS.goldDark;
      ctx.beginPath();
      ctx.arc(0, 0, 4 * k, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'hide':
      heart(k * 1.05);
      break;
    case 'regen':
      heart(k * 0.85, 1.5);
      ctx.fillRect(4 * k, -9 * k, 2 * k, 6 * k);
      ctx.fillRect(2 * k, -7 * k, 6 * k, 2 * k);
      break;
    case 'paws':
      ctx.beginPath();
      ctx.ellipse(0, 3 * k, 5 * k, 4 * k, 0, 0, Math.PI * 2);
      for (const [x, y] of [
        [-6, -3],
        [-2, -7],
        [2, -7],
        [6, -3],
      ]) {
        ctx.moveTo(x * k + 2 * k, y * k);
        ctx.arc(x * k, y * k, 2 * k, 0, Math.PI * 2);
      }
      ctx.fill();
      break;
    case 'bark':
      ctx.beginPath();
      ctx.moveTo(0, -9 * k);
      ctx.lineTo(8 * k, -6 * k);
      ctx.quadraticCurveTo(8 * k, 5 * k, 0, 9 * k);
      ctx.quadraticCurveTo(-8 * k, 5 * k, -8 * k, -6 * k);
      ctx.closePath();
      ctx.fill();
      break;
    case 'heavy':
      ctx.beginPath();
      ctx.moveTo(-8 * k, -4 * k);
      ctx.lineTo(3 * k, -4 * k);
      ctx.quadraticCurveTo(9 * k, 0, 3 * k, 4 * k);
      ctx.lineTo(-8 * k, 4 * k);
      ctx.closePath();
      ctx.fill();
      break;
    case 'sap':
      ctx.beginPath();
      ctx.moveTo(-7 * k, 7 * k);
      ctx.quadraticCurveTo(-8 * k, -6 * k, 8 * k, -8 * k);
      ctx.quadraticCurveTo(7 * k, 7 * k, -7 * k, 7 * k);
      ctx.fill();
      break;
  }
}

function drawChoice(ctx: CanvasRenderingContext2D, g: Game, ui: UiRects, W: number, H: number): void {
  const ch = g.choice;
  if (!ch) return;
  const t = ch.t;
  ctx.globalAlpha = Math.min(0.62, t * 3);
  ctx.fillStyle = '#0d140a';
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
  const cw = Math.min(350, W - 28);
  const cardH = 96;
  const gap = 14;
  const total = ch.cards.length * cardH + (ch.cards.length - 1) * gap;
  const y0 = Math.max(150, H * 0.5 - total / 2);
  const title = ch.source === 'cache' ? 'Тайник! Выбери бонус' : 'Выбери улучшение';
  text(ctx, title, W / 2, y0 - 44, Math.min(28, W / 13), '#ffffff', { lw: 6 });
  ch.cards.forEach((id, i) => {
    const def = CARDS[id];
    const k = Math.max(0, Math.min(1, (t - i * 0.08) / 0.3));
    if (k <= 0) return;
    const s = easeOutBack(k);
    const x = W / 2;
    const y = y0 + i * (cardH + gap) + cardH / 2;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.roundRect(-cw / 2, -cardH / 2 + 5, cw, cardH, 18);
    ctx.fillStyle = '#c9b48a';
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(-cw / 2, -cardH / 2, cw, cardH, 18);
    ctx.fillStyle = '#fff6e0';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = def.power ? '#e0a020' : COLORS.outline;
    ctx.stroke();
    const ix = -cw / 2 + 48;
    ctx.beginPath();
    ctx.arc(ix, 0, 30, 0, Math.PI * 2);
    ctx.fillStyle = def.color;
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    ctx.save();
    ctx.translate(ix, 0);
    glyph(ctx, id, 17);
    ctx.restore();
    const tx = -cw / 2 + 92;
    const tw = cw - 108;
    text(ctx, def.title, tx, -18, 21, COLORS.outline, { align: 'left', stroke: null });
    ctx.font = `700 15px ${FONT}`;
    const lines = wrap(ctx, def.desc, tw).slice(0, 2);
    lines.forEach((ln, j) => text(ctx, ln, tx, 8 + j * 19, 15, '#6b4a2b', { align: 'left', stroke: null, weight: 700 }));
    if (def.power) {
      ctx.beginPath();
      ctx.roundRect(cw / 2 - 66, -cardH / 2 - 10, 56, 22, 11);
      ctx.fillStyle = '#ffd23f';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = COLORS.outline;
      ctx.stroke();
      text(ctx, 'СИЛА', cw / 2 - 38, -cardH / 2 + 1, 12, COLORS.outline, { stroke: null });
    }
    ctx.restore();
    if (k >= 1) ui.cards[i] = { x: x - cw / 2, y: y - cardH / 2, w: cw, h: cardH };
  });
}

/** Полоса прогресса: где герой, где Поросль, станции, тайники и сундук. */
function drawProgress(ctx: CanvasRenderingContext2D, g: Game, W: number): void {
  const L0 = g.level.start.u;
  const L1 = g.chest.u;
  const bw = Math.min(W - 60, 300);
  const x0 = W / 2 - bw / 2 - 6;
  const y = 72;
  const p = (u: number): number => x0 + Math.max(0, Math.min(1, (u - L0) / (L1 - L0))) * bw;
  ctx.beginPath();
  ctx.roundRect(x0 - 3, y - 6, bw + 6, 12, 6);
  ctx.fillStyle = 'rgba(30,22,14,0.78)';
  ctx.fill();
  // Поросль
  const wx = p(g.wall.u);
  if (wx > x0) {
    ctx.beginPath();
    ctx.roundRect(x0, y - 3, wx - x0, 6, 3);
    ctx.fillStyle = '#a86cc1';
    ctx.fill();
  }
  for (const st of g.stations) {
    const sx = p(st.u);
    ctx.beginPath();
    ctx.moveTo(sx, y - 6);
    ctx.lineTo(sx + 5, y);
    ctx.lineTo(sx, y + 6);
    ctx.lineTo(sx - 5, y);
    ctx.closePath();
    ctx.fillStyle = st.bought ? '#7a7a6a' : COLORS.yellow;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
  }
  for (const c of g.caches) {
    if (c.opened || c.lost) continue;
    const cx = p(c.u);
    ctx.beginPath();
    ctx.arc(cx, y, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffe680';
    ctx.fill();
  }
  coin(ctx, x0 + bw + 2, y, 8);
  // герой
  const hx = p(g.hero.u);
  ctx.beginPath();
  ctx.arc(hx, y, 7, 0, Math.PI * 2);
  ctx.fillStyle = '#f4c430';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
}
