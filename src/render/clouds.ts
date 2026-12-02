// Переход между мирами: с двух сторон наплывают облака, закрывают экран, под ними мир меняется, и облака
// расходятся уже над новым. Пока экран закрыт, посередине — название мира, куда летим.
// cloudSwap(fn) запускает переход и вызывает fn в момент, когда экран закрыт; drawClouds() рисует поверх всего.
import { text } from './util';

const IN_SEC = 0.42;
const HOLD_SEC = 0.38;
const OUT_SEC = 0.5;

const st = {
  active: false,
  /** начало перехода (по первому нарисованному кадру), −1 — ещё не рисовали */
  t0: -1,
  fn: null as (() => void) | null,
  title: '',
  sub: '',
};

const clock = (): number => performance.now() / 1000;
const easeOut = (k: number): number => 1 - Math.pow(1 - k, 3);
const easeIn = (k: number): number => k * k * k;

/** Закрыть экран облаками, под ними вызвать fn и открыть уже новый мир. title — куда летим. */
export function cloudSwap(fn: () => void, title = '', sub = ''): void {
  if (st.active) {
    // переход уже идёт — сразу выполнить, чтобы не потерять нажатие
    fn();
    return;
  }
  st.active = true;
  st.t0 = -1;
  st.fn = fn;
  st.title = title;
  st.sub = sub;
}

/** Идёт переход: нажатия под облаками не проходят. */
export function cloudBusy(): boolean {
  return st.active;
}

/** Облачная гряда: ряд пухлых кругов от x0 длиной len; dir — с какой стороны наплывает. */
function bank(ctx: CanvasRenderingContext2D, x0: number, y: number, len: number, r: number, dir: number, seed: number): void {
  const step = r * 0.9;
  const n = Math.ceil(len / step) + 1;
  const puff = (dy: number, fill: string, grow: number): void => {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const wob = 0.78 + 0.32 * Math.abs(Math.sin(seed * 12.9 + i * 2.3));
      const x = x0 + dir * i * step;
      ctx.moveTo(x + r * wob * grow, y + dy);
      ctx.arc(x, y + dy - (i % 2) * r * 0.25, r * wob * grow, 0, Math.PI * 2);
    }
    ctx.fillStyle = fill;
    ctx.fill();
  };
  // тень снизу, тело, светлая макушка — свет сверху слева, как везде
  puff(r * 0.22, '#c9d8ea', 1);
  puff(0, '#f4f8fd', 1);
  puff(-r * 0.2, '#ffffff', 0.72);
}

/** Нарисовать переход поверх всего кадра. */
export function drawClouds(ctx: CanvasRenderingContext2D, W: number, H: number, dpr: number): void {
  if (!st.active) return;
  const now = clock();
  if (st.t0 < 0) st.t0 = now;
  const age = now - st.t0;
  if (st.fn && age >= IN_SEC) {
    const fn = st.fn;
    st.fn = null;
    fn();
  }
  if (age >= IN_SEC + HOLD_SEC + OUT_SEC) {
    st.active = false;
    return;
  }
  // k: 0 — облака за краями, 1 — экран закрыт
  const k = age < IN_SEC ? easeOut(age / IN_SEC) : age < IN_SEC + HOLD_SEC ? 1 : 1 - easeIn((age - IN_SEC - HOLD_SEC) / OUT_SEC);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // небо между облаками слегка голубеет, пока экран закрывается
  ctx.fillStyle = `rgba(190,214,240,${(0.85 * k).toFixed(3)})`;
  ctx.fillRect(0, 0, W, H);
  const rows = Math.ceil(H / 70) + 1;
  const r = Math.max(52, W * 0.15);
  for (let i = 0; i < rows; i++) {
    const y = (i + 0.3) * (H / (rows - 1));
    const left = i % 2 === 0;
    // гряда длиннее половины экрана, чтобы на стыке не было щели; заезжает с запасом
    const len = W * 0.75;
    const shift = (1 - k) * (len + r * 2) * (1 + (i % 3) * 0.12);
    if (left) bank(ctx, -r + len - shift, y, len + r, r, -1, i);
    else bank(ctx, W + r - len + shift, y, len + r, r, 1, i);
  }
  // пока экран закрыт — куда летим
  if (st.title && k > 0.92) {
    text(ctx, st.title, W / 2, H / 2 - 12, Math.min(34, W / 11), '#ffffff', { lw: 7, maxW: W - 40 });
    if (st.sub) text(ctx, st.sub, W / 2, H / 2 + 22, 16, '#5a7aa6', { stroke: null, weight: 800, maxW: W - 40 });
  }
}
