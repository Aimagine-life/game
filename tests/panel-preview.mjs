// Снимок панели интерфейса — чтобы проверять вёрстку глазами.
// node tests/panel-preview.mjs <panelId> [--h=851] [--w=393] [--tag=x] [--tap=zoneId,zoneId] [--day=+1] [--eval="js"]
// Нужен запущенный dev-сервер. Картинка: tests/out/panel-<id>[-tag].png; печатает id зон нажатия кадра.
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
const id = args.find((a) => !a.startsWith('--')) ?? 'daily';
const opt = (k, d) => {
  const a = args.find((x) => x.startsWith(`--${k}=`));
  return a ? a.slice(k.length + 3) : d;
};

// сохранение «игрок в середине пути»: есть монеты, янтарь, часть оружия и примочек
const SAVE = {
  coins: 2450,
  amber: 135,
  level: 9,
  xp: 300,
  stars: { 'w1-1': 3, 'w1-2': 3, 'w1-3': 2, 'w1-4': 2, 'w1-5': 1 },
  upg: { hp: 2, speed: 1, cash: 0 },
  weapon: 'slipper',
  wlv: { cone: 4, acorn: 2, slipper: 6, saw: 3 },
  gadgets: { hat_pot: 1, back_vacuum: 1, charm_acorn: 1 },
  gear: { head: 'hat_pot', back: 'back_vacuum', charm: null },
  stat: { tree: 5400, win: 37, boss: 1, bills: 1400000, perfect: 6, zenBest: 820 },
  seen: ['shooter', 'slammer', 'spawner', 'boomer', 'wall', 'cache', 'waves'],
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: Number(opt('w', 393)), height: Number(opt('h', 851)) }, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(`http://localhost:${opt('port', 5173)}/?menu=1`);
await page.waitForFunction(() => !!window.__game);
await page.evaluate((save) => localStorage.setItem('lesoproryv.save.v1', JSON.stringify(save)), SAVE);
await page.reload();
await page.waitForFunction(() => !!window.__game);
await page.waitForTimeout(300);
await page.evaluate(
  ({ id, day, code }) => {
    const G = window.__game;
    if (day) {
      G.shiftClock(Number(day) * 86400000);
      G.newDay();
    }
    if (code) new Function('G', code)(G);
    if (id !== 'none') G.openPanel(id);
  },
  { id, day: opt('day', ''), code: opt('eval', '') },
);
await page.waitForTimeout(350);
for (const z of opt('tap', '').split(',').filter(Boolean)) {
  const r = await page.evaluate((zid) => window.__game.zones().find((q) => q.id === zid)?.r ?? null, z);
  if (!r) console.log(`нет зоны ${z}`);
  else {
    await page.mouse.click(r.x + r.w / 2, r.y + r.h / 2);
    await page.waitForTimeout(350);
  }
}
const file = path.join(outDir, `panel-${id}${opt('tag', '') ? '-' + opt('tag', '') : ''}.png`);
await page.screenshot({ path: file });
const zones = await page.evaluate(() => window.__game.zones().map((z) => z.id));
console.log(file);
console.log('зоны: ' + zones.join(', '));
if (errors.length) console.error('Ошибки в консоли:\n' + errors.join('\n'));
await browser.close();
