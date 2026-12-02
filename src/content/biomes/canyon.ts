// Биом «Колючий каньон» (мир 3): песок, охра, терракотовые скалы, выгоревшее солнце.
// Виды — кактус-канделябр, опунция, юкка. Враги — кактус-курьер, агава-вышибала, депо перекати-поля,
// горлянка-хлопушка; бегуны — перекати-поле; босс — кактус-культурист с чемпионским поясом.
import { COLORS } from '../../config';
import { groundEllipse } from '../../render/util';
import { angryEyes, ell, rrect, shadow, solid } from '../../render/draw';
import type { SpeciesDef, TreePalette } from '../species';
import type { BiomeSpec } from '../biomes';

// ---------- помощники ----------

/** Цвет #rrggbb, сдвинутый к белому (k > 0) или к чёрному (k < 0). */
function tone(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number): number => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k));
  const r = ch((n >> 16) & 255);
  const g = ch((n >> 8) & 255);
  const b = ch(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/**
 * Толстая ветвь-трубка по пути: контур, тёмная сторона справа-снизу, основной тон и блик со сдвигом влево-вверх.
 * Сдвиги подобраны так, что светлые слои не вылезают за контур на концах.
 */
function limb(ctx: CanvasRenderingContext2D, ol: number, path: () => void, w: number, base: string, dark: string, light: string): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  path();
  ctx.lineWidth = w + ol * 2;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  ctx.lineWidth = w;
  ctx.strokeStyle = dark;
  ctx.stroke();
  ctx.save();
  ctx.translate(-w * 0.12, -w * 0.08);
  path();
  ctx.lineWidth = w * 0.66;
  ctx.strokeStyle = base;
  ctx.stroke();
  ctx.translate(-w * 0.12, -w * 0.06);
  path();
  ctx.lineWidth = w * 0.2;
  ctx.strokeStyle = light;
  ctx.stroke();
  ctx.restore();
}

/** Колючки: короткие светлые чёрточки парами (x, y — точка ареолы). */
function spines(ctx: CanvasRenderingContext2D, ol: number, pts: [number, number][], color = '#fff4d0'): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(0.8, ol * 0.4);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const [x, y] of pts) {
    ctx.moveTo(x - 2.6, y - 1.6);
    ctx.lineTo(x, y);
    ctx.lineTo(x + 2.6, y - 1.6);
  }
  ctx.stroke();
}

/** Цветок кактуса: пять лепестков и жёлтая серединка. */
function flower(ctx: CanvasRenderingContext2D, ol: number, x: number, y: number, r: number, color: string): void {
  solid(ctx, ol * 0.7, () => {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i / 5) * Math.PI * 2;
      const px = x + Math.cos(a) * r * 0.62;
      const py = y + Math.sin(a) * r * 0.62;
      ctx.moveTo(px + r * 0.52, py);
      ctx.arc(px, py, r * 0.52, 0, Math.PI * 2);
    }
  }, color);
  ctx.beginPath();
  ctx.arc(x, y, r * 0.36, 0, Math.PI * 2);
  ctx.fillStyle = '#ffe14a';
  ctx.fill();
}

/** Звезда-розетка из острых листьев (юкка): n лучей, внешний радиус R, внутренний r. */
function starPath(ctx: CanvasRenderingContext2D, x: number, y: number, R: number, r: number, n: number, rot: number): void {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i / (n * 2)) * Math.PI * 2;
    const rr = i % 2 === 0 ? R : r;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** Колючий плод (снаряд курьера и «посылки» у него на макушке). */
function spikyFruit(ctx: CanvasRenderingContext2D, ol: number, x: number, y: number, r: number): void {
  // иголки торчат за контур, поэтому рисуются первыми контурным цветом
  ctx.strokeStyle = COLORS.outline;
  ctx.lineWidth = Math.max(0.9, ol * 0.55);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    ctx.moveTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
    ctx.lineTo(x + Math.cos(a) * r * 1.45, y + Math.sin(a) * r * 1.45);
  }
  ctx.stroke();
  // контур снаряда тонкий (правило 3): видимая половина обводки ≈ 1.5 px на экране
  solid(ctx, ol * 0.55, () => {
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 1.1, 0, 0, Math.PI * 2);
  }, '#e8384e');
  ctx.fillStyle = '#ff8a96';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.35, y - r * 0.4, r * 0.32, r * 0.22, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe07a';
  for (const [dx, dy] of [
    [0.35, 0.1],
    [-0.2, 0.45],
    [0.1, -0.5],
  ]) {
    ctx.beginPath();
    ctx.arc(x + dx * r, y + dy * r, Math.max(0.9, r * 0.13), 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Клубок перекати-поля: колючий ободок, клубок веточек, поворот узора rot (катится). */
function tumbleBall(ctx: CanvasRenderingContext2D, ol: number, x: number, y: number, R: number, rot: number): void {
  // торчащие веточки по краю
  ctx.strokeStyle = COLORS.outline;
  ctx.lineWidth = Math.max(0.9, ol * 0.7);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 13; i++) {
    const a = rot + (i / 13) * Math.PI * 2;
    const l = i % 2 ? 1.22 : 1.32;
    ctx.moveTo(x + Math.cos(a) * R * 0.85, y + Math.sin(a) * R * 0.85);
    ctx.lineTo(x + Math.cos(a + 0.12) * R * l, y + Math.sin(a + 0.12) * R * l);
  }
  ctx.stroke();
  const ball = (): void => {
    ctx.beginPath();
    ctx.arc(x, y, R, 0, Math.PI * 2);
  };
  solid(ctx, ol * 0.5, ball, '#b48a50');
  ctx.save();
  ball();
  ctx.clip();
  ctx.fillStyle = '#8e6636';
  ctx.beginPath();
  ctx.arc(x + R * 0.35, y + R * 0.35, R * 0.9, 0, Math.PI * 2);
  ctx.fill();
  // клубок веточек: тёмные и светлые петли
  for (const [col, w, k] of [
    ['#5e3e1e', 1.3, 0],
    ['#e2c28a', 1, 0.9],
  ] as const) {
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(0.7, ol * 0.35 * w);
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = rot + k + i * 0.8;
      ctx.moveTo(x + Math.cos(a) * R * 0.9, y + Math.sin(a) * R * 0.9);
      ctx.ellipse(x, y, R * 0.9, R * 0.42, a, 0, Math.PI * 2);
    }
    ctx.stroke();
  }
  ctx.restore();
  ctx.lineWidth = ol * 0.5;
  ctx.strokeStyle = COLORS.outline;
  ball();
  ctx.stroke();
}

// ---------- виды ----------

/** Кактус-канделябр: колонна с двумя руками, рёбра, колючки, иногда цветок на макушке. */
function drawSaguaro(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  shadow(ctx, 22);
  // руки позади ствола
  limb(ctx, ol, () => {
    ctx.beginPath();
    ctx.moveTo(-4, -42);
    ctx.lineTo(-18, -42);
    ctx.quadraticCurveTo(-29, -42, -29, -54);
    ctx.lineTo(-29, -76);
  }, 13, pal.base, pal.dark, pal.light);
  limb(ctx, ol, () => {
    ctx.beginPath();
    ctx.moveTo(4, -56);
    ctx.lineTo(16, -56);
    ctx.quadraticCurveTo(27, -56, 27, -68);
    ctx.lineTo(27, -88);
  }, 12, pal.base, pal.dark, pal.light);
  const body = (): void => {
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.quadraticCurveTo(-13, -4, -13, -14);
    ctx.lineTo(-13, -88);
    ctx.arc(0, -88, 13, Math.PI, 0);
    ctx.lineTo(13, -14);
    ctx.quadraticCurveTo(13, -4, 16, 0);
    ctx.quadraticCurveTo(0, 3, -16, 0);
    ctx.closePath();
  };
  solid(ctx, ol, body, pal.base);
  ctx.save();
  body();
  ctx.clip();
  ctx.fillStyle = pal.dark;
  ctx.fillRect(5, -110, 20, 114);
  ctx.fillStyle = pal.light;
  ctx.fillRect(-9.5, -96, 4, 90);
  // рёбра
  ctx.strokeStyle = tone(pal.dark, -0.2);
  ctx.lineWidth = ol * 0.45;
  ctx.beginPath();
  for (const x of [-4.5, 3.5]) {
    ctx.moveTo(x, -4);
    ctx.lineTo(x, -92);
  }
  ctx.stroke();
  ctx.restore();
  spines(ctx, ol, [
    [-4.5, -30],
    [-4.5, -60],
    [3.5, -46],
    [3.5, -76],
    [-29, -62],
    [27, -76],
    [-4.5, -88],
  ]);
  if (pal.fruit) flower(ctx, ol, -2, -101, 7, pal.fruit);
}

/** Одна лепёшка опунции: эллипс, повёрнутый на rot; тёмный бок, блик, ареолы. */
function pad(ctx: CanvasRenderingContext2D, ol: number, x: number, y: number, rx: number, ry: number, rot: number, base: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  const p = (): void => {
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  };
  solid(ctx, ol, p, base);
  ctx.save();
  p();
  ctx.clip();
  ctx.fillStyle = tone(base, -0.22);
  ctx.beginPath();
  ctx.ellipse(rx * 0.55, ry * 0.35, rx, ry * 1.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.ellipse(-rx * 0.15, -ry * 0.12, rx * 0.86, ry * 0.9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = tone(base, 0.3);
  ctx.beginPath();
  ctx.ellipse(-rx * 0.4, -ry * 0.45, rx * 0.26, ry * 0.18, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // ареолы с колючками в шахматном порядке
  ctx.fillStyle = '#fff4d0';
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      const ax = (i + (j % 2 ? 0.5 : 0)) * rx * 0.48;
      const ay = j * ry * 0.48;
      if (Math.abs(ax) > rx * 0.7) continue;
      ctx.beginPath();
      ctx.arc(ax, ay, Math.max(0.9, rx * 0.075), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Точка на краю повёрнутого эллипса под углом a (−π/2 — верх лепёшки). */
function rim(x: number, y: number, rx: number, ry: number, rot: number, a: number): [number, number] {
  const ex = Math.cos(a) * rx;
  const ey = Math.sin(a) * ry;
  return [x + ex * Math.cos(rot) - ey * Math.sin(rot), y + ex * Math.sin(rot) + ey * Math.cos(rot)];
}

type Pad = [number, number, number, number, number];
const PADS: Pad[] = [
  [-30, -78, 10, 14, -0.7],
  [30, -84, 10, 14, 0.6],
  [-2, -84, 12, 17, -0.08],
  [-18, -54, 15, 21, -0.45],
  [17, -58, 15, 21, 0.42],
];

/** Опунция: стопка плоских лепёшек на одеревеневшей нижней, сверху плоды. */
function drawOpuntia(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  shadow(ctx, 26);
  // старый одеревеневший ствол: снизу толще, кора в продольных трещинах
  const stem = (): void => {
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.quadraticCurveTo(-7, -14, -9, -40);
    ctx.lineTo(9, -40);
    ctx.quadraticCurveTo(7, -14, 12, 0);
    ctx.quadraticCurveTo(0, 2.5, -12, 0);
    ctx.closePath();
  };
  solid(ctx, ol, stem, pal.trunk);
  ctx.save();
  stem();
  ctx.clip();
  ctx.fillStyle = tone(pal.trunk, -0.22);
  ctx.fillRect(2, -44, 14, 46);
  ctx.strokeStyle = tone(pal.trunk, -0.4);
  ctx.lineWidth = ol * 0.45;
  ctx.beginPath();
  ctx.moveTo(-4, -2);
  ctx.quadraticCurveTo(-6, -20, -3, -36);
  ctx.moveTo(5, -4);
  ctx.quadraticCurveTo(3, -22, 5, -34);
  ctx.stroke();
  ctx.restore();
  for (const [x, y, rx, ry, rot] of PADS) pad(ctx, ol, x, y, rx, ry, rot, pal.base);
  // молодая лепёшка спереди у ствола
  pad(ctx, ol, 11, -24, 10, 14, 0.55, pal.base);
  if (!pal.fruit) return;
  const fruit = pal.fruit;
  const at: [Pad, number][] = [
    [PADS[2], -Math.PI / 2 - 0.45],
    [PADS[2], -Math.PI / 2 + 0.5],
    [PADS[1], -Math.PI / 2],
    [PADS[0], -Math.PI / 2 - 0.2],
    [PADS[3], -Math.PI / 2 - 0.9],
  ];
  for (const [[x, y, rx, ry, rot], a] of at) {
    const [fx, fy] = rim(x, y, rx, ry, rot, a);
    solid(ctx, ol * 0.7, () => {
      ctx.beginPath();
      ctx.ellipse(fx, fy - 2.5, 3.6, 4.6, a + Math.PI / 2, 0, Math.PI * 2);
    }, fruit);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    ctx.arc(fx - 1.2, fy - 4, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Розетка юкки с сухой «юбкой» отмерших листьев под ней. */
function rosette(ctx: CanvasRenderingContext2D, ol: number, x: number, y: number, R: number, pal: TreePalette): void {
  // юбка
  solid(ctx, ol, () => {
    ctx.beginPath();
    ctx.moveTo(x - R * 0.45, y);
    ctx.lineTo(x - R * 0.5, y + R * 0.7);
    for (let i = 0; i <= 4; i++) {
      const px = x - R * 0.5 + (R * i) / 4;
      ctx.lineTo(px, y + R * (i % 2 ? 0.62 : 0.85));
    }
    ctx.lineTo(x + R * 0.45, y);
    ctx.closePath();
  }, tone(pal.trunk, 0.15));
  solid(ctx, ol, () => starPath(ctx, x, y, R, R * 0.5, 11, -Math.PI / 2), pal.dark);
  ctx.fillStyle = pal.base;
  starPath(ctx, x - 1, y - 1.5, R * 0.84, R * 0.42, 11, -Math.PI / 2 + Math.PI / 11);
  ctx.fill();
  ctx.fillStyle = pal.light;
  starPath(ctx, x - 2, y - 3, R * 0.45, R * 0.22, 7, -Math.PI / 2);
  ctx.fill();
}

/** Юкка-растопырка: лохматый ствол, три ветви, на каждой колючая розетка. */
function drawYucca(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  shadow(ctx, 24);
  const bark = pal.trunk;
  const barkD = tone(bark, -0.25);
  const barkL = tone(bark, 0.25);
  // ветви
  limb(ctx, ol, () => {
    ctx.beginPath();
    ctx.moveTo(-2, -40);
    ctx.quadraticCurveTo(-22, -52, -30, -74);
  }, 8, bark, barkD, barkL);
  limb(ctx, ol, () => {
    ctx.beginPath();
    ctx.moveTo(2, -44);
    ctx.quadraticCurveTo(22, -56, 26, -80);
  }, 8, bark, barkD, barkL);
  limb(ctx, ol, () => {
    ctx.beginPath();
    ctx.moveTo(0, -40);
    ctx.quadraticCurveTo(4, -70, 1, -92);
  }, 8, bark, barkD, barkL);
  // ствол
  const trunk = (): void => {
    ctx.beginPath();
    ctx.moveTo(-11, 0);
    ctx.quadraticCurveTo(-6, -6, -6.5, -46);
    ctx.lineTo(6.5, -46);
    ctx.quadraticCurveTo(6, -6, 11, 0);
    ctx.quadraticCurveTo(0, 2.5, -11, 0);
    ctx.closePath();
  };
  solid(ctx, ol, trunk, bark);
  ctx.save();
  trunk();
  ctx.clip();
  ctx.fillStyle = barkD;
  ctx.fillRect(1.5, -50, 12, 52);
  // лохматая кора: чешуйки
  ctx.strokeStyle = tone(bark, -0.4);
  ctx.lineWidth = ol * 0.45;
  ctx.beginPath();
  for (let y = -40; y < -2; y += 7) {
    const dx = (y / 7) % 2 ? 2 : -2;
    ctx.moveTo(dx - 4, y);
    ctx.quadraticCurveTo(dx, y + 3, dx + 4, y);
  }
  ctx.stroke();
  ctx.restore();
  rosette(ctx, ol, -30, -76, 15, pal);
  rosette(ctx, ol, 26, -82, 15, pal);
  rosette(ctx, ol, 1, -94, 16, pal);
}

/** Кактус-канделябр, опунция, юкка. trunk — цвет ствола (у опунции — одеревеневшей лепёшки), fruit — цветы и плоды. */
export const CANYON_SPECIES: SpeciesDef[] = [
  {
    id: 'saguaro',
    top: 104,
    variants: [
      { base: '#5c9f5a', dark: '#3f7d45', light: '#8cc47a', trunk: '#4a7a3f', fruit: '#ff7aa8' },
      { base: '#4e9a82', dark: '#367a66', light: '#7cc0a4', trunk: '#3a6a5a' },
      { base: '#7c9a46', dark: '#5e7a32', light: '#a8c06a', trunk: '#5e7a32', fruit: '#ffd23f' },
    ],
    draw: drawSaguaro,
  },
  {
    id: 'opuntia',
    top: 102,
    variants: [
      { base: '#6fae5e', dark: '#4f8e48', light: '#9ed08a', trunk: '#a89a5e', fruit: '#d8345a' },
      { base: '#7aa89a', dark: '#5a8878', light: '#a8cec0', trunk: '#a89a6a', fruit: '#b0306e' },
      { base: '#94a848', dark: '#748a32', light: '#c0d072', trunk: '#a8945a', fruit: '#f0a030' },
    ],
    draw: drawOpuntia,
  },
  {
    id: 'yucca',
    top: 108,
    variants: [
      { base: '#6f9a4a', dark: '#4f7a36', light: '#9cc070', trunk: '#8a6a48' },
      { base: '#5f8f86', dark: '#43706a', light: '#8cb8ae', trunk: '#7a6450' },
      { base: '#a0a24a', dark: '#7e8034', light: '#c8c872', trunk: '#94704a' },
    ],
    draw: drawYucca,
  },
];

// ---------- враги ----------

/** Кактус-курьер: шаровидный кактус с сумкой через плечо и колючими «посылками» на макушке. */
function drawCourier(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  shadow(ctx, 27);
  const body = (): void => {
    ctx.beginPath();
    ctx.moveTo(-22, 0);
    ctx.bezierCurveTo(-35, -20, -33, -56, -14, -64);
    ctx.quadraticCurveTo(0, -69, 14, -64);
    ctx.bezierCurveTo(33, -56, 35, -20, 22, 0);
    ctx.quadraticCurveTo(0, 4, -22, 0);
    ctx.closePath();
  };
  solid(ctx, ol, body, pal.base);
  ctx.save();
  body();
  ctx.clip();
  ctx.fillStyle = pal.dark;
  ctx.beginPath();
  ctx.ellipse(20, -22, 22, 44, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = pal.light;
  ctx.beginPath();
  ctx.ellipse(-15, -44, 5, 12, 0.25, 0, Math.PI * 2);
  ctx.fill();
  // рёбра
  ctx.strokeStyle = tone(pal.dark, -0.25);
  ctx.lineWidth = ol * 0.5;
  ctx.beginPath();
  for (const x of [-14, -5, 5, 14]) {
    ctx.moveTo(x * 1.15, 2);
    ctx.quadraticCurveTo(x * 1.7, -34, x * 0.6, -66);
  }
  ctx.stroke();
  ctx.restore();
  spines(ctx, ol, [
    [-17, -50],
    [-25, -26],
    [-7, -58],
    [7, -58],
    [-9, -12],
    [9, -10],
  ], '#ffe9a0');
  // ремень сумки через плечо
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-20, -54);
  ctx.quadraticCurveTo(0, -36, 17, -14);
  ctx.lineWidth = 4 + ol * 2;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#7a4a26';
  ctx.stroke();
  // сумка с клапаном
  solid(ctx, ol, () => {
    rrect(ctx, 11, -22, 21, 18, 3);
  }, '#e0a050');
  solid(ctx, ol * 0.7, () => {
    ctx.beginPath();
    ctx.moveTo(11, -22);
    ctx.lineTo(32, -22);
    ctx.lineTo(32, -15);
    ctx.quadraticCurveTo(21.5, -10, 11, -15);
    ctx.closePath();
  }, '#c07a34');
  angryEyes(ctx, ol * 0.8, -3, -40, 8, 6, '#2a1a10');
  // посылки: колючие плоды стопкой на макушке
  spikyFruit(ctx, ol, -9, -69, 6);
  spikyFruit(ctx, ol, 9, -70, 6);
  spikyFruit(ctx, ol, 0, -79, 6.5);
}

/** Лист агавы в повёрнутой системе: основание в (0, 0), кончик вверх на len; красный шип и зубцы по краю. */
function agaveLeaf(ctx: CanvasRenderingContext2D, ol: number, len: number, w: number, bend: number, pal: TreePalette, tip: string): void {
  const hw = w / 2;
  const leaf = (): void => {
    ctx.beginPath();
    ctx.moveTo(-hw, 0);
    ctx.quadraticCurveTo(-hw * 1.1 + bend * 0.5, -len * 0.55, bend, -len);
    ctx.quadraticCurveTo(hw * 1.1 + bend * 0.5, -len * 0.55, hw, 0);
    ctx.closePath();
  };
  // зубцы по краю — тёмные треугольнички под контуром
  ctx.fillStyle = COLORS.outline;
  ctx.beginPath();
  for (const s of [-1, 1]) {
    for (const f of [0.3, 0.55]) {
      const x = s * hw * (1 - f) * 1.05 + bend * f * f;
      const y = -len * f;
      ctx.moveTo(x, y - 2.5);
      ctx.lineTo(x + s * 4, y - 3.5);
      ctx.lineTo(x, y + 1.5);
    }
  }
  ctx.fill();
  solid(ctx, ol, leaf, pal.base);
  ctx.save();
  leaf();
  ctx.clip();
  ctx.fillStyle = pal.dark;
  ctx.fillRect(1, -len - 4, hw + 8, len + 6);
  ctx.strokeStyle = pal.light;
  ctx.lineWidth = Math.max(1, w * 0.12);
  ctx.beginPath();
  ctx.moveTo(-hw * 0.3, -2);
  ctx.quadraticCurveTo(-hw * 0.3 + bend * 0.4, -len * 0.5, bend * 0.9, -len * 0.92);
  ctx.stroke();
  ctx.restore();
  // красный шип на кончике
  solid(ctx, ol * 0.6, () => {
    ctx.beginPath();
    ctx.moveTo(bend - 2.6, -len + 3);
    ctx.lineTo(bend + bend * 0.08, -len - 6);
    ctx.lineTo(bend + 2.6, -len + 3);
    ctx.closePath();
  }, tip);
}

/** Агава-вышибала: розетка толстых листьев с шипами, в сердцевине светятся злые глаза. */
function drawAgave(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  shadow(ctx, 32);
  const tip = '#e0303a';
  // [угол от вертикали, длина, ширина, изгиб]
  const leaves: [number, number, number, number][] = [
    [-0.42, 78, 18, -6],
    [0.38, 82, 18, 6],
    [-1.18, 44, 15, -8],
    [1.2, 43, 15, 8],
    [0.02, 92, 24, 2],
    [-0.8, 57, 17, -6],
    [0.82, 56, 17, 6],
  ];
  for (const [a, len, w, bend] of leaves) {
    ctx.save();
    ctx.translate(0, -6);
    ctx.rotate(a);
    agaveLeaf(ctx, ol, len, w, bend, pal, tip);
    ctx.restore();
  }
  // глаза-щели в сердцевине центрального листа
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sx * 5.5, -44, 4.6, 2.8, sx * 0.4, 0, Math.PI * 2);
    ctx.fillStyle = '#ffdd33';
    ctx.fill();
    ctx.lineWidth = ol * 0.8;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sx * 13, -53);
    ctx.lineTo(sx * 2, -47.5);
    ctx.lineWidth = ol * 1.5;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  // передние короткие листья у земли закрывают основание
  for (const [a, len, w, bend] of [
    [-0.55, 34, 15, -4],
    [0.6, 32, 15, 4],
  ] as [number, number, number, number][]) {
    ctx.save();
    ctx.translate(0, 2);
    ctx.rotate(a);
    agaveLeaf(ctx, ol, len, w, bend, pal, tip);
    ctx.restore();
  }
}

/** Депо перекати-поля: полая сухая колода с аркой-воротами, остановка на столбике, пассажир наверху. */
function drawDepot(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  shadow(ctx, 31);
  const bark = pal.base;
  // знак остановки на столбике (без надписей: круг с клубком)
  limb(ctx, ol, () => {
    ctx.beginPath();
    ctx.moveTo(34, 2);
    ctx.lineTo(34, -46);
  }, 3.5, '#8a8a8a', '#6a6a6a', '#b0b0b0');
  solid(ctx, ol, () => {
    ctx.beginPath();
    ctx.arc(34, -52, 9, 0, Math.PI * 2);
  }, '#ffd23f');
  // пиктограмма: катящийся клубок и черточки скорости
  ctx.fillStyle = COLORS.outline;
  ctx.beginPath();
  ctx.arc(36, -52, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = COLORS.outline;
  ctx.lineWidth = Math.max(0.9, ol * 0.5);
  ctx.beginPath();
  ctx.moveTo(27.5, -54);
  ctx.lineTo(31, -54);
  ctx.moveTo(28.5, -50);
  ctx.lineTo(31, -50);
  ctx.stroke();
  // сухие ветви
  limb(ctx, ol, () => {
    ctx.beginPath();
    ctx.moveTo(-12, -46);
    ctx.quadraticCurveTo(-30, -60, -36, -86);
  }, 7, bark, pal.dark, pal.light);
  limb(ctx, ol, () => {
    ctx.beginPath();
    ctx.moveTo(-30, -66);
    ctx.lineTo(-44, -70);
  }, 4.5, bark, pal.dark, pal.light);
  limb(ctx, ol, () => {
    ctx.beginPath();
    ctx.moveTo(12, -52);
    ctx.lineTo(26, -66);
  }, 6, bark, pal.dark, pal.light);
  // колода с обломанным верхом
  const log = (): void => {
    ctx.beginPath();
    ctx.moveTo(-25, 0);
    ctx.quadraticCurveTo(-19, -30, -19, -60);
    ctx.lineTo(-13, -70);
    ctx.lineTo(-7, -62);
    ctx.lineTo(0, -73);
    ctx.lineTo(7, -64);
    ctx.lineTo(13, -70);
    ctx.lineTo(19, -60);
    ctx.quadraticCurveTo(19, -30, 25, 0);
    ctx.quadraticCurveTo(0, 4, -25, 0);
    ctx.closePath();
  };
  solid(ctx, ol, log, bark);
  ctx.save();
  log();
  ctx.clip();
  ctx.fillStyle = pal.dark;
  ctx.fillRect(7, -80, 24, 84);
  ctx.fillStyle = pal.light;
  ctx.fillRect(-14, -66, 4, 58);
  ctx.strokeStyle = tone(pal.dark, -0.3);
  ctx.lineWidth = ol * 0.5;
  ctx.beginPath();
  ctx.moveTo(-6, -58);
  ctx.quadraticCurveTo(-2, -48, -6, -38);
  ctx.moveTo(12, -54);
  ctx.quadraticCurveTo(15, -36, 11, -18);
  ctx.stroke();
  ctx.restore();
  // полость сверху
  solid(ctx, ol * 0.6, () => {
    ctx.beginPath();
    ctx.ellipse(0, -62, 14, 4, 0, 0, Math.PI * 2);
  }, '#2a1a20');
  // пассажир: перекати-поле выглядывает из полости
  tumbleBall(ctx, ol, 2, -70, 9, 0.4);
  // арка-ворота с глазами
  solid(ctx, ol, () => {
    ctx.beginPath();
    ctx.moveTo(-11, 1);
    ctx.lineTo(-11, -22);
    ctx.arc(0, -22, 11, Math.PI, 0);
    ctx.lineTo(11, 1);
    ctx.closePath();
  }, '#24161c');
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sx * 4.4, -21, 2.8, 2.1, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd23f';
    ctx.fill();
  }
}

/** Горлянка-хлопушка: тыква-бутылка в полоску с пробкой, бечёвкой на горлышке и сердитыми глазами. */
function drawGourd(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  shadow(ctx, 24);
  // плеть с листом у основания
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-6, -2);
  ctx.quadraticCurveTo(-24, 4, -30, -8);
  ctx.quadraticCurveTo(-32, -16, -26, -16);
  ctx.lineWidth = 3 + ol * 2;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeStyle = pal.trunk;
  ctx.stroke();
  solid(ctx, ol * 0.8, () => {
    ctx.beginPath();
    ctx.moveTo(-20, -4);
    ctx.quadraticCurveTo(-14, -18, -2, -12);
    ctx.quadraticCurveTo(-10, -2, -20, -4);
    ctx.closePath();
  }, tone(pal.trunk, 0.15));
  const body = (): void => {
    ctx.beginPath();
    ctx.arc(0, -23, 23, 0, Math.PI * 2);
    ctx.moveTo(8, -46);
    ctx.ellipse(0, -46, 8, 10, 0, 0, Math.PI * 2);
    ctx.moveTo(11, -60);
    ctx.ellipse(0, -60, 11, 11, 0, 0, Math.PI * 2);
  };
  // контур под всем телом, затем заливка — швы между частями не видны
  body();
  ctx.lineWidth = ol * 2;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  ctx.fillStyle = pal.base;
  ctx.fill();
  ctx.save();
  body();
  ctx.clip();
  ctx.fillStyle = pal.dark;
  ctx.beginPath();
  ctx.ellipse(16, -20, 18, 30, 0, 0, Math.PI * 2);
  ctx.ellipse(10, -60, 8, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  // полоски вдоль тыквы
  ctx.strokeStyle = pal.light;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  for (const k of [-0.62, 0, 0.62]) {
    ctx.moveTo(k * 9, -70);
    ctx.quadraticCurveTo(k * 14, -58, k * 6, -46);
    ctx.quadraticCurveTo(k * 34, -26, k * 14, 0);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(-12, -32, 4, 7, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // бечёвка на горлышке
  ctx.strokeStyle = COLORS.outline;
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(-8.5, -47);
  ctx.quadraticCurveTo(0, -44, 8.5, -47);
  ctx.stroke();
  ctx.strokeStyle = '#e8d6a8';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  // пробка
  solid(ctx, ol, () => {
    rrect(ctx, -5, -80, 10, 11, 2.5);
  }, '#c8955a');
  ctx.fillStyle = '#a87440';
  ctx.fillRect(-3, -78, 1.6, 7);
  angryEyes(ctx, ol * 0.8, 0, -26, 8, 6.2, '#2a1a10');
  // поджатый рот
  ctx.strokeStyle = COLORS.outline;
  ctx.lineWidth = ol * 0.9;
  ctx.beginPath();
  ctx.moveTo(-5, -11);
  ctx.quadraticCurveTo(0, -14, 5, -11);
  ctx.stroke();
}

/** Перекати-поле на ножках-веточках: катится, подпрыгивает и сердится. Контур уже выставлен в ctx. */
function drawTumbleRunner(ctx: CanvasRenderingContext2D, ol: number, sw: number, bob: number): void {
  // ножки
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * 4, -8 + bob);
    ctx.lineTo(s * 4.5 + s * sw * 3, 0);
    ctx.lineWidth = 2.6 + ol * 2;
    ctx.strokeStyle = COLORS.outline;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#7a5530';
    ctx.stroke();
  }
  tumbleBall(ctx, ol, 0, -19 + bob, 13, sw * 0.6);
  // глаза и брови
  ctx.lineWidth = ol;
  ctx.strokeStyle = COLORS.outline;
  for (const ex of [-4.2, 4.2]) {
    ell(ctx, ex + 1.5, -20 + bob, 3.1, 3.5);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.stroke();
    ell(ctx, ex + 2.3, -19.4 + bob, 1.5, 1.7);
    ctx.fillStyle = '#111';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(-6, -26 + bob);
  ctx.lineTo(0, -23.5 + bob);
  ctx.moveTo(9, -26 + bob);
  ctx.lineTo(3, -23.5 + bob);
  ctx.stroke();
}

// ---------- босс ----------

/** Перекати-фанат с флажком у ног босса (группа поддержки). */
function fan(ctx: CanvasRenderingContext2D, ol: number, x: number, k: number, flag: string): void {
  ctx.save();
  ctx.translate(x, 0);
  ctx.scale(k, k);
  const o = ol / k;
  limb(ctx, o, () => {
    ctx.beginPath();
    ctx.moveTo(8, -14);
    ctx.lineTo(14, -48);
  }, 3, '#8a6034', '#6a4824', '#b08850');
  solid(ctx, o * 0.8, () => {
    ctx.beginPath();
    ctx.moveTo(14, -48);
    ctx.lineTo(32, -42);
    ctx.lineTo(13, -34);
    ctx.closePath();
  }, flag);
  tumbleBall(ctx, o, 0, -14, 14, 0.3);
  for (const ex of [-4.5, 4.5]) {
    ctx.beginPath();
    ctx.arc(ex, -16, 2, Math.PI, 0);
    ctx.lineWidth = o * 0.8;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Кактус-культурист: колонна с талией и грудью, руки согнуты в позе «бицепсы», пресс кубиками,
 * чемпионский пояс, повязка на лбу и цветок на макушке. Глаза рисуются отдельно.
 */
function drawBossCactus(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  ctx.fillStyle = 'rgba(70,30,10,0.3)';
  groundEllipse(ctx, 0, 2, 96);
  ctx.fill();
  // группа поддержки
  fan(ctx, ol, -98, 1, '#e8463a');
  fan(ctx, ol, 96, 0.85, '#3f8fd0');
  // руки: плечо в сторону, локоть, предплечье вверх; бицепс — бугор на плече
  for (const s of [-1, 1]) {
    limb(ctx, ol, () => {
      ctx.beginPath();
      ctx.moveTo(s * 36, -172);
      ctx.lineTo(s * 82, -172);
      ctx.quadraticCurveTo(s * 104, -172, s * 103, -194);
      ctx.lineTo(s * 94, -244);
    }, 30, pal.base, pal.dark, pal.light);
    // бицепс: крупный бугор поверх плеча, с бликом
    const bulge = (): void => {
      ctx.beginPath();
      ctx.ellipse(s * 68, -186, 25, 20, s * -0.2, 0, Math.PI * 2);
    };
    solid(ctx, ol, bulge, pal.base);
    ctx.save();
    bulge();
    ctx.clip();
    ctx.fillStyle = pal.dark;
    ctx.beginPath();
    ctx.ellipse(s * 74, -170, 26, 12, s * -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.light;
    ctx.beginPath();
    ctx.ellipse(s * 62, -196, 12, 6, s * -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    spines(ctx, ol, [
      [s * 98, -226],
      [s * 101, -206],
      [s * 52, -166],
      [s * 80, -194],
    ]);
  }
  // туловище: талия, грудь, голова-купол
  const body = (): void => {
    ctx.beginPath();
    ctx.moveTo(-56, 0);
    ctx.quadraticCurveTo(-40, -60, -45, -110);
    ctx.quadraticCurveTo(-60, -160, -50, -196);
    ctx.quadraticCurveTo(-44, -226, -40, -244);
    ctx.bezierCurveTo(-36, -284, 36, -284, 40, -244);
    ctx.quadraticCurveTo(44, -226, 50, -196);
    ctx.quadraticCurveTo(60, -160, 45, -110);
    ctx.quadraticCurveTo(40, -60, 56, 0);
    ctx.quadraticCurveTo(0, 8, -56, 0);
    ctx.closePath();
  };
  solid(ctx, ol, body, pal.base);
  ctx.save();
  body();
  ctx.clip();
  ctx.fillStyle = pal.dark;
  ctx.beginPath();
  ctx.ellipse(66, -130, 46, 170, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = pal.light;
  ctx.beginPath();
  ctx.ellipse(-36, -196, 6, 34, 0.05, 0, Math.PI * 2);
  ctx.ellipse(-38, -60, 5, 30, -0.1, 0, Math.PI * 2);
  ctx.fill();
  // рёбра
  ctx.strokeStyle = tone(pal.dark, -0.2);
  ctx.lineWidth = ol * 0.6;
  ctx.beginPath();
  for (const x of [-30, 30]) {
    ctx.moveTo(x * 1.1, -4);
    ctx.quadraticCurveTo(x * 0.8, -110, x * 1.2, -170);
    ctx.quadraticCurveTo(x * 1.1, -220, x * 0.6, -262);
  }
  ctx.stroke();
  // пресс кубиками
  ctx.fillStyle = pal.light;
  ctx.strokeStyle = tone(pal.dark, -0.2);
  ctx.lineWidth = ol * 0.6;
  for (const y of [-72, -96, -120]) {
    for (const x of [-12, 12]) {
      rrect(ctx, x - 10, y - 10, 20, 19, 7);
      ctx.fill();
      ctx.stroke();
    }
  }
  // грудь
  ctx.lineWidth = ol * 0.9;
  ctx.beginPath();
  ctx.moveTo(-42, -168);
  ctx.quadraticCurveTo(-22, -140, -3, -160);
  ctx.moveTo(42, -168);
  ctx.quadraticCurveTo(22, -140, 3, -160);
  ctx.stroke();
  // повязка на лбу
  ctx.fillStyle = '#e8463a';
  ctx.fillRect(-60, -252, 120, 11);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-60, -248, 120, 3);
  // чемпионский пояс
  ctx.fillStyle = '#d99a12';
  ctx.fillRect(-70, -60, 140, 24);
  ctx.fillStyle = '#ffcc33';
  ctx.fillRect(-70, -57, 140, 18);
  ctx.restore();
  // концы повязки развеваются
  solid(ctx, ol * 0.8, () => {
    ctx.beginPath();
    ctx.moveTo(38, -250);
    ctx.quadraticCurveTo(54, -258, 64, -250);
    ctx.lineTo(60, -243);
    ctx.quadraticCurveTo(50, -248, 40, -241);
    ctx.moveTo(38, -246);
    ctx.quadraticCurveTo(52, -244, 58, -232);
    ctx.lineTo(51, -229);
    ctx.quadraticCurveTo(46, -238, 38, -240);
    ctx.closePath();
  }, '#e8463a');
  // пряжка пояса
  solid(ctx, ol, () => {
    ctx.beginPath();
    ctx.ellipse(0, -48, 20, 16, 0, 0, Math.PI * 2);
  }, '#ffe066');
  solid(ctx, ol * 0.7, () => {
    ctx.beginPath();
    ctx.ellipse(0, -48, 13, 10, 0, 0, Math.PI * 2);
  }, '#ffcc33');
  solid(ctx, ol * 0.6, () => {
    starPath(ctx, 0, -48, 8, 3.4, 5, -Math.PI / 2);
  }, '#e8463a');
  // глазницы и брови
  for (const sx of [-1, 1]) {
    solid(ctx, ol, () => {
      ctx.beginPath();
      ctx.ellipse(sx * 19, -222, 13, 9, sx * 0.25, 0, Math.PI * 2);
    }, '#2a1810');
    ctx.beginPath();
    ctx.moveTo(sx * 36, -240);
    ctx.lineTo(sx * 6, -230);
    ctx.lineWidth = ol * 2.6;
    ctx.lineCap = 'round';
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
  }
  // самодовольная улыбка во все зубы
  const mouth = (): void => {
    ctx.beginPath();
    ctx.moveTo(-24, -202);
    ctx.quadraticCurveTo(0, -196, 24, -202);
    ctx.quadraticCurveTo(0, -172, -24, -202);
    ctx.closePath();
  };
  solid(ctx, ol, mouth, '#3a1a14');
  ctx.save();
  mouth();
  ctx.clip();
  ctx.fillStyle = '#fff8e8';
  ctx.fillRect(-26, -204, 52, 8);
  ctx.strokeStyle = 'rgba(59,42,26,0.6)';
  ctx.lineWidth = ol * 0.4;
  ctx.beginPath();
  for (const x of [-12, -4, 4, 12]) {
    ctx.moveTo(x, -204);
    ctx.lineTo(x, -196);
  }
  ctx.stroke();
  ctx.restore();
  spines(ctx, ol, [
    [-30, -30],
    [30, -24],
    [-33, -140],
    [33, -136],
    [-30, -236],
    [30, -232],
    [-14, -262],
    [14, -264],
  ]);
  // цветок-хохолок на макушке
  flower(ctx, ol, 6, -272, 11, '#ff7ab0');
}

/** Колючий плод в полёте. */
function drawThornFruit(ctx: CanvasRenderingContext2D, ol: number): void {
  spikyFruit(ctx, ol, 0, 0, 7.5);
}

/** Вырост Поросли в каньоне: сухая колючая плеть с шипами в обе стороны. */
function wallThorn(ctx: CanvasRenderingContext2D, h: number, sway: number, S: number, i: number): void {
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = '#3b2a1a';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-5 * S, 0);
  ctx.quadraticCurveTo(sway * 0.4 - 3 * S, -h * 0.55, sway * 1.2, -h);
  ctx.quadraticCurveTo(sway * 0.5 + 4 * S, -h * 0.5, 5.5 * S, 0);
  ctx.closePath();
  ctx.fillStyle = i % 2 ? '#9a5a2c' : '#7d4622';
  ctx.fill();
  ctx.stroke();
  // шипы: чередуются по сторонам, к верхушке мельче
  for (let j = 1; j <= 3; j++) {
    const f = j / 4;
    const x = sway * 1.2 * f * f;
    const y = -h * f;
    const side = (j + i) % 2 ? 1 : -1;
    const len = (10 - j * 2) * S;
    ctx.beginPath();
    ctx.moveTo(x, y + 3 * S);
    ctx.lineTo(x + side * len, y - 2 * S);
    ctx.lineTo(x, y - 3 * S);
    ctx.closePath();
    ctx.fillStyle = '#f0d8a0';
    ctx.fill();
    ctx.stroke();
  }
}

export const CANYON: BiomeSpec = {
  id: 'canyon',
  name: 'Колючий каньон',
  ground: {
    grass: '#dcb57a',
    grassLight: '#e7c690',
    tuft: '#a8884e',
    plateau: '#c27a4c',
    bush: '#8c8650',
    bushLight: '#aba468',
    rock: '#a85a38',
    rockDark: '#86422a',
    cliff: '#9a4e30',
    cliffDark: '#783a22',
    void: '#5e2e22',
    vine: '#6e4a2e',
    vineLeaf: '#a89a58',
  },
  zones: [
    { saguaro: 3, opuntia: 4, yucca: 1 },
    { saguaro: 3, opuntia: 2.5, yucca: 2.5 },
    { saguaro: 3.5, opuntia: 1.5, yucca: 3 },
  ],
  deco: ['saguaro', 'yucca'],
  picture: { top: '#f2e4c4', bottom: '#d9b277', dots: 'rgba(150,90,40,0.28)', species: ['saguaro', 'opuntia'] },
  enemies: {
    shooter: {
      id: 'courier',
      name: 'Кактус-курьер',
      text: 'Доставляет колючки бесконтактно — прямо в бобра. Красный круг на земле — пункт выдачи. Не стой в пункте выдачи.',
      short: 'Колючка в пути — уйди с круга!',
      top: 82,
      palette: { base: '#a855b5', dark: '#7f3a8c', light: '#d08ad8', trunk: '#5a3a6a' },
      draw: drawCourier,
    },
    slammer: {
      id: 'agave',
      name: 'Агава-вышибала',
      text: 'Бьёт листьями вокруг себя. Земля краснеет и трескается — значит, тебя нет в списке. Отбеги подальше.',
      short: 'Вышибала замахнулась — отбеги!',
      top: 100,
      palette: { base: '#4f86b8', dark: '#36668f', light: '#86b4dc', trunk: '#2f5070' },
      draw: drawAgave,
    },
    spawner: {
      id: 'depot',
      name: 'Депо перекати-поля',
      text: 'По расписанию выпускает перекати-поле, а те кусают бобра. Бобёр и еноты бьют их первыми. Сруби депо — рейсы отменят.',
      short: 'Сруби депо — рейсы отменят',
      top: 92,
      palette: { base: '#9a8a9e', dark: '#6e5e74', light: '#c4b6c6', trunk: '#5e4e62' },
      draw: drawDepot,
    },
    boomer: {
      id: 'gourd',
      name: 'Горлянка-хлопушка',
      text: 'Подстреленная пухнет и стреляет пробкой — вместе с собой. Валит соседей, бобра тоже задевает: отойди от оранжевого круга.',
      short: 'Горлянка хлопнет — отойди!',
      top: 82,
      palette: { base: '#f0603a', dark: '#c0402a', light: '#ffc070', trunk: '#7a8a3a' },
      draw: drawGourd,
    },
  },
  stump: {
    top: 36,
    palette: { base: '#b48a50', dark: '#8e6636', light: '#e2c28a', trunk: '#5e3e1e' },
    draw: drawTumbleRunner,
  },
  boss: {
    top: 276,
    palette: { base: '#4e9a50', dark: '#2f7038', light: '#7cc070', trunk: '#2f7038' },
    sprite: { w: 260, h: 350, ax: 130, ay: 290 },
    draw: drawBossCactus,
    eyes: { x: 19, y: -222, rx: 9, ry: 5.5, tilt: 0.25 },
    rage: 'Кактус вскипел!',
    moves: { ring: 'сотрясение каньона', volley: 'залпы колючек', spikes: 'дорожка иголок', summon: 'перекати-фанаты' },
    arena: 'rgba(150,60,20,0.22)',
    sparks: ['#ffd23f', '#e08a3a'],
  },
  wall: { body: '#4a2616', edge: '#7a4222', eye: '#ff7a3a', sparks: ['#c9a46a', '#7d4622', '#f0d8a0'], drawSprout: wallThorn },
  fx: {
    crack: '#7a3c22',
    drawCone: drawThornFruit,
    coneSparks: ['#e8384e', '#ffe07a', '#8a1e2a'],
    slamSparks: ['#c9a46a', '#a8804a'],
    boomSparks: ['#ffe08a', '#ff8a3a', '#ffffff'],
  },
};
