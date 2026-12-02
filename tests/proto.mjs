// Тест игры (все миры из реестра + мета): ввод (карточки, «Ещё шанс», карта, мастерская,
// «Дальше»), звуки, прохождение всех уровней всех миров ботами, скриншоты.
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
const QUICK = process.env.QUICK === '1';

async function open(browser, query, dsf = 1) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: dsf });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('file://' + file + query);
  await page.waitForFunction(() => !!window.__game);
  await page.addScriptTag({ content: botSrc });
  return { page, errors };
}

const results = [];
const check = (name, ok, extra = '') => {
  results.push(ok);
  console.log(`  ${ok ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`);
};
const tap = async (page, sel) => {
  const r = await page.evaluate(sel);
  if (!r) return false;
  await page.mouse.click(r.x + r.w / 2, r.y + r.h / 2);
  await page.waitForTimeout(80);
  return true;
};

/**
 * Сохранение «как у игрока к уровню n» (n — сквозной номер: мир 2 — это 16…30): уровень бобра и покупки
 * в мастерской, которые обычно накоплены к этому месту. metaFor(1) — чистый старт.
 */
const metaFor = (n) => ({
  coins: 0,
  level: 1 + Math.floor((n - 1) * 0.7),
  xp: 0,
  stars: {},
  upg: { hp: Math.floor((n - 1) / 2), speed: 0, cash: Math.floor((n - 1) / 4) },
  weapon: 'cone',
  wlv: { cone: 1 + Math.floor((n - 1) / 2) },
});

/** Все окна-подсказки уже показаны (для тестов, где пауза помешала бы). */
const ALL_SEEN = ['shooter', 'slammer', 'spawner', 'boomer', 'wall', 'cache', 'waves', 'boss:Корневой Страж', 'boss:Гнилой Дуб'];

const browser = await chromium.launch();

// ---------- 1. Ввод на уровне: карточки и «Ещё шанс» ----------
console.log('Ввод на уровне');
{
  const { page, errors } = await open(browser, '?level=w1-6');
  await page.waitForTimeout(300);
  await page.mouse.click(195, 500); // пропустить интро
  // онбординг: новый враг — пауза и окно с картинкой
  await page.evaluate(() => {
    const G = window.__game;
    if (G.g.phase === 'info') G.closeInfo();
    G.g.save.seen = [];
    G.g.tipQueue.push('shooter');
  });
  await page.waitForFunction(() => window.__game.ui().info !== null, null, { timeout: 5000 });
  const p0 = await page.evaluate(() => ({ phase: window.__game.g.phase, t: window.__game.g.playTime }));
  await page.waitForTimeout(300);
  const p1 = await page.evaluate(() => window.__game.g.playTime);
  check('новый враг: игра на паузе, окно-подсказка', p0.phase === 'info' && p1 === p0.t);
  await tap(page, () => window.__game.ui().info);
  const p2 = await page.evaluate(() => ({ phase: window.__game.g.phase, seen: window.__game.g.save.seen, tip: !!window.__game.g.tip }));
  await page.evaluate(() => window.__game.g.tipQueue.push('shooter'));
  await page.waitForTimeout(150);
  const p3 = await page.evaluate(() => window.__game.g.phase);
  check('«Понятно» закрывает окно, второй раз не показывается', p2.phase === 'play' && p2.seen.includes('shooter') && p2.tip && p3 === 'play');
  await page.evaluate((all) => {
    window.__game.g.save.seen = all.slice();
  }, ALL_SEEN);
  // кнопка волны: не готова — ничего; готова — фронт уходит вперёд от бобра и бьёт тех, кто впереди
  await page.evaluate(() => {
    const g = window.__game.g;
    g.perks.waveFire = 1;
    g.waveCharge.waveFire = 0.2;
  });
  await page.waitForFunction(() => window.__game.ui().waves.length === 1, null, { timeout: 3000 });
  await tap(page, () => window.__game.ui().waves[0].r);
  const m0 = await page.evaluate(() => window.__game.g.waves.length);
  const before = await page.evaluate(() => {
    const G = window.__game;
    G.pause(true);
    G.g.waveCharge.waveFire = 1.5;
    const h = G.g.hero;
    const ahead = G.g.trees.filter((t) => t.state === 0 && t.u > h.u && t.u < h.u + 300);
    return { n: ahead.length, hp: ahead.reduce((a, t) => a + t.hp, 0), behind: G.g.trees.filter((t) => t.state === 0 && t.u < h.u - 60).reduce((a, t) => a + t.hp, 0) };
  });
  await tap(page, () => window.__game.ui().waves[0].r);
  const m1 = await page.evaluate(() => {
    const G = window.__game;
    const g = G.g;
    const w = g.waves[0];
    const cast = { n: g.waves.length, ch: g.waveCharge.waveFire, d: w ? w.u - g.hero.u : 999, joy: G.input.active };
    const h = g.hero;
    const u0 = h.u;
    G.advance(0.6);
    const ahead = g.trees.filter((t) => t.u > u0 && t.u < u0 + 300);
    const res = { ...cast, hp: ahead.filter((t) => t.state === 0).reduce((a, t) => a + t.hp, 0), behind: g.trees.filter((t) => t.state === 0 && t.u < u0 - 60).reduce((a, t) => a + t.hp, 0), front: g.waves[0] ? g.waves[0].u - u0 : -1 };
    G.pause(false);
    return res;
  });
  check('кнопка волны: пока круг не полон — нет, полон — фронт уходит вперёд от бобра', m0 === 0 && m1.n === 1 && m1.ch < 1 && m1.d <= 0 && !m1.joy, JSON.stringify(m1));
  check('волна бьёт тех, кто впереди, и не трогает тех, кто позади', before.n > 0 && m1.hp < before.hp && m1.behind === before.behind, `впереди ${before.hp} → ${m1.hp}, позади ${before.behind} → ${m1.behind}`);
  await page.evaluate(() => {
    const G = window.__game;
    G.g.perks.waveFire = 0;
    G.g.waves.length = 0;
    G.give(600);
    const p = G.g.stations[0].pads[0];
    G.teleport(p.u, p.v);
  });
  await page.waitForFunction(() => window.__game.ui().cards.length === 3, null, { timeout: 5000 });
  // станция сама улучшает оружие — выбрать «не то» и остаться со слабым оружием нельзя
  const up = await page.evaluate(() => ({ tier: window.__game.g.hero.level, cards: window.__game.g.choice.cards, bought: window.__game.g.stats.purchases.slice() }));
  check('станция сама улучшает оружие, карточки — бонус сверху', up.tier === 1 && up.bought[0] === 'weapon' && !up.cards.includes('weapon'), `ступень ${up.tier}, карточки ${up.cards.join(',')}`);
  await tap(page, () => window.__game.ui().cards[0]);
  const st = await page.evaluate(() => ({ phase: window.__game.g.phase, n: window.__game.g.stats.purchases.length }));
  check('тап по карточке применяет её', st.phase === 'play' && st.n === 2);
  await page.evaluate(() => {
    const g = window.__game.g;
    g.hero.hp = 1;
    g.wall.active = true;
    g.wall.u = g.hero.u + 30;
  });
  await page.waitForFunction(() => window.__game.ui().revive !== null, null, { timeout: 5000 });
  // второй шанс — за рекламу: тестовая реклама «досматривается» мгновенно
  await page.evaluate(() => window.__game.adInstant(true));
  await tap(page, () => window.__game.ui().revive);
  await page.waitForTimeout(250);
  const after = await page.evaluate(() => ({ phase: window.__game.g.phase, hp: window.__game.g.hero.hp, gap: window.__game.g.hero.u - window.__game.g.wall.u }));
  check('«Ещё шанс» возвращает в игру', after.phase === 'play' && after.hp > 50 && after.gap >= 400, `hp=${Math.round(after.hp)} gap=${Math.round(after.gap)}`);
  check('нет ошибок в консоли', errors.length === 0, errors.join(' | '));
  await page.close();
}

// ---------- 2. Карта мира, мастерская, «Дальше», сохранение ----------
console.log('Карта мира и мастерская');
{
  const { page, errors } = await open(browser, '?menu=1');
  await page.evaluate(() => localStorage.clear());
  await page.evaluate(() => window.__game.map());
  await page.waitForTimeout(200);
  const nodes = await page.evaluate(() => window.__game.ui().levels.map((l) => l.id));
  check('на карте открыт только первый уровень', nodes.length === 1 && nodes[0] === 'w1-1', nodes.join(','));
  // монеты для мастерской; окна-подсказки уже видены, чтобы быстрая победа не вставала на паузу
  await page.evaluate((all) => {
    const g = window.__game.g;
    g.save.coins = 700;
    g.save.level = 2;
    g.save.seen = all.slice();
  }, ALL_SEEN);
  await tap(page, () => window.__game.ui().shopBtn);
  // арсенал: выбрать закрытое оружие, открыть, улучшить, взять другое
  const sv = () => page.evaluate(() => ({ c: window.__game.g.save.coins, w: window.__game.g.save.weapon, wlv: { ...window.__game.g.save.wlv }, hp: window.__game.g.save.upg.hp }));
  const tiles = await page.evaluate(() => window.__game.ui().shopWeapons.length);
  check('арсенал: в коллекции 20 оружий', tiles === 20, String(tiles));
  await tap(page, () => window.__game.ui().shopWeapons.find((w) => w.id === 'acorn').r);
  const a0 = await sv();
  await tap(page, () => window.__game.ui().shopActs.find((a) => a.act === 'unlock')?.r);
  const a1 = await sv();
  check('арсенал: оружие открывается за монеты и сразу в лапах', a0.wlv.acorn === 0 && a1.wlv.acorn === 1 && a1.w === 'acorn' && a1.c === a0.c - 150, `монеты ${a0.c} → ${a1.c}`);
  // без чертежей улучшить нельзя, даже если монет хватает
  await tap(page, () => window.__game.ui().shopActs.find((a) => a.act === 'upgrade')?.r);
  const a1b = await sv();
  check('арсенал: без чертежей уровень не растёт и монеты целы', a1b.wlv.acorn === 1 && a1b.c === a1.c, `уровень ${a1b.wlv.acorn}`);
  await page.evaluate(() => (window.__game.g.save.bp.acorn = 5));
  await tap(page, () => window.__game.ui().shopActs.find((a) => a.act === 'upgrade')?.r);
  const a2 = await sv();
  const bpLeft = await page.evaluate(() => window.__game.g.save.bp.acorn);
  check('арсенал: уровень оружия растёт за монеты и чертежи', a2.wlv.acorn === 2 && a2.c < a1.c && bpLeft === 1, `монеты ${a1.c} → ${a2.c}, чертежей осталось ${bpLeft}`);
  await tap(page, () => window.__game.ui().shopWeapons.find((w) => w.id === 'cone').r);
  await tap(page, () => window.__game.ui().shopActs.find((a) => a.act === 'equip')?.r);
  const a3 = await sv();
  check('арсенал: «Взять» меняет оружие в лапах', a3.w === 'cone');
  await tap(page, () => window.__game.ui().shopWeapons.find((w) => w.id === 'eraser').r);
  // не по уровню: за монеты не открыть, досрочно — только за янтарь; янтаря нет — кнопка ведёт в лавку
  const locked = await page.evaluate(() => window.__game.ui().shopActs.map((a) => a.act));
  await tap(page, () => window.__game.ui().shopActs.find((a) => a.act === 'store')?.r);
  const a4 = await sv();
  const inStore = await page.evaluate(() => window.__game.zones().some((z) => z.id === 'store.buy.amber_s'));
  check('арсенал: оружие не по уровню за монеты не открыть, без янтаря кнопка ведёт в лавку', locked.join() === 'store' && a4.wlv.eraser === 0 && a4.c === a3.c && inStore, locked.join());
  await page.evaluate(() => window.__game.closePanel());
  await page.waitForTimeout(150);
  // набрал чертежей закрытого оружия — собирает его бесплатно, даже не дорос
  await tap(page, () => window.__game.ui().shopBtn);
  await page.evaluate(() => (window.__game.g.save.bp.eraser = 11));
  await tap(page, () => window.__game.ui().shopWeapons.find((w) => w.id === 'eraser').r);
  await tap(page, () => window.__game.ui().shopActs.find((a) => a.act === 'assemble')?.r);
  const a5 = await sv();
  const bpEr = await page.evaluate(() => window.__game.g.save.bp.eraser);
  check('арсенал: из 10 чертежей оружие собирается бесплатно и сразу в лапах', a5.wlv.eraser === 1 && a5.w === 'eraser' && a5.c === a4.c && bpEr === 1, `уровень ${a5.wlv.eraser}, чертежей ${bpEr}`);
  await page.evaluate(() => window.__game.closePanel());
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(outDir, 'm1-arsenal.png') });
  await tap(page, () => window.__game.ui().shopWeapons.find((w) => w.id === 'acorn').r);
  await tap(page, () => window.__game.ui().shopActs.find((a) => a.act === 'equip')?.r);
  // вкладка «Бобёр»: прокачка здоровья
  await tap(page, () => window.__game.ui().shopTabs.find((x) => x.id === 'beaver').r);
  const before = await sv();
  await tap(page, () => window.__game.ui().shopRows.find((r) => r.id === 'hp').r);
  const bought = await sv();
  check('мастерская: покупка за монеты', bought.hp === before.hp + 1 && bought.c < before.c, `монеты ${before.c} → ${bought.c}`);
  await page.screenshot({ path: path.join(outDir, 'm2-beaver.png') });
  await tap(page, () => window.__game.ui().shopClose);
  // старт уровня с карты
  await tap(page, () => window.__game.ui().levels[0].r);
  const lv = await page.evaluate(() => ({ id: window.__game.g.level.id, phase: window.__game.g.phase, maxHp: window.__game.g.hero.maxHp, weapon: window.__game.g.hero.weapon }));
  check('тап по уровню на карте запускает его, прокачка действует', lv.id === 'w1-1' && lv.phase === 'intro' && lv.maxHp === 117, `здоровье ${lv.maxHp}`);
  check('бобёр выходит на уровень с выбранным оружием', lv.weapon === 'acorn', lv.weapon);
  // быстрая победа -> звёзды, монеты, «Дальше»
  await page.evaluate(() => {
    const G = window.__game;
    G.skipIntro();
    G.give(5000);
    G.teleport(G.g.chest.u, G.g.chest.v + 40);
  });
  await page.waitForFunction(() => window.__game.ui().next !== null, null, { timeout: 8000 });
  const res = await page.evaluate(() => ({ r: window.__game.g.result, stars: window.__game.g.save.stars['w1-1'] }));
  check('победа даёт звёзды, монеты и опыт', res.r.win && res.r.stars >= 1 && res.r.coins > 0 && res.r.xp > 0 && res.stars >= 1, JSON.stringify(res.r));
  await page.screenshot({ path: path.join(outDir, 'm3-win.png') });
  await tap(page, () => window.__game.ui().next);
  const nxt = await page.evaluate(() => window.__game.g.level.id);
  check('«Дальше» запускает следующий уровень', nxt === 'w1-2', nxt);
  // прогресс сохраняется
  await page.reload();
  await page.waitForFunction(() => !!window.__game);
  const saved = await page.evaluate(() => window.__game.g.save);
  check('прогресс сохраняется после перезагрузки', saved.stars['w1-1'] >= 1 && saved.upg.hp === 1 && saved.weapon === 'acorn' && saved.wlv.acorn === 2);
  // старое сохранение: общие «Острые пули» и «Ловкие лапы» переходят в уровень Шишкострела
  await page.evaluate(() => localStorage.setItem('lesoproryv.save.v1', JSON.stringify({ coins: 5, level: 3, xp: 0, stars: {}, upg: { hp: 1, dmg: 4, rate: 2, speed: 0, cash: 0 } })));
  await page.reload();
  await page.waitForFunction(() => !!window.__game);
  const old = await page.evaluate(() => ({ s: window.__game.g.save, b: window.__game.g.bonus }));
  check('старое сохранение: урон и темп не потеряны', old.s.weapon === 'cone' && old.s.wlv.cone >= 4 && old.s.upg.hp === 1, `Шишкострел ур. ${old.s.wlv.cone}`);
  check('нет ошибок в консоли', errors.length === 0, errors.join(' | '));
  await page.close();
}

// ---------- 2б. Настройки громкости и журнал ----------
console.log('Настройки и журнал');
{
  const { page, errors } = await open(browser, '?level=w1-1');
  await page.evaluate((all) => {
    localStorage.clear();
    localStorage.setItem('lesoproryv.save.v1', JSON.stringify({ coins: 0, level: 1, xp: 0, stars: {}, upg: {}, seen: all }));
  }, ALL_SEEN);
  await page.reload();
  await page.waitForFunction(() => !!window.__game);
  await page.mouse.click(195, 500); // пропустить интро
  await page.waitForTimeout(400);
  // кнопка срабатывает при отпускании: пока палец на ней, она только выглядит нажатой
  const gear = await page.evaluate(() => window.__game.ui().sound);
  await page.mouse.move(gear.x + gear.w / 2, gear.y + gear.h / 2);
  await page.mouse.down();
  await page.waitForTimeout(150);
  const held = await page.evaluate(() => window.__game.ui().volume.length);
  await page.mouse.up();
  await page.waitForTimeout(150);
  const released = await page.evaluate(() => window.__game.ui().volume.length);
  check('кнопка срабатывает при отпускании, а не при касании', held === 0 && released === 2);
  const tracks = await page.evaluate(() => window.__game.ui().volume.map((v) => ({ kind: v.kind, x: v.x, w: v.w, y: v.r.y + v.r.h / 2 })));
  check('шестерёнка открывает настройки с двумя бегунками', tracks.length === 2 && tracks[0].kind === 'sfx' && tracks[1].kind === 'music');
  const t0 = await page.evaluate(() => window.__game.g.playTime);
  const m = tracks.find((v) => v.kind === 'music');
  await page.mouse.move(m.x + m.w * 0.7, m.y);
  await page.mouse.down();
  await page.mouse.move(m.x + m.w * 0.25, m.y, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('lesoproryv.settings.v1') ?? '{}'));
  const t1 = await page.evaluate(() => window.__game.g.playTime);
  check('бегунок музыки двигается пальцем и запоминается', Math.abs(saved.music - 0.25) < 0.03 && Math.abs(saved.sfx - 0.8) < 0.001, JSON.stringify(saved));
  check('пока настройки открыты, игра на паузе', t1 === t0);
  // ссылка на политику конфиденциальности (обязательна по правилам RuStore) открывает внешнюю страницу
  await page.evaluate(() => {
    window.__opened = [];
    window.open = (u) => {
      window.__opened.push(u);
      return null;
    };
  });
  await tap(page, () => window.__game.policyLink());
  await page.waitForTimeout(200);
  const opened = await page.evaluate(() => window.__opened);
  check('в настройках есть ссылка на политику конфиденциальности, она открывает страницу', opened.length === 1 && /^https:\/\/.+privacy\.html$/.test(opened[0]), JSON.stringify(opened));
  await tap(page, () => window.__game.ui().settingsClose);
  await page.waitForTimeout(400);
  const t2 = await page.evaluate(() => ({ t: window.__game.g.playTime, open: window.__game.ui().volume.length }));
  check('«Готово» закрывает настройки, игра продолжается', t2.t > t1 && t2.open === 0);
  const log = await page.evaluate(() => JSON.parse(localStorage.getItem('lesoproryv.log.v1') ?? '[]'));
  // оружейные бонусы есть у каждого оружия — свои по названию и действию
  const fit = await page.evaluate(() => {
    const G = window.__game;
    const g = G.g;
    const out = {};
    for (const weapon of ['micro', 'saw', 'cone', 'goose', 'zeus']) {
      g.hero.weapon = weapon;
      const seen = new Set();
      for (let i = 0; i < 300; i++) for (const c of G.rollCards()) seen.add(c);
      g.perks.ricochet = 0;
      g.perks.range = 0;
      const r0 = G.weaponRadius();
      const d0 = G.weaponRange();
      g.perks.ricochet = 1;
      const r1 = G.weaponRadius();
      g.perks.ricochet = 0;
      g.perks.range = 1;
      const d1 = G.weaponRange();
      g.perks.range = 0;
      out[weapon] = { offered: ['heavy', 'rapid', 'ricochet', 'range'].every((c) => seen.has(c)), titles: ['heavy', 'rapid', 'ricochet', 'range'].map((c) => G.cardTitle(c)), wider: r1 / r0, farther: d1 / d0 };
    }
    g.hero.weapon = 'cone';
    return out;
  });
  check('все четыре оружейных бонуса предлагаются любому оружию', Object.values(fit).every((f) => f.offered));
  const allTitles = Object.values(fit).flatMap((f) => f.titles);
  check('у каждого оружия свои названия бонусов', new Set(allTitles).size === allTitles.length && fit.micro.titles.join('|') === '900 ватт|Режим «Попкорн»|Дверца нараспашку|Шнур подлиннее', fit.micro.titles.join(' · '));
  check('«дальше и шире» у пилы — шире круг, у Шишкострела — рикошет (радиус тот же)', Math.abs(fit.saw.wider - 1.3) < 0.01 && fit.cone.wider === 1, `пила ×${fit.saw.wider.toFixed(2)}`);
  check('бонус дальности удлиняет любое оружие на 20%', Object.values(fit).every((f) => Math.abs(f.farther - 1.2) < 0.01));
  check('журнал пишет старт уровня и снимки боя', log.some((l) => l.includes(' level ') && l.includes('"id":"w1-1"')) && log.some((l) => l.includes(' snap ')), `записей: ${log.length}`);
  check('нет ошибок в консоли', errors.length === 0, errors.join(' | '));
  await page.close();
}

// ---------- 3. Звуки: у каждого оружия свой ----------
console.log('Звуки');
{
  const { page, errors } = await open(browser, '?level=w1-1');
  const snd = await page.evaluate(async () => {
    // игра на паузе: иначе её собственные звуки и музыка попадают в замер
    window.__game.pause(true);
    const out = [];
    for (const key of [0, 1, 2, 3, 'rocket', 'fuse', 'explosion', 'roar']) {
      const ctx = new OfflineAudioContext(1, 44100 * 0.9, 44100);
      window.__game.sfx.attachOffline(ctx);
      if (typeof key === 'number') window.__game.sfx.shot(key);
      else window.__game.sfx[key]();
      const d = (await ctx.startRendering()).getChannelData(0);
      let sum = 0;
      let zc = 0;
      for (let i = 1; i < d.length; i++) {
        sum += d[i] * d[i];
        if (d[i] >= 0 !== d[i - 1] >= 0) zc++;
      }
      out.push({ key, rms: Math.sqrt(sum / d.length), zc });
    }
    return out;
  });
  check('все звуки слышны', snd.every((s) => s.rms > 0.0008), snd.map((s) => `${s.key}:${s.rms.toFixed(4)}`).join(' '));
  const w = snd.slice(0, 4);
  const distinct = w.every((a, i) => w.every((b, j) => i === j || Math.abs(a.zc - b.zc) / Math.max(a.zc, b.zc) > 0.12 || Math.abs(a.rms - b.rms) / Math.max(a.rms, b.rms) > 0.2));
  check('звуки четырёх видов оружия различаются', distinct);
  check('нет ошибок в консоли', errors.length === 0, errors.join(' | '));
  await page.close();
}

// ---------- 4. Прохождение мира ботами ----------
const runBot = async (page, level, profile, seed, meta, shots = null) => {
  await page.evaluate(
    ({ level, seed, meta }) => {
      const G = window.__game;
      G.pause(true);
      localStorage.clear();
      if (meta) localStorage.setItem('lesoproryv.save.v1', JSON.stringify(meta));
      G.restart(seed, level);
      G.skipIntro();
      window.__pb = undefined;
    },
    { level, seed, meta },
  );
  const seen = {};
  for (let i = 0; i < 4000; i++) {
    if (shots) {
      const s = await page.evaluate(() => {
        const g = window.__game.g;
        const h = g.hero;
        const near = (u, v) => Math.hypot(u - h.u, v - h.v) < 220;
        return {
          tele: g.cones.some((c) => c.t > 0.4 && near(c.u1, c.v1)) || g.slams.some((x) => x.t > 0.45 && near(x.u, x.v)),
          cards: g.phase === 'cards' && g.choice && g.choice.t > 0.6,
          boss: !!g.boss && g.boss.active && g.slams.some((x) => x.tree === g.boss && x.t > 0.5),
          wave: g.waves.length > 0 && g.trees.some((t) => t.frozenT > 1 || t.stunT > 1),
          info: g.phase === 'info' && g.info.t > 0.5,
          won: g.phase === 'won' && g.winT > 1.6,
        };
      });
      for (const [k, name] of Object.entries(shots)) {
        if (s[k] && !seen[k]) {
          seen[k] = true;
          await page.evaluate(() => window.__game.render());
          await page.screenshot({ path: path.join(outDir, name + '.png') });
          console.log(`    скриншот: tests/out/${name}.png`);
        }
      }
    }
    await page.evaluate(
      ({ profile, frames, wait }) => {
        const g = window.__game.g;
        if (wait && g.phase === 'info' && g.info.t < 0.7) {
          window.__game.step(12);
          return;
        }
        if (wait && g.phase === 'cards' && g.choice.t < 0.7) {
          window.__game.step(12);
          return;
        }
        if (g.phase === 'won' || g.phase === 'lost') {
          window.__game.step(12);
          return;
        }
        window.__protoRun({ profile, frames, hold: wait ? 0.7 : 0 });
      },
      { profile, frames: shots ? 12 : 240, wait: !!shots },
    );
    const st = await page.evaluate(() => ({ phase: window.__game.g.phase, t: window.__game.g.playTime, winT: window.__game.g.winT, lostT: window.__game.g.lostT }));
    if ((st.phase === 'won' && st.winT > 2) || (st.phase === 'lost' && st.lostT > 1.5) || st.t > 300) break;
  }
  return page.evaluate(() => {
    const g = window.__game.g;
    return { win: g.chest.opened, t: g.playTime, dmg: Math.round(g.stats.dmgTaken) };
  });
};

// «С прокачкой» — сохранение, ожидаемое к этому уровню; «без прокачки» — то, с чем игрок входит в мир
// (для первого мира — чистый старт). Критерии одни для всех миров.
{
  const { page, errors } = await open(browser, '?level=w1-1');
  const worlds = await page.evaluate(() => window.__game.WORLDS.map((w) => ({ id: w.id, number: w.number, name: w.name, first: w.first, levels: w.levels.slice() })));
  const SEEDS = QUICK ? [20261201] : [20261201, 7, 42];
  for (const w of worlds) {
    console.log(`Мир ${w.number} «${w.name}»: все ${w.levels.length} уровней`);
    const entry = metaFor(w.first);
    let skilledNoMeta = 0;
    let careless = 0;
    let runs = 0;
    for (const [i, id] of w.levels.entries()) {
      const n = w.first + i;
      let wMeta = 0;
      let wNo = 0;
      let wCare = 0;
      for (const seed of SEEDS) {
        if ((await runBot(page, id, 'skilled', seed, metaFor(n))).win) wMeta++;
        if ((await runBot(page, id, 'skilled', seed, entry)).win) wNo++;
        if ((await runBot(page, id, 'careless', seed, entry)).win) wCare++;
      }
      skilledNoMeta += wNo;
      careless += wCare;
      runs += SEEDS.length;
      const ok = wMeta >= Math.ceil(SEEDS.length * 0.66);
      console.log(`  ${ok ? '✓' : '✗'} ${id.padEnd(6)} аккуратный с прокачкой ${wMeta}/${SEEDS.length} · без прокачки ${wNo}/${SEEDS.length} · беспечный ${wCare}/${SEEDS.length}`);
      results.push(ok);
    }
    check(`мир ${w.number}: без прокачки аккуратный проходит большинство уровней (≥70%)`, skilledNoMeta >= 0.7 * runs, `${skilledNoMeta}/${runs}`);
    check(`мир ${w.number}: умение решает — беспечный без прокачки выигрывает заметно реже`, careless <= skilledNoMeta * 0.5, `${careless}/${runs} против ${skilledNoMeta}/${runs}`);
  }
  check('нет ошибок в консоли', errors.length === 0, errors.join(' | '));
  await page.close();
}

// ---------- 5. Скриншоты ----------
console.log('Скриншоты');
{
  const { page, errors } = await open(browser, '?menu=1', 2);
  await page.evaluate(() => {
    localStorage.setItem(
      'lesoproryv.save.v1',
      JSON.stringify({ coins: 640, level: 4, xp: 120, stars: { 'w1-1': 3, 'w1-2': 3, 'w1-3': 2, 'w1-4': 2, 'w1-5': 1, 'w1-6': 2, 'w1-7': 1 }, upg: { hp: 2, dmg: 1, rate: 1, speed: 0, cash: 1 } }),
    );
    window.__game.map();
    window.__game.pause(true);
    window.__game.step(30);
    window.__game.render();
  });
  await page.screenshot({ path: path.join(outDir, 'm1-map.png') });
  await page.evaluate(() => {
    window.__game.g.panel = 'shop';
    window.__game.step(10);
    window.__game.render();
  });
  await page.screenshot({ path: path.join(outDir, 'm2-shop.png') });
  console.log('    скриншот: tests/out/m1-map.png, m2-shop.png');
  await runBot(page, 'w1-6', 'skilled', 20261201, metaFor(6), { info: 'p9-info', tele: 'p2-telegraph', cards: 'p3-cards' });
  // волны: выдаём ледяную волну, чтобы показать заморозку
  await page.evaluate(() => {
    const G = window.__game;
    G.restart(7, 'w1-9');
    G.skipIntro();
    G.g.save.seen = ['shooter', 'slammer', 'spawner', 'boomer', 'wall', 'cache', 'waves'];
    G.g.perks.waveFrost = 2;
    G.g.perks.waveFire = 1;
    window.__pb = undefined;
  });
  for (let i = 0; i < 300; i++) {
    const done = await page.evaluate(() => {
      window.__protoRun({ profile: 'skilled', frames: 12 });
      const g = window.__game.g;
      return g.trees.some((t) => t.frozenT > 1.5) && g.hero.u > 600;
    });
    if (done) break;
  }
  await page.evaluate(() => window.__game.render());
  await page.screenshot({ path: path.join(outDir, 'p7-waves.png') });
  // окно о волнах (новое умение)
  await page.evaluate(() => {
    const G = window.__game;
    G.g.save.seen = G.g.save.seen.filter((k) => k !== 'waves');
    G.g.tipQueue.push('waves');
    G.step(70);
    G.render();
  });
  await page.screenshot({ path: path.join(outDir, 'p10-waves-info.png') });
  await page.evaluate(() => window.__game.closeInfo());
  console.log('    скриншот: tests/out/p7-waves.png, p10-waves-info.png');
  await runBot(page, 'w1-15', 'skilled', 20261201, metaFor(15), { boss: 'p8-boss', won: 'p5-win' });
  // босс последнего мира из реестра
  const lastBoss = await page.evaluate(() => {
    const w = window.__game.WORLDS[window.__game.WORLDS.length - 1];
    return { id: w.levels[w.levels.length - 1], n: w.first + w.levels.length - 1 };
  });
  await runBot(page, lastBoss.id, 'skilled', 20261201, metaFor(lastBoss.n), { boss: 'p11-boss-last' });
  check('нет ошибок в консоли', errors.length === 0, errors.join(' | '));
  await page.close();
}

await browser.close();
process.exit(results.every(Boolean) ? 0 : 1);
