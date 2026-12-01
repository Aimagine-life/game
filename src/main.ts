import { CFG } from './config';
import { closeInfo, createGame, revive, skipIntro, update, type Game } from './state';
import { LEVELS, DEMO, WORLD1, type LevelDef } from './levels';
import { choose } from './entities/perks';
import { dropMine, MINE_KINDS } from './entities/mines';
import { loadSave, shopHasOffer, unlocked } from './meta';
import { shopTap } from './render/shop';
import { music, type MusicScene } from './music';
import { ALIVE } from './entities/trees';
import { Input } from './input';
import { Renderer } from './render/renderer';
import { hit, isGame } from './render/hud';
import { loadSettings, saveSettings, setVolume, settings, type VolumeKind } from './settings';
import { sfx } from './audio';
import { installDevHook } from './dev';

const canvas = document.getElementById('c') as HTMLCanvasElement;
const ctx = canvas.getContext('2d', { alpha: false })!;
const renderer = new Renderer(ctx);

let dpr = 1;
let W = window.innerWidth;
let H = window.innerHeight;
const params = new URLSearchParams(location.search);
// Карта мира: в сборке прототипа (или с ?menu=1), если уровень не задан явно в адресе.
const MENU = __GAME__ && (params.get('menu') === '1' || (__DEFAULT_LEVEL__ !== 'demo' && !params.get('level')));
let level: LevelDef = LEVELS[params.get('level') ?? __DEFAULT_LEVEL__] ?? DEMO;
if (MENU) {
  const sv = loadSave();
  const id = WORLD1.find((x) => unlocked(sv, WORLD1, x) && !(sv.stars[x] > 0)) ?? WORLD1[0];
  level = LEVELS[id];
}
let g: Game = createGame(seedFromUrl(), W, H, level, { menu: MENU, phase: MENU ? 'menu' : 'intro' });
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
  g = createGame(seed, W, H, level, { menu: g.hasMenu });
}

/** Назад на карту мира (фоном — текущий уровень). */
function goMap(): void {
  g = createGame(g.seed, W, H, level, { menu: true, phase: 'menu' });
}

/** С карточки победы или поражения: на карту, а если хватает монет на покупку — сразу в мастерскую. */
function leaveLevel(): void {
  goMap();
  if (shopHasOffer(g.save)) {
    g.panel = 'shop';
    g.shop.sel = g.save.weapon;
  }
}

const input = new Input(
  canvas,
  (x, y) => {
    if (settings.open) {
      settingsDown(x, y);
      return true;
    }
    if (hit(renderer.ui.sound, x, y)) {
      // в игре — настройки громкости, в рекламном демо — простой выключатель звука
      if (isGame(g)) settings.open = true;
      else sfx.setMuted(!sfx.muted);
      return true;
    }
    const ui = renderer.ui;
    if (hit(ui.home, x, y)) {
      goMap();
      return true;
    }
    if (g.phase === 'menu') {
      // на карте тап срабатывает при отпускании, а ведение пальцем прокручивает путь
      drag = { x0: x, y0: y, y, t: performance.now(), moved: false };
      g.mapVel = 0;
      return true;
    }
    if (g.phase === 'intro') {
      skipIntro(g);
      return true;
    }
    if (g.phase === 'won') {
      if (hit(ui.next, x, y) && level.next) restart(g.seed, LEVELS[level.next]);
      else if (hit(ui.map, x, y)) leaveLevel();
      else if (hit(ui.replay, x, y)) restart();
      return true;
    }
    if (g.phase === 'lost') {
      if (hit(ui.revive, x, y)) revive(g);
      else if (hit(ui.replay, x, y)) restart();
      else if (hit(ui.map, x, y)) leaveLevel();
      return true;
    }
    if (g.phase === 'cards') {
      renderer.ui.cards.forEach((r, i) => {
        if (hit(r, x, y)) choose(g, i);
      });
      return true;
    }
    if (g.phase === 'info') {
      if (hit(ui.info, x, y)) closeInfo(g);
      return true;
    }
    if (g.phase === 'play') {
      // кнопки мин: тап ставит мину, джойстик при этом не начинается
      for (const b of ui.mines) {
        if (hit(b.r, x, y)) {
          dropMine(g, b.kind);
          return true;
        }
      }
    }
    return false;
  },
  () => sfx.unlock(),
);

/** Тап по карте мира или мастерской. */
function menuTap(x: number, y: number): void {
  const ui = renderer.ui;
  if (__GAME__ && g.panel === 'shop') {
    shopTap(g, ui, x, y);
    return;
  }
  if (hit(ui.shopBtn, x, y)) {
    g.panel = 'shop';
    g.shop.sel = g.save.weapon;
    sfx.card();
    return;
  }
  for (const lv of ui.levels) {
    if (hit(lv.r, x, y)) {
      restart(g.seed, LEVELS[lv.id]);
      return;
    }
  }
}

/** Поставить бегунок громкости по положению пальца. */
function slide(kind: VolumeKind, x: number): void {
  const track = renderer.ui.volume.find((v) => v.kind === kind);
  if (track) setVolume(kind, (x - track.x) / track.w);
}

/** Нажатие при открытых настройках: взяться за бегунок или закрыть панель. */
function settingsDown(x: number, y: number): void {
  const ui = renderer.ui;
  for (const v of ui.volume) {
    if (hit(v.r, x, y)) {
      settings.drag = v.kind;
      slide(v.kind, x);
      return;
    }
  }
  if (hit(ui.settingsClose, x, y)) {
    settings.open = false;
    saveSettings();
  }
}

let drag: { x0: number; y0: number; y: number; t: number; moved: boolean } | null = null;
input.onMove = (x, y) => {
  if (settings.drag) {
    slide(settings.drag, x);
    return;
  }
  if (!drag || g.phase !== 'menu' || g.panel) return;
  const dy = y - drag.y;
  const now = performance.now();
  if (!drag.moved && Math.abs(y - drag.y0) > 10) drag.moved = true;
  if (drag.moved) {
    g.mapScroll -= dy;
    const dt = Math.max(1, now - drag.t) / 1000;
    g.mapVel = g.mapVel * 0.6 + (-dy / dt) * 0.4;
  }
  drag.y = y;
  drag.t = now;
};
input.onUp = (x, y) => {
  if (settings.drag) {
    // отпустили бегунок: запомнить и дать услышать результат
    if (settings.drag === 'sfx') sfx.card();
    settings.drag = null;
    saveSettings();
    return;
  }
  if (!drag) return;
  const d = drag;
  drag = null;
  if (g.phase !== 'menu') return;
  if (!d.moved) menuTap(x, y);
  else if (performance.now() - d.t > 120) g.mapVel = 0; // палец остановился — без инерции
};
canvas.addEventListener(
  'wheel',
  (e) => {
    if (g.phase !== 'menu' || g.panel) return;
    e.preventDefault();
    g.mapScroll += e.deltaY;
    g.mapVel = 0;
  },
  { passive: false },
);

// клавиатура: пробел/E — первая готовая мина, 1–4 — мина своего вида, Enter — закрыть окно-подсказку
window.addEventListener('keydown', (e) => {
  if (g.phase === 'info' && (e.code === 'Enter' || e.code === 'Space') && g.info && g.info.t > 0.3) {
    closeInfo(g);
    e.preventDefault();
    return;
  }
  if (g.phase !== 'play') return;
  if (e.code === 'Space' || e.code === 'KeyE') {
    dropMine(g);
    e.preventDefault();
  } else if (/^Digit[1-4]$/.test(e.code)) {
    const owned = MINE_KINDS.filter((k) => g.perks[k] > 0);
    const k = owned[Number(e.code.slice(5)) - 1];
    if (k) dropMine(g, k);
  }
});

loadSettings();
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', resize);
resize();

/** Какая музыка сейчас к месту. Рекламное демо остаётся без музыки. */
function musicScene(game: Game): MusicScene {
  if (game.phase === 'menu' || game.phase === 'won') return 'menu';
  if (game.level.heroHp === null || game.phase === 'lost') return 'off';
  if (game.boss && game.boss.active && game.boss.state === ALIVE) return 'boss';
  return game.level.wall && game.wall.active ? 'chase' : 'calm';
}

let acc = 0;
let last = performance.now();

function frame(now: number): void {
  let dt = (now - last) / 1000;
  last = now;
  if (!paused) {
    if (dt > CFG.maxFrameDt) dt = CFG.maxFrameDt;
    if (dt < 0) dt = 0;
    acc += dt;
    const v = input.vector();
    g.move.x = v.x;
    g.move.y = v.y;
    if (g.phase === 'intro' && input.anyKey()) skipIntro(g);
    // стрелки/WASD листают карту мира
    if (g.phase === 'menu' && !g.panel && v.y) g.mapScroll += v.y * 700 * dt;
    // при открытых настройках игра стоит на паузе
    if (settings.open) acc = 0;
    while (acc >= CFG.step) {
      update(g, CFG.step);
      acc -= CFG.step;
    }
    renderer.draw(g, input, dpr);
    music.update(musicScene(g), g.phase === 'cards' || g.phase === 'info' ? 1 : 0);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if (__DEV_HOOK__) {
  installDevHook({
    game: () => g,
    restart: (seed?: number, id?: string) => restart(seed ?? g.seed, (id && LEVELS[id]) || level),
    goMap,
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
