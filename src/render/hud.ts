import { CFG, COLORS, FONT } from '../config';
import { hintTarget, type Game } from '../state';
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
    const val = fmt(CFG.chest.price);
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
    text(ctx, 'Нажми, чтобы пропустить', W / 2, y + size + 18, 13, 'rgba(255,255,255,0.85)', { lw: 3 });
    ctx.globalAlpha = 1;
  }

  // «Нужно улучшение»
  if (g.phase === 'play' && g.needHint && hintTarget(g)?.need) {
    const size = Math.min(19, W / 21);
    const y = 92;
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

  // Карточка победы
  ui.replay = null;
  if (g.phase === 'won') {
    const k = Math.min(1, g.winT / 0.4);
    ctx.globalAlpha = 0.5 * k;
    ctx.fillStyle = '#10180c';
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
    const cw = Math.min(330, W - 36);
    const ch = 300;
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
    // лента-заголовок
    ctx.beginPath();
    ctx.roundRect(-cw / 2 + 14, -ch / 2 + 14, cw - 28, 52, 16);
    ctx.fillStyle = '#58ad5a';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    text(ctx, 'Сундук открыт!', 0, -ch / 2 + 41, 28, '#ffffff', { lw: 6 });
    const secs = Math.round(g.stats.time);
    const time = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
    const rows: [string, string][] = [
      ['Заработано', fmt(g.earned)],
      ['Время', time],
    ];
    rows.forEach(([a, b], i) => {
      const yy = 10 + i * 34;
      text(ctx, a, -cw / 2 + 30, yy, 19, '#6b4a2b', { align: 'left', stroke: null });
      if (i === 0) {
        ctx.font = `900 21px ${FONT}`;
        coin(ctx, cw / 2 - 30 - ctx.measureText(b).width - 16, yy, 10);
      }
      text(ctx, b, cw / 2 - 30, yy, 21, COLORS.outline, { align: 'right', stroke: null });
    });
    const bw = cw - 60;
    const bh = 54;
    const by = ch / 2 - bh - 22;
    const pulse = 1 + Math.sin(t * 5) * 0.03;
    ctx.save();
    ctx.translate(0, by + bh / 2);
    ctx.scale(pulse, pulse);
    ctx.beginPath();
    ctx.roundRect(-bw / 2, -bh / 2 + 4, bw, bh, 16);
    ctx.fillStyle = '#2f7a32';
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 16);
    ctx.fillStyle = '#58c25a';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    text(ctx, 'Сыграть ещё раз', 0, 1, 22, '#ffffff', { lw: 5 });
    ctx.restore();
    ctx.restore();
    if (k >= 1) ui.replay = { x: cx - bw / 2, y: cy + by, w: bw, h: bh };
  }
}
