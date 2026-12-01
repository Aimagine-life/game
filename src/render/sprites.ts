import { COLORS, OUTLINE_PX } from '../config';
import { ENEMY_PALETTES, K_SHOOTER, K_SLAMMER, K_SPAWNER, SPECIES, type TreePalette } from '../entities/trees';

/** Пререндеренный спрайт. Размеры и якорь — в мировых юнитах. */
export interface Sprite {
  c: HTMLCanvasElement;
  w: number;
  h: number;
  ax: number;
  ay: number;
}

type Circle = [number, number, number];

const SPR_W = 112;
const SPR_H = 128;
const SPR_AX = 56;
const SPR_AY = 116;

function blobPath(ctx: CanvasRenderingContext2D, cs: Circle[], dx = 0, dy = 0, dr = 0): void {
  ctx.beginPath();
  for (const [x, y, r] of cs) {
    ctx.moveTo(x + dx + r + dr, y + dy);
    ctx.arc(x + dx, y + dy, Math.max(1, r + dr), 0, Math.PI * 2);
  }
}

/** Крона-объединение кругов: контур (обводка снизу), тёмная база, основной тон со сдвигом, блики. */
function crown(ctx: CanvasRenderingContext2D, ol: number, cs: Circle[], pal: TreePalette): void {
  blobPath(ctx, cs);
  ctx.lineWidth = ol * 2;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  ctx.fillStyle = pal.dark;
  ctx.fill();
  ctx.save();
  blobPath(ctx, cs);
  ctx.clip();
  ctx.fillStyle = pal.base;
  blobPath(ctx, cs, -3, -4.5, -1.5);
  ctx.fill();
  ctx.fillStyle = pal.light;
  const cy = cs.reduce((s, c) => s + c[1], 0) / cs.length;
  ctx.beginPath();
  for (const [x, y, r] of cs) {
    if (y > cy + 2) continue;
    ctx.moveTo(x - r * 0.38 + r * 0.3, y - r * 0.42);
    ctx.ellipse(x - r * 0.38, y - r * 0.42, r * 0.3, r * 0.22, -0.5, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.restore();
}

function trunk(ctx: CanvasRenderingContext2D, ol: number, h: number, w: number, color: string): void {
  const hw = w / 2;
  ctx.beginPath();
  ctx.moveTo(-hw - 4, 0);
  ctx.quadraticCurveTo(-hw, -3, -hw + 0.5, -h);
  ctx.lineTo(hw - 0.5, -h);
  ctx.quadraticCurveTo(hw, -3, hw + 4, 0);
  ctx.closePath();
  ctx.lineWidth = ol * 2;
  ctx.strokeStyle = COLORS.outline;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(hw * 0.25, -h, hw * 2, h);
  ctx.restore();
}

function shadow(ctx: CanvasRenderingContext2D, rx: number): void {
  ctx.fillStyle = 'rgba(20,40,10,0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 1, rx, rx * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawOak(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette, dark: boolean): void {
  shadow(ctx, dark ? 28 : 25);
  trunk(ctx, ol, dark ? 44 : 40, dark ? 14 : 12, pal.trunk);
  const cs: Circle[] = dark
    ? [
        [0, -68, 30],
        [-27, -56, 20],
        [27, -56, 20],
        [-15, -86, 20],
        [16, -88, 19],
        [-8, -48, 18],
        [10, -48, 18],
      ]
    : [
        [0, -64, 28],
        [-23, -53, 19],
        [23, -53, 19],
        [-13, -80, 18],
        [14, -81, 18],
        [0, -45, 17],
      ];
  crown(ctx, ol, cs, pal);
}

function drawFruit(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  shadow(ctx, 25);
  trunk(ctx, ol, 40, 12, pal.trunk);
  const cs: Circle[] = [
    [0, -64, 27],
    [-20, -55, 18],
    [20, -55, 18],
    [-11, -80, 17],
    [12, -81, 17],
  ];
  crown(ctx, ol, cs, pal);
  const fruits: [number, number][] = [
    [-18, -58],
    [6, -50],
    [17, -66],
    [-6, -74],
    [14, -84],
    [-22, -78],
    [-2, -62],
  ];
  for (const [x, y] of fruits) {
    ctx.beginPath();
    ctx.arc(x, y, 4.4, 0, Math.PI * 2);
    ctx.fillStyle = pal.fruit ?? '#e8463a';
    ctx.fill();
    ctx.lineWidth = ol * 0.75;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.arc(x - 1.4, y - 1.5, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWillow(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  shadow(ctx, 27);
  trunk(ctx, ol, 42, 12, pal.trunk);
  // свисающие ветви
  const strands: [number, number][] = [
    [-30, 34],
    [-21, 44],
    [-11, 40],
    [0, 46],
    [11, 40],
    [21, 44],
    [30, 34],
  ];
  const top = -66;
  ctx.lineJoin = 'round';
  for (let pass = 0; pass < 2; pass++) {
    strands.forEach(([x, len], i) => {
      ctx.beginPath();
      const w = 5;
      ctx.moveTo(x - w, top);
      ctx.lineTo(x - w + 1, top + len - w);
      ctx.arc(x + 1, top + len - w, w, Math.PI, 0, true);
      ctx.lineTo(x + w, top);
      ctx.closePath();
      if (pass === 0) {
        ctx.lineWidth = ol * 2;
        ctx.strokeStyle = COLORS.outline;
        ctx.stroke();
      } else {
        ctx.fillStyle = i % 2 ? pal.dark : pal.base;
        ctx.fill();
      }
    });
  }
  const cs: Circle[] = [
    [0, -74, 27],
    [-21, -66, 18],
    [21, -66, 18],
    [0, -92, 17],
  ];
  crown(ctx, ol, cs, pal);
}

function drawSpruce(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  shadow(ctx, 24);
  trunk(ctx, ol, 18, 11, pal.trunk);
  const tiers: [number, number, number][] = [
    [-12, 33, 40],
    [-36, 27, 36],
    [-60, 20, 34],
  ];
  ctx.lineJoin = 'round';
  for (const [yb, hw, h] of tiers) {
    ctx.beginPath();
    ctx.moveTo(-hw, yb);
    ctx.quadraticCurveTo(0, yb + 7, hw, yb);
    ctx.lineTo(1.5, yb - h);
    ctx.quadraticCurveTo(0, yb - h - 2, -1.5, yb - h);
    ctx.closePath();
    ctx.lineWidth = ol * 2;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    ctx.fillStyle = pal.base;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = pal.dark;
    ctx.beginPath();
    ctx.moveTo(2, yb - h);
    ctx.lineTo(hw + 4, yb + 8);
    ctx.lineTo(6, yb + 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = pal.light;
    ctx.beginPath();
    ctx.moveTo(-2, yb - h + 6);
    ctx.lineTo(-hw * 0.55, yb - 2);
    ctx.lineTo(-hw * 0.3, yb - 1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

/** Сердитые глаза: белки, зрачки, брови. */
function angryEyes(ctx: CanvasRenderingContext2D, ol: number, x: number, y: number, gap: number, size: number, iris: string): void {
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(x + sx * gap, y, size, size * 1.15, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = ol;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + sx * gap - sx * size * 0.15, y + size * 0.25, size * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = iris;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + sx * (gap + size * 1.3), y - size * 1.5);
    ctx.lineTo(x + sx * (gap - size * 0.9), y - size * 0.75);
    ctx.lineWidth = ol * 1.6;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

function drawShooter(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  drawSpruce(ctx, ol, pal);
  // висящие шишки
  for (const [x, y] of [
    [-24, -14],
    [22, -16],
    [-18, -40],
    [17, -38],
  ]) {
    ctx.beginPath();
    ctx.ellipse(x, y, 3.6, 5.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#7a4a24';
    ctx.fill();
    ctx.lineWidth = ol * 0.7;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
  }
  angryEyes(ctx, ol * 0.8, 0, -40, 7.5, 5, '#2a1a10');
}

function drawSlammer(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  // корни
  ctx.lineJoin = 'round';
  for (const [x0, x1, y1] of [
    [-6, -30, 3],
    [6, 30, 3],
    [-3, -18, 7],
    [3, 20, 7],
  ]) {
    ctx.beginPath();
    ctx.moveTo(x0 - 4, -6);
    ctx.quadraticCurveTo((x0 + x1) / 2, 0, x1, y1);
    ctx.lineTo(x0 + 4, -2);
    ctx.closePath();
    ctx.fillStyle = pal.trunk;
    ctx.fill();
    ctx.lineWidth = ol;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
  }
  drawOak(ctx, ol, pal, true);
  // лианы Поросли поверх кроны
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#b77ed6';
  ctx.lineWidth = ol * 1.1;
  ctx.beginPath();
  ctx.moveTo(-30, -50);
  ctx.quadraticCurveTo(-10, -80, 12, -60);
  ctx.quadraticCurveTo(26, -48, 30, -70);
  ctx.moveTo(-20, -90);
  ctx.quadraticCurveTo(0, -70, 20, -92);
  ctx.stroke();
  // светящиеся глаза-щели
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sx * 10, -64, 6, 3.6, sx * 0.35, 0, Math.PI * 2);
    ctx.fillStyle = '#ff4fd8';
    ctx.fill();
    ctx.lineWidth = ol * 0.8;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sx * 18, -73);
    ctx.lineTo(sx * 4, -67);
    ctx.lineWidth = ol * 1.6;
    ctx.stroke();
  }
}

function drawSpawner(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  shadow(ctx, 30);
  const cs: Circle[] = [
    [0, -68, 20],
    [-17, -59, 14],
    [17, -59, 14],
    [0, -84, 13],
  ];
  crown(ctx, ol, cs, pal);
  trunk(ctx, ol, 54, 38, pal.trunk);
  // кольца коры
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = ol * 0.6;
  ctx.beginPath();
  ctx.moveTo(-15, -44);
  ctx.quadraticCurveTo(-6, -40, 2, -44);
  ctx.moveTo(4, -10);
  ctx.quadraticCurveTo(10, -7, 16, -11);
  ctx.stroke();
  // дупло с глазами
  ctx.beginPath();
  ctx.ellipse(0, -27, 10.5, 13.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#24150c';
  ctx.fill();
  ctx.lineWidth = ol;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sx * 4.2, -29, 2.6, 2, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd23f';
    ctx.fill();
  }
}

export class SpriteBank {
  private key = '';
  trees: Sprite[][] = [];
  enemy: Record<number, Sprite> = {};
  bill!: Sprite;

  ensure(S: number, dpr: number): void {
    const k = Math.round(S * dpr * 1.05 * 100) / 100;
    const key = String(k);
    if (key === this.key) return;
    this.key = key;
    const ol = OUTLINE_PX / (S * 1.0);
    this.trees = SPECIES.map((sp, si) =>
      sp.variants.map((pal) =>
        this.make(SPR_W, SPR_H, SPR_AX, SPR_AY, k, (ctx) => {
          if (si === 0) drawOak(ctx, ol, pal, false);
          else if (si === 1) drawOak(ctx, ol, pal, true);
          else if (si === 2) drawWillow(ctx, ol, pal);
          else if (si === 3) drawSpruce(ctx, ol, pal);
          else drawFruit(ctx, ol, pal);
        }),
      ),
    );
    this.enemy = {
      [K_SHOOTER]: this.make(SPR_W, SPR_H, SPR_AX, SPR_AY, k, (ctx) => drawShooter(ctx, ol, ENEMY_PALETTES[K_SHOOTER])),
      [K_SLAMMER]: this.make(SPR_W, SPR_H, SPR_AX, SPR_AY, k, (ctx) => drawSlammer(ctx, ol, ENEMY_PALETTES[K_SLAMMER])),
      [K_SPAWNER]: this.make(SPR_W, SPR_H, SPR_AX, SPR_AY, k, (ctx) => drawSpawner(ctx, ol, ENEMY_PALETTES[K_SPAWNER])),
    };
    this.bill = this.make(24, 16, 12, 8, k * 1.4, (ctx) => drawBill(ctx, ol * 0.8));
  }

  private make(w: number, h: number, ax: number, ay: number, k: number, fn: (ctx: CanvasRenderingContext2D) => void): Sprite {
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * k);
    c.height = Math.ceil(h * k);
    const ctx = c.getContext('2d')!;
    ctx.scale(k, k);
    ctx.translate(ax, ay);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    fn(ctx);
    return { c, w, h, ax, ay };
  }
}

export function drawBill(ctx: CanvasRenderingContext2D, ol: number): void {
  const w = 19;
  const h = 11;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 2);
  ctx.fillStyle = COLORS.bill;
  ctx.fill();
  ctx.lineWidth = ol;
  ctx.strokeStyle = '#2d5e2a';
  ctx.stroke();
  ctx.strokeStyle = COLORS.billDark;
  ctx.lineWidth = ol * 0.5;
  ctx.strokeRect(-w / 2 + 2.4, -h / 2 + 2.2, w - 4.8, h - 4.4);
  ctx.beginPath();
  ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
  ctx.fillStyle = '#b8f0a8';
  ctx.fill();
  ctx.stroke();
}
