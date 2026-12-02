// Прототип «орды» на Phaser 4: проверка, тянет ли телефон сотни врагов, и как ощущается новое ядро боя.
// Арт — наш же: деревья, враги и бобёр запекаются из процедурных рисунков в текстуры один раз при старте.
// Параметры адреса: ?n=200 — сколько врагов держать на поле, ?phys=0 — без расталкивания врагов друг о друга.
import Phaser from 'phaser';
import { SpriteBank } from '../render/sprites';
import { drawHero } from '../render/characters';
import { createHero } from '../entities/hero';
import { LEVELS } from '../levels';
import { BIOMES } from '../content/biomes';
import { K_BOOMER, K_SHOOTER, K_SLAMMER, K_SPAWNER } from '../entities/trees';

const params = new URLSearchParams(location.search);
const N = Number(params.get('n') ?? 200);
const PHYS = params.get('phys') !== '0';
const DPR = Math.min(2, window.devicePixelRatio || 1);
/** во сколько раз запекаем рисунки относительно мировых единиц (чётко на экране с dpr до 2) */
const BAKE = 1.6 * DPR;

/** Запечь наш процедурный арт в текстуры Phaser. */
function bakeArt(scene: Phaser.Scene): { trees: string[]; enemies: string[] } {
  const bank = new SpriteBank();
  bank.ensure(BAKE / DPR, DPR);
  const trees: string[] = [];
  bank.trees.forEach((vs, i) => vs.slice(0, 2).forEach((sp, j) => {
    const key = `tree${i}_${j}`;
    scene.textures.addCanvas(key, sp.c);
    trees.push(key);
  }));
  const enemies: string[] = [];
  for (const kind of [K_SHOOTER, K_SLAMMER, K_SPAWNER, K_BOOMER]) {
    const sp = bank.enemy[kind]?.[0];
    if (!sp) continue;
    const key = `enemy${kind}`;
    scene.textures.addCanvas(key, sp.c);
    enemies.push(key);
  }
  // бобёр: один кадр, рисуется нашей функцией в отдельный холст
  const c = document.createElement('canvas');
  const W = 90;
  const H = 110;
  c.width = W * BAKE;
  c.height = H * BAKE;
  const ctx = c.getContext('2d')!;
  const hero = createHero(LEVELS.demo, 'cone', 0);
  hero.aimX = 1;
  hero.aimY = -0.4;
  drawHero(ctx, hero, W / 2, H - 20, 1, BAKE, 0);
  scene.textures.addCanvas('hero', c);
  // щепка опыта и пуля — простые фигуры
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(0x3b2a1a).fillRoundedRect(0, 0, 14, 10, 3);
  g.fillStyle(0x7ee05a).fillRoundedRect(2, 2, 10, 6, 2);
  g.generateTexture('chip', 14, 10);
  g.clear();
  g.fillStyle(0x3b2a1a).fillCircle(6, 6, 6);
  g.fillStyle(0xffd23f).fillCircle(6, 6, 4);
  g.generateTexture('bullet', 12, 12);
  g.destroy();
  // трава под ногами
  const t = scene.make.graphics({ x: 0, y: 0 }, false);
  t.fillStyle(BIOMES[0] ? 0x7cc25a : 0x7cc25a).fillRect(0, 0, 128, 128);
  t.fillStyle(0x6fb44f);
  for (let i = 0; i < 18; i++) t.fillCircle((i * 53) % 128, (i * 97) % 128, 3 + (i % 3));
  t.generateTexture('grass', 128, 128);
  t.destroy();
  return { trees, enemies };
}

interface Foe extends Phaser.Physics.Arcade.Sprite {
  hp: number;
  speed: number;
}

class Horde extends Phaser.Scene {
  private hero!: Phaser.GameObjects.Image;
  private foes!: Phaser.Physics.Arcade.Group;
  private bullets!: Phaser.Physics.Arcade.Group;
  private chips!: Phaser.GameObjects.Group;
  private props!: Phaser.GameObjects.Group;
  private ground!: Phaser.GameObjects.TileSprite;
  private hud!: HTMLDivElement;
  private art!: { trees: string[]; enemies: string[] };
  private move = new Phaser.Math.Vector2();
  private drag: { x: number; y: number } | null = null;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private cd = 0;
  private kills = 0;
  private xp = 0;
  private lvl = 1;
  private need = 5;
  private fpsLog: number[] = [];
  private logT = 0;
  private t0 = 0;

  constructor() {
    super('horde');
  }

  create(): void {
    this.art = bakeArt(this);
    const W = this.scale.width;
    const H = this.scale.height;
    // холст в пикселях устройства, камера увеличивает мир на dpr: координаты мира — CSS-пиксели, картинка чёткая
    this.cameras.main.setZoom(DPR);
    this.ground = this.add.tileSprite(W / 2, H / 2, W * 2, H * 2, 'grass').setScrollFactor(0).setDepth(-1e6);
    this.hero = this.add.image(0, 0, 'hero').setOrigin(0.5, (110 - 20) / 110).setScale(1 / BAKE * 1.15);
    this.cameras.main.startFollow(this.hero, true, 1, 1);
    this.foes = this.physics.add.group({ maxSize: N });
    this.bullets = this.physics.add.group({ maxSize: 80, defaultKey: 'bullet' });
    this.chips = this.add.group({ maxSize: 400, defaultKey: 'chip' });
    this.props = this.add.group();
    // неподвижные деревья вокруг — препятствия и декор, как наш лес
    for (let i = 0; i < 60; i++) this.spawnProp(Phaser.Math.Between(-W / DPR, W / DPR), Phaser.Math.Between((-H * 1.5) / DPR, H / DPR));
    for (let i = 0; i < N; i++) this.spawnFoe(true);
    if (PHYS) this.physics.add.collider(this.foes, this.foes);
    this.physics.add.overlap(this.bullets, this.foes, (b, f) => this.hit(b as Phaser.Physics.Arcade.Image, f as Foe));
    this.hud = document.createElement('div');
    this.hud.style.cssText = 'position:fixed;left:8px;top:8px;color:#fff;font:700 15px sans-serif;text-shadow:0 0 3px #000,0 0 3px #000;pointer-events:none;z-index:9';
    document.body.appendChild(this.hud);
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as Record<string, Phaser.Input.Keyboard.Key>;
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => (this.drag = { x: p.x, y: p.y }));
    this.input.on('pointerup', () => (this.drag = null));
    this.t0 = this.time.now;
  }

  private spawnProp(x: number, y: number): void {
    const key = Phaser.Utils.Array.GetRandom(this.art.trees);
    const s = this.add.image(x, y, key).setOrigin(0.5, 116 / 136).setScale(1 / BAKE);
    s.setDepth(y);
    this.props.add(s);
  }

  /** Враг появляется за краем экрана: сверху и с боков (иногда снизу), как орда у референса. */
  private spawnFoe(first = false): void {
    const cam = this.cameras.main;
    const v = cam.worldView;
    const side = Phaser.Math.Between(0, 9);
    let x: number;
    let y: number;
    if (first) {
      x = Phaser.Math.Between(v.left - 200, v.right + 200);
      y = Phaser.Math.Between(v.top - 600, v.top - 40);
    } else if (side < 5) {
      x = Phaser.Math.Between(v.left, v.right);
      y = v.top - 60;
    } else if (side < 9) {
      x = side % 2 ? v.left - 60 : v.right + 60;
      y = Phaser.Math.Between(v.top, v.bottom);
    } else {
      x = Phaser.Math.Between(v.left, v.right);
      y = v.bottom + 80;
    }
    const key = Phaser.Utils.Array.GetRandom(this.art.enemies.length ? this.art.enemies : this.art.trees);
    let f = this.foes.getFirstDead(false) as Foe | null;
    if (!f) f = this.foes.create(x, y, key) as Foe;
    else f.enableBody(true, x, y, true, true).setTexture(key);
    f.setOrigin(0.5, 116 / 136).setScale((1 / BAKE) * 0.62);
    (f.body as Phaser.Physics.Arcade.Body).setCircle(22 * BAKE, 34 * BAKE, 70 * BAKE);
    f.hp = 3 + this.lvl;
    f.speed = Phaser.Math.Between(38, 70);
  }

  private hit(b: Phaser.Physics.Arcade.Image, f: Foe): void {
    if (!b.active || !f.active) return;
    b.disableBody(true, true);
    f.hp -= 1;
    f.setTint(0xff9a8a);
    this.time.delayedCall(50, () => f.clearTint());
    if (f.hp > 0) return;
    this.kills++;
    const c = this.chips.get(f.x, f.y - 10) as Phaser.GameObjects.Image | null;
    if (c) c.setActive(true).setVisible(true).setDepth(f.y);
    f.disableBody(true, true);
    this.spawnFoe();
  }

  /** Ближайший живой враг, видимый на экране (то же правило «стреляем только по видимому»). */
  private target(): Foe | null {
    const v = this.cameras.main.worldView;
    let best: Foe | null = null;
    let bd = Infinity;
    for (const o of this.foes.getChildren()) {
      const f = o as Foe;
      if (!f.active || !v.contains(f.x, f.y - 20)) continue;
      const d = Phaser.Math.Distance.Squared(f.x, f.y, this.hero.x, this.hero.y);
      if (d < bd) {
        bd = d;
        best = f;
      }
    }
    return best;
  }

  update(time: number, dtMs: number): void {
    const dt = Math.min(0.05, dtMs / 1000);
    const k = this.keys;
    this.move.set((k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0), (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0));
    const p = this.input.activePointer;
    if (this.drag && p.isDown) this.move.set(p.x - this.drag.x, p.y - this.drag.y);
    if (this.move.lengthSq() > 16 || (this.move.lengthSq() > 0 && !this.drag)) this.move.normalize();
    else this.move.set(0, 0);
    this.hero.x += this.move.x * 170 * dt;
    this.hero.y += this.move.y * 170 * dt;
    this.hero.setDepth(this.hero.y);
    this.ground.tilePositionX = this.cameras.main.scrollX;
    this.ground.tilePositionY = this.cameras.main.scrollY;

    // враги идут на бобра; ушедшие далеко за экран возвращаются к краю
    const v = this.cameras.main.worldView;
    for (const o of this.foes.getChildren()) {
      const f = o as Foe;
      if (!f.active) continue;
      const a = Math.atan2(this.hero.y - f.y, this.hero.x - f.x);
      f.setVelocity(Math.cos(a) * f.speed, Math.sin(a) * f.speed);
      f.setFlipX(Math.cos(a) < 0);
      f.setDepth(f.y);
      if (f.y > v.bottom + 400 || f.y < v.top - 900 || f.x < v.left - 500 || f.x > v.right + 500) {
        f.disableBody(true, true);
        this.spawnFoe();
      }
    }
    // стрельба: очередь по ближайшему видимому
    this.cd -= dt;
    if (this.cd <= 0) {
      const t = this.target();
      if (t) {
        this.cd = Math.max(0.05, 0.22 - this.lvl * 0.01);
        const b = this.bullets.get(this.hero.x + 10, this.hero.y - 30) as Phaser.Physics.Arcade.Image | null;
        if (b) {
          b.enableBody(true, this.hero.x + 10, this.hero.y - 30, true, true).setDepth(1e8);
          this.physics.moveTo(b, t.x, t.y - 20, 620);
          this.time.delayedCall(900, () => b.active && b.disableBody(true, true));
        }
      }
    }
    // щепки: магнит к бобру, подобрал — опыт
    for (const o of this.chips.getChildren()) {
      const c = o as Phaser.GameObjects.Image;
      if (!c.active) continue;
      const d = Phaser.Math.Distance.Between(c.x, c.y, this.hero.x, this.hero.y - 20);
      if (d < 140) {
        c.x += ((this.hero.x - c.x) / d) * 420 * dt;
        c.y += ((this.hero.y - 20 - c.y) / d) * 420 * dt;
      }
      if (d < 18) {
        c.setActive(false).setVisible(false);
        this.xp++;
        if (this.xp >= this.need) {
          this.xp = 0;
          this.lvl++;
          this.need = Math.round(this.need * 1.25 + 2);
        }
      }
    }
    // деревья-декор: держим вокруг экрана
    for (const o of this.props.getChildren()) {
      const s = o as Phaser.GameObjects.Image;
      if (s.y > v.bottom + 300) {
        s.setPosition(Phaser.Math.Between(v.left - 100, v.right + 100), v.top - Phaser.Math.Between(40, 400));
        s.setDepth(s.y);
      }
    }

    const fps = this.game.loop.actualFps;
    this.fpsLog.push(fps);
    this.logT += dt;
    const alive = this.foes.countActive(true);
    this.hud.textContent = (`FPS ${fps.toFixed(0)}   врагов ${alive}   убито ${this.kills}   ур. ${this.lvl}`);
    if (this.logT > 3) {
      this.logT = 0;
      const arr = this.fpsLog.splice(0);
      const avg = arr.reduce((a, x) => a + x, 0) / arr.length;
      const min = Math.min(...arr);
      console.log(`[LP] horde fps avg=${avg.toFixed(1)} min=${min.toFixed(1)} foes=${alive} kills=${this.kills} t=${((time - this.t0) / 1000).toFixed(0)}`);
    }
  }
}

new Phaser.Game({
  type: Phaser.WEBGL,
  parent: document.body,
  backgroundColor: '#5a9a44',
  scale: { mode: Phaser.Scale.NONE, width: Math.round(window.innerWidth * DPR), height: Math.round(window.innerHeight * DPR), zoom: 1 / DPR },
  physics: { default: 'arcade', arcade: { debug: false } },
  render: { antialias: true, roundPixels: false },
  scene: [Horde],
});
