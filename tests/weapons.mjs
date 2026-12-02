// Баланс арсенала: аккуратный бот проходит уровни каждым из 20 оружий.
// Запуск: npm run test:weapons   (QUICK=1 — один сид; ONLY=saw,goose — только эти оружия)
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(root, 'dist-test', 'index.html');
const botSrc = fs.readFileSync(path.join(root, 'tests', 'protobot.js'), 'utf8');
if (!fs.existsSync(file)) {
  console.error('Нет dist-test/index.html — сначала `npx vite build --mode test`.');
  process.exit(1);
}
const QUICK = process.env.QUICK === '1';
const ONLY = (process.env.ONLY ?? '').split(',').filter(Boolean);
const LEVELS = [
  { id: 'w1-4', n: 4 },
  { id: 'w1-9', n: 9 },
];
const SEEDS = QUICK ? [20261201] : [20261201, 7];
const ALL_SEEN = ['shooter', 'slammer', 'spawner', 'boomer', 'wall', 'cache', 'waves', 'boss:Корневой Страж', 'boss:Гнилой Дуб'];

/** Сохранение «как у игрока к уровню n» с этим оружием в лапах. */
const metaFor = (n, weapon) => ({
  coins: 0,
  level: 1 + Math.floor((n - 1) * 0.7),
  xp: 0,
  stars: {},
  upg: { hp: Math.floor((n - 1) / 2), speed: 0, cash: Math.floor((n - 1) / 4) },
  weapon,
  wlv: { cone: 1, [weapon]: 1 + Math.floor((n - 1) / 2) },
  seen: ALL_SEEN,
});

const results = [];
const check = (name, ok, extra = '') => {
  results.push(ok);
  console.log(`  ${ok ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`);
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto('file://' + file + '?level=w1-4');
await page.waitForFunction(() => !!window.__game);
await page.addScriptTag({ content: botSrc });

const run = async (level, seed, meta) => {
  await page.evaluate(
    ({ level, seed, meta }) => {
      const G = window.__game;
      G.pause(true);
      localStorage.clear();
      localStorage.setItem('lesoproryv.save.v1', JSON.stringify(meta));
      G.restart(seed, level);
      G.skipIntro();
      window.__pb = undefined;
    },
    { level, seed, meta },
  );
  for (let i = 0; i < 4000; i++) {
    const st = await page.evaluate(() => {
      const G = window.__game;
      const g = G.g;
      if (g.phase === 'won' || g.phase === 'lost') G.step(12);
      else window.__protoRun({ profile: 'skilled', frames: 240, hold: 0 });
      return { phase: g.phase, t: g.playTime, winT: g.winT, lostT: g.lostT };
    });
    if ((st.phase === 'won' && st.winT > 2) || (st.phase === 'lost' && st.lostT > 1.5) || st.t > 300) break;
  }
  return page.evaluate(() => {
    const g = window.__game.g;
    return { win: g.chest.opened, t: g.playTime, dmg: Math.round(g.stats.dmgTaken), weapon: g.hero.weapon };
  });
};

const ids = (await page.evaluate(() => window.__game.WEAPON_IDS.slice())).filter((id) => !ONLY.length || ONLY.includes(id) || id === 'cone');
const names = await page.evaluate(() => Object.fromEntries(window.__game.WEAPON_IDS.map((id) => [id, window.__game.WEAPONS[id].short])));
console.log(`Арсенал: ${ids.length} оружий × ${LEVELS.length} уровня × ${SEEDS.length} сид(а)`);
const table = {};
for (const id of ids) {
  let wins = 0;
  let total = 0;
  let time = 0;
  let dmg = 0;
  let equipped = true;
  for (const L of LEVELS) {
    for (const seed of SEEDS) {
      const r = await run(L.id, seed, metaFor(L.n, id));
      total++;
      if (r.weapon !== id) equipped = false;
      if (r.win) {
        wins++;
        time += r.t;
      }
      dmg += r.dmg;
    }
  }
  table[id] = { wins, total, time: wins ? time / wins : Infinity, dmg: dmg / total, equipped };
  const k = table.cone && wins ? table[id].time / table.cone.time : NaN;
  console.log(`  ${(names[id] + '              ').slice(0, 15)} побед ${wins}/${total}  время ${wins ? table[id].time.toFixed(0) : '—'} с${id === 'cone' || !wins ? '' : `  (×${k.toFixed(2)} к Шишкострелу)`}  урон по бобру ${table[id].dmg.toFixed(0)}`);
}
const base = table.cone;
check('оружие из сохранения действительно в лапах', Object.values(table).every((r) => r.equipped));
check(
  'каждым оружием уровни проходимы (не меньше 3 побед из 4)',
  Object.values(table).every((r) => r.wins >= Math.ceil(r.total * 0.75)),
  Object.entries(table)
    .filter(([, r]) => r.wins < Math.ceil(r.total * 0.75))
    .map(([id]) => id)
    .join(', '),
);
// позднее оружие сильнее раннего (класс оружия), поэтому и проходит быстрее: нижняя граница мягче
check(
  'ни одно оружие не проходит уровни вчетверо быстрее или вдвое медленнее Шишкострела',
  Object.values(table).every((r) => !r.wins || (r.time > base.time * 0.25 && r.time < base.time * 2)),
  Object.entries(table)
    .filter(([, r]) => r.wins && !(r.time > base.time * 0.25 && r.time < base.time * 2))
    .map(([id, r]) => `${id} ×${(r.time / base.time).toFixed(2)}`)
    .join(', '),
);
check('нет ошибок в консоли', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((x) => !x).length;
console.log(failed ? `\nПровалено проверок: ${failed}` : '\nВсе проверки арсенала пройдены');
process.exit(failed ? 1 : 0);
