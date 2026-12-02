// Dev-хук window.__game для бота и отладки. В прод-сборку не попадает:
// вызов стоит за `if (__DEV_HOOK__)`, который в проде заменяется на false.
import { CFG } from './config';
import { groundDist, scrX, scrY } from './proj';
import { skipIntro, hintTarget, revive, closeInfo, type Game } from './state';
import { dropMine, type MineKind } from './entities/mines';
import { cardView, choose, rollStationCards, type CardId } from './entities/perks';
import type { Input } from './input';
import type { UiRects } from './render/hud';
import { sfx } from './audio';
import { WEAPONS, WEAPON_IDS } from './arsenal';
import { weaponRadius, weaponRange } from './entities/weapons';

export interface DevApi {
  game: () => Game;
  restart: (seed?: number, level?: string) => void;
  goMap: () => void;
  setPaused: (p: boolean) => void;
  step: (n: number) => void;
  render: () => void;
  input: Input;
  ui: () => UiRects;
}

export function installDevHook(api: DevApi): void {
  const hook = {
    CFG,
    get g(): Game {
      return api.game();
    },
    /** Ввод (джойстик): active — палец ведёт бобра. */
    input: api.input,
    /** Перезапуск: сид и уровень ('demo' | 'proto'), по умолчанию текущие. */
    restart: (seed?: number, level?: string) => api.restart(seed, level),
    /** Выбрать карточку i в окне выбора. */
    choose: (i: number) => choose(api.game(), i),
    /** Открыть карту мира. */
    map: () => api.goMap(),
    revive: () => revive(api.game()),
    /** Закрыть окно-подсказку («Понятно»). */
    closeInfo: () => closeInfo(api.game()),
    /** Поставить мину (как кнопка); без вида — первая готовая. */
    mine: (kind?: MineKind) => dropMine(api.game(), kind),
    pause: (p = true) => api.setPaused(p),
    /** n шагов логики по CFG.step. */
    step: (n = 1) => api.step(n),
    /** Прокрутить t секунд игрового времени. */
    advance: (t: number) => api.step(Math.round(t / CFG.step)),
    render: () => api.render(),
    skipIntro: () => skipIntro(api.game()),
    teleport: (u: number, v: number) => {
      const g = api.game();
      g.hero.u = u;
      g.hero.v = v;
    },
    give: (n: number) => {
      api.game().money += n;
    },
    /** Ввод в экранных координатах (как джойстик); null — снять. */
    setMove: (x: number | null, y = 0) => {
      api.input.forced = x === null ? null : { x, y };
    },
    /** Какие карточки выпали бы на станции сейчас и как они называются (для теста бонусов под оружие). */
    rollCards: () => rollStationCards(api.game()),
    cardTitle: (id: CardId) => cardView(api.game(), id, -1).title,
    /** Радиус действия оружия в лапах с учётом бонусов. */
    weaponRadius: () => weaponRadius(api.game(), WEAPONS[api.game().hero.weapon]),
    weaponRange: () => weaponRange(api.game(), WEAPONS[api.game().hero.weapon]),
    /** Арсенал: описания оружия (для тестов баланса). */
    WEAPONS,
    WEAPON_IDS,
    /** Расстояние по земле, как в проверках попадания игры. */
    groundDist,
    /** Мировой вектор -> экранный по единой проекции игры (без масштаба камеры). */
    screenOf: (du: number, dv: number) => ({ x: scrX(du, dv), y: scrY(du, dv) }),
    /** Ввод мировым направлением: пересчёт в экранные, как делает игрок пальцем. */
    setMoveWorld: (du: number, dv: number) => {
      const x = scrX(du, dv);
      const y = scrY(du, dv);
      const d = Math.hypot(x, y);
      api.input.forced = d < 1e-6 ? { x: 0, y: 0 } : { x: x / d, y: y / d };
    },
    hint: () => hintTarget(api.game()),
    /** Экранные прямоугольники кнопок (звук, «Сыграть ещё раз»). */
    ui: () => api.ui(),
    soundOn: () => !sfx.muted,
    /** Звук для теста: отрисовать в OfflineAudioContext. */
    sfx,
    /** Экранная позиция героя. */
    heroScreen: () => {
      const g = api.game();
      return { x: g.cam.sx(g.hero.u, g.hero.v), y: g.cam.sy(g.hero.u, g.hero.v) };
    },
    info: () => {
      const g = api.game();
      return {
        phase: g.phase,
        u: g.hero.u,
        v: g.hero.v,
        money: g.money,
        earned: g.earned,
        level: g.hero.level,
        allies: g.allies.map((a) => a.level),
        playTime: g.playTime,
        hp: g.hero.hp,
        dead: g.hero.dead,
        wall: g.wall.u,
        dmgTaken: g.stats.dmgTaken,
        purchases: g.stats.purchases.slice(),
        trees: g.stats.trees,
        opened: g.chest.opened,
      };
    },
  };
  (window as unknown as { __game: typeof hook }).__game = hook;
}
