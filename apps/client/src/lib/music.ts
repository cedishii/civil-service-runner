// Built-in soundtrack, rebuilt for clarity: clean synthesis (no saturation), a 64-bar song form per
// track (intro, A, B, breakdown, build, drop) with 16-bar melodies (A A' B C) so nothing loops every
// few seconds, and five intensity layers that follow the run. Everything is synthesised (original
// music, no samples, no licensing questions).

export interface MusicPlayer {
  start(): void;
  stop(fade: number): void;
  /** 0 (intro / countdown) .. 4 (full intensity). */
  setLevel?(level: number): void;
}

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
const LEVELS = 5;

/** The 64-bar song form shared by the gameplay tracks. */
type Part = "intro" | "a" | "b" | "break" | "build" | "drop";
function partOf(bar: number): Part {
  const b = bar % 64;
  if (b < 8) return "intro";
  if (b < 24) return "a";
  if (b < 40) return "b";
  if (b < 48) return "break";
  if (b < 52) return "build";
  return "drop";
}

/** Shared look-ahead sequencer, voices, reverb and layer mixing. */
abstract class Score implements MusicPlayer {
  protected step = 0;
  private nextTime = 0;
  private timer = 0;
  protected noise: AudioBuffer;
  protected layers: GainNode[] = [];
  /** Per-layer "pumped" inputs, ducked on each kick. */
  protected pumped: GainNode[] = [];
  protected verb: GainNode;
  protected level = 0;
  private target = 0;
  protected abstract bpm: number;

  constructor(protected ctx: AudioContext, protected out: GainNode, reverb = 0.22) {
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const mix = ctx.createGain();
    // gentle tone shaping: tame the lowest rumble and harsh top, no distortion anywhere
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 32;
    const shelf = ctx.createBiquadFilter();
    shelf.type = "highshelf";
    shelf.frequency.value = 9000;
    shelf.gain.value = -3;
    mix.connect(hp).connect(shelf).connect(out);
    const conv = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 1.8);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const ch = ir.getChannelData(c);
      for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6) * (i < 400 ? i / 400 : 1);
    }
    conv.buffer = ir;
    const verbTone = ctx.createBiquadFilter();
    verbTone.type = "lowpass";
    verbTone.frequency.value = 5000;
    this.verb = ctx.createGain();
    this.verb.gain.value = reverb;
    this.verb.connect(conv).connect(verbTone).connect(mix);
    for (let i = 0; i < LEVELS; i++) {
      const g = ctx.createGain();
      g.gain.value = i === 0 ? 1 : 0;
      g.connect(mix);
      this.layers.push(g);
      const p = ctx.createGain();
      p.connect(g);
      this.pumped.push(p);
    }
  }

  setLevel(level: number) {
    this.target = Math.max(0, Math.min(LEVELS - 1, Math.round(level)));
  }

  start() {
    this.nextTime = this.ctx.currentTime + 0.06;
    this.timer = window.setInterval(() => this.scheduleUntil(this.ctx.currentTime + 0.15), 25);
  }

  /** Schedules every note up to time t (also used to render previews offline). */
  scheduleUntil(t: number) {
    const spb = 60 / this.bpm / 4;
    while (this.nextTime < t) {
      if (this.step % 16 === 0) this.onBar(this.nextTime, spb * 16);
      this.schedule(this.step, this.nextTime, spb);
      this.nextTime += spb;
      this.step++;
    }
  }

  stop(fade: number) {
    const t = this.ctx.currentTime;
    this.out.gain.setTargetAtTime(0, t, fade / 4);
    setTimeout(() => window.clearInterval(this.timer), fade * 1000 + 200);
  }

  private onBar(t: number, barLen: number) {
    if (this.target === this.level) return;
    const up = this.target > this.level;
    const next = this.level + (up ? 1 : -1);
    const layer = up ? this.layers[next]! : this.layers[this.level]!;
    layer.gain.cancelScheduledValues(t);
    layer.gain.setValueAtTime(up ? 0.0001 : layer.gain.value, t);
    layer.gain.linearRampToValueAtTime(up ? 1 : 0.0001, t + barLen * (up ? 1 : 1.5));
    this.fadingOut = up ? -1 : this.level;
    this.fadeEnds = t + barLen * 1.5;
    this.level = next;
    if (up) this.onLift(t, next);
  }
  private fadingOut = -1;
  private fadeEnds = 0;
  protected on(layer: number, t: number): boolean {
    return layer <= this.level || (layer === this.fadingOut && t < this.fadeEnds);
  }
  protected onLift(_t: number, _level: number) {}
  protected abstract schedule(step: number, t: number, spb: number): void;

  protected pump(t: number, depth = 0.5, len = 0.2) {
    for (const p of this.pumped) {
      p.gain.cancelScheduledValues(t);
      p.gain.setValueAtTime(depth, t);
      p.gain.linearRampToValueAtTime(1, t + len);
    }
  }

  // ---------- clean voices ----------

  private env(t: number, attack: number, hold: number, release: number, vol: number): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.setValueAtTime(vol, t + attack + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
    return g;
  }
  private osc(type: OscillatorType, f: number, t: number, len: number, detune = 0): OscillatorNode {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.detune.value = detune;
    o.start(t);
    o.stop(t + len + 0.05);
    return o;
  }
  /** A bright FM bell/pluck: sine carrier with a decaying modulator (clean, musical). */
  protected bell(dest: AudioNode, t: number, n: number, len: number, vol: number, bright = 2, send = 0.25) {
    const f = midi(n);
    const car = this.osc("sine", f, t, len);
    const mod = this.osc("sine", f * 2, t, len);
    const mg = this.ctx.createGain();
    mg.gain.setValueAtTime(f * bright, t);
    mg.gain.exponentialRampToValueAtTime(f * 0.05, t + len * 0.6);
    mod.connect(mg).connect(car.frequency);
    const g = this.env(t, 0.004, 0, len, vol);
    car.connect(g);
    g.connect(dest);
    if (send) {
      const s = this.ctx.createGain();
      s.gain.value = send;
      g.connect(s).connect(this.verb);
    }
  }
  /** A soft lead: two slightly detuned triangles with gentle vibrato. */
  protected lead(dest: AudioNode, t: number, n: number, len: number, vol: number) {
    const f = midi(n);
    const lfo = this.osc("sine", 5.5, t, len);
    const lg = this.ctx.createGain();
    lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(f * 0.006, t + Math.min(0.3, len * 0.6));
    lfo.connect(lg);
    const g = this.env(t, 0.012, len * 0.55, len * 0.45, vol);
    for (const d of [-6, 6]) {
      const o = this.osc("triangle", f, t, len, d);
      lg.connect(o.frequency);
      o.connect(g);
    }
    const sq = this.osc("square", f, t, len);
    const sqf = this.ctx.createBiquadFilter();
    sqf.type = "lowpass";
    sqf.frequency.value = 2400;
    const sqg = this.ctx.createGain();
    sqg.gain.value = 0.18;
    sq.connect(sqf).connect(sqg).connect(g);
    g.connect(dest);
    const s = this.ctx.createGain();
    s.gain.value = 0.2;
    g.connect(s).connect(this.verb);
  }
  /** Clean bass: a sine sub with a soft filtered square for definition (never a buzzy low saw). */
  protected bass(dest: AudioNode, t: number, n: number, len: number, vol: number) {
    const f = midi(n);
    const sub = this.osc("sine", f, t, len);
    const g = this.env(t, 0.005, len * 0.5, len * 0.5, vol);
    sub.connect(g);
    const sq = this.osc("square", f * 2, t, len);
    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(1100, t);
    lp.frequency.exponentialRampToValueAtTime(380, t + len);
    const sg = this.ctx.createGain();
    sg.gain.value = 0.16;
    sq.connect(lp).connect(sg).connect(g);
    g.connect(dest);
  }
  protected pad(dest: AudioNode, t: number, notes: number[], len: number, vol: number, cutoff = 1500) {
    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = cutoff;
    const g = this.env(t, Math.min(0.6, len * 0.25), len * 0.5, len * 0.25, vol / notes.length);
    lp.connect(g);
    g.connect(dest);
    const s = this.ctx.createGain();
    s.gain.value = 0.35;
    g.connect(s).connect(this.verb);
    for (const n of notes) for (const d of [-8, 8]) this.osc("sawtooth", midi(n), t, len, d).connect(lp);
  }
  /** Strings: a warm bowed tone (filtered saws in the mid register) for ostinatos. */
  protected strings(dest: AudioNode, t: number, n: number, len: number, vol: number) {
    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 2200;
    const g = this.env(t, 0.008, len * 0.4, len * 0.6, vol);
    for (const d of [-5, 5]) this.osc("sawtooth", midi(n), t, len, d).connect(lp);
    lp.connect(g);
    g.connect(dest);
  }
  /** Horns: rounded, in the mid register, with a soft swell (no low brap). */
  protected horns(dest: AudioNode, t: number, notes: number[], len: number, vol: number) {
    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(700, t);
    lp.frequency.linearRampToValueAtTime(2000, t + 0.12);
    lp.frequency.linearRampToValueAtTime(1200, t + len);
    const g = this.env(t, 0.06, len * 0.5, len * 0.4, vol / notes.length);
    lp.connect(g);
    g.connect(dest);
    const s = this.ctx.createGain();
    s.gain.value = 0.4;
    g.connect(s).connect(this.verb);
    for (const n of notes) for (const d of [-7, 7]) this.osc("sawtooth", midi(n), t, len, d).connect(lp);
  }
  private noiseBurst(dest: AudioNode, t: number, len: number, freq: number, q: number, type: BiquadFilterType, vol: number) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(f).connect(g).connect(dest);
    src.start(t, Math.random() * 0.5);
    src.stop(t + len + 0.02);
  }
  protected kick(dest: AudioNode, t: number, vol: number) {
    const o = this.osc("sine", 120, t, 0.32);
    o.frequency.setValueAtTime(130, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.08);
    const g = this.env(t, 0.002, 0.03, 0.26, vol);
    o.connect(g).connect(dest);
    this.noiseBurst(dest, t, 0.01, 4000, 1, "bandpass", vol * 0.25);
  }
  protected snare(dest: AudioNode, t: number, vol: number) {
    this.noiseBurst(dest, t, 0.14, 2200, 0.8, "bandpass", vol);
    const o = this.osc("triangle", 190, t, 0.1);
    o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
    o.connect(this.env(t, 0.001, 0.01, 0.08, vol * 0.45)).connect(dest);
    this.noiseBurst(this.verb, t, 0.1, 2500, 1, "bandpass", vol * 0.3);
  }
  protected clap(dest: AudioNode, t: number, vol: number) {
    for (const d of [0, 0.01, 0.02]) this.noiseBurst(dest, t + d, 0.09, 1600, 1.6, "bandpass", vol * 0.6);
    this.noiseBurst(this.verb, t, 0.12, 1600, 1.4, "bandpass", vol * 0.35);
  }
  protected hat(dest: AudioNode, t: number, vol: number, open = false) {
    this.noiseBurst(dest, t, open ? 0.2 : 0.035, 9500, 0.7, "highpass", vol);
  }
  protected shaker(dest: AudioNode, t: number, vol: number) {
    this.noiseBurst(dest, t, 0.06, 6500, 1.2, "bandpass", vol);
  }
  /** A deep cinematic drum: clean body, a skin snap and some room. */
  protected taiko(dest: AudioNode, t: number, vol: number) {
    const o = this.osc("sine", 90, t, 0.7);
    o.frequency.setValueAtTime(95, t);
    o.frequency.exponentialRampToValueAtTime(52, t + 0.18);
    o.connect(this.env(t, 0.002, 0.04, 0.55, vol)).connect(dest);
    this.noiseBurst(dest, t, 0.05, 1400, 0.9, "bandpass", vol * 0.35);
    this.noiseBurst(this.verb, t, 0.18, 700, 0.8, "lowpass", vol * 0.35);
  }
  protected tom(dest: AudioNode, t: number, f: number, vol: number) {
    const o = this.osc("sine", f, t, 0.35);
    o.frequency.setValueAtTime(f * 1.4, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
    o.connect(this.env(t, 0.002, 0.02, 0.3, vol)).connect(dest);
    this.noiseBurst(dest, t, 0.03, 2000, 1, "bandpass", vol * 0.2);
  }
  protected riser(dest: AudioNode, t: number, len: number, vol: number) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 2;
    f.frequency.setValueAtTime(400, t);
    f.frequency.exponentialRampToValueAtTime(6000, t + len);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + len);
    g.gain.linearRampToValueAtTime(0, t + len + 0.05);
    src.connect(f).connect(g).connect(dest);
    src.start(t);
    src.stop(t + len + 0.1);
  }
  protected cymbal(dest: AudioNode, t: number, vol: number) {
    this.noiseBurst(dest, t, 1.2, 7000, 0.6, "highpass", vol);
    this.noiseBurst(this.verb, t, 0.8, 6000, 0.6, "highpass", vol * 0.5);
  }
  /**
   * A short group shout ("Hah!"): breath and a vowel-coloured noise burst with a low body, like a
   * team of warriors calling together. Percussive, never a sustained buzz.
   */
  protected shout(dest: AudioNode, t: number, root: number, vol: number) {
    this.noiseBurst(dest, t, 0.16, 820, 3, "bandpass", vol);
    this.noiseBurst(dest, t, 0.12, 1250, 4, "bandpass", vol * 0.6);
    for (const off of [0, -12]) {
      const o = this.osc("triangle", midi(root + off), t, 0.2);
      o.frequency.setValueAtTime(midi(root + off) * 1.04, t);
      o.frequency.exponentialRampToValueAtTime(midi(root + off) * 0.97, t + 0.18);
      o.connect(this.env(t, 0.006, 0.04, 0.14, vol * 0.35)).connect(dest);
    }
    this.noiseBurst(this.verb, t, 0.2, 900, 2, "bandpass", vol * 0.5);
  }
  /** A soft "ooh" choir pad (triangle stacks through a vowel filter), for the biggest moments. */
  protected choir(dest: AudioNode, t: number, notes: number[], len: number, vol: number) {
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 700;
    bp.Q.value = 0.8;
    const g = this.env(t, len * 0.3, len * 0.4, len * 0.3, vol / notes.length);
    bp.connect(g);
    g.connect(dest);
    const s = this.ctx.createGain();
    s.gain.value = 0.6;
    g.connect(s).connect(this.verb);
    for (const n of notes) for (const d of [-9, 0, 9]) this.osc("triangle", midi(n), t, len, d).connect(bp);
  }
}

// ---------- Relic Pursuit (Ruins Run): cinematic adventure, 120 BPM, D minor ----------

const T_PROG: Record<Part, number[][]> = {
  intro: [[50, 57, 62], [50, 57, 62], [46, 53, 58], [48, 55, 60]],
  a: [[50, 53, 57], [46, 50, 53], [48, 52, 55], [45, 49, 52]],
  b: [[46, 50, 53], [48, 52, 55], [50, 53, 57], [52, 55, 59]],
  break: [[50, 57, 62], [46, 53, 58], [43, 50, 55], [45, 52, 57]],
  build: [[45, 49, 52], [45, 49, 52], [46, 50, 53], [45, 49, 52]],
  drop: [[50, 53, 57], [46, 50, 53], [43, 47, 50], [45, 49, 52]],
};
// a 16-bar heroic theme: phrase A, an answering A', a rising B, and a resolving C
const T_THEME: number[][] = [
  [74, 0, 0, 77, 76, 0, 74, 0, 72, 0, 74, 0, 69, 0, 0, 0],
  [74, 0, 0, 77, 79, 0, 77, 0, 76, 0, 74, 0, 76, 0, 0, 0],
  [77, 0, 79, 0, 81, 0, 0, 82, 81, 0, 79, 0, 77, 0, 79, 0],
  [81, 0, 0, 79, 77, 0, 76, 0, 74, 0, 73, 0, 74, 0, 0, 0],
];

export class TempleScore extends Score {
  protected bpm = 120;
  constructor(ctx: AudioContext, out: GainNode) {
    super(ctx, out, 0.3);
  }
  protected override onLift(t: number, level: number) {
    this.taiko(this.layers[level]!, t, 0.7);
    this.cymbal(this.layers[level]!, t, 0.06);
  }
  protected schedule(step: number, t: number, spb: number) {
    const L = this.layers;
    const s = step % 16;
    const bar = Math.floor(step / 16);
    const part = partOf(bar);
    const chord = T_PROG[part][bar % 4]!;
    const root = chord[0]!;
    const phrase = T_THEME[Math.floor(bar / 4) % 4]!;
    const quiet = part === "break" || part === "intro";

    // L0: the jungle at night — low pad, a heartbeat drum, a lonely bell line
    if (this.on(0, t)) {
      if (s === 0) this.pad(L[0]!, t, [root - 12, chord[1]!, chord[2]!], spb * 16, 0.07, 1100);
      if (s === 0 || s === 6) this.taiko(L[0]!, t, s === 0 ? 0.42 : 0.24);
      if (quiet && phrase[s]) this.bell(L[0]!, t, phrase[s]!, spb * 4, 0.06, 1.5, 0.4);
    }
    // L1: the chase begins — tom patterns that change each section, shaker, clean bass, plucked ostinato
    if (this.on(1, t) && part !== "intro") {
      const toms = part === "b" ? [0, 3, 6, 10, 12, 14] : part === "drop" ? [0, 2, 4, 6, 8, 10, 11, 13, 14, 15] : [0, 6, 10, 12];
      if (toms.includes(s)) this.tom(L[1]!, t, s % 4 === 0 ? 92 : 135, s % 4 === 0 ? 0.42 : 0.28);
      if (s === 0 || s === 8) this.taiko(L[1]!, t, 0.55);
      if (s % 2 === 1) this.shaker(L[1]!, t, 0.045);
      if (s === 0 || s === 3 || s === 8 || s === 11 || (part === "drop" && s === 14)) this.bass(L[1]!, t, root - 12, spb * 2.6, 0.32);
      if (part !== "break") this.bell(L[1]!, t, chord[s % 3]! + 12, spb * 1.5, 0.035, 1.2, 0.1);
    }
    // L2: strings drive forward; the theme enters on a soft lead
    if (this.on(2, t) && !quiet) {
      const pat = [0, 1, 2, 1, 0, 2, 1, 2];
      this.strings(L[2]!, t, chord[pat[s % 8]!]! + 12, spb * 0.95, 0.03);
      if (phrase[s]) this.lead(L[2]!, t, phrase[s]!, spb * 3.2, 0.055);
      if (s === 4 || s === 12) this.snare(L[2]!, t, 0.18);
    }
    // L3: the warriors — group shouts answer the drums, horns swell on the chord changes
    if (this.on(3, t) && !quiet) {
      if (s === 0 && bar % 2 === 0) this.horns(L[3]!, t, [chord[0]! + 12, chord[1]! + 12, chord[2]! + 12], spb * 14, 0.11);
      if (part === "b" || part === "drop") {
        if (s === 6 || s === 14) this.shout(L[3]!, t, root, 0.22);
      } else if (s === 14 && bar % 2 === 1) this.shout(L[3]!, t, root, 0.2);
      if (bar % 4 === 3 && s >= 12) this.taiko(L[3]!, t, 0.25 + (s - 12) * 0.08);
    }
    // L4: full adventure — choir, theme doubled an octave up, rolls into each section
    if (this.on(4, t)) {
      if (s === 0 && !quiet) this.choir(L[4]!, t, [chord[0]! + 12, chord[1]! + 12, chord[2]! + 12], spb * 16, 0.07);
      if (phrase[s] && !quiet) this.bell(L[4]!, t, phrase[s]! + 12, spb * 2, 0.03, 2.5, 0.3);
      if (part === "build") {
        if (s % 2 === 0) this.snare(L[4]!, t, 0.08 + (bar % 4) * 0.03 + s * 0.004);
        if (bar % 4 === 3 && s === 0) this.riser(L[4]!, t, spb * 16, 0.05);
      }
      if (bar % 16 === 0 && s === 0) this.cymbal(L[4]!, t, 0.07);
    }
  }
}

// ---------- Urban Rush (Sky Town Dash): bright electro-pop, 126 BPM ----------

const C_PROG: Record<Part, number[][]> = {
  intro: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]],
  a: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]],
  b: [[53, 57, 60], [55, 59, 62], [52, 55, 59], [57, 60, 64]],
  break: [[53, 57, 60], [48, 52, 55], [50, 53, 57], [52, 55, 59]],
  build: [[53, 57, 60], [55, 59, 62], [53, 57, 60], [55, 59, 62]],
  drop: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]],
};
const C_HOOK: number[][] = [
  [76, 0, 76, 79, 0, 76, 74, 0, 72, 0, 74, 0, 76, 0, 0, 0],
  [76, 0, 76, 79, 0, 81, 79, 0, 76, 0, 79, 0, 74, 0, 0, 0],
  [72, 0, 74, 0, 76, 0, 79, 0, 81, 0, 79, 76, 0, 74, 0, 0],
  [79, 0, 77, 76, 0, 74, 0, 72, 74, 0, 0, 71, 72, 0, 0, 0],
];
const C_VERSE: number[][] = [
  [69, 0, 72, 0, 0, 74, 0, 72, 69, 0, 0, 0, 67, 0, 69, 0],
  [69, 0, 72, 0, 0, 76, 0, 74, 72, 0, 0, 0, 74, 0, 0, 0],
  [65, 0, 69, 0, 0, 72, 0, 69, 67, 0, 0, 0, 64, 0, 67, 0],
  [67, 0, 71, 0, 0, 74, 0, 71, 72, 0, 0, 0, 71, 0, 0, 0],
];

export class CityScore extends Score {
  protected bpm = 126;
  constructor(ctx: AudioContext, out: GainNode) {
    super(ctx, out, 0.2);
  }
  protected override onLift(t: number, level: number) {
    this.cymbal(this.layers[level]!, t, 0.05);
  }
  protected schedule(step: number, t: number, spb: number) {
    const L = this.layers;
    const P = this.pumped;
    const s = step % 16;
    const bar = Math.floor(step / 16);
    const part = partOf(bar);
    const chord = C_PROG[part][bar % 4]!;
    const root = chord[0]!;
    const melody = (part === "b" || part === "drop" ? C_HOOK : C_VERSE)[Math.floor(bar / 4) % 4]!;
    const quiet = part === "break" || part === "intro";

    // L0: warm pad and a plucked arpeggio, filtered while quiet
    if (this.on(0, t)) {
      if (s === 0) this.pad(P[0]!, t, chord, spb * 16, 0.08, quiet ? 1100 : 2000);
      if (s % 2 === 0) this.bell(L[0]!, t, chord[(s / 2) % 3]! + 12, spb * 1.6, quiet ? 0.035 : 0.025, 1.2, 0.2);
      if (this.level === 0 && s % 4 === 0) this.kick(L[0]!, t, 0.35);
    }
    // L1: the groove — four on the floor, claps, hats that change by section, a bouncing bass
    if (this.on(1, t) && part !== "break") {
      if (s % 4 === 0) {
        this.kick(L[1]!, t, 0.7);
        this.pump(t, 0.45, spb * 3);
      }
      if (s === 4 || s === 12) this.clap(L[1]!, t, 0.32);
      if (part === "drop" || part === "b") this.hat(L[1]!, t, s % 4 === 2 ? 0.07 : 0.035, s % 4 === 2);
      else if (s % 4 === 2) this.hat(L[1]!, t, 0.06);
      const bassSteps = part === "drop" ? [0, 3, 6, 8, 10, 14] : [0, 6, 8, 14];
      if (bassSteps.includes(s)) this.bass(P[1]!, t, root - 24 + (s === 10 ? 12 : 0), spb * 1.8, 0.34);
    }
    // L2: the melody (verse in A, the hook in B and the drop)
    if (this.on(2, t) && !quiet) {
      if (melody[s]) this.lead(L[2]!, t, melody[s]!, spb * 1.9, 0.07);
    }
    // L3: lift — chord stabs on the offbeats, a counter-line of bells
    if (this.on(3, t) && !quiet) {
      if (s === 2 || s === 7 || s === 10) for (const n of chord) this.bell(L[3]!, t, n + 12, spb * 1.2, 0.022, 3, 0.15);
      if (s % 8 === 4) this.bell(L[3]!, t, chord[2]! + 24, spb * 3, 0.03, 1, 0.35);
    }
    // L4: full energy — the hook doubled up an octave, builds with snare rolls and risers, crashes
    if (this.on(4, t)) {
      if (melody[s] && !quiet) this.bell(L[4]!, t, melody[s]! + 12, spb * 1.5, 0.03, 2, 0.2);
      if (part === "build") {
        if (s % (bar % 4 === 3 ? 1 : 2) === 0) this.snare(L[4]!, t, 0.06 + (bar % 4) * 0.025);
        if (bar % 4 === 0 && s === 0) this.riser(L[4]!, t, spb * 64, 0.05);
      }
      if ((part === "drop" || part === "b") && bar % 8 === 0 && s === 0) this.cymbal(L[4]!, t, 0.06);
    }
  }
}

// ---------- Adventure ambience (menus): warm, welcoming and memorable, 100 BPM ----------

const M_PROG = [[48, 55, 64, 67], [45, 52, 60, 64], [41, 48, 57, 60], [43, 50, 59, 62], [48, 55, 64, 67], [45, 52, 60, 64], [41, 48, 57, 60], [43, 50, 59, 65]];
const M_THEME: number[][] = [
  [76, 0, 0, 79, 0, 0, 76, 0, 74, 0, 72, 0, 0, 0, 0, 0],
  [72, 0, 0, 74, 0, 0, 76, 0, 79, 0, 0, 0, 0, 0, 0, 0],
  [77, 0, 0, 76, 0, 0, 74, 0, 72, 0, 74, 0, 0, 0, 0, 0],
  [76, 0, 0, 74, 0, 0, 71, 0, 72, 0, 0, 0, 0, 0, 0, 0],
];

export class MenuScore extends Score {
  protected bpm = 100;
  constructor(ctx: AudioContext, out: GainNode) {
    super(ctx, out, 0.3);
  }
  protected schedule(step: number, t: number, spb: number) {
    const out = this.layers[0]!;
    const s = step % 16;
    const bar = Math.floor(step / 16);
    const chord = M_PROG[bar % 8]!;
    const section = Math.floor(bar / 8) % 4; // 32 bars before anything repeats exactly
    if (s === 0) this.pad(out, t, chord.slice(1), spb * 16, 0.08, 1600);
    if (s % 2 === 0) this.bell(out, t, chord[1 + ((s / 2) % 3)]! + 12, spb * 2, 0.03, 1.4, 0.3);
    if (s === 0 || s === 8) this.bass(out, t, chord[0]! - 12, spb * 6, 0.2);
    if (section > 0) {
      if (s % 4 === 0) this.kick(out, t, s === 0 ? 0.32 : 0.2);
      if (s === 4 || s === 12) this.clap(out, t, 0.1);
      if (s % 2 === 1) this.shaker(out, t, 0.03);
    }
    const phrase = M_THEME[(bar + (section === 2 ? 2 : 0)) % 4]!;
    if (phrase[s] && section !== 3) this.lead(out, t, phrase[s]! - (section === 1 ? 0 : 12), spb * 3.5, 0.05);
    if (section === 3 && phrase[s]) this.bell(out, t, phrase[s]!, spb * 4, 0.05, 2, 0.45);
  }
}

/**
 * Drop-in stems for a track: `<name>.mp3` plus optional `<name>-2.mp3` .. `<name>-5.mp3`, all the
 * same length. Stem k plays from intensity level k-1 up.
 */
export class StemPlayer implements MusicPlayer {
  private srcs: AudioBufferSourceNode[] = [];
  private gains: GainNode[] = [];
  constructor(private ctx: AudioContext, private out: GainNode, private bufs: AudioBuffer[]) {}
  start() {
    const t = this.ctx.currentTime + 0.05;
    this.bufs.forEach((b, i) => {
      const s = this.ctx.createBufferSource();
      s.buffer = b;
      s.loop = true;
      const g = this.ctx.createGain();
      g.gain.value = i === 0 ? 1 : 0;
      s.connect(g).connect(this.out);
      s.start(t);
      this.srcs.push(s);
      this.gains.push(g);
    });
  }
  setLevel(level: number) {
    const t = this.ctx.currentTime;
    this.gains.forEach((g, i) => g.gain.setTargetAtTime(i === 0 || i <= level ? 1 : 0, t, 0.6));
  }
  stop(fade: number) {
    const t = this.ctx.currentTime;
    this.out.gain.setTargetAtTime(0, t, fade / 4);
    for (const s of this.srcs) s.stop(t + fade + 0.2);
  }
}
