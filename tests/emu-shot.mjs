// Снимок экрана игры в Android-эмуляторе (или на телефоне) через отладчик WebView.
// Обычный screencap на безголовом эмуляторе отдаёт чёрный кадр, а отладчик видит то, что нарисовала игра.
// Скрипт сам находит процесс игры, пробрасывает порт отладчика и говорит с ним по протоколу DevTools
// (Playwright к WebView подключиться не умеет, поэтому — напрямую через WebSocket).
//
// node tests/emu-shot.mjs <имя> [--tap=x,y …] [--eval="js"] [--wait=мс]
//   --tap   нажатие в координатах страницы (CSS-пиксели), можно несколько — выполняются по порядку
//   --eval  выполнить выражение на странице и напечатать ответ
//   --wait  пауза перед снимком (по умолчанию 400)
// Итог: tests/out/emu-<имя>.png, ошибки консоли и размер экрана — в выводе.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const APP = 'life.aimagine.lesoproryv';
const PORT = 9333;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'tests', 'out');
fs.mkdirSync(outDir, { recursive: true });
const args = process.argv.slice(2);
const name = args.find((a) => !a.startsWith('--')) ?? 'shot';
const opt = (k) => args.filter((a) => a.startsWith(`--${k}=`)).map((a) => a.slice(k.length + 3));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const adbPath = process.env.ADB ?? path.join(process.env.LOCALAPPDATA ?? '', 'Android', 'Sdk', 'platform-tools', 'adb.exe');
const adb = (...a) => execFileSync(adbPath, a, { encoding: 'utf8' }).trim();

const appId = JSON.parse(fs.readFileSync(path.join(root, 'capacitor.config.json'), 'utf8')).appId ?? APP;
let pid = '';
try {
  pid = adb('shell', 'pidof', appId);
} catch {
  /* не запущено */
}
if (!pid) {
  console.error(`Игра (${appId}) не запущена на устройстве`);
  process.exit(1);
}
adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`);
// сразу после запуска приложения отладчик ещё не отвечает — ждём страницу до 15 секунд
let target = null;
for (let i = 0; i < 30 && !target; i++) {
  try {
    target = (await (await fetch(`http://localhost:${PORT}/json`)).json()).find((p) => p.type === 'page') ?? null;
  } catch {
    /* отладчик ещё не поднялся */
  }
  if (!target) await sleep(500);
}
if (!target) {
  console.error('У игры нет открытой страницы');
  process.exit(1);
}

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => {
  ws.onopen = res;
  ws.onerror = () => rej(new Error('отладчик не отвечает'));
});
let seq = 0;
const waiting = new Map();
const errors = [];
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && waiting.has(d.id)) {
    waiting.get(d.id)(d);
    waiting.delete(d.id);
  } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
  else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.value ?? a.description).join(' '));
};
const send = (method, params = {}) =>
  new Promise((res, rej) => {
    const id = ++seq;
    waiting.set(id, (d) => (d.error ? rej(new Error(`${method}: ${d.error.message}`)) : res(d.result)));
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};

await send('Runtime.enable');
console.log('экран:', JSON.stringify(await evaluate('({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio })')));
for (const tap of opt('tap')) {
  const [x, y] = tap.split(',').map(Number);
  const pt = [{ x, y, id: 1 }];
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt });
  await sleep(60);
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(450);
}
for (const code of opt('eval')) console.log('eval:', JSON.stringify(await evaluate(code)));
await sleep(Number(opt('wait')[0] ?? 400));
// Игра целиком нарисована на одном холсте, поэтому снимок берём с него: на безголовом эмуляторе
// Page.captureScreenshot ждёт кадра от экрана, которого нет, и зависает.
const data = await evaluate("document.querySelector('canvas').toDataURL('image/png')");
const file = path.join(outDir, `emu-${name}.png`);
fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'));
console.log(file);
if (errors.length) console.log('Ошибки консоли:\n' + errors.join('\n'));
ws.close();
