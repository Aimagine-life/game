import { CFG } from '../config';
import { COS, SIN } from '../proj';
import { clamp } from '../util';

export class Camera {
  u = 0;
  v = 0;
  leadU = 0;
  leadV = 0;
  W = 390;
  H = 844;
  S = 1;
  cx = 195;
  cy = 439;

  setViewport(W: number, H: number): void {
    this.W = W;
    this.H = H;
    this.S = clamp(Math.min(W, H * 0.62) / 480, 0.55, 1.5);
    this.cx = W / 2;
    this.cy = H * CFG.camera.anchorY;
  }

  sx(u: number, v: number): number {
    return this.cx + ((u - this.u) * COS + (v - this.v) * SIN) * this.S;
  }

  sy(u: number, v: number): number {
    return this.cy + (-(u - this.u) * SIN + (v - this.v) * COS) * this.S;
  }

  /** Экран -> мир */
  wu(x: number, y: number): number {
    return this.u + ((x - this.cx) * COS - (y - this.cy) * SIN) / this.S;
  }

  wv(x: number, y: number): number {
    return this.v + ((x - this.cx) * SIN + (y - this.cy) * COS) / this.S;
  }

  /** u линеен по экрану, поэтому экстремумы — в углах. */
  visibleU(): [number, number] {
    const a = this.wu(0, 0);
    const b = this.wu(this.W, 0);
    const c = this.wu(0, this.H);
    const d = this.wu(this.W, this.H);
    return [Math.min(a, b, c, d), Math.max(a, b, c, d)];
  }

  /** Матрица мир->экран для ctx.setTransform (с учётом dpr). */
  worldMatrix(dpr: number): [number, number, number, number, number, number] {
    const S = this.S * dpr;
    const e = (this.cx - (this.u * COS + this.v * SIN) * this.S) * dpr;
    const f = (this.cy - (-this.u * SIN + this.v * COS) * this.S) * dpr;
    return [COS * S, -SIN * S, SIN * S, COS * S, e, f];
  }
}
