import { CFG } from './config';
import { createGame, revive, skipIntro, update, type Game } from './state';
import { LEVELS, DEMO, type LevelDef } from './levels';
import { choose } from './entities/perks';
import { Input } from './input';
import { Renderer } from './render/renderer';
import { hit } from './render/hud';
import { sfx } from './audio';
import { installDevHook } from './dev';

const canvas = document.getElementById('c') as HTMLCanvasElement;
const ctx = canvas.getContext('2d', { alpha: false })!;
const renderer = new Renderer(ctx);

let dpr = 1;
let W = window.innerWidth;
let H = window.innerHeight;
const params = new URLSearchParams(location.search);
let level: LevelDef = LEVELS[params.get('level') ?? __DEFAULT_LEVEL__] ?? DEMO;
let g: Game = createGame(seedFromUrl(), W, H, level);
let paused = false;

function seedFromUrl(): number {
  const s = params.get('seed');
  const n = s ? parseInt(s, 10) : NaN;
  return Number.isFinite(n) ? n : CFG.seed;
}

function resize(): void {
  W = window.innerWidth;
  H = window.innerHeight;
  // DPR не больше 2; на больших экранах дополнительно ограничиваем число пикселей.
  dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1, Math.sqrt(3.6e6 / Math.max(1, W * H))));
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  g.cam.setViewport(W, H);
}

function restart(seed = g.seed, lv: LevelDef = level): void {
  level = lv;
  g = createGame(seed, W, H, level);
}

const input = new Input(
  canvas,
  (x, y) => {
    if (hit(renderer.ui.sound, x, y)) {
      sfx.setMuted(!sfx.muted);
      return true;
    }
    if (g.phase === 'intro') {
      skipIntro(g);
      return true;
    }
    if (g.phase === 'won') {
      if (hit(renderer.ui.replay, x, y)) restart();
      return true;
    }
    if (g.phase === 'lost') {
      if (hit(renderer.ui.revive, x, y)) revive(g);
      else if (hit(renderer.ui.replay, x, y)) restart();
      return true;
    }
    if (g.phase === 'cards') {
      renderer.ui.cards.forEach((r, i) => {
        if (hit(r, x, y)) choose(g, i);
      });
      return true;
    }
    return false;
  },
  () => sfx.unlock(),
);

window.addEventListener('resize', resize);
window.addEventListener('orientationchange', resize);
resize();

let acc = 0;
let last = performance.now();

function frame(now: number): void {
  let dt = (now - last) / 1000;
  last = now;
  if (!paused) {
    if (dt > CFG.maxFrameDt) dt = CFG.maxFrameDt;
    if (dt < 0) dt = 0;
    // замедление при первой встрече с атакой (идёт в реальном времени)
    const scale = g.slowT > 0 && g.phase === 'play' ? 0.3 : 1;
    if (g.slowT > 0) g.slowT = Math.max(0, g.slowT - dt);
    acc += dt * scale;
    const v = input.vector();
    g.move.x = v.x;
    g.move.y = v.y;
    if (g.phase === 'intro' && input.anyKey()) skipIntro(g);
    while (acc >= CFG.step) {
      update(g, CFG.step);
      acc -= CFG.step;
    }
    renderer.draw(g, input, dpr);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if (__DEV_HOOK__) {
  installDevHook({
    game: () => g,
    restart: (seed?: number, id?: string) => restart(seed ?? g.seed, (id && LEVELS[id]) || level),
    setPaused: (p: boolean) => {
      paused = p;
      last = performance.now();
    },
    step: (n: number) => {
      const v = input.vector();
      g.move.x = v.x;
      g.move.y = v.y;
      for (let i = 0; i < n; i++) update(g, CFG.step);
    },
    render: () => renderer.draw(g, input, dpr),
    input,
    ui: () => renderer.ui,
  });
}
