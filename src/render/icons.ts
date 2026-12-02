// Иллюстрации для плиток выбора и площадок: оружие, енот-напарник, перки.
import { WAVES } from '../entities/waves';
import { COLORS, OUTLINE_PX } from '../config';
import type { Ally } from '../entities/allies';
import type { PerkId } from '../entities/perks';
import { allyBody } from './characters';
import type { WeaponId } from '../arsenal';
import { WEAPON_ART, drawTrim, drawTrimBack, iconOutline } from './weapons';
import { mix } from './util';

const OUT = COLORS.outline;

/** Ширина оружия для вписывания в плитку, юниты. */
export function weaponSpan(id: WeaponId, tier: number): number {
  return WEAPON_ART[id].len[tier] + 18;
}

/** Оружие id на ступени tier в текущей трансформации, по центру, слегка задрано вверх. trim — отделка 0–3. */
export function weaponLocal(ctx: CanvasRenderingContext2D, id: WeaponId, tier: number, pxPerUnit: number, time: number, trim = 0): void {
  const art = WEAPON_ART[id];
  const len = art.len[tier];
  const pen = (): void => {
    ctx.lineWidth = iconOutline(pxPerUnit);
    ctx.strokeStyle = OUT;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
  };
  ctx.save();
  ctx.rotate(-0.22);
  ctx.translate(-(len - 8) / 2, 0);
  pen();
  drawTrimBack(ctx, len, trim, time);
  ctx.save();
  art.draw(ctx, { tier, time, spin: time * 4, heat: 0 });
  ctx.restore();
  pen();
  drawTrim(ctx, len, trim, time);
  ctx.restore();
}

/** Енот уровня level в текущей трансформации, ножки в (0,0). */
export function allyLocal(ctx: CanvasRenderingContext2D, level: number, pxPerUnit: number, time: number): void {
  const a: Ally = {
    u: 0,
    v: 0,
    level,
    cd: 0,
    target: null,
    face: 1,
    aimX: 0.93,
    aimY: -0.36,
    recoil: 0,
    flashT: 0,
    walk: 0,
    moving: false,
    spawnT: 1,
  };
  ctx.save();
  allyBody(ctx, a, pxPerUnit, time, false);
  ctx.restore();
}

/** Иконка в экранных координатах: центр (cx,cy), размер size px. */
export function drawWeaponIcon(ctx: CanvasRenderingContext2D, id: WeaponId, tier: number, cx: number, cy: number, size: number, dpr: number, time: number, trim = 0): void {
  const k = size / weaponSpan(id, tier);
  ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * cx, dpr * cy);
  weaponLocal(ctx, id, tier, k, time, trim);
}

export function drawAllyIcon(ctx: CanvasRenderingContext2D, level: number, cx: number, cy: number, size: number, dpr: number, time: number): void {
  const k = size / 58;
  ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * (cx - 4 * k), dpr * (cy + size * 0.36));
  allyLocal(ctx, level, k, time);
}

export function drawPerkIcon(ctx: CanvasRenderingContext2D, id: PerkId, cx: number, cy: number, size: number, dpr: number, time: number): void {
  const k = size / 46;
  ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * cx, dpr * cy);
  perkLocal(ctx, id, k, time);
}

function fs(ctx: CanvasRenderingContext2D, fill: string): void {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.stroke();
}

function heart(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y + 9 * s);
  ctx.bezierCurveTo(x - 14 * s, y - 1 * s, x - 8 * s, y - 13 * s, x, y - 5 * s);
  ctx.bezierCurveTo(x + 8 * s, y - 13 * s, x + 14 * s, y - 1 * s, x, y + 9 * s);
  ctx.closePath();
}

function bullet(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, w: number, rot: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.roundRect(-len / 2, -w / 2, len * 0.62, w, 1.5);
  fs(ctx, '#d9a21b');
  ctx.beginPath();
  ctx.moveTo(len * 0.12, -w / 2);
  ctx.quadraticCurveTo(len / 2 + 1, -w / 2, len / 2 + 1, 0);
  ctx.quadraticCurveTo(len / 2 + 1, w / 2, len * 0.12, w / 2);
  ctx.closePath();
  fs(ctx, '#c9ced8');
  ctx.restore();
}

/** Перк в текущей трансформации, рисунок примерно в квадрате ±20 юнитов. */
export function perkLocal(ctx: CanvasRenderingContext2D, id: PerkId, pxPerUnit: number, time: number): void {
  const lw = OUTLINE_PX / pxPerUnit;
  ctx.save();
  ctx.lineWidth = lw;
  ctx.strokeStyle = OUT;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const pulse = 1 + Math.sin(time * 5) * 0.04;
  switch (id) {
    case 'ricochet': {
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(-17, 12);
      ctx.lineTo(-4, -8);
      ctx.lineTo(8, 10);
      ctx.strokeStyle = '#7ab8ff';
      ctx.lineWidth = lw * 1.1;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineWidth = lw;
      ctx.strokeStyle = OUT;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 ? 2.6 : 6;
        const a = (i / 8) * Math.PI * 2;
        ctx.lineTo(-4 + Math.cos(a) * r, -8 + Math.sin(a) * r);
      }
      ctx.closePath();
      fs(ctx, '#ffe14a');
      bullet(ctx, 12, 6, 16, 6, -0.9);
      break;
    }
    case 'burn': {
      ctx.scale(pulse, pulse);
      const flame = (s: number, c: string, oy: number): void => {
        ctx.beginPath();
        ctx.moveTo(0, -20 * s + oy);
        ctx.bezierCurveTo(12 * s, -6 * s + oy, 14 * s, 6 * s + oy, 0, 16 * s + oy);
        ctx.bezierCurveTo(-14 * s, 6 * s + oy, -12 * s, -4 * s + oy, -4 * s, -10 * s + oy);
        ctx.quadraticCurveTo(-3 * s, -4 * s + oy, 0, -20 * s + oy);
        ctx.closePath();
        fs(ctx, c);
      };
      flame(1, '#ff5a2a', 0);
      ctx.lineWidth = lw * 0.6;
      flame(0.68, '#ff9a2e', 4);
      flame(0.38, '#ffe14a', 8);
      break;
    }
    case 'rapid': {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = lw * 0.9;
      ctx.beginPath();
      for (const [x, y] of [
        [-19, -7],
        [-17, 1],
        [-19, 9],
      ]) {
        ctx.moveTo(x, y);
        ctx.lineTo(x + 8, y);
      }
      ctx.stroke();
      ctx.strokeStyle = OUT;
      ctx.lineWidth = lw;
      bullet(ctx, 0, -6, 18, 7, 0);
      bullet(ctx, 6, 6, 18, 7, 0);
      break;
    }
    case 'eye': {
      ctx.beginPath();
      ctx.moveTo(-19, 0);
      ctx.quadraticCurveTo(0, -18, 19, 0);
      ctx.quadraticCurveTo(0, 18, -19, 0);
      ctx.closePath();
      fs(ctx, '#ffffff');
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      fs(ctx, '#3a8be0');
      ctx.beginPath();
      ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = '#111';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-2.4, -2.6, 1.8, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#e8322a';
      ctx.lineWidth = lw * 0.8;
      ctx.beginPath();
      ctx.arc(0, 0, 14 * pulse, 0, Math.PI * 2);
      ctx.moveTo(0, -20);
      ctx.lineTo(0, -12);
      ctx.moveTo(0, 12);
      ctx.lineTo(0, 20);
      ctx.moveTo(-22, 0);
      ctx.lineTo(-15, 0);
      ctx.moveTo(15, 0);
      ctx.lineTo(22, 0);
      ctx.stroke();
      break;
    }
    case 'greed': {
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.translate(-4 + i * 1.5, 8 - i * 5);
        ctx.rotate(-0.15 + i * 0.08);
        ctx.beginPath();
        ctx.roundRect(-13, -6, 26, 12, 2);
        fs(ctx, i === 2 ? '#8ad67e' : '#71c46a');
        ctx.beginPath();
        ctx.arc(0, 0, 3, 0, Math.PI * 2);
        ctx.fillStyle = '#c9f2bc';
        ctx.fill();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(11, -10, 8, 0, Math.PI * 2);
      fs(ctx, '#ffcc33');
      ctx.beginPath();
      ctx.arc(11, -10, 4, 0, Math.PI * 2);
      ctx.strokeStyle = '#d99a12';
      ctx.stroke();
      break;
    }
    case 'hide': {
      ctx.scale(pulse, pulse);
      heart(ctx, -2, 1, 1.45);
      fs(ctx, '#ff4a5a');
      ctx.beginPath();
      ctx.ellipse(-10, -7, 3.4, 2.2, -0.6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(12, 10, 7.5, 0, Math.PI * 2);
      fs(ctx, '#ffffff');
      ctx.fillStyle = '#ff4a5a';
      ctx.fillRect(10.6, 5.5, 2.8, 9);
      ctx.fillRect(7.5, 8.6, 9, 2.8);
      break;
    }
    case 'regen': {
      heart(ctx, -2, 3, 1.25);
      fs(ctx, '#ff8fa0');
      // росток
      ctx.beginPath();
      ctx.moveTo(8, -4);
      ctx.quadraticCurveTo(8, -14, 18, -16);
      ctx.quadraticCurveTo(17, -6, 8, -4);
      ctx.closePath();
      fs(ctx, '#7ee05a');
      ctx.fillStyle = '#ffffff';
      for (const [x, y, r] of [
        [-14, -12, 2.2],
        [16, 6, 1.8],
        [-16, 8, 1.5],
      ]) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(time * 2);
        ctx.fillRect(-r, -r / 3, r * 2, (r * 2) / 3);
        ctx.fillRect(-r / 3, -r, (r * 2) / 3, r * 2);
        ctx.restore();
      }
      break;
    }
    case 'paws': {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = lw * 0.9;
      ctx.beginPath();
      ctx.moveTo(-20, 4);
      ctx.lineTo(-12, 4);
      ctx.moveTo(-21, 11);
      ctx.lineTo(-11, 11);
      ctx.stroke();
      ctx.strokeStyle = OUT;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.ellipse(4, 7, 9, 7.5, 0, 0, Math.PI * 2);
      fs(ctx, '#8a5a33');
      for (const [x, y] of [
        [-5, -5],
        [1, -11],
        [9, -11],
        [14, -4],
      ]) {
        ctx.beginPath();
        ctx.ellipse(x, y, 3.6, 4.4, 0, 0, Math.PI * 2);
        fs(ctx, '#8a5a33');
      }
      ctx.beginPath();
      ctx.ellipse(4, 8, 5, 4, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#c99459';
      ctx.fill();
      break;
    }
    case 'bark': {
      ctx.beginPath();
      ctx.moveTo(0, -20);
      ctx.lineTo(16, -14);
      ctx.quadraticCurveTo(16, 8, 0, 20);
      ctx.quadraticCurveTo(-16, 8, -16, -14);
      ctx.closePath();
      fs(ctx, '#8a5a33');
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = '#6b4426';
      ctx.lineWidth = lw * 0.6;
      for (const r of [5, 10, 15]) {
        ctx.beginPath();
        ctx.ellipse(0, -2, r, r * 1.1, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
      ctx.beginPath();
      ctx.moveTo(0, -20);
      ctx.lineTo(16, -14);
      ctx.quadraticCurveTo(16, 8, 0, 20);
      ctx.quadraticCurveTo(-16, 8, -16, -14);
      ctx.closePath();
      ctx.lineWidth = lw * 1.8;
      ctx.strokeStyle = '#c9ced8';
      ctx.stroke();
      ctx.lineWidth = lw;
      ctx.strokeStyle = OUT;
      ctx.stroke();
      break;
    }
    case 'heavy': {
      bullet(ctx, 0, 0, 32, 13, -0.55);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = lw * 0.8;
      ctx.beginPath();
      ctx.moveTo(-20, 14);
      ctx.lineTo(-12, 8);
      ctx.moveTo(-14, 19);
      ctx.lineTo(-6, 13);
      ctx.stroke();
      break;
    }
    case 'slowWall': {
      // росток Поросли, придавленный солонкой
      ctx.beginPath();
      ctx.moveTo(-18, 16);
      ctx.quadraticCurveTo(-10, 2, -16, -8);
      ctx.quadraticCurveTo(-4, -2, -6, 16);
      ctx.closePath();
      fs(ctx, '#6b3d80');
      ctx.beginPath();
      ctx.arc(-15, -9, 3.4, 0, Math.PI * 2);
      fs(ctx, '#c77dff');
      ctx.save();
      ctx.translate(8, -2);
      ctx.rotate(0.5);
      ctx.beginPath();
      ctx.roundRect(-8, -12, 16, 22, 4);
      fs(ctx, '#f4f0e6');
      ctx.beginPath();
      ctx.roundRect(-9, -17, 18, 7, 3);
      fs(ctx, '#b9c2cc');
      ctx.restore();
      ctx.fillStyle = '#ffffff';
      for (const [dx, dy] of [[-2, 14], [3, 18], [-7, 19]]) {
        ctx.beginPath();
        ctx.arc(dx, dy, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'waveFire':
    case 'waveFrost':
    case 'waveSpikes':
    case 'waveWind':
    case 'waveRocks':
    case 'waveMeteor': {
      const col = WAVES[id].color;
      // Раскладка в поле ±23: слева знак волны (по нему её отличают) в своей зоне x ∈ [−22, 2],
      // справа две дуги фронта, уходящие вправо, в зоне x ∈ [6, 21]. Зоны не пересекаются ни при каком знаке.
      const drift = Math.sin(time * 5) * 0.8;
      for (const [c, r, ink] of [[0, 11, col], [3, 16, mix(col, '#ffffff', 0.55)]] as [number, number, string][]) {
        ctx.beginPath();
        ctx.arc(c + drift, 0, r, -0.95, 0.95);
        ctx.lineWidth = lw * 3.4;
        ctx.strokeStyle = OUT;
        ctx.stroke();
        ctx.lineWidth = lw * 1.9;
        ctx.strokeStyle = ink;
        ctx.stroke();
      }
      ctx.lineWidth = lw;
      ctx.strokeStyle = OUT;
      ctx.save();
      ctx.translate(-10, 1);
      ctx.scale(1.15, 1.15);
      if (id === 'waveFire') {
        ctx.beginPath();
        ctx.moveTo(-6, 8);
        ctx.quadraticCurveTo(-8, -3, 0, -11);
        ctx.quadraticCurveTo(8, -2, 6, 8);
        ctx.closePath();
        fs(ctx, col);
        ctx.beginPath();
        ctx.moveTo(-2.5, 8);
        ctx.quadraticCurveTo(-3, 1, 0.5, -3);
        ctx.quadraticCurveTo(3.5, 2, 2.5, 8);
        ctx.closePath();
        ctx.fillStyle = '#ffe14a';
        ctx.fill();
      } else if (id === 'waveFrost') {
        for (const [w2, c2] of [[lw * 1.6, OUT], [lw * 0.8, '#e8fbff']] as [number, string][]) {
          ctx.lineWidth = w2;
          ctx.strokeStyle = c2;
          for (let i = 0; i < 3; i++) {
            const a2 = (i * Math.PI) / 3;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a2) * -9, Math.sin(a2) * -9);
            ctx.lineTo(Math.cos(a2) * 9, Math.sin(a2) * 9);
            ctx.stroke();
          }
        }
      } else if (id === 'waveSpikes') {
        for (const [dx, hh] of [[-6, 12], [0, 18], [6, 11]]) {
          ctx.beginPath();
          ctx.moveTo(dx - 4, 9);
          ctx.lineTo(dx, 9 - hh);
          ctx.lineTo(dx + 4, 9);
          ctx.closePath();
          fs(ctx, '#d9b77a');
        }
      } else if (id === 'waveWind') {
        for (const [w2, c2] of [[lw * 2.2, OUT], [lw * 1.1, '#eafff4']] as [number, string][]) {
          ctx.lineWidth = w2;
          ctx.strokeStyle = c2;
          for (const yy of [-6, 1, 8]) {
            ctx.beginPath();
            ctx.moveTo(-9, yy);
            ctx.quadraticCurveTo(0, yy - 6, 7, yy);
            ctx.stroke();
          }
        }
      } else if (id === 'waveRocks') {
        ctx.beginPath();
        for (let i = 0; i < 7; i++) {
          const a2 = (i * Math.PI * 2) / 7;
          const rr = i % 2 ? 8 : 10;
          ctx.lineTo(Math.cos(a2) * rr, Math.sin(a2) * rr);
        }
        ctx.closePath();
        fs(ctx, '#a9a39a');
      } else {
        ctx.beginPath();
        ctx.moveTo(-9, -12);
        ctx.lineTo(3, 2);
        ctx.lineTo(-2, 5);
        ctx.closePath();
        ctx.fillStyle = '#ffb347';
        ctx.fill();
        // метеорит светлее, чем раньше: на тёмной кнопке тёмно-бордовый пропадал
        ctx.beginPath();
        ctx.arc(2, 4, 6.5, 0, Math.PI * 2);
        fs(ctx, '#c4485e');
        ctx.beginPath();
        ctx.arc(0, 2, 2.2, 0, Math.PI * 2);
        ctx.fillStyle = '#ffb3a8';
        ctx.fill();
      }
      ctx.restore();
      break;
    }
    case 'sap': {
      ctx.beginPath();
      ctx.moveTo(-16, 16);
      ctx.quadraticCurveTo(-18, -12, 16, -18);
      ctx.quadraticCurveTo(14, 14, -16, 16);
      ctx.closePath();
      fs(ctx, '#7ee05a');
      ctx.beginPath();
      ctx.moveTo(-14, 14);
      ctx.quadraticCurveTo(0, 0, 12, -14);
      ctx.strokeStyle = '#4a9a3c';
      ctx.stroke();
      ctx.strokeStyle = OUT;
      ctx.beginPath();
      ctx.moveTo(10, 2);
      ctx.quadraticCurveTo(17, 11, 10, 15);
      ctx.quadraticCurveTo(3, 11, 10, 2);
      ctx.closePath();
      fs(ctx, '#ffb347');
      break;
    }
  }
  ctx.restore();
}
