// Рисунки волн (src/entities/waves.ts): след на земле и фронт. У каждой волны свой фронт — по нему её и узнают:
// языки пламени, кристаллы льда, шипы из земли, полосы ветра, валуны, падающие метеориты.
// Новая волна — запись в WAVES и функция в FRONT под тем же id.
import { CFG, COLORS } from '../config';
import { WAVES, type Wave, type WaveKind } from '../entities/waves';
import type { Game } from '../state';

/** Фигура фронта в точке (x, y) на земле: h — высота в px, S — масштаб, n — номер места в ряду, t — время. */
type Front = (ctx: CanvasRenderingContext2D, x: number, y: number, h: number, S: number, t: number, n: number) => void;

const pen = (ctx: CanvasRenderingContext2D, w = 2.4): void => {
  ctx.lineWidth = w;
  ctx.strokeStyle = COLORS.outline;
};

const FRONT: Record<WaveKind, Front> = {
  // язык пламени: капля, внутри жёлтая сердцевина
  waveFire(ctx, x, y, h, S, t, n) {
    const lean = Math.sin(t * 11 + n) * 6 * S;
    pen(ctx);
    ctx.beginPath();
    ctx.moveTo(x - 11 * S, y);
    ctx.quadraticCurveTo(x - 13 * S, y - h * 0.55, x + lean, y - h);
    ctx.quadraticCurveTo(x + 13 * S, y - h * 0.5, x + 11 * S, y);
    ctx.closePath();
    ctx.fillStyle = '#ff7a3d';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 5 * S, y);
    ctx.quadraticCurveTo(x - 6 * S, y - h * 0.35, x + lean * 0.5, y - h * 0.6);
    ctx.quadraticCurveTo(x + 6 * S, y - h * 0.3, x + 5 * S, y);
    ctx.closePath();
    ctx.fillStyle = '#ffe14a';
    ctx.fill();
  },
  // кристалл: гранёный шип с бликом
  waveFrost(ctx, x, y, h, S) {
    pen(ctx);
    ctx.beginPath();
    ctx.moveTo(x - 8 * S, y);
    ctx.lineTo(x - 3 * S, y - h * 0.7);
    ctx.lineTo(x + 2 * S, y - h);
    ctx.lineTo(x + 6 * S, y - h * 0.6);
    ctx.lineTo(x + 9 * S, y);
    ctx.closePath();
    ctx.fillStyle = '#7ad8ff';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 3 * S, y - 3 * S);
    ctx.lineTo(x, y - h * 0.82);
    ctx.lineTo(x + 2 * S, y - 3 * S);
    ctx.closePath();
    ctx.fillStyle = '#e8fbff';
    ctx.fill();
  },
  // шип из земли: клык с тёмной гранью, у основания — вывороченные комья
  waveSpikes(ctx, x, y, h, S, _t, n) {
    const lean = (n % 2 ? 1 : -1) * 4 * S;
    pen(ctx);
    ctx.beginPath();
    ctx.moveTo(x - 9 * S, y);
    ctx.lineTo(x + lean, y - h);
    ctx.lineTo(x + 9 * S, y);
    ctx.closePath();
    ctx.fillStyle = '#d9b77a';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 1.5 * S, y);
    ctx.lineTo(x + lean, y - h);
    ctx.lineTo(x + 9 * S, y);
    ctx.closePath();
    ctx.fillStyle = '#9a744a';
    ctx.fill();
    ctx.fillStyle = '#6b4a2b';
    for (const dx of [-12, 11]) {
      ctx.beginPath();
      ctx.ellipse(x + dx * S, y + 1, 4.5 * S, 2.6 * S, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  // ветер: две изогнутые полосы, уходящие вперёд, и сорванный лист
  waveWind(ctx, x, y, h, S, t, n) {
    ctx.lineCap = 'round';
    for (let i = 0; i < 2; i++) {
      const yy = y - h * (0.3 + i * 0.42);
      const len = (30 + 12 * Math.sin(n * 1.3 + i)) * S;
      const curl = Math.sin(t * 9 + n + i * 2) * 5 * S;
      ctx.beginPath();
      ctx.moveTo(x - len, yy + curl);
      ctx.quadraticCurveTo(x - len * 0.3, yy - 9 * S, x + 6 * S, yy);
      ctx.lineWidth = 6.5;
      ctx.strokeStyle = 'rgba(40,70,60,0.55)';
      ctx.stroke();
      ctx.lineWidth = 3.6;
      ctx.strokeStyle = '#eafff4';
      ctx.stroke();
    }
    const a = t * 7 + n * 2.1;
    ctx.save();
    ctx.translate(x - 14 * S + Math.cos(a) * 8 * S, y - h * 0.55 + Math.sin(a) * 8 * S);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.ellipse(0, 0, 5 * S, 2.6 * S, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#7ec86a';
    ctx.fill();
    pen(ctx, 1.6);
    ctx.stroke();
    ctx.restore();
  },
  // валун: катится и подпрыгивает, за ним пыль
  waveRocks(ctx, x, y, _h, S, t, n) {
    const r = (12 + (n % 3) * 3) * S;
    const hop = Math.abs(Math.sin(t * 8 + n * 1.7)) * 9 * S;
    ctx.fillStyle = 'rgba(214,196,160,0.75)';
    for (let i = 0; i < 2; i++) {
      ctx.beginPath();
      ctx.arc(x - (16 + i * 11) * S, y - (3 + i * 3) * S, (7 - i * 2) * S, 0, Math.PI * 2);
      ctx.fill();
    }
    const cy = y - r - hop;
    pen(ctx);
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = t * 7 + n + (i * Math.PI * 2) / 7;
      const rr = r * (i % 2 ? 0.86 : 1);
      ctx.lineTo(x + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = '#a9a39a';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x - r * 0.25, cy - r * 0.25, r * 0.45, 0, Math.PI * 2);
    ctx.fillStyle = '#cfc9be';
    ctx.fill();
  },
  // метеорит: падает наискось с огненным хвостом, у земли — вспышка
  waveMeteor(ctx, x, y, _h, S, t, n) {
    const p = (t * 2.3 + n * 0.37) % 1;
    const mx = x - (1 - p) * 46 * S;
    const my = y - (1 - p) * 190 * S;
    const tail = ctx.createLinearGradient(mx, my, mx - 30 * S, my - 120 * S);
    tail.addColorStop(0, 'rgba(255,190,70,0.9)');
    tail.addColorStop(1, 'rgba(255,90,60,0)');
    ctx.beginPath();
    ctx.moveTo(mx - 6 * S, my);
    ctx.lineTo(mx - 30 * S, my - 120 * S);
    ctx.lineTo(mx + 6 * S, my);
    ctx.closePath();
    ctx.fillStyle = tail;
    ctx.fill();
    pen(ctx);
    ctx.beginPath();
    ctx.arc(mx, my, 8 * S, 0, Math.PI * 2);
    ctx.fillStyle = '#7a2a3a';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(mx + 2 * S, my + 2 * S, 4 * S, 0, Math.PI * 2);
    ctx.fillStyle = '#ffb347';
    ctx.fill();
    if (p > 0.82) {
      const k = (p - 0.82) / 0.18;
      ctx.beginPath();
      ctx.ellipse(x, y, 22 * S * k, 9 * S * k, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,236,150,${0.9 * (1 - k)})`;
      ctx.fill();
    }
  },
};

/** Сколько рядов фигур тянется за фронтом (у шипов они остаются торчать позади и уходят в землю). */
const ROWS: Partial<Record<WaveKind, number>> = { waveSpikes: 4, waveFrost: 2 };
const ROW_STEP = 36;

/** Доля пройденного пути волны: 0 — только пущена, 1 — дошла до конца. */
function waveK(w: Wave): number {
  return Math.min(1, (w.u - w.u0) / WAVES[w.kind].reach);
}

/** След волны на земле: полоса во всю ширину тропы, яркая у фронта и гаснущая позади. Лежит на земле. */
export function drawWaveGround(ctx: CanvasRenderingContext2D, g: Game, m: number[], dpr: number): void {
  if (!g.waves.length) return;
  const hw = CFG.path.halfWidth + 30;
  ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
  for (const w of g.waves) {
    const k = waveK(w);
    const tail = Math.min(150, w.u - w.u0);
    const col = WAVES[w.kind].color;
    const gr = ctx.createLinearGradient(w.u - tail, 0, w.u, 0);
    gr.addColorStop(0, `${col}00`);
    gr.addColorStop(0.8, `${col}55`);
    gr.addColorStop(1, `${col}cc`);
    ctx.globalAlpha = 1 - k * k;
    ctx.fillStyle = gr;
    ctx.fillRect(w.u - tail, -hw, tail, hw * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(w.u - 5, -hw, 5, hw * 2);
  }
  ctx.globalAlpha = 1;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

/** Фронт волны: стоящие фигуры по линии поперёк тропы (и ряды за ней, если у волны они есть). */
export function drawWaveFront(ctx: CanvasRenderingContext2D, g: Game, S: number, time: number): void {
  if (!g.waves.length) return;
  const cam = g.cam;
  const hw = CFG.path.halfWidth + 20;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const w of g.waves) {
    const fade = 1 - waveK(w) * waveK(w);
    const draw = FRONT[w.kind];
    const rows = ROWS[w.kind] ?? 1;
    // дальние ряды рисуются первыми: ближние их перекрывают
    for (let r = rows - 1; r >= 0; r--) {
      const u = w.u - r * ROW_STEP;
      if (u < w.u0) continue;
      const shrink = 1 - r / rows;
      let n = r * 7;
      for (let v = -hw + (r % 2) * 15; v <= hw; v += 30) {
        n++;
        const x = cam.sx(u, v);
        const y = cam.sy(u, v);
        if (x < -80 || x > cam.W + 80 || y < -80 || y > cam.H + 200) continue;
        const flick = 0.78 + 0.3 * Math.sin(time * 19 + n * 2.4);
        const h = (46 + 14 * Math.sin(n * 1.7)) * S * flick * (0.6 + 0.4 * fade) * shrink;
        ctx.globalAlpha = Math.min(1, fade * 1.2);
        draw(ctx, x, y, h, S, time, n);
      }
    }
  }
  ctx.globalAlpha = 1;
}
