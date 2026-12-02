// Вход нового ядра: глава «Вылазка» на Phaser 4 + rexUI. Холст в пикселях устройства, сцены увеличивают
// мир на dpr: все координаты игры — CSS-пиксели.
import Phaser from 'phaser';
import UIPlugin from 'phaser4-rex-plugins/templates/ui/ui-plugin.js';
import { DPR } from './art';
import { RunScene } from './scene';
import { RunUI } from './ui';

new Phaser.Game({
  type: Phaser.WEBGL,
  parent: document.body,
  backgroundColor: '#2e5a2b',
  scale: { mode: Phaser.Scale.NONE, width: Math.round(window.innerWidth * DPR), height: Math.round(window.innerHeight * DPR), zoom: 1 / DPR },
  physics: { default: 'arcade', arcade: { debug: false } },
  render: { antialias: true },
  plugins: { scene: [{ key: 'rexUI', plugin: UIPlugin, mapping: 'rexUI' }] },
  scene: [RunScene, RunUI],
});
