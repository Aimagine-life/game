// Dev-хук window.__game для бота и отладки. В прод-сборку не попадает:
// вызов стоит за `if (__DEV_HOOK__)`, который в проде заменяется на false.
import { CFG } from './config';
import { groundDist, scrX, scrY } from './proj';
import { skipIntro, hintTarget, revive, closeInfo, type Game } from './state';
import { WAVES, castWave, type WaveKind } from './entities/waves';
import { cardView, choose, rollStationCards, type CardId } from './entities/perks';
import type { Input } from './input';
import type { UiRects } from './render/hud';
import { sfx } from './audio';
import { WEAPONS, WEAPON_IDS } from './arsenal';
import { SPECIES } from './content/species';
import { BIOMES, BOSS_PATTERNS, ENEMY_ROLES } from './content/biomes';
import { WORLDS, worldUnlocked } from './content/worlds';
import { LEVELS } from './levels';
import { listZones } from './ui/kit';
import { closePanel, openPanel, type PanelId, PANELS, showReward } from './ui/panels';
import { grant, type Reward } from './economy/wallet';
import { adState } from './economy/ads';
import { storeState } from './economy/store';
import * as session from './economy/session';
import { shiftClock } from './time';
import { emit, type GameEvent } from './bus';
import * as daily from './economy/daily';
import * as quests from './economy/quests';
import * as achievements from './economy/achievements';
import * as events from './economy/events';
import * as ads from './economy/ads';
import * as store from './economy/store';
import * as wallet from './economy/wallet';
import * as time from './time';
import * as gear from './economy/gear';
import * as blueprints from './economy/blueprints';
import * as starchest from './economy/starchest';
import * as sawmill from './economy/sawmill';
import { shown } from './ui/fx';
import { GADGETS } from './content/gadgets';
import { MODES } from './content/modes';
import { hasGadgetArt } from './render/gadgets';
import * as meta from './meta';
import { weaponRadius, weaponRange } from './entities/weapons';
import { policyLink } from './render/settingsPanel';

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
    /** Пустить волну (как кнопка); без вида — первая готовая. */
    wave: (kind?: WaveKind) => castWave(api.game(), kind),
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
    /** Панели: открыть, закрыть, зоны нажатия текущего кадра (id и прямоугольник). */
    openPanel: (id: PanelId) => openPanel(id),
    closePanel: () => closePanel(),
    zones: () => listZones(),
    /** Экономика: выдать награду, сдвинуть часы игры (мс), заставить рекламу «не загружаться». */
    grant: (r: Reward) => grant(api.game().save, r, 'dev'),
    /** Выдать награду и показать окно «Получено» (для снимков и проверки эффектов). */
    reward: (r: Reward, title = 'Награда') => showReward(title, grant(api.game().save, r, 'dev')),
    shiftClock: (ms: number) => shiftClock(ms),
    adFail: (on: boolean) => {
      adState.forceFail = on;
    },
    adInstant: (on: boolean) => {
      adState.instant = on;
    },
    adState,
    storeState,
    /** Задания дня и событие недели — пересчитать после сдвига часов. */
    newDay: () => {
      session.syncMeta(api.game().save);
    },
    emit: (e: GameEvent, n = 1, tag = '') => emit(api.game().save, e, n, tag),
    /** Модули экономики целиком — для тестов меты. */
    eco: { daily, quests, achievements, events, ads, store, wallet, time, gear, meta, session, blueprints, starchest, sawmill },
    /** Эффекты кошелька (для теста «награда долетает до плашки»). */
    fx: { shown },
    /** Реестры меты (для test:content): примочки с рисунками и панели; остальные — в модулях eco. */
    /** Реестр волн (для ботов и тестов). */
    WAVES,
    GADGETS,
    hasGadgetArt,
    PANELS,
    MODES,
    /** Арсенал: описания оружия (для тестов баланса). */
    WEAPONS,
    WEAPON_IDS,
    /** Реестры контента (для test:content и ботов по мирам). */
    SPECIES,
    BIOMES,
    ENEMY_ROLES,
    BOSS_PATTERNS,
    WORLDS,
    LEVELS,
    worldUnlocked,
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
    /** зона ссылки на политику конфиденциальности в настройках */
    policyLink: () => policyLink.r,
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
