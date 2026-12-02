import { CFG, COLORS, FONT, OUTLINE_PX } from '../config';
import { hintTarget, type Game } from '../state';
import { ALIVE, DEAD, DYING, K_NORMAL, K_SHOOTER, lowerBound, treeTop, type Tree } from '../entities/trees';
import { hasHp } from '../entities/hero';
import { B_REST, type Bill } from '../entities/money';
import { PAD_ACTIVE, PAD_GONE, type Pad } from '../entities/stations';
import { P_COIN, P_CONFETTI, P_LEAF, P_SMOKE, P_STAR } from '../entities/effects';
import { rocketZ } from '../entities/projectiles';
import { fmt, easeOutCubic } from '../util';
import { groundRx, groundRy, scrX, scrY } from '../proj';
import { GroundCache } from './ground';
import { drawWeaponAir, drawWeaponGround } from './weaponfx';
import { drawSettings } from './settingsPanel';
import { settings } from '../settings';
import { resetZones } from '../ui/kit';
import { drawPanels } from '../ui/panels';
import { DIM, endWindows, win } from '../ui/window';
import { drawFx } from '../ui/fx';
import { SpriteBank, drawBill } from './sprites';
import { drawAlly, drawCache, drawChest, drawHero, drawStump } from './characters';
import { allyLocal, perkLocal, weaponLocal, weaponSpan } from './icons';
import { WAVE_COLORS, type Wave } from '../entities/waves';
import { coin, drawFlat, groundEllipse, starPath, text } from './util';
import { drawHud, type UiRects } from './hud';
import type { Input } from '../input';

const K_TREE = 0;
const K_HERO = 1;
const K_ALLY = 2;
const K_CHEST = 3;
const K_STUMP = 4;
const K_CACHE = 5;
const K_BOSS_ITEM = 6;

interface Item {
  y: number;
  x: number;
  k: number;
  i: number;
  deco: boolean;
}

/** Прямоугольник экрана, в который бобёр помещается с любым оружием под любым углом (для drawFlat). */
function heroBox(x: number, y: number, S: number): { x: number; y: number; w: number; h: number } {
  return { x: x - 112 * S, y: y - 125 * S, w: 224 * S, h: 205 * S };
}

export class Renderer {
  bank = new SpriteBank();
  private ground = new GroundCache();
  ui: UiRects = {
    sound: { x: 0, y: 0, w: 0, h: 0 },
    replay: null,
    revive: null,
    cards: [],
    next: null,
    workshop: null,
    home: null,
    levels: [],
    shopBtn: null,
    shopRows: [],
    shopTabs: [],
    shopWeapons: [],
    shopActs: [],
    shopCoins: null,
    shopClose: null,
    volume: [],
    settingsClose: null,
    info: null,
    waves: [],
  };
  private items: Item[] = [];
  private pool: Item[] = [];

  constructor(private ctx: CanvasRenderingContext2D) {}

  draw(g: Game, input: Input, dpr: number): void {
    const ctx = this.ctx;
    const cam = g.cam;
    const S = cam.S;
    const W = cam.W;
    const H = cam.H;
    const time = g.time;
    this.bank.ensure(S, dpr);
    // Тряска экрана: временный сдвиг камеры.
    const cu0 = cam.u;
    const cv0 = cam.v;
    if (g.shake > 0) {
      const a = g.shake * 26;
      cam.u += Math.sin(time * 91) * a * 0.5;
      cam.v += Math.cos(time * 73) * a * 0.5;
    }

    ctx.globalAlpha = 1;
    this.ground.draw(ctx, g, dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const [vu0, vu1] = cam.visibleU();
    const m = cam.worldMatrix(dpr);

    // --- Площадки и кольцо сундука (на земле, повёрнуты с миром) ---
    for (const st of g.stations) {
      if (st.u < vu0 - 150 || st.u > vu1 + 150) continue;
      for (const p of st.pads) this.drawPad(g, p, m, S, time);
    }
    this.drawChestRing(g, m, S, time);
    this.drawWall(g, m, dpr, S, time);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawGroundMarks(g, S, time);
    if (__GAME__) drawWeaponGround(ctx, g, dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // --- Волны: след на земле (сам фронт — стоящий, рисуется после деревьев) ---
    this.drawWaveGround(g, m, dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // --- Лежащие купюры ---
    for (const b of g.bills) if (b.state === B_REST) this.drawBillObj(b, g, dpr);

    // --- Сортируемые объекты: отсечение, затем сортировка по экранному Y ---
    const items = this.items;
    items.length = 0;
    let used = 0;
    const push = (x: number, y: number, k: number, i: number, deco: boolean): void => {
      let it = this.pool[used];
      if (!it) it = this.pool[used] = { x: 0, y: 0, k: 0, i: 0, deco: false };
      used++;
      it.x = x;
      it.y = y;
      it.k = k;
      it.i = i;
      it.deco = deco;
      items.push(it);
    };
    const mx = 70 * S;
    const inView = (x: number, y: number, top: number): boolean => x > -mx && x < W + mx && y > -20 * S && y < H + top * S;
    const trees = g.trees;
    for (let i = lowerBound(trees, vu0 - 80); i < trees.length; i++) {
      const t = trees[i];
      if (t.u > vu1 + 80) break;
      if (t.state === DEAD) continue;
      const x = cam.sx(t.u, t.v);
      const y = cam.sy(t.u, t.v);
      if (inView(x, y, 130)) push(x, y, K_TREE, i, false);
    }
    for (let i = 0; i < g.deco.length; i++) {
      const t = g.deco[i];
      if (t.u < vu0 - 80 || t.u > vu1 + 80) continue;
      const x = cam.sx(t.u, t.v);
      const y = cam.sy(t.u, t.v);
      if (inView(x, y, 130)) push(x, y, K_TREE, i, true);
    }
    const h = g.hero;
    push(cam.sx(h.u, h.v), cam.sy(h.u, h.v), K_HERO, 0, false);
    g.allies.forEach((a, i) => {
      const x = cam.sx(a.u, a.v);
      const y = cam.sy(a.u, a.v);
      if (inView(x, y, 60)) push(x, y, K_ALLY, i, false);
    });
    {
      const c = g.chest;
      const x = cam.sx(c.u, c.v);
      const y = cam.sy(c.u, c.v);
      if (inView(x, y, 120)) push(x, y, K_CHEST, 0, false);
    }
    g.stumps.forEach((st, i) => {
      if (st.state === DEAD) return;
      const x = cam.sx(st.u, st.v);
      const y = cam.sy(st.u, st.v);
      if (inView(x, y, 60)) push(x, y, K_STUMP, i, false);
    });
    if (g.boss && g.boss.state !== DEAD) {
      const b = g.boss;
      const x = cam.sx(b.u, b.v);
      const y = cam.sy(b.u, b.v);
      if (inView(x, y, 320)) push(x, y, K_BOSS_ITEM, 0, false);
    }
    g.caches.forEach((c, i) => {
      if (c.lost) return;
      const x = cam.sx(c.u, c.v);
      const y = cam.sy(c.u, c.v);
      if (inView(x, y, 80)) push(x, y, K_CACHE, i, false);
    });
    items.sort((a, b) => a.y - b.y);
    // мигание героя при неуязвимости
    const heroAlpha = h.inv > 0 && !h.dead && hasHp(g) && Math.floor(time * 18) % 2 === 0 ? 0.45 : 1;

    for (const it of items) {
      if (it.k === K_TREE) this.drawTree(it.deco ? g.deco[it.i] : g.trees[it.i], it.x, it.y, S, dpr);
      else if (it.k === K_HERO) {
        if (heroAlpha >= 1) drawHero(ctx, h, it.x, it.y, S, dpr, time);
        else drawFlat(ctx, dpr, heroBox(it.x, it.y, S), heroAlpha, (c, ox, oy) => drawHero(c, h, it.x - ox, it.y - oy, S, dpr, time));
      } else if (it.k === K_ALLY) drawAlly(ctx, g.allies[it.i], it.x, it.y, S, dpr, time);
      else if (it.k === K_STUMP) drawStump(ctx, g.stumps[it.i], it.x, it.y, S, dpr);
      else if (it.k === K_CACHE) drawCache(ctx, g.caches[it.i], it.x, it.y, S, dpr, time);
      else if (it.k === K_BOSS_ITEM) this.drawBoss(g, it.x, it.y, S, dpr, time);
      else drawChest(ctx, it.x, it.y, S, dpr, g.chest.opened ? easeOutCubic(Math.min(1, g.chest.openT / 0.45)) : 0, time);
    }
    // Силуэт героя просвечивает сквозь кроны, стоящие перед ним.
    {
      const hx = cam.sx(h.u, h.v);
      const hy = cam.sy(h.u, h.v);
      drawFlat(ctx, dpr, heroBox(hx, hy, S), 0.32, (c, ox, oy) => drawHero(c, h, hx - ox, hy - oy, S, dpr, time));
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // --- Полоски HP и замах шишкомётов ---
    for (const it of items) {
      if ((it.k !== K_TREE && it.k !== K_STUMP) || it.deco) continue;
      const t = it.k === K_STUMP ? g.stumps[it.i] : g.trees[it.i];
      if (t.state !== ALIVE) continue;
      const top = treeTop(t) * t.scale;
      if (t.kind === K_SHOOTER && t.wind > 0) this.drawAlert(it.x, it.y - (top + 34) * S, S, time);
      if (t.frozenT > 0 || t.stunT > 0) this.drawStatus(it.x, it.y - (top + 24) * S, S, time, t.frozenT > 0);
      if (t.burnT > 0) this.drawBurning(it.x, it.y, top * S, S, time, t.id);
      if (!t.bar) continue;
      const bw = 44 * S;
      const bh = Math.max(5, 7 * S);
      const bx = it.x - bw / 2;
      const by = it.y - (top + 10) * S;
      ctx.fillStyle = COLORS.outline;
      ctx.beginPath();
      ctx.roundRect(bx - 2, by - 2, bw + 4, bh + 4, 3);
      ctx.fill();
      const f = Math.max(0, t.hp / t.maxHp);
      ctx.fillStyle = f > 0.5 ? '#7ee05a' : f > 0.25 ? '#ffd23f' : '#ff5a4a';
      ctx.fillRect(bx, by, bw * f, bh);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(bx, by, bw * f, bh * 0.35);
    }

    // --- Метки поверх крон (полупрозрачно): на земле их могут закрывать деревья переднего плана ---
    ctx.globalAlpha = 0.6;
    this.drawGroundMarks(g, S, time, true);
    ctx.globalAlpha = 1;
    // --- Траектории в воздухе: от ели к метке ---
    this.drawAimArcs(g, S, time);

    // --- Волны: фронт поверх леса ---
    this.drawWaveFront(g, S, time);

    // --- Здоровье героя ---
    if (hasHp(g) && !h.dead && g.phase !== 'menu') this.drawHeroHp(g, S);

    // --- Снаряды ---
    this.drawCones(g, S);
    this.drawBullets(g, dpr);
    if (__GAME__) drawWeaponAir(ctx, g, dpr);
    this.drawRockets(g, dpr);

    // --- Взрывы ---
    for (const b of g.blasts) {
      const k = b.t / b.dur;
      const x = cam.sx(b.u, b.v);
      const y = cam.sy(b.u, b.v) - 14 * S;
      const R = CFG.ally.blast * S * (0.55 + 0.45 * easeOutCubic(k));
      const gr = ctx.createRadialGradient(x, y, 0, x, y, R);
      gr.addColorStop(0, `rgba(255,90,50,${0.85 * (1 - k)})`);
      gr.addColorStop(0.55, `rgba(255,60,40,${0.45 * (1 - k)})`);
      gr.addColorStop(1, 'rgba(255,40,30,0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(x, y, R, 0, Math.PI * 2);
      ctx.fill();
      const sr = 30 * S * (0.6 + 0.6 * easeOutCubic(Math.min(1, k * 1.6)));
      ctx.globalAlpha = Math.max(0, 1 - k * k);
      starPath(ctx, x, y, sr, sr * 0.36, 8, b.rot + k * 0.6);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // --- Кольца покупок ---
    for (const r of g.rings) {
      const k = r.t / r.dur;
      const rad = (r.r0 + (r.r1 - r.r0) * easeOutCubic(k)) * S;
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * (1 - k * 0.6);
      ctx.beginPath();
      ctx.arc(cam.sx(r.u, r.v), cam.sy(r.u, r.v), rad, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // --- Летящие купюры и оплата ---
    for (const b of g.bills) if (b.state !== B_REST) this.drawBillObj(b, g, dpr);
    for (const p of g.payFx) {
      const k = p.t / p.dur;
      const u = p.u0 + (p.u1 - p.u0) * k;
      const v = p.v0 + (p.v1 - p.v0) * k;
      const z = 20 + Math.sin(k * Math.PI) * 46;
      this.billAt(cam.sx(u, v), cam.sy(u, v) - z * S, p.rot + k * 6, S, dpr, 1);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // --- Частицы ---
    this.drawParticles(g);

    // --- Стрелка-подсказка ---
    // стрелка «куда идти» осталась только в рекламном демо: в игре тропа одна, и стрелка ничего не сообщает
    if (g.level.heroHp === null) this.drawArrow(g, time);

    // --- Цифры урона и надписи ---
    const fsz = Math.max(0.85, S);
    for (const n of g.nums) {
      const k = n.t / CFG.damage.numberLife;
      const x = cam.sx(n.u, n.v) + n.dx * S;
      const y = cam.sy(n.u, n.v) - (n.z + 46 * easeOutCubic(k)) * S;
      const pop = k < 0.12 ? 1 + (1 - k / 0.12) * 0.45 : 1;
      ctx.globalAlpha = Math.max(0, 1 - k * k);
      const size = (n.crit ? 20 : 14) * fsz * pop;
      text(ctx, n.text, x, y, size, n.crit ? COLORS.crit : '#ffffff', { lw: size * 0.24 });
    }
    for (const t of g.texts) {
      const k = t.t / t.dur;
      const x = cam.sx(t.u, t.v);
      const y = cam.sy(t.u, t.v) - (t.z + 40 * easeOutCubic(k)) * S;
      const pop = k < 0.15 ? 0.6 + (k / 0.15) * 0.4 : 1;
      ctx.globalAlpha = k > 0.7 ? Math.max(0, 1 - (k - 0.7) / 0.3) : 1;
      const size = t.size * fsz * pop;
      text(ctx, t.text, x, y, size, t.color, { lw: size * 0.22 });
    }
    ctx.globalAlpha = 1;

    // --- Ценник сундука ---
    this.drawChestTag(g, S, time);

    cam.u = cu0;
    cam.v = cv0;

    // --- HUD ---
    if (__GAME__) resetZones();
    drawHud(ctx, g, input, this.ui, this.bank, dpr);
    // панели и служебные окна (реклама, покупка, «получено») — поверх всего, кроме настроек
    if (__GAME__) {
      const sc = { ctx, W, H, dpr };
      drawPanels({ ...sc, t: performance.now() / 1000 }, g);
      // настройки открываются только в игре (в рекламном демо на их месте кнопка звука)
      if (settings.open) win(sc, 'settings', DIM, (c) => drawSettings(c, this.ui, W, H, dpr));
      // уходящие окна доигрывают, эффекты наград летят поверх всего
      endWindows(sc);
      drawFx(sc);
    }
  }

  private drawBoss(g: Game, x: number, y: number, S: number, dpr: number, time: number): void {
    const b = g.boss!;
    const sp = this.bank.boss[b.variant];
    const E = g.level.biome.boss.eyes;
    let sx = 1;
    let sy = 1;
    if (b.hitT > 0) {
      const k = b.hitT / CFG.trees.hitT;
      const w = Math.sin((1 - k) * Math.PI * 2.2) * k * 0.04;
      sx += w;
      sy -= w;
    }
    if (b.roarT > 0) {
      x += Math.sin(time * 80) * 3 * S * b.roarT;
      sy *= 1 + 0.04 * b.roarT;
    }
    if (b.state === DYING) {
      const k = Math.max(0, b.dieT / 1.2);
      x += Math.sin(time * 60) * 5 * S * k;
      sx *= k;
      sy *= k;
      if (sx < 0.01) return;
    }
    const ctx = this.ctx;
    sx *= b.scale;
    sy *= b.scale;
    ctx.setTransform(dpr * sx, 0, 0, dpr * sy, dpr * x, dpr * y);
    ctx.drawImage(sp.c, -sp.ax * S, -sp.ay * S, sp.w * S, sp.h * S);
    if (b.state !== ALIVE) return;
    // глаза: жёлтые, в ярости красные; мигают при рыке
    const col = b.enraged ? '#ff3b30' : '#ffd23f';
    const pulse = 0.75 + 0.25 * Math.sin(time * (b.enraged ? 14 : 5));
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(sx * E.x * S, E.y * S, E.rx * S * pulse, E.ry * S, sx * E.tilt, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /** Над замороженным — снежинка, над парализованным — кружащие звёздочки. */
  private drawStatus(x: number, y: number, S: number, time: number, frozen: boolean): void {
    const ctx = this.ctx;
    if (frozen) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(time * 1.5);
      ctx.strokeStyle = '#ffffff';
      ctx.lineCap = 'round';
      for (const [w, c] of [
        [5, COLORS.outline],
        [2.5, '#7ad8ff'],
      ] as const) {
        ctx.lineWidth = w;
        ctx.strokeStyle = c;
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const a = (i * Math.PI) / 3;
          ctx.moveTo(Math.cos(a) * -10 * S, Math.sin(a) * -10 * S);
          ctx.lineTo(Math.cos(a) * 10 * S, Math.sin(a) * 10 * S);
        }
        ctx.stroke();
      }
      ctx.restore();
    } else {
      for (let i = 0; i < 3; i++) {
        const a = time * 5 + (i * Math.PI * 2) / 3;
        starPath(ctx, x + Math.cos(a) * 14 * S, y + Math.sin(a) * 5 * S, 5 * S, 2.2 * S, 5, a);
        ctx.fillStyle = '#ffe14a';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = COLORS.outline;
        ctx.stroke();
      }
    }
  }

  /** Горящее дерево: языки пламени на стволе и в кроне (поджог перком, смолой, микроволновкой). */
  private drawBurning(x: number, y: number, h: number, S: number, time: number, seed: number): void {
    const ctx = this.ctx;
    ctx.lineJoin = 'round';
    // три языка на разной высоте; у каждого дерева свой ритм
    for (let i = 0; i < 3; i++) {
      const ph = time * 9 + seed * 1.7 + i * 2.1;
      const fx = x + (i - 1) * 13 * S + Math.sin(ph * 0.6) * 2 * S;
      const fy = y - h * (0.28 + 0.24 * i) - 4 * S;
      const fh = (15 + 5 * Math.sin(ph) + (i === 1 ? 5 : 0)) * S;
      const fw = 6.5 * S;
      const lean = Math.sin(ph * 0.8) * 3 * S;
      for (const [k, fill, stroke] of [
        [1, '#ff7a2e', true],
        [0.55, '#ffd23f', false],
      ] as const) {
        ctx.beginPath();
        ctx.moveTo(fx - fw * k, fy);
        ctx.quadraticCurveTo(fx - fw * k, fy - fh * 0.55 * k, fx + lean * k, fy - fh * k);
        ctx.quadraticCurveTo(fx + fw * k, fy - fh * 0.55 * k, fx + fw * k, fy);
        ctx.quadraticCurveTo(fx, fy + fw * 0.7 * k, fx - fw * k, fy);
        ctx.fillStyle = fill;
        ctx.fill();
        if (stroke) {
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = COLORS.outline;
          ctx.stroke();
        }
      }
    }
  }

  /** Красный «!» над деревом, которое замахивается. */
  private drawAlert(x: number, y: number, S: number, time: number): void {
    const ctx = this.ctx;
    const r = Math.max(10, 13 * S) * (1 + Math.sin(time * 22) * 0.08);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#ff4a3a';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    text(ctx, '!', x, y + 1, r * 1.5, '#ffffff', { stroke: null, maxW: r * 2 - 6 });
  }

  private drawHeroHp(g: Game, S: number): void {
    const ctx = this.ctx;
    const h = g.hero;
    const x = g.cam.sx(h.u, h.v);
    const y = g.cam.sy(h.u, h.v) - 78 * S;
    const bw = Math.max(40, 50 * S);
    const bh = Math.max(6, 8 * S);
    ctx.fillStyle = COLORS.outline;
    ctx.beginPath();
    ctx.roundRect(x - bw / 2 - 2, y - 2, bw + 4, bh + 4, 4);
    ctx.fill();
    const f = Math.max(0, h.hp / h.maxHp);
    ctx.fillStyle = h.hurtT > 0 && Math.floor(g.time * 20) % 2 === 0 ? '#ffffff' : f > 0.5 ? '#7ee05a' : f > 0.25 ? '#ffd23f' : '#ff5a4a';
    ctx.fillRect(x - bw / 2, y, bw * f, bh);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(x - bw / 2, y, bw * f, bh * 0.35);
    // уровень бобра
    if (g.hasMenu || g.save.level > 1) {
      const lx = x + bw / 2 + 11;
      ctx.beginPath();
      ctx.arc(lx, y + bh / 2, 9, 0, Math.PI * 2);
      ctx.fillStyle = '#a8693a';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#f4c430';
      ctx.stroke();
      text(ctx, String(g.save.level), lx, y + bh / 2 + 1, 11, '#ffffff', { lw: 3, maxW: 14 });
    }
  }

  /** Доля пройденного пути волны: 0 — только пущена, 1 — дошла до конца. */
  private waveK(w: Wave): number {
    return Math.min(1, (w.u - w.u0) / CFG.waves.reach[w.kind]);
  }

  /** След волны на земле: полоса во всю ширину тропы, яркая у фронта и гаснущая позади. Лежит на земле. */
  private drawWaveGround(g: Game, m: number[], dpr: number): void {
    if (!g.waves.length) return;
    const ctx = this.ctx;
    const hw = CFG.path.halfWidth + 30;
    ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
    for (const w of g.waves) {
      const fade = 1 - this.waveK(w) * this.waveK(w);
      const tail = Math.min(150, w.u - w.u0);
      const gr = ctx.createLinearGradient(w.u - tail, 0, w.u, 0);
      const col = WAVE_COLORS[w.kind];
      gr.addColorStop(0, `${col}00`);
      gr.addColorStop(0.8, `${col}55`);
      gr.addColorStop(1, `${col}cc`);
      ctx.globalAlpha = fade;
      ctx.fillStyle = gr;
      ctx.fillRect(w.u - tail, -hw, tail, hw * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(w.u - 5, -hw, 5, hw * 2);
    }
    ctx.globalAlpha = 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /**
   * Фронт волны: стоящие фигуры по линии поперёк тропы. У каждой волны свои: у взрывной — языки пламени,
   * у ледяной — кристаллы, у шоковой — молнии, у волны пустоты — тёмные сферы с сиянием.
   */
  private drawWaveFront(g: Game, S: number, time: number): void {
    if (!g.waves.length) return;
    const ctx = this.ctx;
    const cam = g.cam;
    const hw = CFG.path.halfWidth + 20;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const w of g.waves) {
      const k = this.waveK(w);
      const fade = 1 - k * k;
      const col = WAVE_COLORS[w.kind];
      let n = 0;
      for (let v = -hw; v <= hw; v += 30) {
        n++;
        const x = cam.sx(w.u, v);
        const y = cam.sy(w.u, v);
        if (x < -60 || x > cam.W + 60 || y < -80 || y > cam.H + 60) continue;
        const f = 0.75 + 0.35 * Math.sin(time * 19 + n * 2.4);
        const h = (46 + 14 * Math.sin(n * 1.7)) * S * f * (0.6 + 0.4 * fade);
        ctx.globalAlpha = Math.min(1, fade * 1.2);
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = COLORS.outline;
        if (w.kind === 'waveBlast') {
          // язык пламени: капля, внутри жёлтая сердцевина
          const lean = Math.sin(time * 11 + n) * 6 * S;
          ctx.beginPath();
          ctx.moveTo(x - 11 * S, y);
          ctx.quadraticCurveTo(x - 13 * S, y - h * 0.55, x + lean, y - h);
          ctx.quadraticCurveTo(x + 13 * S, y - h * 0.5, x + 11 * S, y);
          ctx.closePath();
          ctx.fillStyle = col;
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(x - 5 * S, y);
          ctx.quadraticCurveTo(x - 6 * S, y - h * 0.35, x + lean * 0.5, y - h * 0.6);
          ctx.quadraticCurveTo(x + 6 * S, y - h * 0.3, x + 5 * S, y);
          ctx.closePath();
          ctx.fillStyle = '#ffe14a';
          ctx.fill();
        } else if (w.kind === 'waveFrost') {
          // кристалл: гранёный шип с бликом
          ctx.beginPath();
          ctx.moveTo(x - 8 * S, y);
          ctx.lineTo(x - 3 * S, y - h * 0.7);
          ctx.lineTo(x + 2 * S, y - h);
          ctx.lineTo(x + 6 * S, y - h * 0.6);
          ctx.lineTo(x + 9 * S, y);
          ctx.closePath();
          ctx.fillStyle = col;
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(x - 3 * S, y - 3 * S);
          ctx.lineTo(x, y - h * 0.82);
          ctx.lineTo(x + 2 * S, y - 3 * S);
          ctx.closePath();
          ctx.fillStyle = '#e8fbff';
          ctx.fill();
        } else if (w.kind === 'waveShock') {
          // молния: ломаная снизу вверх, каждый кадр чуть другая
          const z = (i: number): number => Math.sin(time * 37 + n * 3.1 + i * 2.3) * 9 * S;
          ctx.beginPath();
          ctx.moveTo(x, y);
          for (let i = 1; i <= 4; i++) ctx.lineTo(x + z(i), y - (h * 1.25 * i) / 4);
          ctx.lineWidth = 7;
          ctx.strokeStyle = COLORS.outline;
          ctx.stroke();
          ctx.lineWidth = 4;
          ctx.strokeStyle = col;
          ctx.stroke();
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = '#ffffff';
          ctx.stroke();
        } else {
          // сфера пустоты: тёмное ядро в лиловом сиянии, парит над землёй
          const r = (9 + 3 * Math.sin(n * 2.1)) * S * (0.7 + 0.3 * fade);
          const cy = y - h * 0.55;
          const gl = ctx.createRadialGradient(x, cy, r * 0.4, x, cy, r * 2.4);
          gl.addColorStop(0, `${col}cc`);
          gl.addColorStop(1, `${col}00`);
          ctx.fillStyle = gl;
          ctx.fillRect(x - r * 2.4, cy - r * 2.4, r * 4.8, r * 4.8);
          ctx.beginPath();
          ctx.arc(x, cy, r, 0, Math.PI * 2);
          ctx.fillStyle = '#1a0a2a';
          ctx.fill();
          ctx.lineWidth = 2.4;
          ctx.strokeStyle = '#ffffff';
          ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Поросль: масса позади фронта, глаза в глубине и выросты по фронту. Облик — из биома уровня. */
  private drawWall(g: Game, m: number[], dpr: number, S: number, time: number): void {
    if (!g.level.wall) return;
    const ctx = this.ctx;
    const cam = g.cam;
    const wu = g.wall.u;
    const look = g.level.biome.wall;
    const [vu0] = cam.visibleU();
    if (wu < vu0 - 150) return;
    const front = (v: number): number => wu + Math.sin(v * 0.045 + time * 2.1) * 9 + Math.sin(v * 0.12 - time * 3.3) * 5;
    ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
    const V0 = -700;
    const V1 = 700;
    ctx.beginPath();
    ctx.moveTo(wu - 4000, V0);
    for (let v = V0; v <= V1; v += 12) ctx.lineTo(front(v), v);
    ctx.lineTo(wu - 4000, V1);
    ctx.closePath();
    ctx.fillStyle = look.body;
    ctx.fill();
    // светлая кромка
    ctx.beginPath();
    for (let v = V0; v <= V1; v += 12) {
      const u = front(v) - 16;
      if (v === V0) ctx.moveTo(u, v);
      else ctx.lineTo(u, v);
    }
    ctx.lineWidth = 22;
    ctx.strokeStyle = look.edge;
    ctx.stroke();
    ctx.beginPath();
    for (let v = V0; v <= V1; v += 12) {
      const u = front(v);
      if (v === V0) ctx.moveTo(u, v);
      else ctx.lineTo(u, v);
    }
    ctx.lineWidth = OUTLINE_PX / S;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    // дальше — стоящее (глаза, щупальца): в экранных координатах, без наклона земли
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (let k = 0; k < 7; k++) {
      const v = -150 + k * 50 + Math.sin(k * 3.1) * 14;
      const u = front(v) - 40 - (k % 3) * 34;
      const blink = Math.sin(time * 1.7 + k * 2.3) > 0.93 ? 0.2 : 1;
      ctx.beginPath();
      ctx.ellipse(cam.sx(u, v), cam.sy(u, v), (4.5 * blink + 0.5) * S, 6 * S, 0, 0, Math.PI * 2);
      ctx.fillStyle = look.eye;
      ctx.fill();
    }
    ctx.lineCap = 'round';
    for (let v = -160; v <= 160; v += 26) {
      const u = front(v) - 4;
      const x = cam.sx(u, v);
      const y = cam.sy(u, v);
      if (x < -60 || x > cam.W + 60 || y < -100 || y > cam.H + 40) continue;
      const hgt = (38 + 22 * Math.sin(v * 1.7)) * S;
      const sway = Math.sin(time * 2.6 + v) * 9 * S;
      ctx.save();
      ctx.translate(x, y);
      look.drawSprout(ctx, hgt, sway, S, Math.round(v / 26));
      ctx.restore();
    }
  }

  /**
   * Метки атак на земле — приплюснутые эллипсы (как тени), чтобы читались лежащими на земле:
   * удар корнями вокруг дуба, место падения шишки, прицел ели, следующий за героем во время замаха.
   */
  private drawGroundMarks(g: Game, S: number, time: number, top = false): void {
    const ctx = this.ctx;
    const cam = g.cam;
    // r — мировой радиус в пикселях (r·S): на земле это эллипс по правилу перспективы
    const ellipse = (x: number, y: number, r: number): void => groundEllipse(ctx, x, y, groundRx(r));
    const mark = (u: number, v: number, r: number, k: number, target: boolean, rgb = '255,45,35', line = '#ff3b30'): void => {
      const x = cam.sx(u, v);
      const y = cam.sy(u, v);
      const R = r * S;
      const hot = k > 0.7 ? 0.5 + 0.5 * Math.sin(time * 40) : 0;
      if (!top) {
        ellipse(x, y, R);
        ctx.fillStyle = `rgba(${rgb},${0.2 + hot * 0.12})`;
        ctx.fill();
      }
      ellipse(x, y, R * k);
      ctx.fillStyle = `rgba(${rgb},0.38)`;
      ctx.fill();
      ellipse(x, y, R);
      if (!top) {
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(59,42,26,0.45)';
        ctx.stroke();
      }
      ctx.lineWidth = 3;
      ctx.strokeStyle = line;
      ctx.stroke();
      if (target) {
        // перекрестие прицела
        const rx = groundRx(R);
        const ry = groundRy(R);
        ctx.beginPath();
        ctx.moveTo(x - rx - 6, y);
        ctx.lineTo(x - rx * 0.55, y);
        ctx.moveTo(x + rx + 6, y);
        ctx.lineTo(x + rx * 0.55, y);
        ctx.moveTo(x, y - ry - 5);
        ctx.lineTo(x, y - ry * 0.5);
        ctx.moveTo(x, y + ry + 5);
        ctx.lineTo(x, y + ry * 0.5);
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#ff3b30';
        ctx.stroke();
      }
    };
    // гнилая поляна вокруг босса
    if (g.boss && !top) {
      const b = g.boss;
      const R = (g.level.boss?.arena ?? 200) * 0.8 * S;
      ellipse(cam.sx(b.u, b.v), cam.sy(b.u, b.v), R);
      ctx.fillStyle = g.level.biome.boss.arena;
      ctx.fill();
    }
    // бум-гриб с подожжённым запалом: оранжевая зона взрыва
    {
      const trees = g.trees;
      const [vu0, vu1] = cam.visibleU();
      const F = CFG.enemies.boomer;
      for (let i = lowerBound(trees, vu0 - 100); i < trees.length && trees[i].u < vu1 + 100; i++) {
        const t = trees[i];
        if (t.fuse > 0) mark(t.u, t.v, F.radius, 1 - t.fuse / F.fuse, false, '255,150,30', '#ff8a1a');
      }
    }
    // удар корнями: эллипс вокруг ствола и трещины, растущие к краю
    for (const sl of g.slams) {
      const k = sl.t / sl.dur;
      mark(sl.u, sl.v, sl.r, k, false);
      if (top) continue;
      const x = cam.sx(sl.u, sl.v);
      const y = cam.sy(sl.u, sl.v);
      ctx.beginPath();
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + 0.3;
        const L = sl.r * S * k;
        const at = (ang: number, len: number): [number, number] => [x + Math.cos(ang) * groundRx(len), y + Math.sin(ang) * groundRy(len)];
        ctx.moveTo(...at(a, 10 * S));
        ctx.lineTo(...at(a + 0.15, L * 0.55));
        ctx.lineTo(...at(a - 0.05, L));
      }
      ctx.lineWidth = 3;
      ctx.strokeStyle = g.level.biome.fx.crack;
      ctx.stroke();
    }
    // место падения шишки и её тень
    for (const c of g.cones) {
      if (c.t < 0) continue;
      const k = c.t / c.dur;
      mark(c.u1, c.v1, c.r, k, true);
      if (top) continue;
      const u = c.u0 + (c.u1 - c.u0) * k;
      const v = c.v0 + (c.v1 - c.v0) * k;
      ellipse(cam.sx(u, v), cam.sy(u, v), 6 * S * (0.6 + 0.4 * k));
      ctx.fillStyle = 'rgba(20,20,10,0.35)';
      ctx.fill();
    }
    // прицел ели во время замаха: следует за героем и сжимается к моменту броска
    const h = g.hero;
    const E = CFG.enemies.shooter;
    for (const t of this.aimers(g)) {
      const k = 1 - t.wind / E.windup;
      const x = cam.sx(h.u, h.v);
      const y = cam.sy(h.u, h.v);
      const R = E.radius * S * (1 + 1.3 * (1 - k));
      ctx.save();
      ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = -time * 40;
      ellipse(x, y, R);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ff3b30';
      ctx.stroke();
      ctx.restore();
    }
  }

  /** Ели, которые прямо сейчас целятся в героя. */
  private aimers(g: Game): Tree[] {
    const out: Tree[] = [];
    const h = g.hero;
    const trees = g.trees;
    for (let i = lowerBound(trees, h.u - 300); i < trees.length && trees[i].u < h.u + 300; i++) {
      const t = trees[i];
      if (t.kind === K_SHOOTER && t.state === ALIVE && t.wind > 0) out.push(t);
    }
    return out;
  }

  /** Пунктирные дуги в воздухе: от целящейся ели к герою и остаток траектории шишки. */
  private drawAimArcs(g: Game, S: number, time: number): void {
    const ctx = this.ctx;
    const cam = g.cam;
    const h = g.hero;
    const arc = (u0: number, v0: number, u1: number, v1: number, k0: number): void => {
      ctx.beginPath();
      for (let i = 0; i <= 16; i++) {
        const k = k0 + ((1 - k0) * i) / 16;
        const u = u0 + (u1 - u0) * k;
        const v = v0 + (v1 - v0) * k;
        const z = 70 * (1 - k) + Math.sin(k * Math.PI) * 90;
        const x = cam.sx(u, v);
        const y = cam.sy(u, v) - z * S;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    };
    ctx.save();
    ctx.setLineDash([6, 7]);
    ctx.lineDashOffset = -time * 50;
    ctx.lineCap = 'round';
    for (const t of this.aimers(g)) {
      arc(t.u, t.v, h.u, h.v, 0);
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(59,42,26,0.5)';
      ctx.stroke();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#ff6a5a';
      ctx.stroke();
    }
    for (const c of g.cones) {
      if (c.t < 0) continue;
      arc(c.u0, c.v0, c.u1, c.v1, c.t / c.dur);
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawCones(g: Game, S: number): void {
    const ctx = this.ctx;
    const cam = g.cam;
    for (const c of g.cones) {
      if (c.t < 0) continue;
      const k = c.t / c.dur;
      const u = c.u0 + (c.u1 - c.u0) * k;
      const v = c.v0 + (c.v1 - c.v0) * k;
      const z = 70 * (1 - k) + Math.sin(k * Math.PI) * 90;
      const x = cam.sx(u, v);
      const y = cam.sy(u, v) - z * S;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(c.rot);
      ctx.scale(S, S);
      // снаряд стрелка (шишка, плевок) — рисунок из биома
      g.level.biome.fx.drawCone(ctx, OUTLINE_PX / S);
      ctx.restore();
    }
  }

  private drawTree(t: Tree, x: number, y: number, S: number, dpr: number): void {
    // у врага variant — номер биома, у обычного дерева — цветовой вариант вида
    const sp = t.kind !== K_NORMAL ? this.bank.enemy[t.kind][t.variant] : this.bank.trees[t.species][t.variant];
    let sx = t.scale;
    let sy = t.scale;
    if (t.wind > 0) {
      // дрожь при замахе
      x += Math.sin(t.wind * 70) * 2.2 * S;
      sy *= 1 + Math.sin(t.wind * 30) * 0.03;
    }
    if (t.hitT > 0) {
      const k = t.hitT / CFG.trees.hitT;
      const w = Math.sin((1 - k) * Math.PI * 2.2) * k * 0.13;
      sx *= 1 + w;
      sy *= 1 - w;
    }
    if (t.state === DYING && t.fuse > 0) {
      // бум-гриб раздувается и мигает перед взрывом
      const k = 1 - t.fuse / CFG.enemies.boomer.fuse;
      const sw = 1 + 0.32 * k + Math.sin(k * 60) * 0.04 * k;
      sx *= sw;
      sy *= sw;
    } else if (t.state === DYING) {
      const k = Math.min(1, t.dieT / CFG.trees.dieT);
      sx *= k;
      sy *= k;
    }
    if (sx <= 0.001) return;
    const fl = t.flip ? -1 : 1;
    this.ctx.setTransform(dpr * sx * fl, 0, 0, dpr * sy, dpr * x, dpr * (y - t.lift * S));
    this.ctx.drawImage(sp.c, -sp.ax * S, -sp.ay * S, sp.w * S, sp.h * S);
  }

  private drawPad(g: Game, p: Pad, m: number[], S: number, time: number): void {
    if (p.state === PAD_GONE) return;
    const ctx = this.ctx;
    let sc = 1;
    let white = 0;
    if (p.state !== PAD_ACTIVE) {
      if (p.bought) {
        const k = 1 - p.vt / 0.42; // 0 -> 1
        sc = k < 0.35 ? 1 + (k / 0.35) * 0.18 : 1.18 * (1 - (k - 0.35) / 0.65);
        white = 1 - k;
      } else {
        sc = Math.max(0, p.vt / CFG.stations.vanishT);
      }
    } else if (p.on) {
      sc = 1 + Math.sin(time * 14) * 0.025;
    }
    if (sc <= 0.01) return;
    ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
    ctx.translate(p.u, p.v);
    ctx.scale(sc, sc);
    const hs = CFG.stations.padSize / 2;
    ctx.beginPath();
    ctx.roundRect(-hs, -hs, hs * 2, hs * 2, 14);
    ctx.fillStyle = COLORS.pad;
    ctx.globalAlpha = 0.93;
    ctx.fill();
    ctx.globalAlpha = 1;
    const frac = p.paid / p.price;
    if (frac > 0) {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = COLORS.padFill;
      ctx.fillRect(-hs, hs - hs * 2 * frac, hs * 2, hs * 2 * frac);
      ctx.restore();
    }
    ctx.lineWidth = 3.4 / S;
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(-hs, -hs, hs * 2, hs * 2, 14);
    ctx.stroke();
    ctx.lineWidth = 1.6 / S;
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath();
    ctx.roundRect(-hs + 6, -hs + 6, hs * 2 - 12, hs * 2 - 12, 10);
    ctx.stroke();

    // Картинка на плитке: то, что покупаешь
    const px = S * sc;
    if (p.kind === 'weapon') {
      const lvl = Math.min(CFG.weapons.length - 1, p.level);
      const k = 46 / (weaponSpan(g.hero.weapon, lvl) - 8);
      ctx.save();
      ctx.translate(0, -12);
      ctx.scale(k, k);
      weaponLocal(ctx, g.hero.weapon, lvl, px * k, time);
      ctx.restore();
    } else if (p.kind === 'ally') {
      ctx.save();
      ctx.translate(-2, 4);
      ctx.scale(0.72, 0.72);
      allyLocal(ctx, p.level, px * 0.72, time);
      ctx.restore();
    } else {
      // веер из трёх карточек: оружие, енот, бонус
      const lvl = Math.min(CFG.weapons.length - 1, g.hero.level + 1);
      const cardsArt: ((c: CanvasRenderingContext2D) => void)[] = [
        (c) => {
          const k = 15 / (weaponSpan(g.hero.weapon, lvl) - 8);
          c.scale(k, k);
          weaponLocal(c, g.hero.weapon, lvl, px * k, time);
        },
        (c) => {
          c.translate(-1, 10);
          c.scale(0.3, 0.3);
          allyLocal(c, 1, px * 0.3, time);
        },
        (c) => {
          c.scale(0.3, 0.3);
          perkLocal(c, 'eye', px * 0.3, time);
        },
      ];
      cardsArt.forEach((art, i) => {
        ctx.save();
        ctx.translate((i - 1) * 17, -10 + Math.abs(i - 1) * 3);
        ctx.rotate((i - 1) * 0.28);
        ctx.beginPath();
        ctx.roundRect(-12, -16, 24, 32, 4);
        ctx.fillStyle = '#fff6e0';
        ctx.fill();
        ctx.lineWidth = 2.2 / px;
        ctx.strokeStyle = i === 1 ? '#e0a020' : COLORS.outline;
        ctx.stroke();
        art(ctx);
        ctx.restore();
      });
    }
    // Цена
    const label = fmt(p.price - p.paid);
    ctx.font = `900 17px ${FONT}`;
    const tw = ctx.measureText(label).width;
    const total = tw + 22;
    const x0 = -total / 2;
    ctx.save();
    ctx.translate(x0 + 9, 22);
    drawBill(ctx, OUTLINE_PX / S);
    ctx.restore();
    text(ctx, label, x0 + 22, 23, 17, '#ffffff', { align: 'left', lw: 4 / S, maxW: hs - (x0 + 22) - 6 });

    if (white > 0) {
      ctx.globalAlpha = white * 0.85;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(-hs, -hs, hs * 2, hs * 2, 14);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  private drawChestRing(g: Game, m: number[], S: number, time: number): void {
    const c = g.chest;
    const ctx = this.ctx;
    const fade = c.opened ? Math.max(0, 1 - c.openT / 0.5) : 1;
    if (fade <= 0) return;
    ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
    const R = CFG.chest.ring;
    ctx.globalAlpha = fade;
    ctx.beginPath();
    ctx.arc(c.u, c.v, R, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(126,224,90,0.18)';
    ctx.fill();
    ctx.lineWidth = 6.5 / S;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    ctx.lineWidth = 4 / S;
    ctx.strokeStyle = '#7ee05a';
    ctx.stroke();
    if (c.paid > 0) {
      ctx.beginPath();
      ctx.arc(c.u, c.v, R, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * c.paid) / c.price);
      ctx.lineWidth = 6 / S;
      ctx.strokeStyle = COLORS.yellow;
      ctx.stroke();
    }
    ctx.setLineDash([14, 12]);
    ctx.lineDashOffset = -time * 30;
    ctx.beginPath();
    ctx.arc(c.u, c.v, R - 10, 0, Math.PI * 2);
    ctx.lineWidth = 2.4 / S;
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  private drawChestTag(g: Game, S: number, time: number): void {
    const c = g.chest;
    if (c.opened) return;
    const ctx = this.ctx;
    const cam = g.cam;
    const x = cam.sx(c.u, c.v);
    const y = cam.sy(c.u, c.v) - 74 * S + Math.sin(time * 3) * 3 * S;
    if (x < -100 || x > cam.W + 100 || y < -60 || y > cam.H + 120) return;
    const sz = Math.max(15, 21 * S);
    const label = fmt(c.price - c.paid);
    ctx.font = `900 ${sz}px ${FONT}`;
    const tw = ctx.measureText(label).width;
    const pw = tw + sz * 2.4;
    const ph = sz * 1.7;
    ctx.beginPath();
    ctx.roundRect(x - pw / 2, y - ph / 2, pw, ph, ph / 2);
    ctx.fillStyle = '#fff6e0';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 7, y + ph / 2 - 1);
    ctx.lineTo(x, y + ph / 2 + 8);
    ctx.lineTo(x + 7, y + ph / 2 - 1);
    ctx.fillStyle = '#fff6e0';
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(x - 6, y + ph / 2 - 3, 12, 3);
    const k = sz / 15;
    ctx.save();
    ctx.translate(x - pw / 2 + sz * 1.05, y);
    ctx.scale(k * 0.95, k * 0.95);
    drawBill(ctx, 2);
    ctx.restore();
    text(ctx, label, x + sz * 0.62, y + 1, sz, COLORS.outline, { stroke: null });
  }

  private billAt(x: number, y: number, rot: number, S: number, dpr: number, flat: number): void {
    const sp = this.bank.bill;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const k = dpr * S * 1.05;
    this.ctx.setTransform(k * c * flat, k * s * flat, -k * s, k * c, dpr * x, dpr * y);
    this.ctx.drawImage(sp.c, -sp.ax, -sp.ay, sp.w, sp.h);
  }

  private drawBillObj(b: Bill, g: Game, dpr: number): void {
    const cam = g.cam;
    const S = cam.S;
    const x = cam.sx(b.u, b.v);
    const y = cam.sy(b.u, b.v) - b.z * S;
    if (x < -30 || x > cam.W + 30 || y < -30 || y > cam.H + 30) return;
    const flat = b.state === B_REST ? 1 : 0.35 + 0.65 * Math.abs(Math.cos(b.rot * 1.3));
    this.billAt(x, y, b.rot, S, dpr, flat);
  }

  private drawBullets(g: Game, dpr: number): void {
    const ctx = this.ctx;
    const cam = g.cam;
    const S = cam.S;
    const hgt = CFG.bullet.height * S;
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = COLORS.outline;
    for (const b of g.bullets) {
      if (b.delay > 0) continue;
      const x = cam.sx(b.u, b.v);
      const y = cam.sy(b.u, b.v) - hgt;
      const dx = scrX(b.du, b.dv);
      const dy = scrY(b.du, b.dv);
      const W = CFG.weapons[b.level];
      const L = (14 + b.level * 2.5) * S;
      const r = (2.8 + b.level * 0.45) * S;
      ctx.setTransform(dpr * dx, dpr * dy, -dpr * dy, dpr * dx, dpr * x, dpr * y);
      ctx.beginPath();
      ctx.moveTo(-L, 0);
      ctx.quadraticCurveTo(-L * 0.25, -r, 0, -r);
      ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
      ctx.quadraticCurveTo(-L * 0.25, r, -L, 0);
      ctx.closePath();
      ctx.fillStyle = W.color;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(-r * 0.6, 0, L * 0.35, r * 0.45, 0, 0, Math.PI * 2);
      ctx.fillStyle = W.core;
      ctx.fill();
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private drawRockets(g: Game, dpr: number): void {
    const ctx = this.ctx;
    const cam = g.cam;
    const S = cam.S;
    for (const r of g.rockets) {
      const x = cam.sx(r.u, r.v);
      const y = cam.sy(r.u, r.v) - rocketZ(r) * S;
      const dx = scrX(r.du, r.dv);
      const dy = scrY(r.du, r.dv);
      ctx.setTransform(dpr * dx * S, dpr * dy * S, -dpr * dy * S, dpr * dx * S, dpr * x, dpr * y);
      ctx.lineWidth = OUTLINE_PX / S;
      ctx.strokeStyle = COLORS.outline;
      ctx.lineJoin = 'round';
      // огонь
      ctx.beginPath();
      ctx.moveTo(-9, -2.6);
      ctx.lineTo(-17 - Math.sin(r.t * 60) * 3, 0);
      ctx.lineTo(-9, 2.6);
      ctx.fillStyle = '#ffb03a';
      ctx.fill();
      // стабилизаторы
      ctx.beginPath();
      ctx.moveTo(-8, -3);
      ctx.lineTo(-12, -7);
      ctx.lineTo(-4, -3);
      ctx.moveTo(-8, 3);
      ctx.lineTo(-12, 7);
      ctx.lineTo(-4, 3);
      ctx.fillStyle = '#d93a3a';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(-9, -3.6, 16, 7.2, 3.6);
      ctx.fillStyle = '#f2f2f2';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(4, -3.5);
      ctx.quadraticCurveTo(11, 0, 4, 3.5);
      ctx.closePath();
      ctx.fillStyle = '#e0453a';
      ctx.fill();
      ctx.stroke();
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private drawParticles(g: Game): void {
    const ctx = this.ctx;
    const cam = g.cam;
    const S = cam.S;
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = COLORS.outline;
    for (const p of g.parts) {
      const x = cam.sx(p.u, p.v);
      const y = cam.sy(p.u, p.v) - p.z * S;
      if (x < -20 || x > cam.W + 20 || y < -20 || y > cam.H + 20) continue;
      const k = p.life / p.max;
      const s = p.size * S;
      if (p.kind === P_SMOKE) {
        ctx.globalAlpha = 0.55 * k;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(x, y, s * (1.6 - k * 0.6), 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      ctx.globalAlpha = Math.min(1, k * 2.5);
      if (p.kind === P_LEAF) {
        ctx.beginPath();
        ctx.ellipse(x, y, s, s * 0.55, p.rot, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === P_CONFETTI) {
        const c = Math.cos(p.rot);
        const sn = Math.sin(p.rot);
        const w = s * Math.abs(Math.cos(p.rot * 1.7));
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(x + c * w - sn * s * 0.5, y + sn * w + c * s * 0.5);
        ctx.lineTo(x - c * w - sn * s * 0.5, y - sn * w + c * s * 0.5);
        ctx.lineTo(x - c * w + sn * s * 0.5, y - sn * w - c * s * 0.5);
        ctx.lineTo(x + c * w + sn * s * 0.5, y + sn * w - c * s * 0.5);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === P_STAR) {
        starPath(ctx, x, y, s * 1.3, s * 0.5, 4, p.rot);
        ctx.fillStyle = p.color;
        ctx.fill();
      } else if (p.kind === P_COIN) {
        coin(ctx, x, y, s * 1.2);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(x, y, s * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawArrow(g: Game, time: number): void {
    const tg = hintTarget(g);
    if (!tg) return;
    const h = g.hero;
    const cam = g.cam;
    const S = cam.S;
    const du = tg.u - h.u;
    const dv = tg.v - h.v;
    const dist = Math.hypot(du, dv);
    if (dist < (tg.chest ? CFG.chest.ring - 10 : 40)) return;
    const hx = cam.sx(h.u, h.v);
    const hy = cam.sy(h.u, h.v) - 10 * S;
    const tx = cam.sx(tg.u, tg.v);
    const ty = cam.sy(tg.u, tg.v);
    const ang = Math.atan2(ty - hy, tx - hx);
    const pulse = Math.sin(time * 7);
    const R = (CFG.arrow.dist + pulse * 6) * S;
    const sc = S * (1.05 + pulse * 0.1);
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(hx + Math.cos(ang) * R, hy + Math.sin(ang) * R);
    ctx.rotate(ang);
    ctx.scale(sc, sc);
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(0, -15);
    ctx.lineTo(0, -6.5);
    ctx.lineTo(-16, -6.5);
    ctx.lineTo(-16, 6.5);
    ctx.lineTo(0, 6.5);
    ctx.lineTo(0, 15);
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 7 / sc;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    ctx.fillStyle = COLORS.yellow;
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.moveTo(14, -1);
    ctx.lineTo(1, -12);
    ctx.lineTo(1, -4);
    ctx.lineTo(-14, -4);
    ctx.lineTo(-14, -1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
