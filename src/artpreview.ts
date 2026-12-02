// Лист оружия для художника (только dev-сервер: /art.html?ids=acorn,bow&t=1.3&trim=0).
// В строке: четыре ступени оружия крупно, затем бобёр с оружием на ступенях 0 и 3.
import { COLORS, FONT, OUTLINE_PX } from './config';
import { WEAPONS, WEAPON_IDS, tierName, type WeaponId } from './arsenal';
import { DEMO } from './levels';
import { createHero } from './entities/hero';
import { drawHero } from './render/characters';
import { weaponLocal, weaponSpan } from './render/icons';

const q = new URLSearchParams(location.search);
const ids = (q.get('ids')?.split(',').filter((x) => (WEAPON_IDS as readonly string[]).includes(x)) as WeaponId[] | undefined) ?? [...WEAPON_IDS];
const list = ids.length ? ids : [...WEAPON_IDS];
const time = Number(q.get('t') ?? 1.3);
const trim = Number(q.get('trim') ?? 0);
const heat = Number(q.get('heat') ?? 0);

const CELL = 190;
const ROW = 176;
const HERO = 170;
const W = 4 * CELL + 2 * HERO;
const H = list.length * ROW;
const dpr = 2;
const canvas = document.getElementById('c') as HTMLCanvasElement;
canvas.width = W * dpr;
canvas.height = H * dpr;
canvas.style.width = `${W}px`;
canvas.style.height = `${H}px`;
const ctx = canvas.getContext('2d')!;

list.forEach((id, r) => {
  const def = WEAPONS[id];
  const y0 = r * ROW;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = r % 2 ? '#4a8a44' : '#3f7a3a';
  ctx.fillRect(0, y0, W, ROW);
  for (let tier = 0; tier < 4; tier++) {
    const cx = tier * CELL + CELL / 2;
    const cy = y0 + ROW / 2 + 6;
    const k = Math.min(4.2, (CELL - 24) / weaponSpan(id, tier));
    ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * cx, dpr * cy);
    weaponLocal(ctx, id, tier, k, time, trim);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = `800 12px ${FONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(tierName(def, tier), cx, y0 + 16);
  }
  [0, 3].forEach((tier, i) => {
    const h = createHero(DEMO, id, trim);
    h.level = tier;
    h.recoil = heat;
    h.flashT = heat > 0 ? 0.05 : 0;
    h.aimX = 1;
    h.aimY = -0.12;
    const x = 4 * CELL + i * HERO + HERO / 2 - 22;
    drawHero(ctx, h, x, y0 + ROW - 22, 2.2, dpr, time);
  });
});
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
ctx.lineWidth = OUTLINE_PX;
ctx.strokeStyle = COLORS.outline;
(window as unknown as { __artReady: boolean }).__artReady = true;
