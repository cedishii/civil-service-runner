// Audio engine: master / music / sfx buses, CC0 sound effects, and a music manager that
// crossfades between tracks. If a track file exists in public/audio/music/ it is used (looped
// gaplessly from a decoded buffer); otherwise a built-in generative soundtrack plays.

export type Track = "menu" | "city" | "temple" | null;
export type Cue = "gameover" | "victory";

export interface AudioSettings {
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  musicMuted: boolean;
  sfxMuted: boolean;
}

/** File names to drop into apps/client/public/audio/music/ (see docs/AUDIO.md). */
export const TRACK_FILES: Record<Exclude<Track, null> | Cue, string> = {
  menu: "adventure-ambience",
  city: "urban-rush",
  temple: "relic-pursuit",
  gameover: "defeat-cue",
  victory: "victory-cue",
};

const BASE = `${import.meta.env.BASE_URL}audio`;

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  private buffers = new Map<string, Promise<AudioBuffer | null>>();
  private settings: AudioSettings = { masterVolume: 0.8, musicVolume: 0.6, sfxVolume: 0.8, musicMuted: false, sfxMuted: false };
  private track: Track = null;
  private player: MusicPlayer | null = null;
  private wanted: Track = null;

  /** Browsers only allow audio after a user gesture; call this from one. */
  unlock() {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.musicBus = this.ctx.createGain();
      this.sfxBus = this.ctx.createGain();
      this.musicBus.connect(this.master);
      this.sfxBus.connect(this.master);
      this.master.connect(this.ctx.destination);
      this.apply();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    if (this.wanted !== this.track) this.setMusic(this.wanted);
  }

  configure(s: AudioSettings) {
    this.settings = { ...s };
    this.apply();
  }

  private apply() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.settings.masterVolume, t, 0.05);
    this.musicBus.gain.setTargetAtTime(this.settings.musicMuted ? 0 : this.settings.musicVolume, t, 0.08);
    this.sfxBus.gain.setTargetAtTime(this.settings.sfxMuted ? 0 : this.settings.sfxVolume, t, 0.05);
  }

  private load(url: string): Promise<AudioBuffer | null> {
    if (!this.buffers.has(url)) {
      this.buffers.set(
        url,
        fetch(url)
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
          .then((b) => this.ctx!.decodeAudioData(b))
          .catch(() => null),
      );
    }
    return this.buffers.get(url)!;
  }

  /** Plays a sound effect. `vary` randomises pitch slightly so repeats don't sound robotic. */
  sfx(name: string, opts: { volume?: number; rate?: number; vary?: number } = {}) {
    if (!this.ctx || this.settings.sfxMuted) return;
    void this.load(`${BASE}/sfx/${name}.ogg`).then((buf) => {
      if (!buf || !this.ctx) return;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = (opts.rate ?? 1) * (1 + (Math.random() - 0.5) * (opts.vary ?? 0.08));
      const g = this.ctx.createGain();
      g.gain.value = opts.volume ?? 1;
      src.connect(g).connect(this.sfxBus);
      src.start();
    });
  }

  /** Crossfades to a track. Calling it with the current track does nothing (no restarts on revive). */
  setMusic(track: Track) {
    this.wanted = track;
    if (!this.ctx || track === this.track) return;
    this.track = track;
    const old = this.player;
    old?.stop(1.2);
    this.player = null;
    if (!track) return;
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(this.musicBus);
    const fadeIn = () => out.gain.setTargetAtTime(1, ctx.currentTime, 0.45);
    void this.load(`${BASE}/music/${TRACK_FILES[track]}.mp3`).then((buf) => {
      if (this.track !== track) return;
      this.player = buf ? new BufferPlayer(ctx, out, buf) : new GenerativePlayer(ctx, out, track);
      this.player.start();
      fadeIn();
    });
  }

  /** A short cue (defeat or victory) over a ducked music bed. */
  cue(c: Cue) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    this.musicBus.gain.setTargetAtTime(this.settings.musicMuted ? 0 : this.settings.musicVolume * 0.25, t, 0.1);
    setTimeout(() => this.apply(), 2600);
    void this.load(`${BASE}/music/${TRACK_FILES[c]}.mp3`).then((buf) => {
      const g = ctx.createGain();
      g.connect(this.sfxBus);
      if (buf) {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(g);
        src.start();
      } else playGenerativeCue(ctx, g, c);
    });
  }
}

interface MusicPlayer {
  start(): void;
  stop(fade: number): void;
}

/** Gapless loop of a decoded file. */
class BufferPlayer implements MusicPlayer {
  private src: AudioBufferSourceNode | null = null;
  constructor(private ctx: AudioContext, private out: GainNode, private buf: AudioBuffer) {}
  start() {
    this.src = this.ctx.createBufferSource();
    this.src.buffer = this.buf;
    this.src.loop = true;
    this.src.connect(this.out);
    this.src.start();
  }
  stop(fade: number) {
    const t = this.ctx.currentTime;
    this.out.gain.setTargetAtTime(0, t, fade / 4);
    this.src?.stop(t + fade + 0.2);
  }
}

// ---------- built-in generative soundtrack ----------

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

interface Song {
  bpm: number;
  bars: number[][]; // chord roots + notes per bar (MIDI)
  lead: number[]; // 32-step melody (0 = rest), repeats with variation
  style: "funk" | "tribal" | "ambient";
}

const SONGS: Record<Exclude<Track, null>, Song> = {
  // Urban Rush: bright future-funk, 128 BPM, Am – F – C – G
  city: { bpm: 128, style: "funk", bars: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], lead: [76, 0, 79, 0, 81, 0, 79, 76, 0, 74, 0, 72, 74, 0, 76, 0, 72, 0, 74, 0, 76, 0, 79, 0, 81, 79, 0, 76, 74, 0, 72, 0] },
  // Relic Pursuit: tribal drums and a mysterious D-minor pentatonic line, 120 BPM
  temple: { bpm: 120, style: "tribal", bars: [[50, 57, 62], [48, 55, 60], [46, 53, 58], [45, 52, 57]], lead: [74, 0, 0, 72, 69, 0, 67, 0, 69, 0, 72, 0, 74, 0, 0, 0, 77, 0, 76, 74, 72, 0, 69, 0, 67, 0, 69, 72, 69, 0, 0, 0] },
  // Adventure ambience: calm, warm, 92 BPM, Cmaj7 – Am7 – Fmaj7 – G
  menu: { bpm: 92, style: "ambient", bars: [[48, 64, 67, 71], [45, 60, 64, 67], [41, 57, 60, 64], [43, 59, 62, 65]], lead: [79, 0, 0, 0, 76, 0, 74, 0, 72, 0, 0, 0, 0, 0, 0, 0, 76, 0, 0, 0, 74, 0, 72, 0, 71, 0, 0, 0, 67, 0, 0, 0] },
};

class GenerativePlayer implements MusicPlayer {
  private step = 0;
  private nextTime = 0;
  private timer = 0;
  private noise: AudioBuffer;
  private song: Song;
  constructor(private ctx: AudioContext, private out: GainNode, track: Exclude<Track, null>) {
    this.song = SONGS[track];
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  start() {
    this.nextTime = this.ctx.currentTime + 0.05;
    // look-ahead scheduler: precise timing independent of frame rate, seamless looping
    this.timer = window.setInterval(() => {
      const spb = 60 / this.song.bpm / 4; // 16th notes
      while (this.nextTime < this.ctx.currentTime + 0.15) {
        this.schedule(this.step, this.nextTime, spb);
        this.nextTime += spb;
        this.step++;
      }
    }, 25);
  }
  stop(fade: number) {
    const t = this.ctx.currentTime;
    this.out.gain.setTargetAtTime(0, t, fade / 4);
    setTimeout(() => window.clearInterval(this.timer), fade * 1000 + 200);
  }

  private schedule(step: number, t: number, spb: number) {
    const s = this.song;
    const inBar = step % 16;
    const bar = Math.floor(step / 16);
    const chord = s.bars[bar % s.bars.length]!;
    const section = Math.floor(bar / 8) % 4; // 8-bar sections keep it from getting repetitive
    if (s.style === "funk") {
      if (inBar % 4 === 0) this.kick(t, 1);
      if (inBar === 4 || inBar === 12) this.snare(t, 0.5);
      if (inBar % 2 === 1) this.hat(t, inBar % 4 === 3 ? 0.18 : 0.1);
      if ([0, 3, 6, 8, 10, 14].includes(inBar)) this.bass(t, midi(chord[0]! - 12 + (inBar === 10 ? 12 : 0)), spb * 1.6, "sawtooth", 0.28);
      if (inBar === 2 || inBar === 10) this.stab(t, chord, spb * 1.2, 0.07);
      if (section !== 1) this.melody(step, t, spb, 0.1, "square");
      if (section === 3 && inBar % 2 === 0) this.pluck(t, midi(chord[(inBar / 2) % chord.length]! + 12), 0.05);
    } else if (s.style === "tribal") {
      if (inBar === 0 || inBar === 6 || inBar === 10) this.tom(t, 70, 0.9);
      if (inBar === 4 || inBar === 12) this.tom(t, 110, 0.55);
      if (inBar === 14 || (section >= 2 && inBar === 15)) this.tom(t, 150, 0.4);
      this.shaker(t, inBar % 4 === 2 ? 0.1 : 0.05);
      if (inBar === 0) this.pad(t, chord, spb * 16, 0.06);
      if (inBar % 4 === 0) this.bass(t, midi(chord[0]! - 12), spb * 3, "triangle", 0.35);
      if (section !== 0) this.melody(step, t, spb, 0.11, "triangle");
    } else {
      if (inBar === 0) this.pad(t, chord, spb * 16, 0.07);
      if (inBar % 2 === 0) this.pluck(t, midi(chord[(inBar / 2) % chord.length]! + 12), 0.035);
      if (inBar === 0 || inBar === 8) this.kick(t, 0.35);
      if (inBar % 4 === 2) this.shaker(t, 0.04);
      this.melody(step, t, spb * 1.5, 0.06, "sine");
    }
  }

  private melody(step: number, t: number, len: number, vol: number, type: OscillatorType) {
    const s = this.song;
    const i = step % s.lead.length;
    const bar = Math.floor(step / 16);
    // every other phrase answers an octave up or a fourth down
    const shift = Math.floor(bar / 4) % 3 === 2 ? 12 : Math.floor(bar / 4) % 3 === 1 ? -5 : 0;
    const n = s.lead[i]!;
    if (n) this.tone(t, midi(n + shift), len * 1.8, type, vol, 0.004, 2200);
  }

  private tone(t: number, f: number, len: number, type: OscillatorType, vol: number, attack = 0.005, cutoff = 4000) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    const filt = this.ctx.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.value = cutoff;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(filt).connect(g).connect(this.out);
    o.start(t);
    o.stop(t + len + 0.05);
  }
  private bass(t: number, f: number, len: number, type: OscillatorType, vol: number) {
    this.tone(t, f, len, type, vol, 0.004, 700);
  }
  private pluck(t: number, f: number, vol: number) {
    this.tone(t, f, 0.35, "triangle", vol, 0.002, 3000);
  }
  private stab(t: number, chord: number[], len: number, vol: number) {
    for (const n of chord) this.tone(t, midi(n + 12), len, "sawtooth", vol, 0.003, 1800);
  }
  private pad(t: number, chord: number[], len: number, vol: number) {
    for (const n of chord.slice(1)) {
      for (const det of [-6, 6]) {
        const o = this.ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = midi(n);
        o.detune.value = det;
        const f = this.ctx.createBiquadFilter();
        f.type = "lowpass";
        f.frequency.value = 900;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(vol / 2, t + len * 0.3);
        g.gain.linearRampToValueAtTime(0, t + len);
        o.connect(f).connect(g).connect(this.out);
        o.start(t);
        o.stop(t + len + 0.05);
      }
    }
  }
  private kick(t: number, vol: number) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(vol * 0.9, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + 0.32);
  }
  private tom(t: number, f: number, vol: number) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.frequency.setValueAtTime(f * 1.6, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.08);
    g.gain.setValueAtTime(vol * 0.7, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + 0.5);
    this.noiseHit(t, 0.06, 900, vol * 0.15, "lowpass");
  }
  private snare(t: number, vol: number) {
    this.noiseHit(t, 0.16, 1800, vol, "highpass");
    this.tone(t, 190, 0.1, "triangle", vol * 0.4, 0.001, 2000);
  }
  private hat(t: number, vol: number) {
    this.noiseHit(t, 0.04, 7000, vol, "highpass");
  }
  private shaker(t: number, vol: number) {
    this.noiseHit(t, 0.07, 5000, vol, "bandpass");
  }
  private noiseHit(t: number, len: number, freq: number, vol: number, type: BiquadFilterType) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(f).connect(g).connect(this.out);
    src.start(t, Math.random() * 0.5);
    src.stop(t + len + 0.02);
  }
}

/** Short built-in cues: a gentle descending phrase for defeat, a bright rising fanfare for victory. */
function playGenerativeCue(ctx: AudioContext, out: GainNode, c: Cue) {
  const notes = c === "gameover" ? [67, 64, 60, 55] : [60, 64, 67, 72, 76];
  const step = c === "gameover" ? 0.22 : 0.11;
  notes.forEach((n, i) => {
    const t = ctx.currentTime + i * step;
    for (const type of ["triangle", "square"] as OscillatorType[]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = midi(n);
      const g = ctx.createGain();
      const vol = type === "square" ? 0.05 : 0.18;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (i === notes.length - 1 ? 0.9 : 0.3));
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + 1);
    }
  });
}

export const audio = new AudioEngine();
