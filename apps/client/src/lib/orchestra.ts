/**
 * The soundtrack: original compositions played live on recorded instrument samples (FluidR3 GM,
 * CC BY 3.0: piano, trumpet, trombone, brass section, French horn, strings, pizzicato, muted and
 * overdriven guitar, finger bass, timpani, taiko), arranged in real time so the music follows the run.
 *
 * Each mode has its own song: "Neon City Run" is urban funk in E dorian (piano, funk guitar, slap-
 * style bass, brass call-and-response, a hard groove); "The Lost Relic" is a cinematic chase in D
 * harmonic minor (piano, strings, horns, brass, taiko and timpani). Both have a four-phrase form
 * (verse, hook, bridge, hook) with composed melodies, and the arrangement escalates by level:
 *
 *   0  countdown: the theme alone on piano
 *   1  early run: theme, bass, light drums, strings pad
 *   2  mid run: brass enters with call-and-response riffs, piano arpeggios, full groove
 *   3  long run: piano in fast repeated-note figures and runs, string ostinato, guitars, a key lift
 *   4  extended: brass takes the theme, piano octaves and cascades, climactic builds, faster tempo
 *   5  beyond: everything, another key lift and tempo push, a breakdown-and-rebuild every cycle
 *
 * Levels change on phrase boundaries, so the music builds like an arrangement, not a volume knob.
 */
import type { MusicPlayer } from "./music";

type Inst = "piano" | "trumpet" | "trombone" | "brass" | "strings" | "pizz" | "mguitar" | "dguitar" | "bass" | "timpani" | "taiko" | "horn" | "epiano" | "choir" | "voice" | "harp" | "cguitar";
export type Style = "city" | "temple" | "menu";

const INST_BASE = `${import.meta.env.BASE_URL}audio/inst`;
/** decoded samples are cut to what the score needs (and made mono) to keep memory low on phones */
const TRIM: Record<Inst, number> = { piano: 2.4, strings: 2.2, horn: 1.8, brass: 1.4, trumpet: 1.4, trombone: 1.4, pizz: 0.8, mguitar: 0.5, dguitar: 1.2, bass: 1.0, timpani: 1.8, taiko: 1.4, epiano: 2.0, choir: 2.2, voice: 0.9, harp: 1.4, cguitar: 1.0 };
const RANGE: Record<Inst, [number, number]> = { piano: [36, 98], trumpet: [54, 86], trombone: [36, 74], brass: [48, 86], strings: [36, 95], pizz: [36, 86], mguitar: [40, 82], dguitar: [40, 82], bass: [24, 62], timpani: [36, 59], taiko: [36, 59], horn: [36, 74], epiano: [48, 86], choir: [48, 81], voice: [54, 83], harp: [48, 92], cguitar: [48, 83] };
const RELEASE: Record<Inst, number> = { piano: 0.35, trumpet: 0.08, trombone: 0.1, brass: 0.12, strings: 0.35, pizz: 0.15, mguitar: 0.04, dguitar: 0.12, bass: 0.06, timpani: 0.8, taiko: 0.6, horn: 0.25, epiano: 0.3, choir: 0.45, voice: 0.08, harp: 0.4, cguitar: 0.15 };
const ATTACK: Partial<Record<Inst, number>> = { strings: 0.05, horn: 0.03, choir: 0.18 };
const MIX: Record<Inst, number> = { piano: 0.78, trumpet: 0.48, trombone: 0.42, brass: 0.4, strings: 0.36, pizz: 0.36, mguitar: 0.34, dguitar: 0.14, bass: 0.5, timpani: 0.36, taiko: 0.42, horn: 0.4, epiano: 0.34, choir: 0.42, voice: 0.3, harp: 0.34, cguitar: 0.26 };
const SEND: Record<Inst, number> = { piano: 0.18, trumpet: 0.16, trombone: 0.14, brass: 0.18, strings: 0.32, pizz: 0.2, mguitar: 0.05, dguitar: 0.08, bass: 0.02, timpani: 0.3, taiko: 0.25, horn: 0.34, epiano: 0.2, choir: 0.45, voice: 0.25, harp: 0.3, cguitar: 0.12 };
/** low cut per instrument: everything except the bass section keeps out of the sub range */
const LOWCUT: Partial<Record<Inst, number>> = { piano: 60, trumpet: 180, trombone: 80, brass: 110, strings: 38, pizz: 70, mguitar: 150, dguitar: 90, horn: 70, epiano: 90, choir: 120, voice: 220, harp: 110, cguitar: 140 };
/** tempo-synced echo (a dotted eighth) for the lead and plucked parts */
const ECHO: Partial<Record<Inst, number>> = { trumpet: 0.16, cguitar: 0.26, harp: 0.2, voice: 0.22, epiano: 0.08, horn: 0.08 };

// ---------- samples ----------

export class SampleBank {
  private sets = new Map<Inst, Promise<void>>();
  private bufs = new Map<Inst, { notes: number[]; map: Map<number, AudioBuffer> }>();
  private manifest: Promise<Record<string, number[]>> | null = null;
  constructor(private ctx: BaseAudioContext) {}
  private getManifest() {
    return (this.manifest ??= fetch(`${INST_BASE}/manifest.json`).then((r) => r.json() as Promise<Record<string, number[]>>).catch(() => ({}) as Record<string, number[]>));
  }
  load(insts: Inst[]): Promise<void> {
    return Promise.all(
      insts.map((inst) => {
        let p = this.sets.get(inst);
        if (!p) {
          p = this.getManifest().then(async (man) => {
            const notes = man[inst] ?? [];
            const map = new Map<number, AudioBuffer>();
            await Promise.all(
              notes.map(async (n) => {
                try {
                  const r = await fetch(`${INST_BASE}/${inst}/${n}.mp3`);
                  if (!r.ok) return;
                  const raw = await this.ctx.decodeAudioData(await r.arrayBuffer());
                  map.set(n, this.trim(raw, TRIM[inst]));
                } catch {
                  /* a missing note falls back to its neighbour */
                }
              }),
            );
            this.bufs.set(inst, { notes: [...map.keys()].sort((a, b) => a - b), map });
          });
          this.sets.set(inst, p);
        }
        return p;
      }),
    ).then(() => undefined);
  }
  private trim(b: AudioBuffer, secs: number): AudioBuffer {
    const len = Math.min(b.length, Math.round(secs * b.sampleRate));
    const out = this.ctx.createBuffer(1, len, b.sampleRate);
    const o = out.getChannelData(0);
    const chans = Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c));
    const fade = Math.min(len, Math.round(0.05 * b.sampleRate));
    for (let i = 0; i < len; i++) {
      let v = 0;
      for (const ch of chans) v += ch[i]!;
      o[i] = (v / chans.length) * (i > len - fade ? (len - i) / fade : 1);
    }
    return out;
  }
  /** nearest sample at or below the note when possible (shifting up sounds more natural) */
  pick(inst: Inst, note: number): { buf: AudioBuffer; rate: number } | null {
    const s = this.bufs.get(inst);
    if (!s || !s.notes.length) return null;
    let best = s.notes[0]!;
    for (const n of s.notes) if (Math.abs(n - note) < Math.abs(best - note) || (Math.abs(n - note) === Math.abs(best - note) && n < best)) best = n;
    return { buf: s.map.get(best)!, rate: Math.pow(2, (note - best) / 12) };
  }
}

// ---------- the written music ----------

const NOTE: Record<string, number> = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
type Ev = { at: number; n: number | null; len: number };
/** "E5:2 -:1 G5:3" → notes with positions in sixteenths (two bars = 32) */
function line(src: string): Ev[] {
  const out: Ev[] = [];
  let at = 0;
  for (const tok of src.split(/\s+/).filter((t) => t && t !== "|")) {
    const [name, l] = tok.split(":");
    const len = Number(l);
    if (name === "-") out.push({ at, n: null, len });
    else {
      const m = /^([A-G][#b]?)(\d)$/.exec(name!)!;
      out.push({ at, n: NOTE[m[1]!]! + 12 * (Number(m[2]) + 1), len });
    }
    at += len;
  }
  if (at !== 32) throw new Error(`motif is ${at} sixteenths: ${src}`);
  return out;
}
type Chord = { root: number; tones: number[]; minor: boolean };
const Q: Record<string, number[]> = { m7: [0, 3, 7, 10], "7": [0, 4, 7, 10], maj7: [0, 4, 7, 11], M: [0, 4, 7], m: [0, 3, 7], m7b5: [0, 3, 6, 10], sus: [0, 5, 7] };
function chord(name: string): Chord {
  const m = /^([A-G][#b]?)(.*)$/.exec(name)!;
  const q = m[2] === "" ? "M" : m[2]!;
  const tones = Q[q]!;
  return { root: 36 + NOTE[m[1]!]!, tones, minor: tones[1] === 3 };
}
interface Phrase {
  kind: "verse" | "hook" | "bridge";
  chords: Chord[];
  motifs: Ev[][];
}
interface Song {
  bpm: number;
  scale: number[]; // pitch classes of the mode, for runs
  phrases: Phrase[];
  insts: Inst[];
  verb: number; // reverb length (s)
}
const phrase = (kind: Phrase["kind"], chords: string, motifs: string[]): Phrase => ({ kind, chords: chords.split(" ").map(chord), motifs: motifs.map(line) });

const CITY_SONG: Song = {
  bpm: 124,
  scale: [4, 6, 7, 9, 11, 1, 2], // E dorian
  verb: 1.3,
  insts: ["piano", "trumpet", "trombone", "brass", "strings", "pizz", "mguitar", "dguitar", "bass", "epiano", "voice", "cguitar"],
  phrases: [
    phrase("verse", "Em7 A7 Em7 A7 Cmaj7 D Em7 B7", [
      "E5:2 -:1 E5:1 G5:2 A5:2 B5:3 A5:1 G5:2 E5:2 | C#5:2 E5:2 -:2 A4:2 C#5:3 E5:5",
      "E5:2 -:1 E5:1 G5:2 A5:2 B5:3 D6:1 B5:2 A5:2 | G5:2 A5:2 C#6:2 A5:2 E5:8",
      "G5:3 E5:3 C5:2 D5:2 E5:2 G5:4 | F#5:3 D5:3 A4:2 F#5:2 E5:2 D5:4",
      "E5:2 G5:2 B5:2 E6:2 D6:2 B5:2 G5:2 E5:2 | D#5:4 F#5:4 A5:4 B5:4",
    ]),
    phrase("hook", "Cmaj7 D Bm7 Em7 Cmaj7 D B7 B7", [
      "E6:3 D6:1 -:2 B5:2 C6:2 B5:2 G5:4 | F#5:2 A5:2 D6:4 C6:2 B5:2 A5:4",
      "B5:3 A5:1 -:2 F#5:2 D5:2 F#5:2 B5:4 | E6:2 D6:2 B5:2 G5:2 E5:8",
      "E6:3 D6:1 -:2 B5:2 C6:2 B5:2 G5:4 | A5:2 B5:2 D6:2 E6:2 F#6:8",
      "F#6:2 E6:2 D#6:2 B5:2 A5:2 F#5:2 D#5:2 B4:2 | -:4 B4:2 D#5:2 F#5:2 A5:2 B5:4",
    ]),
    phrase("bridge", "Am7 D7 Gmaj7 Cmaj7 F#m7b5 B7 Em7 B7", [
      "A5:4 C6:2 E6:2 -:2 D6:2 C6:2 A5:2 | F#5:4 A5:2 C6:2 D6:4 -:4",
      "B5:4 D6:2 F#6:2 -:2 E6:2 D6:2 B5:2 | G5:4 B5:2 E6:2 C6:8",
      "A5:3 C6:3 E5:2 A5:3 F#5:5 | D#5:3 F#5:3 A5:2 B5:8",
      "G5:2 F#5:2 E5:2 B4:2 E5:2 G5:2 B5:4 | A5:2 G5:2 F#5:2 D#5:2 F#5:8",
    ]),
  ],
};
CITY_SONG.phrases.push(CITY_SONG.phrases[1]!);

const TEMPLE_SONG: Song = {
  bpm: 138,
  scale: [2, 4, 5, 7, 9, 10, 1], // D harmonic minor
  verb: 2.4,
  insts: ["piano", "strings", "pizz", "horn", "trumpet", "trombone", "brass", "timpani", "taiko", "choir", "harp"],
  phrases: [
    phrase("verse", "Dm Bb Gm A Dm F C A7", [
      "D5:4 A4:2 D5:2 F5:4 E5:2 D5:2 | D5:3 C5:1 Bb4:4 F5:8",
      "G5:4 F5:2 E5:2 D5:4 Bb4:2 G4:2 | A4:3 C#5:1 E5:4 A5:8",
      "D5:2 E5:2 F5:4 A5:4 G5:2 F5:2 | F5:3 G5:1 A5:4 C6:8",
      "C6:2 Bb5:2 A5:2 G5:2 E5:4 C5:4 | C#5:2 E5:2 G5:2 Bb5:2 A5:8",
    ]),
    phrase("hook", "Dm C Bb A Gm Bb Asus A", [
      "A5:6 F5:2 D6:8 | C6:4 G5:2 E5:2 C6:8",
      "D6:4 Bb5:2 F5:2 D6:4 C6:2 Bb5:2 | A5:4 C#6:4 E6:8",
      "Bb5:6 G5:2 D6:8 | D6:4 F6:2 D6:2 Bb5:8",
      "A5:2 D6:2 E6:2 D6:2 A5:4 G5:4 | E5:2 C#5:2 E5:2 G5:2 A5:8",
    ]),
    phrase("bridge", "Bb F Gm Dm Bb C A A", [
      "F5:2 Bb5:2 D6:4 C6:2 Bb5:2 A5:4 | A5:4 F5:2 C5:2 F5:8",
      "G5:2 Bb5:2 D6:4 C6:2 Bb5:2 G5:4 | F5:4 E5:2 D5:2 A4:8",
      "Bb4:2 D5:2 F5:2 Bb5:2 A5:2 F5:2 D5:4 | C5:2 E5:2 G5:2 C6:2 Bb5:2 G5:2 E5:4",
      "A5:2 G5:2 F5:2 E5:2 D5:2 C#5:2 Bb4:2 A4:2 | C#5:2 E5:2 A5:4 E6:8",
    ]),
  ],
};
TEMPLE_SONG.phrases.push(TEMPLE_SONG.phrases[1]!);

const MENU_SONG: Song = {
  bpm: 96,
  scale: [7, 9, 11, 0, 2, 4, 6],
  verb: 1.8,
  insts: ["piano", "strings", "pizz", "harp"],
  phrases: [
    phrase("verse", "Gmaj7 Em7 Cmaj7 D Gmaj7 Em7 Am7 D", [
      "D5:4 B4:2 D5:2 G5:4 F#5:2 E5:2 | E5:6 D5:2 B4:8",
      "C5:4 E5:2 G5:2 B5:4 A5:2 G5:2 | A5:6 F#5:2 D5:8",
      "D5:4 B4:2 D5:2 G5:4 A5:2 B5:2 | B5:6 A5:2 G5:4 E5:4",
      "C5:2 E5:2 A5:4 G5:2 E5:2 C5:4 | D5:4 F#5:4 A5:4 D6:4",
    ]),
  ],
};

/** short brass answers (sixteenth offset, interval above the chord root, length): written, then varied */
const RIFFS: [number, number, number][][] = [
  [[0, 7, 1], [1, 10, 1], [2, 12, 2], [4, 10, 1], [5, 7, 1], [6, 12, 2]],
  [[0, 12, 2], [2, 12, 1], [3, 15, 1], [4, 12, 2], [6, 10, 2]],
  [[0, 0, 1], [1, 3, 1], [2, 5, 1], [3, 7, 1], [4, 10, 2], [6, 12, 2]],
  [[2, 7, 2], [4, 12, 3], [7, 10, 1]],
  [[0, 12, 1], [1, 10, 1], [2, 7, 1], [3, 5, 1], [4, 7, 4]],
  [[0, 7, 2], [3, 7, 1], [4, 10, 2], [6, 12, 1], [7, 14, 1]],
  [[0, 15, 1], [1, 14, 1], [2, 12, 2], [4, 10, 1], [5, 12, 3]],
  [[1, 7, 1], [2, 12, 1], [3, 7, 1], [4, 12, 1], [5, 15, 1], [6, 12, 2]],
];

function mulberry(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- the player ----------

export class Orchestra implements MusicPlayer {
  private song: Song;
  private bus: Record<Inst, GainNode>;
  private drums: GainNode;
  private verb: ConvolverNode;
  private noise: AudioBuffer;
  private bar = 0;
  private barStart = 0;
  private level = 0;
  private wanted = 0;
  private lift = 0; // semitones the key has been raised
  private peak = 0;
  private tempo = 1;
  private timer: ReturnType<typeof setInterval> | null = null;
  private stopped = false;
  private ready: Promise<void>;
  private seed = Math.floor(Math.random() * 1e9);
  private lite = false;
  private echo: DelayNode;
  /** QA only: notes played per instrument at each level */
  stats: Record<number, Partial<Record<Inst, number>>> | null = null;

  constructor(
    private ctx: BaseAudioContext,
    private out: AudioNode,
    private style: Style,
    private bank: SampleBank,
    /** offline renders pass the level over time; the game calls setLevel instead */
    private levelAt?: (t: number) => number,
    lite = false,
  ) {
    this.song = style === "city" ? CITY_SONG : style === "temple" ? TEMPLE_SONG : MENU_SONG;
    // the GM samples are recorded quietly: bring the whole score up to the game's music level
    const master = ctx.createGain();
    master.gain.value = style === "menu" ? 5.5 : style === "temple" ? 2.9 : 2.5;
    master.connect(out);
    out = master;
    // a bright, dry-ish room for the city, a big hall for the ruins
    this.verb = ctx.createConvolver();
    // phones get a lighter arrangement: every layer stays, but a shorter room and the fast sixteenth-note
    // ostinatos, hats and shakers in eighths
    this.lite = lite;
    this.verb.buffer = this.impulse(lite ? Math.min(1.0, this.song.verb) : this.song.verb);
    const wet = ctx.createGain();
    wet.gain.value = style === "temple" ? 0.5 : 0.32;
    this.verb.connect(wet).connect(out);
    const tone = ctx.createBiquadFilter(); // keep the low end clean
    tone.type = "highpass";
    tone.frequency.value = 32;
    const shelf = ctx.createBiquadFilter(); // and in proportion: bass and drums support, the melody leads
    shelf.type = "lowshelf";
    shelf.frequency.value = 140;
    shelf.gain.value = -4;
    tone.connect(shelf).connect(out);
    // a dotted-eighth echo, darkened on every repeat, places the leads in space
    this.echo = ctx.createDelay(2);
    const fb = ctx.createGain();
    fb.gain.value = 0.3;
    const dark = ctx.createBiquadFilter();
    dark.type = "lowpass";
    dark.frequency.value = 2800;
    this.echo.connect(dark).connect(fb).connect(this.echo);
    const echoOut = ctx.createGain();
    echoOut.gain.value = 0.55;
    dark.connect(echoOut).connect(tone);
    this.bus = {} as Record<Inst, GainNode>;
    for (const inst of Object.keys(MIX) as Inst[]) {
      const g = ctx.createGain();
      g.gain.value = MIX[inst];
      let into: AudioNode = tone;
      const cut = LOWCUT[inst];
      if (cut) {
        const hp = ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = cut;
        hp.connect(tone);
        into = hp;
      }
      g.connect(into);
      const s = ctx.createGain();
      s.gain.value = SEND[inst];
      g.connect(s).connect(this.verb);
      const e = ECHO[inst];
      if (e) {
        const es = ctx.createGain();
        es.gain.value = e;
        g.connect(es).connect(this.echo);
      }
      this.bus[inst] = g;
    }
    this.drums = ctx.createGain();
    this.drums.gain.value = 0.9;
    this.drums.connect(tone);
    const ds = ctx.createGain();
    ds.gain.value = 0.08;
    this.drums.connect(ds).connect(this.verb);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.ready = bank.load(this.song.insts);
  }

  whenReady() {
    return this.ready;
  }

  /** offline renders: schedule everything from `t` up to `until` in one go (after whenReady) */
  render(t: number, until: number) {
    this.barStart = t;
    this.scheduleUntil(until);
  }
  start() {
    void this.ready.then(() => {
      if (this.stopped || this.levelAt) return;
      this.barStart = this.ctx.currentTime + 0.1;
      this.timer = setInterval(() => this.scheduleUntil(this.ctx.currentTime + 0.35), 50);
      this.scheduleUntil(this.ctx.currentTime + 0.35);
    });
  }
  stop(fade: number) {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    const g = this.out as GainNode;
    if (g.gain) g.gain.setTargetAtTime(0, this.ctx.currentTime, Math.max(0.05, fade / 3));
    setTimeout(() => (this.out as AudioNode).disconnect(), fade * 1000 + 500);
  }
  setLevel(level: number) {
    this.wanted = this.style === "menu" ? 0 : Math.max(0, Math.min(5, level));
  }

  private get beat() {
    return 60 / (this.song.bpm * this.tempo);
  }
  /** Schedules whole bars ahead of `until` (call often; it only schedules what's due). */
  scheduleUntil(until: number) {
    while (!this.stopped && this.barStart < until) {
      const barLen = this.beat * 4;
      this.playBar(this.bar, this.barStart);
      this.barStart += barLen;
      this.bar++;
    }
  }

  private playBar(bar: number, t0: number) {
    const song = this.song;
    const inPhrase = bar % 8;
    const phraseIdx = Math.floor(bar / 8);
    if (inPhrase === 0) {
      // arrangement changes land on phrase boundaries
      const target = this.levelAt ? this.levelAt(t0) : this.wanted;
      const prev = this.level;
      this.level = target;
      // a key lift each time the run reaches a new high (not when a question briefly calms things)
      if (target > this.peak && target >= 3) this.lift = Math.min(4, this.lift + (target >= 5 ? 2 : 1));
      this.peak = Math.max(this.peak, target);
      if (target === 0) this.peak = this.lift = 0;
      void prev;
      this.tempo = 1 + Math.max(0, this.level - 2) * 0.04;
    }
    const L = this.level;
    const ph = song.phrases[phraseIdx % song.phrases.length]!;
    const cycle = Math.floor(phraseIdx / song.phrases.length);
    const rnd = mulberry(this.seed + phraseIdx * 977 + inPhrase * 31);
    const ch = ph.chords[inPhrase]!;
    const root = ch.root + this.lift;
    const motif = ph.motifs[Math.floor(inPhrase / 2)]!;
    const half = inPhrase % 2; // first or second bar of the two-bar motif
    const melody = motif.filter((e) => e.n !== null && e.at >= half * 16 && e.at < half * 16 + 16).map((e) => ({ at: e.at - half * 16, n: e.n! + this.lift, len: e.len }));
    const s16 = this.beat / 4;
    // a light swing on the off sixteenths in the city; the ruins stay straight and driving
    const swing = this.style === "city" ? 0.12 : 0;
    const at = (step: number) => t0 + (step + (Number.isInteger(step) && step % 2 === 1 ? swing : 0)) * s16;
    this.echo.delayTime.setValueAtTime(Math.min(1.9, this.beat * 0.75), t0);
    // the phrase breathes: the bridge starts softer, every phrase swells toward its end
    const dyn = (ph.kind === "bridge" ? 0.78 : ph.kind === "hook" ? 1 : 0.9) * (0.86 + inPhrase * 0.02);
    // every second cycle at level 5 the bridge becomes a breakdown: drums out, piano alone, then a rebuild
    const breakdown = L >= 5 && ph.kind === "bridge" && cycle % 2 === 1 && inPhrase < 4;
    // strip back before the drop: kick, sub and bass sit out the last half bar of a phrase
    const dropout = L >= 2 && inPhrase === 7;
    // variety: in the verse the lead rests for a bar and the counter-melody and chops take over
    const restLead = L >= 3 && ph.kind === "verse" && inPhrase === 5;

    if (this.style === "menu") return this.menuBar(melody, root, ch, at, dyn, inPhrase);

    const city = this.style === "city";
    // ---- melody: who carries the theme depends on the level ----
    const lead: Inst[] = L <= 1 ? ["piano"] : L === 2 ? (ph.kind === "hook" ? ["trumpet"] : city ? ["piano"] : ["horn"]) : L === 3 ? (city ? ["piano", "trumpet"] : ["strings", "piano"]) : city ? ["brass", "trumpet"] : ["brass", "strings"];
    for (const e of restLead ? [] : melody) {
      for (const inst of lead) {
        if (inst === "piano" && L >= 3) continue; // at 3+ the piano plays its own repeated-note version below
        const n = this.fit(inst, e.n);
        this.note(inst, n, at(e.at), e.len * s16 * (inst === "strings" || inst === "horn" ? 1.05 : 0.92), 0.85 * dyn);
        if (inst === "brass" && L >= 4) this.note("horn", this.fit("horn", n - 12), at(e.at), e.len * s16, 0.6 * dyn);
      }
    }

    // ---- piano: from a plain theme to fast repeated notes, runs and cascades ----
    this.pianoBar(L, melody, root, ch, at, s16, dyn, inPhrase, rnd, breakdown);

    // ---- brass call and response (level 2+), stabs (3+) ----
    if (L >= 2 && !breakdown) {
      const holdsLong = half === 1; // the theme holds its long note in the motif's second bar
      if (holdsLong) {
        const call = RIFFS[Math.floor(rnd() * RIFFS.length)]!;
        const answer = RIFFS[(RIFFS.indexOf(call) + 1 + Math.floor(rnd() * 3)) % RIFFS.length]!;
        const quality = (i: number) => (ch.minor || (city && rnd() < 0.3) ? i : i === 3 ? 4 : i === 15 ? 16 : i);
        const play = (inst: Inst, cell: [number, number, number][], from: number, octave: number, vel: number) =>
          cell.forEach(([st, iv, len], k) => {
            const n = this.fit(inst, root + 12 * octave + quality(iv));
            const last = k === cell.length - 1;
            const fall = last && L >= 3 && rnd() < 0.4;
            this.note(inst, n, at(from + st), len * s16 * 0.9, vel * (k === 0 ? 1 : 0.85), { fall, rip: k === 0 && L >= 3 && rnd() < 0.5 });
          });
        // the trumpet calls, the trombones answer an octave down; at level 4 the whole section answers
        if (lead.includes("trumpet") || lead.includes("brass")) play("trombone", answer, 8, 1, 0.75 * dyn);
        else {
          play("trumpet", call, 4, 2, 0.8 * dyn);
          play(L >= 4 ? "brass" : "trombone", answer, 10, 1, 0.7 * dyn);
        }
      } else if (L >= 3) {
        // offbeat stabs on the chord
        for (const st of city ? [6, 14] : [0, 10]) for (const iv of ch.tones.slice(0, 3)) this.note("brass", this.fit("brass", root + 24 + iv), at(st), s16 * (city ? 1.2 : 3), 0.55 * dyn);
      }
    }

    // ---- strings ----
    if (!breakdown) {
      if (L >= 1 && L <= 2) for (const iv of ch.tones.slice(0, 3)) this.note("strings", this.fit("strings", root + 24 + iv), at(0), this.beat * 4 * 1.02, (city ? 0.35 : 0.55) * dyn);
      if (L >= 2 && !city) for (let st = 0; st < 16; st += 2) this.note("pizz", root + 12 + (st % 4 === 0 ? 0 : 7), at(st), s16, 0.6 * dyn);
      if (L >= 3) {
        // driving string ostinato in sixteenths
        const tones = [0, 7, 12, ch.tones[1]! + 12];
        for (let st = 0; st < 16; st += this.lite ? 2 : 1) this.note("strings", this.fit("strings", root + 24 + tones[st % 4]!), at(st), s16 * 0.6, (st % 4 === 0 ? 0.5 : 0.32) * dyn);
      }
      if (L >= 4 && !city) for (const iv of [0, 12]) this.note("strings", this.fit("strings", root + 12 + iv), at(0), this.beat * 4, 0.45 * dyn);
    }

    // ---- bass, guitars, drums ----
    if (city) this.cityRhythm(L, root, ch, at, s16, dyn, inPhrase, rnd, breakdown, dropout);
    else this.templeRhythm(L, root, at, s16, dyn, inPhrase, breakdown, dropout);

    // ---- harmony, counter-melody, vocal colour and texture ----
    this.colourBar(L, melody, root, ch, at, s16, dyn, inPhrase, rnd, breakdown, restLead);

    // ---- phrase landmarks: builds into the next phrase and a hit when it lands ----
    if (L >= 2 && inPhrase === 7) this.build(L, at, s16, root, t0);
    if (L >= 2 && inPhrase === 0 && bar > 0) this.impact(at(0), L);
    if (L >= 3 && inPhrase === 0 && bar > 0) this.hit(at(0), root, city);
  }

  private pianoBar(L: number, melody: { at: number; n: number; len: number }[], root: number, ch: Chord, at: (s: number) => number, s16: number, dyn: number, inPhrase: number, rnd: () => number, breakdown: boolean) {
    const P = (n: number, step: number, len: number, vel: number) => this.note("piano", this.fit("piano", n), at(step), len * s16, vel * dyn);
    const lhRoot = root + 12 >= 48 ? root : root + 12;
    if (L <= 1) {
      // the theme, plainly, over a broken-chord left hand
      for (const e of melody) P(e.n, e.at, e.len, L === 0 ? 0.8 : 0.72);
      if (L === 0) {
        P(lhRoot, 0, 8, 0.62);
        P(lhRoot + 7, 8, 8, 0.52);
      } else {
        const pat = [0, 7, 12, ch.tones[1]! + 12, 7, 12, ch.tones[1]! + 12, 12];
        pat.forEach((iv, k) => P(lhRoot + iv, k * 2, 2, k === 0 ? 0.55 : 0.38));
      }
      return;
    }
    if (L === 2) {
      // sixteenth-note arpeggios climbing and falling through the chord, octaves in the left hand
      const tones: number[] = [];
      for (let o = 0; o < 3; o++) for (const iv of ch.tones) tones.push(root + 24 + o * 12 + iv);
      const up = tones.slice(0, 8);
      const seq = [...up, ...up.slice().reverse()];
      seq.forEach((n, st) => P(n, st, 1, st % 4 === 0 ? 0.48 : 0.34));
      for (const st of [0, 8]) {
        P(lhRoot, st, 4, 0.5);
        P(lhRoot + 12, st, 4, 0.4);
      }
      return;
    }
    // level 3+: the theme as fast repeated notes in octaves (the signature of the chase), jumping
    // left-hand octaves, and runs and cascades at the phrase ends
    const runBar = inPhrase === 7 || (L >= 4 && inPhrase === 3) || (L >= 5 && inPhrase % 2 === 1 && rnd() < 0.5);
    if (!runBar) {
      for (const e of melody) {
        for (let k = 0; k < e.len; k++) {
          const st = e.at + k;
          const n = L >= 4 && k % 2 === 1 ? e.n + 12 : e.n; // flicking between the note and its octave
          P(n, st, 1, k === 0 ? 0.78 : 0.48);
          if (L >= 4 && k === 0) P(e.n - 12, st, 1, 0.55);
        }
      }
      // where the theme rests, a quick turn on the chord
      if (!melody.length || melody[melody.length - 1]!.at + melody[melody.length - 1]!.len < 12) for (let st = 12; st < 16; st++) P(root + 36 + ch.tones[st % ch.tones.length]!, st, 1, 0.42);
    } else {
      // a run: up the chord in sixteenths, then a cascade down the scale in thirty-seconds
      const tones: number[] = [];
      for (let o = 0; o < 3; o++) for (const iv of ch.tones) tones.push(root + 24 + o * 12 + iv);
      for (let st = 0; st < 8; st++) P(tones[st]!, st, 1, 0.5 + st * 0.03);
      const scale: number[] = [];
      const top = tones[Math.min(tones.length - 1, 9)]! + 5;
      for (let n = top; scale.length < 16; n--) if (this.song.scale.includes(((n - this.lift) % 12 + 12) % 12)) scale.push(n);
      scale.forEach((n, k) => this.note("piano", this.fit("piano", n), at(8 + k * 0.5), s16 * 0.6, (0.7 - k * 0.015) * dyn));
    }
    // jumping left hand: low octave on the beat, chord on the off-beat
    for (let st = 0; st < 16; st += 2) {
      if (st % 4 === 0) {
        P(lhRoot - 12 >= 36 ? lhRoot - 12 : lhRoot, st, 2, 0.58);
        P(lhRoot, st, 2, 0.45);
      } else for (const iv of ch.tones.slice(1, 3)) P(lhRoot + 12 + iv, st, 1, breakdown ? 0.3 : 0.36);
    }
  }

  private cityRhythm(L: number, root: number, ch: Chord, at: (s: number) => number, s16: number, dyn: number, inPhrase: number, rnd: () => number, breakdown: boolean, dropout: boolean) {
    // funk bass: syncopated, octave pops and chromatic approach notes into the next chord
    const r = root < 36 ? root + 12 : root;
    if (L >= 1 && !breakdown) {
      const lines: [number, number, number][][] = [
        [[0, 0, 2], [3, 12, 1], [6, 7, 1], [8, 0, 2], [10, 12, 1], [11, 10, 1], [14, 7, 1], [15, 11, 1]],
        [[0, 0, 3], [4, 12, 1], [6, 0, 1], [7, 10, 1], [8, 7, 2], [11, 12, 1], [13, 10, 1], [14, 7, 2]],
        [[0, 0, 1], [2, 0, 1], [3, 12, 1], [5, 10, 1], [6, 7, 2], [9, 0, 1], [10, 3, 1], [11, 4, 1], [12, 7, 2], [14, 10, 1], [15, 11, 1]],
      ];
      const pat = lines[L <= 1 ? 0 : (inPhrase + (L >= 3 ? 1 : 0)) % lines.length]!;
      for (const [st, iv, len] of pat) {
        if (dropout && st >= 8) continue;
        const n = iv === 3 && !ch.minor ? r + 4 : iv === 11 ? r + 11 : r + iv;
        this.note("bass", this.fit("bass", n), at(st), len * s16 * 0.85, (st % 4 === 0 ? 0.9 : 0.7) * dyn);
      }
    }
    if (L >= 2 && !breakdown) {
      // muted guitar chops on the chord
      const chop = "x.x..xx.x.x..x.x";
      for (let st = 0; st < 16; st++) if (chop[st] === "x") for (const iv of ch.tones.slice(0, 3)) this.note("mguitar", this.fit("mguitar", r + 24 + iv), at(st), s16 * 0.5, (st % 4 === 0 ? 0.7 : 0.5) * dyn);
    }
    if (L >= 3 && !breakdown) for (const st of [0, 6, 10]) for (const iv of [0, 7, 12]) this.note("dguitar", this.fit("dguitar", r + 12 + iv), at(st), s16 * (st === 10 ? 4 : 2), 0.6 * dyn);
    // drums
    if (breakdown || L === 0) return;
    const D = this.drums;
    const kicks = (L <= 1 ? [0, 8, 10] : L === 2 ? [0, 3, 8, 10] : [0, 3, 6, 8, 10, 14]).filter((st) => !dropout || st < 8);
    // the sub is locked to the kick: same hits, a sine on the chord root under the kick's click
    for (const st of kicks) {
      this.kick(D, at(st), st === 0 ? 0.9 : 0.75);
      if (L >= 2) this.sub(at(st), r - 12, s16 * (st === 0 || st === 8 ? 3 : 2), 0.5 * dyn);
    }
    // backbeat: the snare, swapped for a clap in the second half of a phrase, doubled from level 3
    for (const st of [4, 12]) {
      if (L === 2 && inPhrase >= 4) this.clap(D, at(st), 0.45);
      else this.snare(D, at(st), 0.5);
      if (L >= 3) this.clap(D, at(st), 0.35);
    }
    if (L >= 2) for (const st of [7, 10, 15]) if (rnd() < (st === 10 ? 0.3 : 0.55)) this.snare(D, at(st), 0.08 + rnd() * 0.06); // ghost notes
    if (L >= 2 && inPhrase % 2 === 1) this.rim(D, at(rnd() < 0.5 ? 11 : 13), 0.28); // a rimshot to push the bar along
    // hats: eighths, then sixteenths with accents and an open hat on the "and" of four; a roll every fourth bar
    const roll = L >= 2 && inPhrase % 4 === 3;
    for (let st = 0; st < 16; st += L >= 2 && !this.lite ? 1 : 2) {
      if (roll && st >= 12) continue;
      this.hat(D, at(st), st % 4 === 2 ? 0.16 : st % 2 ? 0.06 : 0.1, (L >= 2 && st === 14) || (L >= 3 && st === 6));
    }
    if (roll) for (let k = 0; k < 8; k++) this.hat(D, at(12 + k * 0.5), 0.05 + k * 0.015);
    if (L >= 2) for (let st = 0; st < 16; st += this.lite ? 2 : 1) this.shaker(D, at(st), st % 4 === 2 ? 0.07 : 0.035);
    if (inPhrase % 4 === 3 && L >= 2 && !dropout) {
      // a little fill into the next four bars: snare at level 2, toms from level 4
      if (L >= 4) for (let st = 12; st < 16; st++) this.tom(D, at(st), 220 - (st - 12) * 30, 0.5);
      else for (const st of [13, 14, 15]) this.snare(D, at(st), 0.18 + (st - 13) * 0.08);
    }
  }

  private templeRhythm(L: number, root: number, at: (s: number) => number, s16: number, dyn: number, inPhrase: number, breakdown: boolean, dropout: boolean) {
    const low = root < 36 ? root + 12 : root;
    if (L >= 1 && !breakdown) {
      // low strings and timpani on the root, driving eighths from level 2
      this.note("strings", this.fit("strings", low), at(0), this.beat * (L >= 2 ? 0.5 : 4), 0.6 * dyn);
      if (L >= 2) for (let st = 2; st < 16; st += 2) this.note("strings", this.fit("strings", low + (st === 10 ? 7 : 0)), at(st), s16 * 1.4, (st % 4 === 0 ? 0.55 : 0.4) * dyn);
      this.note("timpani", this.fit("timpani", low + 12 > 57 ? low : low + 12), at(0), this.beat * 2, 0.7 * dyn);
    }
    if (breakdown || L === 0) return;
    const T = (st: number, v: number, n = 38) => this.note("taiko", n, at(st), s16 * 4, v * dyn);
    const pattern = (L <= 1 ? [0, 8] : L === 2 ? [0, 3, 6, 8, 11, 14] : [0, 2, 3, 6, 8, 10, 11, 12, 14]).filter((st) => !dropout || st < 8);
    for (const st of pattern) {
      T(st, (st % 8 === 0 ? 0.95 : 0.65) * (0.9 + Math.random() * 0.2), st % 8 === 0 ? 36 : 42);
      if (L >= 3 && st % 8 === 0) this.sub(at(st), low - 12, s16 * 4, 0.45 * dyn); // a deep boom under the downbeats
    }
    if (L >= 2) for (const st of [4, 12]) this.snare(this.drums, at(st), inPhrase % 4 === 3 && st === 12 ? 0.4 : 0.28);
    if (L >= 2) for (const st of [7, 15]) if (Math.random() < 0.5) this.rim(this.drums, at(st), 0.15); // wooden clicks
    // a shaker in eighths (sixteenths from level 3) and a frame-drum shimmer
    if (L >= 2) for (let st = 0; st < 16; st += L >= 3 && !this.lite ? 1 : 2) this.shaker(this.drums, at(st), st % 4 === 0 ? 0.06 : 0.03);
    if (L >= 3) for (let st = 0; st < 16; st += this.lite ? 4 : 2) this.hat(this.drums, at(st), st % 4 === 0 ? 0.07 : 0.035, st === 14);
    if (inPhrase % 4 === 3 && L >= 2 && !dropout) for (let st = L >= 4 ? 8 : 12; st < 16; st++) T(st, 0.45 + (st - 8) * 0.06, 45); // fill
  }

  /** the bar before a new phrase: a snare roll, a timpani roll and a rising run */
  private build(L: number, at: (s: number) => number, s16: number, root: number, t0: number) {
    // a noise riser sweeping up through the bar and a reverse cymbal into the downbeat
    this.riser(t0, this.beat * 4, L >= 4 ? 0.12 : 0.08);
    this.reverseCymbal(at(8), this.beat * 2, L >= 3 ? 0.22 : 0.15);
    for (let st = 8; st < 16; st++) {
      this.snare(this.drums, at(st), 0.08 + (st - 8) * 0.035);
      if (L >= 4) this.snare(this.drums, at(st + 0.5), 0.06 + (st - 8) * 0.03);
    }
    if (this.style === "temple") for (let st = 8; st < 16; st++) this.note("timpani", this.fit("timpani", root + 12), at(st), s16, 0.3 + (st - 8) * 0.06);
    if (L >= 3) for (let k = 0; k < 8; k++) this.note("strings", this.fit("strings", root + 24 + k * 2), at(8 + k), s16, 0.3 + k * 0.04);
  }
  /** the downbeat after a build: a deep impact */
  private impact(t: number, L: number) {
    this.tone(this.drums, t, 70, 30, 0.35, 0.9, L >= 4 ? 0.5 : 0.35);
    this.burst(this.drums, t, 0.25, 900, 0.6, "lowpass", 0.25);
  }
  /** landing on a new phrase: a crash, a low hit and a brass chord */
  private hit(t: number, root: number, city: boolean) {
    this.crash(this.drums, t, 0.35);
    if (city) this.kick(this.drums, t, 1);
    else this.note("taiko", 36, t, 1.2, 1);
    for (const iv of [0, 7, 12, 16]) this.note("brass", this.fit("brass", root + 24 + iv), t, this.beat * 1.5, 0.55);
  }

  /**
   * Harmony, counter-melody, vocal colour and texture:
   * - city: electric-piano chords (held, then comping), a clean-guitar pluck pattern that answers the
   *   groove, "ooh" vocal chops from level 3, vinyl crackle;
   * - ruins: a choir pad from level 2 and choir swells on the theme's long notes at level 4, a harp
   *   rolling through the chord, jungle wind.
   */
  private colourBar(L: number, melody: { at: number; n: number; len: number }[], root: number, ch: Chord, at: (s: number) => number, s16: number, dyn: number, inPhrase: number, rnd: () => number, breakdown: boolean, restLead: boolean) {
    const city = this.style === "city";
    const tones = ch.tones;
    if (city) {
      // electric piano: warm held chords at levels 0-1, syncopated comping from level 2
      if (L >= 1 && !breakdown) {
        const voicing = [tones[1]! + 12, tones[2]! + 12, (tones[3] ?? 12) + 12, 24].map((iv) => this.fit("epiano", root + 24 + iv));
        if (L === 1) voicing.forEach((n) => this.note("epiano", n, at(0), this.beat * 3.8, 0.42 * dyn));
        else for (const [st, len] of [[0, 3], [6, 2], [10, 3]] as const) voicing.forEach((n) => this.note("epiano", n, at(st), s16 * len, (st === 0 ? 0.48 : 0.4) * dyn));
      }
      // the pluck: a high, sparse figure on the off-beats that answers the bass and drums
      if (L >= 2 && !breakdown) {
        const fig = [2, 5, 7, 10, 13, 15];
        fig.forEach((st, k) => this.note("cguitar", this.fit("cguitar", root + 36 + tones[(k + inPhrase) % tones.length]!), at(st), s16 * 1.5, (k % 3 === 0 ? 0.5 : 0.38) * dyn));
      }
      // vocal chops: short pitched "ooh"s on the chord, every other bar at 3, every bar from 4 and when the lead rests
      if (L >= 3 && (inPhrase % 2 === 0 || L >= 4 || restLead) && !breakdown) {
        const steps = restLead ? [0, 3, 6, 8, 11, 14] : [3, 6, 11];
        steps.forEach((st, k) => this.note("voice", this.fit("voice", root + 36 + tones[Math.floor(rnd() * tones.length)]! + (k === steps.length - 1 && rnd() < 0.4 ? 12 : 0)), at(st), s16 * (rnd() < 0.3 ? 2 : 1), 0.55 * dyn));
      }
      if (L >= 1) this.crackle(at(0), this.beat * 4);
    } else {
      // choir pad from level 2, swelling with the phrase
      if (L >= 2 && !breakdown) for (const iv of [0, tones[1]!, tones[2]!]) this.note("choir", this.fit("choir", root + 36 + iv), at(0), this.beat * 4.05, (0.32 + inPhrase * 0.02) * dyn);
      // at level 4 the choir sings the theme's long notes an octave down
      if (L >= 4) for (const e of melody) if (e.len >= 4) this.note("choir", this.fit("choir", e.n - 12), at(e.at), e.len * s16, 0.5 * dyn);
      // the harp rolls up and down the chord in eighths (sixteenths in the build bar)
      if (L >= 1 && !breakdown) {
        const arp = [0, 7, 12, tones[1]! + 12, 19, 24, 19, tones[1]! + 12];
        const step = L >= 3 && inPhrase === 7 ? 1 : 2;
        for (let st = 0, k = 0; st < 16; st += step, k++) this.note("harp", this.fit("harp", root + 24 + arp[k % arp.length]!), at(st), s16 * 2, (st % 4 === 0 ? 0.45 : 0.33) * dyn);
      }
      if (L >= 1) this.wind(at(0), this.beat * 4, 0.03 + L * 0.006);
    }
  }

  private menuBar(melody: { at: number; n: number; len: number }[], root: number, ch: Chord, at: (s: number) => number, dyn: number, inPhrase: number) {
    const s16 = this.beat / 4;
    for (const e of melody) this.note("piano", e.n, at(e.at), e.len * s16, 0.55 * dyn);
    const pat = [0, 7, 12, ch.tones[1]! + 12, 7, 12, ch.tones[1]! + 12, 12];
    pat.forEach((iv, k) => this.note("piano", this.fit("piano", root + 12 + iv), at(k * 2), s16 * 2, (k === 0 ? 0.42 : 0.3) * dyn));
    for (const iv of ch.tones.slice(0, 3)) this.note("strings", this.fit("strings", root + 24 + iv), at(0), this.beat * 4.05, 0.3);
    if (inPhrase % 2 === 1) for (const st of [0, 6, 8, 14]) this.note("pizz", this.fit("pizz", root + 24 + ch.tones[st % 3]!), at(st), s16, 0.3);
    else for (const [k, st] of [10, 12, 14].entries()) this.note("harp", this.fit("harp", root + 36 + ch.tones[k % ch.tones.length]!), at(st), s16 * 2, 0.3); // a gentle harp answer
  }

  // ---------- sound makers ----------

  /** keeps a note inside an instrument's range by octaves */
  private fit(inst: Inst, n: number) {
    const [lo, hi] = RANGE[inst];
    while (n > hi) n -= 12;
    while (n < lo) n += 12;
    return n;
  }
  private note(inst: Inst, n: number, t: number, dur: number, vel: number, fx: { fall?: boolean; rip?: boolean } = {}) {
    const s = this.bank.pick(inst, n);
    if (!s || t < this.ctx.currentTime - 0.01 || (globalThis as { __qaMute?: string }).__qaMute === inst) return;
    if (this.stats) (this.stats[this.level] ??= {})[inst] = (this.stats[this.level]![inst] ?? 0) + 1;
    if (fx.rip) {
      // a quick run up into the note
      for (let k = 3; k >= 1; k--) this.note(inst, n - k * 2, t - k * 0.03, 0.03, vel * 0.5);
    }
    // played by people: a few milliseconds early or late, never exactly the same strength
    t = Math.max(this.ctx.currentTime, t + (Math.random() - 0.5) * 0.008);
    vel *= 0.94 + Math.random() * 0.12;
    const src = this.ctx.createBufferSource();
    src.buffer = s.buf;
    src.playbackRate.setValueAtTime(s.rate, t);
    if (fx.fall) src.playbackRate.linearRampToValueAtTime(s.rate * 0.82, t + dur + 0.12);
    const g = this.ctx.createGain();
    const a = ATTACK[inst] ?? 0.004;
    const r = RELEASE[inst];
    const peak = Math.pow(vel, 1.4);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, t + Math.max(a, dur));
    g.gain.setTargetAtTime(0, t + Math.max(a, dur), r / 3);
    src.connect(g).connect(this.bus[inst]);
    src.start(t);
    src.stop(Math.min(t + s.buf.duration / s.rate, t + Math.max(a, dur) + r * 1.5 + 0.05));
  }
  private impulse(secs: number): AudioBuffer {
    const len = Math.round(secs * this.ctx.sampleRate);
    const b = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3) * (i < 200 ? i / 200 : 1);
    }
    return b;
  }
  private burst(dest: AudioNode, t: number, len: number, freq: number, q: number, type: BiquadFilterType, vol: number) {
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
  private tone(dest: AudioNode, t: number, f0: number, f1: number, sweep: number, len: number, vol: number, type: OscillatorType = "sine") {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + sweep);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + len + 0.02);
  }
  private kick(d: AudioNode, t: number, v: number) {
    if ((globalThis as { __qaMute?: string }).__qaMute === "kick") return;
    // a tight, punchy kick: the click carries it, the body is short so it never booms over the bass
    this.tone(d, t, 150, 58, 0.04, 0.14, v * 0.24);
    this.burst(d, t, 0.014, 3200, 1, "bandpass", v * 0.26);
  }
  private snare(d: AudioNode, t: number, v: number) {
    v *= 0.9 + Math.random() * 0.2;
    this.burst(d, t, 0.16, 2400, 0.7, "bandpass", v * 0.8);
    this.tone(d, t, 210, 160, 0.06, 0.09, v * 0.4, "triangle");
  }
  private clap(d: AudioNode, t: number, v: number) {
    for (const k of [0, 0.011, 0.022]) this.burst(d, t + k, 0.1, 1500, 1.5, "bandpass", v * 0.55);
  }
  private hat(d: AudioNode, t: number, v: number, open = false) {
    this.burst(d, t + (Math.random() - 0.5) * 0.005, open ? 0.22 : 0.04, 9000, 0.8, "highpass", v * (0.85 + Math.random() * 0.3));
  }
  private rim(d: AudioNode, t: number, v: number) {
    this.burst(d, t, 0.03, 1800, 4, "bandpass", v);
    this.tone(d, t, 900, 700, 0.02, 0.04, v * 0.3, "triangle");
  }
  private shaker(d: AudioNode, t: number, v: number) {
    this.burst(d, t + (Math.random() - 0.5) * 0.006, 0.05, 7000, 1.4, "bandpass", v * (0.8 + Math.random() * 0.4));
  }
  /** a sub bass note (sine) on a MIDI pitch */
  private sub(t: number, n: number, len: number, v: number) {
    while (n < 26) n += 12;
    while (n > 40) n -= 12;
    const f = 440 * Math.pow(2, (n - 69) / 12);
    const o = this.ctx.createOscillator();
    o.frequency.value = f;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v * 0.07, t + 0.01); // felt more than heard: weight under the kick, never a boom
    g.gain.setTargetAtTime(0, t + len * 0.7, len * 0.15);
    o.connect(g).connect(this.drums);
    o.start(t);
    o.stop(t + len + 0.1);
  }
  /** filtered noise sweeping up through a bar */
  private riser(t: number, len: number, v: number) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 2;
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(7000, t + len);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + len * 0.95);
    g.gain.linearRampToValueAtTime(0, t + len);
    src.connect(f).connect(g).connect(this.drums);
    src.start(t);
    src.stop(t + len + 0.02);
  }
  /** a cymbal played backwards: swells up and cuts off on the downbeat */
  private reverseCymbal(t: number, len: number, v: number) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = 5000;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + len);
    g.gain.linearRampToValueAtTime(0, t + len + 0.01);
    src.connect(f).connect(g).connect(this.drums);
    src.start(t);
    src.stop(t + len + 0.03);
  }
  /** vinyl crackle: a scatter of tiny clicks */
  private crackle(t: number, len: number) {
    for (let k = 0; k < (this.lite ? 4 : 10); k++) this.burst(this.drums, t + Math.random() * len, 0.004, 3000 + Math.random() * 4000, 1, "highpass", 0.02 + Math.random() * 0.03);
  }
  /** jungle wind: soft noise drifting in pitch */
  private wind(t: number, len: number, v: number) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 1.2;
    const a = 350 + Math.random() * 300;
    f.frequency.setValueAtTime(a, t);
    f.frequency.linearRampToValueAtTime(a * (0.7 + Math.random() * 0.8), t + len);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + len * 0.4);
    g.gain.linearRampToValueAtTime(0, t + len * 1.05);
    src.connect(f).connect(g).connect(this.drums);
    src.start(t);
    src.stop(t + len * 1.1);
  }
  private tom(d: AudioNode, t: number, f: number, v: number) {
    this.tone(d, t, f, f * 0.6, 0.12, 0.25, v);
  }
  private crash(d: AudioNode, t: number, v: number) {
    this.burst(d, t, 1.6, 6500, 0.5, "highpass", v * 0.5);
    this.burst(this.verb, t, 1.2, 5000, 0.5, "highpass", v * 0.3);
  }
}
