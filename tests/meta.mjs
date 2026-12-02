// Тест экономики и меты: кошелёк, календарь, задания, достижения, событие недели, реклама (включая «нет сети»
// и «закрыл раньше»), покупки в тестовом магазине, защита от перевода часов, сохранение.
// Запуск: npm run test:meta   (сборка dist-test, dev-хук window.__game)
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(root, 'dist-test', 'index.html');
if (!fs.existsSync(file)) {
  console.error('Нет dist-test/index.html — сначала `npx vite build --mode test`.');
  process.exit(1);
}
const DAY = 86400000;
const results = [];
const check = (name, ok, extra = '') => {
  results.push(ok);
  console.log(`  ${ok ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`);
};

const browser = await chromium.launch();
const errors = [];
async function fresh(query = '?menu=1', save = null) {
  const page = await browser.newPage({ viewport: { width: 393, height: 851 } });
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(pathToFileURL(file).href + query);
  await page.waitForFunction(() => !!window.__game);
  await page.evaluate((sv) => {
    localStorage.clear();
    if (sv) localStorage.setItem('lesoproryv.save.v1', JSON.stringify(sv));
  }, save);
  await page.reload();
  await page.waitForFunction(() => !!window.__game);
  await page.waitForTimeout(250);
  return page;
}
const tapZone = async (page, id) => {
  const r = await page.evaluate((zid) => window.__game.zones().find((z) => z.id === zid)?.r ?? null, id);
  if (!r) return false;
  await page.mouse.click(r.x + r.w / 2, r.y + r.h / 2);
  await page.waitForTimeout(160);
  return true;
};
const sv = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__game.g.save)));
const zoneIds = (page) => page.evaluate(() => window.__game.zones().map((z) => z.id));

// ---------- 1. Старт сессии и карта ----------
console.log('Сессия и карта');
{
  const page = await fresh();
  const s = await sv(page);
  check('первая сессия: счётчик, время первой сессии, три задания дня, событие недели', s.sessions === 1 && s.firstSeen > 0 && s.quests.list.length === 3 && s.event.id.includes('@'), `заданий ${s.quests.list.length}, событие ${s.event.id}`);
  const z = await zoneIds(page);
  check('на карте есть кнопки: каждый день, задания, событие, лавка, дзен', ['map.daily', 'map.quests', 'map.event', 'map.store', 'map.zen'].every((id) => z.includes(id)), z.join(','));
  await page.close();
}

// ---------- 2. Календарь входа и часы ----------
console.log('Календарь входа');
{
  const page = await fresh();
  await tapZone(page, 'map.daily');
  const before = await sv(page);
  const got1 = await page.evaluate(() => {
    const G = window.__game;
    return { st: G.eco.daily.dailyState(G.g.save), r: G.eco.daily.claimDaily(G.g.save, false), again: G.eco.daily.claimDaily(G.g.save, false) };
  });
  const after = await sv(page);
  check('награда дня выдаётся один раз в сутки', got1.st.ready && got1.r.coins === 100 && got1.again === null && after.coins === before.coins + 100, JSON.stringify(got1.r));
  const next = await page.evaluate((DAY) => {
    const G = window.__game;
    G.shiftClock(DAY);
    return { st: G.eco.daily.dailyState(G.g.save), r: G.eco.daily.claimDaily(G.g.save, true) };
  }, DAY);
  check('на следующий день — следующая награда, удвоение даёт вдвое', next.st.ready && next.st.index === 1 && next.r.coins === 300, JSON.stringify(next.r));
  const back = await page.evaluate((DAY) => {
    const G = window.__game;
    G.shiftClock(-3 * DAY);
    return { st: G.eco.daily.dailyState(G.g.save), r: G.eco.daily.claimDaily(G.g.save, false) };
  }, DAY);
  check('часы перевели назад — награда не выдаётся повторно', !back.st.ready && back.r === null);
  const cycle = await page.evaluate((DAY) => {
    const G = window.__game;
    G.shiftClock(3 * DAY);
    const out = [];
    for (let i = 0; i < 6; i++) {
      G.shiftClock(DAY);
      out.push(G.eco.daily.claimDaily(G.g.save, false));
    }
    return { out, count: G.g.save.daily.count, amber: G.g.save.amber };
  }, DAY);
  check('семь наград идут по кругу, седьмая — с янтарём', cycle.count === 8 && cycle.out[4].amber === 25 && cycle.out[5].coins === 100, `всего янтаря ${cycle.amber}`);
  await page.close();
}

// ---------- 3. Реклама: досмотрел, закрыл раньше, нет сети, премиум ----------
console.log('Реклама за награду');
{
  const page = await fresh();
  const run = (opts) =>
    page.evaluate(async (o) => {
      const G = window.__game;
      const s = G.g.save;
      G.adInstant(!!o.instant);
      G.adFail(!!o.fail);
      let rewarded = false;
      G.eco.ads.requestAd(s, o.placement, () => {
        rewarded = true;
      });
      await new Promise((r) => setTimeout(r, 250));
      return { rewarded, phase: G.adState.phase, reason: G.adState.reason, n: s.ads.n[o.placement] ?? 0 };
    }, opts);
  const ok = await run({ placement: 'double', instant: true });
  check('реклама досмотрена — награда выдана, показ засчитан', ok.rewarded && ok.phase === 'idle' && ok.n === 1, JSON.stringify(ok));
  const fail = await run({ placement: 'double', fail: true });
  check('реклама не загрузилась — награды нет, показано окно «не загрузилась»', !fail.rewarded && fail.phase === 'failed' && fail.reason === 'unavailable' && fail.n === 1, JSON.stringify(fail));
  const dismissed = await tapZone(page, 'adfail.ok');
  const afterFail = await page.evaluate(() => window.__game.adState.phase);
  check('окно закрывается кнопкой, игра идёт дальше', dismissed && afterFail === 'idle');
  // закрыл раньше времени
  await page.evaluate(() => {
    const G = window.__game;
    G.adInstant(false);
    G.adFail(false);
    window.__r = false;
    G.eco.ads.requestAd(G.g.save, 'double', () => {
      window.__r = true;
    });
  });
  await page.waitForTimeout(300);
  const showing = await page.evaluate(() => window.__game.adState.phase);
  const closedOk = await tapZone(page, 'ad.close');
  const early = await page.evaluate(() => ({ rewarded: window.__r, phase: window.__game.adState.phase, reason: window.__game.adState.reason }));
  check('реклама закрыта раньше времени — награды нет, игроку сказано почему', showing === 'showing' && closedOk && !early.rewarded && early.phase === 'failed' && early.reason === 'closed', JSON.stringify(early));
  await tapZone(page, 'adfail.ok');
  // загруженный ролик не показался (так бывает у настоящего SDK): это «не загрузилась», а не «закрыл сам»
  const noShow = await page.evaluate(() => {
    const ads = window.__game.eco.ads;
    let r = false;
    ads.setAdProvider({ name: 'stub', ready: () => true, show: (done) => done(false, true) });
    ads.requestAd(window.__game.g.save, 'double', () => {
      r = true;
    });
    ads.setAdProvider(ads.mockAds);
    return { r, phase: window.__game.adState.phase, reason: window.__game.adState.reason };
  });
  check('ролик не показался — награды нет, окно «не загрузилась»', !noShow.r && noShow.phase === 'failed' && noShow.reason === 'unavailable', JSON.stringify(noShow));
  await tapZone(page, 'adfail.ok');
  // лимит в сутки и пауза
  const lim = await page.evaluate(async () => {
    const G = window.__game;
    const s = G.g.save;
    G.adInstant(true);
    let n = 0;
    G.eco.ads.requestAd(s, 'chest', () => n++);
    await new Promise((r) => setTimeout(r, 250));
    G.eco.ads.requestAd(s, 'chest', () => n++);
    await new Promise((r) => setTimeout(r, 250));
    return { n, offer: G.eco.ads.adOffer(s, 'chest') };
  });
  check('сундук по таймеру: после показа — пауза', lim.n === 1 && !lim.offer.ok && lim.offer.reason === 'cooldown' && lim.offer.wait > 0, JSON.stringify(lim.offer));
  const prem = await page.evaluate(() => {
    const G = window.__game;
    const s = G.g.save;
    s.premium = true;
    G.adFail(true);
    let r = false;
    G.eco.ads.requestAd(s, 'reroll', () => {
      r = true;
    });
    return { r, phase: G.adState.phase };
  });
  check('премиум: награда сразу, без показа и даже без сети', prem.r && prem.phase === 'idle');
  await page.close();
}

// ---------- 4. Второй шанс в бою: без сети награды нет, игра не ломается ----------
console.log('Игра на паузе, пока идёт реклама');
{
  const page = await fresh('?level=w1-2', { coins: 0, level: 1, stars: { 'w1-1': 3 }, seen: ['shooter', 'slammer', 'spawner', 'boomer', 'wall', 'cache', 'waves'] });
  await page.evaluate(() => window.__game.skipIntro());
  await page.waitForTimeout(200);
  const o = await page.evaluate(async () => {
    const G = window.__game;
    const A = G.eco.ads;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    // поставщик как настоящий SDK: ролик показывает сам, окна-заглушки нет, ответ приходит позже
    let done = null;
    A.setAdProvider({ name: 'native', ready: () => true, show: (d) => (done = d) });
    A.requestAd(G.g.save, 'chest', () => {});
    const onAir = A.adState.onAir;
    const t0 = G.g.time;
    await sleep(400);
    const t1 = G.g.time;
    done(true, false);
    A.setAdProvider(A.mockAds);
    const after = A.adState.onAir;
    await sleep(300);
    return { onAir, stood: t1 === t0, after, runs: G.g.time > t1 };
  });
  check('пока идёт реклама, бой стоит; после неё идёт дальше', o.onAir && o.stood && !o.after && o.runs, JSON.stringify(o));
  await page.close();
}

console.log('Второй шанс за рекламу');
{
  const page = await fresh('?level=w1-6', { coins: 0, level: 1, xp: 0, stars: {}, upg: {}, seen: ['shooter', 'slammer', 'spawner', 'boomer', 'wall', 'cache', 'waves'] });
  await page.mouse.click(195, 500);
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const G = window.__game;
    G.skipIntro();
    G.g.hero.hp = 1;
    G.g.wall.active = true;
    G.g.wall.u = G.g.hero.u + 30;
    G.adFail(true);
  });
  await page.waitForFunction(() => window.__game.ui().revive !== null, null, { timeout: 15000 });
  const r = await page.evaluate(() => window.__game.ui().revive);
  await page.mouse.click(r.x + r.w / 2, r.y + r.h / 2);
  await page.waitForTimeout(300);
  const st1 = await page.evaluate(() => ({ phase: window.__game.g.phase, ad: window.__game.adState.phase }));
  check('нет сети: «Ещё шанс» не оживляет, показано окно', st1.phase === 'lost' && st1.ad === 'failed', JSON.stringify(st1));
  await tapZone(page, 'adfail.ok');
  await page.evaluate(() => {
    window.__game.adFail(false);
    window.__game.adInstant(true);
  });
  const r2 = await page.evaluate(() => window.__game.ui().revive);
  await page.mouse.click(r2.x + r2.w / 2, r2.y + r2.h / 2);
  await page.waitForTimeout(400);
  const st2 = await page.evaluate(() => ({ phase: window.__game.g.phase, hp: window.__game.g.hero.hp, revived: window.__game.g.revived }));
  check('реклама досмотрена: бобёр снова в игре', st2.phase === 'play' && st2.hp > 0 && st2.revived, JSON.stringify(st2));
  // победа после «Ещё шанса»: чертежи за поражение не прибавляются к чертежам за победу
  await page.evaluate(() => {
    const G = window.__game;
    G.g.wall.active = false;
    G.g.hero.hp = G.g.hero.maxHp;
    G.give(9000);
    G.teleport(G.g.chest.u, G.g.chest.v + 40);
  });
  await page.waitForFunction(() => window.__game.g.phase === 'won', null, { timeout: 20000 });
  const bp = await page.evaluate(() => {
    const G = window.__game;
    const sum = (m) => Object.values(m ?? {}).reduce((a, n) => a + n, 0);
    const B = G.CFG.blueprints;
    return { saved: sum(G.g.save.bp), shown: sum(G.g.result.bp), loot: G.g.loot.bp, want: B.base + G.g.result.stars + B.first };
  });
  check('после «Ещё шанса» чертежи за забег не задваиваются', bp.shown === bp.want && bp.saved === bp.want + bp.loot, JSON.stringify(bp));
  await page.close();
}
{
  // второй шанс за янтарь: работает без сети; не хватает янтаря — ведёт в лавку и ничего не списывает
  const page = await fresh('?level=w1-6', { coins: 0, amber: 10, level: 1, xp: 0, stars: {}, upg: {}, seen: ['shooter', 'slammer', 'spawner', 'boomer', 'wall', 'cache', 'waves'] });
  await page.mouse.click(195, 500);
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const G = window.__game;
    G.skipIntro();
    G.g.hero.hp = 1;
    G.g.wall.active = true;
    G.g.wall.u = G.g.hero.u + 30;
    G.adFail(true);
  });
  await page.waitForFunction(() => window.__game.zones().some((z) => z.id === 'lose.amber'), null, { timeout: 15000 });
  await tapZone(page, 'lose.amber');
  const poor = await page.evaluate(() => ({ phase: window.__game.g.phase, amber: window.__game.g.save.amber, zones: window.__game.zones().map((z) => z.id) }));
  check('янтаря не хватает: не оживляет, не списывает, открывает лавку', poor.phase === 'lost' && poor.amber === 10 && poor.zones.includes('store.buy.amber_s'), JSON.stringify({ phase: poor.phase, amber: poor.amber }));
  await page.evaluate(() => {
    window.__game.closePanel();
    window.__game.grant({ amber: 10 });
  });
  await page.waitForTimeout(200);
  await tapZone(page, 'lose.amber');
  await page.waitForTimeout(300);
  const paid = await page.evaluate(() => ({ phase: window.__game.g.phase, amber: window.__game.g.save.amber, revived: window.__game.g.revived, ads: window.__game.g.save.ads.n.revive ?? 0 }));
  check('второй шанс за янтарь: списано 15, бобёр в игре, без сети и без показа рекламы', paid.phase === 'play' && paid.revived && paid.amber === 5 && paid.ads === 0, JSON.stringify(paid));
  await page.close();
}

// ---------- 5. Лавка: тестовые покупки ----------
console.log('Лавка');
{
  const page = await fresh();
  await tapZone(page, 'map.store');
  const z = await zoneIds(page);
  check('в лавке есть набор, премиум и четыре пака янтаря', ['store.buy.starter', 'store.buy.premium', 'store.buy.amber_s', 'store.buy.amber_m', 'store.buy.amber_l', 'store.buy.amber_xl'].every((id) => z.includes(id)), z.join(','));
  const s0 = await sv(page);
  await tapZone(page, 'store.buy.amber_m');
  const pending = await page.evaluate(() => window.__game.storeState.pending);
  await tapZone(page, 'buy.cancel');
  const s1 = await sv(page);
  check('отмена покупки ничего не выдаёт', pending === 'amber_m' && s1.amber === s0.amber && !s1.bought.amber_m);
  await tapZone(page, 'store.buy.amber_m');
  await tapZone(page, 'buy.ok');
  const s2 = await sv(page);
  const popup = await zoneIds(page);
  check('подтверждённая покупка выдаёт янтарь и показывает «Получено»', s2.amber === s1.amber + 250 && s2.bought.amber_m === 1 && popup.includes('reward.ok'));
  await tapZone(page, 'reward.ok');
  await tapZone(page, 'store.buy.starter');
  await tapZone(page, 'buy.ok');
  await tapZone(page, 'reward.ok');
  const s3 = await sv(page);
  check('стартовый набор: янтарь, монеты, оружие и примочка', s3.amber === s2.amber + 300 && s3.coins === s2.coins + 3000 && s3.wlv.goose === 1 && s3.gadgets.hat_gold === 1, `янтарь ${s3.amber}, монеты ${s3.coins}`);
  const z2 = await zoneIds(page);
  check('стартовый набор покупается один раз', !z2.includes('store.buy.starter'));
  await tapZone(page, 'store.buy.premium');
  await tapZone(page, 'buy.ok');
  await tapZone(page, 'reward.ok');
  const s4 = await sv(page);
  check('премиум включается покупкой', s4.premium === true && s4.amber === s3.amber + 100);
  const late = await page.evaluate((DAY) => {
    const G = window.__game;
    G.g.save.bought = {};
    G.shiftClock(4 * DAY);
    return G.eco.store.starterLeft(G.g.save);
  }, DAY);
  check('через три дня стартовый набор больше не предлагается', late === 0);
  await page.close();
}

// ---------- 5а. Настоящий магазин: выдача ровно один раз и восстановление ----------
console.log('Магазин с номерами покупок (RuStore Pay)');
{
  const page = await fresh();
  // поставщик-заглушка с поведением RuStore Pay: номер покупки, подтверждение «выдано», список оплаченного
  const run = (steps) =>
    page.evaluate(async (steps) => {
      const G = window.__game;
      const st = G.eco.store;
      const s = G.g.save;
      const out = [];
      const shop = { paid: [], confirmed: [] };
      const restored = [];
      st.setRestoredHandler((got) => restored.push(got));
      st.setStoreProvider({
        name: 'stub-pay',
        price: () => '1 ₽',
        buy: (id, done) => done(true, `p-${id}-${shop.paid.length + 1}`),
        confirm: (pid) => shop.confirmed.push(pid),
        paid: async () => shop.paid.map((p) => ({ ...p, confirmed: shop.confirmed.includes(p.purchaseId) })),
      });
      for (const step of steps) {
        if (step.do === 'buy') await new Promise((r) => st.purchase(s, step.id, () => r()));
        if (step.do === 'paid') shop.paid.push({ id: step.id, purchaseId: step.purchaseId });
        if (step.do === 'confirm') shop.confirmed.push(step.purchaseId);
        if (step.do === 'wipe') Object.assign(s, { bought: {}, receipts: [], premium: false });
        if (step.do === 'restore') {
          st.restorePurchases(s);
          await new Promise((r) => setTimeout(r, 30));
        }
        out.push({ amber: s.amber, premium: s.premium, bought: { ...s.bought }, receipts: s.receipts.length, confirmed: shop.confirmed.length, restored: restored.length });
      }
      st.setStoreProvider(st.mockStore);
      return out;
    }, steps);

  const a = await run([{ do: 'buy', id: 'amber_s' }]);
  check('покупка с номером: янтарь выдан, квитанция записана, магазину сообщено «выдано»', a[0].amber === 80 && a[0].receipts === 1 && a[0].confirmed === 1, JSON.stringify(a[0]));

  // оплачено, пока игра была закрыта: магазин знает покупку, игра — нет
  const b = await run([{ do: 'paid', id: 'amber_m', purchaseId: 'x1' }, { do: 'restore' }, { do: 'restore' }]);
  check('оплаченное, пока игра была закрыта, выдаётся при сверке — и только один раз', b[1].amber - b[0].amber === 250 && b[2].amber === b[1].amber && b[1].restored === 1 && b[2].restored === 1, JSON.stringify(b));

  // выдали, а «выдано» до магазина не дошло: при сверке не выдаём второй раз, только повторяем подтверждение
  const c = await run([{ do: 'paid', id: 'amber_l', purchaseId: 'x2' }]);
  await page.evaluate(() => window.__game.g.save.receipts.push('x2'));
  const c2 = await run([{ do: 'paid', id: 'amber_l', purchaseId: 'x2' }, { do: 'restore' }]);
  check('выданная, но не подтверждённая покупка не выдаётся повторно', c2[1].amber === c[0].amber && c2[1].confirmed === 1, JSON.stringify(c2));

  // переустановка: сохранение пустое; разовый товар возвращается, расходуемый, уже выданный, — нет
  const d = await run([
    { do: 'paid', id: 'premium', purchaseId: 'x3' },
    { do: 'confirm', purchaseId: 'x3' },
    { do: 'paid', id: 'amber_xl', purchaseId: 'x4' },
    { do: 'confirm', purchaseId: 'x4' },
    { do: 'wipe' },
    { do: 'restore' },
  ]);
  check('после переустановки премиум восстанавливается, а выданный янтарь второй раз не приходит', d[5].premium === true && d[5].amber === d[4].amber + 100, JSON.stringify(d[5]));
  await page.close();
}

// ---------- 6. Задания, достижения, событие ----------
console.log('Задания, достижения, событие');
{
  const page = await fresh();
  const q = await page.evaluate(() => {
    const G = window.__game;
    const s = G.g.save;
    const E = G.eco.quests;
    const before = s.coins;
    for (const e of ['tree', 'win', 'bills', 'station', 'cache', 'stars', 'perfect', 'zen', 'weaponUp']) G.emit(e, 100000);
    const ready = s.quests.list.map((x) => E.questReady(x));
    const early = E.claimQuestChest(s);
    const got = s.quests.list.map((_, i) => E.claimQuest(s, i));
    const twice = E.claimQuest(s, 0);
    const chest = E.claimQuestChest(s);
    return { ready, early, got, twice, chest, coins: s.coins - before, amber: s.amber };
  });
  check('задания дня: выполняются событиями, награда один раз', q.ready.every(Boolean) && q.got.every(Boolean) && q.twice === null, JSON.stringify(q.got));
  check('сундук за все три задания — только после всех и один раз', q.early === null && q.chest && q.chest.amber === 5);
  const a = await page.evaluate(() => {
    const G = window.__game;
    const s = G.g.save;
    const A = G.eco.achievements;
    const st0 = A.achievementState(s, A.ACHIEVEMENT_BY_ID.lumber);
    const amber0 = s.amber;
    const r1 = A.claimAchievement(s, 'lumber');
    const st1 = A.achievementState(s, A.ACHIEVEMENT_BY_ID.lumber);
    return { st0, r1, st1, amber: s.amber - amber0, stat: s.stat.tree };
  });
  check('достижение: счётчик за всё время, ступени по очереди', a.st0.ready && a.r1.amber === 5 && a.st1.claimed === 1 && a.stat === 100000, `срублено ${a.stat}`);
  const ev = await page.evaluate(() => {
    const G = window.__game;
    const s = G.g.save;
    const E = G.eco.events;
    const def = E.eventOf(s);
    s.event.pts = 0;
    s.event.claimed = 0;
    G.emit(def.event, 4000, def.weapon ?? '');
    const pts = s.event.pts;
    const got = [];
    for (let i = 0; i < 7; i++) got.push(E.claimEvent(s));
    return { id: def.id, pts, claimed: s.event.claimed, got: got.filter(Boolean).length, milestones: def.milestones.length };
  });
  check('событие недели: очки идут, вехи забираются по порядку и по одному разу', ev.pts > 0 && ev.got === ev.claimed && ev.claimed >= 1, JSON.stringify(ev));
  // игра открыта на карте, часы ушли на неделю вперёд: задания и событие обновляются сами, без перезапуска
  const id0 = await page.evaluate((DAY) => {
    const id = window.__game.g.save.event.id;
    window.__game.shiftClock(7 * DAY);
    return id;
  }, DAY);
  await page.waitForTimeout(250);
  const week = await page.evaluate(() => {
    const G = window.__game;
    const s = G.g.save;
    return { id1: s.event.id, pts: s.event.pts, claimed: s.event.claimed, today: s.quests.day === G.eco.time.dayIndex(), fresh: s.quests.list.every((x) => x.n === 0 && !x.claimed) && !s.quests.chest };
  });
  check('новая неделя наступила при открытой игре — событие с нуля и новые задания без перезапуска', id0 !== week.id1 && week.pts === 0 && week.claimed === 0 && week.today && week.fresh, `${id0} → ${week.id1}`);
  // всё забрать, потом часы назад (или другой часовой пояс) и снова вперёд: второй раз ничего не выдаётся
  const back = await page.evaluate((DAY) => {
    const G = window.__game;
    const s = G.g.save;
    const { quests: Q, events: E } = G.eco;
    for (const e of ['tree', 'win', 'bills', 'station', 'cache', 'stars', 'perfect', 'zen', 'weaponUp']) G.emit(e, 100000);
    s.quests.list.forEach((_, i) => Q.claimQuest(s, i));
    Q.claimQuestChest(s);
    const def = E.eventOf(s);
    G.emit(def.event, 100000, def.weapon ?? '');
    while (E.claimEvent(s)) {}
    const snap = () => ({ day: s.quests.day, event: s.event.id, claimed: s.event.claimed, coins: s.coins, amber: s.amber });
    const a = snap();
    const again = () => s.quests.list.map((_, i) => Q.claimQuest(s, i)).filter(Boolean).length + (Q.claimQuestChest(s) ? 1 : 0) + (E.claimEvent(s) ? 1 : 0);
    let extra = 0;
    for (const shift of [-4 * 60000, -DAY, -5 * DAY, 6 * DAY + 4 * 60000]) {
      // сдвиги копятся: −4 минуты, −сутки, −6 суток (другие сутки и, возможно, другая неделя), затем обратно
      G.shiftClock(shift);
      G.newDay();
      extra += again();
    }
    return { a, b: snap(), extra };
  }, DAY);
  const typo = await page.evaluate((DAY) => {
    const G = window.__game;
    const s = G.g.save;
    const D = G.eco.daily;
    // часы когда-то стояли на годы вперёд (опечатка в годе): игрок успел забрать награду и посмотреть рекламу
    G.shiftClock(900 * DAY);
    G.newDay();
    D.claimDaily(s, false);
    s.ads.last.chest = G.eco.time.now();
    const far = { day: s.quests.day, week: s.event.id };
    const coins0 = s.coins;
    const amber0 = s.amber;
    // часы исправили
    G.shiftClock(-900 * DAY);
    G.newDay();
    const fixed = { day: s.quests.day, today: G.eco.time.dayIndex(), week: s.event.id, dailyNow: D.dailyState(s).ready, chestWait: G.eco.ads.adOffer(s, 'chest').wait, gift: s.coins - coins0 + (s.amber - amber0) };
    G.shiftClock(DAY);
    G.newDay();
    const next = D.dailyState(s).ready;
    G.shiftClock(-DAY);
    return { far, fixed, next, fixes: s.clockFixes };
  }, DAY);
  check('сохранение из далёкого будущего (опечатка в годе): ничего не выдано, но и не заморожено — завтра всё идёт как обычно', typo.fixes === 1 && typo.fixed.gift === 0 && !typo.fixed.dailyNow && typo.next && typo.fixed.day <= typo.fixed.today && typo.fixed.week !== typo.far.week && typo.fixed.chestWait <= 3 * 3600 * 1000, JSON.stringify(typo));
  // перевод часов туда-сюда большими прыжками наград не крутит: починок часов всего две за жизнь сохранения
  const spin = await page.evaluate((DAY) => {
    const G = window.__game;
    const s = G.g.save;
    const { daily: D, quests: Q, events: E } = G.eco;
    const grab = () => (D.claimDaily(s, true) ? 1 : 0) + s.quests.list.map((_, i) => Q.claimQuest(s, i)).filter(Boolean).length + (Q.claimQuestChest(s) ? 1 : 0) + (E.claimEvent(s) ? 1 : 0);
    G.shiftClock(DAY);
    G.newDay();
    grab();
    const coins0 = s.coins;
    const amber0 = s.amber;
    let got = 0;
    for (let i = 0; i < 10; i++) {
      for (const shift of [-30 * DAY, 30 * DAY]) {
        G.shiftClock(shift);
        G.newDay();
        got += grab();
      }
    }
    return { got, coins: s.coins - coins0, amber: s.amber - amber0, fixes: s.clockFixes };
  }, DAY);
  check('десять кругов «часы на месяц назад и обратно»: лишних наград не больше числа починок часов', spin.got <= 2 && spin.fixes <= 2, JSON.stringify(spin));
  check('часы назад и обратно: задания, сундук и вехи события второй раз не выдаются', back.extra === 0 && back.a.day === back.b.day && back.a.event === back.b.event && back.a.coins === back.b.coins && back.a.amber === back.b.amber, JSON.stringify(back));
  await page.close();
}

// ---------- 6а. Примочки и оружие недели ----------
console.log('Примочки и оружие недели');
{
  const page = await fresh();
  const tr = await page.evaluate((DAY) => {
    const G = window.__game;
    const s = G.g.save;
    const { events: E, meta: M, gear: Gr, wallet: W } = G.eco;
    // доматываем часы до недели, где дают подержать закрытое оружие
    let guard = 0;
    while ((!E.trialWeapon(s) || s.wlv[E.trialWeapon(s)] > 0) && guard++ < 10) {
      G.shiftClock(7 * DAY);
      G.newDay();
    }
    const id = E.trialWeapon(s);
    const lockedNo = M.equipWeapon(s, 'nuke');
    const took = M.equipWeapon(s, id, E.weaponUsable(s, id));
    const held = E.heldWeapon(s);
    // покупка примочки: списание через кошелёк, вещь сразу надета
    W.grant(s, { coins: 400 }, 'test');
    const coins0 = s.coins;
    const bought = Gr.buyGadget(s, 'hat_pot');
    const again = Gr.buyGadget(s, 'hat_pot');
    const noAmber = Gr.buyGadget(s, 'hat_gold');
    // досрочно за янтарь: только то, до чего бобёр не дорос, и только если янтаря хватает
    const early = M.earlyPrice('nuke').amber;
    const earlyPoor = M.unlockEarly(s, 'nuke');
    W.grant(s, { amber: early + 7 }, 'test');
    const earlyOk = M.unlockEarly(s, 'nuke');
    const inPaws = s.weapon;
    M.equipWeapon(s, id, E.weaponUsable(s, id));
    return { id, lockedNo, took, held, wlv: s.wlv[id], bought, again, noAmber, spent: coins0 - s.coins, head: s.gear.head, early, earlyPoor, earlyOk, amberLeft: s.amber, nuke: s.wlv.nuke, inPaws };
  }, DAY);
  check('оружие недели берётся в лапы закрытым, остальное закрытое — нет', tr.id && tr.wlv === 0 && tr.took && tr.held === tr.id && !tr.lockedNo, JSON.stringify(tr));
  check('примочка покупается один раз и сразу надета; янтарная без янтаря не продаётся', tr.bought && !tr.again && !tr.noAmber && tr.spent === 400 && tr.head === 'hat_pot', JSON.stringify(tr));
  check('оружие досрочно за янтарь: без янтаря — нет, с янтарём — открыто и списано ровно по цене', !tr.earlyPoor && tr.earlyOk && tr.nuke === 1 && tr.inPaws === 'nuke' && tr.amberLeft === 7 && tr.early >= 20, `цена ${tr.early}, осталось ${tr.amberLeft}`);
  // в бою: надетое на бобре, эффект действует, оружие недели в лапах
  await page.goto(pathToFileURL(file).href + '?level=w1-2');
  await page.waitForFunction(() => !!window.__game);
  const fight = await page.evaluate(() => {
    const G = window.__game;
    // страница открыта заново, часы игры вернулись к настоящим: неделя в сохранении впереди, и она не откатывается
    G.restart();
    const h = G.g.hero;
    return { weapon: h.weapon, head: h.gear.head, maxHp: h.maxHp, base: G.g.level.heroHp };
  });
  check('в бою: примочка на бобре и действует, оружие недели в лапах (и после возврата часов)', fight.weapon === tr.id && fight.head === 'hat_pot' && fight.maxHp >= fight.base + 20, JSON.stringify(fight));
  const gone = await page.evaluate((DAY) => {
    const G = window.__game;
    const E = G.eco.events;
    const s = G.g.save;
    const id = E.trialWeapon(s);
    // до недели из сохранения и дальше, пока оружие недели не сменится
    let guard = 0;
    while (E.trialWeapon(s) === id && guard++ < 30) {
      G.shiftClock(7 * DAY);
      G.newDay();
    }
    return { weapon: G.g.save.weapon, own: G.g.save.wlv[G.g.save.weapon] };
  }, DAY);
  check('неделя кончилась — чужое оружие вернулось на склад, в лапах своё', gone.weapon !== tr.id && gone.own > 0, JSON.stringify(gone));
  await page.close();
}

// ---------- 6б. Окно «Получено»: награда долетает до плашки ----------
console.log('Окно награды');
{
  const page = await fresh();
  const r0 = await page.evaluate(() => {
    const G = window.__game;
    const s = G.g.save;
    const before = { amber: s.amber, coins: s.coins };
    G.reward({ amber: 25, coins: 300 }, 'Проверка');
    return { before, real: { amber: s.amber, coins: s.coins }, shown: { amber: G.fx.shown('amber', s.amber), coins: G.fx.shown('coins', s.coins) } };
  });
  check('награда уже в кошельке, но плашки показывают прежнее число, пока окно открыто', r0.real.amber === r0.before.amber + 25 && r0.real.coins === r0.before.coins + 300 && r0.shown.amber === r0.before.amber && r0.shown.coins === r0.before.coins, JSON.stringify(r0));
  await page.waitForTimeout(500);
  const okTap = await tapZone(page, 'reward.ok');
  await page.waitForTimeout(1800);
  const r1 = await page.evaluate(() => {
    const G = window.__game;
    const s = G.g.save;
    return { amber: s.amber, shownAmber: G.fx.shown('amber', s.amber), coins: s.coins, shownCoins: G.fx.shown('coins', s.coins), busy: G.zones().some((z) => z.id === 'reward.ok') };
  });
  check('после «Забрать» награда долетает: плашки показывают настоящее число, окно закрыто', okTap && !r1.busy && r1.shownAmber === r1.amber && r1.shownCoins === r1.coins, JSON.stringify(r1));
  await page.close();
}

// ---------- 6в. Клады на уровне ----------
console.log('Клады');
{
  const page = await fresh('?level=w1-7&seed=7', { coins: 100, amber: 5, level: 12, xp: 0, stars: {}, upg: {}, seen: ['shooter', 'slammer', 'spawner', 'boomer', 'wall', 'cache', 'waves'] });
  const openAll = () =>
    page.evaluate(() => {
      const G = window.__game;
      G.pause(true);
      G.skipIntro();
      G.g.hero.maxHp = G.g.hero.hp = 99999;
      const s = G.g.save;
      const before = { coins: s.coins, amber: s.amber };
      const perks0 = Object.values(G.g.perks).reduce((a, b) => a + b, 0);
      const n = G.g.caches.length;
      for (const c of G.g.caches) {
        G.teleport(c.u - 10, c.v);
        G.advance(0.2);
        if (G.g.phase === 'info') G.closeInfo();
      }
      const res = { n, opened: G.g.caches.filter((c) => c.opened).length, phase: G.g.phase, coins: s.coins - before.coins, amber: s.amber - before.amber, loot: { ...G.g.loot }, perks: Object.values(G.g.perks).reduce((a, b) => a + b, 0) - perks0, stash: s.chests['w1-7'], lvCoins: G.g.level.coins };
      G.pause(false);
      return res;
    });
  const first = await openAll();
  check('клад — добыча без выбора: монеты и янтарь сразу в кошельке, случайный бонус на забег, окна выбора нет', first.n > 0 && first.opened === first.n && first.phase === 'play' && first.coins === first.loot.coins && first.coins >= first.n * 10 && first.coins < first.lvCoins && first.amber === first.n * 2 && first.perks === first.n, JSON.stringify(first));
  await page.evaluate(() => window.__game.restart(11, 'w1-7'));
  await page.waitForTimeout(200);
  const again = await openAll();
  // янтарь — за каждый клад отдельно: открыл в прошлый раз один, в этот — другой, янтарь положен за другой
  const each = await page.evaluate(() => {
    const G = window.__game;
    const s = G.g.save;
    // забег читает сохранение заново, поэтому сброс нужно записать
    s.chests['w1-7'] = 0;
    G.eco.meta.writeSave(s);
    const open = (i) => {
      G.restart(20 + i, 'w1-7');
      G.pause(true);
      G.skipIntro();
      G.g.hero.maxHp = G.g.hero.hp = 99999;
      const a0 = G.g.save.amber;
      const c = G.g.caches[i];
      G.teleport(c.u - 10, c.v);
      G.advance(0.2);
      if (G.g.phase === 'info') G.closeInfo();
      const d = G.g.save.amber - a0;
      G.pause(false);
      return d;
    };
    return { first1: open(1), first0: open(0), again0: open(0), mask: G.g.save.chests['w1-7'] };
  });
  check('янтарь — за каждый клад уровня отдельно: за новый клад дают, за уже открытый — нет', each.first1 === 2 && each.first0 === 2 && each.again0 === 0 && each.mask === 3, JSON.stringify(each));
  check('повторный забег: клады снова дают монеты и бонус, но янтарь — только за первое открытие', again.opened === again.n && again.coins > 0 && again.amber === 0 && again.stash === first.stash, JSON.stringify(again));
  await page.close();
}

// ---------- 6г. Значок на вкладке «Арсенал» ведёт к плитке ----------
console.log('Значки мастерской');
{
  const page = await fresh('?menu=1', { coins: 5000, amber: 0, level: 3, stars: { 'w1-1': 3 }, upg: { hp: 8, speed: 6, cash: 6 }, weapon: 'cone', wlv: { cone: 10, acorn: 2, bow: 3, resin: 1, saw: 1 }, bp: { acorn: 30, bow: 30, resin: 30, saw: 30 } });
  const o = await page.evaluate(() => {
    const G = window.__game;
    const s = G.g.save;
    const M = G.eco.meta;
    // в лапах — оружие на максимуме, новых по уровню бобра нет; остальное можно улучшить, но значок не нужен
    return { arsenal: M.shopOffers(s).arsenal, each: G.WEAPON_IDS.filter((id) => M.weaponOffer(s, id)), upgradableOthers: G.WEAPON_IDS.filter((id) => id !== s.weapon && M.canUpgradeWeapon(s, id)).length };
  });
  check('значок «Арсенала» горит, только если он есть хотя бы на одной плитке (то же условие)', JSON.stringify(o.arsenal) === JSON.stringify(o.each) && o.arsenal.length === 0 && o.upgradableOthers > 0, JSON.stringify(o));
  const p = await page.evaluate(() => {
    const G = window.__game;
    const s = G.g.save;
    s.weapon = 'acorn';
    return G.eco.meta.shopOffers(s).arsenal;
  });
  check('оружие в лапах можно улучшить — значок на вкладке и на его плитке', JSON.stringify(p) === JSON.stringify(['acorn']), JSON.stringify(p));
  await page.close();
}

console.log('Чертежи');
{
  const page = await fresh('?menu=1', { coins: 5000, level: 2, weapon: 'cone', wlv: { cone: 3, acorn: 1 } });
  const o = await page.evaluate(() => {
    const G = window.__game;
    const s = G.g.save;
    const { wallet: W, meta: M, blueprints: B } = G.eco;
    // чертежи случайного оружия: достаются кому-то из арсенала и видны в выданном
    const any = W.grant(s, { bpAny: 6 }, 'test');
    const anyIds = Object.keys(any.bp ?? {});
    const anyOk = anyIds.length === 1 && any.bp[anyIds[0]] === 6 && s.bp[anyIds[0]] >= 6;
    // улучшение: монет хватает, чертежей нет — нельзя; дали — можно, чертежи списаны
    s.bp = {};
    const noBp = M.canUpgradeWeapon(s, 'cone');
    const need = B.bpNeed(s, 'cone');
    W.grant(s, { bp: { cone: need + 2 } }, 'test');
    const up = M.upgradeWeapon(s, 'cone');
    // сборка: закрытое оружие не по уровню, 10 чертежей — собирается, в лапах
    W.grant(s, { bp: { eraser: 10 } }, 'test');
    const offer = M.weaponOffer(s, 'eraser');
    const asm = M.assembleWeapon(s, 'eraser');
    const again = M.assembleWeapon(s, 'eraser');
    // выбор чьи чертежи выпали детерминирован счётчиком бросков
    const a = { ...s, bp: {}, bpRolls: 5 };
    const b = { ...s, bp: {}, bpRolls: 5 };
    const same = B.pickBlueprint(a) === B.pickBlueprint(b);
    return { anyOk, noBp, up, cone: s.wlv.cone, coneBp: s.bp.cone, offer, asm, again, eraser: s.wlv.eraser, eraserBp: s.bp.eraser, weapon: s.weapon, same };
  });
  check('чертежи случайного оружия ложатся конкретному оружию и видны в выданном', o.anyOk, JSON.stringify(o));
  check('без чертежей оружие не улучшить, даже при монетах', o.noBp === false);
  check('улучшение списывает нужные чертежи', o.up && o.cone === 4 && o.coneBp === 2, JSON.stringify(o));
  check('10 чертежей закрытого оружия: значок, сборка бесплатно, сразу в лапах, второй раз нельзя', o.offer && o.asm && !o.again && o.eraser === 1 && o.eraserBp === 0 && o.weapon === 'eraser', JSON.stringify(o));
  check('чьи чертежи выпали — детерминировано', o.same);
  await page.reload();
  await page.waitForFunction(() => !!window.__game);
  const kept = await page.evaluate(() => ({ bp: window.__game.g.save.bp, rolls: window.__game.g.save.bpRolls }));
  check('чертежи и счётчик бросков переживают перезапуск', kept.bp.cone === 2 && kept.rolls >= 1, JSON.stringify(kept));
  await page.close();
}

console.log('Сундуки звёзд');
{
  const stars = {};
  for (let i = 1; i <= 15; i++) stars[`w1-${i}`] = i <= 7 ? 2 : 0;
  const page = await fresh('?menu=1', { coins: 0, amber: 0, level: 5, stars });
  const o = await page.evaluate(() => {
    const G = window.__game;
    const s = G.g.save;
    const C = G.eco.starchest;
    const w = G.WORLDS[0];
    const need = [0, 1, 2].map((i) => C.chestNeed(w, i));
    // 14 звёзд из 45: первый сундук (15) ещё закрыт
    const early = { ready: C.chestReady(s, w), got: C.claimStarChest(s, w) };
    s.stars['w1-8'] = 3;
    const ready = C.chestReady(s, w);
    const amber0 = s.amber;
    const coins0 = s.coins;
    const got = C.claimStarChest(s, w);
    const twice = C.claimStarChest(s, w);
    return { need, early, ready, got, twice, claimed: C.chestsClaimed(s, w), coins: s.coins - coins0, amber: s.amber - amber0 };
  });
  check('сундуки на трети, двух третях и всех звёздах мира', JSON.stringify(o.need) === '[15,30,45]', JSON.stringify(o.need));
  check('звёзд не хватает — сундук не забрать', !o.early.ready && o.early.got === null);
  check('набрал — забирается один раз, награда в кошельке', o.ready && o.got && o.coins === o.got.coins && o.twice === null && o.claimed === 1, JSON.stringify(o));
  await page.reload();
  await page.waitForFunction(() => !!window.__game);
  const kept = await page.evaluate(() => window.__game.g.save.starChests);
  check('забранные сундуки переживают перезапуск', kept.w1 === 1, JSON.stringify(kept));
  await page.close();
}

console.log('Лесопилка');
{
  const page = await fresh('?menu=1', { coins: 1000, amber: 0, level: 3 });
  const o = await page.evaluate(() => {
    const G = window.__game;
    const s = G.g.save;
    const { sawmill: M, time: T } = G.eco;
    const start = M.millStored(s);
    const badge0 = G.PANELS.mill.badge(G.g);
    T.shiftClock(2 * T.HOUR);
    const two = M.millStored(s);
    const badge1 = G.PANELS.mill.badge(G.g);
    // часы назад: ничего не копится и не отнимается сверх того, что было на момент записи
    T.shiftClock(-5 * T.HOUR);
    const back = M.millStored(s);
    T.shiftClock(3 * T.HOUR + 100 * T.HOUR);
    const capped = M.millStored(s);
    const cap = M.millCap(s);
    const c0 = s.coins;
    const got = M.collectMill(s);
    const again = M.collectMill(s);
    const coins = s.coins - c0;
    // улучшение: монеты списаны, накопленное осталось, выработка выросла
    T.shiftClock(T.HOUR);
    const before = M.millStored(s);
    const rate0 = M.millRate(s);
    s.coins = 5000;
    const up = M.upgradeMill(s);
    const after = M.millStored(s);
    return { start, badge0, two, badge1, back, capped, cap, got, again, coins, up, before, after, rate0, rate1: M.millRate(s), lvl: s.mill.lvl, coinsLeft: s.coins };
  });
  check('лесопилка копит по часам и зажигает значок, когда есть что забрать', o.start === 0 && !o.badge0 && o.two === 2 * o.rate0 && o.badge1, JSON.stringify(o));
  check('часы перевели назад — склад не растёт', o.back === 0, String(o.back));
  check('склад не больше вместимости', o.capped === o.cap, JSON.stringify(o));
  check('забрать: монеты в кошельке, второй раз пусто', o.got?.coins === o.cap && o.coins === o.cap && o.again === null, JSON.stringify(o));
  check('улучшение: монеты списаны, накопленное на месте, выработка выше', o.up && o.lvl === 2 && o.after === o.before && o.rate1 > o.rate0 && o.coinsLeft === 5000 - 800, JSON.stringify(o));
  await page.reload();
  await page.waitForFunction(() => !!window.__game);
  const kept = await page.evaluate(() => window.__game.g.save.mill);
  check('лесопилка переживает перезапуск', kept.lvl === 2 && kept.since > 0, JSON.stringify(kept));
  // часы вперёд → забрать → назад → вперёд: больше одного склада не выходит, отсчёт назад не уезжает
  const loop = await page.evaluate(() => {
    const G = window.__game;
    const s = G.g.save;
    const { sawmill: M, time: T } = G.eco;
    // после перезагрузки сдвиг часов теста сброшен, а записанный отсчёт остался в «будущем» — начинаем с сейчас
    s.mill.since = T.now();
    s.mill.bank = 0;
    const c0 = s.coins;
    T.shiftClock(30 * T.HOUR);
    const one = M.collectMill(s)?.coins ?? 0;
    T.shiftClock(-30 * T.HOUR);
    const back = M.collectMill(s);
    T.shiftClock(20 * T.HOUR);
    const later = M.millStored(s);
    G.eco.session.syncMeta(s);
    return { one, cap: M.millCap(s), back, later, gained: s.coins - c0, fixes: s.clockFixes };
  });
  check('перевод часов туда-обратно даёт не больше одного склада', loop.one === loop.cap && loop.back === null && loop.later === 0 && loop.gained === loop.cap, JSON.stringify(loop));
  await page.close();
}

// ---------- 7. Кошелёк и сохранение ----------
console.log('Кошелёк и сохранение');
{
  const page = await fresh();
  const w = await page.evaluate(() => {
    const G = window.__game;
    const s = G.g.save;
    const W = G.eco.wallet;
    const got = W.grant(s, { coins: 500, amber: 20, weapon: 'acorn', gadgets: ['hat_pot', 'нет-такой'] }, 'test');
    const dup = W.grant(s, { weapon: 'acorn', gadgets: ['hat_pot'] }, 'test');
    const poor = W.pay(s, { amber: 999 }, 'test');
    const paid = W.pay(s, { coins: 100, amber: 5 }, 'test');
    return { got, dup, poor, paid, coins: s.coins, amber: s.amber };
  });
  check('выдача: валюты, оружие, примочки; несуществующее отбрасывается', w.got.coins === 500 && w.got.amber === 20 && w.got.weapon === 'acorn' && w.got.gadgets.length === 1);
  check('повторное оружие превращается в его чертежи, повторная примочка — в монеты', !w.dup.weapon && !w.dup.gadgets && w.dup.coins > 0 && w.dup.bp?.acorn === 10, `компенсация ${w.dup.coins}, чертежи ${JSON.stringify(w.dup.bp)}`);
  check('трата: не хватает — ничего не списано; хватает — списано', !w.poor && w.paid && w.amber === 15);
  await page.reload();
  await page.waitForFunction(() => !!window.__game);
  const s = await sv(page);
  check('сохранение переживает перезапуск', s.amber === 15 && s.wlv.acorn === 1 && s.gadgets.hat_pot === 1 && s.sessions === 2);
  // битое сохранение не должно ломать игру
  await page.evaluate(() => localStorage.setItem('lesoproryv.save.v1', JSON.stringify({ coins: 'много', amber: -5, gadgets: { чужое: 1 }, gear: { head: 'back_safe' }, daily: 7, quests: { list: 'x' }, ads: null, event: { id: 5 }, stat: { tree: 'сто' } })));
  await page.reload();
  await page.waitForFunction(() => !!window.__game);
  const bad = await sv(page);
  check('битое сохранение читается без ошибок и без мусора', bad.coins === 0 && bad.amber === 0 && Object.keys(bad.gadgets).length === 0 && bad.gear.head === null && bad.quests.list.length === 3);
  await page.close();
}

check('нет ошибок в консоли', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((x) => !x).length;
console.log(failed ? `\nПровалено проверок: ${failed}` : '\nВсе проверки экономики пройдены');
process.exit(failed ? 1 : 0);
