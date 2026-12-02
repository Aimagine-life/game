// Скриншоты для карточки RuStore: 1080×1920 (9:16), с подписью сверху.
// Запуск: npm run build:test && node tests/store-shots.mjs   → docs/store/screens/01…06.jpg
// Сцены снимаются в тестовой сборке (нужен window.__game), бои ведёт бот из protobot.js.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = 'file:///' + path.join(root, 'dist-test', 'index.html').split(path.sep).join('/');
const outDir = path.join(root, 'docs', 'store', 'screens');
fs.mkdirSync(outDir, { recursive: true });
const botSrc = fs.readFileSync(path.join(root, 'tests', 'protobot.js'), 'utf8');

/** Сохранение «игрок прошёл два мира»: открыто много оружия, есть примочки и янтарь. */
const RICH = {
  coins: 18400,
  amber: 260,
  level: 24,
  xp: 0,
  stars: Object.fromEntries([...Array(15)].flatMap((_, i) => [[`w1-${i + 1}`, 3], [`w2-${i + 1}`, i < 12 ? 3 : 2]])),
  upg: { hp: 8, speed: 3, cash: 4 },
  weapon: 'zeus',
  wlv: { cone: 10, acorn: 8, bow: 6, resin: 6, saw: 7, slipper: 9, goose: 8, icicle: 6, zeus: 9, micro: 5, catbag: 4, nuke: 10, disco: 3 },
  gadgets: { hat_pot: 1, back_vacuum: 1, charm_acorn: 1 },
  gear: { head: 'hat_pot', back: 'back_vacuum', charm: null },
  stat: { tree: 54000, win: 37, boss: 3, bills: 9400000, perfect: 16, zenBest: 2820 },
  seen: ['shooter', 'slammer', 'spawner', 'boomer', 'wall', 'cache', 'waves', 'boss:Корневой Страж', 'boss:Гнилой Дуб', 'boss:Мухомор Двенадцатый', 'boss:Мухомор Тринадцатый'],
};

const SHOTS = [
  { name: '01', caption: null },
  { name: '02', caption: 'Лес сам себя не проредит' },
  { name: '03', caption: 'Кактус качался. Бобёр тоже' },
  { name: '04', caption: '20 видов оружия. Все экологичные' },
  { name: '05', caption: 'Три мира под нашей охраной' },
  { name: '06', caption: 'Янтарь — за прилежание' },
];

const browser = await chromium.launch();
const errors = [];
const page = await browser.newPage({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3 });
page.on('pageerror', (e) => errors.push(String(e)));
const raw = {};
const snap = async (name) => {
  await page.evaluate(() => window.__game?.render());
  raw[name] = await page.screenshot();
  console.log('  кадр', name);
};
const boot = async (query, save) => {
  await page.goto(file + query);
  await page.waitForFunction(() => !!window.__game);
  await page.evaluate((s) => {
    localStorage.clear();
    if (s) localStorage.setItem('lesoproryv.save.v1', JSON.stringify(s));
  }, save);
  await page.goto(file + query);
  await page.waitForFunction(() => !!window.__game);
  await page.addScriptTag({ content: botSrc });
  // лавки у игроков пока нет (биллинг не подключён): на скриншотах её тоже не показываем
  await page.evaluate(() => (window.__game.eco.store.storeFlags.closed = true));
};
/** Бот ведёт уровень, пока сцена не станет такой, как нужно. */
const playUntil = async (cond, limit = 600) => {
  for (let i = 0; i < limit; i++) {
    const ok = await page.evaluate(`(() => { window.__protoRun({ profile: 'skilled', frames: 12 }); const g = window.__game.g; const h = g.hero; return (${cond}); })()`);
    if (ok) return true;
  }
  return false;
};

// 01 — заставка с логотипом
await boot('?menu=1&splash', RICH);
await page.waitForTimeout(1400);
raw['01'] = await page.screenshot();

// 02 — бой во втором мире: ледяная и огненная волны
await boot('?level=w2-6', RICH);
await page.evaluate(() => {
  const G = window.__game;
  G.restart(11, 'w2-6');
  G.skipIntro();
  G.g.perks.waveFrost = 2;
  G.g.perks.waveFire = 2;
  window.__pb = undefined;
});
await playUntil('g.trees.filter((t) => t.frozenT > 1 && Math.hypot(t.u - h.u, t.v - h.v) < 260).length >= 3 && h.u > 500');
await snap('02');

// 03 — финальный босс третьего мира
await page.evaluate(() => {
  const G = window.__game;
  const w = G.WORLDS[G.WORLDS.length - 1];
  G.restart(20261201, w.levels[w.levels.length - 1]);
  G.skipIntro();
  window.__pb = undefined;
});
await playUntil('!!g.boss && g.boss.active && g.slams.some((x) => x.tree === g.boss && x.t > 0.5)', 1500);
await snap('03');

// 04 — мастерская: ядерная шишка на постаменте
await boot('?menu=1', RICH);
await page.evaluate(() => {
  const G = window.__game;
  G.map();
  G.g.panel = 'shop';
  G.g.shop.sel = 'nuke';
  G.step(40);
});
await snap('04');

// 05 — карта третьего мира
await page.evaluate(() => {
  const G = window.__game;
  G.g.panel = null;
  G.map();
  G.step(60);
});
await snap('05');

// 06 — награда: янтарь крупно
await page.evaluate(() => {
  const G = window.__game;
  G.reward({ amber: 120, coins: 2500 }, 'Сундук');
  G.step(240);
});
// число набегает по настоящим часам: ждём, пока досчитает
await page.waitForTimeout(3000);
await snap('06');

// подписи: полоса сверху и снимок игры под ней
const comp = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
await comp.setContent('<body style="margin:0"><canvas id=c width=1080 height=1920></canvas></body>');
for (const s of SHOTS) {
  const data = 'data:image/png;base64,' + raw[s.name].toString('base64');
  const jpg = await comp.evaluate(
    async ({ data, caption }) => {
      const c = document.getElementById('c').getContext('2d');
      const im = new Image();
      im.src = data;
      await im.decode();
      if (!caption) {
        c.drawImage(im, 0, 0, 1080, 1920);
      } else {
        const g = c.createLinearGradient(0, 0, 0, 1920);
        g.addColorStop(0, '#2c6b3a');
        g.addColorStop(1, '#173b22');
        c.fillStyle = g;
        c.fillRect(0, 0, 1080, 1920);
        // подпись: крупно, жёлтым с тёмной обводкой, как логотип игры
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        let size = 84;
        c.font = `900 ${size}px "Trebuchet MS", "Segoe UI", sans-serif`;
        while (c.measureText(caption).width > 980 && size > 40) c.font = `900 ${--size}px "Trebuchet MS", "Segoe UI", sans-serif`;
        c.lineJoin = 'round';
        c.lineWidth = size * 0.22;
        c.strokeStyle = '#2b1a0c';
        c.strokeText(caption, 540, 150);
        const tg = c.createLinearGradient(0, 150 - size / 2, 0, 150 + size / 2);
        tg.addColorStop(0, '#fff3a0');
        tg.addColorStop(0.55, '#ffc93a');
        tg.addColorStop(1, '#ff8a1e');
        c.fillStyle = tg;
        c.fillText(caption, 540, 150);
        // снимок: 9:16, по центру, скруглённый, с рамкой
        const h = 1920 - 300 - 40;
        const w = Math.round((h * 9) / 16);
        const x = (1080 - w) / 2;
        const y = 290;
        c.save();
        c.beginPath();
        c.roundRect(x, y, w, h, 44);
        c.clip();
        c.drawImage(im, x, y, w, h);
        c.restore();
        c.lineWidth = 8;
        c.strokeStyle = '#2b1a0c';
        c.beginPath();
        c.roundRect(x, y, w, h, 44);
        c.stroke();
      }
      return document.getElementById('c').toDataURL('image/jpeg', 0.9).split(',')[1];
    },
    { data, caption: s.caption },
  );
  const out = path.join(outDir, `${s.name}.jpg`);
  fs.writeFileSync(out, Buffer.from(jpg, 'base64'));
  console.log(out, Math.round(fs.statSync(out).size / 1024) + ' КБ');
}
await browser.close();
if (errors.length) {
  console.error('Ошибки в консоли:\n' + errors.join('\n'));
  process.exit(1);
}
