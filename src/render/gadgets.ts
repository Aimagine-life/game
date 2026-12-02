// Рисунки примочек бобра: на самом бобре (слоями из drawHero) и отдельно — иконкой для плитки мастерской.
// Вещь рисуется в юнитах бобра; начало координат — точка крепления слота (MOUNT):
//   голова — центр головы (убор рисуется вместо каски), спина — верх спины (до тела), талисман — узелок шнурка на груди.
// Контур по правилу 3 (CLAUDE.md): шляпа — как у бобра, средние вещи — тоньше, мелочь и талисманы — как у оружия.
import { COLORS, OUTLINE_PX } from '../config';
import { GADGET_BY_ID, type GadgetSlot } from '../content/gadgets';
import { ell, fs, rrect } from './draw';
import { starPath } from './util';
import { weaponOutline, iconOutline } from './weapons';
import { poly } from './weapons/kit';

const OUT = COLORS.outline;
const TAU = Math.PI * 2;

/** Поза бобра, от которой зависят живые детали вещей. */
export interface GearPose {
  /** экранных пикселей на юнит — от него толщина контура */
  S: number;
  time: number;
  /** фаза шага и идёт ли бобёр: уши ушанки, качание талисмана, дым ранца */
  walk: number;
  moving: boolean;
  /** подскок тела при ходьбе, юниты */
  bob: number;
  /** 1 — смотрит вправо, −1 — влево: цифра на билете не зеркалится */
  face: number;
  dead: boolean;
  /** рисуется иконка, а не вещь на бобре: без летящих купюр и дыма */
  icon?: boolean;
}

interface GadgetArt {
  /** рамка вещи в её юнитах [x, y, w, h] — по ней иконка вписывается в плитку */
  box: readonly [number, number, number, number];
  draw: (ctx: CanvasRenderingContext2D, p: GearPose) => void;
}

// ---------- контур и помощники ----------
/** Шляпа — крупная, контур как у самого бобра. */
const bold = (p: GearPose): number => (p.icon ? iconOutline(p.S) * 1.25 : OUTLINE_PX / p.S);
/** Рюкзак, термос, сейф: тоньше бобра, но толще мелочи. */
const mid = (p: GearPose): number => (p.icon ? iconOutline(p.S) * 1.1 : Math.max(1.3, Math.min(OUTLINE_PX, 0.85 * p.S)) / p.S);
/** Мелкие детали и талисманы — как у оружия. */
const thin = (p: GearPose): number => (p.icon ? iconOutline(p.S) : weaponOutline(p.S));

function pen(ctx: CanvasRenderingContext2D, w: number): void {
  ctx.lineWidth = w;
  ctx.strokeStyle = OUT;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
}

/** Трубка, шнурок, подкова: тёмная подложка шире на ol с каждой стороны, сверху цвет. */
function tube(ctx: CanvasRenderingContext2D, path: () => void, w: number, ol: number, color: string): void {
  path();
  ctx.lineWidth = w + ol * 2;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  path();
  ctx.lineWidth = w;
  ctx.strokeStyle = color;
  ctx.stroke();
}

/** Тонкая линия без контура (швы, грани, царапины). */
function seam(ctx: CanvasRenderingContext2D, pts: readonly number[], color: string, w: number): void {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.lineWidth = w;
  ctx.strokeStyle = color;
  ctx.stroke();
}

/** Залить внутри текущей фигуры (тени и блики без вылезания за контур): path — фигура, fill — рисует внутри. */
function inside(ctx: CanvasRenderingContext2D, path: () => void, fill: () => void): void {
  ctx.save();
  path();
  ctx.clip();
  fill();
  ctx.restore();
}

/** Искра-блик: белая четырёхлучевая звёздочка; r — размер, 0 — нет. */
function sparkle(ctx: CanvasRenderingContext2D, p: GearPose, x: number, y: number, r: number): void {
  if (r <= 0.15) return;
  starPath(ctx, x, y, r, r * 0.3, 4, 0);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = thin(p) * 0.8;
  ctx.strokeStyle = OUT;
  ctx.stroke();
}

/** Мех: короткие штрихи на ушанке. */
function furStrokes(ctx: CanvasRenderingContext2D, pts: readonly number[], w: number): void {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) {
    ctx.moveTo(pts[i], pts[i + 1]);
    ctx.lineTo(pts[i] - 0.6, pts[i + 1] + 1.3);
  }
  ctx.lineWidth = w;
  ctx.strokeStyle = '#a89f91';
  ctx.stroke();
}

// ---------- голова (центр головы; линия полей каски — y −5.5…−1, надвинута на глаз) ----------

const POT: GadgetArt = {
  box: [-17, -21, 34, 30],
  draw(ctx, p) {
    // лапша свисает с края: суп доели не весь
    const sway = p.moving ? Math.sin(p.walk) * 1.6 : Math.sin(p.time * 2) * 0.4;
    pen(ctx, thin(p));
    tube(
      ctx,
      () => {
        ctx.beginPath();
        ctx.moveTo(-10.5, -2);
        ctx.bezierCurveTo(-13, 1.5, -8.5 + sway * 0.5, 3.5, -11.5 + sway, 7);
      },
      1.3,
      thin(p) * 0.8,
      '#f4d977',
    );
    // ручки-ушки по бокам, у края
    for (const sx of [-1, 1]) {
      tube(
        ctx,
        () => {
          ctx.beginPath();
          ctx.arc(sx * 13, -10, 3, sx > 0 ? -Math.PI / 2 : Math.PI / 2, sx > 0 ? Math.PI / 2 : (Math.PI * 3) / 2);
        },
        1.5,
        thin(p),
        '#7f8b94',
      );
    }
    // корпус: перевёрнутая кастрюля, дно сверху
    const body = (): void => rrect(ctx, -12.5, -18.5, 25, 15, 2.2);
    pen(ctx, bold(p));
    body();
    fs(ctx, '#bcc7cf');
    inside(ctx, body, () => {
      ctx.fillStyle = '#e9eff2';
      ctx.fillRect(-9, -18.5, 2.6, 15);
      ctx.fillStyle = '#97a4ae';
      ctx.fillRect(7.5, -18.5, 5, 15);
      ctx.fillStyle = '#a7b3bc';
      ctx.fillRect(-12.5, -18.5, 25, 2.4);
    });
    body();
    ctx.stroke();
    // вмятина
    seam(ctx, [1.5, -14, 3.2, -12.4, 5.2, -13.6], '#6f7b85', Math.max(0.5, thin(p) * 0.7));
    // край кастрюли — на месте полей каски
    rrect(ctx, -14, -6, 28.5, 4.8, 2.2);
    fs(ctx, '#a3afb8');
    seam(ctx, [-12, -4.6, 12.5, -4.6], '#d5dde2', 0.8);
  },
};

const USHANKA: GadgetArt = {
  box: [-17, -18, 33, 31],
  draw(ctx, p) {
    const fur = '#d4ccbf';
    const furDark = '#a9a193';
    // уши: стоя висят, на бегу развеваются назад
    const flap = (x: number, y: number, w: number, len: number, a: number, fill: string): void => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      rrect(ctx, -w / 2, -1, w, len, w / 2);
      fs(ctx, fill);
      furStrokes(ctx, [-0.8, len * 0.45, 1, len * 0.7], Math.max(0.4, thin(p) * 0.6));
      // завязка
      seam(ctx, [0, len - 1.2, 0.8, len + 2.2], OUT, Math.max(0.5, thin(p) * 0.8));
      ctx.restore();
    };
    const run = p.moving && !p.dead;
    const wave = run ? Math.sin(p.walk * 2) : Math.sin(p.time * 1.7);
    pen(ctx, mid(p));
    flap(-9.5, -4, 6, 11, run ? 1.35 + wave * 0.3 : 0.45 + wave * 0.04, furDark);
    // макушка
    const crown = (): void => {
      ctx.beginPath();
      ctx.moveTo(-12.5, -5);
      ctx.bezierCurveTo(-12.5, -19.5, 12.5, -19.5, 12.5, -5);
      ctx.closePath();
    };
    pen(ctx, bold(p));
    crown();
    fs(ctx, '#4f5866');
    inside(ctx, crown, () => {
      ctx.fillStyle = '#66707f';
      ctx.beginPath();
      ctx.ellipse(-4, -14, 4.5, 2.2, -0.3, 0, TAU);
      ctx.fill();
    });
    seam(ctx, [-0.5, -15.5, -0.5, -8], '#3a414c', Math.max(0.5, thin(p) * 0.7));
    // отворот спереди
    ctx.beginPath();
    ctx.moveTo(1.5, -6);
    ctx.lineTo(2.5, -15.5);
    ctx.quadraticCurveTo(9, -16.8, 13.5, -12.5);
    ctx.lineTo(14.5, -6);
    ctx.closePath();
    fs(ctx, fur);
    // меховой околыш — на линии полей каски
    rrect(ctx, -14, -8, 29, 6.6, 3.2);
    fs(ctx, fur);
    furStrokes(ctx, [-10, -6.6, -5, -6.8, 0, -6.4, 5, -6.8, 10, -6.5, 6, -13.6, 10, -12.6], Math.max(0.4, thin(p) * 0.6));
    pen(ctx, mid(p));
    flap(-5, -3.5, 7, 12, run ? 1.05 + wave * 0.4 : 0.2 + wave * 0.04, fur);
  },
};

const FOIL: GadgetArt = {
  box: [-14.5, -20.5, 30, 20],
  draw(ctx, p) {
    // мятая фольга: зубцы разной высоты, кривой низ
    const pts = [
      -13, -2, -13.6, -9, -12, -17.5, -8.6, -11, -5.6, -19, -2, -11.6, 1, -19.6, 4, -11.6, 7.6, -19, 10.6, -11, 13.6, -17, 14.6, -9, 14, -2.4, 9, -1.4,
      4, -2.6, -1, -1.4, -6, -2.6, -10, -1.6,
    ];
    const shape = (): void => poly(ctx, pts);
    ctx.save();
    ctx.rotate(0.06);
    pen(ctx, mid(p));
    shape();
    fs(ctx, '#d6dde2');
    inside(ctx, shape, () => {
      // тёмный низ и блики-грани
      ctx.fillStyle = '#aab5bd';
      ctx.fillRect(-15, -6.5, 30, 6);
      ctx.fillStyle = '#f7fafb';
      poly(ctx, [-11.5, -15, -9.5, -11, -11, -9]);
      ctx.fill();
      poly(ctx, [1, -17, 2.4, -12, 0, -10.5]);
      ctx.fill();
      poly(ctx, [7.4, -16.5, 8.6, -12, 6.6, -12.4]);
      ctx.fill();
    });
    const w = Math.max(0.4, thin(p) * 0.6);
    seam(ctx, [-11, -4, -9, -8.5, -6, -6], '#8e9aa4', w);
    seam(ctx, [-3, -3.5, -2, -8, 0.5, -6.5, 2, -9.5], '#8e9aa4', w);
    seam(ctx, [6, -4, 8, -7.5, 11.5, -5.5], '#8e9aa4', w);
    shape();
    ctx.stroke();
    // искра перебегает по зубцам
    const tips = [-12, -17.5, -5.6, -19, 1, -19.6, 7.6, -19, 13.6, -17];
    const ph = p.time * 1.3;
    const i = Math.floor(ph) % 5;
    sparkle(ctx, p, tips[i * 2], tips[i * 2 + 1] + 1, 3.4 * Math.sin((ph % 1) * Math.PI));
    ctx.restore();
  },
};

/** Рог: dir 1 — вперёд, −1 — назад. */
function horn(ctx: CanvasRenderingContext2D, p: GearPose, dir: number): void {
  const shape = (): void => {
    ctx.beginPath();
    ctx.moveTo(dir * 9, -6.5);
    ctx.bezierCurveTo(dir * 19, -6.5, dir * 22, -12, dir * 20, -19.5);
    ctx.quadraticCurveTo(dir * 16, -12.5, dir * 8, -12);
    ctx.closePath();
  };
  shape();
  fs(ctx, '#f2e5c3');
  inside(ctx, shape, () => {
    ctx.fillStyle = '#d2c194';
    ctx.beginPath();
    ctx.arc(dir * 20, -19.5, 4.2, 0, TAU);
    ctx.fill();
  });
  const w = Math.max(0.45, thin(p) * 0.7);
  seam(ctx, [dir * 15, -9.4, dir * 17.4, -11], '#b8a77c', w);
  seam(ctx, [dir * 17, -12.6, dir * 19.4, -13.4], '#b8a77c', w);
  shape();
  ctx.stroke();
}

const VIKING: GadgetArt = {
  box: [-22, -21, 44, 21],
  draw(ctx, p) {
    pen(ctx, mid(p));
    horn(ctx, p, -1);
    horn(ctx, p, 1);
    const cap = (): void => {
      ctx.beginPath();
      ctx.arc(-0.5, -5, 12.5, Math.PI, 0);
      ctx.closePath();
    };
    pen(ctx, bold(p));
    cap();
    fs(ctx, '#a9b4bc');
    inside(ctx, cap, () => {
      ctx.fillStyle = '#c99540';
      ctx.fillRect(-2, -18, 3.6, 13);
      ctx.fillStyle = '#d3dbe0';
      ctx.beginPath();
      ctx.ellipse(-6, -12.5, 2.6, 1.6, -0.6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#8d99a2';
      ctx.fillRect(6, -18, 7, 13);
    });
    cap();
    ctx.stroke();
    // обод с заклёпками — на линии полей каски
    rrect(ctx, -14.5, -7.2, 30, 5.4, 2.4);
    fs(ctx, '#d4a24c');
    ctx.fillStyle = '#8a6526';
    for (const x of [-11, -6, -1, 4, 9, 13]) {
      ctx.beginPath();
      ctx.arc(x, -4.5, 0.85, 0, TAU);
      ctx.fill();
    }
  },
};

const GOLD: GadgetArt = {
  box: [-15.5, -18, 32, 19],
  draw(ctx, p) {
    // та же каска, что у бобра, только золотая
    const dome = (): void => {
      ctx.beginPath();
      ctx.arc(-0.5, -4, 13, Math.PI, 0);
      ctx.closePath();
    };
    const gold = ctx.createLinearGradient(-10, -17, 10, -3);
    gold.addColorStop(0, '#fff6b8');
    gold.addColorStop(0.4, '#ffc81f');
    gold.addColorStop(1, '#d4860a');
    pen(ctx, bold(p));
    dome();
    ctx.fillStyle = gold;
    ctx.fill();
    inside(ctx, dome, () => {
      ctx.fillStyle = '#d18a0c';
      ctx.fillRect(-2, -16.5, 3.4, 12);
      ctx.fillStyle = '#fffbe0';
      ctx.fillRect(-1.6, -16.5, 0.9, 12);
    });
    dome();
    ctx.stroke();
    // блик дугой
    ctx.beginPath();
    ctx.arc(-0.5, -4, 9.6, Math.PI * 1.14, Math.PI * 1.36);
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    // рубин во лбу — в бою золотую видно издалека
    pen(ctx, thin(p));
    poly(ctx, [5.6, -12.4, 8.2, -9.6, 5.6, -6.8, 3, -9.6]);
    fs(ctx, '#e8344a');
    poly(ctx, [5.6, -11.4, 6.8, -9.8, 5.6, -9.6]);
    ctx.fillStyle = '#ffb3be';
    ctx.fill();
    pen(ctx, bold(p));
    rrect(ctx, -15, -5.5, 31, 4.6, 2.2);
    fs(ctx, '#ffbf1a');
    seam(ctx, [-12.5, -4.4, -4, -4.4], '#fff6c2', 0.9);
    // искры: блестит даже ночью
    const k1 = Math.max(0, Math.sin(p.time * 3.2));
    const k2 = Math.max(0, Math.sin(p.time * 3.2 + 2.6));
    sparkle(ctx, p, -4.5, -13.5, 3.6 * k1);
    sparkle(ctx, p, 10.5, -7.5, 2.8 * k2);
  },
};

// ---------- спина (верх спины; тело бобра накроет правую часть — вещь выглядывает из-за спины) ----------

const VACUUM: GadgetArt = {
  box: [-32, -26, 35, 41],
  draw(ctx, p) {
    // гудит: мелкая дрожь
    const on = !p.dead;
    if (on) ctx.translate(Math.sin(p.time * 41) * 0.35, Math.cos(p.time * 37) * 0.3);
    const sway = Math.sin(p.time * 2.6) * 1.2 + (p.moving ? Math.sin(p.walk) * 1.5 : 0);
    const ex = -27 + sway;
    const ey = -12;
    // шланг из крышки назад-вниз, гофрированный
    const hose = (): void => {
      ctx.beginPath();
      ctx.moveTo(-8, -14);
      ctx.bezierCurveTo(-9, -25, -26, -27, ex, ey);
    };
    tube(ctx, hose, 3.4, thin(p), '#8f98a1');
    ctx.save();
    hose();
    ctx.setLineDash([0.9, 1.4]);
    ctx.lineCap = 'butt';
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = '#626b74';
    ctx.stroke();
    ctx.restore();
    // насадка
    pen(ctx, thin(p));
    poly(ctx, [ex - 2, ey - 1, ex + 2, ey - 1, ex + 3.4, ey + 4.6, ex - 3.4, ey + 4.6]);
    fs(ctx, '#4b525b');
    ell(ctx, ex, ey + 4.6, 3.4, 1);
    fs(ctx, '#1f2328');
    // купюры летят в насадку
    if (on && !p.icon) {
      for (let i = 0; i < 2; i++) {
        const k = (p.time * 1.1 + i * 0.5) % 1;
        const e = k * k;
        const bx = ex - 9 + i * 13 + (0 - (-9 + i * 13)) * e;
        const by = ey + 19 + (5 - 19) * e;
        const s = 1 - 0.55 * k;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(k * 7 + i);
        ctx.scale(s, s);
        ctx.lineWidth = thin(p) / s;
        rrect(ctx, -2.4, -1.4, 4.8, 2.8, 0.5);
        fs(ctx, '#8ccf62');
        ell(ctx, 0, 0, 0.8, 0.8);
        ctx.fillStyle = '#4f9a3a';
        ctx.fill();
        ctx.restore();
      }
    }
    // корпус
    const body = (): void => rrect(ctx, -13, -11, 15, 24, 5);
    pen(ctx, mid(p));
    body();
    fs(ctx, '#df4a3c');
    inside(ctx, body, () => {
      ctx.fillStyle = '#ff9080';
      ctx.fillRect(-10.5, -9, 2.2, 19);
      ctx.fillStyle = '#b5362b';
      ctx.fillRect(-1.5, -11, 4, 24);
    });
    body();
    ctx.stroke();
    rrect(ctx, -12.5, -14.5, 13, 5, 2);
    fs(ctx, '#4b525b');
    rrect(ctx, -12.5, 10.5, 13, 4, 1.8);
    fs(ctx, '#4b525b');
    // манометр, стрелка дрожит
    pen(ctx, thin(p));
    ell(ctx, -6, 0, 3.2, 3.2);
    fs(ctx, '#ffffff');
    const a = -2.3 + (on ? Math.sin(p.time * 17) * 0.35 : 0);
    seam(ctx, [-6, 0, -6 + Math.cos(a) * 2.4, Math.sin(a) * 2.4], '#d8342a', 0.75);
  },
};

const THERMOS: GadgetArt = {
  box: [-17, -27, 20, 43],
  draw(ctx, p) {
    ctx.translate(-5, 2);
    ctx.rotate(-0.28);
    ctx.translate(5, -2);
    const body = (): void => rrect(ctx, -10, -16, 10, 30, 3.5);
    pen(ctx, mid(p));
    rrect(ctx, -8.5, -19, 7, 3.6, 1);
    fs(ctx, '#8f979e');
    body();
    fs(ctx, '#d6453a');
    inside(ctx, body, () => {
      ctx.fillStyle = '#ad3229';
      ctx.fillRect(-3.2, -16, 3.2, 30);
      ctx.fillStyle = '#f07a6c';
      ctx.fillRect(-8.6, -14, 1.7, 26);
      // кремовая полоса с малиной
      ctx.fillStyle = '#f5e6c4';
      ctx.fillRect(-10, -6, 10, 9);
      ctx.fillStyle = '#e0466a';
      for (const [x, y] of [
        [-5.6, -2.4],
        [-4.4, -2.4],
        [-5, -1.3],
        [-6.1, -1.3],
        [-3.9, -1.3],
        [-5, -0.2],
      ]) {
        ctx.beginPath();
        ctx.arc(x, y, 0.75, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = '#5aa04a';
      ctx.beginPath();
      ctx.ellipse(-3.6, -3.6, 1.3, 0.6, -0.5, 0, TAU);
      ctx.fill();
    });
    body();
    ctx.stroke();
    // крышка-кружка
    const cup = (): void => rrect(ctx, -10.8, -24.5, 11.6, 6.5, 2);
    cup();
    fs(ctx, '#cdd4d9');
    inside(ctx, cup, () => {
      ctx.fillStyle = '#eef2f4';
      ctx.fillRect(-9, -24.5, 1.6, 6.5);
      ctx.fillStyle = '#a4adb4';
      ctx.fillRect(-2.6, -24.5, 3.4, 6.5);
    });
    cup();
    ctx.stroke();
  },
};

const JET: GadgetArt = {
  box: [-19, -17, 22, 42],
  draw(ctx, p) {
    const on = !p.dead;
    const run = p.moving && on;
    const f = 0.8 + 0.2 * Math.sin(p.time * 37) + 0.1 * Math.sin(p.time * 23);
    const L = (run ? 10 : 5.5) * f;
    const A = 0.3;
    // дым — кольца позади, по земле назад (до поворота ранца, чтобы плыл ровно)
    if (on && !p.icon) {
      const d = 14.3 + L;
      const tx = -6 + 0.25 * Math.cos(A) - d * Math.sin(A);
      const ty = 0.25 * Math.sin(A) + d * Math.cos(A);
      pen(ctx, thin(p));
      for (let i = 3; i >= 0; i--) {
        const a = (p.time * (run ? 1.6 : 0.9) + i / 4) % 1;
        const r = (1.3 + a * (run ? 3.6 : 2.4)) * (a > 0.75 ? (1 - a) / 0.25 : 1);
        if (r < 0.2) continue;
        ell(ctx, tx - a * (run ? 18 : 9), ty - a * 5 - 1, r, r);
        fs(ctx, i % 2 ? '#e4e6e8' : '#d3d7db');
      }
    }
    ctx.translate(-6, 0);
    ctx.rotate(A);
    ctx.translate(6, 0);
    // пламя
    if (on) {
      pen(ctx, thin(p));
      const flame = (k: number): void => {
        ctx.beginPath();
        ctx.moveTo(-5.75 - 3.45 * k, 14.3);
        ctx.quadraticCurveTo(-5.75 - 2.8 * k, 14.3 + L * k * 0.7, -5.75, 14.3 + L * k);
        ctx.quadraticCurveTo(-5.75 + 2.8 * k, 14.3 + L * k * 0.7, -5.75 + 3.45 * k, 14.3);
        ctx.closePath();
      };
      flame(1);
      fs(ctx, '#ff8a2a');
      flame(0.55);
      ctx.fillStyle = '#ffe45a';
      ctx.fill();
    }
    pen(ctx, thin(p));
    poly(ctx, [-12.8, 10, -6.7, 10, -5.8, 13.5, -13.7, 13.5]);
    fs(ctx, '#3e444b');
    pen(ctx, mid(p));
    rrect(ctx, -14.5, -13, 9, 22, 4.5);
    fs(ctx, '#9aa3ad');
    // ближний баллон
    const tank = (): void => rrect(ctx, -10.5, -12, 9.5, 23, 4.7);
    tank();
    fs(ctx, '#cfd5dc');
    inside(ctx, tank, () => {
      ctx.fillStyle = '#e2463a';
      ctx.beginPath();
      ctx.ellipse(-5.75, -12, 6, 6.5, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffcc33';
      ctx.fillRect(-10.5, -1, 9.5, 2.4);
      ctx.fillStyle = '#f4f7fa';
      ctx.fillRect(-9, -4, 1.6, 12);
      ctx.fillStyle = '#a9b1ba';
      ctx.fillRect(-3, -4, 2, 15);
    });
    tank();
    ctx.stroke();
    pen(ctx, thin(p));
    poly(ctx, [-10.5, 3, -14.5, 10.5, -10.5, 9]);
    fs(ctx, '#e2463a');
    poly(ctx, [-8.8, 11, -2.7, 11, -1.8, 14.5, -9.7, 14.5]);
    fs(ctx, '#4b525b');
  },
};

const SAFE: GadgetArt = {
  box: [-19.5, -16, 23.5, 28],
  draw(ctx, p) {
    // тяжёлый: на шаге проседает с запаздыванием
    if (p.moving && !p.dead) ctx.translate(0, Math.abs(Math.sin(p.walk - 0.6)) * 1.3);
    pen(ctx, thin(p));
    rrect(ctx, -16.5, 9.5, 3.4, 2.2, 0.6);
    fs(ctx, '#3d4b44');
    rrect(ctx, -3.5, 9.5, 3.4, 2.2, 0.6);
    fs(ctx, '#3d4b44');
    const box = (): void => rrect(ctx, -18, -15, 21, 25, 2.5);
    pen(ctx, mid(p));
    box();
    fs(ctx, '#5f7a6c');
    inside(ctx, box, () => {
      ctx.fillStyle = '#7f998b';
      ctx.fillRect(-18, -15, 21, 2.2);
      ctx.fillStyle = '#4d665a';
      ctx.fillRect(-1, -15, 4, 25);
    });
    box();
    ctx.stroke();
    pen(ctx, thin(p));
    rrect(ctx, -15.5, -12.5, 14.5, 20, 1.5);
    fs(ctx, '#6d8a7b');
    for (const y of [-10, 3]) {
      rrect(ctx, -18.9, y, 2, 3.6, 0.6);
      fs(ctx, '#3d4b44');
    }
    // кодовый диск щёлкает: подбирают код
    const ang = Math.floor(p.time * 2.5) * 0.7;
    ell(ctx, -8.3, -4.5, 3.9, 3.9);
    fs(ctx, '#e3e7e8');
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = ang + (i * TAU) / 8;
      ctx.moveTo(-8.3 + Math.cos(a) * 2.5, -4.5 + Math.sin(a) * 2.5);
      ctx.lineTo(-8.3 + Math.cos(a) * 3.3, -4.5 + Math.sin(a) * 3.3);
    }
    ctx.lineWidth = 0.45;
    ctx.strokeStyle = '#55616a';
    ctx.stroke();
    pen(ctx, thin(p));
    ell(ctx, -8.3, -4.5, 1.6, 1.6);
    fs(ctx, '#a9b2b6');
    poly(ctx, [-9.1, -9.4, -7.5, -9.4, -8.3, -8.2]);
    ctx.fillStyle = '#d8342a';
    ctx.fill();
    // ручка
    rrect(ctx, -11.6, 2, 6.6, 1.9, 0.9);
    fs(ctx, '#e2b33c');
    ctx.fillStyle = '#3d4b44';
    for (const [x, y] of [
      [-16.6, -13.6],
      [1.6, -13.6],
      [-16.6, 8.6],
      [1.6, 8.6],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, 0.6, 0, TAU);
      ctx.fill();
    }
  },
};

// ---------- талисман (висит от узелка вниз, качается) ----------

const ACORN: GadgetArt = {
  box: [-4.5, -0.5, 9, 12],
  draw(ctx, p) {
    pen(ctx, thin(p));
    rrect(ctx, -0.5, -0.2, 1, 2.4, 0.4);
    fs(ctx, '#6b4426');
    const nut = (): void => {
      ctx.beginPath();
      ctx.moveTo(-3.2, 4.2);
      ctx.bezierCurveTo(-3.5, 8.5, -1, 10.7, 0, 11.1);
      ctx.bezierCurveTo(1, 10.7, 3.5, 8.5, 3.2, 4.2);
      ctx.closePath();
    };
    nut();
    fs(ctx, '#d9903e');
    inside(ctx, nut, () => {
      ctx.fillStyle = '#f6c27c';
      ctx.beginPath();
      ctx.ellipse(-1.7, 6.4, 0.55, 1.3, 0.3, 0, TAU);
      ctx.fill();
    });
    // счастливая мордочка
    ctx.fillStyle = OUT;
    for (const x of [-1.15, 1.15]) {
      ctx.beginPath();
      ctx.ellipse(x, 6.9, 0.42, 0.55, 0, 0, TAU);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, 7.7, 1.1, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.lineWidth = 0.45;
    ctx.strokeStyle = OUT;
    ctx.stroke();
    // шляпка
    pen(ctx, thin(p));
    ctx.beginPath();
    ctx.moveTo(-3.9, 4.4);
    ctx.bezierCurveTo(-3.9, 0.8, 3.9, 0.8, 3.9, 4.4);
    ctx.quadraticCurveTo(0, 5.4, -3.9, 4.4);
    ctx.closePath();
    fs(ctx, '#7d5430');
    seam(ctx, [-2.4, 2.4, 0, 4.6, 2.4, 2.4], '#5a391d', 0.4);
    seam(ctx, [-2.6, 4.2, 0, 2, 2.6, 4.2], '#5a391d', 0.4);
  },
};

const TICKET: GadgetArt = {
  box: [-4.2, -0.5, 8.4, 11],
  draw(ctx, p) {
    ctx.rotate(0.16);
    // цифра не зеркалится, когда бобёр смотрит влево (билет симметричный — зеркалим только его)
    ctx.scale(p.face, 1);
    const pts = [-3.4, 0.6, 3.4, 0.6, 3.4, 9.6, 2.3, 9, 1.1, 9.6, 0, 9, -1.1, 9.6, -2.3, 9, -3.4, 9.6];
    pen(ctx, thin(p));
    poly(ctx, pts);
    fs(ctx, '#f3e9c3');
    inside(
      ctx,
      () => poly(ctx, pts),
      () => {
        ctx.fillStyle = '#d95a48';
        ctx.fillRect(-3.4, 0.6, 6.8, 1.9);
      },
    );
    poly(ctx, pts);
    ctx.stroke();
    // «7» и дырочки компостера
    ctx.beginPath();
    ctx.moveTo(-1.6, 3.7);
    ctx.lineTo(1.5, 3.7);
    ctx.lineTo(-0.4, 7.8);
    ctx.lineWidth = 0.95;
    ctx.lineJoin = 'miter';
    ctx.lineCap = 'butt';
    ctx.strokeStyle = OUT;
    ctx.stroke();
    ctx.fillStyle = OUT;
    for (const [x, y] of [
      [2.3, 5],
      [2.3, 6.4],
      [1.5, 7.5],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, 0.36, 0, TAU);
      ctx.fill();
    }
  },
};

const HORSESHOE: GadgetArt = {
  box: [-5, -0.5, 10, 11],
  draw(ctx, p) {
    seam(ctx, [-3.2, 2.6, 0, 0, 3.2, 2.6], OUT, Math.max(0.45, thin(p) * 0.6));
    const shoe = (): void => {
      ctx.beginPath();
      ctx.moveTo(-3.3, 2.4);
      ctx.lineTo(-3.3, 5.8);
      ctx.arc(0, 5.8, 3.3, Math.PI, 0, true);
      ctx.lineTo(3.3, 2.4);
    };
    ctx.lineCap = 'round';
    tube(ctx, shoe, 2.3, thin(p), '#a5aeb6');
    ctx.beginPath();
    ctx.arc(0, 5.8, 3.3, 0.72 * Math.PI, 0.94 * Math.PI);
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = '#e6ebee';
    ctx.stroke();
    ctx.fillStyle = '#4a525a';
    for (const a of [0.12, 0.38, 0.62, 0.88]) {
      ctx.beginPath();
      ctx.arc(Math.cos(a * Math.PI) * 3.3, 5.8 + Math.sin(a * Math.PI) * 3.3, 0.34, 0, TAU);
      ctx.fill();
    }
  },
};

const CLOVER: GadgetArt = {
  box: [-4.6, -0.5, 9.2, 11.5],
  draw(ctx, p) {
    pen(ctx, thin(p));
    // горшок
    poly(ctx, [-2.9, 6.6, 2.9, 6.6, 2.2, 10.4, -2.2, 10.4]);
    fs(ctx, '#c8643a');
    rrect(ctx, -3.4, 5.6, 6.8, 1.7, 0.6);
    fs(ctx, '#e07e4e');
    // четыре лепестка-лопатки, как у клевера
    const pads: [number, number, number][] = [
      [-1.7, 4.6, 0.75],
      [1.7, 4.6, -0.75],
      [-1.6, 1.9, -0.75],
      [1.6, 1.9, 0.75],
    ];
    for (const [x, y, r] of pads) {
      ell(ctx, x, y, 2, 1.5, r);
      fs(ctx, '#5cb94a');
    }
    ctx.fillStyle = '#ffffff';
    for (const [x, y] of pads) {
      for (const [dx, dy] of [
        [-0.6, -0.3],
        [0.6, 0.35],
      ]) {
        ctx.beginPath();
        ctx.arc(x + dx, y + dy, 0.24, 0, TAU);
        ctx.fill();
      }
    }
    // цветок на макушке
    ell(ctx, 0, 0.7, 0.9, 0.8);
    fs(ctx, '#ff6fa3');
  },
};

const ART: Record<string, GadgetArt> = {
  hat_pot: POT,
  hat_ushanka: USHANKA,
  hat_foil: FOIL,
  hat_viking: VIKING,
  hat_gold: GOLD,
  back_vacuum: VACUUM,
  back_thermos: THERMOS,
  back_jet: JET,
  back_safe: SAFE,
  charm_acorn: ACORN,
  charm_ticket: TICKET,
  charm_horseshoe: HORSESHOE,
  charm_clover: CLOVER,
};

/** Есть ли у примочки рисунок (для проверки реестра). */
export function hasGadgetArt(id: string): boolean {
  return !!ART[id];
}

/** Точка крепления слота в юнитах drawHero (без подскока). */
const MOUNT: Record<GadgetSlot, readonly [number, number]> = { head: [2, -34], back: [-11, -20], charm: [-5, -20.5] };

/** Шнурок талисмана: концы уходят за голову, узелок на груди. */
function charmCord(ctx: CanvasRenderingContext2D, p: GearPose): void {
  const [x, y] = MOUNT.charm;
  ctx.beginPath();
  ctx.moveTo(-9.5, -27 + p.bob);
  ctx.quadraticCurveTo(-8, -21 + p.bob, x, y + p.bob);
  ctx.quadraticCurveTo(1, -22 + p.bob, 6, -27 + p.bob);
  ctx.lineWidth = Math.max(0.8, 1.05 / p.S);
  ctx.strokeStyle = OUT;
  ctx.stroke();
}

/**
 * Примочка слота slot на бобре в его локальных координатах (как их выставил drawHero).
 * false — рисунка нет (для головы это значит: рисовать обычную каску).
 */
export function drawGear(ctx: CanvasRenderingContext2D, slot: GadgetSlot, id: string, p: GearPose): boolean {
  const art = ART[id];
  if (!art || GADGET_BY_ID[id]?.slot !== slot) return false;
  ctx.save();
  if (slot === 'charm') charmCord(ctx, p);
  const [x, y] = MOUNT[slot];
  ctx.translate(x, y + p.bob);
  if (slot === 'charm') ctx.rotate(p.dead ? 0 : p.moving ? Math.sin(p.walk) * 0.35 : Math.sin(p.time * 2.2) * 0.07);
  art.draw(ctx, p);
  ctx.restore();
  return true;
}

/** Рамка иконки в юнитах: у талисмана сверху ещё петля шнурка — видно, что он носится на шее. */
function iconBox(id: string): readonly [number, number, number, number] | null {
  const art = ART[id];
  if (!art) return null;
  const [x, y, w, h] = art.box;
  return GADGET_BY_ID[id]?.slot === 'charm' ? [x, y - 3, w, h + 3] : art.box;
}

/** size для drawGadgetIcon, при котором иконка вписывается в прямоугольник w × h px. */
export function gadgetIconSize(id: string, w: number, h: number): number {
  const b = iconBox(id);
  return b ? Math.max(b[2], b[3]) * Math.min(w / b[2], h / b[3]) : Math.min(w, h);
}

/** Иконка примочки для плитки: вещь отдельно, крупно; центр (cx, cy), больший размер рамки — size px. */
export function drawGadgetIcon(ctx: CanvasRenderingContext2D, id: string, cx: number, cy: number, size: number, dpr: number, time: number): void {
  const art = ART[id];
  const box = iconBox(id);
  if (!art || !box) return;
  const charm = GADGET_BY_ID[id]?.slot === 'charm';
  const [bx, by, bw, bh] = box;
  const k = size / Math.max(bw, bh);
  ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * (cx - (bx + bw / 2) * k), dpr * (cy - (by + bh / 2) * k));
  const p: GearPose = { S: k, time, walk: 0, moving: false, bob: 0, face: 1, dead: false, icon: true };
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (charm) {
    // шнурок уходит вверх дугой
    ctx.beginPath();
    ctx.moveTo(-4, -3);
    ctx.quadraticCurveTo(-1.2, -0.2, 0, 0);
    ctx.quadraticCurveTo(1.2, -0.2, 4, -3);
    ctx.lineWidth = Math.max(0.45, 1.2 / k);
    ctx.strokeStyle = OUT;
    ctx.stroke();
  }
  art.draw(ctx, p);
  ctx.restore();
}
