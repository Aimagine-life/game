// Проверка прод-сборки: один файл, не тяжелее лимита, без dev-хука и внешних запросов.
// node tests/check-dist.mjs [папка=dist] [лимит КБ=300]
// Рекламное демо (dist) — 300 КБ: плейабл должен быть лёгким. Игре (dist-proto) лимит задаёт package.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, process.argv[2] || 'dist');
console.log(`Проверка ${path.basename(dir)}/`);
const files = fs.readdirSync(dir);
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const kb = Buffer.byteLength(html) / 1024;
const limit = Number(process.argv[3] || 300);
// В рекламное демо не должен попадать тяжёлый игровой контент (правило 10 схемы): миры 2 и 3, лавка, задания,
// события, мастерская, запуск режимов. Приметы — строки из этих модулей. Мелкие общие данные (формат сохранения,
// реестр примочек, размещения рекламы, числа Дзена — около 3 КБ) в демо остаются: их читает общий с игрой код.
const GAME_MARKS = ['Грибная луна', 'Каньон Ой', 'Просветление', 'Бобёр-премиум', 'Набор молодого бобра', 'Гусиная неделя', 'без единой царапины', 'Каждый день', 'Мастерская бобра', 'Коллекция'];
const isDemo = path.basename(dir) === 'dist';
const leaked = isDemo ? GAME_MARKS.filter((m) => html.includes(m)) : [];
const checks = [
  ['dist содержит только index.html', files.length === 1 && files[0] === 'index.html', files.join(', ')],
  [`размер ≤ ${limit} КБ`, kb <= limit, `${kb.toFixed(1)} КБ`],
  ['нет dev-хука window.__game', !html.includes('__game'), ''],
  ['нет внешних скриптов/стилей', !/<(script|link)[^>]+(src|href)=["']https?:/i.test(html), ''],
  ['нет fetch/XHR', !/\bfetch\(|XMLHttpRequest/.test(html), ''],
  ...(isDemo ? [['в демо нет миров, лавки, заданий, событий, мастерской и запуска режимов', leaked.length === 0, leaked.join(', ')]] : []),
];
let ok = true;
for (const [name, pass, info] of checks) {
  console.log(`${pass ? '✓' : '✗'} ${name}${info ? ' — ' + info : ''}`);
  ok &&= pass;
}
process.exit(ok ? 0 : 1);
