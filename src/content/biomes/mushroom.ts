// Биом «Грибная луна» (мир 2): бирюзовый мох, фиолетовые скалы, светящиеся грибницы.
// Враги — гриб-плевун, грибница, грибная коммуналка, бум-гриб; бегуны — грибочки; босс — мухомор в короне.
import { COLORS } from '../../config';
import { groundEllipse } from '../../render/util';
import { angryEyes, cap, ell, fs, rrect, shadow, solid, spots, stem } from '../../render/draw';
import type { SpeciesDef, TreePalette } from '../species';
import type { BiomeSpec } from '../biomes';

// ---------- виды грибов (trunk — цвет ножки) ----------

function drawShroomCap(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  shadow(ctx, 26);
  stem(ctx, ol, 18, 48, pal.trunk);
  solid(ctx, ol, () => {
    ctx.beginPath();
    ctx.ellipse(0, -36, 12, 4, 0, 0, Math.PI * 2);
  }, pal.trunk);
  solid(ctx, ol, () => {
    ctx.beginPath();
    ctx.ellipse(0, -45, 34, 5, 0, 0, Math.PI * 2);
  }, '#e8d6b8');
  cap(ctx, ol, 82, 40, -46, pal);
  spots(
    ctx,
    ol,
    [
      [-22, -64, 6],
      [-3, -80, 7],
      [17, -67, 6],
      [29, -54, 4],
      [-31, -52, 4],
      [5, -59, 4],
    ],
    '#fff8ee',
  );
}

function bell(ctx: CanvasRenderingContext2D, ol: number, x: number, k: number, pal: TreePalette): void {
  ctx.save();
  ctx.translate(x, 0);
  ctx.scale(k, k);
  stem(ctx, ol / k, 10, 62, pal.trunk, 2);
  cap(ctx, ol / k, 44, 36, -56, pal);
  ctx.fillStyle = pal.light;
  for (const [dx, dy, r] of [
    [-9, -72, 2.6],
    [3, -82, 3],
    [11, -66, 2.4],
    [-2, -63, 2],
  ]) {
    ctx.beginPath();
    ctx.arc(dx, dy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawShroomBell(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  shadow(ctx, 24);
  bell(ctx, ol, -17, 0.66, pal);
  bell(ctx, ol, 6, 1.12, pal);
}

function drawShroomBun(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  shadow(ctx, 28);
  stem(ctx, ol, 28, 32, pal.trunk, 4);
  cap(ctx, ol, 80, 40, -28, pal);
  spots(
    ctx,
    ol * 0.6,
    [
      [-16, -46, 3],
      [10, -54, 2.6],
      [22, -38, 2.2],
    ],
    pal.light,
  );
}

/** Шляпник, светогриб, пухляк. */
export const MUSHROOM_SPECIES: SpeciesDef[] = [
  {
    id: 'shroom-cap',
    top: 96,
    variants: [
      { base: '#e8463a', dark: '#b8302a', light: '#ff7a6a', trunk: '#f1e6cf' },
      { base: '#f08a24', dark: '#c0661a', light: '#ffb35a', trunk: '#f1e6cf' },
      { base: '#e0609a', dark: '#b04478', light: '#f59ac0', trunk: '#efe2d4' },
    ],
    draw: drawShroomCap,
  },
  {
    id: 'shroom-bell',
    top: 104,
    variants: [
      { base: '#3fc1c9', dark: '#2a949b', light: '#9ff4f4', trunk: '#d8eef0' },
      { base: '#6a8cff', dark: '#4a68d0', light: '#b0c6ff', trunk: '#dde6f8' },
    ],
    draw: drawShroomBell,
  },
  {
    id: 'shroom-bun',
    top: 82,
    variants: [
      { base: '#9a5a2e', dark: '#74401e', light: '#c9864e', trunk: '#efe0c4' },
      { base: '#c08040', dark: '#94602c', light: '#e0aa6a', trunk: '#f1e6cf' },
      { base: '#7a7a3a', dark: '#5a5a28', light: '#a0a05a', trunk: '#ece4c8' },
    ],
    draw: drawShroomBun,
  },
];

// ---------- враги ----------

function drawPlevun(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  shadow(ctx, 26);
  stem(ctx, ol, 24, 50, pal.trunk);
  angryEyes(ctx, ol * 0.8, 0, -27, 6.5, 4.6, '#2a1a10');
  cap(ctx, ol, 78, 40, -48, pal);
  // кратер-рот на макушке, из которого летят споры
  solid(ctx, ol * 0.8, () => {
    ctx.beginPath();
    ctx.ellipse(2, -82, 11, 4.5, 0, 0, Math.PI * 2);
  }, '#2a173d');
  spots(
    ctx,
    ol,
    [
      [-24, -58, 4],
      [24, -60, 4.5],
      [-8, -66, 3],
    ],
    pal.light,
  );
}

function drawGribnica(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  // гифы-корни
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#b79cf0';
  ctx.lineWidth = ol * 0.9;
  ctx.beginPath();
  for (const [x1, y1] of [
    [-34, 6],
    [34, 5],
    [-20, 10],
    [22, 10],
  ]) {
    ctx.moveTo(0, -4);
    ctx.quadraticCurveTo(x1 * 0.5, y1 - 8, x1, y1);
  }
  ctx.stroke();
  shadow(ctx, 30);
  stem(ctx, ol, 26, 56, pal.trunk);
  // глаза-щели под шляпкой
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sx * 6.5, -40, 5, 3, sx * 0.35, 0, Math.PI * 2);
    ctx.fillStyle = '#ff4fd8';
    ctx.fill();
    ctx.lineWidth = ol * 0.8;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
  }
  cap(ctx, ol, 96, 48, -54, pal);
  ctx.fillStyle = '#ff7ae0';
  for (const [x, y, r] of [
    [-26, -70, 4],
    [-6, -88, 4.6],
    [16, -76, 4],
    [32, -62, 3],
    [-36, -58, 2.8],
  ]) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawKolonia(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  shadow(ctx, 30);
  stem(ctx, ol, 40, 54, pal.trunk, 5);
  // дверь-дупло с глазами
  solid(ctx, ol * 0.9, () => {
    ctx.beginPath();
    ctx.ellipse(0, -24, 10, 13, 0, 0, Math.PI * 2);
  }, '#22192e');
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(sx * 4, -26, 2.6, 2, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd23f';
    ctx.fill();
  }
  // три маленькие шляпки сверху
  for (const [x, w, y] of [
    [-14, 30, -50],
    [14, 30, -52],
    [0, 40, -62],
  ]) {
    ctx.save();
    ctx.translate(x, 0);
    cap(ctx, ol, w, w * 0.5, y, pal);
    ctx.restore();
  }
}

/** Бум-гриб (дождевик): круглый, с запалом-ростком и сердитыми глазами. */
function drawBoomer(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  shadow(ctx, 24);
  solid(ctx, ol, () => {
    ctx.beginPath();
    ctx.ellipse(0, -6, 16, 7, 0, 0, Math.PI * 2);
  }, pal.trunk);
  const ball = (): void => {
    ctx.beginPath();
    ctx.arc(0, -30, 25, 0, Math.PI * 2);
  };
  solid(ctx, ol, ball, pal.base);
  ctx.save();
  ball();
  ctx.clip();
  ctx.fillStyle = pal.dark;
  ctx.beginPath();
  ctx.arc(9, -22, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = pal.base;
  ctx.beginPath();
  ctx.arc(-3, -34, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = pal.light;
  ctx.beginPath();
  ctx.ellipse(-10, -44, 7, 4.5, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = pal.dark;
  for (const [x, y, r] of [
    [12, -40, 2.4],
    [16, -26, 2],
    [-16, -22, 2.2],
  ]) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // запал
  ctx.strokeStyle = COLORS.outline;
  ctx.lineWidth = ol * 2.2;
  ctx.beginPath();
  ctx.moveTo(2, -54);
  ctx.quadraticCurveTo(6, -62, 2, -66);
  ctx.stroke();
  ctx.strokeStyle = '#7a8a2a';
  ctx.lineWidth = ol;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(2, -67, 3.2, 0, Math.PI * 2);
  ctx.fillStyle = '#ff9a2e';
  ctx.fill();
  angryEyes(ctx, ol * 0.8, -1, -30, 7, 4.8, '#2a1a10');
}

/** Грибочек-бегун: ножка с глазами и красная шляпка в крапинку. */
function drawRunner(ctx: CanvasRenderingContext2D, _ol: number, sw: number, bob: number): void {
  rrect(ctx, -6 + sw * 2.5, -6, 4.5, 7, 2);
  fs(ctx, '#d8c8a8');
  rrect(ctx, 2 - sw * 2.5, -6, 4.5, 7, 2);
  fs(ctx, '#d8c8a8');
  rrect(ctx, -8, -24 + bob, 16, 20, 6);
  fs(ctx, '#f1e6cf');
  for (const ex of [-3.5, 3.5]) {
    ell(ctx, ex + 1.5, -15 + bob, 2.6, 3);
    fs(ctx, '#ffffff');
    ell(ctx, ex + 2.3, -14.5 + bob, 1.3, 1.5);
    ctx.fillStyle = '#111';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(-14, -22 + bob);
  ctx.bezierCurveTo(-14, -42 + bob, 14, -42 + bob, 14, -22 + bob);
  ctx.quadraticCurveTo(0, -19 + bob, -14, -22 + bob);
  ctx.closePath();
  fs(ctx, '#e8463a');
  ctx.fillStyle = '#fff8ee';
  for (const [x, y, r] of [
    [-6, -30, 2.4],
    [4, -34, 2.8],
    [8, -26, 1.8],
  ]) {
    ell(ctx, x, y + bob, r, r * 0.75);
    ctx.fill();
  }
}

// ---------- босс ----------

/** Маленький мухомор у подножия босса (свита). */
function baby(ctx: CanvasRenderingContext2D, ol: number, x: number, k: number, pal: TreePalette): void {
  ctx.save();
  ctx.translate(x, 0);
  ctx.scale(k, k);
  stem(ctx, ol / k, 12, 22, pal.trunk, 2);
  cap(ctx, ol / k, 34, 18, -20, pal);
  spots(ctx, ol / k, [[-6, -28, 2.6], [6, -31, 2.2]], '#fff8ee');
  ctx.restore();
}

/**
 * Мухомор в короне: толстая ножка с юбкой и вольвой, лицо с глазницами и усами из грибницы,
 * огромная красная шляпка в белых бородавках, маленькая корона набекрень. Глаза рисуются отдельно.
 */
function drawBossShroom(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  ctx.fillStyle = 'rgba(20,10,30,0.3)';
  groundEllipse(ctx, 0, 2, 100);
  ctx.fill();
  // грибница расползается по земле
  ctx.lineCap = 'round';
  const hyphae: [number, number][] = [
    [-118, 8],
    [116, 6],
    [-76, 22],
    [80, 20],
    [-34, 26],
    [38, 26],
  ];
  for (const [w, c] of [
    [ol * 3.2, COLORS.outline],
    [ol * 1.4, '#c3a6ff'],
  ] as const) {
    ctx.lineWidth = w;
    ctx.strokeStyle = c;
    ctx.beginPath();
    for (const [x1, y1] of hyphae) {
      ctx.moveTo(Math.sign(x1) * 30, -4);
      ctx.quadraticCurveTo(x1 * 0.55, y1 - 14, x1, y1);
    }
    ctx.stroke();
  }
  // свита: грибочки по бокам
  baby(ctx, ol, -98, 1, pal);
  baby(ctx, ol, 102, 0.8, pal);
  // ножка-бочка
  const leg = (): void => {
    ctx.beginPath();
    ctx.moveTo(-56, 0);
    ctx.quadraticCurveTo(-78, -34, -48, -72);
    ctx.quadraticCurveTo(-36, -112, -38, -150);
    ctx.lineTo(38, -150);
    ctx.quadraticCurveTo(36, -112, 48, -72);
    ctx.quadraticCurveTo(78, -34, 56, 0);
    ctx.closePath();
  };
  solid(ctx, ol, leg, pal.trunk);
  ctx.save();
  leg();
  ctx.clip();
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.fillRect(14, -160, 70, 170);
  ctx.strokeStyle = 'rgba(120,90,60,0.25)';
  ctx.lineWidth = ol * 0.8;
  for (const x of [-30, -12, 22]) {
    ctx.beginPath();
    ctx.moveTo(x, -8);
    ctx.quadraticCurveTo(x + 5, -70, x - 2, -140);
    ctx.stroke();
  }
  ctx.restore();
  // вольва: рваный мешочек у основания
  solid(ctx, ol, () => {
    ctx.beginPath();
    ctx.moveTo(-60, 2);
    ctx.quadraticCurveTo(-74, -14, -66, -30);
    ctx.lineTo(-52, -20);
    ctx.lineTo(-40, -32);
    ctx.lineTo(-24, -22);
    ctx.lineTo(-8, -34);
    ctx.lineTo(8, -23);
    ctx.lineTo(24, -33);
    ctx.lineTo(40, -22);
    ctx.lineTo(54, -31);
    ctx.lineTo(66, -28);
    ctx.quadraticCurveTo(74, -12, 60, 2);
    ctx.quadraticCurveTo(0, 10, -60, 2);
    ctx.closePath();
  }, '#e2cfa8');
  // глазницы
  for (const sx of [-1, 1]) {
    solid(ctx, ol, () => {
      ctx.beginPath();
      ctx.ellipse(sx * 20, -94, 13, 9, sx * 0.25, 0, Math.PI * 2);
    }, '#2a1530');
  }
  // рот: обиженная скобка
  solid(ctx, ol * 0.8, () => {
    ctx.beginPath();
    ctx.moveTo(-18, -44);
    ctx.quadraticCurveTo(0, -60, 18, -44);
    ctx.quadraticCurveTo(0, -52, -18, -44);
    ctx.closePath();
  }, '#2a1530');
  // усы из грибницы, кончики подкручены вверх
  for (const sx of [-1, 1]) {
    solid(ctx, ol, () => {
      ctx.beginPath();
      ctx.moveTo(0, -70);
      ctx.quadraticCurveTo(sx * 18, -80, sx * 36, -70);
      ctx.quadraticCurveTo(sx * 48, -64, sx * 46, -78);
      ctx.quadraticCurveTo(sx * 54, -64, sx * 40, -60);
      ctx.quadraticCurveTo(sx * 18, -56, 0, -64);
      ctx.closePath();
    }, '#b79cf0');
  }
  // пластинки под шляпкой
  solid(ctx, ol, () => {
    ctx.beginPath();
    ctx.ellipse(0, -152, 116, 17, 0, 0, Math.PI * 2);
  }, '#ead7b5');
  ctx.strokeStyle = 'rgba(150,115,80,0.55)';
  ctx.lineWidth = ol * 0.7;
  ctx.beginPath();
  for (let i = 1; i < 14; i++) {
    const a = Math.PI * (i / 14);
    ctx.moveTo(Math.cos(a) * 40, -152 + Math.sin(a) * 6);
    ctx.lineTo(Math.cos(a) * 110, -152 + Math.sin(a) * 15);
  }
  ctx.stroke();
  // юбка-кольцо под шляпкой, нижний край фестонами
  solid(ctx, ol, () => {
    ctx.beginPath();
    ctx.moveTo(-40, -150);
    ctx.lineTo(40, -150);
    ctx.quadraticCurveTo(54, -136, 52, -122);
    const n = 6;
    for (let i = 0; i < n; i++) {
      const x0 = 52 - (104 * i) / n;
      const x1 = 52 - (104 * (i + 1)) / n;
      ctx.quadraticCurveTo((x0 + x1) / 2, -112, x1, -122);
    }
    ctx.quadraticCurveTo(-54, -136, -40, -150);
    ctx.closePath();
  }, '#f4e9d2');
  // шляпка
  const dome = (): void => {
    ctx.beginPath();
    ctx.moveTo(-124, -154);
    ctx.bezierCurveTo(-120, -302, 120, -302, 124, -154);
    ctx.quadraticCurveTo(0, -136, -124, -154);
    ctx.closePath();
  };
  solid(ctx, ol, dome, pal.base);
  ctx.save();
  dome();
  ctx.clip();
  ctx.fillStyle = pal.dark;
  ctx.beginPath();
  ctx.ellipse(44, -150, 150, 44, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = pal.light;
  ctx.beginPath();
  ctx.ellipse(-52, -238, 34, 15, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  spots(
    ctx,
    ol,
    [
      [-78, -196, 12],
      [-34, -228, 13],
      [18, -246, 10],
      [62, -214, 13],
      [96, -178, 8],
      [-102, -168, 7],
      [-4, -192, 9],
      [44, -176, 7],
    ],
    '#fff8ee',
  );
  // корона набекрень: маленькая, зато настоящая
  ctx.save();
  ctx.translate(12, -258);
  ctx.rotate(0.2);
  solid(ctx, ol, () => {
    ctx.beginPath();
    ctx.moveTo(-17, 0);
    ctx.lineTo(-20, -18);
    ctx.lineTo(-9, -9);
    ctx.lineTo(0, -23);
    ctx.lineTo(9, -9);
    ctx.lineTo(20, -18);
    ctx.lineTo(17, 0);
    ctx.closePath();
  }, '#ffcc33');
  solid(ctx, ol * 0.7, () => {
    ctx.beginPath();
    ctx.rect(-17, -6, 34, 6);
  }, '#d99a12');
  ctx.fillStyle = '#fff2a8';
  for (const [x, y] of [
    [-20, -18],
    [0, -23],
    [20, -18],
  ]) {
    ctx.beginPath();
    ctx.arc(x, y, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#e8463a';
  ctx.beginPath();
  ctx.arc(0, -3, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Плевок спорами в полёте. */
function drawSpore(ctx: CanvasRenderingContext2D, ol: number): void {
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, Math.PI * 2);
  ctx.fillStyle = '#9a5ad8';
  ctx.fill();
  ctx.lineWidth = ol;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  ctx.fillStyle = '#e0c8ff';
  for (const [x, y] of [
    [-3, -3],
    [3, 1],
    [-1, 4],
  ]) {
    ctx.beginPath();
    ctx.arc(x, y, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Вырост Поросли на грибной луне: светящаяся поганка на тонкой ножке, над ней — спора. */
function wallToadstool(ctx: CanvasRenderingContext2D, h: number, sway: number, S: number, i: number): void {
  const top = -h * 0.82;
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = '#3b2a1a';
  ctx.beginPath();
  ctx.moveTo(-3 * S, 0);
  ctx.quadraticCurveTo(sway * 0.5 - 2 * S, top * 0.5, sway - 2 * S, top);
  ctx.lineTo(sway + 2 * S, top);
  ctx.quadraticCurveTo(sway * 0.5 + 3 * S, top * 0.5, 3.5 * S, 0);
  ctx.closePath();
  ctx.fillStyle = '#bfe9e2';
  ctx.fill();
  ctx.stroke();
  const r = (9 + (i % 3) * 2.5) * S;
  ctx.beginPath();
  ctx.moveTo(sway - r, top + 1);
  ctx.quadraticCurveTo(sway - r * 0.9, top - r * 1.25, sway, top - r * 1.2);
  ctx.quadraticCurveTo(sway + r * 0.9, top - r * 1.25, sway + r, top + 1);
  ctx.closePath();
  ctx.fillStyle = i % 2 ? '#2fb3a8' : '#3c8fd0';
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#c9fff4';
  for (const [dx, dy, rr] of [[-0.4, -0.6, 0.2], [0.35, -0.75, 0.16], [0.05, -0.35, 0.13]]) {
    ctx.beginPath();
    ctx.arc(sway + dx * r, top + dy * r, rr * r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(sway * 1.6 + 4 * S, top - r * 1.9, 2.2 * S, 0, Math.PI * 2);
  ctx.fillStyle = '#7af0ff';
  ctx.fill();
}

export const MUSHROOM: BiomeSpec = {
  id: 'mushroom',
  name: 'Грибная луна',
  ground: {
    grass: '#5aa597',
    grassLight: '#68b3a4',
    tuft: '#468c80',
    plateau: '#4a3f6e',
    bush: '#3a3159',
    bushLight: '#5a4a86',
    rock: '#3b2e57',
    rockDark: '#2d2344',
    cliff: '#33274b',
    cliffDark: '#271d3a',
    void: '#1d1a33',
    vine: '#8b6ad8',
    vineLeaf: '#c3a6ff',
  },
  zones: [
    { 'shroom-cap': 4, 'shroom-bell': 1.5, 'shroom-bun': 3 },
    { 'shroom-cap': 2.5, 'shroom-bell': 3, 'shroom-bun': 2.5 },
    { 'shroom-cap': 2, 'shroom-bell': 3, 'shroom-bun': 3 },
  ],
  deco: ['shroom-cap', 'shroom-bun'],
  picture: { top: '#7cc4b4', bottom: '#5aa597', dots: 'rgba(40,70,100,0.3)', species: ['shroom-bell', 'shroom-cap'] },
  enemies: {
    shooter: {
      id: 'spitter',
      name: 'Гриб-плевун',
      text: 'Плюётся спорами точно в бобра. Красный круг на земле — туда прилетит плевок. Уйди с круга: споры не отстирываются.',
      short: 'Плевок летит — уйди с круга!',
      top: 98,
      palette: { base: '#8a4fc0', dark: '#673a94', light: '#b07ae0', trunk: '#e8dcf0' },
      draw: drawPlevun,
    },
    slammer: {
      id: 'mycelium',
      name: 'Грибница',
      text: 'Бьёт гифами из-под земли вокруг себя. Земля краснеет и трескается — отбеги, пока не проросло.',
      short: 'Грибница замахнулась — отбеги!',
      top: 108,
      palette: { base: '#3d2a5c', dark: '#2a1d42', light: '#5a4284', trunk: '#d9cbe6' },
      draw: drawGribnica,
    },
    spawner: {
      id: 'kommunalka',
      name: 'Грибная коммуналка',
      text: 'Из двери выбегают грибочки-бегуны и кусают бобра. Прописано много. Сруби коммуналку — бегуны кончатся.',
      short: 'Сруби коммуналку — бегуны кончатся',
      top: 96,
      palette: { base: '#2f8a7a', dark: '#22685c', light: '#4fb0a0', trunk: '#e6efe4' },
      draw: drawKolonia,
    },
    boomer: {
      id: 'puffball',
      name: 'Бум-гриб',
      text: 'Подстреленный раздувается и лопается, валя соседей. Бобра тоже задевает — отойди от оранжевого круга.',
      short: 'Бум-гриб лопнет — отойди!',
      top: 62,
      palette: { base: '#c8d84a', dark: '#9aa82e', light: '#e6f28a', trunk: '#efe6cc' },
      draw: drawBoomer,
    },
  },
  stump: {
    top: 34,
    palette: { base: '#e8463a', dark: '#b8302a', light: '#ff7a6a', trunk: '#f1e6cf' },
    draw: drawRunner,
  },
  boss: {
    top: 270,
    palette: { base: '#d8342c', dark: '#a8221e', light: '#ff6a5a', trunk: '#f1e6cf' },
    sprite: { w: 260, h: 350, ax: 130, ay: 290 },
    draw: drawBossShroom,
    eyes: { x: 20, y: -94, rx: 9, ry: 5.5, tilt: 0.25 },
    rage: 'Мухомор в ярости!',
    moves: { ring: 'кольцо грибницы', volley: 'залпы спор', spikes: 'дорожка поганок', summon: 'грибочки-бегуны' },
    arena: 'rgba(40,20,90,0.24)',
    sparks: ['#ff7ae0', '#c3a6ff'],
  },
  wall: { body: '#123b46', edge: '#1d6a70', eye: '#7af0ff', sparks: ['#2fb3a8', '#c9fff4', '#3c8fd0'], drawSprout: wallToadstool },
  fx: {
    crack: '#b79cf0',
    drawCone: drawSpore,
    coneSparks: ['#9a5ad8', '#e0c8ff', '#6a3a9a'],
    slamSparks: ['#b79cf0', '#8b6ad8'],
    boomSparks: ['#e6f28a', '#ffd23f', '#ffffff'],
  },
};
