// Тот же замер орды, но на нашем нынешнем способе: Canvas 2D, drawImage запечённых спрайтов, сортировка по Y.
// Нужен для честного сравнения с Phaser (src/horde/main.ts). Параметр ?n= — сколько врагов.
import { SpriteBank } from '../render/sprites';
import { K_BOOMER, K_SHOOTER, K_SLAMMER, K_SPAWNER } from '../entities/trees';

const N = Number(new URLSearchParams(location.search).get('n') ?? 200);
const DPR = Math.min(2, window.devicePixelRatio || 1);
const BAKE = 1.6 * DPR;
const cv = document.createElement('canvas');
document.body.appendChild(cv);
const W = window.innerWidth;
const H = window.innerHeight;
cv.width = W * DPR;
cv.height = H * DPR;
cv.style.width = `${W}px`;
cv.style.height = `${H}px`;
const ctx = cv.getContext('2d')!;
const hud = document.createElement('div');
hud.style.cssText = 'position:fixed;left:8px;top:8px;color:#fff;font:700 15px sans-serif;text-shadow:0 0 3px #000,0 0 3px #000';
document.body.appendChild(hud);

const bank = new SpriteBank();
bank.ensure(BAKE / DPR, DPR);
const imgs = [K_SHOOTER, K_SLAMMER, K_SPAWNER, K_BOOMER].map((k) => bank.enemy[k][0]);
const props = bank.trees.map((v) => v[0]);

interface F { x: number; y: number; s: number; i: number }
const hero = { x: W / 2, y: H * 0.6 };
const foes: F[] = [];
const spawn = (f?: F): F => {
  const o = f ?? ({} as F);
  o.x = Math.random() * (W + 400) - 200;
  o.y = -40 - Math.random() * 600;
  o.s = 38 + Math.random() * 32;
  o.i = Math.floor(Math.random() * imgs.length);
  return o;
};
for (let i = 0; i < N; i++) foes.push(spawn());
const deco = Array.from({ length: 60 }, (_, i) => ({ x: Math.random() * W, y: Math.random() * H, i: i % props.length }));

let last = performance.now();
let acc: number[] = [];
const items: { y: number; draw: () => void }[] = [];
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  acc.push(1 / Math.max(1e-3, (now - last) / 1000));
  last = now;
  for (const f of foes) {
    const a = Math.atan2(hero.y - f.y, hero.x - f.x);
    f.x += Math.cos(a) * f.s * dt;
    f.y += Math.sin(a) * f.s * dt;
    if (Math.hypot(hero.x - f.x, hero.y - f.y) < 20) spawn(f);
  }
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = '#7cc25a';
  ctx.fillRect(0, 0, W, H);
  items.length = 0;
  const put = (sp: { c: HTMLCanvasElement; w: number; h: number; ax: number; ay: number }, x: number, y: number, k: number): void => {
    items.push({ y, draw: () => ctx.drawImage(sp.c, x - sp.ax * k, y - sp.ay * k, sp.w * k, sp.h * k) });
  };
  for (const d of deco) put(props[d.i], d.x, d.y, 1);
  for (const f of foes) put(imgs[f.i], f.x, f.y, 0.62);
  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();
  if (acc.length >= 30) {
    const avg = acc.reduce((a, x) => a + x, 0) / acc.length;
    hud.textContent = `Canvas2D FPS ${avg.toFixed(0)}   врагов ${N}`;
    acc = [];
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
