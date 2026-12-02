// Оружие забега: у каждого умения свой видимый предмет и своё поведение (не «полоска и кружок»).
// Берём наш арсенал: рисунки оружия запечены из мастерской (art.ts), еноты — наши спутники с базуками.
// Умение = запись в WEAPONS: что рисует и как бьёт. Сцена только зовёт update() раз в кадр.
import Phaser from 'phaser';
import { BAKE, DPR } from './art';
import type { RunScene, Foe } from './scene';

const G = 0.6; // сплющивание по вертикали: всё, что лежит на земле, — эллипсом

/** Что умеет сцена для оружия. */
export interface Arena {
  scene: RunScene;
  hero: Phaser.GameObjects.Sprite;
  foes(): Foe[];
  visible(): Foe[];
  nearest(): Foe | null;
  hit(f: Foe, dmg: number, slow?: number): void;
  blast(x: number, y: number, r: number, dmg: number, color?: number): void;
  dist(dx: number, dy: number): number;
}

export interface WeaponDef {
  id: string;
  /** создать состояние и спутников (вызывается при первом взятии) */
  init?(a: Arena, st: Record<string, unknown>): void;
  /** кадр: lvl — уровень умения 1–5; m — множители урона и темпа */
  update(a: Arena, st: Record<string, unknown>, lvl: number, dt: number, m: { dmg: number; rate: number }): void;
}

const img = (a: Arena, key: string, x: number, y: number, scale = 1): Phaser.GameObjects.Image => a.scene.add.image(x, y, key).setScale(scale / BAKE);

/** Таймер умения: true раз в every секунд (с учётом темпа). */
function tick(st: Record<string, unknown>, every: number, dt: number, rate: number): boolean {
  const t = ((st.cd as number | undefined) ?? every * 0.5) - dt * rate;
  st.cd = t <= 0 ? every : t;
  return t <= 0;
}

/** Летящий предмет по прямой: задевает всех на пути (каждого один раз), потом исчезает. */
function flyThrough(a: Arena, o: Phaser.GameObjects.Image, tx: number, ty: number, ms: number, r: number, dmg: number, onDone?: () => void, spin = 0): void {
  const seen = new Set<Foe>();
  a.scene.tweens.add({
    targets: o,
    x: tx,
    y: ty,
    duration: ms,
    onUpdate: () => {
      if (spin) o.rotation += spin;
      for (const f of a.foes()) {
        if (!f.active || seen.has(f)) continue;
        if (a.dist(f.x - o.x, f.y - 12 - o.y) < r) {
          seen.add(f);
          a.hit(f, dmg);
        }
      }
    },
    onComplete: () => (onDone ? onDone() : o.destroy()),
  });
}

export const WEAPONS: WeaponDef[] = [
  // Бабушкин тапок: бумеранг — летит в ближайшего врага и возвращается, бьёт всех на пути туда и обратно
  {
    id: 'slipper',
    update(a, st, lvl, dt, m) {
      if (!tick(st, lvl >= 4 ? 1.7 : 2.3, dt, m.rate)) return;
      const n = lvl >= 5 ? 3 : lvl >= 2 ? 2 : 1;
      const t = a.nearest();
      const base = t ? Math.atan2(t.y - a.hero.y, t.x - a.hero.x) : Math.random() * 6.28;
      for (let i = 0; i < n; i++) {
        const ang = base + (i - (n - 1) / 2) * 0.5;
        const o = img(a, 'w_slipper', a.hero.x, a.hero.y - 24, 2.4).setDepth(1e6);
        const R = lvl >= 3 ? 300 : 230;
        const dmg = 16 * m.dmg;
        flyThrough(a, o, a.hero.x + Math.cos(ang) * R, a.hero.y - 24 + Math.sin(ang) * R * 0.8, 480, 34, dmg, () => {
          // обратно — к бобру, где бы он ни был
          const back = a.scene.tweens.addCounter({
            from: 0,
            to: 1,
            duration: 520,
            onUpdate: (tw) => {
              const k = tw.getValue() ?? 0;
              o.x += (a.hero.x - o.x) * k * 0.2;
              o.y += (a.hero.y - 24 - o.y) * k * 0.2;
              o.rotation += 0.5;
              for (const f of a.foes()) if (f.active && !(o.getData('b') as Set<Foe>).has(f) && a.dist(f.x - o.x, f.y - 12 - o.y) < 34) {
                (o.getData('b') as Set<Foe>).add(f);
                a.hit(f, dmg);
              }
            },
            onComplete: () => o.destroy(),
          });
          void back;
        }, 0.5);
        o.setData('b', new Set<Foe>());
      }
    },
  },
  // Бензопила «Нежность»: диски-пилы кружат вокруг бобра и режут всех, кого задевают
  {
    id: 'saw',
    init(_a, st) {
      st.blades = [] as Phaser.GameObjects.Image[];
      st.ang = 0;
      st.hitAt = new Map<Foe, number>();
    },
    update(a, st, lvl, dt, m) {
      const blades = st.blades as Phaser.GameObjects.Image[];
      const want = 2 + (lvl >= 2 ? 1 : 0) + (lvl >= 4 ? 1 : 0);
      while (blades.length < want) blades.push(img(a, 'w_sawblade', a.hero.x, a.hero.y, 1.9).setDepth(1e6));
      st.ang = (st.ang as number) + dt * (lvl >= 3 ? 3.6 : 2.8);
      const R = lvl >= 5 ? 130 : 104;
      const hitAt = st.hitAt as Map<Foe, number>;
      const now = a.scene.state.t;
      blades.forEach((b, i) => {
        const ang = (st.ang as number) + (i / blades.length) * Math.PI * 2;
        b.setPosition(a.hero.x + Math.cos(ang) * R, a.hero.y - 18 + Math.sin(ang) * R * G);
        b.rotation += dt * 14;
        b.setDepth(b.y + 20);
        for (const f of a.foes()) {
          if (!f.active || a.dist(f.x - b.x, f.y - 12 - b.y) > 40) continue;
          if ((hitAt.get(f) ?? -9) > now - 0.35) continue;
          hitAt.set(f, now);
          a.hit(f, 9 * m.dmg);
        }
      });
      if (hitAt.size > 400) hitAt.clear();
    },
  },
  // Енот с базукой: енот бежит рядом с бобром и бьёт ракетами по самой густой толпе
  {
    id: 'raccoon',
    init(_a, st) {
      st.pets = [] as Phaser.GameObjects.Image[];
    },
    update(a, st, lvl, dt, m) {
      const pets = st.pets as Phaser.GameObjects.Image[];
      const want = lvl >= 5 ? 3 : lvl >= 3 ? 2 : 1;
      while (pets.length < want) pets.push(img(a, 'raccoon', a.hero.x, a.hero.y + 30, 1.7).setOrigin(0.5, 0.86));
      pets.forEach((p, i) => {
        // держится в своей точке возле бобра
        // строем по бокам и сзади, не закрывая бобра
        const slot = [[-104, 20], [104, 20], [0, 86]][i % 3];
        const tx = a.hero.x + slot[0];
        const ty = a.hero.y + slot[1];
        p.x += (tx - p.x) * Math.min(1, dt * 6);
        p.y += (ty - p.y) * Math.min(1, dt * 6);
        p.setDepth(p.y);
      });
      if (!tick(st, lvl >= 2 ? 1.7 : 2.4, dt, m.rate)) return;
      const vis = a.visible();
      if (!vis.length) return;
      for (const p of pets) {
        // цель — враг, вокруг которого больше всего соседей
        let best = vis[0];
        let bn = -1;
        for (let k = 0; k < Math.min(8, vis.length); k++) {
          const c = vis[(Math.random() * vis.length) | 0];
          let n = 0;
          for (const f of vis) if (a.dist(f.x - c.x, f.y - c.y) < 70) n++;
          if (n > bn) {
            bn = n;
            best = c;
          }
        }
        p.setFlipX(best.x < p.x);
        const r = a.scene.add.image(p.x, p.y - 26, 'rocket').setScale(1.9 / DPR).setDepth(1e6);
        r.setRotation(Math.atan2(best.y - 10 - r.y, best.x - r.x));
        const tx = best.x;
        const ty = best.y - 10;
        a.scene.tweens.add({ targets: p, scaleX: p.scaleX * 0.9, duration: 70, yoyo: true });
        a.scene.tweens.add({ targets: r, x: tx, y: ty, duration: 380, onComplete: () => {
          r.destroy();
          a.blast(tx, ty, lvl >= 4 ? 84 : 60, 22 * m.dmg);
        } });
      }
    },
  },
  // Гусь возмездия: гусь сам летит к врагу, клюёт и летит к следующему
  {
    id: 'goose',
    init(_a, st) {
      st.birds = [] as { o: Phaser.GameObjects.Image; t: Foe | null; cd: number }[];
    },
    update(a, st, lvl, dt, m) {
      const birds = st.birds as { o: Phaser.GameObjects.Image; t: Foe | null; cd: number }[];
      const want = lvl >= 5 ? 3 : lvl >= 3 ? 2 : 1;
      while (birds.length < want) birds.push({ o: img(a, 'w_goose', a.hero.x, a.hero.y - 40, 2.6).setDepth(1e6), t: null, cd: 0 });
      const sp = lvl >= 2 ? 520 : 400;
      for (const b of birds) {
        b.cd -= dt;
        if (!b.t || !b.t.active) {
          const vis = a.visible();
          b.t = vis.length ? vis[(Math.random() * vis.length) | 0] : null;
        }
        const tx = b.t ? b.t.x : a.hero.x + 30;
        const ty = b.t ? b.t.y - 18 : a.hero.y - 50;
        const dx = tx - b.o.x;
        const dy = ty - b.o.y;
        const d = Math.hypot(dx, dy) || 1;
        const step = Math.min(d, sp * dt);
        b.o.x += (dx / d) * step;
        b.o.y += (dy / d) * step + Math.sin(a.scene.state.t * 16) * 0.6;
        b.o.setFlipX(dx < 0);
        if (b.t && d < 22 && b.cd <= 0) {
          b.cd = 0.22;
          a.hit(b.t, 12 * (lvl >= 4 ? 1.5 : 1) * m.dmg);
          a.scene.tweens.add({ targets: b.o, angle: b.o.flipX ? -30 : 30, duration: 60, yoyo: true });
          if (b.t.active && Math.random() < 0.5) b.t = null;
        }
      }
    },
  },
  // Розетка Зевса: молния бьёт во врага и прыгает по соседям
  {
    id: 'zeus',
    update(a, st, lvl, dt, m) {
      if (!tick(st, lvl >= 3 ? 1.5 : 2.1, dt, m.rate)) return;
      const vis = a.visible();
      if (!vis.length) return;
      const jumps = 3 + (lvl >= 2 ? 2 : 0) + (lvl >= 5 ? 3 : 0);
      const g = a.scene.add.graphics().setDepth(1.1e6);
      let x = a.hero.x;
      let y = a.hero.y - 30;
      let cur: Foe | null = vis[(Math.random() * vis.length) | 0];
      const done = new Set<Foe>();
      for (let j = 0; j < jumps && cur; j++) {
        const tx = cur.x;
        const ty = cur.y - 16;
        // ломаная молния
        for (const [w, c, al] of [[7, 0x4aa8ff, 0.5], [3, 0xffffff, 1]] as [number, number, number][]) {
          g.lineStyle(w, c, al).beginPath().moveTo(x, y);
          for (let s = 1; s < 5; s++) g.lineTo(x + ((tx - x) * s) / 5 + Phaser.Math.Between(-9, 9), y + ((ty - y) * s) / 5 + Phaser.Math.Between(-9, 9));
          g.lineTo(tx, ty).strokePath();
        }
        a.hit(cur, 18 * (lvl >= 4 ? 1.5 : 1) * m.dmg);
        done.add(cur);
        x = tx;
        y = ty;
        let next: Foe | null = null;
        let bd = 150 * 150;
        for (const f of vis) {
          if (!f.active || done.has(f)) continue;
          const d = (f.x - x) ** 2 + (f.y - y) ** 2;
          if (d < bd) {
            bd = d;
            next = f;
          }
        }
        cur = next;
      }
      a.scene.tweens.add({ targets: g, alpha: 0, duration: 220, onComplete: () => g.destroy() });
    },
  },
  // Смоломёт «Липкий четверг»: бутылки смолы оставляют горящие лужи
  {
    id: 'resin',
    init(_a, st) {
      st.pools = [] as { g: Phaser.GameObjects.Graphics; x: number; y: number; r: number; life: number; tk: number }[];
    },
    update(a, st, lvl, dt, m) {
      const pools = st.pools as { g: Phaser.GameObjects.Graphics; x: number; y: number; r: number; life: number; tk: number }[];
      for (let i = pools.length - 1; i >= 0; i--) {
        const p = pools[i];
        p.life -= dt;
        p.tk -= dt;
        const k = Math.min(1, p.life / 0.5);
        p.g.clear();
        p.g.fillStyle(0xff7a2e, 0.42 * k).fillEllipse(p.x, p.y, p.r * 2, p.r * 2 * G);
        p.g.fillStyle(0xffd23f, 0.5 * k).fillEllipse(p.x, p.y, p.r * 1.3, p.r * 1.3 * G);
        for (let j = 0; j < 5; j++) {
          const fa = j * 1.3 + a.scene.state.t * 3;
          const fx = p.x + Math.cos(fa) * p.r * 0.6;
          const fy = p.y + Math.sin(fa) * p.r * 0.6 * G;
          p.g.fillStyle(0xff5a1e, 0.9 * k).fillTriangle(fx - 6, fy, fx + 6, fy, fx + Math.sin(a.scene.state.t * 9 + j) * 3, fy - 18);
        }
        if (p.tk <= 0) {
          p.tk = 0.4;
          for (const f of a.foes()) if (f.active && a.dist(f.x - p.x, f.y - p.y) < p.r) a.hit(f, 7 * m.dmg);
        }
        if (p.life <= 0) {
          p.g.destroy();
          pools.splice(i, 1);
        }
      }
      if (!tick(st, lvl >= 4 ? 2.6 : 3.4, dt, m.rate)) return;
      const n = lvl >= 5 ? 3 : lvl >= 2 ? 2 : 1;
      const vis = a.visible();
      for (let i = 0; i < n; i++) {
        const t = vis.length ? vis[(Math.random() * vis.length) | 0] : null;
        const tx = t ? t.x : a.hero.x + Phaser.Math.Between(-120, 120);
        const ty = t ? t.y : a.hero.y + Phaser.Math.Between(-90, 90);
        const o = img(a, 'w_resin', a.hero.x, a.hero.y - 30, 2).setDepth(1e6);
        a.scene.tweens.add({ targets: o, x: tx, duration: 520, angle: 540 });
        a.scene.tweens.add({ targets: o, y: { from: a.hero.y - 30, to: ty }, duration: 520, ease: (k: number) => k - Math.sin(k * Math.PI) * 0.7, onComplete: () => {
          o.destroy();
          pools.push({ g: a.scene.add.graphics().setDepth(-6.5e6), x: tx, y: ty, r: lvl >= 3 ? 96 : 72, life: 4, tk: 0 });
        } });
      }
    },
  },
  // Дискошар: висит над бобром и бьёт лучами сразу по нескольким врагам
  {
    id: 'disco',
    init(a, st) {
      st.ball = img(a, 'w_disco', a.hero.x, a.hero.y - 80, 2.2).setDepth(1.05e6);
      st.g = a.scene.add.graphics().setDepth(1.04e6);
      st.flash = 0;
    },
    update(a, st, lvl, dt, m) {
      const ball = st.ball as Phaser.GameObjects.Image;
      const g = st.g as Phaser.GameObjects.Graphics;
      ball.setPosition(a.hero.x, a.hero.y - 120 + Math.sin(a.scene.state.t * 3) * 5);
      // шар на ручке висит над каской, слегка покачивается
      ball.setRotation(-1.05 + Math.sin(a.scene.state.t * 2) * 0.12);
      st.flash = Math.max(0, (st.flash as number) - dt);
      if ((st.flash as number) <= 0) g.clear();
      if (!tick(st, lvl >= 3 ? 1.2 : 1.7, dt, m.rate)) return;
      const vis = a.visible().filter((f) => a.dist(f.x - a.hero.x, f.y - a.hero.y) < (lvl >= 5 ? 420 : 320));
      if (!vis.length) return;
      const n = Math.min(vis.length, 3 + (lvl >= 2 ? 2 : 0) + (lvl >= 4 ? 2 : 0));
      g.clear();
      const cols = [0xff5ad0, 0x5ad8ff, 0xffe14a, 0x8aff6a];
      Phaser.Utils.Array.Shuffle(vis);
      for (let i = 0; i < n; i++) {
        const f = vis[i];
        g.lineStyle(10, cols[i % 4], 0.5).lineBetween(ball.x, ball.y, f.x, f.y - 14);
        g.lineStyle(3, 0xffffff, 0.95).lineBetween(ball.x, ball.y, f.x, f.y - 14);
        a.hit(f, 11 * m.dmg);
      }
      st.flash = 0.22;
    },
  },
  // Сосулька судьбы: ледяное кольцо вокруг бобра бьёт и замедляет
  {
    id: 'icicle',
    update(a, st, lvl, dt, m) {
      if (!tick(st, lvl >= 3 ? 2.6 : 3.4, dt, m.rate)) return;
      const R = lvl >= 2 ? 150 : 115;
      const ring = a.scene.add.graphics().setDepth(-6e6);
      a.scene.tweens.addCounter({ from: 0.15, to: 1, duration: 380, onUpdate: (tw) => {
        const k = tw.getValue() ?? 1;
        ring.clear();
        ring.fillStyle(0x9be7ff, 0.3 * (1.15 - k)).fillEllipse(a.hero.x, a.hero.y, R * 2 * k, R * 2 * k * G);
        ring.lineStyle(5, 0xe8fbff, 1.1 - k).strokeEllipse(a.hero.x, a.hero.y, R * 2 * k, R * 2 * k * G);
      }, onComplete: () => ring.destroy() });
      // сосульки вылетают по кругу
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const o = img(a, 'w_icicle', a.hero.x, a.hero.y - 16, 1.8).setDepth(1e6).setRotation(ang);
        a.scene.tweens.add({ targets: o, x: a.hero.x + Math.cos(ang) * R, y: a.hero.y - 16 + Math.sin(ang) * R * G, alpha: 0.2, duration: 360, onComplete: () => o.destroy() });
      }
      for (const f of a.foes()) if (f.active && a.dist(f.x - a.hero.x, f.y - a.hero.y) < R) a.hit(f, 13 * (lvl >= 4 ? 1.5 : 1) * m.dmg, lvl >= 5 ? 3 : 2);
    },
  },
];

export const WEAPON_BY_ID: Record<string, WeaponDef> = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));
