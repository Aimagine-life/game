// Запекание нашего процедурного арта в текстуры Phaser: бобёр (кадры ходьбы), деревья, враги, боссы.
// Рисунки — те же функции, что в старом движке; один раз при старте, в пикселях устройства.
import type Phaser from 'phaser';
import { SpriteBank } from '../render/sprites';
import { drawAlly, drawHero, drawStump } from '../render/characters';
import { drawPerkIcon, drawWeaponIcon } from '../render/icons';
import type { WeaponId } from '../arsenal';
import type { Ally } from '../entities/allies';
import type { PerkId } from '../entities/perks';
import { createHero } from '../entities/hero';
import { LEVELS } from '../levels';
import { BIOMES } from '../content/biomes';
import { K_BOOMER, K_SHOOTER, K_SLAMMER, K_SPAWNER, type Tree } from '../entities/trees';
import type { Stump } from '../entities/enemies';

export const DPR = Math.min(2, window.devicePixelRatio || 1);
/** во сколько раз запекаем относительно мировых единиц: чётко при увеличении до 1.6 */
export const BAKE = 1.6 * DPR;

/** Якорь спрайта-дерева (основание ствола) в долях кадра SpriteBank. */
export const TREE_ORIGIN = { x: 56 / 112, y: 116 / 136 };
export const HERO_FRAMES = 6;
/** во сколько раз мир мельче CSS-пикселей на экране: видно весь коридор и лес по краям */
export const VIEW = 0.62;

export interface ArtKeys {
  trees: string[];
  enemy: Record<'shooter' | 'slammer' | 'spawner' | 'boomer', string>;
  runner: string;
  boss: string;
}

export function bakeArt(scene: Phaser.Scene, biome = 0): ArtKeys {
  const bank = new SpriteBank();
  bank.ensure(BAKE / DPR, DPR);
  const add = (key: string, c: HTMLCanvasElement): string => {
    if (!scene.textures.exists(key)) scene.textures.addCanvas(key, c);
    return key;
  };
  // деревья — только виды этого биома (в лесу нет грибов и кактусов)
  const trees: string[] = [];
  const kinds = new Set<number>();
  for (const w of BIOMES[biome].zoneSpecies) w.forEach((x, i) => x > 0 && kinds.add(i));
  for (const i of BIOMES[biome].decoSpecies) kinds.add(i);
  for (const i of kinds) bank.trees[i]?.slice(0, 2).forEach((sp, j) => trees.push(add(`tree${i}_${j}`, sp.c)));
  const enemy = {
    shooter: add('e_shooter', bank.enemy[K_SHOOTER][biome].c),
    slammer: add('e_slammer', bank.enemy[K_SLAMMER][biome].c),
    spawner: add('e_spawner', bank.enemy[K_SPAWNER][biome].c),
    boomer: add('e_boomer', bank.enemy[K_BOOMER]?.[biome]?.c ?? bank.enemy[K_SHOOTER][biome].c),
  };
  const bs = bank.boss[biome];
  const boss = add('boss', bs.c);
  scene.registry.set('bossAnchor', { x: bs.ax / bs.w, y: bs.ay / bs.h });

  // пень-бегун: наш рисунок из старого движка
  const rc = document.createElement('canvas');
  const RW = 70;
  const RH = 80;
  rc.width = RW * BAKE;
  rc.height = RH * BAKE;
  const st = { face: 1, variant: biome, walk: 0, hitT: 0, state: 0, dieT: 0, scale: 1 } as unknown as Stump & Tree;
  drawStump(rc.getContext('2d')!, st, RW / 2, RH - 14, 1, BAKE);
  const runner = add('runner', rc);
  add('bill', bank.bill.c);

  // оружие забега — рисунки из мастерской; значки тех же предметов — на карточках выбора
  const icon = (key: string, size: number, draw: (c: CanvasRenderingContext2D, cx: number, cy: number) => void): void => {
    const c = document.createElement('canvas');
    c.width = c.height = Math.ceil(size * BAKE);
    const x = c.getContext('2d')!;
    x.lineCap = 'round';
    x.lineJoin = 'round';
    draw(x, size / 2, size / 2);
    add(key, c);
  };
  for (const id of ['cone', 'slipper', 'goose', 'resin', 'disco', 'icicle', 'zeus', 'saw'] as WeaponId[]) {
    icon(`ic_${id}`, 64, (c, cx, cy) => drawWeaponIcon(c, id, 0, cx, cy, 56, BAKE, 0));
  }
  for (const id of ['slipper', 'goose', 'resin', 'disco', 'icicle'] as WeaponId[]) {
    icon(`w_${id}`, 44, (c, cx, cy) => drawWeaponIcon(c, id, 0, cx, cy, 40, BAKE, 0));
  }
  // пила-диск: круг с зубьями
  icon('w_sawblade', 40, (c, cx, cy) => {
    c.setTransform(BAKE, 0, 0, BAKE, cx * BAKE, cy * BAKE);
    c.beginPath();
    for (let i = 0; i < 12; i++) {
      const a0 = (i / 12) * Math.PI * 2;
      c.lineTo(Math.cos(a0) * 13, Math.sin(a0) * 13);
      c.lineTo(Math.cos(a0 + 0.2) * 18, Math.sin(a0 + 0.2) * 18);
    }
    c.closePath();
    c.fillStyle = '#d7dde4';
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = '#3b2a1a';
    c.stroke();
    c.beginPath();
    c.arc(0, 0, 5, 0, Math.PI * 2);
    c.fillStyle = '#e8463a';
    c.fill();
    c.stroke();
  });
  // енот с базукой — наш союзник из старого движка
  const ally = { u: 0, v: 0, level: 1, cd: 0, target: null, face: 1, aimX: 1, aimY: -0.2, recoil: 0, flashT: 0, walk: 0, moving: false, spawnT: 1 } as Ally;
  icon('raccoon', 64, (c, cx, cy) => drawAlly(c, ally, cx, cy + 22, 1, BAKE, 0));
  icon('ic_raccoon', 64, (c, cx, cy) => drawAlly(c, ally, cx, cy + 22, 1, BAKE, 0));
  // бонусы: значки перков из старого движка; магнит — свой
  const PERK: Record<string, PerkId> = { rate: 'rapid', might: 'heavy', paws: 'paws', hide: 'hide' };
  for (const [id, perk] of Object.entries(PERK)) icon(`ic_${id}`, 64, (c, cx, cy) => drawPerkIcon(c, perk, cx, cy, 52, BAKE, 0));
  icon('ic_magnet', 64, (c, cx, cy) => {
    c.setTransform(BAKE, 0, 0, BAKE, cx * BAKE, cy * BAKE);
    c.rotate(-0.5);
    c.lineWidth = 12;
    c.strokeStyle = '#3b2a1a';
    c.beginPath();
    c.arc(0, -2, 15, Math.PI, 0);
    c.lineTo(15, 14);
    c.moveTo(-15, -2);
    c.lineTo(-15, 14);
    c.stroke();
    c.lineWidth = 8;
    c.strokeStyle = '#e8463a';
    c.beginPath();
    c.arc(0, -2, 15, Math.PI, 0);
    c.lineTo(15, 8);
    c.moveTo(-15, -2);
    c.lineTo(-15, 8);
    c.stroke();
    c.strokeStyle = '#eef2f6';
    c.beginPath();
    c.moveTo(15, 9);
    c.lineTo(15, 14);
    c.moveTo(-15, 9);
    c.lineTo(-15, 14);
    c.stroke();
  });

  // бобёр: кадры ходьбы
  const HW = 90;
  const HH = 110;
  const hero = createHero(LEVELS.demo, 'cone', 0);
  hero.aimX = 1;
  hero.aimY = -0.3;
  for (let f = 0; f < HERO_FRAMES; f++) {
    const c = document.createElement('canvas');
    c.width = HW * BAKE;
    c.height = HH * BAKE;
    hero.moving = f > 0;
    hero.walk = ((f - 1) / (HERO_FRAMES - 1)) * Math.PI * 2;
    drawHero(c.getContext('2d')!, hero, HW / 2, HH - 20, 1, BAKE, 0);
    add(`hero${f}`, c);
  }
  scene.registry.set('heroAnchor', { x: 0.5, y: (HH - 20) / HH });

  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  // щепки опыта трёх размеров: светлое дерево на зелёной траве (контраст), тёмный контур, блик и тень.
  // Мелкая — светлая древесина, средняя — голубая, крупная — золотая.
  const chip = (key: string, w: number, h: number, fill: number, edge: number): void => {
    g.clear();
    const o = 2 * DPR;
    g.fillStyle(0x000000, 0.22).fillEllipse(w / 2, h - 2 * DPR, w * 0.9, 5 * DPR);
    g.fillStyle(0x3b2a1a).fillRoundedRect(o * 0.2, 0, w - o * 0.4, h - 3 * DPR, 3 * DPR);
    g.fillStyle(edge).fillRoundedRect(o * 0.2 + o * 0.6, o * 0.6, w - o * 0.4 - o * 1.2, h - 3 * DPR - o * 1.2, 2.5 * DPR);
    g.fillStyle(fill).fillRoundedRect(o * 0.2 + o * 0.6, o * 0.6, w - o * 0.4 - o * 1.2, (h - 3 * DPR - o * 1.2) * 0.62, 2.5 * DPR);
    g.fillStyle(0xffffff, 0.75).fillRoundedRect(w * 0.22, o * 1.1, w * 0.38, 1.6 * DPR, 1 * DPR);
    g.generateTexture(key, w, h);
  };
  chip('chip1', 20 * DPR, 15 * DPR, 0xffe2a8, 0xe0a24e);
  chip('chip2', 24 * DPR, 18 * DPR, 0x9fdcff, 0x3f8fe0);
  chip('chip3', 30 * DPR, 22 * DPR, 0xfff09a, 0xf0b020);
  // шишка-пуля
  g.clear();
  g.fillStyle(0x3b2a1a).fillEllipse(7 * DPR, 5 * DPR, 14 * DPR, 10 * DPR);
  g.fillStyle(0xb5703a).fillEllipse(7 * DPR, 5 * DPR, 10 * DPR, 7 * DPR);
  g.generateTexture('cone', 14 * DPR, 10 * DPR);
  // ракета енота
  g.clear();
  g.fillStyle(0x3b2a1a).fillRoundedRect(0, 0, 18 * DPR, 8 * DPR, 3 * DPR);
  g.fillStyle(0xe8463a).fillRoundedRect(1.5 * DPR, 1.5 * DPR, 15 * DPR, 5 * DPR, 2 * DPR);
  g.generateTexture('rocket', 18 * DPR, 8 * DPR);
  // шишка врага
  g.clear();
  g.fillStyle(0x3b2a1a).fillCircle(8 * DPR, 8 * DPR, 8 * DPR);
  g.fillStyle(0x8a5a2c).fillCircle(8 * DPR, 8 * DPR, 6 * DPR);
  g.generateTexture('foeShot', 16 * DPR, 16 * DPR);
  // трава
  g.clear();
  g.fillStyle(0x7cc25a).fillRect(0, 0, 256, 256);
  g.fillStyle(0x6db04d);
  for (let i = 0; i < 26; i++) g.fillCircle((i * 97) % 256, (i * 151) % 256, 4 + (i % 4) * 2);
  g.fillStyle(0x8ed06a);
  for (let i = 0; i < 20; i++) g.fillCircle((i * 61 + 30) % 256, (i * 37 + 90) % 256, 2 + (i % 3));
  g.generateTexture('grass', 256, 256);
  g.destroy();
  return { trees, enemy, runner, boss };
}
