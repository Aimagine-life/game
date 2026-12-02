// Дымовой тест: игра запускается без ошибок во всех трёх видах — dev-сервер, рекламное демо (dist), игра (dist-proto).
// Ловит то, что не видят тесты на dist-test: ошибки порядка инициализации в dev и поломки прод-сборок.
// Запуск: npm run test:smoke (сам собирает dist и dist-proto и поднимает dev-сервер на свободном порту).
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const results = [];
const check = (name, ok, extra = '') => {
  results.push(ok);
  console.log(`  ${ok ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`);
};

const server = await createServer({ root, logLevel: 'silent', server: { port: 5199, strictPort: false } });
await server.listen();
const devUrl = server.resolvedUrls.local[0];
const browser = await chromium.launch();

async function run(name, url, { tapStart = true } = {}) {
  const page = await browser.newPage({ viewport: { width: 393, height: 851 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(url);
  await page.waitForTimeout(900);
  if (tapStart) {
    // тап пропускает заставку, палец ведёт бобра: игра должна прожить пару секунд боя
    await page.mouse.click(196, 500);
    await page.waitForTimeout(300);
    await page.mouse.move(196, 640);
    await page.mouse.down();
    await page.mouse.move(280, 600, { steps: 5 });
    await page.waitForTimeout(2000);
    await page.mouse.up();
  }
  const painted = await page.evaluate(() => {
    const c = document.querySelector('canvas');
    if (!c) return false;
    const d = c.getContext('2d').getImageData(c.width >> 1, c.height >> 1, 1, 1).data;
    return d[3] > 0;
  });
  check(`${name}: запускается и рисует кадр без ошибок`, errors.length === 0 && painted, errors.slice(0, 2).join(' | '));
  await page.close();
}

console.log('Дымовой тест');
await run('dev-сервер, демо', devUrl);
await run('dev-сервер, карта мира', devUrl + '?menu=1', { tapStart: false });
await run('dev-сервер, уровень игры', devUrl + '?level=w1-4');
for (const [name, dir, q] of [
  ['демо (dist)', 'dist', ''],
  ['игра (dist-proto), карта', 'dist-proto', ''],
  ['игра (dist-proto), уровень', 'dist-proto', '?level=w1-4'],
]) {
  const file = path.join(root, dir, 'index.html');
  if (!fs.existsSync(file)) check(`${name}: сборка есть`, false, `нет ${dir}/index.html`);
  else await run(name, pathToFileURL(file).href + q, { tapStart: q !== '' || dir === 'dist' });
}
await browser.close();
await server.close();
const failed = results.filter((x) => !x).length;
console.log(failed ? `\nПровалено проверок: ${failed}` : '\nДымовой тест пройден');
process.exit(failed ? 1 : 0);
