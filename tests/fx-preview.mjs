// Кадры боя с выбранным оружием — для проверки снарядов и эффектов глазами.
// node tests/fx-preview.mjs <id> [--tier=0] [--frames=6] [--dt=0.1] [--level=w1-4] [--tag=x] [--zoom=1]
// Нужен запущенный dev-сервер. Картинки: tests/out/fx-<id>-t<tier>-<n>.png
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'tests', 'out');
fs.mkdirSync(outDir, { recursive: true });
const args = process.argv.slice(2);
const id = args.find((a) => !a.startsWith('--')) ?? 'cone';
const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).split('=')[1];
const tier = Number(opt('tier', 0));
const frames = Number(opt('frames', 6));
const dt = Number(opt('dt', 0.1));
const level = opt('level', 'w1-4');
const zoom = Number(opt('zoom', 1));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(`http://localhost:${opt('port', 5173)}/?level=${level}&seed=7`);
await page.waitForFunction(() => !!window.__game);
await page.evaluate(
  ({ id, tier, level }) => {
    const G = window.__game;
    G.pause(true);
    // окна-подсказки любого биома уже показаны, чтобы пауза не мешала кадрам
    const seen = ['wall', 'cache', 'waves', ...G.BIOMES.flatMap((b) => G.ENEMY_ROLES.map((r) => b.enemies[r].id))];
    localStorage.setItem(
      'lesoproryv.save.v1',
      JSON.stringify({ coins: 0, level: 20, xp: 0, stars: {}, upg: { hp: 8, speed: 0, cash: 0 }, weapon: id, wlv: { cone: 1, [id]: 1 }, seen }),
    );
    G.restart(7, level);
    G.skipIntro();
    G.g.hero.level = tier;
    // подойти к лесу и дать оружию поработать
    G.setMoveWorld(1, 0);
    G.advance(1.6);
    G.setMove(0, 0);
  },
  { id, tier, level },
);
for (let i = 0; i < frames; i++) {
  await page.evaluate((dt) => {
    const G = window.__game;
    G.g.hero.hp = G.g.hero.maxHp;
    G.advance(dt);
    G.render();
  }, dt);
  const hs = await page.evaluate(() => window.__game.heroScreen());
  const w = 390 / zoom;
  const h = 520 / zoom;
  const clip = { x: Math.max(0, Math.min(390 - w, hs.x - w / 2)), y: Math.max(0, Math.min(844 - h, hs.y - h * 0.62)), width: w, height: h };
  const file = path.join(outDir, `fx-${id}-t${tier}${opt('tag', '') ? '-' + opt('tag', '') : ''}-${i}.png`);
  await page.screenshot({ path: file, clip });
  // после пути — сколько снарядов, разрядов и полей в кадре (удобно выбирать самый живой кадр)
  const busy = await page.evaluate(() => window.__game.g.shots.length + window.__game.g.zaps.length + window.__game.g.fields.length + window.__game.g.bullets.length);
  console.log(`${file}	${busy}`);
}
await browser.close();
if (errors.length) {
  console.error('Ошибки в консоли:\n' + errors.join('\n'));
  process.exit(1);
}
