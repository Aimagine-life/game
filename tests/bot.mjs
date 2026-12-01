// Бот проходит игру через window.__game (dist-test), проверяет консоль и снимает 5 этапов.
// Запуск: npm run test:bot   (нужен playwright: npm i -D playwright && npx playwright install chromium)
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

if (!fs.existsSync(file)) {
  console.error('Нет dist-test/index.html — сначала `npm run build:test`.');
  process.exit(1);
}

const ROUTES = {
  weapon: ['weapon', 'weapon', 'weapon'],
  ally: ['ally', 'ally', 'ally'],
  mixed: ['weapon', 'ally', 'weapon'],
};
const MIN_T = 60;
const MAX_T = 120;

/**
 * Логика бота внутри страницы. Шагает симуляцию на `frames` кадров,
 * останавливается раньше, если наступила веха (для скриншота).
 *
 * Профили:
 *  - novice: играет как новичок — идёт вперёд по тропе, а к площадке/сундуку
 *    поворачивает только когда появилась стрелка-подсказка (реакция 0.4 с).
 *    На станции выбирает площадку по маршруту. Проверяет и сами подсказки.
 *  - optimal: знает карту, фармит ближайшие деревья, идёт к площадке как только
 *    хватает денег. Нижняя граница времени («спидран»).
 */
function botRun({ route, frames, stopAt, profile }) {
  const G = window.__game;
  const g = G.g;
  const B = (window.__bot ||= { k: 0, since: -1, seen: {} });
  const nearestTree = (h, filter) => {
    let best = null;
    let bd = Infinity;
    for (const t of g.trees) {
      if (t.state !== 0) continue;
      const d = filter(t, Math.hypot(t.u - h.u, t.v - h.v));
      if (d < bd) {
        bd = d;
        best = t;
      }
    }
    return best;
  };
  for (let f = 0; f < frames; f++) {
    const h = g.hero;
    let goal = null;
    if (profile === 'optimal') {
      while (B.k < 3 && g.stations[B.k].bought) B.k++;
      if (B.k < 3) {
        const pad = g.stations[B.k].pads.find((p) => p.kind === route[B.k]);
        if (g.money >= pad.price - pad.paid) goal = { u: pad.u, v: pad.v, r: 6 };
      } else if (!g.chest.opened) {
        const c = g.chest;
        if (g.money >= c.price - c.paid) goal = { u: c.u, v: c.v + 40, r: 6 };
      }
      if (!goal && !g.chest.opened) {
        const t = nearestTree(h, (t, d) => d + (t.u < h.u - 80 ? 400 : 0));
        if (t) goal = { u: t.u, v: t.v, r: 30 };
      }
    } else {
      const hint = G.hint();
      if (hint) {
        if (B.since < 0) B.since = g.time;
      } else B.since = -1;
      if (hint && g.time - B.since >= 0.4) {
        if (hint.chest) goal = { u: hint.u, v: hint.v + 40, r: 6 };
        else {
          const st = g.stations.find((s) => s.u === hint.u);
          const pad = (st && st.pads.find((p) => p.kind === route[st.i] && p.state === 0)) || hint;
          goal = { u: pad.u, v: pad.v, r: 6 };
        }
      } else if (!g.chest.opened) {
        const ahead = g.trees.some((t) => t.state === 0 && t.u > h.u - 40 && Math.hypot(t.u - h.u, t.v - h.v) < 300);
        if (h.u < 3250 && (ahead || h.u < 700)) goal = { u: h.u + 150, v: 0, r: 4 };
        else {
          const t = nearestTree(h, (_t, d) => d);
          if (t) goal = { u: t.u, v: t.v, r: 30 };
        }
      }
    }
    if (goal && Math.hypot(goal.u - h.u, goal.v - h.v) > goal.r) G.setMoveWorld(goal.u - h.u, goal.v - h.v);
    else G.setMove(0, 0);
    G.step(1);

    // Вехи для скриншотов
    const s = B.seen;
    let hitStop = false;
    if (!s.fp && g.stats.purchases.length >= 1) s.fp = g.time;
    if (s.fp && !s.fpShot && g.time - s.fp > 0.12) {
      s.fpShot = true;
      if (stopAt.includes('firstPurchase')) hitStop = 'firstPurchase';
    }
    if (!s.zone2 && h.u > 1330 && h.target && h.target.zone === 1 && g.nums.length > 2) {
      s.zone2 = true;
      if (stopAt.includes('zone2')) hitStop = 'zone2';
    }
    if (!s.ally && g.allies.length > 0 && g.blasts.some((b) => b.t < 0.1) && h.u > 1450) {
      s.ally = true;
      if (stopAt.includes('ally')) hitStop = 'ally';
    }
    if (!s.victory && g.phase === 'won' && g.winT > 0.7) {
      s.victory = true;
      if (stopAt.includes('victory')) hitStop = 'victory';
    }
    if (hitStop) return { stop: hitStop, info: G.info() };
    if (g.phase === 'won' && g.winT > 0.8) return { stop: 'done', info: G.info() };
  }
  return { stop: null, info: G.info() };
}

async function runRoute(browser, name, profile, shots) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: shots ? 2 : 1,
    hasTouch: true,
    isMobile: true,
  });
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('file://' + file);
  await page.waitForFunction(() => !!window.__game);
  // Живой цикл поработает немного (интро рисуется), затем — пошаговая симуляция.
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    window.__game.pause(true);
    window.__game.skipIntro();
  });
  const shot = async (label) => {
    if (!shots) return;
    await page.evaluate(() => window.__game.render());
    const p = path.join(outDir, `${label}.png`);
    await page.screenshot({ path: p });
    console.log(`  скриншот: tests/out/${label}.png`);
  };
  if (shots) {
    await page.evaluate(() => {
      window.__game.step(36);
    });
    await shot('1-start');
  }
  const route = ROUTES[name];
  const stopAt = shots ? ['firstPurchase', 'zone2', 'ally', 'victory'] : [];
  const labels = { firstPurchase: '2-first-purchase', zone2: '3-zone2', ally: '4-ally', victory: '5-victory' };
  let info = null;
  for (let i = 0; i < 2000; i++) {
    const r = await page.evaluate(botRun, { route, frames: 240, stopAt, profile });
    info = r.info;
    if (r.stop && labels[r.stop]) await shot(labels[r.stop]);
    if (r.stop === 'done' || r.stop === 'victory' || info.phase === 'won') break;
    if (info.playTime > 400) break;
  }
  // Немного «живого» прогона с реальным rAF, чтобы поймать ошибки отрисовки.
  await page.evaluate(() => window.__game.pause(false));
  await page.waitForTimeout(300);
  await page.close();
  return { info, errors };
}

/** Живая проверка ввода настоящими pointer-/key-событиями. */
async function inputChecks(browser) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('file://' + file);
  await page.waitForFunction(() => !!window.__game);
  await page.waitForTimeout(300);
  const res = [];
  const check = (name, ok, extra = '') => {
    res.push(ok);
    console.log(`  ${ok ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`);
  };
  // 1. Тап пропускает интро
  await page.mouse.click(195, 500);
  await page.waitForTimeout(100);
  check('тап пропускает интро', (await page.evaluate(() => window.__game.g.phase)) === 'play');
  // 2. Джойстик: палец вправо -> герой вправо по экрану (обратный поворот)
  // Смещение героя в мире, спроецированное на экран (не зависит от движения камеры).
  const drag = async (dx, dy) => {
    await page.evaluate(() => window.__game.teleport(160, 0));
    await page.waitForTimeout(250);
    await page.mouse.move(195, 640);
    await page.mouse.down();
    await page.mouse.move(195 + dx, 640 + dy, { steps: 4 });
    await page.waitForTimeout(450);
    await page.mouse.up();
    return page.evaluate(() => {
      const g = window.__game.g;
      const a = (25 * Math.PI) / 180;
      const du = g.hero.u - 160;
      const dv = g.hero.v;
      return { x: (du * Math.cos(a) + dv * Math.sin(a)) * g.cam.S, y: (-du * Math.sin(a) + dv * Math.cos(a)) * g.cam.S };
    });
  };
  let m = await drag(70, 0);
  check('палец вправо → герой вправо на экране', m.x > 30 && Math.abs(m.y) < m.x * 0.2, `dx=${m.x.toFixed(0)} dy=${m.y.toFixed(0)}`);
  m = await drag(0, -70);
  check('палец вверх → герой вверх на экране', m.y < -30 && Math.abs(m.x) < -m.y * 0.2, `dx=${m.x.toFixed(0)} dy=${m.y.toFixed(0)}`);
  // 3. Клавиатура
  await page.evaluate(() => window.__game.teleport(160, 0));
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(400);
  await page.keyboard.up('ArrowRight');
  const ku = await page.evaluate(() => window.__game.g.hero.u);
  check('стрелка вправо двигает героя', ku > 175, `u=${ku.toFixed(0)}`);
  // 4. Кнопка звука
  const r = await page.evaluate(() => window.__game.ui().sound);
  const before = await page.evaluate(() => window.__game.soundOn());
  await page.mouse.click(r.x + r.w / 2, r.y + r.h / 2);
  const after = await page.evaluate(() => window.__game.soundOn());
  check('кнопка звука переключает звук', before !== after);
  // 5. Победа и «Сыграть ещё раз»
  await page.evaluate(() => {
    const G = window.__game;
    G.give(5000);
    G.teleport(G.g.chest.u, G.g.chest.v + 40);
  });
  await page.waitForFunction(() => window.__game.ui().replay !== null, null, { timeout: 8000 });
  const rb = await page.evaluate(() => window.__game.ui().replay);
  await page.mouse.click(rb.x + rb.w / 2, rb.y + rb.h / 2);
  await page.waitForTimeout(100);
  const ph = await page.evaluate(() => ({ phase: window.__game.g.phase, money: window.__game.g.money }));
  check('«Сыграть ещё раз» перезапускает игру', ph.phase === 'intro' && ph.money === 0);
  check('нет ошибок в консоли', errors.length === 0, errors.join(' | '));
  await page.close();
  return res.every(Boolean);
}

const INTRO = 3.4;
const CARD = 1.6;
const browser = await chromium.launch();
let failed = false;
const results = {};
console.log('Проверка ввода');
if (!(await inputChecks(browser))) failed = true;
for (const name of Object.keys(ROUTES)) {
  for (const profile of ['novice', 'optimal']) {
    const shots = name === 'mixed' && profile === 'novice';
    const label = `${name}/${profile}`;
    console.log(`Маршрут «${name}» (${ROUTES[name].join(' → ')}), бот «${profile}»${shots ? ' + скриншоты' : ''}`);
    const { info, errors } = await runRoute(browser, name, profile, shots);
    // Полное прохождение: интро + игра до открытия сундука + задержка карточки победы.
    const full = INTRO + info.playTime + CARD;
    const expected = ROUTES[name].map((k, i) => `${i + 1}:${k}`).join(',');
    const routeOk = info.purchases.join(',') === expected;
    const ok = info.opened && routeOk && full <= MAX_T && errors.length === 0;
    results[label] = {
      full: +full.toFixed(1),
      play: +info.playTime.toFixed(1),
      opened: info.opened,
      purchases: info.purchases,
      trees: info.trees,
      earned: info.earned,
      errors,
    };
    console.log(
      `  сундук: ${info.opened ? 'открыт' : 'НЕ открыт'}, прохождение ${full.toFixed(1)} с (игра ${info.playTime.toFixed(1)} с), ` +
        `деревьев ${info.trees}, заработано ${info.earned}, покупки ${info.purchases.join(' ')}`,
    );
    if (errors.length) console.log('  ОШИБКИ КОНСОЛИ:\n   ' + errors.join('\n   '));
    if (!ok) {
      failed = true;
      console.log(`  ✗ провал (ожидалось: сундук открыт, покупки ${expected}, ≤ ${MAX_T} с, без ошибок)`);
    } else if (full < MIN_T) {
      console.log(`  ✓ пройдено, но быстрее цели ${MIN_T}–${MAX_T} с (бот играет без пауз и ошибок)`);
    } else console.log('  ✓ ок');
  }
}
await browser.close();
fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(results, null, 2));
process.exit(failed ? 1 : 0);
