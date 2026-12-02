// Чертёж оружия: синий лист в клетку, на нём белый силуэт оружия. Один рисунок для мастерской, окна «Получено»
// и итога забега — по нему игрок узнаёт чертежи везде.
import { LOOK_NEW, type WeaponId } from '../arsenal';
import { drawWeaponIcon } from './icons';
import { drawSilhouette } from './solid';

/** Чертёж оружия id с центром (x, y); size — высота листа. После вызова transform холста — обычный (dpr). */
export function blueprintIcon(ctx: CanvasRenderingContext2D, id: WeaponId, x: number, y: number, size: number, dpr: number): void {
  blueprintSheet(ctx, x, y, size);
  // оружие — белым силуэтом, как на настоящем чертеже
  const w = size * 1.3;
  drawSilhouette(ctx, dpr, `bp:${id}`, x, y + size * 0.03, w * 0.84, size * 0.78, (c, ww, hh) => drawWeaponIcon(c, id, LOOK_NEW, ww / 2, hh / 2, ww * 1.2, dpr, 0, 0), '#eef7ff');
}

/** Пустой лист чертежа (когда неизвестно, чьи чертежи: в превью наград). size — высота листа. */
export function blueprintSheet(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  const w = size * 1.3;
  const h = size;
  const fold = size * 0.24;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.07);
  // лист с загнутым уголком
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 3, -h / 2);
  ctx.lineTo(w / 2 - fold, -h / 2);
  ctx.lineTo(w / 2, -h / 2 + fold);
  ctx.lineTo(w / 2, h / 2 - 3);
  ctx.quadraticCurveTo(w / 2, h / 2, w / 2 - 3, h / 2);
  ctx.lineTo(-w / 2 + 3, h / 2);
  ctx.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - 3);
  ctx.lineTo(-w / 2, -h / 2 + 3);
  ctx.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + 3, -h / 2);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  g.addColorStop(0, '#4b93dd');
  g.addColorStop(1, '#2a66b0');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // клетка
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.lineWidth = Math.max(0.5, size * 0.012);
  const step = size / 4.5;
  ctx.beginPath();
  for (let gx = -w / 2 + step; gx < w / 2; gx += step) {
    ctx.moveTo(gx, -h / 2);
    ctx.lineTo(gx, h / 2);
  }
  for (let gy = -h / 2 + step; gy < h / 2; gy += step) {
    ctx.moveTo(-w / 2, gy);
    ctx.lineTo(w / 2, gy);
  }
  ctx.stroke();
  ctx.restore();
  ctx.lineWidth = Math.max(0.8, size * 0.025);
  ctx.strokeStyle = '#1d3f6e';
  ctx.stroke();
  // загнутый уголок
  ctx.beginPath();
  ctx.moveTo(w / 2 - fold, -h / 2);
  ctx.lineTo(w / 2 - fold, -h / 2 + fold);
  ctx.lineTo(w / 2, -h / 2 + fold);
  ctx.closePath();
  ctx.fillStyle = '#9cc8f2';
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
