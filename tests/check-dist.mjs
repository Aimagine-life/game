// Проверка прод-сборки: один файл, ≤ 300 КБ, без dev-хука и внешних запросов.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, process.argv[2] || 'dist');
console.log(`Проверка ${path.basename(dir)}/`);
const files = fs.readdirSync(dir);
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const kb = Buffer.byteLength(html) / 1024;
const checks = [
  ['dist содержит только index.html', files.length === 1 && files[0] === 'index.html', files.join(', ')],
  ['размер ≤ 300 КБ', kb <= 300, `${kb.toFixed(1)} КБ`],
  ['нет dev-хука window.__game', !html.includes('__game'), ''],
  ['нет внешних скриптов/стилей', !/<(script|link)[^>]+(src|href)=["']https?:/i.test(html), ''],
  ['нет fetch/XHR', !/\bfetch\(|XMLHttpRequest/.test(html), ''],
];
let ok = true;
for (const [name, pass, info] of checks) {
  console.log(`${pass ? '✓' : '✗'} ${name}${info ? ' — ' + info : ''}`);
  ok &&= pass;
}
process.exit(ok ? 0 : 1);
