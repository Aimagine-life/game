// Иконки Android (mipmap-*, адаптивная) и магазина (docs/store/icon-512.png, icon-1024.png) из одного мастер-рисунка.
// Запуск: node tests/make-icons.mjs docs/store/icon-source/master-2048.png android/app/src/main/res docs/store
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(process.cwd() + '/package.json');
const { chromium } = require('playwright');
const [src, res, store] = process.argv.slice(2);
const data = 'data:image/png;base64,' + fs.readFileSync(src).toString('base64');
const DPI = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const jobs = [];
for (const [d, k] of Object.entries(DPI)) {
  jobs.push({ file: path.join(res, `mipmap-${d}`, 'ic_launcher.png'), size: Math.round(48 * k), kind: 'square' });
  jobs.push({ file: path.join(res, `mipmap-${d}`, 'ic_launcher_round.png'), size: Math.round(48 * k), kind: 'round' });
  jobs.push({ file: path.join(res, `mipmap-${d}`, 'ic_launcher_foreground.png'), size: Math.round(108 * k), kind: 'adaptive' });
}
jobs.push({ file: path.join(store, 'icon-512.png'), size: 512, kind: 'full' });
jobs.push({ file: path.join(store, 'icon-1024.png'), size: 1024, kind: 'full' });
const b = await chromium.launch();
const p = await b.newPage();
await p.setContent('<body></body>');
for (const j of jobs) {
  const b64 = await p.evaluate(async ({ data, j }) => {
    const im = new Image(); im.src = data; await im.decode();
    const s = j.size; const cv = document.createElement('canvas'); cv.width = cv.height = s;
    const c = cv.getContext('2d'); c.imageSmoothingQuality = 'high';
    if (j.kind === 'full') c.drawImage(im, 0, 0, s, s);
    else if (j.kind === 'square') { c.beginPath(); c.roundRect(0, 0, s, s, s * 0.2); c.clip(); c.drawImage(im, 0, 0, s, s); }
    else if (j.kind === 'round') { c.beginPath(); c.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2); c.clip(); c.drawImage(im, 0, 0, s, s); }
    else {
      // адаптивная иконка 108dp: маска показывает центральные 72dp; рисунок ставим так, чтобы в них влезло 88% его ширины,
      // а под края — тот же рисунок размытым, чтобы при любой маске и сдвиге лаунчера не было ступеньки
      c.filter = `blur(${s * 0.03}px)`; c.drawImage(im, -s * 0.05, -s * 0.05, s * 1.1, s * 1.1); c.filter = 'none';
      const w = (s * 72) / 108 / 0.88; c.drawImage(im, (s - w) / 2, (s - w) / 2, w, w);
    }
    return cv.toDataURL('image/png').split(',')[1];
  }, { data, j });
  fs.writeFileSync(j.file, Buffer.from(b64, 'base64'));
}
await b.close();
console.log(jobs.length, 'files');
