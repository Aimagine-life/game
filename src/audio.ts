// Только синтез: осцилляторы и шум, без файлов. Контекст создаётся по первому касанию.

type Wave = OscillatorType;

class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  /** шины звуков и музыки под общим мастером: у каждой своя громкость из настроек */
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private vol = { sfx: 1, music: 1 };
  private noise: AudioBuffer | null = null;
  private last: Record<string, number> = {};
  private offline = false;
  muted = false;
  /** звук остановлен целиком, пока идёт реклама (hold) */
  private held = false;

  /** Для теста: писать звук в OfflineAudioContext вместо колонок. */
  attachOffline(ctx: OfflineAudioContext): void {
    this.ctx = ctx as unknown as AudioContext;
    this.offline = true;
    this.last = {};
    this.master = ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(ctx.destination);
    this.makeBuses(ctx);
    const len = Math.floor(ctx.sampleRate * 0.6);
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    // в тесте шум один и тот же от прогона к прогону, иначе сравнение звуков то проходит, то нет
    let x = 12345;
    for (let i = 0; i < len; i++) {
      x = (x * 1103515245 + 12345) & 0x7fffffff;
      d[i] = (x / 0x3fffffff) - 1;
    }
  }

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && !this.held) void this.ctx.resume();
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
    this.makeBuses(this.ctx);
    const len = Math.floor(this.ctx.sampleRate * 0.6);
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  private makeBuses(ctx: BaseAudioContext): void {
    this.sfxBus = ctx.createGain();
    this.musicBus = ctx.createGain();
    this.sfxBus.gain.value = this.vol.sfx;
    this.musicBus.gain.value = this.vol.music;
    this.sfxBus.connect(this.master!);
    this.musicBus.connect(this.master!);
  }

  /**
   * Громкость из настроек: положения бегунков 0–1. Значения по умолчанию (звуки 0.8, музыка 0.7)
   * дают прежнюю громкость; выше — немного громче, 0 — тишина.
   */
  setVolumes(sfxV: number, musicV: number): void {
    this.vol = { sfx: sfxV / 0.8, music: musicV / 0.7 };
    if (!this.ctx || !this.sfxBus || !this.musicBus) return;
    const t = this.ctx.currentTime;
    this.sfxBus.gain.setTargetAtTime(this.vol.sfx, t, 0.02);
    this.musicBus.gain.setTargetAtTime(this.vol.music, t, 0.02);
  }

  /**
   * Остановить весь звук (идёт реклама) или вернуть. Контекст замирает целиком: музыка продолжит с того же места.
   * Повторный вызов с тем же значением ничего не делает.
   */
  hold(on: boolean): void {
    if (on === this.held) return;
    this.held = on;
    if (!this.ctx) return;
    if (on) void this.ctx.suspend();
    else void this.ctx.resume();
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.02);
  }

  /** Выход для музыки (src/music.ts): тот же контекст, своя шина под общим мастером — mute общий,
   *  громкость музыки отдельная. null — звук ещё не разблокирован или выключен. */
  musicOut(): { ctx: BaseAudioContext; dest: AudioNode; offline: boolean } | null {
    if (!this.ctx || !this.musicBus || this.muted) return null;
    return { ctx: this.ctx, dest: this.musicBus, offline: this.offline };
  }

  private gate(name: string, ms: number): boolean {
    if (!this.ctx || this.muted || (!this.offline && this.ctx.state !== 'running')) return false;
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
    g.connect(this.sfxBus!);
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
    g.connect(this.sfxBus!);
    s.start(t, this.offline ? 0 : Math.random() * 0.3);
    s.stop(t + dur + 0.02);
  }

  /**
   * Звук оружия из арсенала (кроме Шишкострела — у него shot). Чем выше ступень, тем ниже и жирнее.
   * Скорострельные и непрерывные звучат не на каждый тик, а с паузой — иначе получается треск.
   */
  weapon(id: string, tier: number): void {
    const k = 1 - tier * 0.07;
    switch (id) {
      case 'acorn': // дробовик: глухой бабах и щелчок затвора
        if (!this.gate('w', 110)) return;
        this.burst(0.16, 0.2, 'lowpass', 1400 * k, 240);
        this.tone('square', 150 * k, 55, 0.12, 0.07);
        this.burst(0.03, 0.06, 'highpass', 3000, 3000, 0.16);
        break;
      case 'bow': // арбалет: тетива «тынь» и свист
        if (!this.gate('w', 110)) return;
        this.tone('triangle', 420 * k, 110, 0.14, 0.09);
        this.burst(0.12, 0.05, 'bandpass', 3800, 1500);
        break;
      case 'resin': // смоломёт: липкий плевок
        if (!this.gate('w', 110)) return;
        this.tone('sine', 300 * k, 90, 0.16, 0.1);
        this.burst(0.09, 0.07, 'lowpass', 900, 300, 0.02);
        break;
      case 'saw': // бензопила: рычание мотора
        if (!this.gate('w', 130)) return;
        this.tone('sawtooth', 96 * k, 82 * k, 0.16, 0.05);
        this.burst(0.13, 0.05, 'bandpass', 2200, 1800);
        break;
      case 'slipper': // тапок: шлёп и свист вращения
        if (!this.gate('w', 110)) return;
        this.burst(0.05, 0.14, 'lowpass', 1800, 500);
        this.tone('sine', 520, 760, 0.3, 0.035, 0.03);
        break;
      case 'goose': // гусь: «га!»
        if (!this.gate('w', 160)) return;
        this.tone('sawtooth', 560 * k, 380 * k, 0.1, 0.07);
        this.tone('square', 760 * k, 430 * k, 0.12, 0.04, 0.02);
        this.burst(0.05, 0.03, 'bandpass', 1600, 1600);
        break;
      case 'icicle': // сосулька: стеклянный звон
        if (!this.gate('w', 90)) return;
        this.tone('sine', 2100 * k, 1500, 0.1, 0.05);
        this.tone('triangle', 3150 * k, 2600, 0.08, 0.03, 0.01);
        break;
      case 'zeus': // розетка: треск разряда
        if (!this.gate('w', 110)) return;
        this.burst(0.14, 0.13, 'highpass', 2600, 6000);
        this.tone('sawtooth', 110, 55, 0.14, 0.06);
        this.tone('square', 1900, 700, 0.07, 0.03);
        break;
      case 'micro': // микроволновка: гул, изредка «дзынь»
        if (!this.gate('w', 260)) return;
        this.tone('sawtooth', 100, 100, 0.3, 0.035);
        this.tone('sine', 200, 204, 0.3, 0.025);
        if (this.gate('wding', 1900)) this.tone('sine', 1760, 1760, 0.5, 0.06, 0.05);
        break;
      case 'catbag': // кот в мешке: бросок и короткое «мяу»
        if (!this.gate('w', 160)) return;
        this.burst(0.07, 0.07, 'lowpass', 1100, 400);
        this.tone('sawtooth', 520, 880, 0.09, 0.04, 0.05);
        this.tone('sawtooth', 880, 600, 0.14, 0.04, 0.14);
        break;
      case 'sword': // кладенец: взмах и звон стали
        if (!this.gate('w', 110)) return;
        this.burst(0.14, 0.09, 'bandpass', 900, 4200);
        this.tone('triangle', 1400 * k, 1250 * k, 0.22, 0.035, 0.05);
        break;
      case 'disco': // дискошар: синтезаторный «пиу» по нотам
        if (!this.gate('w', 150)) return;
        [523.25, 659.25, 783.99].forEach((f, i) => this.tone('square', f * 2, f, 0.07, 0.03, i * 0.035));
        this.burst(0.03, 0.04, 'highpass', 7000, 7000);
        break;
      case 'blaster': // бластер: частое «пью»
        if (!this.gate('w', 85)) return;
        this.tone('sawtooth', 1500 * k, 260, 0.09, 0.045);
        this.tone('sine', 2200 * k, 400, 0.07, 0.03);
        break;
      case 'pointer': // указка: ровное гудение луча
        if (!this.gate('w', 190)) return;
        this.tone('sine', 880 * k, 890 * k, 0.22, 0.03);
        this.tone('sawtooth', 440 * k, 444 * k, 0.22, 0.015);
        break;
      case 'rail': // рельсотрон: зарядка, удар и трамвайный звонок
        if (!this.gate('w', 300)) return;
        this.tone('sawtooth', 2400, 90, 0.3, 0.09);
        this.burst(0.3, 0.18, 'lowpass', 2600, 160);
        this.tone('sine', 1568, 1568, 0.35, 0.05, 0.1);
        this.tone('sine', 2093, 2093, 0.3, 0.04, 0.16);
        break;
      case 'hole': // чёрная дыра: провал вниз
        if (!this.gate('w', 400)) return;
        this.tone('sine', 300, 38, 0.7, 0.12);
        this.tone('sawtooth', 150, 30, 0.6, 0.04, 0.05);
        break;
      case 'nuke': // ядрёна шишка: свист падения (взрыв звучит отдельно)
        if (!this.gate('w', 400)) return;
        this.tone('sine', 1500, 240, 0.6, 0.06);
        this.burst(0.2, 0.08, 'lowpass', 800, 300);
        break;
      case 'moon': // луна-грызун: сигнал наведения
        if (!this.gate('w', 300)) return;
        this.tone('square', 1320, 1320, 0.06, 0.035);
        this.tone('square', 1760, 1760, 0.06, 0.035, 0.09);
        this.tone('sine', 220, 880, 0.4, 0.05, 0.1);
        break;
      case 'eraser': // ластик: скрип резинки по бумаге
        if (!this.gate('w', 400)) return;
        for (const d of [0, 0.16, 0.32]) this.burst(0.13, 0.11, 'bandpass', 700 + d * 1500, 2600, d);
        this.tone('sine', 660, 990, 0.5, 0.04);
        break;
      default:
        this.shot(tier);
    }
  }

  /** У каждого оружия свой звук. */
  shot(level: number): void {
    if (!this.gate('shot', 70)) return;
    switch (level) {
      case 0:
        // Пистолет: сухой хлопок
        this.burst(0.05, 0.13, 'bandpass', 2600, 1100);
        this.tone('square', 880, 240, 0.06, 0.035);
        break;
      case 1:
        // Спарка: двойное «тра-та»
        for (const d of [0, 0.05]) {
          this.burst(0.035, 0.1, 'highpass', 2400, 2400, d);
          this.tone('square', 1350, 520, 0.04, 0.03, d);
        }
        break;
      case 2:
        // Бластер: лазерное «пью» с падающим тоном
        this.tone('sawtooth', 1900, 170, 0.17, 0.05);
        this.tone('sine', 2600, 320, 0.13, 0.05, 0.004);
        this.burst(0.025, 0.035, 'highpass', 5000, 5000);
        break;
      default:
        // Миниган: рокочущая очередь
        for (const d of [0, 0.05, 0.1]) {
          this.burst(0.045, 0.13, 'lowpass', 1900, 500, d);
          this.tone('square', 150, 70, 0.05, 0.05, d);
        }
    }
  }

  /** Пуск ракеты енота: свист со взлётом. */
  rocket(): void {
    if (!this.gate('rocket', 90)) return;
    this.burst(0.32, 0.09, 'bandpass', 500, 2600);
    this.tone('triangle', 220, 520, 0.18, 0.03);
  }

  /** Ледяная волна — звон, шоковая — треск разряда. */
  zap(frost: boolean): void {
    if (!this.gate('zap', 80)) return;
    if (frost) {
      [1568, 2093, 2637].forEach((f, i) => this.tone('sine', f, f * 1.02, 0.25, 0.04, i * 0.03));
      this.burst(0.25, 0.04, 'highpass', 6000, 6000);
    } else {
      this.tone('sawtooth', 900, 120, 0.22, 0.06);
      this.burst(0.2, 0.1, 'bandpass', 3000, 800);
    }
  }

  /** Рык босса. */
  roar(): void {
    if (!this.gate('roar', 600)) return;
    this.tone('sawtooth', 110, 55, 0.9, 0.12);
    this.tone('square', 82, 41, 0.9, 0.06, 0.05);
    this.burst(0.8, 0.14, 'lowpass', 600, 150);
  }

  /** Бум-гриб раздувается: шипение. */
  fuse(): void {
    if (!this.gate('fuse', 120)) return;
    this.burst(0.5, 0.05, 'highpass', 2500, 5000);
    this.tone('sine', 300, 900, 0.5, 0.025);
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

  /** Порыв ветра: шум, который взлетает и уходит. */
  gust(): void {
    if (!this.gate('gust', 200)) return;
    this.burst(0.5, 0.14, 'bandpass', 500, 2600);
    this.burst(0.35, 0.08, 'highpass', 1800, 4200, 0.12);
  }

  /** Янтарь в награде: хрустальный перезвон вверх и долгий верхний тон. */
  gem(): void {
    if (!this.gate('gem', 300)) return;
    [1318.5, 1568, 2093, 2637].forEach((f, i) => {
      this.tone('sine', f, f, 0.22, 0.075, 0.1 + i * 0.075);
      this.tone('triangle', f * 2, f * 2, 0.1, 0.02, 0.1 + i * 0.075);
    });
    this.tone('sine', 3136, 3136, 0.5, 0.05, 0.42);
  }

  card(): void {
    if (!this.gate('card', 200)) return;
    [659.25, 880, 1174.66].forEach((f, i) => this.tone('sine', f, f, 0.14, 0.07, i * 0.05));
  }
}

export const sfx = new Sfx();
