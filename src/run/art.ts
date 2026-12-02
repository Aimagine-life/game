// Запекание нашего процедурного арта в текстуры Phaser: бобёр (кадры ходьбы), деревья, враги, боссы.
// Рисунки — те же функции, что в старом движке; один раз при старте, в пикселях устройства.
import type Phaser from 'phaser';
import { SpriteBank } from '../render/sprites';
import { drawHero, drawStump } from '../render/characters';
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
  // щепки опыта трёх размеров
  const chip = (key: string, w: number, h: number, fill: number): void => {
    g.clear();
    g.fillStyle(0x3b2a1a).fillRoundedRect(0, 0, w, h, 3);
    g.fillStyle(fill).fillRoundedRect(1.5, 1.5, w - 3, h - 3, 2);
    g.fillStyle(0xffffff, 0.45).fillRect(3, 2.5, w - 7, 1.5);
    g.generateTexture(key, w, h);
  };
  chip('chip1', 16 * DPR, 11 * DPR, 0x8ee06a);
  chip('chip2', 20 * DPR, 14 * DPR, 0x5ab8ff);
  chip('chip3', 26 * DPR, 18 * DPR, 0xffc93a);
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
