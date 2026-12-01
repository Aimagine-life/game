import { COLORS, OUTLINE_PX } from '../config';
import { ENEMY_PALETTES, K_BOOMER, K_BOSS, K_SHOOTER, K_SLAMMER, K_SPAWNER, SPECIES, type TreePalette } from '../entities/trees';

/** Пререндеренный спрайт. Размеры и якорь — в мировых юнитах. */
export interface Sprite {
  c: HTMLCanvasElement;
  w: number;
  h: number;
  ax: number;
  ay: number;
}

type Circle = [number, number, number];

const SPR_W = 112;
const SPR_H = 128;
const SPR_AX = 56;
const SPR_AY = 116;

function blobPath(ctx: CanvasRenderingContext2D, cs: Circle[], dx = 0, dy = 0, dr = 0): void {
  ctx.beginPath();
  for (const [x, y, r] of cs) {
    ctx.moveTo(x + dx + r + dr, y + dy);
    ctx.arc(x + dx, y + dy, Math.max(1, r + dr), 0, Math.PI * 2);
  }
}

/** Крона-объединение кругов: контур (обводка снизу), тёмная база, основной тон со сдвигом, блики. */
function crown(ctx: CanvasRenderingContext2D, ol: number, cs: Circle[], pal: TreePalette): void {
  blobPath(ctx, cs);
  ctx.lineWidth = ol * 2;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  ctx.fillStyle = pal.dark;
  ctx.fill();
  ctx.save();
  blobPath(ctx, cs);
  ctx.clip();
  ctx.fillStyle = pal.base;
  blobPath(ctx, cs, -3, -4.5, -1.5);
  ctx.fill();
  ctx.fillStyle = pal.light;
  const cy = cs.reduce((s, c) => s + c[1], 0) / cs.length;
  ctx.beginPath();
  for (const [x, y, r] of cs) {
    if (y > cy + 2) continue;
    ctx.moveTo(x - r * 0.38 + r * 0.3, y - r * 0.42);
    ctx.ellipse(x - r * 0.38, y - r * 0.42, r * 0.3, r * 0.22, -0.5, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.restore();
}

function trunk(ctx: CanvasRenderingContext2D, ol: number, h: number, w: number, color: string): void {
  const hw = w / 2;
  ctx.beginPath();
  ctx.moveTo(-hw - 4, 0);
  ctx.quadraticCurveTo(-hw, -3, -hw + 0.5, -h);
  ctx.lineTo(hw - 0.5, -h);
  ctx.quadraticCurveTo(hw, -3, hw + 4, 0);
  ctx.closePath();
  ctx.lineWidth = ol * 2;
  ctx.strokeStyle = COLORS.outline;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(hw * 0.25, -h, hw * 2, h);
  ctx.restore();
}

function shadow(ctx: CanvasRenderingContext2D, rx: number): void {
  ctx.fillStyle = 'rgba(20,40,10,0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 1, rx, rx * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
}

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

/** Сердитые глаза: белки, зрачки, брови. */
function angryEyes(ctx: CanvasRenderingContext2D, ol: number, x: number, y: number, gap: number, size: number, iris: string): void {
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(x + sx * gap, y, size, size * 1.15, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = ol;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + sx * gap - sx * size * 0.15, y + size * 0.25, size * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = iris;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + sx * (gap + size * 1.3), y - size * 1.5);
    ctx.lineTo(x + sx * (gap - size * 0.9), y - size * 0.75);
    ctx.lineWidth = ol * 1.6;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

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

// ---------- Грибная луна ----------

/** Контур-обводка снизу + заливка (как у крон): path строится колбэком. */
function solid(ctx: CanvasRenderingContext2D, ol: number, path: () => void, fill: string): void {
  path();
  ctx.lineWidth = ol * 2;
  ctx.strokeStyle = COLORS.outline;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fillStyle = fill;
  ctx.fill();
}

function stem(ctx: CanvasRenderingContext2D, ol: number, w: number, h: number, color: string, flare = 3): void {
  const hw = w / 2;
  solid(
    ctx,
    ol,
    () => {
      ctx.beginPath();
      ctx.moveTo(-hw - flare, 0);
      ctx.quadraticCurveTo(-hw + 1, -h * 0.5, -hw + 2, -h);
      ctx.lineTo(hw - 2, -h);
      ctx.quadraticCurveTo(hw - 1, -h * 0.5, hw + flare, 0);
      ctx.closePath();
    },
    color,
  );
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(hw * 0.2, -h, hw * 2, h);
  ctx.restore();
}

/** Шляпка-купол: ширина w, высота h, низ на y0. Тёмная кромка, светлый блик. */
function cap(ctx: CanvasRenderingContext2D, ol: number, w: number, h: number, y0: number, pal: TreePalette): void {
  const hw = w / 2;
  const path = (): void => {
    ctx.beginPath();
    ctx.moveTo(-hw, y0);
    ctx.bezierCurveTo(-hw * 0.95, y0 - h * 1.3, hw * 0.95, y0 - h * 1.3, hw, y0);
    ctx.quadraticCurveTo(0, y0 + h * 0.18, -hw, y0);
    ctx.closePath();
  };
  solid(ctx, ol, path, pal.base);
  ctx.save();
  path();
  ctx.clip();
  ctx.fillStyle = pal.dark;
  ctx.beginPath();
  ctx.ellipse(hw * 0.35, y0 + h * 0.1, hw * 1.0, h * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = pal.light;
  ctx.beginPath();
  ctx.ellipse(-hw * 0.38, y0 - h * 0.72, hw * 0.26, h * 0.16, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function spots(ctx: CanvasRenderingContext2D, ol: number, list: [number, number, number][], color: string): void {
  for (const [x, y, r] of list) {
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.72, 0, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = ol * 0.55;
    ctx.strokeStyle = 'rgba(59,42,26,0.55)';
    ctx.stroke();
  }
}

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

/** Гнилой Дуб: огромный ствол с пастью-дуплом, корни, фиолетовая крона Поросли. Глаза рисуются отдельно. */
function drawBossTree(ctx: CanvasRenderingContext2D, ol: number, pal: TreePalette): void {
  ctx.fillStyle = 'rgba(20,10,30,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 96, 30, 0, 0, Math.PI * 2);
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

export class SpriteBank {
  private key = '';
  trees: Sprite[][] = [];
  /** враги: [вид][биом] */
  enemy: Record<number, Sprite[]> = {};
  boss!: Sprite;
  bill!: Sprite;

  ensure(S: number, dpr: number): void {
    const k = Math.round(S * dpr * 1.05 * 100) / 100;
    const key = String(k);
    if (key === this.key) return;
    this.key = key;
    const ol = OUTLINE_PX / (S * 1.0);
    this.trees = SPECIES.map((sp, si) =>
      sp.variants.map((pal) =>
        this.make(SPR_W, SPR_H, SPR_AX, SPR_AY, k, (ctx) => {
          if (si === 0) drawOak(ctx, ol, pal, false);
          else if (si === 1) drawOak(ctx, ol, pal, true);
          else if (si === 2) drawWillow(ctx, ol, pal);
          else if (si === 3) drawSpruce(ctx, ol, pal);
          else if (si === 4) drawFruit(ctx, ol, pal);
          else if (si === 5) drawShroomCap(ctx, ol, pal);
          else if (si === 6) drawShroomBell(ctx, ol, pal);
          else drawShroomBun(ctx, ol, pal);
        }),
      ),
    );
    const mk = (fn: (ctx: CanvasRenderingContext2D) => void): Sprite => this.make(SPR_W, SPR_H, SPR_AX, SPR_AY, k, fn);
    const P = ENEMY_PALETTES;
    this.enemy = {
      [K_SHOOTER]: [mk((c) => drawShooter(c, ol, P[K_SHOOTER][0])), mk((c) => drawPlevun(c, ol, P[K_SHOOTER][1]))],
      [K_SLAMMER]: [mk((c) => drawSlammer(c, ol, P[K_SLAMMER][0])), mk((c) => drawGribnica(c, ol, P[K_SLAMMER][1]))],
      [K_SPAWNER]: [mk((c) => drawSpawner(c, ol, P[K_SPAWNER][0])), mk((c) => drawKolonia(c, ol, P[K_SPAWNER][1]))],
      [K_BOOMER]: [mk((c) => drawResin(c, ol, P[K_BOOMER][0])), mk((c) => drawBoomer(c, ol, P[K_BOOMER][1]))],
    };
    this.boss = this.make(260, 310, 130, 290, k, (ctx) => drawBossTree(ctx, ol, P[K_BOSS][0]));
    this.bill = this.make(24, 16, 12, 8, k * 1.4, (ctx) => drawBill(ctx, ol * 0.8));
  }

  private make(w: number, h: number, ax: number, ay: number, k: number, fn: (ctx: CanvasRenderingContext2D) => void): Sprite {
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * k);
    c.height = Math.ceil(h * k);
    const ctx = c.getContext('2d')!;
    ctx.scale(k, k);
    ctx.translate(ax, ay);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    fn(ctx);
    return { c, w, h, ax, ay };
  }
}

export function drawBill(ctx: CanvasRenderingContext2D, ol: number): void {
  const w = 19;
  const h = 11;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 2);
  ctx.fillStyle = COLORS.bill;
  ctx.fill();
  ctx.lineWidth = ol;
  ctx.strokeStyle = '#2d5e2a';
  ctx.stroke();
  ctx.strokeStyle = COLORS.billDark;
  ctx.lineWidth = ol * 0.5;
  ctx.strokeRect(-w / 2 + 2.4, -h / 2 + 2.2, w - 4.8, h - 4.4);
  ctx.beginPath();
  ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
  ctx.fillStyle = '#b8f0a8';
  ctx.fill();
  ctx.stroke();
}
