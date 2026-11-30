import { type MusicPlayer } from "./music";
import { Orchestra, SampleBank } from "./orchestra";
import { Ambience, type Scene } from "./ambience";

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
  private duck!: GainNode;
  private buffers = new Map<string, Promise<AudioBuffer | null>>();
  private settings: AudioSettings = { masterVolume: 0.8, musicVolume: 0.6, sfxVolume: 0.8, musicMuted: false, sfxMuted: false };
  private track: Track = null;
  private player: MusicPlayer | null = null;
  private wanted: Track = null;

  /** True once the browser lets audio play (after a tap on the web; at launch in the Android app). */
  get running(): boolean {
    return this.ctx?.state === "running";
  }

  /** Browsers only allow audio after a user gesture; call this from one. */
  unlock() {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.musicBus = this.ctx.createGain();
      this.sfxBus = this.ctx.createGain();
      // loud but clean: glue compressor -> makeup gain -> brick-wall limiter, then a duck that dips
      // the music under big sound effects so jumps, crashes and coins always cut through
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -20;
      comp.knee.value = 8;
      comp.ratio.value = 3;
      comp.attack.value = 0.004;
      comp.release.value = 0.18;
      const makeup = this.ctx.createGain();
      makeup.gain.value = 1.0;
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -1.5;
      limiter.knee.value = 0;
      limiter.ratio.value = 20;
      limiter.attack.value = 0.001;
      limiter.release.value = 0.08;
      this.duck = this.ctx.createGain();
      this.musicBus.connect(comp).connect(makeup).connect(limiter).connect(this.duck).connect(this.master);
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

  private amb: Ambience | null = null;
  /** The district soundscape under the music (null = none). Crossfades between scenes. */
  ambience(scene: Scene | null) {
    if (!this.ctx) return;
    if (!this.amb && scene) this.amb = new Ambience(this.ctx, this.sfxBus, (n) => this.load(`${BASE}/sfx/${n}.ogg`), document.documentElement.classList.contains("native") || (navigator.hardwareConcurrency ?? 8) <= 6);
    this.amb?.set(scene);
  }
  ambienceTick() {
    this.amb?.tick();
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
  private playing = new Map<string, number>();
  sfx(name: string, opts: { volume?: number; rate?: number; vary?: number } = {}) {
    if (!this.ctx || this.settings.sfxMuted) return;
    // at most 3 copies of the same sound at once: layered effects stay clear, never a smear
    if ((this.playing.get(name) ?? 0) >= 3) return;
    void this.load(`${BASE}/sfx/${name}.ogg`).then((buf) => {
      if (!buf || !this.ctx) return;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      this.playing.set(name, (this.playing.get(name) ?? 0) + 1);
      src.onended = () => this.playing.set(name, Math.max(0, (this.playing.get(name) ?? 1) - 1));
      src.playbackRate.value = (opts.rate ?? 1) * (1 + (Math.random() - 0.5) * (opts.vary ?? 0.04));
      const g = this.ctx.createGain();
      g.gain.value = opts.volume ?? 1;
      src.connect(g).connect(this.sfxBus);
      src.start();
      // big effects briefly dip the music so they're always heard
      if ((opts.volume ?? 1) >= 0.55 && this.duck) {
        const t = this.ctx.currentTime;
        this.duck.gain.cancelScheduledValues(t);
        this.duck.gain.setTargetAtTime(0.7, t, 0.01);
        this.duck.gain.setTargetAtTime(1, t + 0.12, 0.12);
      }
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
    this.intensity = 0;
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(this.musicBus);
    const fadeIn = () => out.gain.setTargetAtTime(1, ctx.currentTime, 0.45);
    // the soundtrack is composed and arranged live on recorded instrument samples (orchestra.ts)
    this.bank ??= new SampleBank(ctx);
    // phones (the app, or any device with few cores) get the lighter arrangement
    const lite = document.documentElement.classList.contains("native") || (navigator.hardwareConcurrency ?? 8) <= 6;
    const player = new Orchestra(ctx, out, track, this.bank, undefined, lite);
    this.player = player;
    void player.whenReady().then(() => {
      if (this.player !== player) return;
      player.setLevel(this.intensity);
      player.start();
      fadeIn();
    });
  }
  private bank: SampleBank | null = null;
  /** Loads a mode's instruments ahead of time (the lobby calls this so a run starts with music). */
  preload(track: Exclude<Track, null>) {
    if (!this.ctx) return;
    this.bank ??= new SampleBank(this.ctx);
    void new Orchestra(this.ctx, this.ctx.createGain(), track, this.bank).whenReady();
  }

  private intensity = 0;
  /** How intense the run is, 0 (calm) .. 4 (full). The music builds toward it on bar lines. */
  setIntensity(level: number) {
    this.intensity = level;
    this.player?.setLevel?.(level);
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
      } else {
        // recorded CC0 jingles (Kenney Music Jingles) unless the owner drops in their own cue files
        void this.load(`${BASE}/sfx/${c}.ogg`).then((jb) => {
          if (!jb) return playGenerativeCue(ctx, g, c);
          const src = ctx.createBufferSource();
          src.buffer = jb;
          g.gain.value = 0.8;
          src.connect(g);
          src.start();
        });
      }
    });
  }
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

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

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
