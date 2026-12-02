// mulberry32 — детерминированный ГПСЧ от сида.
export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const rr = (r: Rng, a: number, b: number): number => a + (b - a) * r();
export const ri = (r: Rng, a: number, b: number): number => Math.floor(a + (b - a + 1) * r());

export function pickWeighted(r: Rng, weights: readonly number[]): number {
  let sum = 0;
  for (const w of weights) sum += w;
  let x = r() * sum;
  for (let i = 0; i < weights.length; i++) {
    x -= weights[i];
    if (x <= 0) return i;
  }
  return weights.length - 1;
}
