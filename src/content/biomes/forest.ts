// Биом «Лес» (мир 1 «Верда»): дубы, ивы, ели, плодовые; враги — ель-шишкомёт, дуб-корнелом, дупло, смоляк;
// босс — Гнилой Дуб. Рисунки лежат рядом с записями.
import { COLORS } from '../../config';
import { groundEllipse } from '../../render/util';
import { angryEyes, crown, ell, fs, rrect, shadow, solid, trunk, type Circle } from '../../render/draw';
import type { SpeciesDef, TreePalette } from '../species';
import type { BiomeSpec } from '../biomes';

// ---------- виды деревьев ----------

function drawOak(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette, dark: boolean): void {
  shadow(ctx, dark ? 28 : 25);
  trunk(ctx, ol, dark ? 44 : 40, dark ? 14 : 12, pal.trunk);
  const cs: Circle[] = dark
    ? [
        [0, -68, 30],
        [-27, -56, 20],
        [27, -56, 20],
        [-15, -86, 20],
        [16, -88, 19],
        [-8, -48, 18],
        [10, -48, 18],
      ]
    : [
        [0, -64, 28],
        [-23, -53, 19],
        [23, -53, 19],
        [-13, -80, 18],
        [14, -81, 18],
        [0, -45, 17],
      ];
  crown(ctx, ol, cs, pal);
}

function drawFruit(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  shadow(ctx, 25);
  trunk(ctx, ol, 40, 12, pal.trunk);
  const cs: Circle[] = [
    [0, -64, 27],
    [-20, -55, 18],
    [20, -55, 18],
    [-11, -80, 17],
    [12, -81, 17],
  ];
  crown(ctx, ol, cs, pal);
  const fruits: [number, number][] = [
    [-18, -58],
    [6, -50],
    [17, -66],
    [-6, -74],
    [14, -84],
    [-22, -78],
    [-2, -62],
  ];
  for (const [x, y] of fruits) {
    ctx.beginPath();
    ctx.arc(x, y, 4.4, 0, Math.PI * 2);
    ctx.fillStyle = pal.fruit ?? '#e8463a';
    ctx.fill();
    ctx.lineWidth = ol * 0.75;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.arc(x - 1.4, y - 1.5, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWillow(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  shadow(ctx, 27);
  trunk(ctx, ol, 42, 12, pal.trunk);
  // свисающие ветви
  const strands: [number, number][] = [
    [-30, 34],
    [-21, 44],
    [-11, 40],
    [0, 46],
    [11, 40],
    [21, 44],
    [30, 34],
  ];
  const top = -66;
  ctx.lineJoin = 'round';
  for (let pass = 0; pass < 2; pass++) {
    strands.forEach(([x, len], i) => {
      ctx.beginPath();
      const w = 5;
      ctx.moveTo(x - w, top);
      ctx.lineTo(x - w + 1, top + len - w);
      ctx.arc(x + 1, top + len - w, w, Math.PI, 0, true);
      ctx.lineTo(x + w, top);
      ctx.closePath();
      if (pass === 0) {
        ctx.lineWidth = ol * 2;
        ctx.strokeStyle = COLORS.outline;
        ctx.stroke();
      } else {
        ctx.fillStyle = i % 2 ? pal.dark : pal.base;
        ctx.fill();
      }
    });
  }
  const cs: Circle[] = [
    [0, -74, 27],
    [-21, -66, 18],
    [21, -66, 18],
    [0, -92, 17],
  ];
  crown(ctx, ol, cs, pal);
}

function drawSpruce(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  shadow(ctx, 24);
  trunk(ctx, ol, 18, 11, pal.trunk);
  const tiers: [number, number, number][] = [
    [-12, 33, 40],
    [-36, 27, 36],
    [-60, 20, 34],
  ];
  ctx.lineJoin = 'round';
  for (const [yb, hw, h] of tiers) {
    ctx.beginPath();
    ctx.moveTo(-hw, yb);
    ctx.quadraticCurveTo(0, yb + 7, hw, yb);
    ctx.lineTo(1.5, yb - h);
    ctx.quadraticCurveTo(0, yb - h - 2, -1.5, yb - h);
    ctx.closePath();
    ctx.lineWidth = ol * 2;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    ctx.fillStyle = pal.base;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = pal.dark;
    ctx.beginPath();
    ctx.moveTo(2, yb - h);
    ctx.lineTo(hw + 4, yb + 8);
    ctx.lineTo(6, yb + 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = pal.light;
    ctx.beginPath();
    ctx.moveTo(-2, yb - h + 6);
    ctx.lineTo(-hw * 0.55, yb - 2);
    ctx.lineTo(-hw * 0.3, yb - 1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

/** 5 видов, по 2–3 цветовых варианта. */
export const FOREST_SPECIES: SpeciesDef[] = [
  {
    id: 'oak-light',
    top: 100,
    variants: [
      { base: '#7cc35a', dark: '#5ea548', light: '#a6dd7b', trunk: '#8a5a33' },
      { base: '#93cf55', dark: '#72b03f', light: '#bce680', trunk: '#8a5a33' },
      { base: '#6dbe63', dark: '#4f9f4c', light: '#98d98a', trunk: '#7f5230' },
    ],
    draw: (ctx, ol, pal) => drawOak(ctx, ol, pal, false),
  },
  {
    id: 'oak-dark',
    top: 108,
    variants: [
      { base: '#3f8a3c', dark: '#2e6d31', light: '#5ba653', trunk: '#6e4527' },
      { base: '#2f7a4a', dark: '#215e38', light: '#4a9a63', trunk: '#6e4527' },
      { base: '#4d7f2e', dark: '#3a6422', light: '#689c43', trunk: '#654024' },
    ],
    draw: (ctx, ol, pal) => drawOak(ctx, ol, pal, true),
  },
  {
    id: 'willow',
    top: 108,
    variants: [
      { base: '#9cc84f', dark: '#7aa83a', light: '#c3e27d', trunk: '#7a5a3a' },
      { base: '#7fbf6a', dark: '#5f9f50', light: '#a8da92', trunk: '#7a5a3a' },
    ],
    draw: drawWillow,
  },
  {
    id: 'spruce',
    top: 98,
    variants: [
      { base: '#2f8a57', dark: '#226b43', light: '#46a66e', trunk: '#6b4429' },
      { base: '#3a7f4c', dark: '#2a6339', light: '#539a64', trunk: '#6b4429' },
      { base: '#2a6f5a', dark: '#1f5546', light: '#408b73', trunk: '#6b4429' },
    ],
    draw: drawSpruce,
  },
  {
    id: 'fruit',
    top: 99,
    variants: [
      { base: '#63b052', dark: '#4a9142', light: '#8acd70', trunk: '#875632', fruit: '#e8463a' },
      { base: '#6fba4e', dark: '#549b3b', light: '#97d372', trunk: '#875632', fruit: '#f5a623' },
      { base: '#58a45a', dark: '#418845', light: '#7ec27d', trunk: '#875632', fruit: '#f4d23c' },
    ],
    draw: drawFruit,
  },
];

// ---------- враги ----------

function drawShooter(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  drawSpruce(ctx, ol, pal);
  // висящие шишки
  for (const [x, y] of [
    [-24, -14],
    [22, -16],
    [-18, -40],
    [17, -38],
  ]) {
    ctx.beginPath();
    ctx.ellipse(x, y, 3.6, 5.2, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#7a4a24';
    ctx.fill();
    ctx.lineWidth = ol * 0.7;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
  }
  angryEyes(ctx, ol * 0.8, 0, -40, 7.5, 5, '#2a1a10');
}

function drawSlammer(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  // корни
  ctx.lineJoin = 'round';
  for (const [x0, x1, y1] of [
    [-6, -30, 3],
    [6, 30, 3],
    [-3, -18, 7],
    [3, 20, 7],
  ]) {
    ctx.beginPath();
    ctx.moveTo(x0 - 4, -6);
    ctx.quadraticCurveTo((x0 + x1) / 2, 0, x1, y1);
    ctx.lineTo(x0 + 4, -2);
    ctx.closePath();
    ctx.fillStyle = pal.trunk;
    ctx.fill();
    ctx.lineWidth = ol;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
  }
  drawOak(ctx, ol, pal, true);
  // лианы Поросли поверх кроны
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#b77ed6';
  ctx.lineWidth = ol * 1.1;
  ctx.beginPath();
  ctx.moveTo(-30, -50);
  ctx.quadraticCurveTo(-10, -80, 12, -60);
  ctx.quadraticCurveTo(26, -48, 30, -70);
  ctx.moveTo(-20, -90);
  ctx.quadraticCurveTo(0, -70, 20, -92);
  ctx.stroke();
  // светящиеся глаза-щели
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sx * 10, -64, 6, 3.6, sx * 0.35, 0, Math.PI * 2);
    ctx.fillStyle = '#ff4fd8';
    ctx.fill();
    ctx.lineWidth = ol * 0.8;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sx * 18, -73);
    ctx.lineTo(sx * 4, -67);
    ctx.lineWidth = ol * 1.6;
    ctx.stroke();
  }
}

function drawSpawner(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  shadow(ctx, 30);
  const cs: Circle[] = [
    [0, -68, 20],
    [-17, -59, 14],
    [17, -59, 14],
    [0, -84, 13],
  ];
  crown(ctx, ol, cs, pal);
  trunk(ctx, ol, 54, 38, pal.trunk);
  // кольца коры
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = ol * 0.6;
  ctx.beginPath();
  ctx.moveTo(-15, -44);
  ctx.quadraticCurveTo(-6, -40, 2, -44);
  ctx.moveTo(4, -10);
  ctx.quadraticCurveTo(10, -7, 16, -11);
  ctx.stroke();
  // дупло с глазами
  ctx.beginPath();
  ctx.ellipse(0, -27, 10.5, 13.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#24150c';
  ctx.fill();
  ctx.lineWidth = ol;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sx * 4.2, -29, 2.6, 2, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd23f';
    ctx.fill();
  }
}

/** Смоляк: короткий ствол и большой пузырь светящейся янтарной смолы. */
function drawResin(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  shadow(ctx, 24);
  trunk(ctx, ol, 22, 20, pal.trunk);
  // хвойные лапки вокруг пузыря
  for (const [x, y, a] of [
    [-24, -30, -0.8],
    [24, -32, 0.8],
    [-14, -58, -0.3],
    [16, -58, 0.35],
  ]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    solid(ctx, ol, () => {
      ctx.beginPath();
      ctx.moveTo(0, 10);
      ctx.lineTo(-7, -6);
      ctx.lineTo(0, -12);
      ctx.lineTo(7, -6);
      ctx.closePath();
    }, '#2f7a4a');
    ctx.restore();
  }
  const blob = (): void => {
    ctx.beginPath();
    ctx.arc(0, -38, 24, 0, Math.PI * 2);
  };
  solid(ctx, ol, blob, pal.base);
  ctx.save();
  blob();
  ctx.clip();
  ctx.fillStyle = pal.dark;
  ctx.beginPath();
  ctx.arc(10, -28, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = pal.base;
  ctx.beginPath();
  ctx.arc(-3, -42, 20, 0, Math.PI * 2);
  ctx.fill();
  // пузырьки в смоле
  ctx.fillStyle = pal.light;
  for (const [x, y, r] of [
    [-11, -52, 5],
    [8, -46, 2.6],
    [12, -34, 2],
    [-14, -32, 2.2],
  ]) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  angryEyes(ctx, ol * 0.8, 0, -38, 7, 4.6, '#5a2a08');
}

/** Пень-бегун: ножки, тело-пень с годичными кольцами, росток, сердитые глаза. */
function drawStump(ctx: CanvasRenderingContext2D, ol: number, sw: number, bob: number): void {
  // ножки
  rrect(ctx, -7 + sw * 2.5, -7, 5, 8, 2);
  fs(ctx, '#5b3a22');
  rrect(ctx, 2 - sw * 2.5, -7, 5, 8, 2);
  fs(ctx, '#5b3a22');
  // тело-пень
  rrect(ctx, -11, -30 + bob, 22, 25, 4);
  fs(ctx, '#a8743f');
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(3, -28 + bob, 7, 22);
  ell(ctx, 0, -30 + bob, 11, 4.4);
  fs(ctx, '#d8b07a');
  ctx.beginPath();
  ctx.ellipse(0, -30 + bob, 6, 2.3, 0, 0, Math.PI * 2);
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#a8743f';
  ctx.stroke();
  ctx.lineWidth = ol;
  ctx.strokeStyle = COLORS.outline;
  // росток
  ctx.beginPath();
  ctx.moveTo(2, -33 + bob);
  ctx.quadraticCurveTo(4, -40 + bob, 9, -41 + bob);
  ctx.quadraticCurveTo(6, -36 + bob, 2, -33 + bob);
  fs(ctx, '#7ee05a');
  // глаза
  for (const ex of [-4.5, 4.5]) {
    ell(ctx, ex + 2, -19 + bob, 3.2, 3.6);
    fs(ctx, '#ffffff');
    ell(ctx, ex + 3, -18.5 + bob, 1.5, 1.7);
    ctx.fillStyle = '#111';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(-5, -25 + bob);
  ctx.lineTo(1, -22.5 + bob);
  ctx.moveTo(11, -25 + bob);
  ctx.lineTo(5, -22.5 + bob);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-1, -12 + bob);
  ctx.quadraticCurveTo(3, -14 + bob, 7, -12 + bob);
  ctx.stroke();
}

/** Гнилой Дуб: огромный ствол с пастью-дуплом, корни, фиолетовая крона Поросли. Глаза рисуются отдельно. */
function drawBossTree(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  ctx.fillStyle = 'rgba(20,10,30,0.3)';
  groundEllipse(ctx, 0, 2, 96);
  ctx.fill();
  // корни
  for (const [x1, y1, w] of [
    [-96, 8, 14],
    [94, 6, 14],
    [-60, 22, 12],
    [62, 20, 12],
    [-20, 26, 10],
    [24, 26, 10],
  ]) {
    solid(ctx, ol, () => {
      ctx.beginPath();
      ctx.moveTo(x1 > 0 ? 18 : -18, -22);
      ctx.quadraticCurveTo(x1 * 0.6, -4, x1, y1);
      ctx.lineTo(x1 + (x1 > 0 ? -w : w) * 0.4, y1 + 3);
      ctx.quadraticCurveTo(x1 * 0.4, 6, x1 > 0 ? 4 : -4, -6);
      ctx.closePath();
    }, pal.trunk);
  }
  // ветви-руки
  for (const sx of [-1, 1]) {
    solid(ctx, ol, () => {
      ctx.beginPath();
      ctx.moveTo(sx * 30, -120);
      ctx.quadraticCurveTo(sx * 80, -130, sx * 104, -176);
      ctx.lineTo(sx * 92, -182);
      ctx.quadraticCurveTo(sx * 70, -146, sx * 26, -146);
      ctx.closePath();
    }, pal.trunk);
  }
  // ствол
  solid(ctx, ol, () => {
    ctx.beginPath();
    ctx.moveTo(-52, 0);
    ctx.quadraticCurveTo(-40, -70, -36, -150);
    ctx.lineTo(36, -150);
    ctx.quadraticCurveTo(40, -70, 52, 0);
    ctx.closePath();
  }, pal.trunk);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-52, 0);
  ctx.quadraticCurveTo(-40, -70, -36, -150);
  ctx.lineTo(36, -150);
  ctx.quadraticCurveTo(40, -70, 52, 0);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(10, -160, 60, 170);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = ol * 0.8;
  for (const x of [-26, -8, 14, 30]) {
    ctx.beginPath();
    ctx.moveTo(x, -6);
    ctx.quadraticCurveTo(x + 6, -70, x - 2, -146);
    ctx.stroke();
  }
  ctx.restore();
  // глазницы
  for (const sx of [-1, 1]) {
    solid(ctx, ol, () => {
      ctx.beginPath();
      ctx.ellipse(sx * 19, -96, 13, 9, sx * 0.25, 0, Math.PI * 2);
    }, '#1d1226');
  }
  // пасть-дупло
  solid(ctx, ol, () => {
    ctx.beginPath();
    ctx.moveTo(-26, -58);
    ctx.lineTo(-18, -66);
    ctx.lineTo(-10, -58);
    ctx.lineTo(0, -68);
    ctx.lineTo(10, -58);
    ctx.lineTo(18, -66);
    ctx.lineTo(26, -58);
    ctx.quadraticCurveTo(14, -26, 0, -28);
    ctx.quadraticCurveTo(-14, -26, -26, -58);
    ctx.closePath();
  }, '#1d1226');
  // крона Поросли
  const cs: Circle[] = [
    [0, -200, 62],
    [-62, -180, 42],
    [62, -182, 42],
    [-34, -240, 40],
    [36, -244, 40],
    [-88, -150, 28],
    [90, -152, 28],
  ];
  crown(ctx, ol, cs, pal);
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#c799ef';
  ctx.lineWidth = ol * 1.4;
  ctx.beginPath();
  ctx.moveTo(-80, -190);
  ctx.quadraticCurveTo(-30, -240, 20, -200);
  ctx.quadraticCurveTo(50, -170, 84, -210);
  ctx.moveTo(-40, -150);
  ctx.quadraticCurveTo(0, -170, 50, -150);
  ctx.stroke();
  // свисающие плети
  ctx.strokeStyle = '#7c62a8';
  ctx.lineWidth = ol * 1.6;
  for (const x of [-70, -40, 46, 76]) {
    ctx.beginPath();
    ctx.moveTo(x, -150);
    ctx.quadraticCurveTo(x + 8, -120, x - 4, -96);
    ctx.stroke();
  }
}

/** Шишка в полёте. */
function drawCone(ctx: CanvasRenderingContext2D, ol: number): void {
  ctx.beginPath();
  ctx.ellipse(0, 0, 6, 9, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#8a5a33';
  ctx.fill();
  ctx.lineWidth = ol;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-5, -3);
  ctx.lineTo(5, 1);
  ctx.moveTo(-5, 3);
  ctx.lineTo(5, -3);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = '#5a3a20';
  ctx.stroke();
}

/** Вырост Поросли в лесу: лиловое щупальце со светящимся кончиком. */
function wallTendril(ctx: CanvasRenderingContext2D, h: number, sway: number, S: number): void {
  ctx.beginPath();
  ctx.moveTo(-6 * S, 0);
  ctx.quadraticCurveTo(sway, -h * 0.5, sway * 1.4, -h);
  ctx.quadraticCurveTo(sway * 0.5 + 6 * S, -h * 0.45, 7 * S, 0);
  ctx.closePath();
  ctx.fillStyle = '#6b3d80';
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = '#3b2a1a';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(sway * 1.3, -h + 3 * S, 3 * S, 0, Math.PI * 2);
  ctx.fillStyle = '#c77dff';
  ctx.fill();
}

export const FOREST: BiomeSpec = {
  id: 'forest',
  name: 'Лес',
  ground: {
    grass: '#58ad5a',
    grassLight: '#66b965',
    tuft: '#479a49',
    plateau: '#55652d',
    bush: '#47561f',
    bushLight: '#5c6e31',
    rock: '#4b3a20',
    rockDark: '#3e3019',
    cliff: '#4a2f25',
    cliffDark: '#3d261e',
    void: '#2e5a2b',
    vine: '#3f8a3c',
    vineLeaf: '#5aa84a',
  },
  zones: [
    { 'oak-light': 4, 'oak-dark': 0.5, willow: 1, spruce: 1, fruit: 3 },
    { 'oak-light': 1.2, 'oak-dark': 2, willow: 3, spruce: 3, fruit: 1 },
    { 'oak-light': 0.4, 'oak-dark': 4, willow: 1.2, spruce: 3.5, fruit: 0.3 },
  ],
  deco: ['oak-dark', 'spruce'],
  picture: { top: '#86c060', bottom: '#6aa34c', dots: 'rgba(40,90,30,0.35)', species: ['spruce', 'oak-light'] },
  enemies: {
    shooter: {
      id: 'shooter',
      name: 'Ель-шишкомёт',
      text: 'Целится в бобра и бросает шишку. Красный круг на земле — туда она упадёт. Уйди с круга!',
      short: 'Уйди с красного круга!',
      top: 98,
      palette: { base: '#d0782f', dark: '#9e5420', light: '#eda35b', trunk: '#6b4429' },
      draw: drawShooter,
    },
    slammer: {
      id: 'slammer',
      name: 'Дуб-корнелом',
      text: 'Бьёт корнями вокруг себя. Земля вокруг краснеет и трескается — отбеги подальше.',
      short: 'Дуб замахнулся — отбеги!',
      top: 108,
      palette: { base: '#6a5490', dark: '#4c3b6c', light: '#8a74b3', trunk: '#4a3326' },
      draw: drawSlammer,
    },
    spawner: {
      id: 'spawner',
      name: 'Дупло',
      text: 'Выпускает пни-бегунов, которые кусают бобра. Бобёр и еноты бьют их первыми. Сруби дупло — пни кончатся.',
      short: 'Сруби дупло — пни кончатся',
      top: 96,
      palette: { base: '#557a3a', dark: '#3f5e2a', light: '#739a52', trunk: '#7a5232' },
      draw: drawSpawner,
    },
    boomer: {
      id: 'boomer',
      name: 'Смоляк',
      text: 'Подстреленный раздувается и взрывается, валя соседние деревья. Бобра тоже задевает — отойди от оранжевого круга.',
      short: 'Смоляк взорвётся — отойди!',
      top: 62,
      palette: { base: '#f0a63a', dark: '#c47a1e', light: '#ffe08a', trunk: '#7a5232' },
      draw: drawResin,
    },
  },
  stump: {
    top: 34,
    palette: { base: '#a8743f', dark: '#7d532b', light: '#c99459', trunk: '#7d532b' },
    draw: drawStump,
  },
  boss: {
    top: 230,
    palette: { base: '#5a4380', dark: '#3e2d5e', light: '#7c62a8', trunk: '#4a3326' },
    sprite: { w: 260, h: 350, ax: 130, ay: 290 },
    draw: drawBossTree,
    eyes: { x: 19, y: -96, rx: 9, ry: 5.5, tilt: 0.25 },
    rage: 'Дуб в ярости!',
    moves: { ring: 'кольцо корней', volley: 'залпы шишек', spikes: 'дорожка шипов', summon: 'пни-помощники' },
    arena: 'rgba(60,30,80,0.22)',
    sparks: ['#7a4a8f', '#a86cc1'],
  },
  wall: { body: '#3a2346', edge: '#563268', eye: '#ffd23f', sparks: ['#7a4a8f', '#a86cc1'], drawSprout: wallTendril },
  fx: {
    crack: '#5a3a20',
    drawCone,
    coneSparks: ['#8a5a33', '#c08a4a', '#5a3a20'],
    slamSparks: ['#6b4426', '#8a5a33'],
    boomSparks: ['#e6f28a', '#ffd23f', '#ffffff'],
  },
};
