// Все числа баланса и визуальные константы — в одном месте.

export const CFG = {
  seed: 20261201,

  // Логика: фиксированный шаг, кадровый dt ограничен 34 мс.
  step: 1 / 120,
  maxFrameDt: 0.034,

  // Проекция (правило — в proj.ts): поворот мира на -angleDeg и наклон земли tilt.
  // angleDeg подобран так, чтобы тропа шла на экране под 25°: tan(angle)·tilt = tan(25°).
  view: {
    angleDeg: 38.8,
    tilt: 0.58,
  },
  camera: {
    anchorY: 0.52, // герой на 52% высоты экрана
    follow: 6, // скорость сглаживания (1/с)
    leadK: 0.38, // упреждение = скорость * k
    leadMax: 70,
    forwardBias: 28, // постоянный сдвиг вперёд по тропе
  },

  path: {
    halfWidth: 150,
    drawFrom: -1300,
    drawTo: 4700,
    edgeStep: 14,
    wallH: 58, // высота скальной стены (юниты)
    cliffH: 120, // высота обрыва
  },

  hero: {
    speed: 165,
    radius: 16,
    minU: 12,
    /** неуязвимость после удара */
    iframes: 0.5,
    /** отталкивание при ударе, юниты */
    knockback: 22,
  },

  joystick: { ring: 46, knob: 22, dead: 6, fullAt: 30 },

  trees: {
    minDistMin: 46,
    minDistMax: 58,
    radius: 25, // препятствие и попадание
    marginTop: 16,
    marginBottom: 14,
    chestClearing: 112,
    cacheClearing: 34,
    hitT: 0.18,
    dieT: 0.2,
    leaves: 9,
    billsMin: 4,
    billsMax: 6,
  },

  zones: {
    rewardJitter: 4,
  },

  weapons: [
    { name: 'Пистолет', dmg: 12, cd: 0.33, bullets: 1, color: '#fff3a0', core: '#ffffff' },
    { name: 'Спарка', dmg: 50, cd: 0.3, bullets: 2, color: '#5fd0ff', core: '#e8fbff' },
    { name: 'Бластер', dmg: 500, cd: 0.25, bullets: 2, color: '#ff9a2e', core: '#fff1d6' },
    { name: 'Миниган', dmg: 1700, cd: 0.22, bullets: 3, color: '#ff2f6d', core: '#ffe3ec' },
  ],

  bullet: {
    speed: 950,
    range: 300,
    life: 0.55,
    height: 22,
    hitR: 24,
  },

  damage: {
    spread: 0.15,
    critChance: 0.18,
    critMin: 1.8,
    critMax: 2.4,
    maxNumbers: 70,
    numberLife: 0.75,
  },

  ally: {
    cooldown: 0.7,
    range: 300,
    rocketSpeed: 620,
    rocketLife: 0.9,
    rocketHeight: 26,
    blast: 78,
    blastDur: 0.32,
    dmg: [160, 1600, 4500],
    spreadMin: 0.8,
    spreadMax: 1.3,
    critChance: 0.2,
    critMult: 2,
    radius: 11,
    speed: 260,
    slots: [
      [-40, -44],
      [-40, 44],
      [-82, 0],
      [-82, -60],
      [-82, 60],
    ] as [number, number][],
  },

  stations: {
    padSize: 84,
    padV: 62,
    payTime: 0.8,
    vanishT: 0.32,
  },

  chest: {
    ring: 74,
    payTime: 1.6,
    radius: 22,
    cardDelay: 1.6,
  },

  money: {
    restMin: 0.25,
    restMax: 0.55,
    magnetStart: 80,
    magnetAccel: 2400,
    magnetMax: 900,
    pickup: 18,
    gravity: 900,
  },

  intro: { duration: 3.4 },

  /** волны (перки): перезарядка по видам, скорость и длина хода фронта, сила */
  /** клад в чаще: что внутри */
  loot: {
    /** монеты — доля награды за уровень, но не меньше coinsMin. Доля небольшая: кладов на уровне до трёх,
     *  и повторные забеги не должны приносить больше самой награды за уровень */
    coinsK: 0.12,
    coinsMin: 10,
    /** янтарь за клад, который на этом уровне открыт впервые */
    amber: 2,
  },

  waves: {
    /** время накопления одной волны, с (повторная карточка — быстрее на 35%) */
    cd: { waveBlast: 6.5, waveFrost: 7.5, waveShock: 7.5, waveVoid: 12 },
    /** запас готовых волн: 1 + число взятых карточек, не больше */
    stackMax: 3,
    /** скорость фронта, юнитов в секунду */
    speed: 520,
    /** сколько фронт проходит вперёд по тропе */
    reach: { waveBlast: 420, waveFrost: 520, waveShock: 520, waveVoid: 320 },
    /** урон по каждой цели — столько секунд стрельбы оружием текущей мощности: взрывная бьёт сильнее всех */
    blastSec: 2.4,
    frostSec: 0.5,
    shockSec: 1,
    frostDur: 3.5,
    shockDur: 3,
    voidBoss: 0.03,
  },

  /** босс любого мира: темп и урон приёмов (урон умножается на угрозу уровня, level.threat) */
  boss: { cd: 2.3, cdEnraged: 1.6, ringR: 175, ringDmg: 22, coneDmg: 14, spikeDmg: 18 },

  // --- Прототип с угрозой ---
  enemies: {
    /** атакующие деревья крепче и богаче обычных */
    hpK: 4,
    rewardK: 2,
    /** шишкомёт: бросает шишку в точку, где стоит герой */
    shooter: { range: 260, cd: [2.8, 3.8] as [number, number], windup: 0.65, flight: 0.95, radius: 38, dmg: [8, 11, 14] },
    /** корнелом: бьёт корнями вокруг себя, если герой рядом */
    slammer: { trigger: 118, cd: 2.6, windup: 1.0, radius: 92, dmg: [18, 24, 30] },
    /** дупло: выпускает пни-бегуны */
    spawner: { range: 300, cd: 3.8, maxAlive: 2, hpK: 0.35, rewardK: 0.3, speed: [90, 98, 106], dmg: [6, 9, 12] },
    /** бум-гриб: запал, радиус взрыва, урон деревьям (× макс. HP зоны) и бобру */
    boomer: { fuse: 0.8, radius: 85, dmgK: 1.2, heroDmg: [10, 14, 18] },
    stumpRadius: 13,
    /** пень ближе этого — стреляем сначала по нему */
    stumpPriority: 230,
    maxCones: 4,
  },
  perks: {
    ricochetRange: 170,
    ricochetK: 0.5,
    burnK: 0.4,
    burnDur: 2,
    rapid: 0.3,
    critChance: 0.15,
    critPower: 0.5,
    greed: 0.4,
    hide: 40,
    regen: 4,
    regenDelay: 2,
    paws: 0.15,
    barkCd: 6,
    heavy: 0.35,
    /** «Соль на хвост»: на столько медленнее Поросль за каждую карточку */
    slowWall: 0.18,
    sap: 3,
  },

  arrow: { dist: 52 },
} as const;

export const COLORS = {
  grass: '#58ad5a',
  grassLight: '#66b965',
  tuft: '#479a49',
  plateau: '#55652d',
  plateauBush: '#47561f',
  plateauBushLight: '#5c6e31',
  rock: '#4b3a20',
  rockDark: '#3e3019',
  rockLight: '#5b472a',
  cliff: '#4a2f25',
  cliffDark: '#3d261e',
  void: '#2e5a2b',
  voidDark: '#284f26',
  outline: '#3b2a1a',
  vine: '#3f8a3c',
  vineLeaf: '#5aa84a',
  pad: '#2c6631',
  padFill: '#ffd23f',
  white: '#ffffff',
  gold: '#ffcc33',
  goldDark: '#d99a12',
  money: '#7ee05a',
  bill: '#71c46a',
  billDark: '#3f8f44',
  yellow: '#ffd23f',
  crit: '#ffe14a',
} as const;

// Контур объектов в CSS-пикселях
export const OUTLINE_PX = 2.75;

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, -apple-system, Roboto, sans-serif';
