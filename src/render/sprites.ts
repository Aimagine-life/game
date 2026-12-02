// Пререндер спрайтов: деревья, враги и боссы из реестров видов и биомов (рисунки — рядом с записями в src/content/),
// плюс купюра. Перерисовывается только при смене масштаба.
import { COLORS, OUTLINE_PX } from '../config';
import { SPECIES } from '../content/species';
import { BIOMES, ENEMY_ROLES } from '../content/biomes';
import { ROLE_KIND } from '../entities/trees';

/** Пререндеренный спрайт. Размеры и якорь — в мировых юнитах. */
export interface Sprite {
  c: HTMLCanvasElement;
  w: number;
  h: number;
  ax: number;
  ay: number;
}

const SPR_W = 112;
// снизу запас под тень: эллипс на земле уходит ниже основания на 15–17 юнитов
const SPR_H = 136;
const SPR_AX = 56;
const SPR_AY = 116;

export class SpriteBank {
  private key = '';
  /** деревья: [вид][цветовой вариант] */
  trees: Sprite[][] = [];
  /** враги: [поведение K_*][биом] */
  enemy: Record<number, Sprite[]> = {};
  /** боссы: [биом] */
  boss: Sprite[] = [];
  bill!: Sprite;

  ensure(S: number, dpr: number): void {
    const k = Math.round(S * dpr * 1.05 * 100) / 100;
    const key = String(k);
    if (key === this.key) return;
    this.key = key;
    const ol = OUTLINE_PX / (S * 1.0);
    const mk = (fn: (ctx: CanvasRenderingContext2D) => void): Sprite => this.make(SPR_W, SPR_H, SPR_AX, SPR_AY, k, fn);
    this.trees = SPECIES.map((sp) => sp.variants.map((pal) => mk((c) => sp.draw(c, ol, pal))));
    this.enemy = {};
    for (const role of ENEMY_ROLES) {
      this.enemy[ROLE_KIND[role]] = BIOMES.map((b) => mk((c) => b.enemies[role].draw(c, ol, b.enemies[role].palette)));
    }
    this.boss = BIOMES.map(({ boss: B }) => this.make(B.sprite.w, B.sprite.h, B.sprite.ax, B.sprite.ay, k, (c) => B.draw(c, ol, B.palette)));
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
