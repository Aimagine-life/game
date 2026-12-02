// Интерфейс забега отдельной сценой поверх боя: шкала опыта, таймер, здоровье, полоса босса, подсказки,
// окно выбора 1 из 3 и итог. Раскладка окон — rexUI (сайзеры сами считают размеры: элементы не налезают
// друг на друга, длинный текст переносится внутри карточки).
import Phaser from 'phaser';
import UIPlugin from 'phaser4-rex-plugins/templates/ui/ui-plugin.js';
import { DPR, VIEW } from './art';
import { SKILLS, type SkillDef } from './data';
import type { RunScene } from './scene';

const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';
const INK = '#3b2a1a';

const style = (size: number, color = '#ffffff', stroke = true, wrap = 0): Phaser.Types.GameObjects.Text.TextStyle => ({
  fontFamily: FONT,
  fontSize: `${size}px`,
  fontStyle: 'bold',
  color,
  stroke: stroke ? INK : undefined,
  strokeThickness: stroke ? Math.max(3, size * 0.18) : 0,
  resolution: DPR,
  wordWrap: wrap ? { width: wrap, useAdvancedWrap: true } : undefined,
});

export class RunUI extends Phaser.Scene {
  declare rexUI: UIPlugin;
  private run!: RunScene;
  private W = 0;
  private H = 0;
  private xpBar!: Phaser.GameObjects.Graphics;
  private timeT!: Phaser.GameObjects.Text;
  private lvlT!: Phaser.GameObjects.Text;
  private infoT!: Phaser.GameObjects.Text;
  private bossT!: Phaser.GameObjects.Text;
  private hpG!: Phaser.GameObjects.Graphics;
  private modal: Phaser.GameObjects.GameObject[] = [];
  private cards: (() => void)[] = [];
  private fps: number[] = [];

  constructor() {
    super('ui');
  }

  create(): void {
    this.W = this.scale.width / DPR;
    this.H = this.scale.height / DPR;
    const cam = this.cameras.main;
    cam.setZoom(DPR);
    cam.centerOn(this.W / 2, this.H / 2);
    this.xpBar = this.add.graphics();
    this.hpG = this.add.graphics();
    this.timeT = this.add.text(this.W / 2, 30, '0:00', style(24)).setOrigin(0.5);
    this.lvlT = this.add.text(12, 30, '', style(16)).setOrigin(0, 0.5);
    this.infoT = this.add.text(this.W - 12, 30, '', style(13)).setOrigin(1, 0.5);
    this.bossT = this.add.text(this.W / 2, 62, '', style(15, '#ffdcd6')).setOrigin(0.5);
  }

  bind(run: RunScene): void {
    this.run = run;
    this.closeModal();
  }

  update(): void {
    if (!this.run?.state) return;
    const s = this.run.state;
    const W = this.W;
    // шкала опыта во всю ширину сверху
    const g = this.xpBar;
    g.clear();
    g.fillStyle(0x1e160e, 0.85).fillRoundedRect(8, 8, W - 16, 10, 5);
    g.fillStyle(0x7ee05a, 1).fillRoundedRect(8, 8, Math.max(10, (W - 16) * (s.xp / s.need)), 10, 5);
    const m = Math.floor(s.t / 60);
    const sec = Math.floor(s.t % 60);
    this.timeT.setText(`${m}:${String(sec).padStart(2, '0')}`);
    this.lvlT.setText(`ур. ${s.lvl}`);
    this.fps.push(this.game.loop.actualFps);
    if (this.fps.length > 30) this.fps.shift();
    const fps = this.fps.reduce((a, x) => a + x, 0) / this.fps.length;
    this.infoT.setText(`💵 ${s.money}   ${s.kills} 🪵   ${fps.toFixed(0)} к/с`);
    // здоровье — над бобром
    const h = this.hpG;
    h.clear();
    const cam = this.run.cameras.main;
    const hx = (this.run.hero.x - cam.worldView.x) * VIEW;
    const hy = (this.run.hero.y - cam.worldView.y) * VIEW - 66;
    h.fillStyle(0x1e160e, 0.85).fillRoundedRect(hx - 22, hy, 44, 7, 3);
    h.fillStyle(s.hp / s.hpMax < 0.3 ? 0xff4a3a : 0x5fd35a, 1).fillRoundedRect(hx - 21, hy + 1, Math.max(3, 42 * (s.hp / s.hpMax)), 5, 2.5);
    // босс
    if (s.boss) {
      this.bossT.setText(s.boss.name);
      h.fillStyle(0x1e160e, 0.9).fillRoundedRect(W / 2 - 140, 74, 280, 12, 6);
      h.fillStyle(0xe8463a, 1).fillRoundedRect(W / 2 - 138, 76, Math.max(4, 276 * (s.boss.hp / s.boss.max)), 8, 4);
    } else this.bossT.setText('');

  }

  /** Подсказка по ходу главы: на тёмной плашке (читается на любом фоне), ширина — по тексту. */
  toast(text: string): void {
    const bg = this.rexUI.add.roundRectangle(0, 0, 10, 10, 14, 0x1e160e, 0.82);
    const lbl = this.rexUI.add
      .label({ x: this.W / 2, y: this.H * 0.2, background: bg, text: this.add.text(0, 0, text, style(16, '#ffe14a', false, this.W - 64)).setAlign('center'), align: 'center', space: { left: 14, right: 14, top: 8, bottom: 8 } })
      .layout()
      .setAlpha(0);
    this.tweens.add({ targets: lbl, alpha: 1, duration: 200 });
    this.tweens.add({ targets: lbl, alpha: 0, delay: 2600, duration: 400, onComplete: () => lbl.destroy() });
  }

  /** Предупреждение о волне: красная полоса с треугольником поперёк экрана, мигает и уходит. */
  warn(text: string): void {
    const y = this.H * 0.3;
    const bar = this.add.rectangle(this.W / 2, y, this.W, 40, 0xc0392b, 0.88);
    const t = this.add.text(this.W / 2, y, `⚠  ${text}`, style(19, '#ffffff', true, this.W - 24)).setOrigin(0.5);
    const g = [bar, t];
    g.forEach((o) => o.setAlpha(0));
    this.tweens.add({ targets: g, alpha: 1, duration: 140, yoyo: true, repeat: 2, hold: 220 });
    this.tweens.add({ targets: g, alpha: 0, delay: 1900, duration: 300, onComplete: () => g.forEach((o) => o.destroy()) });
  }

  private closeModal(): void {
    for (const o of this.modal) o.destroy();
    this.modal = [];
    this.cards = [];
  }

  /** Окно выбора: три карточки одинаковой ширины, текст переносится внутри, высота считается сама. */
  /** варианты текущего выбора (для бота и тестов) */
  offered: SkillDef[] = [];

  showPick(opts: SkillDef[]): void {
    this.closeModal();
    this.offered = opts;
    const W = this.W;
    const cw = Math.min(360, W - 32);
    const dim = this.add.rectangle(W / 2, this.H / 2, W, this.H, 0x10180c, 0.62).setInteractive();
    this.modal.push(dim);
    const col = this.rexUI.add.sizer({ x: W / 2, y: this.H / 2, orientation: 'y', space: { item: 10 } });
    col.add(this.add.text(0, 0, 'Новый уровень! Выбери одно', style(20, '#ffffff', true, cw)).setAlign('center'), { align: 'center', padding: { bottom: 4 } });
    opts.forEach((sk) => {
      const lvl = this.run.lvlOf(sk.id);
      const tag = lvl === 0 ? (sk.kind === 'active' ? 'новое умение' : 'новый бонус') : `ур. ${lvl} → ${lvl + 1}`;
      const bg = this.rexUI.add.roundRectangle(0, 0, cw, 10, 14, sk.kind === 'active' ? 0xfff1d6 : 0xe9f5ff).setStrokeStyle(1.5, 0x3b2a1a);
      const body = this.rexUI.add.sizer({ orientation: 'y', space: { left: 14, right: 14, top: 10, bottom: 12, item: 4 } });
      body.add(this.add.text(0, 0, tag, style(12, sk.kind === 'active' ? '#c0702a' : '#2f6aa0', false)), { align: 'left' });
      body.add(this.add.text(0, 0, sk.name, style(19, INK, false, cw - 106)), { align: 'left' });
      body.add(this.add.text(0, 0, sk.levels[lvl] ?? '', style(14, '#6b4a2b', false, cw - 106)), { align: 'left' });
      // слева значок умения, справа текст; rexUI сам считает высоту карточки
      const row = this.rexUI.add.sizer({ orientation: 'x', space: { left: 10 } });
      const ic = this.textures.exists(`ic_${sk.id}`) ? this.add.image(0, 0, `ic_${sk.id}`).setDisplaySize(64, 64) : this.add.zone(0, 0, 64, 64);
      row.add(ic, { align: 'center' }).add(body, { proportion: 1, align: 'center' });
      const card = this.rexUI.add.overlapSizer({ width: cw }).addBackground(bg).add(row, { align: 'left', expand: { width: true } });
      col.add(card, { align: 'center' });
      const choose = (): void => {
        this.closeModal();
        this.run.take(sk.id);
      };
      this.cards.push(choose);
      bg.setInteractive({ useHandCursor: true }).on('pointerup', choose);
    });
    col.layout();
    // карточки появляются по очереди
    col.setScale(0.9).setAlpha(0);
    this.tweens.add({ targets: col, scale: 1, alpha: 1, duration: 200, ease: 'Back.out' });
    this.modal.push(col);
  }

  pickCard(i: number): void {
    this.cards[i]?.();
  }

  showResult(win: boolean): void {
    this.closeModal();
    const W = this.W;
    const s = this.run.state;
    const cw = Math.min(330, W - 36);
    const dim = this.add.rectangle(W / 2, this.H / 2, W, this.H, 0x140b18, 0.6).setInteractive();
    this.modal.push(dim);
    const bg = this.rexUI.add.roundRectangle(0, 0, cw, 10, 22, 0xfff6e0).setStrokeStyle(1.5, 0x3b2a1a);
    const body = this.rexUI.add.sizer({ orientation: 'y', space: { left: 20, right: 20, top: 18, bottom: 18, item: 10 } });
    body.add(this.add.text(0, 0, win ? 'Глава пройдена!' : 'Лес победил', style(24, win ? '#58ad5a' : '#d9534a', true, cw - 40)).setAlign('center'), { align: 'center' });
    const m = Math.floor(s.t / 60);
    const sec = String(Math.floor(s.t % 60)).padStart(2, '0');
    const taken = SKILLS.filter((k) => (s.skills[k.id] ?? 0) > 0).map((k) => `${k.name} ${s.skills[k.id]}`).join(', ');
    body.add(this.add.text(0, 0, `Продержался ${m}:${sec}\nСрублено ${s.kills}\nУровень ${s.lvl}`, style(16, INK, false, cw - 40)).setAlign('center'), { align: 'center' });
    body.add(this.add.text(0, 0, taken, style(13, '#6b4a2b', false, cw - 40)).setAlign('center'), { align: 'center' });
    const btnBg = this.rexUI.add.roundRectangle(0, 0, cw - 60, 48, 14, 0x58c25a).setStrokeStyle(1.5, 0x3b2a1a);
    const btn = this.rexUI.add.label({ background: btnBg, text: this.add.text(0, 0, 'Ещё раз', style(20)), align: 'center', space: { top: 10, bottom: 10 } });
    body.add(btn, { align: 'center', expand: false });
    const card = this.rexUI.add.overlapSizer({ x: W / 2, y: this.H / 2, width: cw }).addBackground(bg).add(body, { expand: { width: true } });
    card.layout();
    btnBg.setInteractive({ useHandCursor: true }).on('pointerup', () => {
      this.closeModal();
      this.run.scene.restart();
    });
    this.cards = [() => {
      this.closeModal();
      this.run.scene.restart();
    }];
    this.modal.push(card);
  }
}
