/**
 * District soundscapes: each place you run through has its own background sound, under the music and
 * the effects. Built in the browser from noise, oscillators, a plucked-string model and a few recorded
 * CC0 samples (footsteps, metal clanks), with randomised one-off events placed left or right:
 *
 * - rail: a low city rumble, trains passing on other lines, station chimes, footsteps and murmur,
 *   the odd horn;
 * - chinatown: market murmur, bicycle bells, sizzling stalls, gentle pentatonic plucks;
 * - underground: ventilation hum, air moving through the bore, metallic rattle, echoing trains and
 *   chimes (muffled, with a long echo);
 * - yards: machinery hum, metal clanks, distant freight horns, reversing beeps;
 * - downtown: traffic far below with cars passing, horns, distant construction, wind at height;
 * - jungle (the ruins): insects, birds, a far waterfall.
 *
 * Scenes crossfade over ~3 s; only one plays at full level at a time.
 */
export type Scene = "rail" | "chinatown" | "underground" | "yards" | "downtown" | "jungle";

interface Layer {
  scene: Scene;
  gain: GainNode;
  stops: (() => void)[];
  next: number; // time of the next one-off event
}

export class Ambience {
  private bus: GainNode;
  private muffle: BiquadFilterNode;
  private echo: ConvolverNode;
  private echoSend: GainNode;
  private noise: AudioBuffer;
  private layer: Layer | null = null;
  private fading: Layer[] = [];

  constructor(
    private ctx: AudioContext,
    out: AudioNode,
    private sample: (name: string) => Promise<AudioBuffer | null>,
    private lite: boolean,
  ) {
    this.bus = ctx.createGain();
    this.bus.gain.value = 0.55;
    this.muffle = ctx.createBiquadFilter();
    this.muffle.type = "lowpass";
    this.muffle.frequency.value = 16000;
    this.echo = ctx.createConvolver();
    const len = ctx.sampleRate * 2.6;
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5);
    }
    this.echo.buffer = ir;
    this.echoSend = ctx.createGain();
    this.echoSend.gain.value = 0;
    this.bus.connect(this.muffle).connect(out);
    this.bus.connect(this.echoSend).connect(this.echo).connect(out);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let b = 0;
    for (let i = 0; i < d.length; i++) {
      // brown-ish noise: smoother and less hissy than white
      b = (b + (Math.random() * 2 - 1) * 0.08) * 0.985;
      d[i] = b * 3;
    }
  }

  /** Crossfades to a scene (null = silence). */
  set(scene: Scene | null) {
    if (this.layer?.scene === scene) return;
    const t = this.ctx.currentTime;
    if (this.layer) {
      const old = this.layer;
      old.gain.gain.cancelScheduledValues(t);
      old.gain.gain.setTargetAtTime(0, t, 1.0);
      this.fading.push(old);
      setTimeout(() => {
        old.stops.forEach((s) => s());
        old.gain.disconnect();
        this.fading = this.fading.filter((l) => l !== old);
      }, 4500);
    }
    // underground: muffled and echoing; outdoors: open and dry
    const under = scene === "underground";
    this.muffle.frequency.setTargetAtTime(under ? 2600 : 16000, t, 1.2);
    this.echoSend.gain.setTargetAtTime(under ? 0.5 : 0.08, t, 1.2);
    this.layer = null;
    if (!scene) return;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(1, t, 1.0);
    gain.connect(this.bus);
    const layer: Layer = { scene, gain, stops: [], next: t + 1 + Math.random() * 2 };
    this.beds(layer);
    this.layer = layer;
  }

  /** Call a few times a second: schedules the scene's one-off sounds. */
  tick() {
    const l = this.layer;
    if (!l || this.ctx.currentTime < l.next) return;
    this.event(l);
    l.next = this.ctx.currentTime + this.gap(l.scene);
  }

  // ---------- continuous beds ----------
  private bed(l: Layer, type: BiquadFilterType, freq: number, q: number, vol: number, lfo = 0, lfoRate = 0.1) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    src.loopStart = Math.random();
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.value = vol;
    src.connect(f).connect(g).connect(l.gain);
    if (lfo) {
      const o = this.ctx.createOscillator();
      o.frequency.value = lfoRate;
      const og = this.ctx.createGain();
      og.gain.value = lfo;
      o.connect(og).connect(g.gain);
      o.start();
      l.stops.push(() => o.stop());
    }
    src.start(0, Math.random() * 1.5);
    l.stops.push(() => src.stop());
  }
  private hum(l: Layer, freq: number, vol: number) {
    for (const [mul, v] of [[1, 1], [2, 0.5], [3.01, 0.2]] as const) {
      const o = this.ctx.createOscillator();
      o.type = "sine";
      o.frequency.value = freq * mul;
      const g = this.ctx.createGain();
      g.gain.value = vol * v;
      o.connect(g).connect(l.gain);
      o.start();
      l.stops.push(() => o.stop());
    }
  }
  private beds(l: Layer) {
    switch (l.scene) {
      case "rail":
        this.bed(l, "lowpass", 260, 0.7, 0.18, 0.04, 0.07);
        if (!this.lite) this.murmur(l, 0.05);
        break;
      case "chinatown":
        this.bed(l, "lowpass", 400, 0.7, 0.1);
        this.murmur(l, this.lite ? 0.08 : 0.12);
        break;
      case "underground":
        this.bed(l, "lowpass", 180, 1, 0.22);
        this.bed(l, "bandpass", 700, 0.6, 0.06, 0.04, 0.05); // air moving through the bore
        this.hum(l, 58, 0.025);
        break;
      case "yards":
        this.bed(l, "lowpass", 220, 0.8, 0.14);
        this.hum(l, 49, 0.03);
        break;
      case "downtown":
        this.bed(l, "lowpass", 520, 0.6, 0.16, 0.05, 0.05); // traffic far below
        this.bed(l, "highpass", 2400, 0.4, 0.015, 0.012, 0.03); // wind at height
        break;
      case "jungle":
        this.bed(l, "bandpass", 5200, 8, 0.04, 0.03, 3.5); // insects
        this.bed(l, "lowpass", 900, 0.6, 0.05); // far waterfall
        break;
    }
  }
  /** a murmur of voices: noise through shifting vowel-like formants */
  private murmur(l: Layer, vol: number) {
    for (const f of [500, 1100, 2300]) this.bed(l, "bandpass", f + Math.random() * 120, 6, vol * (f === 500 ? 1 : 0.6), vol * 0.6, 0.6 + Math.random() * 1.6);
  }

  // ---------- one-off events ----------
  private gap(s: Scene) {
    const base: Record<Scene, number> = { rail: 4, chinatown: 2.5, underground: 4.5, yards: 3, downtown: 2.5, jungle: 3 };
    return base[s] * (0.6 + Math.random() * 1.2);
  }
  private out(l: Layer, pan: number, vol: number) {
    const g = this.ctx.createGain();
    g.gain.value = vol;
    const p = this.ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    g.connect(p).connect(l.gain);
    return g;
  }
  private event(l: Layer) {
    const r = Math.random();
    const side = Math.random() < 0.5 ? -0.8 : 0.8;
    switch (l.scene) {
      case "rail":
        if (r < 0.35) this.trainPass(l, side, 0.16);
        else if (r < 0.55) this.chime(l, 0.08);
        else if (r < 0.85) this.steps(l, side * 0.6, 0.06);
        else this.horn(l, side, 0.05, 330);
        break;
      case "chinatown":
        if (r < 0.3) this.bell(l, side, 0.07);
        else if (r < 0.6) this.pluckPhrase(l, side * 0.5, 0.06);
        else if (r < 0.8) this.sizzle(l, side, 0.05);
        else this.steps(l, side * 0.5, 0.06);
        break;
      case "underground":
        if (r < 0.4) this.trainPass(l, side, 0.22, 2.6);
        else if (r < 0.6) this.chime(l, 0.06);
        else this.rattle(l, side, 0.06);
        break;
      case "yards":
        if (r < 0.45) this.clank(l, side, 0.12);
        else if (r < 0.65) this.horn(l, side, 0.06, 220);
        else if (r < 0.85) this.beeps(l, side, 0.04);
        else this.trainPass(l, side, 0.15, 3);
        break;
      case "downtown":
        if (r < 0.5) this.carPass(l, side, 0.12);
        else if (r < 0.7) this.horn(l, side, 0.04, 440);
        else if (r < 0.85) this.jackhammer(l, side, 0.035);
        else this.steps(l, side * 0.4, 0.04);
        break;
      case "jungle":
        if (r < 0.6) this.bird(l, side * Math.random(), 0.05);
        else this.pluckPhrase(l, side * 0.4, 0.025);
        break;
    }
  }
  private noiseSweep(dest: AudioNode, t: number, len: number, f0: number, f1: number, q: number) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + len);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(1, t + len * 0.45);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(f).connect(g).connect(dest);
    src.start(t, Math.random());
    src.stop(t + len + 0.05);
  }
  private trainPass(l: Layer, side: number, vol: number, len = 4) {
    const t = this.ctx.currentTime;
    const o = this.out(l, side, vol);
    this.noiseSweep(o, t, len, 200, 900, 0.8);
    this.noiseSweep(o, t + 0.2, len * 0.9, 90, 140, 1.5);
    // wheels over rail joints
    for (let k = 0; k < len * 2.5; k++) this.click(o, t + 0.4 + k * 0.38 + (k % 2) * 0.12, 0.5, 2500);
  }
  private carPass(l: Layer, side: number, vol: number) {
    const t = this.ctx.currentTime;
    const o = this.out(l, side, vol);
    const p = o.context.createStereoPanner();
    void p;
    this.noiseSweep(o, t, 1.6 + Math.random(), 300, 1400, 1.2);
  }
  private click(dest: AudioNode, t: number, vol: number, f: number) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "highpass";
    bp.frequency.value = f;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    src.connect(bp).connect(g).connect(dest);
    src.start(t, Math.random());
    src.stop(t + 0.07);
  }
  private tone(dest: AudioNode, t: number, f: number, len: number, vol: number, type: OscillatorType = "sine") {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + len + 0.05);
  }
  private chime(l: Layer, vol: number) {
    const t = this.ctx.currentTime;
    const o = this.out(l, 0, vol);
    [1047, 880, 698].forEach((f, k) => this.tone(o, t + k * 0.45, f, 1.4, 1));
  }
  private bell(l: Layer, side: number, vol: number) {
    const t = this.ctx.currentTime;
    const o = this.out(l, side, vol);
    for (const dt of [0, 0.16]) {
      this.tone(o, t + dt, 2380, 0.7, 1);
      this.tone(o, t + dt, 3170, 0.5, 0.5);
    }
  }
  private horn(l: Layer, side: number, vol: number, f: number) {
    const t = this.ctx.currentTime;
    const o = this.out(l, side, vol);
    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1200;
    lp.connect(o);
    for (const m of [1, 1.26]) {
      const osc = this.ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = f * m;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.5, t + 0.05);
      g.gain.setValueAtTime(0.5, t + 0.6);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      osc.connect(g).connect(lp);
      osc.start(t);
      osc.stop(t + 1);
    }
  }
  private beeps(l: Layer, side: number, vol: number) {
    const t = this.ctx.currentTime;
    const o = this.out(l, side, vol);
    for (let k = 0; k < 4; k++) this.tone(o, t + k * 0.7, 1050, 0.35, 1, "square");
  }
  private rattle(l: Layer, side: number, vol: number) {
    const t = this.ctx.currentTime;
    const o = this.out(l, side, vol);
    for (let k = 0; k < 14; k++) this.click(o, t + k * 0.06 + Math.random() * 0.03, 0.6, 3500);
  }
  private jackhammer(l: Layer, side: number, vol: number) {
    const t = this.ctx.currentTime;
    const o = this.out(l, side, vol);
    for (let k = 0; k < 30; k++) this.click(o, t + k * 0.055, 0.8, 900);
  }
  private sizzle(l: Layer, side: number, vol: number) {
    const t = this.ctx.currentTime;
    const o = this.out(l, side, vol);
    this.noiseSweep(o, t, 2.2, 6000, 5000, 1.5);
  }
  private bird(l: Layer, pan: number, vol: number) {
    const t = this.ctx.currentTime;
    const o = this.out(l, pan, vol);
    const base = 2200 + Math.random() * 1800;
    for (let k = 0; k < 3; k++) {
      const osc = this.ctx.createOscillator();
      osc.frequency.setValueAtTime(base, t + k * 0.18);
      osc.frequency.exponentialRampToValueAtTime(base * 1.4, t + k * 0.18 + 0.08);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + k * 0.18);
      g.gain.exponentialRampToValueAtTime(1, t + k * 0.18 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + k * 0.18 + 0.12);
      osc.connect(g).connect(o);
      osc.start(t + k * 0.18);
      osc.stop(t + k * 0.18 + 0.15);
    }
  }
  /** a plucked string (a burst of noise ringing in a tuned delay loop) */
  private pluck(dest: AudioNode, t: number, f: number, vol: number) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const burst = this.ctx.createGain();
    burst.gain.setValueAtTime(vol, t);
    burst.gain.setValueAtTime(0, t + 1 / f);
    const delay = this.ctx.createDelay(0.05);
    delay.delayTime.value = 1 / f;
    const fb = this.ctx.createGain();
    fb.gain.value = 0.985;
    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 3200;
    src.connect(burst).connect(delay);
    delay.connect(lp).connect(fb).connect(delay);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(1, t);
    g.gain.setTargetAtTime(0, t + 0.6, 0.5);
    lp.connect(g).connect(dest);
    src.start(t);
    src.stop(t + 0.05);
    setTimeout(() => { delay.disconnect(); fb.disconnect(); }, (t - this.ctx.currentTime + 3) * 1000);
  }
  private pluckPhrase(l: Layer, side: number, vol: number) {
    const t = this.ctx.currentTime;
    const o = this.out(l, side, vol);
    const scale = [392, 440, 523, 587, 659, 784, 880]; // a pentatonic run
    let i = Math.floor(Math.random() * 4);
    for (let k = 0; k < 4 + Math.floor(Math.random() * 3); k++) {
      this.pluck(o, t + k * 0.28 + Math.random() * 0.05, scale[i]!, 1);
      i = Math.max(0, Math.min(scale.length - 1, i + (Math.random() < 0.5 ? -1 : 1) * (1 + Math.floor(Math.random() * 2))));
    }
  }
  private steps(l: Layer, side: number, vol: number) {
    const t = this.ctx.currentTime;
    const o = this.out(l, side, vol);
    const n = 3 + Math.floor(Math.random() * 4);
    for (let k = 0; k < n; k++)
      void this.sample(`step-stone-${(k + Math.floor(Math.random() * 5)) % 5}`).then((b) => {
        if (!b) return;
        const s = this.ctx.createBufferSource();
        s.buffer = b;
        s.playbackRate.value = 0.9 + Math.random() * 0.2;
        s.connect(o);
        s.start(t + k * 0.42);
      });
  }
  private clank(l: Layer, side: number, vol: number) {
    const o = this.out(l, side, vol);
    void this.sample(`clank-${Math.floor(Math.random() * 4)}`).then((b) => {
      if (!b) return;
      const s = this.ctx.createBufferSource();
      s.buffer = b;
      s.playbackRate.value = 0.6 + Math.random() * 0.4;
      s.connect(o);
      s.start();
    });
  }
}
