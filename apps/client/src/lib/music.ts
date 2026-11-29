// Built-in layered soundtrack. Each mode's score has five intensity levels; layers enter and leave on
// bar lines with two-bar fades, so the music builds with the run and never jumps in volume.
// Everything is synthesised (original music, no samples, no licensing questions).

export interface MusicPlayer {
  start(): void;
  stop(fade: number): void;
  /** 0 (calm) .. 4 (full intensity). */
  setLevel?(level: number): void;
}

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
const LEVELS = 5;

type Vowel = "a" | "o" | "e";
const FORMANTS: Record<Vowel, [number, number, number]> = { a: [800, 1150, 2900], o: [450, 800, 2830], e: [400, 1700, 2600] };

/** Shared look-ahead sequencer, voices and layer mixing. */
abstract class Score implements MusicPlayer {
  protected step = 0;
  private nextTime = 0;
  private timer = 0;
  protected noise: AudioBuffer;
  protected layers: GainNode[] = [];
  protected level = 0;
  private target = 0;
  protected abstract bpm: number;

  constructor(protected ctx: AudioContext, protected out: GainNode) {
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    for (let i = 0; i < LEVELS; i++) {
      const g = ctx.createGain();
      g.gain.value = i === 0 ? 1 : 0;
      g.connect(out);
      this.layers.push(g);
    }
  }

  setLevel(level: number) {
    this.target = Math.max(0, Math.min(LEVELS - 1, Math.round(level)));
  }

  start() {
    this.nextTime = this.ctx.currentTime + 0.06;
    // look-ahead scheduler: sample-accurate timing independent of the frame rate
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

  /** Level changes happen on bar lines, one step at a time, each new layer fading in over two bars. */
  private onBar(t: number, barLen: number) {
    if (this.target === this.level) return;
    const up = this.target > this.level;
    const next = this.level + (up ? 1 : -1);
    const layer = up ? this.layers[next]! : this.layers[this.level]!;
    layer.gain.cancelScheduledValues(t);
    layer.gain.setValueAtTime(up ? 0.0001 : layer.gain.value, t);
    layer.gain.linearRampToValueAtTime(up ? 1 : 0.0001, t + barLen * (up ? 2 : 1));
    // when dropping, keep scheduling the fading layer until it's silent
    this.fadingOut = up ? -1 : this.level;
    this.fadeEnds = t + barLen;
    this.level = next;
  }
  private fadingOut = -1;
  private fadeEnds = 0;
  /** True if a layer should be scheduled at time t. */
  protected on(layer: number, t: number): boolean {
    return layer <= this.level || (layer === this.fadingOut && t < this.fadeEnds);
  }

  protected abstract schedule(step: number, t: number, spb: number): void;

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
  protected kick(dest: AudioNode, t: number, vol: number, low = 45) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(low, t + 0.12);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + 0.37);
  }
  protected tom(dest: AudioNode, t: number, f: number, vol: number) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.frequency.setValueAtTime(f * 1.6, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.08);
    g.gain.setValueAtTime(vol * 0.7, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + 0.5);
    this.noiseHit(dest, t, 0.06, 900, vol * 0.15, "lowpass");
  }
  /** A big low drum with a long body and a skin slap. */
  protected taiko(dest: AudioNode, t: number, vol: number) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.25);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + 0.95);
    this.noiseHit(dest, t, 0.12, 400, vol * 0.5, "lowpass");
    this.noiseHit(dest, t, 0.03, 2500, vol * 0.25, "bandpass");
  }
  protected snare(dest: AudioNode, t: number, vol: number) {
    this.noiseHit(dest, t, 0.16, 1800, vol, "highpass");
    this.tone(dest, t, 190, 0.1, "triangle", vol * 0.4, 0.001, 2000);
  }
  protected clap(dest: AudioNode, t: number, vol: number) {
    for (const d of [0, 0.012, 0.024]) this.noiseHit(dest, t + d, 0.09, 1500, vol * 0.6, "bandpass", 1.5);
  }
  protected hat(dest: AudioNode, t: number, vol: number, open = false) {
    this.noiseHit(dest, t, open ? 0.22 : 0.04, 7500, vol, "highpass");
  }
  protected shaker(dest: AudioNode, t: number, vol: number) {
    this.noiseHit(dest, t, 0.07, 5000, vol, "bandpass");
  }
  protected swell(dest: AudioNode, t: number, len: number, vol: number) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = "highpass";
    f.frequency.setValueAtTime(800, t);
    f.frequency.exponentialRampToValueAtTime(6000, t + len);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + len);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.3);
    src.connect(f).connect(g).connect(dest);
    src.start(t);
    src.stop(t + len + 0.35);
  }
  protected pad(dest: AudioNode, t: number, notes: number[], len: number, vol: number, cutoff = 900) {
    for (const n of notes) {
      for (const det of [-7, 7]) {
        const o = this.ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = midi(n);
        o.detune.value = det;
        const f = this.ctx.createBiquadFilter();
        f.type = "lowpass";
        f.frequency.value = cutoff;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(vol / 2, t + len * 0.3);
        g.gain.linearRampToValueAtTime(0, t + len);
        o.connect(f).connect(g).connect(dest);
        o.start(t);
        o.stop(t + len + 0.05);
      }
    }
  }
  /** A breathy wooden flute with vibrato. */
  protected flute(dest: AudioNode, t: number, n: number, len: number, vol: number) {
    const o = this.ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = midi(n);
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 5.2;
    const lg = this.ctx.createGain();
    lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(midi(n) * 0.012, t + len * 0.5);
    lfo.connect(lg).connect(o.frequency);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.06);
    g.gain.setValueAtTime(vol, t + len * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(dest);
    o.start(t);
    lfo.start(t);
    o.stop(t + len + 0.05);
    lfo.stop(t + len + 0.05);
    this.noiseHit(dest, t, len * 0.8, midi(n) * 2, vol * 0.08, "bandpass", 6);
  }
  /** Brass stab: a bright attack that closes down. */
  protected brass(dest: AudioNode, t: number, notes: number[], len: number, vol: number) {
    for (const n of notes) {
      for (const det of [-5, 5]) {
        const o = this.ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = midi(n);
        o.detune.value = det;
        const f = this.ctx.createBiquadFilter();
        f.type = "lowpass";
        f.frequency.setValueAtTime(400, t);
        f.frequency.linearRampToValueAtTime(2600, t + 0.06);
        f.frequency.exponentialRampToValueAtTime(700, t + len);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(vol / 2, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        o.connect(f).connect(g).connect(dest);
        o.start(t);
        o.stop(t + len + 0.05);
      }
    }
  }
  /**
   * A group of warriors chanting together: six detuned voices (some an octave down) through vowel
   * formant filters, with a breathy "h" before the vowel. Rhythmic, not random shouting.
   */
  protected chant(dest: AudioNode, t: number, root: number, vowel: Vowel, len: number, vol: number, breath = true) {
    const voice = this.ctx.createGain();
    voice.gain.setValueAtTime(0, t);
    voice.gain.linearRampToValueAtTime(vol, t + 0.03);
    voice.gain.setValueAtTime(vol, t + len * 0.55);
    voice.gain.exponentialRampToValueAtTime(0.0001, t + len);
    const offsets = [0, 0, -12, -12, 7, -5];
    offsets.forEach((off, i) => {
      const o = this.ctx.createOscillator();
      o.type = "sawtooth";
      const f = midi(root + off);
      o.frequency.setValueAtTime(f * 0.97, t); // a little scoop up into the note
      o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
      o.detune.value = (i - 2.5) * 6 + (Math.random() - 0.5) * 8;
      o.connect(voice);
      o.start(t);
      o.stop(t + len + 0.05);
    });
    const [f1, f2, f3] = FORMANTS[vowel];
    for (const [freq, q, gain] of [[f1, 7, 1], [f2, 10, 0.5], [f3, 14, 0.18]] as const) {
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = freq;
      bp.Q.value = q;
      const g = this.ctx.createGain();
      g.gain.value = gain * 2.2;
      voice.connect(bp).connect(g).connect(dest);
    }
    if (breath) this.noiseHit(dest, t - 0.02, 0.06, 1800, vol * 0.5, "highpass");
  }
  /** A sustained "aah" choir on a chord. */
  protected choir(dest: AudioNode, t: number, notes: number[], len: number, vol: number) {
    for (const n of notes) {
      const voice = this.ctx.createGain();
      voice.gain.setValueAtTime(0, t);
      voice.gain.linearRampToValueAtTime(vol, t + len * 0.35);
      voice.gain.linearRampToValueAtTime(0, t + len);
      for (const det of [-9, 0, 9]) {
        const o = this.ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = midi(n);
        o.detune.value = det;
        o.connect(voice);
        o.start(t);
        o.stop(t + len + 0.05);
      }
      for (const [freq, q, gain] of [[750, 6, 1], [1150, 9, 0.45]] as const) {
        const bp = this.ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = freq;
        bp.Q.value = q;
        const g = this.ctx.createGain();
        g.gain.value = gain * 1.6;
        voice.connect(bp).connect(g).connect(dest);
      }
    }
  }
}

// ---------- Relic Pursuit (Ruins Run): cinematic tribal adventure, 104 BPM, D minor ----------

const TEMPLE_CHORDS = [
  [50, 53, 57], // Dm
  [46, 50, 53], // Bb
  [48, 52, 55], // C
  [45, 48, 52], // Am
];
// pentatonic flute lines; they rotate so the melody keeps developing
const TEMPLE_LINES = [
  [74, 0, 0, 0, 72, 0, 69, 0, 67, 0, 0, 0, 69, 0, 0, 0],
  [77, 0, 76, 0, 74, 0, 0, 0, 72, 0, 74, 0, 69, 0, 0, 0],
  [69, 0, 72, 0, 74, 0, 77, 0, 76, 0, 74, 0, 72, 0, 0, 0],
  [81, 0, 0, 0, 79, 0, 77, 0, 76, 0, 77, 0, 74, 0, 0, 0],
];

export class TempleScore extends Score {
  protected bpm = 104;
  protected schedule(step: number, t: number, spb: number) {
    const L = this.layers;
    const inBar = step % 16;
    const bar = Math.floor(step / 16);
    const chord = TEMPLE_CHORDS[Math.floor(bar / 2) % 4]!;
    const chordStart = inBar === 0 && bar % 2 === 0;
    const line = TEMPLE_LINES[Math.floor(bar / 4) % TEMPLE_LINES.length]!;
    const sectionStart = bar % 8 === 0 && inBar === 0;

    // L0: mystery — a low drone, wind, a distant drum and a lone flute
    if (this.on(0, t)) {
      if (chordStart) this.pad(L[0]!, t, [chord[0]! - 12, chord[0]! - 5], spb * 32, 0.1, 560);
      if (inBar === 0 && bar % 2 === 0) this.tom(L[0]!, t, 60, 0.35);
      if (inBar === 0 && bar % 4 === 2) this.noiseHit(L[0]!, t, spb * 14, 600, 0.05, "bandpass", 0.7);
      const n = line[inBar]!;
      if (n && (this.level >= 2 || bar % 2 === 0)) this.flute(L[0]!, t, n, spb * 3.5, 0.11);
    }
    // L1: the hunt begins — hand toms, shaker, a plucked ostinato
    if (this.on(1, t)) {
      if (inBar === 0 || inBar === 6 || inBar === 10) this.tom(L[1]!, t, 72, 0.42);
      if (inBar === 4 || inBar === 12) this.tom(L[1]!, t, 115, 0.3);
      if (inBar === 14) this.tom(L[1]!, t, 150, 0.32);
      if (inBar % 2 === 0) this.shaker(L[1]!, t, inBar % 4 === 2 ? 0.08 : 0.04);
      if (inBar % 2 === 0) this.tone(L[1]!, t, midi(chord[(inBar / 2) % 3]! + 12), spb * 2, "triangle", 0.06, 0.002, 2600);
    }
    // L2: the chase — taiko, driving strings, a bass pulse
    if (this.on(2, t)) {
      if (inBar === 0 || inBar === 8) this.taiko(L[2]!, t, 0.42);
      if (inBar === 11) this.taiko(L[2]!, t, 0.26);
      const pat = [0, 1, 2, 1];
      this.tone(L[2]!, t, midi(chord[pat[inBar % 4]!]! + 12), spb * 0.9, "sawtooth", 0.03, 0.004, 1700);
      if ([0, 3, 8, 11].includes(inBar)) this.tone(L[2]!, t, midi(chord[0]! - 12), spb * 2.5, "sawtooth", 0.08, 0.004, 420);
    }
    // L3: the warriors — group chants answering the drums, brass on the chord changes
    if (this.on(3, t)) {
      if (inBar === 0 || inBar === 8) this.chant(L[3]!, t, chord[0]!, "a", spb * 1.6, 0.2);
      if (bar % 2 === 1 && inBar === 12) this.chant(L[3]!, t, chord[0]!, "o", spb * 1.8, 0.18, false);
      if (bar % 2 === 1 && inBar === 14) this.chant(L[3]!, t, chord[0]! + 2, "e", spb * 1.6, 0.2);
      if (chordStart) this.brass(L[3]!, t, chord.map((n) => n), spb * 6, 0.15);
    }
    // L4: full force — choir, taiko rolls, a horn on the melody, swells into each section
    if (this.on(4, t)) {
      if (chordStart) this.choir(L[4]!, t, chord.map((n) => n + 12), spb * 32, 0.075);
      if (bar % 4 === 3 && inBar >= 12) this.taiko(L[4]!, t, 0.22 + (inBar - 12) * 0.06);
      const n = line[inBar]!;
      if (n) this.tone(L[4]!, t, midi(n - 12), spb * 3.2, "sawtooth", 0.1, 0.03, 1400);
      if (bar % 8 === 7 && inBar === 0) this.swell(L[4]!, t, spb * 16, 0.08);
      if (sectionStart) this.noiseHit(L[4]!, t, 1.4, 5000, 0.07, "highpass");
    }
  }
}

// ---------- Urban Rush (Sky Town Dash): energetic future-funk, 124 BPM ----------

const VERSE = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // Am F C G
const CHORUS = [[53, 57, 60], [55, 59, 62], [52, 55, 59], [57, 60, 64]]; // F G Em Am
const CITY_LEADS = [
  [76, 0, 79, 0, 81, 0, 79, 76, 0, 74, 0, 72, 74, 0, 76, 0],
  [72, 0, 74, 0, 76, 0, 0, 79, 0, 76, 0, 74, 72, 0, 0, 0],
  [81, 0, 0, 79, 81, 0, 84, 0, 83, 0, 81, 0, 79, 0, 76, 0],
  [79, 79, 0, 76, 0, 74, 0, 76, 0, 0, 72, 0, 74, 0, 0, 0],
];

export class CityScore extends Score {
  protected bpm = 124;
  protected schedule(step: number, t: number, spb: number) {
    const L = this.layers;
    const inBar = step % 16;
    const bar = Math.floor(step / 16);
    const chorus = Math.floor(bar / 8) % 2 === 1;
    const chords = chorus ? CHORUS : VERSE;
    const chord = chords[bar % 4]!;
    const lead = CITY_LEADS[(Math.floor(bar / 4) + (chorus ? 2 : 0)) % CITY_LEADS.length]!;
    const fillBar = bar % 8 === 7;

    // L0: warm filtered intro — pads opening up as the run gets going, a soft pulse
    if (this.on(0, t)) {
      if (inBar === 0) this.pad(L[0]!, t, chord, spb * 16, 0.08, 700 + this.level * 350);
      if (inBar === 0) this.kick(L[0]!, t, 0.35);
      if (inBar % 4 === 2) this.tone(L[0]!, t, midi(chord[(inBar / 4) % 3 | 0]! + 24), spb * 2, "triangle", 0.05, 0.002, 3000);
    }
    // L1: the groove — four on the floor, offbeat hats, a bouncing bass
    if (this.on(1, t)) {
      if (inBar % 4 === 0) this.kick(L[1]!, t, 0.5);
      if (inBar % 4 === 2) this.hat(L[1]!, t, 0.12);
      if ([0, 3, 6, 8, 10, 14].includes(inBar)) this.tone(L[1]!, t, midi(chord[0]! - 24 + (inBar === 10 ? 12 : 0)), spb * 1.6, "sawtooth", 0.12, 0.004, 650);
    }
    // L2: the hook — claps, chord stabs, the main melody
    if (this.on(2, t)) {
      if (inBar === 4 || inBar === 12) this.clap(L[2]!, t, 0.8);
      if (inBar === 2 || inBar === 7 || inBar === 10) for (const n of chord) this.tone(L[2]!, t, midi(n + 12), spb * 1.1, "sawtooth", 0.08, 0.003, 2000);
      const n = lead[inBar]!;
      if (n) this.tone(L[2]!, t, midi(n), spb * 1.7, "square", 0.14, 0.004, 2400);
    }
    // L3: lift — sparkling 16th arpeggio, open hats, a counter-melody
    if (this.on(3, t)) {
      this.tone(L[3]!, t, midi(chord[inBar % 3]! + 24), spb * 0.8, "triangle", 0.13, 0.002, 4000);
      if (inBar % 4 === 2) this.hat(L[3]!, t, 0.12, true);
      if (inBar % 8 === 4) this.tone(L[3]!, t, midi(chord[2]! + 12), spb * 3, "triangle", 0.18, 0.01, 2500);
    }
    // L4: full energy — doubled lead, fills, crashes, pumping pad
    if (this.on(4, t)) {
      const n = lead[inBar]!;
      if (n) this.tone(L[4]!, t, midi(n + 12), spb * 1.4, "sawtooth", 0.1, 0.004, 3000, 8);
      if (fillBar && inBar >= 8) this.snare(L[4]!, t, 0.2 + (inBar - 8) * 0.03);
      if (bar % 8 === 0 && inBar === 0) this.noiseHit(L[4]!, t, 1.2, 6000, 0.05, "highpass");
      if (inBar % 4 === 1) this.pad(L[4]!, t, [chord[1]! + 12, chord[2]! + 12], spb * 2.5, 0.1, 1800);
    }
  }
}

// ---------- Adventure ambience (menus): calm and inviting, 92 BPM ----------

const MENU_CHORDS = [[48, 64, 67, 71], [45, 60, 64, 67], [41, 57, 60, 64], [43, 59, 62, 65]];
const MENU_LEAD = [79, 0, 0, 0, 76, 0, 74, 0, 72, 0, 0, 0, 0, 0, 0, 0, 76, 0, 0, 0, 74, 0, 72, 0, 71, 0, 0, 0, 67, 0, 0, 0];

export class MenuScore extends Score {
  protected bpm = 92;
  protected schedule(step: number, t: number, spb: number) {
    const out = this.layers[0]!;
    const inBar = step % 16;
    const bar = Math.floor(step / 16);
    const chord = MENU_CHORDS[bar % 4]!;
    if (inBar === 0) this.pad(out, t, chord, spb * 16, 0.07);
    if (inBar % 2 === 0) this.tone(out, t, midi(chord[(inBar / 2) % chord.length]! + 12), 0.35, "triangle", 0.035, 0.002, 3000);
    if (inBar === 0 || inBar === 8) this.kick(out, t, 0.3);
    if (inBar % 4 === 2) this.shaker(out, t, 0.04);
    const n = MENU_LEAD[step % MENU_LEAD.length]!;
    if (n) this.flute(out, t, n + (Math.floor(bar / 8) % 2 ? 12 : 0) - 12, spb * 4, 0.05);
  }
}

/**
 * Drop-in stems for a track: `<name>.mp3` plus optional `<name>-2.mp3` .. `<name>-5.mp3`, all the
 * same length. Stem k plays from intensity level k-1 up, fading in on the beat grid of the loop.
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
    this.gains.forEach((g, i) => g.gain.setTargetAtTime(i === 0 || i <= level ? 1 : 0, t, 1.2));
  }
  stop(fade: number) {
    const t = this.ctx.currentTime;
    this.out.gain.setTargetAtTime(0, t, fade / 4);
    for (const s of this.srcs) s.stop(t + fade + 0.2);
  }
}
