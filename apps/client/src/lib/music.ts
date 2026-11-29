// Built-in layered soundtrack. Each mode's score has five intensity levels; layers enter on bar
// lines with short fades, so the music builds with the run. This is an action game: the scores are
// driving and loud from the first second of the run (saturation, sub-bass, hall reverb on chants),
// and the mix is levelled by a compressor and limiter on the music bus rather than by raw volume.
// Everything is synthesised (original music, no samples, no licensing questions).

export interface MusicPlayer {
  start(): void;
  stop(fade: number): void;
  /** 0 (intro / countdown) .. 4 (full intensity). */
  setLevel?(level: number): void;
}

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
const LEVELS = 5;

type Vowel = "a" | "o" | "e" | "u";
const FORMANTS: Record<Vowel, [number, number, number]> = { a: [780, 1150, 2800], o: [470, 820, 2800], e: [420, 1750, 2600], u: [350, 700, 2500] };

function softClip(amount: number): Float32Array<ArrayBuffer> {
  const n = 2048;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * amount) / Math.tanh(amount);
  }
  return curve;
}

/** Shared look-ahead sequencer, voices, saturation, reverb and layer mixing. */
abstract class Score implements MusicPlayer {
  protected step = 0;
  private nextTime = 0;
  private timer = 0;
  protected noise: AudioBuffer;
  protected layers: GainNode[] = [];
  /** Per-layer "pumped" inputs: ducked on every kick for a driving, breathing feel. */
  protected pumped: GainNode[] = [];
  protected verb: GainNode;
  protected level = 0;
  private target = 0;
  protected abstract bpm: number;

  constructor(protected ctx: AudioContext, protected out: GainNode, drive = 1.6) {
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // mix -> gentle saturation (adds harmonics and weight) -> out
    const mix = ctx.createGain();
    const shaper = ctx.createWaveShaper();
    shaper.curve = softClip(drive);
    shaper.oversample = "2x";
    mix.connect(shaper).connect(out);
    // a big hall for chants, choir and brass
    const conv = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 2.4);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const ch = ir.getChannelData(c);
      for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    conv.buffer = ir;
    this.verb = ctx.createGain();
    this.verb.gain.value = 0.35;
    this.verb.connect(conv).connect(mix);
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
    const spb = 60 / this.bpm / 4; // 16th notes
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

  /** Level changes land on bar lines; a new layer fades in over one bar (fast enough to feel the lift). */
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
  /** Called when the music steps up a level (for impacts on the downbeat). */
  protected onLift(_t: number, _level: number) {}

  protected abstract schedule(step: number, t: number, spb: number): void;

  /** Duck the pumped parts of all layers on a kick. */
  protected pump(t: number, depth = 0.4, len = 0.2) {
    for (const p of this.pumped) {
      p.gain.cancelScheduledValues(t);
      p.gain.setValueAtTime(depth, t);
      p.gain.linearRampToValueAtTime(1, t + len);
    }
  }

  // ---------- voices ----------

  protected tone(dest: AudioNode, t: number, f: number, len: number, type: OscillatorType, vol: number, attack = 0.005, cutoff = 4000, detune = 0) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.detune.value = detune;
    const filt = this.ctx.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.value = cutoff;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(filt).connect(g).connect(dest);
    o.start(t);
    o.stop(t + len + 0.05);
  }
  /** A deep sine sub under the bass line: felt more than heard. */
  protected sub(dest: AudioNode, t: number, n: number, len: number, vol: number) {
    const o = this.ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = midi(n);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.setValueAtTime(vol, t + len * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + len + 0.05);
  }
  protected noiseHit(dest: AudioNode, t: number, len: number, freq: number, vol: number, type: BiquadFilterType, q = 1) {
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
  /** A punchy kick: body sweep plus a click so it cuts through on phone speakers. */
  protected kick(dest: AudioNode, t: number, vol: number, low = 48) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.frequency.setValueAtTime(170, t);
    o.frequency.exponentialRampToValueAtTime(low, t + 0.09);
    g.gain.setValueAtTime(vol, t);
    g.gain.setValueAtTime(vol, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + 0.4);
    this.noiseHit(dest, t, 0.012, 3500, vol * 0.35, "bandpass", 1.2);
  }
  protected tom(dest: AudioNode, t: number, f: number, vol: number) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.frequency.setValueAtTime(f * 1.7, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.07);
    g.gain.setValueAtTime(vol * 0.8, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + 0.45);
    this.noiseHit(dest, t, 0.05, 1200, vol * 0.25, "bandpass", 0.8);
  }
  /** A huge war drum: long body, skin slap and a room tail. */
  protected taiko(dest: AudioNode, t: number, vol: number) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.22);
    g.gain.setValueAtTime(vol, t);
    g.gain.setValueAtTime(vol * 0.9, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + 1.05);
    this.noiseHit(dest, t, 0.16, 320, vol * 0.6, "lowpass");
    this.noiseHit(dest, t, 0.035, 2200, vol * 0.4, "bandpass", 0.9);
    this.noiseHit(this.verb, t, 0.2, 500, vol * 0.4, "lowpass");
  }
  protected snare(dest: AudioNode, t: number, vol: number) {
    this.noiseHit(dest, t, 0.17, 1800, vol, "highpass");
    this.tone(dest, t, 200, 0.1, "triangle", vol * 0.5, 0.001, 2000);
  }
  protected clap(dest: AudioNode, t: number, vol: number) {
    for (const d of [0, 0.011, 0.023]) this.noiseHit(dest, t + d, 0.1, 1500, vol * 0.65, "bandpass", 1.4);
    this.noiseHit(this.verb, t, 0.12, 1500, vol * 0.3, "bandpass");
  }
  protected hat(dest: AudioNode, t: number, vol: number, open = false) {
    this.noiseHit(dest, t, open ? 0.24 : 0.045, 8000, vol, "highpass");
  }
  protected shaker(dest: AudioNode, t: number, vol: number) {
    this.noiseHit(dest, t, 0.07, 5200, vol, "bandpass");
  }
  protected swell(dest: AudioNode, t: number, len: number, vol: number) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 1.2;
    f.frequency.setValueAtTime(500, t);
    f.frequency.exponentialRampToValueAtTime(7000, t + len);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + len);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.25);
    src.connect(f).connect(g).connect(dest);
    src.start(t);
    src.stop(t + len + 0.3);
  }
  protected crash(dest: AudioNode, t: number, vol: number) {
    this.noiseHit(dest, t, 1.6, 6000, vol, "highpass");
    this.noiseHit(this.verb, t, 1.2, 5000, vol * 0.5, "highpass");
  }
  protected pad(dest: AudioNode, t: number, notes: number[], len: number, vol: number, cutoff = 900) {
    for (const n of notes) {
      for (const det of [-9, 0, 9]) {
        const o = this.ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = midi(n);
        o.detune.value = det;
        const f = this.ctx.createBiquadFilter();
        f.type = "lowpass";
        f.frequency.value = cutoff;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(vol / 3, t + Math.min(0.4, len * 0.2));
        g.gain.setValueAtTime(vol / 3, t + len * 0.8);
        g.gain.linearRampToValueAtTime(0, t + len);
        o.connect(f).connect(g).connect(dest);
        o.start(t);
        o.stop(t + len + 0.05);
      }
    }
  }
  protected flute(dest: AudioNode, t: number, n: number, len: number, vol: number) {
    const o = this.ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = midi(n);
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 5.4;
    const lg = this.ctx.createGain();
    lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(midi(n) * 0.012, t + len * 0.5);
    lfo.connect(lg).connect(o.frequency);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.05);
    g.gain.setValueAtTime(vol, t + len * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g);
    g.connect(dest);
    g.connect(this.verb);
    o.start(t);
    lfo.start(t);
    o.stop(t + len + 0.05);
    lfo.stop(t + len + 0.05);
  }
  /** Brass: a bright, biting attack that closes down; sent to the hall. */
  protected brass(dest: AudioNode, t: number, notes: number[], len: number, vol: number) {
    for (const n of notes) {
      for (const det of [-7, 7]) {
        const o = this.ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = midi(n);
        o.detune.value = det;
        const f = this.ctx.createBiquadFilter();
        f.type = "lowpass";
        f.frequency.setValueAtTime(500, t);
        f.frequency.linearRampToValueAtTime(3200, t + 0.05);
        f.frequency.exponentialRampToValueAtTime(900, t + len);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(vol / 2, t + 0.025);
        g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        o.connect(f).connect(g);
        g.connect(dest);
        g.connect(this.verb);
        o.start(t);
        o.stop(t + len + 0.05);
      }
    }
  }
  /**
   * Warriors chanting together: eight detuned voices (with a low octave), shaped by vowel formants,
   * a breathy attack and a hall. Short and rhythmic, locked to the drums.
   */
  protected chant(dest: AudioNode, t: number, root: number, vowel: Vowel, len: number, vol: number, breath = true) {
    const voice = this.ctx.createGain();
    voice.gain.setValueAtTime(0, t);
    voice.gain.linearRampToValueAtTime(vol, t + 0.025);
    voice.gain.setValueAtTime(vol, t + len * 0.5);
    voice.gain.exponentialRampToValueAtTime(0.0001, t + len);
    const offsets = [0, 0, -12, -12, 7, -24];
    offsets.forEach((off, i) => {
      const o = this.ctx.createOscillator();
      o.type = "sawtooth";
      const f = midi(root + off);
      o.frequency.setValueAtTime(f * 0.96, t); // a shouted scoop up into the note
      o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
      o.detune.value = (i - 2.5) * 8 + (Math.random() - 0.5) * 10;
      o.connect(voice);
      o.start(t);
      o.stop(t + len + 0.05);
    });
    const [f1, f2, f3] = FORMANTS[vowel];
    const sum = this.ctx.createGain();
    for (const [freq, q, gain] of [[f1, 5, 1], [f2, 8, 0.6], [f3, 12, 0.22]] as const) {
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = freq;
      bp.Q.value = q;
      const g = this.ctx.createGain();
      g.gain.value = gain * 3.2;
      voice.connect(bp).connect(g).connect(sum);
    }
    sum.connect(dest);
    const send = this.ctx.createGain();
    send.gain.value = 0.7;
    sum.connect(send).connect(this.verb);
    if (breath) this.noiseHit(dest, t - 0.015, 0.07, 1600, vol * 0.7, "highpass");
  }
  protected choir(dest: AudioNode, t: number, notes: number[], len: number, vol: number) {
    for (const n of notes) {
      const voice = this.ctx.createGain();
      voice.gain.setValueAtTime(0, t);
      voice.gain.linearRampToValueAtTime(vol, t + len * 0.25);
      voice.gain.setValueAtTime(vol, t + len * 0.75);
      voice.gain.linearRampToValueAtTime(0, t + len);
      for (const det of [-10, 10]) {
        const o = this.ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = midi(n);
        o.detune.value = det;
        o.connect(voice);
        o.start(t);
        o.stop(t + len + 0.05);
      }
      for (const [freq, q, gain] of [[760, 5, 1], [1150, 8, 0.5]] as const) {
        const bp = this.ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = freq;
        bp.Q.value = q;
        const g = this.ctx.createGain();
        g.gain.value = gain * 1.8;
        voice.connect(bp).connect(g);
        g.connect(dest);
        g.connect(this.verb);
      }
    }
  }
}

// ---------- Relic Pursuit (Ruins Run): cinematic tribal war music, 118 BPM, D minor ----------

const TEMPLE_CHORDS = [
  [50, 53, 57], // Dm
  [46, 50, 53], // Bb
  [48, 52, 55], // C
  [45, 49, 52], // A (major: tension back to Dm)
];
const TEMPLE_LINES = [
  [74, 0, 0, 74, 72, 0, 69, 0, 67, 0, 69, 0, 72, 0, 74, 0],
  [77, 0, 76, 0, 74, 0, 72, 74, 0, 0, 69, 0, 72, 0, 0, 0],
  [69, 0, 72, 0, 74, 0, 77, 0, 76, 0, 74, 0, 73, 0, 0, 0],
  [81, 0, 79, 0, 77, 0, 76, 77, 0, 74, 0, 73, 74, 0, 0, 0],
];

export class TempleScore extends Score {
  protected bpm = 118;
  constructor(ctx: AudioContext, out: GainNode) {
    super(ctx, out, 1.8);
  }
  protected override onLift(t: number, level: number) {
    // every step up hits like a door slamming: taiko, crash, a shout from the warriors
    this.taiko(this.layers[level]!, t, 0.9);
    this.crash(this.layers[level]!, t, 0.12);
    if (level >= 2) this.chant(this.layers[level]!, t, 50, "a", 0.5, 0.32);
  }
  protected schedule(step: number, t: number, spb: number) {
    const L = this.layers;
    const inBar = step % 16;
    const bar = Math.floor(step / 16);
    const chord = TEMPLE_CHORDS[Math.floor(bar / 2) % 4]!;
    const chordStart = inBar === 0 && bar % 2 === 0;
    const line = TEMPLE_LINES[Math.floor(bar / 4) % TEMPLE_LINES.length]!;
    const root = chord[0]!;

    // L0 (intro / countdown): heartbeat war drum, low drone, wind and a lone flute
    if (this.on(0, t)) {
      if (chordStart) this.pad(L[0]!, t, [root - 12, root - 5], spb * 32, 0.12, 600);
      if (inBar === 0 || inBar === 3) this.taiko(L[0]!, t, inBar === 0 ? 0.55 : 0.3);
      if (inBar === 0 && bar % 4 === 2) this.noiseHit(L[0]!, t, spb * 14, 600, 0.05, "bandpass", 0.7);
      const n = line[inBar]!;
      if (n && this.level <= 1) this.flute(L[0]!, t, n, spb * 3, 0.12);
    }
    // L1 (the run starts): driving toms, taiko on the downbeats, a deep bass pulse, plucked ostinato
    if (this.on(1, t)) {
      if (inBar === 0 || inBar === 8) this.taiko(L[1]!, t, 0.75);
      if ([2, 6, 10, 14].includes(inBar)) this.tom(L[1]!, t, 95, 0.55);
      if ([3, 7, 11, 15].includes(inBar)) this.tom(L[1]!, t, 140, 0.32);
      if (inBar === 12 || inBar === 13) this.tom(L[1]!, t, 200, 0.3);
      if (inBar % 2 === 1) this.shaker(L[1]!, t, 0.07);
      if (inBar % 2 === 0) this.sub(L[1]!, t, root - 24, spb * 1.8, 0.32);
      if ([0, 3, 6, 8, 11, 14].includes(inBar)) this.tone(L[1]!, t, midi(root - 12), spb * 1.6, "sawtooth", 0.1, 0.004, 500);
      this.tone(L[1]!, t, midi(chord[inBar % 3]! + 12), spb * 1.2, "triangle", 0.06, 0.002, 2600);
    }
    // L2 (~250 m): the chase — string ostinato, frame drums, warriors start shouting, low brass
    if (this.on(2, t)) {
      const pat = [0, 1, 2, 1];
      this.tone(L[2]!, t, midi(chord[pat[inBar % 4]!]! + 12), spb * 0.9, "sawtooth", 0.05, 0.004, 2200);
      this.tone(L[2]!, t, midi(chord[pat[inBar % 4]!]!), spb * 0.9, "sawtooth", 0.04, 0.004, 1400);
      if (inBar === 4 || inBar === 12) this.snare(L[2]!, t, 0.35);
      if (inBar === 0 && bar % 2 === 0) this.chant(L[2]!, t, root, "a", spb * 2, 0.3);
      if (chordStart) this.brass(L[2]!, t, [root - 12, root - 5], spb * 8, 0.16);
    }
    // L3 (~600 m): the warriors — chants answering every drum phrase, brass stabs, taiko fills
    if (this.on(3, t)) {
      if (inBar === 0 || inBar === 8) this.chant(L[3]!, t, root, "a", spb * 1.6, 0.36);
      if (inBar === 4 || inBar === 12) this.chant(L[3]!, t, root - 5, "u", spb * 1.2, 0.26);
      if (bar % 2 === 1 && inBar === 13) this.chant(L[3]!, t, root, "o", spb * 1.6, 0.3, false);
      if (bar % 2 === 1 && inBar === 15) this.chant(L[3]!, t, root + 3, "e", spb * 1.4, 0.36);
      if (inBar === 0 || inBar === 6 || inBar === 10) this.brass(L[3]!, t, chord, spb * 2.5, 0.2);
      if (bar % 2 === 1 && inBar >= 12) this.taiko(L[3]!, t, 0.4 + (inBar - 12) * 0.1);
    }
    // L4 (~1.1 km): full war — choir, horns on the melody, taiko rolls, cymbal swells into each section
    if (this.on(4, t)) {
      if (chordStart) this.choir(L[4]!, t, chord.map((n) => n + 12), spb * 32, 0.09);
      const n = line[inBar]!;
      if (n) this.brass(L[4]!, t, [n - 12], spb * 3, 0.24);
      if (bar % 4 === 3 && inBar >= 8) this.taiko(L[4]!, t, 0.4 + (inBar - 8) * 0.06);
      if (bar % 8 === 7 && inBar === 0) this.swell(L[4]!, t, spb * 16, 0.12);
      if (bar % 8 === 0 && inBar === 0) this.crash(L[4]!, t, 0.14);
      if (inBar % 2 === 0) this.hat(L[4]!, t, 0.05);
    }
  }
}

// ---------- Urban Rush (Sky Town Dash): punchy future-funk / electro, 128 BPM ----------

const VERSE = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // Am F C G
const CHORUS = [[53, 57, 60], [55, 59, 62], [52, 55, 59], [57, 60, 64]]; // F G Em Am
const CITY_LEADS = [
  [76, 0, 79, 0, 81, 0, 79, 76, 0, 74, 0, 72, 74, 0, 76, 0],
  [72, 72, 74, 0, 76, 0, 0, 79, 0, 76, 0, 74, 72, 0, 69, 0],
  [81, 0, 0, 79, 81, 0, 84, 0, 83, 0, 81, 0, 79, 0, 76, 0],
  [79, 79, 0, 76, 0, 74, 0, 76, 0, 0, 72, 0, 74, 76, 79, 0],
];

export class CityScore extends Score {
  protected bpm = 128;
  constructor(ctx: AudioContext, out: GainNode) {
    super(ctx, out, 1.5);
  }
  protected override onLift(t: number, level: number) {
    this.crash(this.layers[level]!, t, 0.1);
    this.kick(this.layers[level]!, t, 0.9, 40);
  }
  protected schedule(step: number, t: number, spb: number) {
    const L = this.layers;
    const P = this.pumped;
    const inBar = step % 16;
    const bar = Math.floor(step / 16);
    const chorus = Math.floor(bar / 8) % 2 === 1 || this.level >= 4;
    const chords = chorus ? CHORUS : VERSE;
    const chord = chords[bar % 4]!;
    const lead = CITY_LEADS[(Math.floor(bar / 4) + (chorus ? 2 : 0)) % CITY_LEADS.length]!;
    const fillBar = bar % 8 === 7;

    // L0 (intro / countdown): filtered pad, a pulsing kick and a riser
    if (this.on(0, t)) {
      if (inBar === 0) this.pad(P[0]!, t, chord, spb * 16, 0.12, 900 + this.level * 500);
      if (this.level === 0 && inBar % 4 === 0) this.kick(L[0]!, t, 0.5);
      if (this.level === 0 && bar % 2 === 1 && inBar === 0) this.swell(L[0]!, t, spb * 16, 0.08);
    }
    // L1 (GO): four on the floor, claps, offbeat hats, a pumping bass
    if (this.on(1, t)) {
      if (inBar % 4 === 0) {
        this.kick(L[1]!, t, 0.95);
        this.pump(t, 0.3, spb * 3);
      }
      if (inBar === 4 || inBar === 12) this.clap(L[1]!, t, 0.7);
      if (inBar % 4 === 2) this.hat(L[1]!, t, 0.16, true);
      else if (inBar % 2 === 1) this.hat(L[1]!, t, 0.07);
      if (inBar % 2 === 0) {
        this.tone(P[1]!, t, midi(chord[0]! - 24 + (inBar % 8 === 6 ? 12 : 0)), spb * 1.7, "sawtooth", 0.2, 0.003, 700);
        this.sub(P[1]!, t, chord[0]! - 24, spb * 1.7, 0.3);
      }
    }
    // L2 (~250 m): the hook — chord stabs and the main melody, 16th hats
    if (this.on(2, t)) {
      if (inBar === 2 || inBar === 7 || inBar === 10 || inBar === 15) for (const n of chord) this.tone(L[2]!, t, midi(n + 12), spb * 1.2, "sawtooth", 0.06, 0.003, 2600, (n % 3) * 5);
      const n = lead[inBar]!;
      if (n) {
        this.tone(L[2]!, t, midi(n), spb * 1.8, "square", 0.12, 0.004, 3000);
        this.tone(L[2]!, t, midi(n), spb * 1.8, "sawtooth", 0.06, 0.004, 3500, 12);
      }
      this.hat(L[2]!, t, inBar % 2 ? 0.06 : 0.035);
    }
    // L3 (~600 m): lift — sparkling arpeggio, wide supersaw pad, counter-melody
    if (this.on(3, t)) {
      this.tone(L[3]!, t, midi(chord[(inBar * 2) % 3]! + 24), spb * 0.8, "triangle", 0.11, 0.002, 4500);
      if (inBar === 0) this.pad(P[3]!, t, chord.map((n) => n + 12), spb * 16, 0.16, 2600);
      if (inBar % 8 === 4) this.tone(L[3]!, t, midi(chord[2]! + 12), spb * 3, "square", 0.08, 0.01, 2400);
    }
    // L4 (~1.1 km): full energy — lead doubled up an octave, snare rolls into each section, crashes
    if (this.on(4, t)) {
      const n = lead[inBar]!;
      if (n) this.tone(L[4]!, t, midi(n + 12), spb * 1.5, "sawtooth", 0.08, 0.004, 4000, 7);
      if (fillBar && inBar >= 8) this.snare(L[4]!, t, 0.2 + (inBar - 8) * 0.05);
      if (fillBar && inBar === 0) this.swell(L[4]!, t, spb * 16, 0.1);
      if (bar % 8 === 0 && inBar === 0) this.crash(L[4]!, t, 0.12);
      if (inBar === 8) this.kick(L[4]!, t, 0.4);
    }
  }
}

// ---------- Adventure ambience (menus): warm and inviting, 96 BPM ----------

const MENU_CHORDS = [[48, 64, 67, 71], [45, 60, 64, 67], [41, 57, 60, 64], [43, 59, 62, 65]];
const MENU_LEAD = [79, 0, 0, 0, 76, 0, 74, 0, 72, 0, 0, 0, 0, 0, 0, 0, 76, 0, 0, 0, 74, 0, 72, 0, 71, 0, 0, 0, 67, 0, 0, 0];

export class MenuScore extends Score {
  protected bpm = 96;
  constructor(ctx: AudioContext, out: GainNode) {
    super(ctx, out, 1.1);
  }
  protected schedule(step: number, t: number, spb: number) {
    const out = this.layers[0]!;
    const inBar = step % 16;
    const bar = Math.floor(step / 16);
    const chord = MENU_CHORDS[bar % 4]!;
    if (inBar === 0) this.pad(out, t, chord, spb * 16, 0.1);
    if (inBar % 2 === 0) this.tone(out, t, midi(chord[(inBar / 2) % chord.length]! + 12), 0.35, "triangle", 0.05, 0.002, 3000);
    if (inBar % 4 === 0) this.kick(out, t, inBar % 8 === 0 ? 0.4 : 0.25);
    if (inBar % 4 === 2) this.shaker(out, t, 0.05);
    if (inBar === 4 || inBar === 12) this.clap(out, t, 0.15);
    const n = MENU_LEAD[step % MENU_LEAD.length]!;
    if (n) this.flute(out, t, n + (Math.floor(bar / 8) % 2 ? 12 : 0) - 12, spb * 4, 0.07);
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
