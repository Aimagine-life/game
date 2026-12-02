// Проверка реестров: виды деревьев, биомы, миры, уровни, а также мета — примочки, товары, награды, задания, достижения, события, реклама, панели. Новая запись не готова, пока этот тест не зелёный.
// Запуск: npm run test:content   (сборка dist-test с dev-хуком window.__game)
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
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

const results = [];
const check = (name, ok, extra = '') => {
  results.push(ok);
  console.log(`  ${ok ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`);
};
/** Список проблем → одна проверка: пусто — зелёная, иначе первые проблемы в пояснении. */
const checkList = (name, problems) => check(name, problems.length === 0, problems.slice(0, 6).join('; ') + (problems.length > 6 ? ` … ещё ${problems.length - 6}` : ''));

// ---------- 1. Исходники: никаких «если это вот этот биом» ----------
console.log('Исходники');
{
  const files = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.ts')) files.push(p);
    }
  };
  walk(path.join(root, 'src'));
  // сравнение номера биома с чем угодно, в любом порядке, и switch по нему
  const bad = [
    /biome\??\.index\s*(?:===|!==|==|!=|<=|>=|<|>)/,
    /(?:===|!==|==|!=|<=|>=|<|>)\s*[\w.?]*biome\??\.index\b/,
    /switch\s*\([^)]*biome\??\.index/,
  ];
  const hits = [];
  for (const f of files) {
    fs.readFileSync(f, 'utf8')
      .split(/\r?\n/)
      .forEach((line, i) => {
        if (bad.some((re) => re.test(line))) hits.push(`${path.relative(root, f)}:${i + 1}`);
      });
  }
  checkList(`в src/ нет сравнений с номером биома (${files.length} файлов)`, hits);
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto('file://' + file + '?level=w1-1');
await page.waitForFunction(() => !!window.__game);

// ---------- 2. Реестры: поля, id, рисунки ----------
const reg = await page.evaluate(() => {
  const G = window.__game;
  const COLOR = /^(#[0-9a-f]{6}|rgba?\([\d.,\s]+\))$/i;
  const out = { species: [], biomes: [], worlds: [], ids: {} };
  /** Рисует fn в холст с запасом вокруг спрайта: сколько точек нарисовано и сколько вылезло за спрайт. */
  const paint = (fn, w, h, ax, ay) => {
    const M = 40;
    const c = document.createElement('canvas');
    c.width = w + 2 * M;
    c.height = h + 2 * M;
    const ctx = c.getContext('2d');
    ctx.translate(ax + M, ay + M);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    fn(ctx);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let inside = 0;
    let outside = 0;
    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++) {
        if (d[(y * c.width + x) * 4 + 3] < 40) continue;
        if (x < M || x >= M + w || y < M || y >= M + h) outside++;
        else inside++;
      }
    }
    return { inside, outside };
  };
  const pal = (p) => !!p && ['base', 'dark', 'light', 'trunk'].every((k) => COLOR.test(p[k] ?? '')) && (p.fruit === undefined || COLOR.test(p.fruit));
  const OL = 2.2;
  for (const s of G.SPECIES) {
    const pics = s.variants.map((p) => paint((c) => s.draw(c, OL, p), 112, 136, 56, 116));
    out.species.push({ id: s.id, top: s.top, n: s.variants.length, pal: s.variants.every(pal), draw: typeof s.draw === 'function', pics });
  }
  /** Одинаковая форма записи с эталоном: те же ключи на всех уровнях, пустых строк и массивов нет. */
  const shape = (ref, x, at, bad) => {
    if (typeof ref === 'function') {
      if (typeof x !== 'function') bad.push(`${at}: нет функции`);
      return;
    }
    if (Array.isArray(ref)) {
      if (!Array.isArray(x) || !x.length) bad.push(`${at}: пустой список`);
      else if (typeof ref[0] === 'string') x.forEach((v, i) => shape(ref[0], v, `${at}[${i}]`, bad));
      return;
    }
    if (ref && typeof ref === 'object') {
      if (!x || typeof x !== 'object') return bad.push(`${at}: нет записи`);
      for (const k of Object.keys(ref)) shape(ref[k], x[k], `${at}.${k}`, bad);
      return;
    }
    if (typeof ref === 'string') {
      if (typeof x !== 'string' || !x.trim()) bad.push(`${at}: пустая строка`);
      else if (COLOR.test(ref) && !COLOR.test(x)) bad.push(`${at}: не цвет «${x}»`);
      return;
    }
    if (typeof ref === 'number' && !(typeof x === 'number' && Number.isFinite(x))) bad.push(`${at}: не число`);
  };
  const ref = G.BIOMES[0];
  for (const b of G.BIOMES) {
    const bad = [];
    // index и разрешённые индексы видов сравниваются отдельно
    const { index, zoneSpecies, decoSpecies, pictureSpecies, ...rest } = b;
    const { index: _i, zoneSpecies: _z, decoSpecies: _d, pictureSpecies: _p, ...refRest } = ref;
    shape(refRest, rest, b.id, bad);
    const looks = {};
    for (const role of G.ENEMY_ROLES) {
      const e = b.enemies[role];
      if (!e) {
        bad.push(`${b.id}: нет облика «${role}»`);
        continue;
      }
      if (!pal(e.palette)) bad.push(`${b.id}.${role}: палитра`);
      looks[role] = paint((c) => e.draw(c, OL, e.palette), 112, 136, 56, 116);
    }
    if (!pal(b.stump.palette)) bad.push(`${b.id}.stump: палитра`);
    looks.stump = paint((c) => b.stump.draw(c, OL, 0.5, -0.8), 112, 136, 56, 116);
    const B = b.boss;
    if (!pal(B.palette)) bad.push(`${b.id}.boss: палитра`);
    looks.boss = paint((c) => B.draw(c, OL, B.palette), B.sprite.w, B.sprite.h, B.sprite.ax, B.sprite.ay);
    for (const p of G.BOSS_PATTERNS) if (!(B.moves[p] ?? '').trim()) bad.push(`${b.id}.boss.moves.${p}: пусто`);
    looks.cone = paint((c) => b.fx.drawCone(c, OL), 40, 40, 20, 20);
    const nSp = G.SPECIES.length;
    const okIdx = (i) => Number.isInteger(i) && i >= 0 && i < nSp;
    if (b.zoneSpecies.length !== 3) bad.push(`${b.id}: зон с видами не 3`);
    b.zoneSpecies.forEach((w, z) => {
      if (!(w.reduce((a, x) => a + x, 0) > 0)) bad.push(`${b.id}: зона ${z} без деревьев`);
      if (w.length > nSp) bad.push(`${b.id}: зона ${z} ссылается за реестр видов`);
    });
    if (!b.decoSpecies.length || !b.decoSpecies.every(okIdx)) bad.push(`${b.id}: декоративные виды`);
    if (!b.pictureSpecies.every(okIdx)) bad.push(`${b.id}: виды для картинок`);
    out.biomes.push({ id: b.id, index, bad, looks, lookIds: G.ENEMY_ROLES.map((r) => b.enemies[r]?.id) });
  }
  out.biomeIndexOk = G.BIOMES.every((b, i) => b.index === i);
  for (const w of G.WORLDS) {
    const lv = w.levels.map((id) => G.LEVELS[id]);
    out.worlds.push({
      id: w.id,
      number: w.number,
      name: w.name,
      first: w.first,
      biome: G.BIOMES.includes(w.biome) ? w.biome.id : null,
      plan: w.plan.length,
      levels: w.levels.slice(),
      missing: w.levels.filter((id) => !G.LEVELS[id]),
      bosses: lv.map((l) => (l?.boss ? (l.boss.scale < 1 ? 'mini' : 'boss') : '')),
      bossNames: lv.filter((l) => l?.boss).map((l) => l.boss.name),
      walls: w.plan.every((r) => r.wall === null || !!w.tune.walls[r.wall]),
      biomeOfLevels: lv.every((l) => l && l.biome === w.biome && l.world === w.id),
      next: lv.map((l) => l?.next ?? null),
    });
  }
  out.levelIds = Object.keys(G.LEVELS);
  return out;
});

console.log('Виды деревьев');
{
  const ids = reg.species.map((s) => s.id);
  checkList('id видов не повторяются', ids.filter((x, i) => ids.indexOf(x) !== i));
  checkList(
    'у каждого вида есть рисунок, палитры и высота',
    reg.species.filter((s) => !s.draw || !s.n || !s.pal || !(s.top > 0)).map((s) => s.id),
  );
  checkList(
    'каждый вариант каждого вида рисуется и помещается в спрайт',
    reg.species.flatMap((s) => s.pics.map((p, i) => (p.inside < 400 || p.outside > 0 ? `${s.id}[${i}] ${p.inside}/${p.outside}` : null)).filter(Boolean)),
  );
}

console.log('Биомы');
{
  const ids = reg.biomes.map((b) => b.id);
  checkList('id биомов не повторяются', ids.filter((x, i) => ids.indexOf(x) !== i));
  check('index биома — порядковый номер в реестре', reg.biomeIndexOk);
  checkList('у каждого биома заполнены облики четырёх врагов, пня и босса, все цвета и тексты', reg.biomes.flatMap((b) => b.bad));
  checkList(
    'облики врагов, пня, босса и снаряда рисуются и помещаются в спрайт',
    reg.biomes.flatMap((b) => Object.entries(b.looks).map(([k, p]) => (p.inside < (k === 'cone' ? 60 : 400) || p.outside > 0 ? `${b.id}.${k} ${p.inside}/${p.outside}` : null)).filter(Boolean)),
  );
  // облик Поросли: цвета есть, вырост рисуется (хоть что-то попадает на холст), у разных биомов он разный
  const walls = await page.evaluate(() =>
    window.__game.BIOMES.map((b) => {
      const w = b.wall;
      const bad = [];
      for (const k of ['body', 'edge', 'eye']) if (!/^#[0-9a-f]{6}$/i.test(w?.[k] ?? '')) bad.push(`${b.id}: нет цвета ${k}`);
      if (!(w?.sparks?.length > 0)) bad.push(`${b.id}: нет искр`);
      let ink = 0;
      if (typeof w?.drawSprout !== 'function') bad.push(`${b.id}: нет рисунка выроста`);
      else {
        const c = document.createElement('canvas');
        c.width = c.height = 120;
        const x = c.getContext('2d');
        x.translate(60, 110);
        w.drawSprout(x, 60, 6, 1, 1);
        const d = x.getImageData(0, 0, 120, 120).data;
        for (let i = 3; i < d.length; i += 4) if (d[i] > 40) ink++;
        if (ink < 150) bad.push(`${b.id}: вырост почти не виден (${ink})`);
      }
      return { id: b.id, bad, key: `${w?.body}/${w?.edge}/${ink}` };
    }),
  );
  checkList('у каждого биома свой облик Поросли: цвета, искры, вырост рисуется', [...walls.flatMap((w) => w.bad), ...walls.filter((w, i) => walls.findIndex((o) => o.key === w.key) !== i).map((w) => `${w.id}: облик совпадает с другим биомом`)]);
  const lookIds = reg.biomes.flatMap((b) => b.lookIds);
  checkList('ключи окон-подсказок врагов не повторяются между биомами', lookIds.filter((x, i) => lookIds.indexOf(x) !== i));
}

console.log('Миры');
{
  const ids = reg.worlds.map((w) => w.id);
  checkList('id миров не повторяются', ids.filter((x, i) => ids.indexOf(x) !== i));
  const lv = reg.worlds.flatMap((w) => w.levels);
  checkList('id уровней не повторяются', lv.filter((x, i) => lv.indexOf(x) !== i));
  checkList('номера миров идут по порядку', reg.worlds.filter((w, i) => w.number !== i + 1).map((w) => w.id));
  checkList(
    'у каждого мира ровно 15 уровней, все есть в LEVELS',
    reg.worlds.filter((w) => w.plan !== 15 || w.levels.length !== 15 || w.missing.length).map((w) => `${w.id}: ${w.plan}/${w.levels.length} ${w.missing.join(',')}`),
  );
  checkList(
    'мини-босс на 8-м уровне, босс на 15-м, на остальных боссов нет',
    reg.worlds.filter((w) => w.bosses.some((b, i) => b !== (i === 7 ? 'mini' : i === 14 ? 'boss' : ''))).map((w) => `${w.id}: ${w.bosses.map((b, i) => b && `${i + 1}:${b}`).filter(Boolean).join(' ')}`),
  );
  const names = reg.worlds.flatMap((w) => w.bossNames);
  checkList('имена боссов не повторяются (по ним запоминается окно-подсказка)', names.filter((x, i) => names.indexOf(x) !== i));
  checkList('биом мира есть в реестре, уровни мира в его биоме', reg.worlds.filter((w) => !w.biome || !w.biomeOfLevels).map((w) => w.id));
  checkList('план ссылается только на существующие стены Поросли', reg.worlds.filter((w) => !w.walls).map((w) => w.id));
  let first = 1;
  const seq = [];
  reg.worlds.forEach((w, wi) => {
    if (w.first !== first) seq.push(`${w.id}: first ${w.first} ≠ ${first}`);
    first += w.levels.length;
    w.next.forEach((n, i) => {
      const want = i < w.levels.length - 1 ? w.levels[i + 1] : (reg.worlds[wi + 1]?.levels[0] ?? null);
      if (n !== want) seq.push(`${w.levels[i]} → ${n} (нужно ${want})`);
    });
  });
  checkList('«Дальше» ведёт по порядку, после босса — в следующий мир; сквозные номера без дыр', seq);
}

// ---------- 3. Открытие миров ----------
console.log('Открытие миров');
{
  const r = await page.evaluate(() => {
    const G = window.__game;
    const [w1, w2] = G.WORLDS;
    const last1 = w1.levels[w1.levels.length - 1];
    const pre = Object.fromEntries(w1.levels.slice(0, -1).map((id) => [id, 3]));
    return {
      w1: G.worldUnlocked({ stars: {} }, w1),
      w2empty: G.worldUnlocked({ stars: {} }, w2),
      w2pre: G.worldUnlocked({ stars: pre }, w2),
      w2won: G.worldUnlocked({ stars: { ...pre, [last1]: 1 } }, w2),
    };
  });
  check('первый мир открыт всегда', r.w1);
  check('второй мир закрыт, пока не побеждён босс первого', !r.w2empty && !r.w2pre, JSON.stringify(r));
  check('второй мир открывается победой над боссом первого', r.w2won);
}

// ---------- 4. Каждый уровень строится, генерируется и рисуется ----------
console.log('Уровни');
{
  const problems = [];
  const stats = [];
  for (const w of reg.worlds) {
    for (const id of w.levels) {
      for (const seed of [20261201, 7]) {
        const r = await page.evaluate(
          ({ id, seed }) => {
            const G = window.__game;
            G.pause(true);
            localStorage.clear();
            G.restart(seed, id);
            G.skipIntro();
            const g = G.g;
            const L = g.level;
            const hw = G.CFG.path.halfWidth;
            const bad = [];
            if (L.id !== id) bad.push(`запущен ${L.id}`);
            const alive = g.trees.filter((t) => t.state === 0);
            if (alive.length < 60) bad.push(`деревьев ${alive.length}`);
            if (!g.deco.length) bad.push('нет декоративной чащи');
            const onPath = (u, v) => u > 0 && u < L.length && Math.abs(v) <= hw;
            g.stations.forEach((st, i) => {
              if (!onPath(st.u, 0) || st.u >= L.chest.u) bad.push(`станция ${i + 1} u=${st.u}`);
            });
            if (!onPath(L.chest.u, L.chest.v)) bad.push(`сундук u=${L.chest.u} v=${L.chest.v}`);
            for (const [u, v] of L.caches) if (!onPath(u, v)) bad.push(`тайник ${u},${v}`);
            if (L.boss && (!g.boss || !onPath(g.boss.u, g.boss.v))) bad.push('босс не на тропе');
            const plan = G.WORLDS.find((x) => x.id === L.world).plan[L.number - 1];
            const wantEnemies = plan.en.some((m) => m.some((x) => x > 0));
            const enemies = g.trees.filter((t) => t.kind !== 0);
            if (wantEnemies && !enemies.length) bad.push('нет врагов');
            if (enemies.some((t) => t.variant !== L.biome.index)) bad.push('враг не в облике своего биома');
            // пара секунд боя и кадр: рисунки биома в деле
            G.setMoveWorld(1, 0);
            G.advance(2);
            G.setMove(null);
            G.render();
            return { bad, n: alive.length, en: enemies.length, st: g.stations.length };
          },
          { id, seed },
        );
        for (const b of r.bad) problems.push(`${id}/${seed}: ${b}`);
        if (seed === 7) stats.push(`${id}:${r.n}/${r.en}`);
      }
    }
  }
  checkList(`каждый уровень каждого мира строится: деревья есть, станции, тайники и сундук на тропе (${reg.worlds.reduce((a, w) => a + w.levels.length, 0)} уровней × 2 сида)`, problems);
  console.log(`    деревьев/врагов (сид 7): ${stats.join(' ')}`);
}

// ---------- Мета: примочки, товары, награды, задания, достижения, события, реклама, панели ----------
console.log('Реестры меты');
{
  const meta = await page.evaluate(() => {
    const G = window.__game;
    const E = G.eco;
    const bad = { gadgets: [], rewards: [], products: [], quests: [], ach: [], events: [], ads: [], panels: [] };
    const dup = (list, where) => {
      const seen = new Set();
      for (const x of list) {
        if (seen.has(x.id)) bad[where].push(`повтор id ${x.id}`);
        seen.add(x.id);
      }
    };
    const gadgetIds = new Set(G.GADGETS.map((d) => d.id));
    // награда ссылается только на существующее и не бывает пустой
    const reward = (r, where) => {
      if (!r || !E.wallet.rewardText(r)) bad.rewards.push(`${where}: пустая награда`);
      if (r?.weapon && !G.WEAPONS[r.weapon]) bad.rewards.push(`${where}: нет оружия ${r.weapon}`);
      for (const id of r?.gadgets ?? []) {
        if (!gadgetIds.has(id)) bad.rewards.push(`${where}: нет примочки ${id}`);
      }
      for (const k of ['coins', 'amber', 'xp', 'bpAny']) if (r?.[k] !== undefined && !(r[k] > 0)) bad.rewards.push(`${where}: ${k} не положительное`);
      for (const [id, n] of Object.entries(r?.bp ?? {})) if (!G.WEAPONS[id] || !(n > 0)) bad.rewards.push(`${where}: чертежи ${id} × ${n}`);
    };

    dup(G.GADGETS, 'gadgets');
    for (const d of G.GADGETS) {
      if (!['head', 'back', 'charm'].includes(d.slot)) bad.gadgets.push(`${d.id}: слот ${d.slot}`);
      if (!d.name || !d.joke || !d.how) bad.gadgets.push(`${d.id}: нет названия, шутки или описания`);
      if (!Object.values(d.fx ?? {}).some((v) => v > 0)) bad.gadgets.push(`${d.id}: нет эффекта`);
      if (!G.hasGadgetArt(d.id)) bad.gadgets.push(`${d.id}: нет рисунка`);
      if (!((d.cost?.coins ?? 0) > 0) === !((d.cost?.amber ?? 0) > 0)) bad.gadgets.push(`${d.id}: цена должна быть одной валютой и больше нуля`);
    }

    dup(E.store.PRODUCTS, 'products');
    for (const p of E.store.PRODUCTS) {
      if (!p.name || !p.desc || !p.price) bad.products.push(`${p.id}: нет названия, описания или цены`);
      reward(p.reward, `товар ${p.id}`);
    }
    E.daily.CALENDAR.forEach((r, i) => reward(r, `календарь, день ${i + 1}`));
    G.WORLDS.forEach((w) => {
      if (!w.chests?.length) bad.rewards.push(`мир ${w.id}: нет сундуков звёзд`);
      (w.chests ?? []).forEach((r, i) => reward(r, `мир ${w.id}, сундук звёзд ${i + 1}`));
    });
    reward(E.quests.QUEST_CHEST, 'сундук заданий');

    dup(E.quests.QUESTS, 'quests');
    for (const q of E.quests.QUESTS) {
      if (!(q.goal > 0) || !q.text(q.goal)) bad.quests.push(`${q.id}: нет цели или текста`);
      reward(q.reward, `задание ${q.id}`);
    }
    if (new Set(E.quests.QUESTS.map((q) => q.event)).size < E.quests.QUESTS_PER_DAY) bad.quests.push('разных событий меньше, чем заданий в день');

    dup(E.achievements.ACHIEVEMENTS, 'ach');
    for (const a of E.achievements.ACHIEVEMENTS) {
      if (!a.name || !a.tiers.length) bad.ach.push(`${a.id}: нет названия или ступеней`);
      if (a.tiers.some((t, i) => !(t > 0) || (i > 0 && t <= a.tiers[i - 1]))) bad.ach.push(`${a.id}: ступени не по возрастанию`);
      if (a.tiers.some((t) => !a.text(t))) bad.ach.push(`${a.id}: нет текста ступени`);
      if (typeof a.value(G.g.save) !== 'number') bad.ach.push(`${a.id}: счётчик не число`);
    }

    dup(E.events.EVENTS, 'events');
    for (const ev of E.events.EVENTS) {
      if (!ev.name || !ev.desc || !ev.rule || !(ev.per > 0)) bad.events.push(`${ev.id}: нет названия, описания, правила или очков`);
      if (ev.weapon && !G.WEAPONS[ev.weapon]) bad.events.push(`${ev.id}: нет оружия ${ev.weapon}`);
      if (!ev.milestones.length || ev.milestones.some((m, i) => !(m.pts > 0) || (i > 0 && m.pts <= ev.milestones[i - 1].pts))) bad.events.push(`${ev.id}: вехи не по возрастанию`);
      ev.milestones.forEach((m, i) => reward(m.reward, `событие ${ev.id}, веха ${i + 1}`));
    }

    for (const p of Object.values(E.ads.PLACEMENTS)) {
      if (!(p.perDay > 0) || p.cooldown < 0 || (p.amber !== undefined && !(p.amber > 0))) bad.ads.push(`${p.id}: лимит, пауза или цена янтарём`);
    }
    // режим собирает уровень в биоме любого мира
    bad.modes = [];
    for (const m of G.MODES) {
      if (!m.name || !m.color || !m.locked?.title || !m.locked?.text || !(m.unlockAfter >= 0)) bad.modes.push(`${m.id}: нет названия, цвета, текста закрытого режима или условия`);
      for (const w of G.WORLDS) {
        const L = m.build(w);
        if (!L || L.biome !== w.biome || !L.zones.length || !(L.length > 0) || !(L.trees.countMin > 0)) bad.modes.push(`${m.id} в ${w.id}: уровень не собирается`);
      }
    }
    for (const [id, p] of Object.entries(G.PANELS)) {
      if (p.id !== id || typeof p.draw !== 'function' || typeof p.badge !== 'function') bad.panels.push(`${id}: нет отрисовки или значка`);
    }
    return {
      bad,
      n: { gadgets: G.GADGETS.length, products: E.store.PRODUCTS.length, quests: E.quests.QUESTS.length, ach: E.achievements.ACHIEVEMENTS.length, events: E.events.EVENTS.length, ads: Object.keys(E.ads.PLACEMENTS).length, panels: Object.keys(G.PANELS).length },
    };
  });
  const { bad, n } = meta;
  checkList(`примочки: слот, тексты, эффект, рисунок, цена (${n.gadgets})`, bad.gadgets);
  checkList('награды календаря, заданий, событий, товаров и сундуков звёзд непустые и ссылаются на существующее', bad.rewards);
  checkList(`товары лавки (${n.products})`, bad.products);
  checkList(`задания дня (${n.quests})`, bad.quests);
  checkList(`достижения: ступени по возрастанию, счётчики считаются (${n.ach})`, bad.ach);
  checkList(`события недели: правило, оружие, вехи по возрастанию (${n.events})`, bad.events);
  checkList(`размещения рекламы (${n.ads}) и панели интерфейса (${n.panels})`, [...bad.ads, ...bad.panels]);
  checkList('режимы: кнопка, условие открытия, уровень собирается в биоме каждого мира', bad.modes);
}

check('нет ошибок в консоли', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((x) => !x).length;
console.log(failed ? `\nПровалено проверок: ${failed}` : '\nВсе проверки реестров пройдены');
process.exit(failed ? 1 : 0);
