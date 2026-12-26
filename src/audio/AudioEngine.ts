export type Sfx =
  | 'arrow' | 'thunk' | 'cannon' | 'explosion' | 'frost' | 'frostHit' | 'nova' | 'magic' | 'magicHit' | 'poison' | 'splash' | 'lightning'
  | 'death' | 'deathBig' | 'coin' | 'build' | 'upgrade' | 'sell' | 'click' | 'hover' | 'error' | 'horn' | 'castleHit' | 'roar' | 'stomp' | 'summon'
  | 'victory' | 'defeat' | 'waveClear' | 'select' | 'whoosh' | 'thunder';

export type MusicMode = 'off' | 'menu' | 'calm' | 'battle' | 'boss';
type Ambient = 'motes' | 'snow' | 'embers' | 'jungle' | 'rain';

/** Minimum seconds between repeats of the same sound, so volleys do not stack into noise. */
const THROTTLE: Partial<Record<Sfx, number>> = {
  arrow: 0.05, thunk: 0.06, cannon: 0.08, explosion: 0.08, frost: 0.07, frostHit: 0.08, magic: 0.08, magicHit: 0.08, poison: 0.08, splash: 0.1,
  lightning: 0.07, death: 0.06, deathBig: 0.12, coin: 0.07, hover: 0.04,
};

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
// D Phrygian dominant: I - bII - bvii - I - iv - bII - bvii - I
const CHORDS = [
  [50, 57, 62, 66, 69], [51, 58, 63, 67, 70], [48, 55, 60, 63, 67], [50, 57, 62, 66, 69],
  [43, 55, 58, 62, 67], [51, 58, 63, 67, 70], [48, 55, 60, 63, 67], [50, 57, 62, 66, 69],
];
const ARP = [1, 2, 3, 4, 3, 2, 4, 3];
// melody as [scale step in 8ths, midi, length in 8ths]
const MELODY: [number, number, number][] = [
  [0, 74, 3], [3, 75, 1], [4, 78, 4], [8, 79, 2], [10, 78, 1], [11, 75, 1], [12, 74, 4], [16, 72, 2], [18, 70, 2], [20, 72, 4], [24, 74, 2], [26, 75, 1], [27, 74, 1], [28, 74, 4],
  [32, 79, 3], [35, 81, 1], [36, 82, 4], [40, 81, 2], [42, 79, 1], [43, 78, 1], [44, 79, 4], [48, 75, 2], [50, 74, 2], [52, 72, 3], [55, 75, 1], [56, 74, 4], [60, 78, 2], [62, 75, 1], [63, 74, 1],
];

/** Fully synthesised audio: sound effects, ambience and a generative fantasy score. */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private ambBus!: GainNode;
  private reverb!: ConvolverNode;
  private noise!: AudioBuffer;
  private last: Record<string, number> = {};
  private vol = { master: 0.8, sfx: 0.8, music: 0.55 };
  private mode: MusicMode = 'off';
  private step = 0;
  private nextT = 0;
  private timer = 0;
  private ambient: Ambient = 'motes';
  private ambTimer = 0;
  private ambSrc: AudioBufferSourceNode | null = null;
  private ambGain: GainNode | null = null;
  private ambFilter: BiquadFilterNode | null = null;

  /** Silences everything while the tab is hidden, and brings it back afterwards. */
  hush(on: boolean) {
    if (!this.ctx) return;
    if (on) void this.ctx.suspend();
    else if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  /** Must be called from a user gesture. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const c = (this.ctx = new Ctor());
    this.master = c.createGain();
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 5;
    this.master.connect(comp).connect(c.destination);
    this.sfxBus = c.createGain();
    this.musicBus = c.createGain();
    this.ambBus = c.createGain();
    this.sfxBus.connect(this.master);
    this.musicBus.connect(this.master);
    this.ambBus.connect(this.master);

    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    // simple generated hall reverb for the score
    const rl = Math.floor(c.sampleRate * 2.6);
    const ir = c.createBuffer(2, rl, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const b = ir.getChannelData(ch);
      for (let i = 0; i < rl; i++) b[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / rl, 2.6);
    }
    this.reverb = c.createConvolver();
    this.reverb.buffer = ir;
    const rg = c.createGain();
    rg.gain.value = 0.5;
    this.reverb.connect(rg).connect(this.musicBus);

    this.applyVolumes();
    this.startAmbient();
    this.timer = window.setInterval(() => this.schedule(), 90);
    this.ambTimer = window.setInterval(() => this.ambientTick(), 1300);
  }

  setVolumes(master: number, sfx: number, music: number) {
    this.vol = { master, sfx, music };
    this.applyVolumes();
  }
  private applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.master, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(this.vol.sfx, t, 0.05);
    this.musicBus.gain.setTargetAtTime(this.vol.music * 0.75, t, 0.05);
    this.ambBus.gain.setTargetAtTime(this.vol.sfx * 0.55, t, 0.05);
  }

  // ------------------------------------------------------------ primitives
  private tone(type: OscillatorType, f0: number, f1: number, dur: number, gain: number, delay = 0, attack = 0.006, dest?: AudioNode, lp = 0) {
    const c = this.ctx!;
    const t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node: AudioNode = o;
    if (lp) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lp;
      o.connect(f);
      node = f;
    }
    node.connect(g).connect(dest ?? this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private hiss(dur: number, gain: number, type: BiquadFilterType, f0: number, f1: number, q = 1, delay = 0, dest?: AudioNode) {
    const c = this.ctx!;
    const t = c.currentTime + delay;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const f = c.createBiquadFilter(), g = c.createGain();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(dest ?? this.sfxBus);
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur + 0.05);
  }

  play(name: Sfx) {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const now = c.currentTime, gap = THROTTLE[name];
    if (gap && now - (this.last[name] ?? -1) < gap) return;
    this.last[name] = now;
    const r = 0.92 + Math.random() * 0.16;
    switch (name) {
      case 'arrow': this.hiss(0.1, 0.22, 'bandpass', 2600 * r, 800, 2); this.tone('triangle', 620 * r, 240, 0.08, 0.1); break;
      case 'thunk': this.tone('triangle', 240 * r, 110, 0.06, 0.1); this.hiss(0.04, 0.08, 'lowpass', 1500, 500); break;
      case 'cannon': this.tone('sine', 150 * r, 36, 0.5, 0.75); this.hiss(0.32, 0.5, 'lowpass', 2200, 180); this.hiss(0.06, 0.4, 'highpass', 1800, 3000); break;
      case 'explosion': this.hiss(0.65, 0.6, 'lowpass', 1400 * r, 70); this.tone('sine', 95 * r, 28, 0.55, 0.6); this.hiss(0.12, 0.3, 'bandpass', 900, 300, 0.7, 0.03); break;
      case 'frost': this.tone('sine', 1700 * r, 2700, 0.16, 0.09); this.tone('triangle', 2500 * r, 1200, 0.22, 0.05); this.hiss(0.14, 0.08, 'highpass', 5000, 8000); break;
      case 'frostHit': this.hiss(0.2, 0.14, 'highpass', 3500, 7000); this.tone('sine', 2200 * r, 3300, 0.12, 0.06); this.tone('sine', 3100 * r, 2100, 0.18, 0.04, 0.03); break;
      case 'nova': this.hiss(0.8, 0.26, 'highpass', 1500, 6500); this.tone('sine', 520, 1700, 0.55, 0.16); this.tone('sine', 1040, 2600, 0.6, 0.08, 0.05); this.tone('sine', 110, 55, 0.5, 0.3); break;
      case 'magic': this.tone('sawtooth', 280 * r, 880, 0.26, 0.1, 0, 0.01, undefined, 1800); this.tone('sine', 1250 * r, 620, 0.3, 0.1); this.tone('sine', 1870 * r, 940, 0.24, 0.05, 0.04); break;
      case 'magicHit': this.tone('sine', 720 * r, 180, 0.28, 0.2); this.hiss(0.22, 0.14, 'bandpass', 1700, 420, 1.5); this.tone('triangle', 1440, 2100, 0.14, 0.05); break;
      case 'poison': this.tone('sine', 210 * r, 430, 0.11, 0.2); this.tone('sine', 330 * r, 170, 0.14, 0.14, 0.07); break;
      case 'splash': this.hiss(0.32, 0.2, 'bandpass', 800 * r, 260, 1.2); this.tone('sine', 260, 520, 0.08, 0.1, 0.05); this.tone('sine', 380, 700, 0.07, 0.08, 0.13); break;
      case 'lightning': this.hiss(0.24, 0.42, 'highpass', 1700, 4500); this.tone('sawtooth', 1700 * r, 80, 0.2, 0.16); this.hiss(0.14, 0.24, 'bandpass', 800, 3200, 2, 0.05); break;
      case 'death': this.tone('triangle', 250 * r, 85, 0.17, 0.13); this.hiss(0.1, 0.1, 'lowpass', 950, 280); break;
      case 'deathBig': this.tone('sawtooth', 130 * r, 45, 0.5, 0.2, 0, 0.01, undefined, 600); this.hiss(0.4, 0.25, 'lowpass', 700, 120); break;
      case 'coin': this.tone('sine', 1320, 1320, 0.07, 0.07); this.tone('sine', 1976, 1976, 0.14, 0.07, 0.055); break;
      case 'build': this.hiss(0.08, 0.4, 'lowpass', 950, 280); this.tone('triangle', 185, 88, 0.13, 0.32); this.hiss(0.07, 0.3, 'lowpass', 1200, 350, 1, 0.13); this.tone('triangle', 230, 105, 0.12, 0.26, 0.13); this.tone('sine', 660, 990, 0.25, 0.06, 0.2); break;
      case 'upgrade': [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone('sine', f, f, 0.3, 0.11, i * 0.065)); this.hiss(0.5, 0.06, 'highpass', 4000, 9000, 1, 0.1); break;
      case 'sell': [1047, 784, 587].forEach((f, i) => this.tone('sine', f, f, 0.16, 0.1, i * 0.07)); break;
      case 'click': this.tone('sine', 900, 640, 0.055, 0.09); this.hiss(0.02, 0.05, 'highpass', 3000, 5000); break;
      case 'select': this.tone('sine', 660, 880, 0.08, 0.07); break;
      case 'hover': this.tone('sine', 1250, 1250, 0.03, 0.025); break;
      case 'error': this.tone('square', 170, 120, 0.14, 0.05); this.tone('square', 127, 95, 0.16, 0.05, 0.09); break;
      case 'thunder': this.tone('sine', 62 * r, 26, 2.4, 0.4, 0, 0.08); this.hiss(2.8, 0.3, 'lowpass', 420, 60); this.hiss(1.6, 0.16, 'lowpass', 260, 70, 1, 0.7); break;
      case 'whoosh': this.hiss(0.9, 0.2, 'bandpass', 300, 2400, 0.8); break;
      case 'horn':
        this.tone('sawtooth', 147, 147, 0.9, 0.2, 0, 0.18, undefined, 700);
        this.tone('sawtooth', 147.8, 147.8, 0.9, 0.12, 0, 0.18, undefined, 600);
        this.tone('sawtooth', 220, 220, 1.5, 0.22, 0.7, 0.2, undefined, 850);
        this.tone('sawtooth', 110, 110, 1.5, 0.14, 0.7, 0.2, undefined, 500);
        break;
      case 'castleHit': this.tone('sine', 85, 28, 0.7, 0.8); this.hiss(0.55, 0.5, 'lowpass', 650, 90); this.hiss(0.3, 0.2, 'bandpass', 1200, 300, 1, 0.1); break;
      case 'roar': this.tone('sawtooth', 120, 62, 1.1, 0.3, 0, 0.12, undefined, 520); this.tone('sawtooth', 87, 48, 1.2, 0.26, 0.05, 0.14, undefined, 400); this.hiss(1.0, 0.22, 'bandpass', 500, 180, 1.4); break;
      case 'stomp': this.tone('sine', 70, 24, 0.9, 0.9); this.hiss(0.7, 0.55, 'lowpass', 500, 60); break;
      case 'summon': this.tone('sawtooth', 110, 440, 0.6, 0.1, 0, 0.05, undefined, 1400); this.hiss(0.6, 0.12, 'bandpass', 400, 2600, 2); break;
      case 'waveClear': [587, 740, 880, 1175].forEach((f, i) => this.tone('triangle', f, f, 0.5, 0.11, i * 0.1, 0.01)); break;
      case 'victory':
        [[587, 0], [587, 0.18], [587, 0.36], [784, 0.54], [698, 0.95], [784, 1.15], [880, 1.35], [1175, 1.75]].forEach(([f, d]) => {
          this.tone('sawtooth', f, f, d > 1.6 ? 1.8 : 0.4, 0.13, d, 0.02, undefined, 2400);
          this.tone('triangle', f / 2, f / 2, d > 1.6 ? 1.8 : 0.4, 0.12, d, 0.02);
        });
        break;
      case 'defeat':
        [[294, 0], [277, 0.5], [262, 1.0], [220, 1.5], [147, 2.2]].forEach(([f, d]) => {
          this.tone('sawtooth', f, f, d > 2 ? 2.6 : 0.7, 0.14, d, 0.06, undefined, 700);
          this.tone('sine', f / 2, f / 2, d > 2 ? 2.6 : 0.7, 0.2, d, 0.06);
        });
        break;
    }
  }

  // ----------------------------------------------------------------- music
  setMusic(mode: MusicMode) {
    if (mode === this.mode) return;
    const was = this.mode;
    this.mode = mode;
    if (this.ctx && (was === 'off' || this.nextT < this.ctx.currentTime)) {
      this.nextT = this.ctx.currentTime + 0.15;
      this.step = 0;
    }
  }

  private note(type: OscillatorType, n: number, t: number, dur: number, gain: number, attack: number, lp: number, wet = 0.5, detune = 0) {
    const c = this.ctx!;
    const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
    o.type = type;
    o.frequency.value = midi(n);
    o.detune.value = detune;
    f.type = 'lowpass';
    f.frequency.value = lp;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g);
    g.connect(this.musicBus);
    if (wet > 0) {
      const w = c.createGain();
      w.gain.value = wet;
      g.connect(w).connect(this.reverb);
    }
    o.start(t);
    o.stop(t + dur + 0.1);
  }

  private drum(t: number, f: number, gain: number, dur = 0.3) {
    const c = this.ctx!;
    const o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.4, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.musicBus);
    const w = c.createGain();
    w.gain.value = 0.25;
    g.connect(w).connect(this.reverb);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private schedule() {
    const c = this.ctx;
    if (!c || c.state !== 'running' || this.mode === 'off') return;
    const mode = this.mode;
    const bpm = mode === 'boss' ? 112 : mode === 'battle' ? 100 : mode === 'menu' ? 72 : 78;
    const eighth = 30 / bpm;
    if (this.nextT < c.currentTime - 0.5) this.nextT = c.currentTime + 0.05;
    while (this.nextT < c.currentTime + 0.35) {
      const t = this.nextT, s = this.step;
      const bar = Math.floor(s / 8) % 8, beat = s % 8;
      const ch = CHORDS[bar];
      const tr = mode === 'boss' ? -2 : 0;
      const fight = mode === 'battle' || mode === 'boss';
      if (beat === 0) {
        const len = eighth * 8.4;
        for (let i = 1; i < ch.length; i++) {
          this.note('sawtooth', ch[i] + tr, t, len, 0.028, 0.9, fight ? 900 : 650, 0.7, i % 2 ? 7 : -7);
          this.note('triangle', ch[i] + tr + 12, t, len, 0.016, 1.2, 1200, 0.8);
        }
        this.note('triangle', ch[0] + tr - 12, t, len, 0.11, 0.08, 300, 0.2);
        this.note('sine', ch[0] + tr, t, len, 0.07, 0.08, 400, 0.2);
      }
      // harp arpeggio
      if (!fight ? Math.random() < 0.82 : beat % 2 === 0 || Math.random() < 0.5) {
        const n = ch[ARP[(beat + bar) % 8]] + 12 + tr + (beat === 6 && Math.random() < 0.4 ? 12 : 0);
        this.note('triangle', n, t, 1.3, fight ? 0.045 : 0.06, 0.004, 2600, 0.9);
        this.note('sine', n + 12, t, 0.6, 0.012, 0.004, 4000, 0.9);
      }
      // flute melody on the second half of the cycle (and throughout the menu)
      const ms = s % 64;
      if (mode === 'menu' || mode === 'calm' ? Math.floor(s / 64) % 2 === 1 || mode === 'menu' : true) {
        for (const [st, n, l] of MELODY) {
          if (st === ms) {
            const d = l * eighth * 1.05;
            if (fight) {
              this.note('sawtooth', n + tr - 12, t, d, 0.045, 0.05, 1500, 0.6, 5);
              this.note('sawtooth', n + tr - 12, t, d, 0.04, 0.05, 1500, 0.6, -6);
            } else {
              this.note('sine', n, t, d, 0.075, 0.07, 3000, 1.0);
              this.note('triangle', n, t, d, 0.022, 0.09, 2200, 1.0, 4);
            }
          }
        }
      }
      if (fight) {
        if (beat === 0 || beat === 3 || beat === 6) this.drum(t, mode === 'boss' ? 82 : 92, 0.34);
        if (beat === 4) {
          this.drum(t, 150, 0.2, 0.18);
          this.hissAt(t, 0.12, 0.07);
        }
        if (mode === 'boss' && beat % 2 === 1) this.drum(t, 120, 0.1, 0.12);
        // string ostinato
        this.note('sawtooth', ch[0] + tr + (beat % 4 === 2 ? 7 : 0), t, eighth * 0.8, 0.035, 0.01, 1100, 0.3);
      }
      this.nextT += eighth;
      this.step++;
    }
  }

  private hissAt(t: number, dur: number, gain: number) {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'highpass';
    f.frequency.value = 2500;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.musicBus);
    s.start(t);
    s.stop(t + dur + 0.02);
  }

  // --------------------------------------------------------------- ambience
  setAmbient(kind: Ambient) {
    this.ambient = kind;
    if (this.ambFilter && this.ctx) {
      this.ambFilter.frequency.setTargetAtTime(kind === 'rain' ? 1500 : kind === 'snow' ? 700 : kind === 'embers' ? 220 : 520, this.ctx.currentTime, 0.5);
      this.ambGain!.gain.setTargetAtTime(kind === 'snow' ? 0.34 : kind === 'embers' ? 0.4 : 0.28, this.ctx.currentTime, 0.5);
    }
  }
  private startAmbient() {
    const c = this.ctx!;
    const s = (this.ambSrc = c.createBufferSource());
    s.buffer = this.noise;
    s.loop = true;
    const f = (this.ambFilter = c.createBiquadFilter());
    f.type = 'lowpass';
    f.frequency.value = 420;
    const g = (this.ambGain = c.createGain());
    g.gain.value = 0.2;
    const lfo = c.createOscillator(), lg = c.createGain();
    lfo.frequency.value = 0.13;
    lg.gain.value = 140;
    lfo.connect(lg).connect(f.frequency);
    s.connect(f).connect(g).connect(this.ambBus);
    s.start();
    lfo.start();
    this.setAmbient(this.ambient);
  }
  private ambientTick() {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    if (this.ambient === 'jungle' && Math.random() < 0.6) {
      // birdsong and insects
      const base = 2200 + Math.random() * 2000, n = 2 + Math.floor(Math.random() * 5);
      for (let i = 0; i < n; i++) this.tone('sine', base * (1 + Math.random() * 0.15), base * (0.82 + Math.random() * 0.4), 0.09, 0.035, i * 0.13 + Math.random() * 0.03, 0.01, this.ambBus);
      if (Math.random() < 0.4) this.hiss(1.2, 0.02, 'bandpass', 6200, 6400, 12, 0.3, this.ambBus);
    } else if (this.ambient === 'motes' && Math.random() < 0.3) {
      // dry desert gust with a hiss of blown sand
      this.hiss(2.6, 0.09, 'bandpass', 380, 900, 2.5, 0, this.ambBus);
      this.hiss(1.4, 0.03, 'highpass', 5000, 7000, 1, 0.6, this.ambBus);
    } else if (this.ambient === 'embers' && Math.random() < 0.7) {
      for (let i = 0; i < 3; i++) this.hiss(0.05, 0.12, 'bandpass', 1800 + Math.random() * 2500, 900, 3, Math.random() * 1.1, this.ambBus);
      if (Math.random() < 0.25) this.tone('sine', 55, 38, 1.6, 0.25, 0, 0.5, this.ambBus);
    } else if (this.ambient === 'rain') {
      this.hiss(1.7, 0.05, 'highpass', 3600, 4200, 0.6, 0, this.ambBus);
    } else if (this.ambient === 'snow' && Math.random() < 0.3) {
      this.hiss(2.2, 0.1, 'bandpass', 500, 1100, 3, 0, this.ambBus);
    }
  }
}
