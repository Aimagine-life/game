// Отделка оружия по уровню прокачки в мастерской: видна в лапах бобра на любой ступени.
// Оружие бывает любой формы (ружьё, гусь, микроволновка), поэтому отделка никогда не ложится на сам рисунок:
// сияние — позади оружия, брелок и бант — у рукояти, искры — вокруг.
// 1 — бронзовый брелок-жёлудь, 2 — золотой брелок и бант, 3 — ещё и сияние с искрами.
import { OUT, ell, fs, line } from './kit';

/** Слой ПОД оружием: сияние 10-го уровня. */
export function drawTrimBack(ctx: CanvasRenderingContext2D, len: number, rank: number, time: number): void {
  if (rank < 3) return;
  const glow = 0.3 + 0.14 * Math.sin(time * 4);
  ctx.save();
  ctx.globalAlpha *= glow;
  ell(ctx, len * 0.5, -1, len * 0.66, 13);
  ctx.fillStyle = '#ffe14a';
  ctx.fill();
  ctx.globalAlpha *= 0.7;
  ell(ctx, len * 0.5, -1, len * 0.8, 17);
  ctx.fill();
  ctx.restore();
}

/** Слой НАД оружием: брелок у рукояти, бант, искры вокруг. */
export function drawTrim(ctx: CanvasRenderingContext2D, len: number, rank: number, time: number): void {
  if (rank <= 0) return;
  const gold = rank >= 2;
  // брелок-жёлудь на шнурке у рукояти
  const sw = Math.sin(time * 3.2) * 1.6;
  line(ctx, [0.5, 5, 0.5 + sw * 0.5, 10.5], '#6b4426', 0.9);
  ell(ctx, 0.5 + sw, 13, 2.5, 3.1);
  fs(ctx, gold ? '#ffd23f' : '#c98a4a');
  ctx.beginPath();
  ctx.arc(0.5 + sw, 11.8, 2.7, Math.PI, 0);
  ctx.closePath();
  fs(ctx, gold ? '#d9a21b' : '#7a4a26');
  if (gold) {
    // красный бант на рукояти
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0.5, 5.6);
      ctx.lineTo(0.5 + sx * 4.6, 3.2);
      ctx.lineTo(0.5 + sx * 4.6, 8);
      ctx.closePath();
      fs(ctx, '#ff5a6a');
    }
    ell(ctx, 0.5, 5.6, 1.5, 1.5);
    fs(ctx, '#d93a4e');
  }
  if (rank >= 3) {
    // искры вокруг оружия (над и под ним, не на нём)
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#f0a020';
    const lw = ctx.lineWidth;
    ctx.lineWidth = 0.6;
    for (let i = 0; i < 4; i++) {
      const ph = (time * 0.8 + i / 4) % 1;
      const x = len * (0.12 + 0.88 * ((i * 0.37 + ph * 0.3) % 1));
      const y = (i % 2 ? 12 : -13) + Math.sin(ph * 7 + i * 2) * 2;
      const r = 2.1 * Math.sin(ph * Math.PI);
      if (r < 0.3) continue;
      ctx.beginPath();
      for (let j = 0; j < 8; j++) {
        const rr = j % 2 ? r * 0.38 : r;
        const a = (j * Math.PI) / 4;
        ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.lineWidth = lw;
    ctx.strokeStyle = OUT;
  }
}
