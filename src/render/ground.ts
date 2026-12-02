import { CFG, COLORS, OUTLINE_PX } from '../config';
import type { Game } from '../state';
import { scrX, scrY, upU, upV } from '../proj';
import { edgeAt, type World } from '../world';
import type { GroundPalette } from '../content/biomes';
import { lowerBoundU } from './util';
import { Camera } from './camera';

/**
 * Кэш земли: статичный слой рисуется в offscreen-холст с запасом M по краям
 * и перерисовывается, только когда камера ушла дальше запаса. В кадре — один drawImage.
 */
export class GroundCache {
  private c = document.createElement('canvas');
  private cx = this.c.getContext('2d', { alpha: false })!;
  private cam = new Camera();
  private key = '';
  private M = 0;

  draw(ctx: CanvasRenderingContext2D, g: Game, dpr: number): void {
    const cam = g.cam;
    const M = Math.round(Math.max(110, Math.min(cam.W, cam.H) * 0.28));
    const key = `${cam.W}x${cam.H}@${cam.S}/${dpr}/${M}/${g.level.id}`;
    const oc = this.cam;
    let dx = scrX(cam.u - oc.u, cam.v - oc.v) * cam.S;
    let dy = scrY(cam.u - oc.u, cam.v - oc.v) * cam.S;
    if (key !== this.key || Math.abs(dx) > M - 1 || Math.abs(dy) > M - 1) {
      if (key !== this.key) {
        this.key = key;
        this.M = M;
        this.c.width = Math.ceil((cam.W + 2 * M) * dpr);
        this.c.height = Math.ceil((cam.H + 2 * M) * dpr);
      }
      oc.W = cam.W + 2 * M;
      oc.H = cam.H + 2 * M;
      oc.S = cam.S;
      oc.cx = cam.cx + M;
      oc.cy = cam.cy + M;
      oc.u = cam.u;
      oc.v = cam.v;
      drawGround(this.cx, g.world, g.level.biome.ground, oc, dpr);
      dx = 0;
      dy = 0;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.c, Math.round((-this.M - dx) * dpr), Math.round((-this.M - dy) * dpr));
  }
}

/** Земля в мировой трансформации: плато, скала, трава, обрыв, лианы, пучки. */
export function drawGround(ctx: CanvasRenderingContext2D, w: World, B: GroundPalette, cam: Camera, dpr: number): void {
  const P = CFG.path;
  const S = cam.S;
  const [vu0, vu1] = cam.visibleU();
  const u0 = vu0 - 260;
  const u1 = vu1 + 260;
  const n = w.top.length;
  const i0 = Math.max(0, Math.floor((u0 - w.edgeU0) / w.edgeStep));
  const i1 = Math.min(n - 1, Math.ceil((u1 - w.edgeU0) / w.edgeStep));
  if (i1 <= i0) return;
  const U = (i: number): number => w.edgeU0 + i * w.edgeStep;
  const FAR = 7000;

  const m = cam.worldMatrix(dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = B.void;
  ctx.fillRect(0, 0, cam.W, cam.H);
  ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Высота скалы и глубина обрыва — экранная вертикаль (правило в proj.ts).
  const wu = upU(P.wallH);
  const wv = upV(P.wallH);
  const cu = upU(-P.cliffH);
  const cv = upV(-P.cliffH);

  // Плато (фон сверху)
  ctx.fillStyle = B.plateau;
  ctx.beginPath();
  ctx.moveTo(U(i0) + wu, w.top[i0] + wv);
  for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(U(i) + wu, w.top[i] + wv);
  ctx.lineTo(U(i1) + wu, -FAR);
  ctx.lineTo(U(i0) + wu, -FAR);
  ctx.closePath();
  ctx.fill();

  // Скальная стена
  ctx.fillStyle = B.rock;
  ctx.beginPath();
  ctx.moveTo(U(i0), w.top[i0]);
  for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(U(i), w.top[i]);
  for (let i = i1; i >= i0; i--) ctx.lineTo(U(i) + wu, w.top[i] + wv);
  ctx.closePath();
  ctx.fill();

  // Обрыв
  ctx.fillStyle = B.cliff;
  ctx.beginPath();
  ctx.moveTo(U(i0), w.bot[i0]);
  for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(U(i), w.bot[i]);
  for (let i = i1; i >= i0; i--) ctx.lineTo(U(i) + cu, w.bot[i] + cv);
  ctx.closePath();
  ctx.fill();

  // Слои породы на скале и обрыве (тёмные штрихи)
  ctx.lineWidth = 2.2 / S;
  ctx.strokeStyle = B.rockDark;
  ctx.setLineDash([26, 14]);
  for (const f of [0.38, 0.72]) {
    ctx.beginPath();
    for (let i = i0; i <= i1; i += 2) {
      const x = U(i) + wu * f;
      const y = (w.top[i] + 6) * (1 - f) + (w.top[i] + wv) * f;
      if (i === i0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = B.cliffDark;
  ctx.setLineDash([34, 20]);
  for (const f of [0.3, 0.62]) {
    ctx.beginPath();
    for (let i = i0; i <= i1; i += 2) {
      const x = U(i) + cu * f;
      const y = w.bot[i] - 4 + cv * f;
      if (i === i0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Трещины на скале
  ctx.beginPath();
  for (const c of w.cracks) {
    if (c.u < u0 || c.u > u1) continue;
    const base = edgeAt(w.top, w, c.u);
    const hm = (c.h0 + c.h1) * 0.5;
    ctx.moveTo(c.u + upU(c.h0), base + upV(c.h0));
    ctx.lineTo(c.u + upU(hm) + 3, base + upV(hm));
    ctx.lineTo(c.u + upU(c.h1), base + upV(c.h1));
  }
  ctx.strokeStyle = B.rockDark;
  ctx.lineWidth = 2.4 / S;
  ctx.stroke();

  // Трава
  ctx.fillStyle = B.grass;
  ctx.beginPath();
  ctx.moveTo(U(i0), w.top[i0]);
  for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(U(i), w.top[i]);
  for (let i = i1; i >= i0; i--) ctx.lineTo(U(i), w.bot[i]);
  ctx.closePath();
  ctx.fill();

  // Светлые пятна на траве
  ctx.fillStyle = B.grassLight;
  ctx.beginPath();
  for (let i = lowerBoundU(w.patches, u0 - 80); i < w.patches.length; i++) {
    const p = w.patches[i];
    if (p.u > u1 + 80) break;
    ctx.moveTo(p.u + p.rx, p.v);
    ctx.ellipse(p.u, p.v, p.rx, p.ry, 0, 0, Math.PI * 2);
  }
  ctx.fill();

  // Контуры краёв
  ctx.strokeStyle = COLORS.outline;
  ctx.lineWidth = OUTLINE_PX / S;
  ctx.beginPath();
  ctx.moveTo(U(i0) + wu, w.top[i0] + wv);
  for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(U(i) + wu, w.top[i] + wv);
  ctx.moveTo(U(i0), w.top[i0]);
  for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(U(i), w.top[i]);
  ctx.moveTo(U(i0), w.bot[i0]);
  for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(U(i), w.bot[i]);
  ctx.moveTo(U(i0) + cu, w.bot[i0] + cv);
  for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(U(i) + cu, w.bot[i] + cv);
  ctx.stroke();

  // --- Экранное пространство: вертикальные элементы ---
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const W = cam.W;
  const H = cam.H;

  // Пучки травы
  ctx.fillStyle = B.tuft;
  ctx.beginPath();
  for (let i = lowerBoundU(w.tufts, u0); i < w.tufts.length; i++) {
    const t = w.tufts[i];
    if (t.u > u1) break;
    const x = cam.sx(t.u, t.v);
    const y = cam.sy(t.u, t.v);
    if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue;
    const s = S * t.s;
    ctx.moveTo(x - 6 * s, y);
    ctx.lineTo(x - 5 * s, y - 7 * s);
    ctx.lineTo(x - 2.5 * s, y - 1 * s);
    ctx.lineTo(x, y - 10 * s);
    ctx.lineTo(x + 2.5 * s, y - 1 * s);
    ctx.lineTo(x + 5.5 * s, y - 7.5 * s);
    ctx.lineTo(x + 6 * s, y);
    ctx.closePath();
  }
  ctx.fill();

  // Лианы на обрыве
  const stems = new Path2D();
  const leaves = new Path2D();
  for (const vn of w.vines) {
    if (vn.u < u0 || vn.u > u1) continue;
    const vb = edgeAt(w.bot, w, vn.u) - 3;
    const x0 = cam.sx(vn.u, vb);
    const y0 = cam.sy(vn.u, vb);
    if (x0 < -30 || x0 > W + 30 || y0 > H + 10 || y0 + vn.len * S < -10) continue;
    const L = Math.min(vn.len, P.cliffH - 10) * S;
    stems.moveTo(x0, y0);
    const seg = 6;
    for (let k = 1; k <= seg; k++) {
      const yy = y0 + (L * k) / seg;
      const xx = x0 + Math.sin(vn.phase + k * 1.3) * 3.2 * S;
      stems.lineTo(xx, yy);
      if (k % 2 === 0) {
        const side = k % 4 === 0 ? 1 : -1;
        leaves.moveTo(xx + side * 6 * S, yy);
        leaves.ellipse(xx + side * 3.5 * S, yy, 4 * S, 2.4 * S, side * 0.5, 0, Math.PI * 2);
      }
    }
  }
  ctx.lineCap = 'round';
  ctx.strokeStyle = COLORS.outline;
  ctx.lineWidth = 5 * S;
  ctx.stroke(stems);
  ctx.strokeStyle = B.vine;
  ctx.lineWidth = 2.4 * S;
  ctx.stroke(stems);
  ctx.fillStyle = B.vineLeaf;
  ctx.fill(leaves);
  ctx.lineWidth = 1.4 * S;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke(leaves);

  // Кусты на плато
  const lift = P.wallH * S;
  for (const b of w.bushes) {
    if (b.u < u0 || b.u > u1) continue;
    const x = cam.sx(b.u, b.v);
    const y = cam.sy(b.u, b.v) - lift;
    if (x < -40 || x > W + 40 || y < -40 || y > H + 40) continue;
    const r = b.r * S;
    const p = new Path2D();
    p.arc(x, y - r * 0.6, r, 0, Math.PI * 2);
    p.moveTo(x - r * 0.5 + r * 0.75, y - r * 0.1);
    p.arc(x - r * 0.9, y - r * 0.1, r * 0.75, 0, Math.PI * 2);
    p.moveTo(x + r * 0.9 + r * 0.7, y - r * 0.05);
    p.arc(x + r * 0.9, y - r * 0.05, r * 0.7, 0, Math.PI * 2);
    ctx.lineWidth = OUTLINE_PX * 1.6;
    ctx.strokeStyle = 'rgba(59,42,26,0.55)';
    ctx.stroke(p);
    ctx.fillStyle = B.bush;
    ctx.fill(p);
    ctx.fillStyle = B.bushLight;
    ctx.beginPath();
    ctx.arc(x - r * 0.3, y - r * 0.95, r * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }
}
