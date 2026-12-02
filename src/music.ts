// Фоновая музыка: процедурный секвенсор на WebAudio, без файлов.
// Контекст и мастер общие с эффектами (src/audio.ts), поэтому громкость и mute у них одни.
// Партитуры записаны строками нот по тактам; бас «ум», аккорды «па», ударные и вариации
// собираются из них при загрузке модуля. Ноты планируются вперёд по часам AudioContext.
import { sfx } from './audio';

export type MusicScene = 'off' | 'menu' | 'calm' | 'chase' | 'boss';
type Scene = Exclude<MusicScene, 'off'>;

/** Куда играть. offline — OfflineAudioContext (тест): его состояние не проверяем. */
export interface MusicOut {
  ctx: BaseAudioContext;
  dest: AudioNode;
  offline: boolean;
}

type Inst =
  | 'marimba' | 'toy' | 'pizz' | 'tuba' | 'reed' | 'reedLow' | 'kazoo' | 'whistle' | 'bone'
  | 'slideUp' | 'slideDown' | 'kick' | 'snare' | 'hat' | 'wood' | 'crash';
/** Ударные такта: строка на каждую шестнадцатую, x — удар, o — тихий (у коробочки — низкий брусок). */
type Drums = Partial<Record<'k' | 's' | 'h' | 'w', string>>;

const LOOKAHEAD = 0.15; // планируем вперёд, с
const LATE = 0.03; // шаги, опоздавшие больше чем на столько, пропускаем, а не догоняем
const XF = 0.6; // кроссфейд сцен, с
const MAX_VOICES = 8; // мелодия, бас и джинглы
const LOW_VOICES = 6; // аккорды, ударные и вставки — только пока голосов меньше
const VOL = 0.115; // музыка относительно мастера эффектов: на 7 дБ ниже типичного эффекта; запас в 1 дБ под случайную силу нот (tests/music.mjs)
const STING_VOL = 0.6; // джинглы — на уровне звуков игры
const DUCK = 0.65; // на паузе громкость падает на столько
const STING_DUCK = 0.3; // под джинглом
const OPEN = 18000; // фильтр приглушения открыт
const SHUT = 1100; // и закрыт на паузе

/** Громкость инструментов до шины музыки (сведение). */
const LEVEL: Record<Inst, number> = {
  marimba: 0.17, toy: 0.08, pizz: 0.14, tuba: 0.16, reed: 0.1, reedLow: 0.13, kazoo: 0.15, whistle: 0.085, bone: 0.16,
  slideUp: 0.05, slideDown: 0.05, kick: 0.24, snare: 0.22, hat: 0.05, wood: 0.08, crash: 0.04,
};
/** Затухание тянущихся голосов после отпускания, с. */
const REL: Partial<Record<Inst, number>> = { reed: 0.05, reedLow: 0.05, kazoo: 0.05, whistle: 0.08, bone: 0.15 };
const DRUM: Record<'k' | 's' | 'h', Inst> = { k: 'kick', s: 'snare', h: 'hat' };

/** Аккомпанемент: R — бас-основа, F — чередующийся бас (квинта), c — аккорд. */
const COMP = {
  waltz: { b: 'R...........', c: '....c...c...' },
  oompah: { b: 'R.......F.......', c: '....c.......c...' },
  galop: { b: 'R...F...R...F...', c: '..c...c...c...c.' },
  stomp: { b: 'R.....R.....', c: '............' },
  march68: { b: 'R.....F.....', c: '..c.c...c.c.' },
} as const;

interface SectionDef {
  /** Аккорды по тактам; два в такте — 'Gm7:8 C7:4' (длительности в шестнадцатых). */
  chords: string[];
  /** Мелодия по тактам: 'A4:8 G#4:2 r:2' — нота и длительность в шестнадцатых, r — пауза. */
  mel: string[];
  /** Инструмент мелодии; массив — меняется на каждом проходе петли. */
  lead: Inst | Inst[];
  /** Транспозиция мелодии, полутоны. */
  shift?: number;
  /** Дублировка мелодии: инструмент и сдвиг относительно неё. */
  dbl?: [Inst, number];
  bass: Inst;
  /** Кто играет «па»; нет — без аккордов. */
  chord?: Inst;
  comp: keyof typeof COMP;
  drums: Drums;
  /** Ударные последнего такта секции (заполнение). */
  fill?: Drums;
  /** Тарелка на первую долю секции. */
  crash?: boolean;
  /** Вставки по тактам секции (с нуля): свисток-слайд, пробежка фагота, ответы колокольчика. */
  fx?: Record<number, [Inst, string]>;
}

interface ScoreDef {
  bpm: number; // долей в минуту
  beat: number; // шестнадцатых в доле: 4 — четверть, 6 — пунктирная четверть (6/8)
  bar: number; // шестнадцатых в такте
  swing: number; // запаздывание слабых восьмых, доля шестнадцатой
  center: number; // середина окна аккордов (MIDI): аккорды в полуоктаве вокруг
  tonic: number; // тоника (0 — до), в ней звучат джинглы
  gain: number; // громкость сцены: в напряжённых больше эффектов, музыка уходит дальше
  thin: boolean; // каждый второй проход первая секция без ударных
  secs: SectionDef[];
}

// ---------- Партитуры ----------

// Меню: вальс-развалочка в фа мажоре, 3/4. Фагот, маримба «па-па», пиццикато «ум».
const MENU_A2 = ['A4:6 G#4:2 A4:4', 'C5:4 A4:4 F4:4', 'D5:6 C#5:2 D5:4', 'F5:4 Db5:4 Bb4:4', 'A4:6 G4:2 A4:2 C5:2', 'D5:4 C5:4 A4:4', 'Bb4:4 G4:4 E4:4', 'F4:4 r:2 C5:2 F5:2 r:2'];
const MENU_A2_CH = ['F', 'F/A', 'Bb', 'Bbm6', 'F/C', 'D7', 'Gm7:8 C7:4', 'F'];

// Прогулка: маршик вразвалку в до мажоре, 4/4 со свингом. Маримба, фагот, казу.
const CALM_A2 = ['G4:2 C5:2 E5:2 G5:4 E5:2 C5:4', 'F5:4 D5:2 B4:2 G4:4 r:4', 'E5:2 G5:2 C6:4 B5:2 C6:2 A5:4', 'A5:4 F5:2 A5:2 C6:4 r:4', 'A5:4 F5:2 A5:2 C6:4 A5:4', 'C6:4 A5:2 F#5:2 Eb5:4 r:4', 'E5:4 C5:4 D5:4 B4:4', 'C5:4 r:2 G4:2 C5:4 r:4'];
const CALM_A2_CH = ['C', 'G7', 'C', 'F', 'F', 'F#dim7', 'C/G:8 G7:8', 'C'];

// Погоня: галоп в ре миноре, бас ползёт вниз по хроматизму.
const CHASE_A_CH = ['Dm', 'Dm/C', 'Gm/Bb', 'A7', 'Dm', 'Dm/C', 'Bb', 'A7'];
const CHASE_HEAD = ['A4:1 A4:1 D5:2 A4:1 A4:1 F5:2 A4:1 A4:1 A5:2 G#5:2 A5:2', 'A5:2 F5:2 E5:2 D5:2 C5:2 D5:2 F5:4', 'Bb4:1 Bb4:1 D5:2 Bb4:1 Bb4:1 G5:2 Bb4:1 Bb4:1 Bb5:2 A5:2 Bb5:2', 'A5:2 G5:2 F5:2 E5:2 C#5:2 E5:2 A4:4'];
const CHASE_A2 = [...CHASE_HEAD, CHASE_HEAD[0], CHASE_HEAD[1], 'D5:2 F5:2 Bb5:4 A5:2 G5:2 F5:2 E5:2', 'C#5:2 E5:2 A5:2 E5:2 C#5:2 A4:2 r:4'];

// Босс: гротескный марш в ми миноре, 6/8, с фригийской ступенью (фа). Фагот в низах, колокольчик дразнится.
const BOSS_CH = ['Em', 'Em', 'F', 'Em', 'Am', 'Em', 'F', 'B7'];
const BOSS_RIFF = ['E3:4 E3:2 G3:4 E3:2', 'B3:4 A#3:2 B3:6', 'F3:4 F3:2 A3:4 F3:2', 'E3:6 r:6', 'A3:4 A3:2 C4:4 A3:2', 'B3:4 G3:2 E3:6', 'F3:2 G3:2 A3:2 C4:4 A3:2', 'B3:2 D#4:2 F#4:2 A4:4 F#4:2'];
const BOSS_TEASE: Record<number, [Inst, string]> = {
  1: ['toy', 'r:6 B5:2 A#5:2 B5:2'],
  3: ['toy', 'r:6 E5:1 E5:1 G5:2 E5:2'],
  5: ['toy', 'r:6 B5:2 G5:2 E5:2'],
};

export const SCORES: Record<Scene, ScoreDef> = {
  menu: {
    bpm: 112, beat: 4, bar: 12, swing: 0, center: 60, tonic: 5, gain: 1, thin: true,
    secs: [
      {
        chords: ['F', 'F/A', 'Bb', 'Bdim7', 'F/C', 'D7', 'G7', 'C7'],
        mel: ['A4:6 G#4:2 A4:4', 'C5:4 A4:4 F4:4', 'D5:6 C#5:2 D5:4', 'F5:4 D5:4 B4:4', 'C5:6 Bb4:2 A4:2 G4:2', 'F#4:4 A4:4 C5:4', 'B4:6 D5:2 F5:4', 'E5:4 C5:4 r:4'],
        lead: 'reed', bass: 'pizz', chord: 'marimba', comp: 'waltz', drums: {},
        fx: { 7: ['slideUp', 'r:8 C5:4'] },
      },
      {
        chords: MENU_A2_CH, mel: MENU_A2,
        lead: 'reed', bass: 'pizz', chord: 'marimba', comp: 'waltz', drums: {},
        fill: { w: '........x.o.' },
      },
      {
        // Проигрыш: маримба ведёт, часики «тик-так», фагот карабкается по ступенькам
        chords: ['Bb', 'Bb', 'F/A', 'F/A', 'Gm7', 'C7', 'F', 'C7'],
        mel: ['D5:2 F5:2 D5:2 F5:2 Bb5:4', 'A5:2 Bb5:2 A5:2 G5:2 F5:4', 'C5:2 F5:2 C5:2 F5:2 A5:4', 'C6:2 A5:2 G5:2 F5:2 E5:2 D5:2', 'Bb4:2 D5:2 F5:2 D5:2 Bb4:2 G4:2', 'C5:2 E5:2 G5:2 Bb5:2 G5:2 E5:2', 'A5:4 F5:4 C5:4', 'r:12'],
        lead: 'marimba', bass: 'tuba', chord: 'pizz', comp: 'waltz', drums: { w: 'x...o...o...' },
        fx: { 7: ['reedLow', 'C3:2 E3:2 G3:2 Bb3:2 C4:4'] },
      },
      {
        chords: MENU_A2_CH, mel: MENU_A2,
        lead: ['whistle', 'kazoo'], bass: 'pizz', chord: 'marimba', comp: 'waltz', drums: { h: '....o...o...' },
        fx: { 7: ['slideDown', 'r:10 C6:2'] },
      },
    ],
  },
  calm: {
    bpm: 120, beat: 4, bar: 16, swing: 0.35, center: 62, tonic: 0, gain: 1, thin: true,
    secs: [
      {
        chords: ['C', 'G7', 'C', 'F', 'Fm6', 'C/G', 'D7', 'G7'],
        mel: [...CALM_A2.slice(0, 4), 'Ab5:4 F5:2 Ab5:2 D5:4 r:4', 'G5:2 E5:2 C5:2 E5:2 G5:4 E5:4', 'F#5:2 A5:2 F#5:2 D5:2 C5:4 A4:4', 'B4:4 G4:4 r:8'],
        lead: 'marimba', bass: 'tuba', chord: 'pizz', comp: 'oompah',
        drums: { k: 'o.......o.......', h: '..o...o...o...o.' },
        fx: { 7: ['slideUp', 'r:8 G4:8'] },
      },
      {
        chords: CALM_A2_CH, mel: CALM_A2,
        lead: 'reed', bass: 'tuba', chord: 'pizz', comp: 'oompah',
        drums: { k: 'o.......o.......', h: '..o...o...o...o.' },
        fill: { s: '........o.o.x.x.' },
      },
      {
        // Проигрыш в ля миноре: казу важничает
        chords: ['Am', 'Am/G', 'Dm/F', 'E7', 'Am', 'F', 'D7', 'G7'],
        mel: ['E5:6 E5:2 A5:4 E5:4', 'C5:6 C5:2 E5:4 C5:4', 'D5:6 D5:2 F5:4 A5:4', 'G#5:4 E5:4 B4:4 G#4:4', 'A4:2 C5:2 E5:2 A5:6 G#5:2 A5:2', 'C6:4 A5:4 F5:4 C5:4', 'F#5:4 D5:2 F#5:2 A5:4 C6:4', 'B5:4 G5:2 F5:2 D5:2 B4:2 G4:4'],
        lead: ['kazoo', 'reed'], bass: 'tuba', chord: 'pizz', comp: 'oompah', crash: true,
        drums: { k: 'x.......x.......', s: '....o.......o...', h: '..o...o...o...o.' },
        fill: { s: '....o...x.x.x.x.' },
      },
      {
        chords: CALM_A2_CH, mel: CALM_A2,
        lead: ['whistle', 'marimba'], bass: 'tuba', chord: 'pizz', comp: 'oompah',
        drums: { k: 'o.......o.......', w: 'x.o.x.o.x.o.x.o.' },
        fill: { s: '........x.x.x.x.' },
        fx: { 7: ['slideUp', 'r:12 C5:4'] },
      },
    ],
  },
  chase: {
    bpm: 152, beat: 4, bar: 16, swing: 0, center: 62, tonic: 2, gain: 0.7, thin: false,
    secs: [
      {
        chords: CHASE_A_CH,
        mel: [...CHASE_HEAD, CHASE_HEAD[0], CHASE_HEAD[1], 'F5:2 D5:2 Bb4:2 D5:2 F5:2 Bb5:2 A5:2 G5:2', 'E5:2 C#5:2 A4:4 r:8'],
        lead: 'reed', bass: 'tuba', chord: 'pizz', comp: 'galop',
        drums: { k: 'x.......x.......', s: '....x.......x...', h: '..o...o...o...o.' },
        fx: { 7: ['slideDown', 'r:8 A5:8'] },
      },
      {
        chords: CHASE_A_CH, mel: CHASE_A2,
        lead: 'marimba', bass: 'tuba', chord: 'pizz', comp: 'galop',
        drums: { k: 'x.......x.......', s: '....x.......x...', h: 'o.o.o.o.o.o.o.o.' },
        fill: { s: '....x.......xxxx' },
      },
      {
        // Нагнетание: бас поднимается си-бемоль — до — ре, казу воет
        chords: ['Bb', 'Bb', 'C', 'C', 'Dm', 'Dm', 'E7', 'A7'],
        mel: ['F5:8 D5:4 F5:4', 'Bb5:8 A5:4 G5:4', 'G5:8 E5:4 G5:4', 'C6:8 Bb5:4 G5:4', 'A5:4 F5:2 A5:2 D6:4 C6:2 A5:2', 'Bb5:4 A5:4 G5:2 F5:2 E5:4', 'G#5:2 B5:2 D6:2 B5:2 G#5:2 E5:2 D5:2 B4:2', 'C#5:2 E5:2 G5:2 Bb5:2 A5:4 r:4'],
        lead: ['kazoo', 'whistle'], bass: 'tuba', chord: 'pizz', comp: 'galop', crash: true,
        drums: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
        fill: { s: 'x.x.x.x.xxxxxxxx' },
      },
      {
        chords: CHASE_A_CH, mel: CHASE_A2,
        lead: ['reed', 'kazoo'], dbl: ['marimba', 0], bass: 'tuba', chord: 'pizz', comp: 'galop', crash: true,
        drums: { k: 'x.......x.......', s: '....x.......x...', h: 'o.o.o.o.o.o.o.o.' },
        fill: { s: '....x...x.x.xxxx' },
      },
    ],
  },
  boss: {
    bpm: 80, beat: 6, bar: 12, swing: 0, center: 62, tonic: 4, gain: 0.7, thin: false,
    secs: [
      {
        chords: BOSS_CH, mel: BOSS_RIFF,
        lead: 'reedLow', bass: 'tuba', comp: 'stomp',
        drums: { k: 'x.....x.....', s: '......o.....', h: '..o.o...o.o.' },
        fill: { s: '......xxxxxx' },
        fx: BOSS_TEASE,
      },
      {
        // Чудище подросло: тот же марш октавой выше, фагот дублирует снизу
        chords: BOSS_CH, mel: BOSS_RIFF,
        lead: 'reed', shift: 12, dbl: ['reedLow', -12], bass: 'tuba', comp: 'stomp', crash: true,
        drums: { k: 'x.....x.....', s: '......x.....', h: 'o.o.o.o.o.o.' },
        fill: { s: 'x.x.x.xxxxxx' },
        fx: BOSS_TEASE,
      },
      {
        // Ирония: музыкальная шкатулка посреди битвы, бас на цыпочках
        chords: ['C', 'B7', 'Em', 'E7', 'Am', 'D7', 'F', 'B7'],
        mel: ['E5:4 D5:2 C5:4 E5:2', 'D#5:4 E5:2 F#5:6', 'G5:4 F#5:2 E5:4 B4:2', 'G#5:6 D5:6', 'A5:4 G5:2 E5:4 G5:2', 'F#5:4 E5:2 D5:4 E5:2', 'A5:4 G5:2 F5:4 A5:2', 'B5:4 A5:2 F#5:2 D#5:2 B4:2'],
        lead: ['kazoo', 'toy'], bass: 'tuba', chord: 'pizz', comp: 'march68',
        drums: { k: 'o...........', w: 'x.o.o.x.o.o.' },
        fill: { s: '......x.x.xx' },
      },
      {
        // Тот же грозный марш, но на казу
        chords: BOSS_CH, mel: BOSS_RIFF,
        lead: ['kazoo', 'reed'], shift: 12, dbl: ['reedLow', -12], bass: 'tuba', comp: 'stomp', crash: true,
        drums: { k: 'x.....x.....', s: '...o..x.....', h: 'o.o.o.o.o.o.' },
        fill: { s: 'x.xxx.xxxxxx' },
        fx: BOSS_TEASE,
      },
    ],
  },
};

// ---------- Разбор партитур ----------

type Role = 'lead' | 'dbl' | 'bass' | 'chord' | 'fx' | 'drum';
/** Событие петли: роль, инструмент (у мелодии — из секции), нота, длина в шагах, громкость, секция. */
interface Ev {
  r: Role;
  i: Inst | null;
  m: number;
  l: number;
  v: number;
  s: number;
}
interface Song {
  def: ScoreDef;
  step: number; // длительность шестнадцатой, с
  loop: number; // шагов в петле
  at: Ev[][]; // события по шагам петли
}
interface Chord {
  bass: number;
  alt: number;
  up: number[];
}

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const QUAL: Record<string, number[]> = {
  '': [0, 4, 7], m: [0, 3, 7], '7': [4, 7, 10], m7: [3, 7, 10], m6: [3, 7, 9], dim7: [3, 6, 9], dim: [0, 3, 6], '6': [4, 7, 9], maj7: [4, 7, 11],
};
const BASS_LO = 40; // ми большой октавы: ниже бас не уходит

const pcOf = (name: string): number => {
  const acc = name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0;
  return (STEPS[name[0]] + acc + 12) % 12;
};
/** Нота класса pc в окне [lo, lo + 11]. */
const place = (pc: number, lo: number): number => lo + (((pc - lo) % 12) + 12) % 12;
const mtof = (m: number): number => 440 * 2 ** ((m - 69) / 12);
const clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));

/** Мелодическая строка такта → (шаг, нота, длина); длительности обязаны заполнить такт. */
function line(src: string, bar: number, where: string, cb: (st: number, m: number, l: number) => void): void {
  let pos = 0;
  for (const tok of src.trim().split(/\s+/)) {
    const mm = /^(?:r|([A-G][#b]?)(-?\d)):(\d+)$/.exec(tok);
    if (!mm) throw new Error(`музыка, ${where}: не нота «${tok}»`);
    const l = Number(mm[3]);
    if (mm[1]) cb(pos, (Number(mm[2]) + 1) * 12 + STEPS[mm[1][0]] + (mm[1][1] === '#' ? 1 : mm[1][1] === 'b' ? -1 : 0), l);
    pos += l;
  }
  if (pos !== bar) throw new Error(`музыка, ${where}: длительности ${pos} вместо ${bar}`);
}

/** Аккорд: верхние голоса — в полуоктаве вокруг center (тесно, без грязи в низах), бас — от ми большой. */
function chord(name: string, center: number, where: string): Chord {
  const mm = /^([A-G][#b]?)(maj7|m7|m6|dim7|dim|m|7|6)?(?:\/([A-G][#b]?))?$/.exec(name);
  if (!mm) throw new Error(`музыка, ${where}: не аккорд «${name}»`);
  const root = pcOf(mm[1]);
  const q = mm[2] ?? '';
  const fifth = q.startsWith('dim') ? 6 : 7;
  const up = QUAL[q].map((i) => place((root + i) % 12, center - 6)).sort((a, b) => a - b);
  if (mm[3]) {
    // обращение: в басу указанная нота, чередуется с квинтой (или с основой, если квинта и есть бас)
    const b = pcOf(mm[3]);
    const f = (root + fifth) % 12;
    return { bass: place(b, BASS_LO), alt: place(f === b ? root : f, BASS_LO), up };
  }
  const bass = place(root, BASS_LO);
  return { bass, alt: bass + fifth > BASS_LO + 12 ? bass + fifth - 12 : bass + fifth, up };
}

/** Аккорды такта: 'F' или 'Gm7:8 C7:4'. */
function barChords(src: string, bar: number, center: number, where: string): { at: number; ch: Chord }[] {
  const out: { at: number; ch: Chord }[] = [];
  let pos = 0;
  for (const tok of src.trim().split(/\s+/)) {
    const [name, len] = tok.split(':');
    out.push({ at: pos, ch: chord(name, center, where) });
    pos += len ? Number(len) : bar;
  }
  if (pos !== bar) throw new Error(`музыка, ${where}: аккорды на ${pos} шагов вместо ${bar}`);
  return out;
}

const prio = (e: Ev): number =>
  e.r === 'lead' ? 0 : e.r === 'dbl' ? 1 : e.r === 'bass' ? 2 : e.r === 'drum' ? (e.i === 'kick' || e.i === 'snare' ? 3 : 5) : 4;

function compile(name: string, def: ScoreDef): Song {
  const bars = def.secs.reduce((n, s) => n + s.mel.length, 0);
  const at: Ev[][] = Array.from({ length: bars * def.bar }, () => []);
  let b0 = 0;
  def.secs.forEach((sec, si) => {
    if (sec.chords.length !== sec.mel.length) throw new Error(`музыка, ${name}: в секции ${si + 1} тактов мелодии ${sec.mel.length}, аккордов ${sec.chords.length}`);
    const comp = COMP[sec.comp];
    if (comp.b.length !== def.bar) throw new Error(`музыка, ${name}: аккомпанемент ${sec.comp} не в размер такта`);
    const shift = sec.shift ?? 0;
    sec.mel.forEach((src, b) => {
      const where = `${name}, такт ${b0 + b + 1}`;
      const base = (b0 + b) * def.bar;
      const put = (st: number, e: Ev): void => {
        at[base + st].push(e);
      };
      line(src, def.bar, where, (st, m, l) => {
        put(st, { r: 'lead', i: null, m: m + shift, l, v: 1, s: si });
        if (sec.dbl) put(st, { r: 'dbl', i: sec.dbl[0], m: m + shift + sec.dbl[1], l, v: 1, s: si });
      });
      const fx = sec.fx?.[b];
      if (fx) line(fx[1], def.bar, where, (st, m, l) => put(st, { r: 'fx', i: fx[0], m, l, v: 1, s: si }));
      // гармония: «ум» на сильных долях и на каждой смене аккорда, «па» по шаблону
      const segs = barChords(sec.chords[b], def.bar, def.center, where);
      const chAt = (st: number): Chord => segs.filter((s) => s.at <= st).pop()!.ch;
      const change = (st: number): boolean => st > 0 && segs.some((s) => s.at === st);
      const bassAt: number[] = [];
      for (let st = 0; st < def.bar; st++) if (comp.b[st] !== '.' || change(st)) bassAt.push(st);
      bassAt.forEach((st, j) => {
        const ch = chAt(st);
        const m = comp.b[st] === 'F' && !change(st) ? ch.alt : ch.bass;
        put(st, { r: 'bass', i: sec.bass, m, l: (bassAt[j + 1] ?? def.bar) - st, v: 1, s: si });
      });
      if (sec.chord) {
        for (let st = 0; st < def.bar; st++) {
          if (comp.c[st] === 'c') for (const m of chAt(st).up) put(st, { r: 'chord', i: sec.chord, m, l: 2, v: 1, s: si });
        }
      }
      const dr: Drums = b === sec.mel.length - 1 && sec.fill ? { ...sec.drums, ...sec.fill } : sec.drums;
      for (const key of Object.keys(dr) as (keyof Drums)[]) {
        const pat = dr[key] ?? '';
        if (pat.length !== def.bar) throw new Error(`музыка, ${where}: ударные «${key}» на ${pat.length} шагов вместо ${def.bar}`);
        for (let st = 0; st < def.bar; st++) {
          const c = pat[st];
          if (c === '.') continue;
          if (c !== 'x' && c !== 'o') throw new Error(`музыка, ${where}: в ударных «${c}»`);
          if (key === 'w') put(st, { r: 'drum', i: 'wood', m: c === 'x' ? 1 : 0, l: 1, v: 1, s: si });
          else put(st, { r: 'drum', i: DRUM[key], m: 0, l: 1, v: c === 'x' ? 1 : 0.5, s: si });
        }
      }
      if (b === 0 && sec.crash) put(0, { r: 'drum', i: 'crash', m: 0, l: 1, v: 1, s: si });
    });
    b0 += sec.mel.length;
  });
  for (const evs of at) evs.sort((a, b) => prio(a) - prio(b));
  return { def, step: 60 / def.bpm / def.beat, loop: at.length, at };
}

const SONGS: Record<Scene, Song> = {
  menu: compile('menu', SCORES.menu),
  calm: compile('calm', SCORES.calm),
  chase: compile('chase', SCORES.chase),
  boss: compile('boss', SCORES.boss),
};

// ---------- Синтез ----------

/** Удар: быстрая атака, экспоненциальный спад до тишины к end. */
function perc(p: AudioParam, t: number, peak: number, atk: number, end: number): void {
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + atk);
  p.exponentialRampToValueAtTime(0.0001, end);
}

/** Тянущаяся нота: атака, лёгкий спад до конца удержания, затухание за rel. */
function sus(p: AudioParam, t: number, peak: number, atk: number, hold: number, rel: number): void {
  const h = Math.max(hold, atk + 0.01);
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + atk);
  p.linearRampToValueAtTime(peak * 0.8, t + h);
  p.exponentialRampToValueAtTime(0.0001, t + h + rel);
}

/** Вибрато точками автоматизации detune — без лишних узлов. */
function vib(p: AudioParam, from: number, to: number, cents: number, rate: number): void {
  const half = 0.5 / rate;
  let s = 1;
  p.setValueAtTime(0, from);
  for (let x = from + half / 2; x < to; x += half, s = -s) p.linearRampToValueAtTime(s * cents, x);
}

/** Сколько звучит голос с момента удара, с: по этому времени останавливаем и считаем полифонию. */
function lengthOf(inst: Inst, dur: number, f: number): number {
  switch (inst) {
    case 'marimba':
      return clamp(0.12 + 50 / f, 0.2, 0.45);
    case 'toy':
      return 0.6;
    case 'pizz':
      return clamp(0.06 + 25 / f, 0.12, 0.3);
    case 'tuba':
      return Math.min(dur, 0.45) * 0.85 + 0.08;
    case 'slideUp':
    case 'slideDown':
      return dur + 0.06;
    case 'kick':
      return 0.25;
    case 'snare':
      return 0.15;
    case 'hat':
      return 0.05;
    case 'wood':
      return 0.07;
    case 'crash':
      return 1.1;
    default:
      return Math.max(0.06, dur - 0.035) + (REL[inst] ?? 0.05);
  }
}

/** Плавно забрать параметр с текущего значения. */
function hold(p: AudioParam, now: number): void {
  if (typeof p.cancelAndHoldAtTime === 'function') p.cancelAndHoldAtTime(now);
  else {
    const v = p.value;
    p.cancelScheduledValues(now);
    p.setValueAtTime(v, now);
  }
}

const isHidden = (): boolean => typeof document !== 'undefined' && document.hidden;

interface Graph {
  bus: GainNode; // вся музыка: громкость, приглушение
  lp: BiquadFilterNode; // приглушение на паузе
  dIn: GainNode; // вход задержки
  dl: DelayNode;
  sting: GainNode; // джинглы — мимо приглушения
  all: AudioNode[];
}

interface Playing {
  name: Scene;
  song: Song;
  dry: GainNode;
  wet: GainNode;
  t0: number; // время шага 0
  next: number; // следующий шаг
  until: number; // конец затухания; Infinity — играет
}

export class Music {
  private ctx: BaseAudioContext | null = null;
  private dest: AudioNode | null = null;
  private g: Graph | null = null;
  private noise: AudioBuffer | null = null;
  private playing: Playing[] = [];
  private voices: { a: number; b: number }[] = [];
  private duck = 0;
  private busNow = 0;
  private lpNow = OPEN;
  private stingUntil = 0;
  private lastSting = -9;
  private tonic = 0;
  // счётчики для теста
  private live = 0;
  private notes = 0;
  private maxVoices = 0;
  private pcs: number[] = new Array<number>(12).fill(0);

  constructor(private readonly out: () => MusicOut | null) {
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => this.onVisibility());
  }

  /** Каждый кадр: сцена и приглушение (0 — нет, 1 — пауза). Сам планирует ноты. */
  update(scene: MusicScene, duck: number): void {
    const o = this.out();
    if (!o) {
      // выключен звук или ещё не разблокирован: ничего не планируем, звучавшее гасим и снимаем
      if (this.ctx && this.g) {
        this.reap(this.ctx.currentTime);
        this.drop(this.ctx.currentTime, 0.05);
      }
      return;
    }
    if (!o.offline && o.ctx.state !== 'running') return; // контекст спит — время стоит
    if (o.ctx !== this.ctx || o.dest !== this.dest) this.attach(o);
    const now = o.ctx.currentTime;
    this.voices = this.voices.filter((v) => v.b > now);
    this.reap(now);
    if (isHidden()) {
      this.drop(now, 0.04);
      this.setBus(now, 0, 0.015);
      return;
    }
    this.duck = clamp(Number.isFinite(duck) ? duck : 0, 0, 1);
    this.switchTo(scene, now);
    this.setBus(now, this.busTarget(now), 0.1);
    const hz = OPEN * (SHUT / OPEN) ** this.duck;
    if (Math.abs(hz - this.lpNow) > hz * 0.02) {
      this.g!.lp.frequency.setTargetAtTime(hz, now, 0.12);
      this.lpNow = hz;
    }
    for (const p of this.playing) this.schedule(p, now);
  }

  /** Джингл поверх музыки, в тональности текущей сцены. */
  sting(kind: 'win' | 'lose'): void {
    const o = this.out();
    if (!o || (!o.offline && o.ctx.state !== 'running') || isHidden()) return;
    if (o.ctx !== this.ctx || o.dest !== this.dest) this.attach(o);
    const now = o.ctx.currentTime;
    if (now - this.lastSting < 0.8) return;
    this.lastSting = now;
    const out = this.g!.sting;
    const t0 = now + 0.03;
    const key = this.tonic > 5 ? this.tonic - 12 : this.tonic;
    const n = (inst: Inst, m: number, at: number, dur: number, vel = 1): void => {
      this.note(inst, m, t0 + at, dur, LEVEL[inst] * vel, out, null, true);
    };
    let end: number;
    if (kind === 'win') {
      // «Тук-тук-тук-тук-тук… тук-тук»: казу поёт, бобёр стучит по дереву
      const B = 0.27;
      const tune: [number, number, number][] = [[0, 72, 0.9], [1, 67, 0.45], [1.5, 67, 0.45], [2, 69, 0.9], [3, 67, 0.9], [5, 71, 0.9], [6, 72, 2]];
      for (const [b, m, d] of tune) {
        n('kazoo', m + key, b * B, d * B, 1.3);
        n('wood', b >= 5 ? 0 : 1, b * B, 0.05, 1.3);
      }
      n('tuba', 48 + key, 0, 0.9 * B);
      n('tuba', 43 + key, 5 * B, 0.9 * B);
      n('tuba', 48 + key, 6 * B, 1.5 * B);
      n('marimba', 79 + key, 6 * B, 0.3, 0.8);
      n('marimba', 84 + key, 6 * B, 0.3, 0.8);
      n('slideUp', 72 + key, 6 * B, 1.2 * B, 1.5);
      n('crash', 0, 6 * B, 1, 1.5);
      end = 8 * B;
    } else {
      // Грустный тромбон: три всхлипа вниз по полутонам и долгое «ва-а-а» с качанием на тонике
      const T = 48 + this.tonic;
      [3, 2, 1].forEach((d, i) => n('bone', T + d, i * 0.42, 0.36));
      n('bone', T, 1.26, 1.5);
      end = 2.9;
    }
    this.stingUntil = t0 + end;
    this.setBus(now, this.busTarget(now), 0.05);
  }

  /** Для теста: живые узлы, запланированные ноты, пик полифонии, сцены, высоты нот по классам. */
  stats(): { live: number; notes: number; maxVoices: number; playing: string[]; pcs: number[]; bus: number } {
    return {
      live: this.live,
      notes: this.notes,
      maxVoices: this.maxVoices,
      playing: this.playing.map((p) => (p.until === Infinity ? p.name : p.name + '~')),
      pcs: this.pcs.slice(),
      bus: this.busNow,
    };
  }

  resetStats(): void {
    this.notes = 0;
    this.maxVoices = 0;
    this.pcs.fill(0);
  }

  // ---------- граф и сцены ----------

  private attach(o: MusicOut): void {
    this.detach();
    const c = o.ctx;
    const bus = c.createGain();
    bus.gain.value = 0;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = OPEN;
    lp.Q.value = 0.5;
    // дешёвое эхо вместо реверберации: задержка с затухающей обратной связью
    const dIn = c.createGain();
    const dl = c.createDelay(1);
    dl.delayTime.value = 0.375;
    const fbLp = c.createBiquadFilter();
    fbLp.type = 'lowpass';
    fbLp.frequency.value = 2400;
    const fb = c.createGain();
    fb.gain.value = 0.28;
    const wet = c.createGain();
    wet.gain.value = 0.22;
    const sting = c.createGain();
    sting.gain.value = STING_VOL;
    bus.connect(lp);
    lp.connect(o.dest);
    dIn.connect(dl);
    dl.connect(fbLp);
    fbLp.connect(fb);
    fb.connect(dl);
    fbLp.connect(wet);
    wet.connect(bus);
    sting.connect(o.dest);
    const len = Math.floor(c.sampleRate * 1.5);
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.ctx = c;
    this.dest = o.dest;
    this.g = { bus, lp, dIn, dl, sting, all: [bus, lp, dIn, dl, fbLp, fb, wet, sting] };
    // узлы старого контекста бросаем вместе с ним
    this.voices = [];
    this.live = 0;
    this.busNow = 0;
    this.lpNow = OPEN;
    this.stingUntil = 0;
    this.lastSting = -9;
    this.resetStats();
  }

  private detach(): void {
    for (const p of this.playing) {
      p.dry.disconnect();
      p.wet.disconnect();
    }
    this.playing = [];
    if (this.g) for (const n of this.g.all) n.disconnect();
    this.g = null;
  }

  private switchTo(scene: MusicScene, now: number): void {
    const cur = this.playing.find((p) => p.until === Infinity);
    if ((cur ? cur.name : 'off') === scene) return;
    if (cur) this.fade(cur, now, 0);
    if (scene === 'off') return;
    const back = this.playing.find((p) => p.name === scene);
    if (back) this.fade(back, now, back.song.def.gain); // ещё затухала — вернуть, а не начинать заново
    else this.start(scene, now);
    this.tonic = SONGS[scene].def.tonic;
  }

  private start(name: Scene, now: number): void {
    const c = this.ctx!;
    const g = this.g!;
    const song = SONGS[name];
    const dry = c.createGain();
    const wet = c.createGain();
    for (const n of [dry, wet]) {
      n.gain.setValueAtTime(0, now);
      n.gain.linearRampToValueAtTime(song.def.gain, now + XF);
    }
    dry.connect(g.bus);
    wet.connect(g.dIn);
    this.live += 2;
    g.dl.delayTime.setTargetAtTime(song.step * 3, now, 0.05); // эхо на пунктирную восьмую
    this.playing.push({ name, song, dry, wet, t0: now + 0.05, next: 0, until: Infinity });
  }

  /** Кроссфейд сцены к to (0 — уходит, 1 — возвращается). */
  private fade(p: Playing, now: number, to: number, dur = XF): void {
    for (const n of [p.dry, p.wet]) {
      hold(n.gain, now);
      n.gain.linearRampToValueAtTime(to, now + dur);
    }
    p.until = to > 0 ? Infinity : now + dur;
  }

  /** Погасить все сцены (выключен звук, вкладка в фоне). */
  private drop(now: number, dur: number): void {
    for (const p of this.playing) if (p.until === Infinity || p.until > now + dur) this.fade(p, now, 0, dur);
  }

  /** Отсоединить затихшие сцены. Их голоса доиграют в пустоту и отсоединятся сами. */
  private reap(now: number): void {
    this.playing = this.playing.filter((p) => {
      if (p.until + 0.05 > now) return true;
      p.dry.disconnect();
      p.wet.disconnect();
      this.live -= 2;
      return false;
    });
  }

  private busTarget(now: number): number {
    return VOL * (1 - DUCK * this.duck) * (now < this.stingUntil ? STING_DUCK : 1);
  }

  private setBus(now: number, target: number, tau: number): void {
    if (!this.g || Math.abs(target - this.busNow) < 1e-3) return;
    this.g.bus.gain.setTargetAtTime(target, now, tau);
    this.busNow = target;
  }

  private onVisibility(): void {
    if (!isHidden() || !this.ctx || !this.g) return;
    const now = this.ctx.currentTime;
    this.drop(now, 0.04);
    this.setBus(now, 0, 0.015);
  }

  // ---------- секвенсор ----------

  private schedule(p: Playing, now: number): void {
    const step = p.song.step;
    const end = Math.min(now + LOOKAHEAD, p.until);
    if (p.t0 + p.next * step < now - LATE) p.next = Math.ceil((now - p.t0) / step); // отстали: не догоняем
    for (let t = p.t0 + p.next * step; t < end; t = p.t0 + p.next * step) {
      this.playStep(p, p.next, t);
      p.next++;
    }
  }

  private playStep(p: Playing, n: number, t: number): void {
    const song = p.song;
    const k = n % song.loop;
    const evs = song.at[k];
    if (!evs.length) return;
    const def = song.def;
    const pass = Math.floor(n / song.loop);
    const pos = k % def.bar;
    const swing = def.swing && pos % 4 === 2 ? def.swing * song.step : 0;
    for (const e of evs) {
      if (e.r === 'drum' && def.thin && pass % 2 === 1 && e.s === 0) continue; // лёгкий проход
      const sec = def.secs[e.s];
      const inst = e.i ?? (Array.isArray(sec.lead) ? sec.lead[pass % sec.lead.length] : sec.lead);
      let v = e.v * LEVEL[inst] * (0.9 + Math.random() * 0.2) * (pos === 0 ? 1.1 : 1);
      if (e.r === 'chord') v *= 0.45;
      if (e.r === 'dbl') v *= 0.6;
      const melodic = e.r === 'lead' || e.r === 'dbl' || e.r === 'fx';
      const tt = t + swing + (e.r === 'drum' ? 0 : Math.random() * 0.005);
      const ok = this.note(inst, e.m, tt, e.l * song.step, v, p.dry, melodic ? p.wet : null, e.r === 'lead' || e.r === 'dbl' || e.r === 'bass');
      if (ok && e.r !== 'drum') this.pcs[e.m % 12] += e.l;
    }
  }

  /** Есть ли место для голоса [a, b): проверяем пик наложения на всём его отрезке. */
  private allow(a: number, b: number, hi: boolean): boolean {
    let worst = 0;
    for (const p of this.voices) {
      const x = p.a > a ? p.a : a;
      if (x >= b || p.b <= x) continue;
      let n = 0;
      for (const v of this.voices) if (v.a <= x && x < v.b) n++;
      if (n > worst) worst = n;
    }
    if (worst >= (hi ? MAX_VOICES : LOW_VOICES)) return false;
    this.voices.push({ a, b });
    if (worst + 1 > this.maxVoices) this.maxVoices = worst + 1;
    return true;
  }

  /** Один голос: узлы, огибающие, старт и стоп; по окончании всё отсоединяется. */
  private note(inst: Inst, m: number, t: number, dur: number, vel: number, out: AudioNode, wet: AudioNode | null, hi: boolean): boolean {
    const c = this.ctx;
    const noise = this.noise;
    if (!c || !noise) return false;
    const f = mtof(m);
    const len = lengthOf(inst, dur, f);
    if (!this.allow(t, t + len, hi)) return false;
    const nodes: AudioNode[] = [];
    const oscs: OscillatorNode[] = [];
    let ns: AudioBufferSourceNode | null = null;
    const osc = (type: OscillatorType, hz: number): OscillatorNode => {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(hz, t);
      nodes.push(o);
      oscs.push(o);
      return o;
    };
    const amp = (): GainNode => {
      const g = c.createGain();
      g.gain.value = 0;
      nodes.push(g);
      return g;
    };
    const filt = (type: BiquadFilterType, hz: number, q: number): BiquadFilterNode => {
      const fl = c.createBiquadFilter();
      fl.type = type;
      fl.frequency.setValueAtTime(hz, t);
      fl.Q.value = q;
      nodes.push(fl);
      return fl;
    };
    const fin = (g: GainNode): void => {
      g.connect(out);
      if (wet) g.connect(wet);
    };
    switch (inst) {
      case 'marimba':
      case 'toy': {
        // деревянный брусок: основной тон и быстро гаснущий обертон (у маримбы — две октавы, у колокольчика — негармонический)
        const toy = inst === 'toy';
        const o1 = osc('sine', f);
        const o2 = osc('sine', f * (toy ? 2.756 : 4));
        const g1 = amp();
        const g2 = amp();
        perc(g1.gain, t, vel, 0.003, t + len - 0.01);
        perc(g2.gain, t, vel * (toy ? 0.45 : 0.28), 0.002, t + (toy ? 0.22 : 0.06));
        o1.connect(g1);
        o2.connect(g2);
        fin(g1);
        fin(g2);
        break;
      }
      case 'pizz': {
        // щипок: пила под фильтром, который быстро закрывается
        const o = osc('sawtooth', f);
        const lp = filt('lowpass', Math.min(f * 8, 7000), 2);
        lp.frequency.exponentialRampToValueAtTime(Math.max(f * 1.5, 180), t + 0.15);
        const g = amp();
        perc(g.gain, t, vel, 0.003, t + len - 0.01);
        o.connect(lp);
        lp.connect(g);
        fin(g);
        break;
      }
      case 'tuba': {
        // «ум»: мягкая пила, фильтр держит гармоники до 4-й — бас слышен и в телефоне
        const o = osc('sawtooth', f);
        const lp = filt('lowpass', f * 4, 0.7);
        const g = amp();
        sus(g.gain, t, vel, 0.015, len - 0.08, 0.07);
        o.connect(lp);
        lp.connect(g);
        fin(g);
        break;
      }
      case 'reed':
      case 'reedLow':
      case 'kazoo':
      case 'whistle':
      case 'bone': {
        const rel = REL[inst] ?? 0.05;
        const h = len - rel;
        const o = osc(inst === 'whistle' ? 'triangle' : 'sawtooth', f);
        let head: AudioNode = o;
        if (inst === 'reed' || inst === 'reedLow') {
          // фагот: носовой резонанс фильтра
          const lp = inst === 'reed' ? filt('lowpass', clamp(f * 3, 600, 2600), 4) : filt('lowpass', clamp(f * 3, 300, 1200), 3);
          o.connect(lp);
          head = lp;
          if (h > 0.3) vib(o.detune, t + 0.15, t + h, 10, 5.5);
        } else if (inst === 'kazoo') {
          // казу: жужжащая полоса и «подъезд» к ноте снизу
          const bp = filt('bandpass', Math.max(1100, f * 2.2), 1.3);
          o.connect(bp);
          head = bp;
          o.detune.setValueAtTime(-80, t);
          o.detune.linearRampToValueAtTime(0, t + 0.05);
          if (h > 0.25) vib(o.detune, t + 0.12, t + h, 18, 6);
        } else if (inst === 'bone') {
          // тромбон с сурдиной «уа»: фильтр открывается и закрывается, нота оседает вниз
          const lp = filt('lowpass', f * 1.5, 5);
          lp.frequency.linearRampToValueAtTime(f * 6, t + 0.12);
          lp.frequency.linearRampToValueAtTime(f * 2.5, t + h);
          o.connect(lp);
          head = lp;
          if (h > 0.8) vib(o.detune, t + 0.25, t + h, 40, 6);
          else o.detune.setValueAtTime(0, t + h * 0.6);
          o.detune.linearRampToValueAtTime(-45, t + h + rel);
        } else if (h > 0.3) vib(o.detune, t + 0.12, t + h, 10, 5);
        const g = amp();
        sus(g.gain, t, vel, inst === 'whistle' ? 0.04 : inst === 'kazoo' ? 0.012 : 0.02, h, rel);
        head.connect(g);
        fin(g);
        break;
      }
      case 'slideUp':
      case 'slideDown': {
        // свисток-слайд: глиссандо на октаву
        const o = osc('sine', f);
        o.frequency.exponentialRampToValueAtTime(inst === 'slideUp' ? f * 2 : f / 2, t + dur);
        const g = amp();
        sus(g.gain, t, vel, 0.03, dur, 0.05);
        o.connect(g);
        fin(g);
        break;
      }
      case 'kick': {
        const o = osc('sine', 160);
        o.frequency.exponentialRampToValueAtTime(48, t + 0.11);
        const g = amp();
        perc(g.gain, t, vel, 0.002, t + len - 0.01);
        o.connect(g);
        fin(g);
        break;
      }
      case 'wood': {
        // коробочка: m = 1 — высокий брусок, 0 — низкий
        const hz = m > 0 ? 1250 : 830;
        const o = osc('triangle', hz * 1.08);
        o.frequency.exponentialRampToValueAtTime(hz, t + 0.012);
        const g = amp();
        perc(g.gain, t, vel, 0.001, t + len - 0.01);
        o.connect(g);
        fin(g);
        break;
      }
      case 'snare':
      case 'hat':
      case 'crash': {
        const s = c.createBufferSource();
        s.buffer = noise;
        s.loop = true;
        nodes.push(s);
        ns = s;
        const fl = inst === 'snare' ? filt('bandpass', 1800, 0.9) : filt('highpass', inst === 'hat' ? 7500 : 5000, 0.7);
        const g = amp();
        perc(g.gain, t, vel, 0.002, t + len - 0.01);
        s.connect(fl);
        fl.connect(g);
        fin(g);
        break;
      }
    }
    for (const o of oscs) {
      o.start(t);
      o.stop(t + len);
    }
    if (ns) {
      ns.start(t, Math.random());
      ns.stop(t + len);
    }
    const first: AudioScheduledSourceNode = oscs[0] ?? ns!;
    first.onended = () => {
      for (const nd of nodes) nd.disconnect();
      this.live -= nodes.length;
    };
    this.live += nodes.length;
    this.notes++;
    return true;
  }
}

/** Музыка игры: общий с эффектами контекст и mute. */
export const music = new Music(() => sfx.musicOut());
