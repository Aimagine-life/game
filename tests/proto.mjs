// Тест прототипа «с угрозой» (?level=proto): ввод карточек и «Ещё шанс» настоящими тапами,
// прохождение тремя профилями бота на нескольких сидах, скриншоты.
// Запуск: npm run test:proto   (нужен playwright)
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(root, 'dist-test', 'index.html');
const outDir = path.join(root, 'tests', 'out');
fs.mkdirSync(outDir, { recursive: true });
const botSrc = fs.readFileSync(path.join(root, 'tests', 'protobot.js'), 'utf8');
const SEEDS = [20261201, 7, 42, 1337, 99];
const URL = 'file://' + file + '?level=proto';

async function open(browser, dsf = 1) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: dsf });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(URL);
  await page.waitForFunction(() => !!window.__game);
  await page.addScriptTag({ content: botSrc });
  return { page, errors };
}

const results = [];
const check = (name, ok, extra = '') => {
  results.push(ok);
  console.log(`  ${ok ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`);
};

const browser = await chromium.launch();

// 1. Живой ввод: карточки и «Ещё шанс»
console.log('Ввод в прототипе');
{
  const { page, errors } = await open(browser);
  await page.waitForTimeout(300);
  await page.mouse.click(195, 500); // пропустить интро
  await page.evaluate(() => {
    const G = window.__game;
    G.give(600);
    const p = G.g.stations[0].pads[0];
    G.teleport(p.u, p.v);
  });
  await page.waitForFunction(() => window.__game.ui().cards.length === 3, null, { timeout: 5000 });
  const r = await page.evaluate(() => window.__game.ui().cards[0]);
  await page.mouse.click(r.x + r.w / 2, r.y + r.h / 2);
  await page.waitForTimeout(100);
  const st = await page.evaluate(() => ({ phase: window.__game.g.phase, n: window.__game.g.stats.purchases.length }));
  check('тап по карточке применяет её', st.phase === 'play' && st.n === 1);
  // Смерть от стены -> «Ещё шанс»
  await page.evaluate(() => {
    const g = window.__game.g;
    g.hero.hp = 1;
    g.wall.active = true;
    g.wall.u = g.hero.u + 30;
  });
  await page.waitForFunction(() => window.__game.ui().revive !== null, null, { timeout: 5000 });
  const rv = await page.evaluate(() => window.__game.ui().revive);
  await page.mouse.click(rv.x + rv.w / 2, rv.y + rv.h / 2);
  await page.waitForTimeout(100);
  const after = await page.evaluate(() => ({ phase: window.__game.g.phase, hp: window.__game.g.hero.hp, gap: window.__game.g.hero.u - window.__game.g.wall.u }));
  check('«Ещё шанс» возвращает в игру', after.phase === 'play' && after.hp > 50 && after.gap >= 400, `hp=${Math.round(after.hp)} gap=${Math.round(after.gap)}`);
  // Вторая смерть -> только «Заново»
  await page.evaluate(() => {
    const g = window.__game.g;
    g.hero.inv = 0;
    g.hero.hp = 1;
    g.wall.u = g.hero.u + 30;
  });
  await page.waitForFunction(() => window.__game.ui().replay !== null, null, { timeout: 5000 });
  const noRevive = await page.evaluate(() => window.__game.ui().revive === null);
  const rp = await page.evaluate(() => window.__game.ui().replay);
  await page.mouse.click(rp.x + rp.w / 2, rp.y + rp.h / 2);
  await page.waitForTimeout(100);
  const ph = await page.evaluate(() => window.__game.g.phase);
  check('второй раз шанса нет, «Заново» перезапускает', noRevive && ph === 'intro');
  check('нет ошибок в консоли', errors.length === 0, errors.join(' | '));
  await page.close();
}

// 2. Прохождение ботами
const runBot = async (page, profile, seed, shots) => {
  await page.evaluate(({ seed }) => {
    const G = window.__game;
    G.pause(true);
    G.restart(seed, 'proto');
    G.skipIntro();
    window.__pb = undefined;
  }, { seed });
  const seen = {};
  const shot = async (name) => {
    await page.evaluate(() => window.__game.render());
    await page.screenshot({ path: path.join(outDir, name + '.png') });
    console.log(`    скриншот: tests/out/${name}.png`);
  };
  for (let i = 0; i < 4000; i++) {
    if (shots) {
      const s = await page.evaluate(() => {
        const g = window.__game.g;
        const h = g.hero;
        const near = (u, v) => Math.hypot(u - h.u, v - h.v) < 200;
        return {
          moving: g.playTime > 1.6,
          tele: g.slams.some((x) => x.t > 0.45 && near(x.u, x.v)) || g.cones.some((c) => c.t > 0.4 && near(c.u1, c.v1)),
          cards: g.phase === 'cards' && g.choice && g.choice.t > 0.6,
          won: g.phase === 'won' && g.winT > 0.8,
          lost: g.phase === 'lost' && g.lostT > 1.3,
        };
      });
      for (const [k, name] of [
        ['moving', 'p1-start'],
        ['tele', 'p2-telegraph'],
        ['cards', 'p3-cards'],
        ['won', 'p5-win'],
        ['lost', 'p6-lose'],
      ]) {
        if (s[k] && !seen[k] && shots.includes(name)) {
          seen[k] = true;
          await shot(name);
        }
      }
    }
    const r = await page.evaluate(({ profile, frames, wait }) => {
      if (wait && window.__game.g.phase === 'cards' && window.__game.g.choice.t < 0.7) {
        window.__game.step(12); // дать карточкам «выехать» для скриншота
        return { done: false };
      }
      return window.__protoRun({ profile, frames, hold: wait ? 0.7 : 0 });
    }, { profile, frames: shots ? 12 : 240, wait: !!shots });
    const st = await page.evaluate(() => ({ phase: window.__game.g.phase, t: window.__game.g.playTime, winT: window.__game.g.winT, lostT: window.__game.g.lostT }));
    if ((st.phase === 'won' && st.winT > 1) || (st.phase === 'lost' && st.lostT > 1.5) || st.t > 300) break;
    if (r.done && !shots) break;
    if (r.done) await page.evaluate(() => window.__game.step(12));
  }
  return page.evaluate(() => {
    const g = window.__game.g;
    return {
      win: g.chest.opened,
      t: g.playTime,
      hp: Math.round(g.hero.hp),
      maxHp: g.hero.maxHp,
      prog: Math.round(Math.min(1, (g.hero.u - g.level.start.u) / (g.chest.u - g.level.start.u)) * 100),
      dmg: Math.round(g.stats.dmgTaken),
      cards: g.stats.purchases.slice(),
      dmgBy: Object.fromEntries(Object.entries(g.stats.dmgBy).map(([k, v]) => [k, Math.round(v)])),
    };
  });
};

console.log('Прохождение ботами (5 сидов на профиль)');
const summary = {};
{
  const { page, errors } = await open(browser);
  for (const profile of ['skilled', 'average', 'careless']) {
    const rows = [];
    for (const seed of SEEDS) rows.push(await runBot(page, profile, seed, null));
    const wins = rows.filter((r) => r.win).length;
    summary[profile] = rows;
    const ts = rows.filter((r) => r.win).map((r) => r.t.toFixed(0));
    console.log(
      `  ${profile.padEnd(8)} побед ${wins}/5; время побед: ${ts.join(', ') || '—'} с; ` +
        rows.map((r) => (r.win ? `HP ${r.hp}/${r.maxHp}` : `погиб на ${r.prog}%`)).join(' · '),
    );
  }
  const w = (p) => summary[p].filter((r) => r.win).length;
  const avgDmg = (p) => summary[p].reduce((a, r) => a + r.dmg, 0) / summary[p].length;
  check('аккуратный бот проходит уровень (≥4 из 5)', w('skilled') >= 4);
  check(
    'умение решает: беспечный проигрывает хотя бы раз и получает ≥1.5× урона аккуратного',
    w('careless') <= 4 && avgDmg('careless') >= 1.5 * avgDmg('skilled'),
    `побед ${w('careless')}/5, урон ${avgDmg('careless').toFixed(0)} против ${avgDmg('skilled').toFixed(0)}`,
  );
  check('победы не дольше 120 с', Object.values(summary).flat().every((r) => !r.win || r.t <= 120));
  check('нет ошибок в консоли', errors.length === 0, errors.join(' | '));
  await page.close();
}

// 3. Скриншоты (DPR 2)
console.log('Скриншоты');
{
  const { page, errors } = await open(browser, 2);
  await runBot(page, 'skilled', 20261201, ['p1-start', 'p2-telegraph', 'p3-cards', 'p5-win']);
  // Поросль вплотную: состояние ставится вручную, чтобы показать стену и предупреждение
  await page.evaluate(() => {
    const G = window.__game;
    G.restart(7, 'proto');
    G.skipIntro();
    window.__pb = undefined;
    for (let i = 0; i < 30; i++) window.__protoRun({ profile: 'skilled', frames: 120 });
    const g = G.g;
    g.wall.active = true;
    g.wall.u = g.hero.u - 150;
    G.setMove(0, 0);
    G.step(24);
    G.render();
  });
  await page.screenshot({ path: path.join(outDir, 'p4-wall.png') });
  console.log('    скриншот: tests/out/p4-wall.png (стена подведена вручную)');
  await runBot(page, 'careless', 42, ['p6-lose']);
  check('нет ошибок в консоли', errors.length === 0, errors.join(' | '));
  await page.close();
}

await browser.close();
fs.writeFileSync(path.join(outDir, 'proto-results.json'), JSON.stringify(summary, null, 2));
process.exit(results.every(Boolean) ? 0 : 1);
