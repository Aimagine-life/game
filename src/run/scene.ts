// Забег «Вылазка» на Phaser 4: бобёр идёт вверх по лесному коридору, лес идёт на него ордой по расписанию
// главы, сзади ползёт Поросль. Щепки — опыт, уровень — выбор 1 из 3. Элита, мини-босс, всплеск, босс.
// Правило прицела одно: цели — только то, что видно на экране.
import Phaser from 'phaser';
import { BAKE, DPR, HERO_FRAMES, TREE_ORIGIN, VIEW, bakeArt, type ArtKeys } from './art';
import { CHAPTERS, FOES, SKILLS, densityAt, xpNeed, type ChapterDef, type FoeDef, type SkillDef } from './data';
import { RunUI } from './ui';

/** ширина лесного коридора, CSS-пиксели */
const CW = 520;
const HERO_R = 14;
const MAX_FOES = 260;
/** ?god=1 — бобёр неуязвим (проверка расписания главы ботом до босса) */
const GOD = new URLSearchParams(location.search).get('god') === '1';

interface Foe extends Phaser.Physics.Arcade.Sprite {
  def: FoeDef;
  hpNow: number;
  hpMax: number;
  t: number;
  dashT: number;
  slowT: number;
  elite: boolean;
  big: 'mini' | 'boss' | null;
  hitT: number;
}

interface Prop extends Phaser.GameObjects.Image {
  hpNow: number;
  body2: Phaser.Physics.Arcade.StaticBody;
}

interface Mark {
  g: Phaser.GameObjects.Graphics;
  x: number;
  y: number;
  r: number;
  t: number;
  dur: number;
  dmg: number;
}

export interface RunState {
  t: number;
  phase: 'play' | 'pick' | 'won' | 'lost';
  hp: number;
  hpMax: number;
  lvl: number;
  xp: number;
  need: number;
  kills: number;
  foes: number;
  skills: Record<string, number>;
  boss: { name: string; hp: number; max: number } | null;
  gap: number;
}

export class RunScene extends Phaser.Scene {
  ch!: ChapterDef;
  art!: ArtKeys;
  hero!: Phaser.Physics.Arcade.Sprite;
  private foes!: Phaser.Physics.Arcade.Group;
  private shots!: Phaser.Physics.Arcade.Group;
  private chips!: Phaser.GameObjects.Group;
  private props!: Phaser.Physics.Arcade.StaticGroup;
  private ground!: Phaser.GameObjects.TileSprite;
  private walls!: Phaser.GameObjects.Graphics;
  private growthG!: Phaser.GameObjects.Graphics;
  private marks: Mark[] = [];
  private stick: { x: number; y: number; px: number; py: number } | null = null;
  private stickG!: Phaser.GameObjects.Graphics;
  /** красные кольца под элитой и боссами (как у референса: видно издалека, кого бить) */
  private ringG!: Phaser.GameObjects.Graphics;
  state!: RunState;
  /** ускорение для тестов (?speed=) */
  speedK = 1;
  private growthY = 0;
  private spawnAcc = 0;
  private propTop = 0;
  private cd: Record<string, number> = {};
  private walkT = 0;
  private hurtT = 0;
  private pending = 0;
  private plan: ChapterDef["events"] = [];
  private surgeUntil = -1;
  private bigFoe: Foe | null = null;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;

  constructor() {
    super('run');
  }

  create(): void {
    this.ch = CHAPTERS[0];
    this.art = bakeArt(this);
    this.marks = [];
    this.cd = {};
    this.pending = 0;
    this.surgeUntil = -1;
    this.bigFoe = null;
    this.plan = this.ch.events.slice().sort((a, b) => a.at - b.at);
    this.state = { t: 0, phase: 'play', hp: 120, hpMax: 120, lvl: 1, xp: 0, need: xpNeed(1), kills: 0, foes: 0, skills: { cone: 1 }, boss: null, gap: 0 };
    // мир в своих единицах; камера показывает его мельче (VIEW), чтобы коридор и лес по краям помещались
    const W = this.scale.width / DPR / VIEW;
    const H = this.scale.height / DPR / VIEW;
    const cam = this.cameras.main;
    cam.setZoom(DPR * VIEW);
    this.ground = this.add.tileSprite(0, 0, W * 3, H * 3, 'grass').setScrollFactor(0).setDepth(-1e7);
    this.walls = this.add.graphics().setDepth(-9e6);
    this.growthG = this.add.graphics().setDepth(9e5);
    this.stickG = this.add.graphics().setScrollFactor(0).setDepth(2e6);
    this.ringG = this.add.graphics().setDepth(-7.5e6);

    const ha = this.registry.get('heroAnchor') as { x: number; y: number };
    this.hero = this.physics.add.sprite(0, 0, 'hero0').setOrigin(ha.x, ha.y).setScale((1 / BAKE) * 1.15);
    (this.hero.body as Phaser.Physics.Arcade.Body).setCircle(HERO_R * BAKE, 45 * BAKE - HERO_R * BAKE, 90 * BAKE - HERO_R * BAKE * 1.6);
    // камера: по горизонтали коридор всегда по центру, по вертикали плавно за бобром (он чуть ниже центра)
    this.camY = this.hero.y - H * 0.1;
    cam.centerOn(0, this.camY);

    this.foes = this.physics.add.group({ maxSize: MAX_FOES });
    this.shots = this.physics.add.group({ maxSize: 120 });
    this.chips = this.add.group({ maxSize: 600 });
    this.props = this.physics.add.staticGroup();
    this.propTop = 200;
    this.fillProps(-H * 1.5);
    this.growthY = this.hero.y + H * 0.7;

    this.physics.add.collider(this.foes, this.foes);
    this.physics.add.collider(this.hero, this.props);
    this.physics.add.collider(this.foes, this.props);
    this.physics.add.overlap(this.shots, this.foes, (s, f) => this.shotHit(s as Phaser.Physics.Arcade.Image, f as Foe));
    this.physics.add.overlap(this.shots, this.props, (s, p) => this.shotProp(s as Phaser.Physics.Arcade.Image, p as Prop));

    this.keys = this.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as Record<string, Phaser.Input.Keyboard.Key>;
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.state.phase === 'play') this.stick = { x: p.x / DPR, y: p.y / DPR, px: p.x / DPR, py: p.y / DPR };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.stick) {
        this.stick.px = p.x / DPR;
        this.stick.py = p.y / DPR;
      }
    });
    this.input.on('pointerup', () => (this.stick = null));
    if (!this.scene.isActive('ui')) this.scene.launch('ui');
    (this.scene.get('ui') as RunUI).bind(this);
    (window as unknown as { __run: unknown }).__run = {
      state: () => this.state,
      speed: (k: number) => this.setSpeed(k),
      pick: (i: number) => (this.scene.get('ui') as RunUI).pickCard(i),
      offers: () => (this.scene.get('ui') as RunUI).offered.map((k) => ({ id: k.id, kind: k.kind, lvl: this.lvlOf(k.id) })),
      move: (x: number, y: number) => (this.botMove = x === 0 && y === 0 ? null : { x, y }),
      /** для бота: куда уходить от врагов и меток (сумма отталкиваний поблизости) */
      danger: () => {
        let x = 0;
        let y = 0;
        for (const o of this.foes.getChildren()) {
          const f = o as Foe;
          if (!f.active) continue;
          const dx = this.hero.x - f.x;
          const dy = this.hero.y - f.y;
          const d = Math.hypot(dx, dy);
          const R = f.big ? 220 : 110;
          if (d < R && d > 0) {
            x += (dx / d) * (1 - d / R) * (f.big ? 3 : 1);
            y += (dy / d) * (1 - d / R) * (f.big ? 3 : 1);
          }
        }
        for (const m of this.marks) {
          const dx = this.hero.x - m.x;
          const dy = this.hero.y - m.y;
          const d = Math.hypot(dx, dy / 0.6);
          if (d < m.r + 20 && d > 0) {
            x += (dx / d) * 3;
            y += (dy / d) * 3;
          }
        }
        return { x, y, hx: this.hero.x };
      },
    };
    const sp = Number(new URLSearchParams(location.search).get('speed') ?? 1);
    if (sp > 1) this.setSpeed(sp);
  }

  botMove: { x: number; y: number } | null = null;
  private camY = 0;
  /** арена босса: пока он жив, камера стоит, бобёр не выходит за край экрана */
  private arena: { top: number; bottom: number } | null = null;

  setSpeed(k: number): void {
    this.speedK = k;
    this.physics.world.timeScale = 1 / k;
    this.tweens.timeScale = k;
    this.time.timeScale = k;
  }

  // ---------- лес ----------

  /** Насадить деревья выше propTop до y = top: коридор с полянами, по краям гуще. */
  private fillProps(top: number): void {
    while (this.propTop > top) {
      this.propTop -= 58;
      const n = Phaser.Math.Between(0, 2);
      for (let i = 0; i < n; i++) {
        const edge = Math.random() < 0.55;
        const x = edge ? (Math.random() < 0.5 ? -1 : 1) * Phaser.Math.Between(CW / 2 - 90, CW / 2 - 20) : Phaser.Math.Between(-CW / 2 + 60, CW / 2 - 60);
        if (!edge && Math.random() < 0.8) continue;
        const key = Phaser.Utils.Array.GetRandom(this.art.trees);
        const p = this.props.create(x, this.propTop + Phaser.Math.Between(-18, 18), key) as Prop;
        p.setOrigin(TREE_ORIGIN.x, TREE_ORIGIN.y).setScale((1 / BAKE) * Phaser.Math.FloatBetween(0.85, 1.1)).setFlipX(Math.random() < 0.5);
        p.setDepth(p.y);
        p.hpNow = 40;
        const b = p.body as Phaser.Physics.Arcade.StaticBody;
        b.setCircle(16, p.displayWidth / 2 - 16, p.displayHeight * TREE_ORIGIN.y - 24);
        b.updateFromGameObject();
        b.setCircle(16);
        b.position.set(p.x - 16, p.y - 24);
        b.updateCenter();
      }
    }
  }

  private shotProp(s: Phaser.Physics.Arcade.Image, p: Prop): void {
    if (!s.active || !p.active || s.getData('foeOnly')) return;
    s.disableBody(true, true);
    p.hpNow -= s.getData('dmg') ?? 4;
    this.tweens.add({ targets: p, scaleX: p.scaleX * 0.94, duration: 50, yoyo: true });
    if (p.hpNow <= 0) {
      for (let i = 0; i < 3; i++) this.dropChip(p.x + Phaser.Math.Between(-14, 14), p.y - 8 + Phaser.Math.Between(-8, 8), 1);
      p.destroy();
    }
  }

  // ---------- орда ----------

  private pickFoe(t: number): FoeDef {
    const pool = this.ch.roster.filter((r) => t >= r.from);
    let sum = pool.reduce((a, r) => a + r.weight, 0) * Math.random();
    for (const r of pool) {
      sum -= r.weight;
      if (sum <= 0) return FOES[r.foe];
    }
    return FOES[pool[0].foe];
  }

  /** Враг входит из-за края экрана: сверху чаще, с боков, иногда снизу (но не из Поросли). */
  spawnFoe(def: FoeDef, opts: { elite?: boolean; big?: 'mini' | 'boss'; at?: { x: number; y: number } } = {}): Foe | null {
    const v = this.cameras.main.worldView;
    const r = Math.random();
    let x: number;
    let y: number;
    if (opts.big || r < 0.45) {
      x = Phaser.Math.Clamp(Phaser.Math.Between(v.left, v.right), -CW / 2 + 30, CW / 2 - 30);
      y = v.top - 50;
    } else if (r < 0.9) {
      x = r < 0.675 ? Math.max(-CW / 2 + 20, v.left - 30) : Math.min(CW / 2 - 20, v.right + 30);
      y = Phaser.Math.Between(v.top, Math.min(v.bottom, this.growthY - 60));
    } else {
      x = Phaser.Math.Between(v.left, v.right);
      y = Math.min(v.bottom + 40, this.growthY - 40);
    }
    if (opts.at) {
      x = opts.at.x;
      y = opts.at.y;
    }
    let f = this.foes.getFirstDead(false) as Foe | null;
    const key = opts.big === 'boss' ? this.art.boss : opts.big === 'mini' ? this.art.enemy.slammer : def.art === 'runner' ? this.art.runner : this.art.enemy[def.art];
    if (!f) {
      if (this.foes.countActive(true) >= MAX_FOES) return null;
      f = this.foes.create(x, y, key) as Foe;
    } else f.enableBody(true, x, y, true, true).setTexture(key);
    const hpK = 1 + (this.ch.hpGrowth * this.state.t) / 60;
    f.def = def;
    f.elite = !!opts.elite;
    f.big = opts.big ?? null;
    const sc = opts.big === 'boss' ? 0.95 : opts.big === 'mini' ? 0.9 : def.scale * (opts.elite ? 1.35 : 1);
    if (opts.big === 'boss') {
      const a = this.registry.get('bossAnchor') as { x: number; y: number };
      f.setOrigin(a.x, a.y);
    } else if (def.art === 'runner') f.setOrigin(0.5, 66 / 80);
    else f.setOrigin(TREE_ORIGIN.x, TREE_ORIGIN.y);
    f.setScale((1 / BAKE) * sc).setTintMode(Phaser.TintModes.MULTIPLY).clearTint();
    if (opts.elite) f.setTint(0xffe08a);
    f.hpMax = opts.big === 'boss' ? this.ch.boss.hp : opts.big === 'mini' ? this.ch.miniboss.hp : def.hp * hpK * (opts.elite ? 7 : 1);
    f.hpNow = f.hpMax;
    f.t = Math.random() * 2;
    f.dashT = 0;
    f.slowT = 0;
    f.hitT = 0;
    const R = opts.big ? 34 : 13 * (opts.elite ? 1.4 : 1);
    const body = f.body as Phaser.Physics.Arcade.Body;
    body.setCircle(R * BAKE / sc, (f.width * f.originX) - (R * BAKE) / sc, (f.height * f.originY) - (R * BAKE * 1.6) / sc);
    body.setImmovable(!!opts.big);
    if (opts.big) {
      this.bigFoe = f;
      this.clearArena(f);
      // босс выходит на экран сверху, экран становится ареной
      f.setPosition(0, v.top + v.height * 0.22);
      this.arena = { top: v.top + 40, bottom: v.bottom - 30 };
      // Поросль отступает за край экрана: арена целиком твоя
      this.growthY = Math.max(this.growthY, v.bottom + 80);
    }
    return f;
  }

  /** Перед боссом поле очищается: мелочь разбегается (без опыта), бой идёт один на один. */
  private clearArena(boss: Foe): void {
    for (const o of this.foes.getChildren()) {
      const f = o as Foe;
      if (!f.active || f === boss) continue;
      const c = this.add.circle(f.x, f.y - 12, 16, 0xcfe8a8, 0.8).setDepth(8e5);
      this.tweens.add({ targets: c, scale: 1.8, alpha: 0, duration: 300, onComplete: () => c.destroy() });
      f.disableBody(true, true);
    }
  }

  /** Волна-стена: строй врагов за краем экрана (или кольцо вокруг бобра), все сразу идут на него. */
  private wave(def: FoeDef, n: number, side: 'top' | 'left' | 'right' | 'ring'): void {
    if (this.state.phase === 'won' || this.state.phase === 'lost') return;
    const v = this.cameras.main.worldView;
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n;
      let at: { x: number; y: number };
      if (side === 'ring') {
        const a = k * Math.PI * 2;
        at = { x: this.hero.x + Math.cos(a) * 330, y: this.hero.y + Math.sin(a) * 260 };
      } else if (side === 'top') {
        const row = i % 2;
        at = { x: -CW / 2 + 30 + (CW - 60) * ((i * 0.5) % (n / 2)) / (n / 2), y: v.top - 40 - row * 36 };
      } else {
        const row = i % 2;
        const x = side === 'left' ? Math.max(-CW / 2 + 16, v.left - 30) - row * 30 : Math.min(CW / 2 - 16, v.right + 30) + row * 30;
        at = { x, y: v.top + 60 + (Math.min(v.bottom, this.growthY - 80) - v.top - 60) * k };
      }
      at.x = Phaser.Math.Clamp(at.x, -CW / 2 + 16, CW / 2 - 16);
      if (at.y > this.growthY - 30) continue;
      this.spawnFoe(def, { at });
    }
  }

  private shotHit(s: Phaser.Physics.Arcade.Image, f: Foe): void {
    if (!s.active || !f.active) return;
    s.disableBody(true, true);
    if (s.getData('rocket')) this.explode(s.x, s.y, s.getData('r') as number, s.getData('dmg') as number);
    else this.damageFoe(f, s.getData('dmg') as number);
  }

  damageFoe(f: Foe, dmg: number): void {
    if (!f.active) return;
    f.hpNow -= dmg;
    f.hitT = 0.08;
    f.setTintMode(Phaser.TintModes.FILL).setTint(0xffffff);
    if (f.hpNow > 0) return;
    this.killFoe(f);
  }

  private killFoe(f: Foe): void {
    this.state.kills++;
    const xp = f.big ? 3 : f.def.xp;
    const n = f.big === 'boss' ? 0 : f.big ? 12 : f.elite ? 6 : 1;
    for (let i = 0; i < n; i++) this.dropChip(f.x + Phaser.Math.Between(-16, 16) * (n > 1 ? 1 : 0), f.y - 6 + Phaser.Math.Between(-10, 10) * (n > 1 ? 1 : 0), xp as 1 | 2 | 3);
    if (f.def.burst && !f.big) this.addMark(f.x, f.y, f.def.burst.radius, f.def.burst.fuse, f.def.burst.dmg);
    if (f.elite || f.big === 'mini') this.pending++;
    if (f === this.bigFoe) {
      this.bigFoe = null;
      this.arena = null;
      this.state.boss = null;
      if (f.big === 'boss') this.finish(true);
    }
    f.disableBody(true, true);
  }

  // ---------- метки на земле (бросок шишки, взрыв смоляка, удар босса) ----------

  private addMark(x: number, y: number, r: number, dur: number, dmg: number): void {
    const g = this.add.graphics().setDepth(-7e6);
    this.marks.push({ g, x, y, r, t: 0, dur, dmg });
  }

  private updateMarks(dt: number): void {
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const m = this.marks[i];
      m.t += dt;
      const k = Math.min(1, m.t / m.dur);
      m.g.clear();
      m.g.fillStyle(0xff2d23, 0.18).fillEllipse(m.x, m.y, m.r * 2, m.r * 1.2);
      m.g.fillStyle(0xff2d23, 0.35).fillEllipse(m.x, m.y, m.r * 2 * k, m.r * 1.2 * k);
      m.g.lineStyle(2, 0xff3b30, 0.9).strokeEllipse(m.x, m.y, m.r * 2, m.r * 1.2);
      if (m.t >= m.dur) {
        if (this.groundDist(this.hero.x - m.x, this.hero.y - m.y) < m.r) this.hurt(m.dmg);
        this.burstFx(m.x, m.y, m.r);
        m.g.destroy();
        this.marks.splice(i, 1);
      }
    }
  }

  /** Расстояние по земле: эллипс сплющен по вертикали так же, как метки. */
  private groundDist(dx: number, dy: number): number {
    return Math.hypot(dx, dy / 0.6);
  }

  private burstFx(x: number, y: number, r: number): void {
    const c = this.add.circle(x, y, r, 0xffb347, 0.55).setDepth(8e5).setScale(0.3, 0.18);
    this.tweens.add({ targets: c, scaleX: 1, scaleY: 0.6, alpha: 0, duration: 260, onComplete: () => c.destroy() });
  }

  private explode(x: number, y: number, r: number, dmg: number): void {
    this.burstFx(x, y, r);
    for (const o of this.foes.getChildren()) {
      const f = o as Foe;
      if (f.active && this.groundDist(f.x - x, f.y - y) < r) this.damageFoe(f, dmg);
    }
  }

  // ---------- бобёр ----------

  hurt(dmg: number): void {
    if (this.state.phase !== 'play' || this.hurtT > 0 || GOD) return;
    this.state.hp -= dmg;
    this.hurtT = 0.6;
    this.hero.setTint(0xff8a80);
    this.cameras.main.shake(90, 0.004);
    if (this.state.hp <= 0) {
      this.state.hp = 0;
      this.finish(false);
    }
  }

  private finish(win: boolean): void {
    if (this.state.phase === 'won' || this.state.phase === 'lost') return;
    this.state.phase = win ? 'won' : 'lost';
    this.physics.pause();
    (this.scene.get('ui') as RunUI).showResult(win);
  }

  // ---------- навыки ----------

  lvlOf(id: string): number {
    return this.state.skills[id] ?? 0;
  }

  private mul(): { dmg: number; rate: number } {
    return { dmg: 1 + 0.15 * this.lvlOf('might'), rate: 1 + 0.12 * this.lvlOf('rate') };
  }

  /** Три варианта для выбора: новые навыки (пока есть свободные слоты) и улучшения взятых. */
  offer(): SkillDef[] {
    const act = SKILLS.filter((s) => s.kind === 'active' && this.lvlOf(s.id) > 0).length;
    const pas = SKILLS.filter((s) => s.kind === 'passive' && this.lvlOf(s.id) > 0).length;
    const pool = SKILLS.filter((s) => {
      const l = this.lvlOf(s.id);
      if (l >= s.levels.length) return false;
      if (l === 0) return s.kind === 'active' ? act < 6 : pas < 6;
      return true;
    });
    return Phaser.Utils.Array.Shuffle(pool.slice()).slice(0, 3);
  }

  take(id: string): void {
    this.state.skills[id] = this.lvlOf(id) + 1;
    if (id === 'hide') {
      this.state.hpMax += 25;
      this.state.hp = Math.min(this.state.hpMax, this.state.hp + 25);
    }
    this.state.phase = 'play';
    this.physics.resume();
  }

  private nearestVisible(maxD = Infinity): Foe | null {
    const v = this.cameras.main.worldView;
    let best: Foe | null = null;
    let bd = maxD * maxD;
    for (const o of this.foes.getChildren()) {
      const f = o as Foe;
      if (!f.active || !v.contains(f.x, f.y - 10)) continue;
      const d = (f.x - this.hero.x) ** 2 + (f.y - this.hero.y) ** 2;
      if (d < bd) {
        bd = d;
        best = f;
      }
    }
    return best;
  }

  private nearestProp(maxD: number): Prop | null {
    const v = this.cameras.main.worldView;
    let best: Prop | null = null;
    let bd = maxD * maxD;
    for (const o of this.props.getChildren()) {
      const p = o as Prop;
      if (!v.contains(p.x, p.y - 10)) continue;
      const d = (p.x - this.hero.x) ** 2 + (p.y - this.hero.y) ** 2;
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }

  private fire(x: number, y: number, tx: number, ty: number, dmg: number, key = 'cone', extra: Record<string, unknown> = {}): void {
    const s = this.shots.get(x, y, key) as Phaser.Physics.Arcade.Image | null;
    if (!s) return;
    s.enableBody(true, x, y, true, true).setTexture(key).setScale(1 / DPR).setDepth(1e6);
    s.setData({ dmg, rocket: false, foeOnly: false, ...extra });
    const sp = key === 'rocket' ? 380 : 560;
    const a = Math.atan2(ty - y, tx - x);
    s.setRotation(a);
    (s.body as Phaser.Physics.Arcade.Body).setCircle(5 * DPR).setVelocity(Math.cos(a) * sp, Math.sin(a) * sp);
    this.time.delayedCall(1300, () => s.active && s.disableBody(true, true));
  }

  private skills(dt: number): void {
    const m = this.mul();
    const tick = (id: string, every: number): boolean => {
      this.cd[id] = (this.cd[id] ?? Math.random() * every) - dt * m.rate;
      if (this.cd[id] > 0) return false;
      this.cd[id] = every;
      return true;
    };
    const hx = this.hero.x;
    const hy = this.hero.y - 22;
    // Шишкострел: в ближайшего видимого врага, а если врагов нет — по ближнему дереву (оно — копилка)
    const lc = this.lvlOf('cone');
    if (lc > 0 && tick('cone', 0.42)) {
      const t: { x: number; y: number } | null = this.nearestVisible() ?? this.nearestProp(260);
      if (t) {
        const n = 1 + (lc >= 3 ? 1 : 0) + (lc >= 5 ? 1 : 0);
        const dmg = 8 * (lc >= 2 ? 1.3 : 1) * (lc >= 4 ? 1.3 : 1) * m.dmg;
        const a = Math.atan2(t.y - 14 - hy, t.x - hx);
        for (let i = 0; i < n; i++) {
          const da = (i - (n - 1) / 2) * 0.16;
          this.fire(hx, hy, hx + Math.cos(a + da) * 100, hy + Math.sin(a + da) * 100, dmg);
        }
      }
    }
    const lr = this.lvlOf('raccoon');
    if (lr > 0 && tick('raccoon', lr >= 2 ? 1.9 : 2.6)) {
      const n = 1 + (lr >= 3 ? 1 : 0) + (lr >= 5 ? 1 : 0);
      const vis = this.foes.getChildren().filter((o) => o.active && this.cameras.main.worldView.contains((o as Foe).x, (o as Foe).y)) as Foe[];
      for (let i = 0; i < n && vis.length; i++) {
        const t = Phaser.Utils.Array.GetRandom(vis);
        this.fire(hx - 12, hy - 8, t.x, t.y - 10, 20 * m.dmg, 'rocket', { rocket: true, r: lr >= 4 ? 80 : 56, foeOnly: true });
      }
    }
    const lf = this.lvlOf('firewall');
    if (lf > 0 && tick('firewall', lf >= 5 ? 3.6 : lf >= 2 ? 4.8 : 6)) {
      const w = lf >= 3 ? 260 : 180;
      const dmg = 26 * (lf >= 4 ? 1.5 : 1) * m.dmg;
      const r = this.add.rectangle(hx, hy, w, 26, 0xff7a2e, 0.7).setDepth(8.5e5);
      const hitSet = new Set<Foe>();
      this.tweens.add({
        targets: r,
        y: hy - 380,
        duration: 1100,
        onUpdate: () => {
          for (const o of this.foes.getChildren()) {
            const f = o as Foe;
            if (!f.active || hitSet.has(f)) continue;
            if (Math.abs(f.x - r.x) < w / 2 && Math.abs(f.y - r.y) < 22) {
              hitSet.add(f);
              this.damageFoe(f, dmg);
            }
          }
        },
        onComplete: () => r.destroy(),
      });
    }
    const li = this.lvlOf('frost');
    if (li > 0 && tick('frost', li >= 3 ? 2.6 : 3.5)) {
      const R = li >= 2 ? 120 : 90;
      const dmg = 12 * (li >= 4 ? 1.5 : 1) * m.dmg;
      const ring = this.add.circle(this.hero.x, this.hero.y, R, 0x9be7ff, 0.35).setDepth(-6e6).setScale(0.2, 0.12);
      this.tweens.add({ targets: ring, scaleX: 1, scaleY: 0.6, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
      for (const o of this.foes.getChildren()) {
        const f = o as Foe;
        if (f.active && this.groundDist(f.x - this.hero.x, f.y - this.hero.y) < R) {
          f.slowT = li >= 5 ? 3 : 2;
          this.damageFoe(f, dmg);
        }
      }
    }
  }

  // ---------- щепки ----------

  private dropChip(x: number, y: number, v: 1 | 2 | 3): void {
    const c = this.chips.get(x, y, `chip${v}`) as Phaser.GameObjects.Image | null;
    if (!c) return;
    c.setActive(true).setVisible(true).setTexture(`chip${v}`).setScale(1 / DPR).setDepth(y - 1).setRotation(Math.random() * 3);
    c.setData('v', v);
  }

  private collect(dt: number): void {
    const R = 110 * (1 + 0.4 * this.lvlOf('vacuum'));
    for (const o of this.chips.getChildren()) {
      const c = o as Phaser.GameObjects.Image;
      if (!c.active) continue;
      const dx = this.hero.x - c.x;
      const dy = this.hero.y - 16 - c.y;
      const d = Math.hypot(dx, dy);
      if (d < R) {
        const sp = 260 + (R - d) * 4;
        c.x += (dx / d) * sp * dt;
        c.y += (dy / d) * sp * dt;
      }
      if (d < 14) {
        c.setActive(false).setVisible(false);
        const v = c.getData('v') as number;
        this.state.xp += v === 3 ? 5 : v;
      } else if (c.y > this.growthY + 20) c.setActive(false).setVisible(false);
    }
    while (this.state.xp >= this.state.need) {
      this.state.xp -= this.state.need;
      this.state.lvl++;
      this.state.need = xpNeed(this.state.lvl);
      this.pending++;
    }
  }

  // ---------- кадр ----------

  update(_time: number, dtMs: number): void {
    const dt = Math.min(0.05, dtMs / 1000) * this.speedK;
    const st = this.state;
    if (st.phase !== 'play') {
      this.hero.setVelocity(0, 0);
      return;
    }
    if (!this.arena) st.t += dt;
    if (this.pending > 0) {
      this.pending--;
      st.phase = 'pick';
      this.physics.pause();
      this.stick = null;
      (this.scene.get('ui') as RunUI).showPick(this.offer());
      return;
    }
    // движение
    const k = this.keys;
    let mx = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0);
    let my = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0);
    if (this.stick) {
      mx = this.stick.px - this.stick.x;
      my = this.stick.py - this.stick.y;
    }
    if (this.botMove) {
      mx = this.botMove.x;
      my = this.botMove.y;
    }
    const len = Math.hypot(mx, my);
    const speed = 165 * (1 + 0.1 * this.lvlOf('paws'));
    if (len > (this.stick ? 6 : 0.01)) {
      this.hero.setVelocity((mx / len) * speed, (my / len) * speed);
      if (Math.abs(mx) > 0.2) this.hero.setFlipX(mx < 0);
      this.walkT += dt * 9;
      this.hero.setTexture(`hero${1 + (Math.floor(this.walkT) % (HERO_FRAMES - 1))}`);
    } else {
      this.hero.setVelocity(0, 0);
      this.hero.setTexture('hero0');
    }
    this.hero.x = Phaser.Math.Clamp(this.hero.x, -CW / 2 + 24, CW / 2 - 24);
    if (this.arena) this.hero.y = Phaser.Math.Clamp(this.hero.y, this.arena.top + 60, this.arena.bottom);
    this.hero.setDepth(this.hero.y > this.growthY - 4 ? 9.5e5 : this.hero.y);
    // бобёр понемногу зализывает раны
    st.hp = Math.min(st.hpMax, st.hp + 0.8 * dt);
    if (this.hurtT > 0) {
      this.hurtT -= dt;
      if (this.hurtT <= 0) this.hero.clearTint();
    }

    // расписание главы
    while (this.plan.length && this.plan[0].at <= st.t) {
      const e = this.plan.shift()!;
      const ui = this.scene.get('ui') as RunUI;
      if (e.kind === 'elite') {
        for (let i = 0; i < e.n; i++) this.spawnFoe(FOES[e.foe], { elite: true });
        ui.toast('Элита! Из неё выпадет награда');
      } else if (e.kind === 'miniboss') {
        const f = this.spawnFoe(FOES.oak, { big: 'mini' });
        if (f) st.boss = { name: this.ch.miniboss.name, hp: f.hpNow, max: f.hpMax };
        ui.toast(`${this.ch.miniboss.name} идёт!`);
      } else if (e.kind === 'boss') {
        const f = this.spawnFoe(FOES.oak, { big: 'boss' });
        if (f) st.boss = { name: this.ch.boss.name, hp: f.hpNow, max: f.hpMax };
        ui.toast(`${this.ch.boss.name}! Последний бой главы`);
      } else if (e.kind === 'wave') {
        ui.warn(e.warn);
        this.time.delayedCall(2000 / this.speedK, () => this.wave(FOES[e.foe], e.n, e.side));
      } else if (e.kind === 'surge') {
        this.surgeUntil = st.t + e.dur;
        ui.toast('Лес пошёл стеной!');
      } else ui.toast(e.text);
    }

    // орда: держим на поле нужное число
    const bossOn = !!this.bigFoe;
    let want = densityAt(this.ch, Math.min(st.t, this.ch.length)) * (st.t < this.surgeUntil ? 1.5 : 1) * (bossOn ? 0.12 : 1);
    want = Math.min(MAX_FOES - 4, want);
    const alive = this.foes.countActive(true);
    this.spawnAcc += dt * Math.max(2, (want - alive) * 1.5);
    while (this.spawnAcc >= 1 && this.foes.countActive(true) < want) {
      this.spawnAcc -= 1;
      this.spawnFoe(this.pickFoe(st.t));
    }
    if (this.spawnAcc > 3) this.spawnAcc = 3;
    st.foes = alive;

    // враги
    const v = this.cameras.main.worldView;
    this.ringG.clear();
    for (const o of this.foes.getChildren()) {
      const f = o as Foe;
      if (!f.active) continue;
      f.t += dt;
      if (f.hitT > 0) {
        f.hitT -= dt;
        if (f.hitT <= 0) {
          f.setTintMode(Phaser.TintModes.MULTIPLY).clearTint();
          if (f.elite) f.setTint(0xffe08a);
        }
      }
      const dx = this.hero.x - f.x;
      const dy = this.hero.y - f.y;
      const d = Math.hypot(dx, dy) || 1;
      let sp = f.big ? 26 : f.def.speed;
      if (f.slowT > 0) {
        f.slowT -= dt;
        sp *= 0.55;
      }
      let vx = (dx / d) * sp;
      let vy = (dy / d) * sp;
      if (f.def.move === 'keep' && !f.big) {
        if (d < 170) {
          vx = -vx * 0.6;
          vy = -vy * 0.6;
        } else if (d < 240) {
          vx = (-dy / d) * sp * 0.5;
          vy = (dx / d) * sp * 0.5;
        }
      }
      if (f.def.move === 'dash' && !f.big) {
        f.dashT -= dt;
        if (f.dashT < -2.6) f.dashT = 0.45;
        if (f.dashT > 0) {
          vx *= 3.2;
          vy *= 3.2;
        }
      }
      f.setVelocity(vx, vy);
      f.setFlipX(dx < 0);
      f.setDepth(f.y);
      if (f.elite || f.big) {
        const R = f.big ? 70 : 30;
        this.ringG.lineStyle(4, 0xff3b30, 0.9).strokeEllipse(f.x, f.y, R * 2, R * 1.2);
        this.ringG.fillStyle(0xff3b30, 0.18).fillEllipse(f.x, f.y, R * 2, R * 1.2);
      }
      // касание
      if (this.groundDist(dx, dy) < (f.big ? 50 : 22)) this.hurt(f.big ? 20 : f.def.touch);
      // бросок шишки
      const shot = f.def.shot;
      if (shot && !f.big && v.contains(f.x, f.y) && f.t > shot.every) {
        f.t = 0;
        this.throwAt(f.x, f.y - 30, this.hero.x, this.hero.y, shot.radius, shot.flight, shot.dmg);
      }
      // большие: удар по площади вокруг себя и залп
      if (f.big && f.t > (f.big === 'boss' ? 3.6 : 3.2)) {
        f.t = 0;
        this.addMark(f.x, f.y, f.big === 'boss' ? 130 : 95, 1.0, f.big === 'boss' ? 30 : 22);
        if (f.big === 'boss') for (let i = 0; i < 4; i++) this.throwAt(f.x, f.y - 60, this.hero.x + Phaser.Math.Between(-90, 90), this.hero.y + Phaser.Math.Between(-60, 60), 36, 1.2, 16);
      }
      if (f === this.bigFoe && st.boss) st.boss.hp = Math.max(0, f.hpNow);
      // ушедшие далеко — возвращаются в орду с другой стороны
      if (!f.big && (f.y > this.growthY + 30 || f.y < v.top - 700 || f.y > v.bottom + 500)) {
        f.disableBody(true, true);
      }
    }

    this.skills(dt);
    this.collect(dt);
    this.updateMarks(dt);

    // Поросль: ползёт вверх; отстала — догоняет; на боссе стоит
    if (!bossOn) this.growthY -= this.ch.growth.speed * dt;
    if (!this.arena && this.growthY - this.hero.y > this.ch.growth.maxGap) this.growthY = this.hero.y + this.ch.growth.maxGap;
    st.gap = Math.max(0, Math.round(this.growthY - this.hero.y));
    if (this.hero.y > this.growthY - 6) this.hurt(this.ch.growth.dps * 0.35);
    this.drawGrowth();

    // лес: досаживаем сверху, съеденное Порослью убираем
    this.fillProps(v.top - 500);
    for (const o of this.props.getChildren().slice()) {
      const p = o as Prop;
      if (p.y > this.growthY + 10 || p.y > v.bottom + 400) p.destroy();
    }
    this.drawWalls(v);
    const cam = this.cameras.main;
    if (!this.arena) this.camY += (this.hero.y - (cam.height / cam.zoom) * 0.1 - this.camY) * Math.min(1, dt * 4);
    cam.centerOn(0, this.camY);
    this.ground.tilePositionX = cam.scrollX;
    this.ground.tilePositionY = cam.scrollY;
    this.drawStick();
  }

  private throwAt(x0: number, y0: number, x1: number, y1: number, r: number, flight: number, dmg: number): void {
    this.addMark(x1, y1, r, flight, dmg);
    const s = this.add.image(x0, y0, 'foeShot').setScale(1 / DPR).setDepth(1e6);
    this.tweens.add({ targets: s, x: x1, duration: flight * 1000, onComplete: () => s.destroy() });
    this.tweens.add({ targets: s, y: { from: y0, to: y1 }, duration: flight * 1000, ease: (k: number) => k - Math.sin(k * Math.PI) * 0.9 });
  }

  private drawGrowth(): void {
    const g = this.growthG;
    const v = this.cameras.main.worldView;
    g.clear();
    if (this.growthY > v.bottom + 40) return;
    const t = this.state.t;
    g.fillStyle(0x5b2a78, 1);
    g.beginPath();
    g.moveTo(-CW, v.bottom + 50);
    for (let x = -CW; x <= CW; x += 16) g.lineTo(x, this.growthY + Math.sin(x * 0.05 + t * 2.2) * 8 + Math.sin(x * 0.13 - t * 3.1) * 4);
    g.lineTo(CW, v.bottom + 50);
    g.closePath();
    g.fillPath();
    g.lineStyle(10, 0xa46ad6, 1);
    g.beginPath();
    for (let x = -CW; x <= CW; x += 16) {
      const y = this.growthY + Math.sin(x * 0.05 + t * 2.2) * 8 + Math.sin(x * 0.13 - t * 3.1) * 4 + 4;
      if (x === -CW) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.strokePath();
    g.fillStyle(0xff5aa8, 1);
    for (let i = 0; i < 6; i++) {
      const x = -CW / 2 + 60 + i * 80;
      const blink = Math.sin(t * 1.7 + i * 2.3) > 0.93 ? 0.2 : 1;
      g.fillEllipse(x, this.growthY + 34 + (i % 2) * 18, 8, 10 * blink);
    }
  }

  private drawWalls(v: Phaser.Geom.Rectangle): void {
    const g = this.walls;
    g.clear();
    g.fillStyle(0x2e5a2b, 1);
    g.fillRect(v.left - 10, v.top - 10, -CW / 2 - (v.left - 10), v.height + 20);
    g.fillRect(CW / 2, v.top - 10, v.right + 10 - CW / 2, v.height + 20);
    g.fillStyle(0x3d7a35, 1);
    g.fillRect(-CW / 2 - 6, v.top - 10, 10, v.height + 20);
    g.fillRect(CW / 2 - 4, v.top - 10, 10, v.height + 20);
  }

  private drawStick(): void {
    const g = this.stickG;
    g.clear();
    if (!this.stick) return;
    const s = this.stick;
    const z = DPR;
    const dx = s.px - s.x;
    const dy = s.py - s.y;
    const d = Math.min(40, Math.hypot(dx, dy));
    const a = Math.atan2(dy, dx);
    // объекты без прокрутки камера тоже увеличивает вокруг центра: переводим CSS-координаты пальца в их систему
    const cam = this.cameras.main;
    const zz = z * VIEW;
    const bx = s.x / VIEW + (cam.width / 2) * (1 - 1 / zz);
    const by = s.y / VIEW + (cam.height / 2) * (1 - 1 / zz);
    g.lineStyle(3 / VIEW, 0xffffff, 0.5).strokeCircle(bx, by, 42 / VIEW);
    g.fillStyle(0xffffff, 0.85).fillCircle(bx + (Math.cos(a) * d) / VIEW, by + (Math.sin(a) * d) / VIEW, 18 / VIEW);
  }
}
