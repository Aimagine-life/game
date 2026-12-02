// Новое ядро (глава на Phaser 4): бот проходит главу 1 целиком и проверяет расписание.
// Режим неуязвимости (?god=1) — проверяется не баланс, а что глава идёт по расписанию: уровни растут,
// мини-босс и босс выходят и побеждаются, глава заканчивается победой, в консоли нет ошибок.
// Запуск: npm run test:run (поднимает свой Vite-сервер).
import { createServer } from 'vite';
import { chromium } from 'playwright';

const server = await createServer({ server: { port: 5191, strictPort: true }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
let failed = 0;
const check = (name, ok, info = '') => {
  console.log(`  ${ok ? '✓' : '✗'} ${name}${info ? ' — ' + info : ''}`);
  if (!ok) failed++;
};

await page.goto('http://localhost:5191/run.html?speed=8&god=1');
await page.waitForFunction(() => !!window.__run, null, { timeout: 30000 });
const seen = { mini: false, boss: false, lvlAt60: 0, firstLvl: -1, lvl3: -1 };
let s = null;
for (let i = 0; i < 1200; i++) {
  s = await page.evaluate(() => {
    const R = window.__run;
    const s = R.state();
    if (s.phase === 'pick') {
      // как живой игрок: сначала качает оружие и умения, потом урон и темп
      const o = R.offers();
      const score = (k) => (k.kind === 'active' ? (k.lvl > 0 ? 5 : 4) : k.id === 'might' || k.id === 'rate' ? 3 : 1);
      let best = 0;
      o.forEach((k, i) => { if (score(k) > score(o[best])) best = i; });
      R.pick(best);
    }
    const d = R.danger();
    // уходит от врагов и меток, иначе бродит по кругу (собирает щепки и купюры)
    const a = s.t * 0.4;
    R.move(d.x * 2.2 + Math.cos(a) * 0.5, d.y * 2.2 + Math.sin(a) * 0.5);
    return { t: s.t, phase: s.phase, lvl: s.lvl, boss: s.boss ? s.boss.name : null, kills: s.kills, money: s.money };
  });
  if (s.lvl > 1 && seen.firstLvl < 0) seen.firstLvl = s.t;
  if (s.lvl > 2 && seen.lvl3 < 0) seen.lvl3 = s.t;
  if (s.t >= 60 && !seen.lvlAt60) seen.lvlAt60 = s.lvl;
  if (s.boss === 'Корневой Страж') seen.mini = true;
  if (s.boss === 'Гнилой Дуб') seen.boss = true;
  if (s.phase === 'won' || s.phase === 'lost') break;
  await page.waitForTimeout(200);
}
console.log('Глава 1 на Phaser');
// у референса первый выбор навыка на 0:16–0:19
check('первый уровень за первые 20 секунд', seen.firstLvl >= 0 && seen.firstLvl <= 20, `${seen.firstLvl.toFixed(1)} с`);
// у референса (запись Survivor.io, глава 1) первые три уровня — за 33 с, дальше раз в 25–50 с
check('к минуте 4+ уровня', seen.lvlAt60 >= 4, String(seen.lvlAt60));
check('третий уровень за первые 40 секунд', seen.lvl3 >= 0 && seen.lvl3 <= 40, `${seen.lvl3.toFixed(1)} с`);
check('мини-босс выходит', seen.mini);
check('босс выходит', seen.boss);
check('глава заканчивается победой над боссом', s?.phase === 'won', JSON.stringify(s));
check('купюры собираются с земли', (s?.money ?? 0) > 0, String(s?.money));
check('нет ошибок в консоли', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
await server.close();
console.log(failed ? `\nПровалено проверок: ${failed}` : '\nВсе проверки главы пройдены');
process.exit(failed ? 1 : 0);
