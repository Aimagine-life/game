// Тест фоновой музыки (src/music.ts): живой путь через общий с эффектами контекст и mute,
// затем офлайн-рендер сцен: не тишина, без клиппинга, тише эффектов, сцены различаются,
// кроссфейд без провала, приглушение на паузе, фон вкладки, без догоняющей очереди, без утечек узлов.
// Запуск: npm run test:music   (нужен dev-сервер: npm run dev → http://localhost:5173)
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const URL = process.env.MUSIC_URL || 'http://localhost:5173/?menu=1';

const results = [];
const check = (name, ok, extra = '') => {
  results.push(ok);
  console.log(`  ${ok ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`);
};

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
// HMR отключаем: правка любого файла проекта во время теста перезагрузила бы страницу посреди замеров
await page.routeWebSocket(/.*/, () => {});
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));
try {
  await page.goto(URL);
} catch (e) {
  console.log(`✗ dev-сервер не отвечает (${URL}): запустите npm run dev`);
  await browser.close();
  process.exit(1);
}
await page.waitForFunction(() => !!window.__game);
// Игровой цикл останавливаем: в тесте музыкой управляем только мы
await page.evaluate(() => {
  window.requestAnimationFrame = () => 0;
});
await page.waitForTimeout(100);
await page.evaluate(async () => {
  window.__mod = await import('/src/music.ts');
});

// ---------- помощники в странице: офлайн-рендер с «кадрами» и разбор звука ----------
await page.evaluate(() => {
  const SR = 44100;
  const rms = (d, a, b) => {
    const i0 = Math.max(0, Math.floor(a * SR));
    const i1 = Math.min(d.length, Math.floor(b * SR));
    let s = 0;
    for (let i = i0; i < i1; i++) s += d[i] * d[i];
    return Math.sqrt(s / Math.max(1, i1 - i0));
  };
  const peak = (d, a = 0, b = d.length / SR) => {
    let p = 0;
    for (let i = Math.floor(a * SR); i < Math.min(d.length, b * SR); i++) p = Math.max(p, Math.abs(d[i]));
    return p;
  };
  /** Громкость по окнам win секунд. */
  const env = (d, a, b, win) => {
    const out = [];
    for (let t = a; t + win <= b; t += win) out.push(rms(d, t, t + win));
    return out;
  };
  const maxDiff = (d, a, b) => {
    let m = 0;
    for (let i = Math.max(1, Math.floor(a * SR)); i < Math.min(d.length, b * SR); i++) m = Math.max(m, Math.abs(d[i] - d[i - 1]));
    return m;
  };
  const pct = (arr, q) => {
    const s = arr.slice().sort((x, y) => x - y);
    return s[Math.min(s.length - 1, Math.floor(q * s.length))];
  };
  /** Спектр по 24 логарифмическим полосам 60 Гц–8 кГц, дБ относительно среднего (форма, не громкость). */
  const spectrum = (d, a, b) => {
    const N = 4096;
    const re = new Float64Array(N);
    const im = new Float64Array(N);
    const bands = new Float64Array(24);
    const edges = Array.from({ length: 25 }, (_, i) => 60 * (8000 / 60) ** (i / 24));
    for (let s = Math.floor(a * SR); s + N <= Math.min(d.length, b * SR); s += N) {
      for (let i = 0; i < N; i++) {
        re[i] = d[s + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
        im[i] = 0;
      }
      for (let i = 1, j = 0; i < N; i++) {
        let bit = N >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j ^= bit;
        if (i < j) {
          [re[i], re[j]] = [re[j], re[i]];
          [im[i], im[j]] = [im[j], im[i]];
        }
      }
      for (let len = 2; len <= N; len <<= 1) {
        const ang = (-2 * Math.PI) / len;
        for (let i = 0; i < N; i += len) {
          for (let k = 0; k < len / 2; k++) {
            const wr = Math.cos(ang * k);
            const wi = Math.sin(ang * k);
            const xr = re[i + k + len / 2] * wr - im[i + k + len / 2] * wi;
            const xi = re[i + k + len / 2] * wi + im[i + k + len / 2] * wr;
            re[i + k + len / 2] = re[i + k] - xr;
            im[i + k + len / 2] = im[i + k] - xi;
            re[i + k] += xr;
            im[i + k] += xi;
          }
        }
      }
      for (let k = 1; k < N / 2; k++) {
        const hz = (k * SR) / N;
        const bi = edges.findIndex((e, i) => hz >= e && hz < edges[i + 1]);
        if (bi >= 0) bands[bi] += re[k] * re[k] + im[k] * im[k];
      }
    }
    const db = Array.from(bands, (p) => 10 * Math.log10(p + 1e-12));
    const mean = db.reduce((x, y) => x + y, 0) / db.length;
    return db.map((x) => x - mean);
  };

  /**
   * Офлайн-рендер: свой экземпляр Music на мастере эффектов (sfx.attachOffline), update каждые frame секунд.
   * timeline: [[время, сцена, приглушение]], stings: [[время, вид]], hide: [[время, скрыта?]],
   * gaps: [[от, до]] — кадров нет (подвис цикл), sample: шаг снятия stats.
   */
  window.__render = async ({ dur, timeline, frame = 0.02, stings = [], hide = [], gaps = [], sample = 0.5 }) => {
    const ctx = new OfflineAudioContext(1, Math.ceil(SR * dur), SR);
    const sfx = window.__game.sfx;
    sfx.setMuted(false);
    sfx.attachOffline(ctx);
    const out = sfx.musicOut();
    const m = new window.__mod.Music(() => out);
    const samples = [];
    const updates = [];
    let hidden = false;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    const at = (list, t) => list.filter((x) => x[0] <= t + 1e-9).pop();
    let firedSting = 0;
    let nextSample = 0;
    for (let i = 1; i * frame < dur - 0.03; i++) {
      const t = i * frame;
      ctx.suspend(t).then(() => {
        const h = at(hide, t);
        const wantHidden = h ? h[1] : false;
        if (wantHidden !== hidden) {
          hidden = wantHidden;
          document.dispatchEvent(new Event('visibilitychange'));
        }
        if (!gaps.some(([a, b]) => t >= a && t < b)) {
          const before = m.stats().notes;
          const sc = at(timeline, t) ?? [0, 'off', 0];
          m.update(sc[1], sc[2] ?? 0);
          updates.push([t, m.stats().notes - before]);
        }
        while (firedSting < stings.length && stings[firedSting][0] <= t + 1e-9) m.sting(stings[firedSting++][1]);
        if (t >= nextSample - 1e-9) {
          samples.push({ t, ...m.stats() });
          nextSample += sample;
        }
        ctx.resume();
      });
    }
    const d = (await ctx.startRendering()).getChannelData(0);
    hidden = false;
    delete document.hidden;
    return { d, samples, updates, final: m.stats() };
  };
  window.__mt = { rms, peak, env, maxDiff, pct, spectrum, SR };
});

// ---------- 1. Живой путь: общий контекст и mute с эффектами ----------
console.log('Живой звук: общий контекст и mute');
{
  const r0 = await page.evaluate(() => {
    const { music } = window.__mod;
    let err = '';
    try {
      music.update('calm', 0);
      music.sting('win');
    } catch (e) {
      err = String(e);
    }
    return { err, st: music.stats() };
  });
  check('звук не разблокирован: update и sting ничего не планируют, без ошибок', !r0.err && r0.st.notes === 0 && r0.st.playing.length === 0, r0.err);

  await page.evaluate(async () => {
    const sfx = window.__game.sfx;
    sfx.setMuted(false);
    sfx.unlock();
    window.__tick = setInterval(() => window.__mod.music.update('menu', 0), 16); // как игровой цикл
  });
  await page.waitForTimeout(900);
  const r1 = await page.evaluate(() => ({ st: window.__mod.music.stats(), state: window.__game.sfx.musicOut()?.ctx.state }));
  check('после разблокировки музыка играет в контексте эффектов', r1.state === 'running' && r1.st.notes > 0 && r1.st.playing.join() === 'menu', `контекст ${r1.state}, нот ${r1.st.notes}`);

  await page.evaluate(() => window.__game.sfx.setMuted(true));
  await page.waitForTimeout(400);
  const n1 = await page.evaluate(() => window.__mod.music.stats().notes);
  await page.waitForTimeout(600);
  const r2 = await page.evaluate(() => window.__mod.music.stats());
  check('mute эффектов глушит и музыку: новых нот нет, сцены сняты', r2.notes === n1 && r2.playing.length === 0, `нот за 0.6 с: ${r2.notes - n1}`);

  await page.evaluate(() => window.__game.sfx.setMuted(false));
  await page.waitForTimeout(500);
  const r3 = await page.evaluate(() => window.__mod.music.stats());
  check('снятие mute возвращает музыку', r3.notes > r2.notes && r3.playing.join() === 'menu');
  await page.evaluate(() => clearInterval(window.__tick));
}

// ---------- 2. Сцены офлайн ----------
console.log('Сцены (офлайн, 10 с каждая)');
const SCENES = ['menu', 'calm', 'chase', 'boss'];
const sc = {};
for (const name of SCENES) {
  sc[name] = await page.evaluate(async (name) => {
    const { rms, peak, env, pct, spectrum } = window.__mt;
    const r = await window.__render({ dur: 10, timeline: [[0, name, 0]] });
    const e = env(r.d, 1, 10, 0.05);
    return {
      rms: rms(r.d, 1, 10),
      peak: peak(r.d),
      p95: pct(e, 0.95),
      spec: spectrum(r.d, 1, 10),
      pcs: r.final.pcs,
      rate: r.final.notes / 10,
      voices: r.final.maxVoices,
    };
  }, name);
  const s = sc[name];
  check(`${name.padEnd(5)}: звучит (RMS > −60 дБ), без клиппинга, полифония ≤ 8`, s.rms > 0.001 && s.peak < 1 && s.voices <= 8, `RMS ${s.rms.toFixed(4)}, пик ${s.peak.toFixed(3)}, голосов до ${s.voices}, нот/с ${s.rate.toFixed(1)}`);
}

// Эффекты для сравнения громкости: самые громкие 50 мс каждого
const fx = await page.evaluate(async () => {
  const { env, SR } = window.__mt;
  const out = [];
  for (const key of [0, 1, 2, 3, 'pickup', 'treeDown', 'hurt', 'explosion', 'pay']) {
    const ctx = new OfflineAudioContext(1, SR * 0.8, SR);
    window.__game.sfx.attachOffline(ctx);
    if (typeof key === 'number') window.__game.sfx.shot(key);
    else window.__game.sfx[key]();
    const d = (await ctx.startRendering()).getChannelData(0);
    out.push({ key, loud: Math.max(...env(d, 0, 0.8, 0.05)) });
  }
  return out;
});
console.log(`    эффекты, громкие 50 мс: ${fx.map((f) => `${f.key} ${f.loud.toFixed(4)}`).join(', ')}`);
const fxLoud = fx.map((f) => f.loud).sort((a, b) => a - b)[Math.floor(fx.length / 2)];
const db = (x) => (20 * Math.log10(x / fxLoud)).toFixed(1);
const musRms = Math.max(...SCENES.map((n) => sc[n].rms));
const musLoud = Math.max(...SCENES.map((n) => sc[n].p95));
check(
  'музыка тише эффектов: средняя ≤ −6 дБ, громкие места ≤ −3 дБ от типичного эффекта',
  musRms <= fxLoud / 2 && musLoud <= fxLoud / Math.SQRT2,
  `эффект (медиана) ${fxLoud.toFixed(4)}; музыка: средняя ${db(musRms)} дБ, громкие 50 мс ${db(musLoud)} дБ`,
);

// Различие сцен: набор высот (классы нот по длительности), спектр и плотность нот
const cos = (a, b) => {
  let ab = 0;
  let aa = 0;
  let bb = 0;
  a.forEach((x, i) => {
    ab += x * b[i];
    aa += x * x;
    bb += b[i] * b[i];
  });
  return ab / Math.sqrt(aa * bb);
};
const specDiff = (a, b) => a.reduce((s, x, i) => s + Math.abs(x - b[i]), 0) / a.length;
const PC = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
for (const n of SCENES) {
  const top = sc[n].pcs
    .map((v, i) => [v, PC[i]])
    .sort((a, b) => b[0] - a[0])
    .slice(0, 7)
    .map((x) => x[1]);
  console.log(`    ${n.padEnd(5)} частые ноты: ${top.join(' ')}`);
}
let distinct = true;
for (let i = 0; i < SCENES.length; i++) {
  for (let j = i + 1; j < SCENES.length; j++) {
    const a = sc[SCENES[i]];
    const b = sc[SCENES[j]];
    const c = cos(a.pcs, b.pcs);
    const sd = specDiff(a.spec, b.spec);
    const rr = Math.abs(a.rate - b.rate) / Math.max(a.rate, b.rate);
    const ok = c < 0.9 || sd > 2 || rr > 0.25;
    distinct &&= ok;
    console.log(`    ${ok ? '✓' : '✗'} ${SCENES[i]}/${SCENES[j]}: сходство нот ${c.toFixed(2)}, спектры ±${sd.toFixed(1)} дБ, плотность нот ${(rr * 100).toFixed(0)} %`);
  }
}
check('сцены различаются (по нотам, спектру или плотности)', distinct);

// ---------- 3. Переходы и состояния ----------
console.log('Переходы, пауза, фон, джинглы');
{
  const r = await page.evaluate(async () => {
    const { maxDiff, rms } = window.__mt;
    const x = await window.__render({ dur: 8, timeline: [[0, 'calm', 0], [4, 'chase', 0]], sample: 0.1 });
    const at = (t) => x.samples.find((s) => Math.abs(s.t - t) < 0.051);
    return {
      mid: at(4.3).playing,
      after: at(4.8).playing,
      // громкость перехода относительно соседних секунд: без провала и без всплеска
      level: rms(x.d, 4, 4.6) / ((rms(x.d, 3, 4) + rms(x.d, 4.6, 5.6)) / 2),
      jump: maxDiff(x.d, 4, 4.7),
      steady: Math.max(maxDiff(x.d, 1, 3.9), maxDiff(x.d, 5, 8)),
    };
  });
  check('кроссфейд: обе сцены звучат вместе, потом остаётся новая', r.mid.length === 2 && r.after.join() === 'chase', `${r.mid.join(' + ')} → ${r.after.join()}`);
  check('кроссфейд без провала и щелчков', r.level > 0.4 && r.level < 1.6 && r.jump <= r.steady * 1.2, `громкость перехода ${(r.level * 100).toFixed(0)} % от соседних секунд, скачок ${r.jump.toFixed(4)} при обычном до ${r.steady.toFixed(4)}`);
}
{
  const r = await page.evaluate(async () => {
    const { rms } = window.__mt;
    const x = await window.__render({ dur: 12, timeline: [[0, 'calm', 0], [4, 'calm', 1], [8, 'calm', 0]] });
    return { open: rms(x.d, 1, 4), duck: rms(x.d, 5, 8), back: rms(x.d, 9, 12) };
  });
  check('пауза приглушает музыку, после паузы громкость возвращается', r.duck < r.open * 0.5 && r.back > r.open * 0.6, `RMS ${r.open.toFixed(4)} → ${r.duck.toFixed(4)} → ${r.back.toFixed(4)}`);
}
{
  const r = await page.evaluate(async () => {
    const { rms } = window.__mt;
    const x = await window.__render({ dur: 10, timeline: [[0, 'calm', 0]], hide: [[3, true], [6, false]] });
    const during = x.updates.filter(([t]) => t > 3.01 && t < 6).reduce((s, u) => s + u[1], 0);
    return { before: rms(x.d, 1, 3), hidden: rms(x.d, 3.3, 6), after: rms(x.d, 7, 10), during };
  });
  check('вкладка в фоне: музыка замолкает и не планирует нот', r.during === 0 && r.hidden < r.before * 0.02, `RMS ${r.before.toFixed(4)} → ${r.hidden.toFixed(5)}, нот в фоне ${r.during}`);
  check('вкладка снова видна: музыка вернулась', r.after > r.before * 0.3, `RMS ${r.after.toFixed(4)}`);
}
{
  const r = await page.evaluate(async () => {
    const { rms } = window.__mt;
    const x = await window.__render({ dur: 8, timeline: [[0, 'chase', 0]], gaps: [[2, 5]] });
    const first = x.updates.find(([t]) => t >= 5)[1];
    const usual = Math.max(...x.updates.filter(([t]) => t > 0.5 && t < 2).map((u) => u[1]));
    return { first, usual, silent: rms(x.d, 2.4, 5) / rms(x.d, 0.5, 2) };
  });
  check('после 3 с без кадров очередь не догоняется', r.first <= Math.max(12, r.usual * 2) && r.silent < 0.05, `за первый кадр ${r.first} нот (обычно до ${r.usual})`);
}
{
  const r = await page.evaluate(async () => {
    const { rms, peak } = window.__mt;
    const w = await window.__render({ dur: 3.5, timeline: [], stings: [[0.3, 'win']] });
    const l = await window.__render({ dur: 3.8, timeline: [], stings: [[0.3, 'lose']] });
    const o = await window.__render({ dur: 8, timeline: [[0, 'boss', 0]], stings: [[3, 'win']], sample: 0.1 });
    const busAt = (t) => o.samples.find((s) => Math.abs(s.t - t) < 0.051).bus;
    return {
      win: rms(w.d, 0.3, 2.6),
      winPeak: peak(w.d),
      lose: rms(l.d, 0.3, 3.2),
      losePeak: peak(l.d),
      busBefore: busAt(2.5),
      busDuring: busAt(4),
      busAfter: busAt(6.5),
      livEnd: [w.final.live, l.final.live],
    };
  });
  check('джинглы win и lose звучат, без клиппинга', r.win > 0.004 && r.lose > 0.004 && r.winPeak < 1 && r.losePeak < 1, `win RMS ${r.win.toFixed(4)} пик ${r.winPeak.toFixed(3)}, lose RMS ${r.lose.toFixed(4)} пик ${r.losePeak.toFixed(3)}`);
  check('под джинглом музыка уходит на второй план и возвращается', r.busDuring < r.busBefore * 0.5 && Math.abs(r.busAfter - r.busBefore) < 1e-3, `шина ${r.busBefore} → ${r.busDuring.toFixed(3)} → ${r.busAfter}`);
  check('после джинглов все узлы отсоединены', r.livEnd.every((x) => x === 0), r.livEnd.join(', '));
}

// ---------- 4. Утечки: 30 с со сменой сцен, паузой и джинглами ----------
console.log('Утечки узлов: 30 с игры');
{
  const r = await page.evaluate(async () => {
    const x = await window.__render({
      dur: 33,
      timeline: [[0, 'menu', 0], [6, 'calm', 0], [9, 'calm', 1], [10, 'calm', 0], [12, 'chase', 0], [18, 'boss', 0], [24, 'menu', 0], [30, 'off', 0]],
      stings: [[15, 'win'], [21, 'lose']],
    });
    // медиана, а не максимум: джингл планирует все свои ноты разом, это всплеск, а не рост
    const live = (a, b) => {
      const v = x.samples.filter((s) => s.t >= a && s.t < b).map((s) => s.live).sort((p, q) => p - q);
      return v[Math.floor(v.length / 2)];
    };
    return {
      early: live(0, 10),
      mid: live(10, 20),
      late: live(20, 30),
      end: x.final.live,
      playing: x.final.playing,
      voices: x.final.maxVoices,
      series: x.samples.filter((_, i) => i % 6 === 0).map((s) => s.live),
    };
  });
  console.log(`    живые узлы каждые 3 с: ${r.series.join(' ')}`);
  check('число живых узлов не растёт со временем', r.late <= r.early * 1.5 + 10 && r.mid <= r.early * 1.5 + 10, `медиана 0–10 с: ${r.early}, 10–20 с: ${r.mid}, 20–30 с: ${r.late}`);
  check('после выключения музыки все узлы голосов и сцен отсоединены', r.end === 0 && r.playing.length === 0, `осталось ${r.end}`);
  check('полифония за 30 с не больше 8 голосов', r.voices <= 8, `пик ${r.voices}`);
}

check('нет ошибок в консоли', errors.length === 0, errors.join(' | '));
await browser.close();
process.exit(results.every(Boolean) ? 0 : 1);
