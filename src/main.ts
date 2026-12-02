import { CFG } from './config';
import { closeInfo, createGame, endRun, revive, skipIntro, update, type Game } from './state';
import { MODES } from './content/modes';
import { showNotice, showReward } from './ui/panels';
import { LEVELS, DEMO, type LevelDef } from './levels';
import { WORLDS, worldUnlocked, type WorldDef } from './content/worlds';
import { mapActions } from './ui/mapbar';
import { choose } from './entities/perks';
import { castWave, WAVE_KINDS } from './entities/waves';
import { loadSave, unlocked } from './meta';
import { shopTap, openShop } from './render/shop';
import { startSplash } from './render/splash';
import { cloudSwap } from './render/clouds';
import { tapZones } from './ui/kit';
import { adHooks, requestAd, setAdProvider } from './economy/ads';
import { yandexAds } from './economy/yandexAds';
import { restorePurchases, setRestoredHandler, setStoreProvider } from './economy/store';
import { rustorePay } from './economy/rustorePay';
import { uiBusy } from './ui/panels';
import { startSession, syncMeta } from './economy/session';
import { music, type MusicScene } from './music';
import { ALIVE } from './entities/trees';
import { Input } from './input';
import { Renderer } from './render/renderer';
import { hit, isGame } from './render/hud';
import { loadSettings, saveSettings, setVolume, settings, type VolumeKind } from './settings';
import { sfx } from './audio';
import { installDevHook } from './dev';
import { PRIVACY_URL, openExternal } from './links';
import { policyLink } from './render/settingsPanel';

const canvas = document.getElementById('c') as HTMLCanvasElement;
const ctx = canvas.getContext('2d', { alpha: false })!;
const renderer = new Renderer(ctx);

let dpr = 1;
let W = window.innerWidth;
let H = window.innerHeight;
const params = new URLSearchParams(location.search);
/** Сид из адреса (?seed=) — для тестов и отладки; null — не задан. */
const URL_SEED = ((): number | null => {
  const n = parseInt(params.get('seed') ?? '', 10);
  return Number.isFinite(n) ? n : null;
})();

// Карта мира: в сборке прототипа (или с ?menu=1), если уровень не задан явно в адресе.
const MENU = __GAME__ && (params.get('menu') === '1' || (__DEFAULT_LEVEL__ !== 'demo' && !params.get('level')));
let level: LevelDef = LEVELS[params.get('level') ?? __DEFAULT_LEVEL__] ?? DEMO;
/** Уровень мира, на который встаёт карта: первый открытый и ещё не пройденный. */
function frontLevel(sv: ReturnType<typeof loadSave>, world: WorldDef): LevelDef {
  const open = worldUnlocked(sv, world);
  const id = world.levels.find((x) => open && unlocked(sv, world.levels, x) && !(sv.stars[x] > 0)) ?? (open ? world.levels[world.levels.length - 1] : world.levels[0]);
  return LEVELS[id];
}
if (MENU) {
  // карта открывается на самом дальнем из открытых миров
  const sv = loadSave();
  const world = [...WORLDS].reverse().find((w) => worldUnlocked(sv, w)) ?? WORLDS[0];
  level = frontLevel(sv, world);
}
let g: Game = createGame(seedFromUrl(), W, H, level, { menu: MENU, phase: MENU ? 'menu' : 'intro' });
let paused = false;

function seedFromUrl(): number {
  return URL_SEED ?? CFG.seed;
}

/**
 * Сид нового забега. В игре каждый забег — новый лес, поэтому один и тот же уровень не повторяется;
 * рекламное демо и запуск с ?seed= всегда одинаковые.
 */
function runSeed(lv: LevelDef): number {
  if (URL_SEED !== null || lv.heroHp === null) return seedFromUrl();
  return (Math.random() * 0x7fffffff) | 0;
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

function restart(seed: number | null = null, lv: LevelDef = level): void {
  seed ??= runSeed(lv);
  level = lv;
  g = createGame(seed, W, H, level, { menu: g.hasMenu });
}

/** Назад на карту мира (фоном — текущий уровень). */
function goMap(): void {
  g = createGame(g.seed, W, H, level, { menu: true, phase: 'menu' });
}

/** С карточки победы или поражения — в мастерскую (она открывается поверх карты мира). */
function toWorkshop(): void {
  goMap();
  openShop(g);
}

/** Нажатие экранной кнопки, которое сработает при отпускании пальца (так видно, что кнопка нажалась). */
let tapAt: { x: number; y: number } | null = null;

const input = new Input(
  canvas,
  (x, y) => {
    const ui = renderer.ui;
    if (settings.open) {
      // бегунок берётся сразу, «Готово» — по отпусканию
      const track = ui.volume.find((v) => hit(v.r, x, y));
      if (track) {
        settings.drag = track.kind;
        slide(track.kind, x);
      } else tapAt = { x, y };
      return true;
    }
    if (__GAME__ && uiBusy()) {
      // открыта панель или служебное окно: нажатия идут только в их зоны
      tapAt = { x, y };
      return true;
    }
    if (g.phase === 'menu') {
      // на карте тап срабатывает при отпускании, а ведение пальцем прокручивает путь
      drag = { x0: x, y0: y, y, t: performance.now(), moved: false };
      g.mapVel = 0;
      return true;
    }
    if (g.phase === 'play') {
      // в бою волна уходит сразу, по касанию кнопки; настройки и домик — по отпусканию; всё остальное — джойстик
      for (const b of ui.waves) {
        if (hit(b.r, x, y)) {
          castWave(g, b.kind);
          return true;
        }
      }
      if (!hit(ui.sound, x, y) && !hit(ui.home, x, y)) return false;
    }
    tapAt = { x, y };
    return true;
  },
  () => sfx.unlock(),
);

/** Левый верхний угол: в игре — настройки громкости, в рекламном демо — простой выключатель звука. */
function cornerTap(x: number, y: number): boolean {
  if (!hit(renderer.ui.sound, x, y)) return false;
  if (isGame(g)) settings.open = true;
  else sfx.setMuted(!sfx.muted);
  return true;
}

/** Тап по экранной кнопке вне карты мира (срабатывает при отпускании). */
function uiTap(x: number, y: number): void {
  const ui = renderer.ui;
  if (__GAME__ && !settings.open && (tapZones(x, y) || uiBusy())) return;
  if (settings.open) {
    if (__GAME__ && hit(policyLink.r, x, y)) openExternal(PRIVACY_URL);
    if (hit(ui.settingsClose, x, y)) {
      settings.open = false;
      saveSettings();
    }
    return;
  }
  if (cornerTap(x, y)) return;
  if (hit(ui.home, x, y)) {
    // в бесконечном забеге «домой» — это «закончить и забрать награду»
    if (g.level.endless && g.phase === 'play') endRun(g);
    else goMap();
    return;
  }
  if (g.phase === 'intro') skipIntro(g);
  else if (g.phase === 'won') {
    if (hit(ui.next, x, y) && level.next) {
      const nx = LEVELS[level.next];
      // в новый мир — через облака
      const w = __GAME__ && nx.world !== level.world ? WORLDS.find((q) => q.id === nx.world) : undefined;
      if (w) cloudSwap(() => restart(null, nx), `Мир ${w.number}`, w.name);
      else restart(null, nx);
    }
    else if (hit(ui.workshop, x, y)) toWorkshop();
    else if (hit(ui.replay, x, y)) restart();
  } else if (g.phase === 'lost') {
    if (hit(ui.revive, x, y)) {
      // второй шанс: в игре — за рекламу (у премиума сразу), в рекламном демо — просто так
      const run = g;
      if (isGame(g)) requestAd(g.save, 'revive', () => revive(run));
      else revive(g);
    }
    else if (hit(ui.replay, x, y)) restart();
    else if (hit(ui.workshop, x, y)) toWorkshop();
  } else if (g.phase === 'cards') {
    ui.cards.forEach((r, i) => {
      if (hit(r, x, y)) choose(g, i);
    });
  } else if (g.phase === 'info') {
    if (hit(ui.info, x, y)) closeInfo(g);
  }
}

/** Тап по карте мира или мастерской. */
function menuTap(x: number, y: number): void {
  const ui = renderer.ui;
  if (__GAME__ && tapZones(x, y)) return;
  if (cornerTap(x, y)) return;
  if (__GAME__ && g.panel === 'shop') {
    shopTap(g, ui, x, y);
    return;
  }
  if (hit(ui.shopBtn, x, y)) {
    openShop(g);
    sfx.card();
    return;
  }
  for (const lv of ui.levels) {
    if (hit(lv.r, x, y)) {
      restart(null, LEVELS[lv.id]);
      return;
    }
  }
}

/** Поставить бегунок громкости по положению пальца. */
function slide(kind: VolumeKind, x: number): void {
  const track = renderer.ui.volume.find((v) => v.kind === kind);
  if (track) setVolume(kind, (x - track.x) / track.w);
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
  if (tapAt) {
    // кнопка срабатывает, если палец отпустили там же, где нажали
    const t = tapAt;
    tapAt = null;
    if (Math.hypot(x - t.x, y - t.y) < 30) uiTap(t.x, t.y);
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

// клавиатура: пробел/E — первая готовая волна, 1–4 — волна своего вида, Enter — закрыть окно-подсказку
window.addEventListener('keydown', (e) => {
  if (g.phase === 'info' && (e.code === 'Enter' || e.code === 'Space') && g.info && g.info.t > 0.3) {
    closeInfo(g);
    e.preventDefault();
    return;
  }
  if (g.phase !== 'play') return;
  if (e.code === 'Space' || e.code === 'KeyE') {
    castWave(g);
    e.preventDefault();
  } else if (/^Digit[1-4]$/.test(e.code)) {
    const owned = WAVE_KINDS.filter((k) => g.perks[k] > 0);
    const k = owned[Number(e.code.slice(5)) - 1];
    if (k) castWave(g, k);
  }
});

loadSettings();
if (__GAME__) {
  // в Android-обёртке — настоящая реклама Яндекса; в браузере остаётся тестовая
  const ads = yandexAds();
  if (ads) setAdProvider(ads);
  // покупки — RuStore Pay, если RuStore разрешает платить; иначе лавка закрыта (storeOpen())
  setRestoredHandler((got) => showReward('Покупка', got));
  void rustorePay().then((pay) => {
    if (!pay) return;
    setStoreProvider(pay);
    restorePurchases(g.save);
  });
  // карта: показать другой мир (фоном — его уровень)
  // режим из реестра: уровень собирается в биоме самого дальнего открытого мира
  mapActions.startMode = (id) => {
    const mode = MODES.find((m) => m.id === id);
    if (!mode) return;
    const done = WORLDS[0].levels.filter((lv) => (g.save.stars[lv] ?? 0) > 0).length;
    if (done < mode.unlockAfter) {
      showNotice(mode.locked.title, mode.locked.text);
      return;
    }
    const world = [...WORLDS].reverse().find((w) => worldUnlocked(g.save, w)) ?? WORLDS[0];
    restart(null, mode.build(world));
  };
  // пока идёт реклама, звук молчит (игра при этом стоит на паузе через uiBusy)
  adHooks.air = (on) => sfx.hold(on);
  mapActions.showWorld = (i) => {
    const world = WORLDS[i];
    if (!world) return;
    sfx.gust();
    // мир меняется под облаками
    cloudSwap(() => {
      level = frontLevel(g.save, world);
      goMap();
    }, `Мир ${world.number}`, world.name);
  };
  // начало сессии: счётчик заходов, задания дня, событие недели
  startSession(g.save);
  syncMeta(g.save);
  // экран загрузки — при запуске приложения; в тестовой сборке и на dev-сервере только по ?splash
  if (MENU && (!__DEV_HOOK__ || params.has('splash'))) startSplash();
}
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
    // новые сутки или неделя могли наступить, пока игра открыта или лежала в фоне
    if (__GAME__ && g.phase === 'menu') syncMeta(g.save);
    // при открытых настройках, панели или служебном окне игра стоит на паузе (карта при этом живёт)
    if (settings.open || (__GAME__ && uiBusy() && g.phase !== 'menu')) acc = 0;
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
