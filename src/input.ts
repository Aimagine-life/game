import { CFG } from './config';
import { pressAt, pressMove, pressUp } from './press';

/** Плавающий джойстик + клавиатура. Вектор — в экранных координатах. */
export class Input {
  active = false;
  private id = -1;
  ox = 0;
  oy = 0;
  x = 0;
  y = 0;
  private keys = new Set<string>();
  /** Переопределение из dev-хука (бот). */
  forced: { x: number; y: number } | null = null;
  touchUsed = false;
  /** перемещение и отпускание любого указателя (прокрутка карты) */
  onMove: ((x: number, y: number) => void) | null = null;
  onUp: ((x: number, y: number) => void) | null = null;

  constructor(
    el: HTMLElement,
    private onDown: (x: number, y: number) => boolean,
    private onFirst: () => void,
  ) {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      pressAt(e.clientX, e.clientY);
      this.onFirst();
      if (e.pointerType === 'touch') this.touchUsed = true;
      if (this.onDown(e.clientX, e.clientY)) return;
      if (this.active) return;
      this.active = true;
      this.id = e.pointerId;
      this.ox = this.x = e.clientX;
      this.oy = this.y = e.clientY;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    });
    el.addEventListener('pointermove', (e) => {
      pressMove(e.clientX, e.clientY);
      this.onMove?.(e.clientX, e.clientY);
      if (!this.active || e.pointerId !== this.id) return;
      this.x = e.clientX;
      this.y = e.clientY;
    });
    const up = (e: PointerEvent): void => {
      pressUp();
      if (e.type === 'pointerup') this.onUp?.(e.clientX, e.clientY);
      if (e.pointerId !== this.id) return;
      this.active = false;
      this.id = -1;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
    el.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('keydown', (e) => {
      this.onFirst();
      if (KEYMAP[e.code]) {
        e.preventDefault();
        this.keys.add(e.code);
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.active = false;
    });
  }

  anyKey(): boolean {
    return this.keys.size > 0;
  }

  /** Смещение ручки, ограниченное кольцом (для отрисовки). */
  knob(): { x: number; y: number } {
    const J = CFG.joystick;
    let dx = this.x - this.ox;
    let dy = this.y - this.oy;
    const d = Math.hypot(dx, dy);
    if (d > J.ring) {
      dx *= J.ring / d;
      dy *= J.ring / d;
    }
    return { x: dx, y: dy };
  }

  vector(): { x: number; y: number } {
    if (this.forced) return this.forced;
    const J = CFG.joystick;
    if (this.active) {
      const dx = this.x - this.ox;
      const dy = this.y - this.oy;
      const d = Math.hypot(dx, dy);
      if (d < J.dead) return { x: 0, y: 0 };
      const mag = Math.min(1, (d - J.dead) / (J.fullAt - J.dead) + 0.25);
      return { x: (dx / d) * mag, y: (dy / d) * mag };
    }
    let kx = 0;
    let ky = 0;
    for (const k of this.keys) {
      const m = KEYMAP[k];
      if (m) {
        kx += m[0];
        ky += m[1];
      }
    }
    const d = Math.hypot(kx, ky);
    if (d < 0.01) return { x: 0, y: 0 };
    return { x: kx / d, y: ky / d };
  }
}

const KEYMAP: Record<string, [number, number]> = {
  KeyW: [0, -1],
  KeyS: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};
