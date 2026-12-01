// Лист оружия в PNG: node tests/art-preview.mjs [id,id,...] [--t=1.3] [--trim=0] [--heat=0]
// Нужен запущенный dev-сервер (npm run dev). Картинка — в tests/out/art-<ids|all>.png.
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
const ids = args.find((a) => !a.startsWith('--')) ?? '';
const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).split('=')[1];
const url = `http://localhost:${opt('port', 5173)}/art.html?ids=${ids}&t=${opt('t', 1.3)}&trim=${opt('trim', 0)}&heat=${opt('heat', 0)}`;

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
try {
  await page.goto(url);
  await page.waitForFunction(() => window.__artReady === true, null, { timeout: 8000 });
} catch (e) {
  console.error('Лист не нарисовался:', e.message, errors.join('\n'));
  await browser.close();
  process.exit(1);
}
const file = path.join(outDir, `art-${ids ? ids.replace(/,/g, '_') : 'all'}${opt('tag', '') ? '-' + opt('tag', '') : ''}.png`);
await (await page.$('canvas')).screenshot({ path: file });
await browser.close();
if (errors.length) console.error('Ошибки в консоли:\n' + errors.join('\n'));
console.log(file);
