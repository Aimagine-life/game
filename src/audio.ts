// Только синтез: осцилляторы и шум, без файлов. Контекст создаётся по первому касанию.

type Wave = OscillatorType;

class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private last: Record<string, number> = {};
  muted = false;

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC: typeof AudioContext | undefined =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
    } catch {
      return;
    }
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 6;
    this.master.connect(comp);
    comp.connect(this.ctx.destination);
    const len = Math.floor(this.ctx.sampleRate * 0.6);
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.02);
  }

  private gate(name: string, ms: number): boolean {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return false;
    const t = this.ctx.currentTime * 1000;
    if (t - (this.last[name] ?? -1e9) < ms) return false;
    this.last[name] = t;
    return true;
  }

  private tone(type: Wave, f0: number, f1: number, dur: number, vol: number, delay = 0): void {
    const c = this.ctx!;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.master!);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private burst(dur: number, vol: number, type: BiquadFilterType, f0: number, f1: number, delay = 0): void {
    const c = this.ctx!;
    const t = c.currentTime + delay;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(this.master!);
    s.start(t, Math.random() * 0.3);
    s.stop(t + dur + 0.02);
  }

  shot(level: number): void {
    if (!this.gate('shot', 70)) return;
    const base = [760, 640, 520, 420][level] ?? 600;
    this.tone('square', base * 1.5, base * 0.5, 0.07, 0.035);
    this.burst(0.045, 0.06 + level * 0.015, 'highpass', 1800, 1800);
  }

  pickup(): void {
    if (!this.gate('pick', 45)) return;
    const f = 1250 + Math.random() * 650;
    this.tone('sine', f, f * 1.3, 0.08, 0.07);
    this.tone('triangle', f * 2, f * 2, 0.05, 0.02);
  }

  pay(): void {
    if (!this.gate('pay', 60)) return;
    this.tone('triangle', 980 + Math.random() * 120, 1100, 0.05, 0.035);
  }

  explosion(): void {
    if (!this.gate('boom', 55)) return;
    this.burst(0.38, 0.32, 'lowpass', 1600, 110);
    this.tone('sine', 120, 38, 0.32, 0.22);
  }

  treeDown(): void {
    if (!this.gate('tree', 40)) return;
    this.burst(0.14, 0.14, 'bandpass', 950, 380);
    this.tone('triangle', 210, 70, 0.16, 0.1);
  }

  purchase(): void {
    if (!this.gate('buy', 100)) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this.tone('triangle', f, f, 0.16, 0.12, i * 0.07);
      this.tone('square', f, f, 0.08, 0.025, i * 0.07);
    });
  }

  hurt(): void {
    if (!this.gate('hurt', 120)) return;
    this.tone('square', 220, 90, 0.16, 0.09);
    this.burst(0.12, 0.12, 'lowpass', 900, 300);
  }

  block(): void {
    if (!this.gate('block', 120)) return;
    this.tone('triangle', 520, 380, 0.12, 0.1);
    this.burst(0.06, 0.08, 'bandpass', 2400, 1800);
  }

  slam(): void {
    if (!this.gate('slam', 90)) return;
    this.tone('sine', 90, 40, 0.28, 0.2);
    this.burst(0.22, 0.16, 'lowpass', 700, 120);
  }

  thud(): void {
    if (!this.gate('thud', 70)) return;
    this.tone('triangle', 160, 70, 0.1, 0.08);
  }

  card(): void {
    if (!this.gate('card', 200)) return;
    [659.25, 880, 1174.66].forEach((f, i) => this.tone('sine', f, f, 0.14, 0.07, i * 0.05));
  }

  lose(): void {
    if (!this.gate('lose', 800)) return;
    [392, 330, 262, 196].forEach((f, i) => this.tone('triangle', f, f * 0.97, 0.22, 0.12, i * 0.16));
  }

  victory(): void {
    if (!this.gate('win', 500)) return;
    const seq = [392, 523.25, 659.25, 783.99];
    seq.forEach((f, i) => this.tone('triangle', f, f, 0.18, 0.13, i * 0.12));
    [523.25, 659.25, 783.99, 1046.5].forEach((f) => {
      this.tone('triangle', f, f, 0.9, 0.08, 0.52);
      this.tone('sine', f / 2, f / 2, 0.9, 0.05, 0.52);
    });
    this.burst(0.5, 0.06, 'highpass', 5000, 5000, 0.52);
  }
}

export const sfx = new Sfx();
