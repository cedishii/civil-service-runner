import type {
  AnswerEvent,
  AnswerFeedback,
  AnswerInput,
  Choice,
  EncounterKind,
  GameQuestion,
  QuestionProvider,
  RunResult,
} from "@app/contracts";
import {
  INPUT_BUFFER_SEC,
  INVULNERABLE_SEC,
  JUMP_SEC,
  jumpCurve,
  JUNCTION_ALIGN,
  paceAt,
  TURN_WINDOW,
  CHASER_SEC,
  LANE_CHANGE_SEC,
  LANE_WIDTH,
  MAGNET_RANGE,
  MAX_GATE_TIME_SCALE,
  MIN_TIME_SCALE,
  PLAYER_HALF_DEPTH,
  PLAYER_HALF_WIDTH,
  PLAYER_HEIGHT,
  PLAYER_SLIDE_HEIGHT,
  POWERUP_SEC,
  BOARD_SEC,
  REVIVE_COST,
  SLIDE_SEC,
  STUMBLE_SEC,
  STUMBLE_SPEED_FACTOR,
  TICK,
  MAX_HEARTS,
  BOOST_SEC,
  BOOST_SPEED,
  QUIZ_PACE,
  type QuizPace,
  laneX,
  speedAt,
  tierAt,
} from "./constants";
import { Rng } from "./rng";
import { OBSTACLE_BOUNDS, TrackGenerator, halfDepth, type Entity, type ObstacleKind } from "./track";
import { DISTRICT_LEN, TRAIN_BIAS, buildTrainTop, districtOrder, floorAt, type District, type Stage } from "./stages";

const GRAVITY = 30;

export type Intent = "left" | "right" | "jump" | "slide" | "board";
export type SimState = "running" | "question" | "feedback" | "paused" | "crashed" | "over";

export interface Encounter {
  id: number;
  kind: EncounterKind;
  z: number;
  /** Gate encounters: one question with a choice per lane (null = no answer in that lane). */
  question: GameQuestion | null;
  choicesByLane: (Choice | null)[];
  doorLane?: number;
  resolved: boolean;
  shown: boolean;
  shownAtReal?: number;
  guardian?: { asked: number; correct: number; total: number; needed: number };
  feedback?: AnswerFeedback;
}

export type SimEvent =
  | { type: "quill"; amount: number }
  | { type: "powerup"; kind: "magnet" | "shield" | "double" | "heart" }
  /** lost a heart (crash, caught, fell); the run goes on while hearts are left */
  | { type: "hit"; hearts: number; reason: "crash" | "caught" | "fell" }
  /** a right answer: a heart back (if any were lost) and a dash */
  | { type: "boost"; hearts: number; healed: boolean }
  /** an obstacle smashed by the dash */
  | { type: "smash"; id: number }
  | { type: "shieldUsed"; reason: "crash" | "wrong" }
  | { type: "sideswipe" }
  | { type: "crash" }
  | { type: "gateShown"; encounter: Encounter }
  | { type: "gateResolved"; encounter: Encounter; correct: boolean; feedback: AnswerFeedback }
  | { type: "questionShown"; encounter: Encounter; question: GameQuestion }
  | { type: "answered"; encounter: Encounter; correct: boolean; feedback: AnswerFeedback }
  | { type: "guardianResult"; defeated: boolean; correct: number; total: number }
  | { type: "jump" }
  | { type: "land" }
  | { type: "slide" }
  | { type: "turn"; dir: "left" | "right" }
  | { type: "fell" }
  | { type: "chaserClose" }
  | { type: "stumble" }
  | { type: "laneChange" }
  | { type: "caught" }
  | { type: "boardStart"; ability: BoardAbility }
  | { type: "boardEnd"; reason: "time" | "crash" }
  | { type: "over"; result: RunResult };

/** Board special abilities (game only; never affect learning). */
export type BoardAbility = "none" | "high_jump" | "steady" | "magnet";

/** Things bought in the shop that change the run (game only). */
export interface Loadout {
  /** Power-up durations in seconds (upgrades). */
  magnetSec?: number;
  doubleSec?: number;
  /** Equipped board and how many rides are available this run. */
  board?: { id: string; ability: BoardAbility; color: string } | null;
  boardCharges?: number;
  /** Consumables used at the start of this run. */
  startShield?: boolean;
  startMultiplier?: number;
}

/** Game modes share the simulation; each adds its own rules. */
export type GameMode = "city" | "temple";

export interface Junction {
  id: number;
  z: number;
  dir: "left" | "right";
  turned: boolean;
  resolved: boolean;
}

export interface SimOptions {
  seed: string;
  provider: QuestionProvider;
  runId?: string;
  /** Distance between encounters; null disables questions (pure runner). */
  encounterSpacing?: [number, number] | null;
  calmMode?: boolean; // every question becomes a checkpoint
  startQuills?: number; // wallet balance available for revive
  loadout?: Loadout;
  /** "city" (lanes, carts) or "temple" (corners to turn at, pursuers). Default city. */
  mode?: GameMode;
  /** how often questions come (sets spacing, reading distance and question length). Default normal. */
  quizPace?: QuizPace;
  /** hearts at the start (default 3; 1 = the classic one-hit run) */
  hearts?: number;
  now?: () => number; // ms clock, injectable for tests
}

const HORIZON = 160;
const CART_WAKE_DISTANCE = 25;

export class RunSimulation {
  readonly seed: string;
  readonly runId: string;
  state: SimState = "running";
  private resumeState: SimState = "running";

  // player
  lane = 1;
  x = 0;
  private laneFromX = 0;
  private laneT = 1; // 0..1 progress of lane change
  y = 0;
  /** height of the surface the runner stands on (0 on the track, 3.2 on a train roof) */
  base = 0;
  /** falling speed while dropping off a roof or into a gap (null when standing or jumping) */
  private fallV: number | null = null;
  /** the order of districts this run travels through (each DISTRICT_LEN metres) */
  readonly districts: District[];
  /** which district a point of the track is in */
  districtAt(z: number): District {
    const i = Math.max(0, Math.floor(z / DISTRICT_LEN));
    return this.districts[i % this.districts.length]!;
  }
  /** the stages this run passes through (street between them) */
  stages: Stage[] = [];
  private nextStageZ = 450;
  private jumpT = -1; // seconds into jump, -1 = grounded
  private slideT = -1;
  private buffered: { intent: Intent; age: number } | null = null;
  z = 0;
  speed = speedAt(0);
  timeScale = 1;

  // economy
  quills = 0;
  multiplier = 1;
  shield = false;
  /** lives left: a crash costs one, a right answer wins one back */
  hearts = MAX_HEARTS;
  readonly maxHearts: number;
  /** seconds left on the dash after a right answer */
  boostT = 0;
  readonly quizPace: QuizPace;
  /** how far ahead of its gate a question appears */
  readonly promptDistance: number;
  magnetT = 0;
  doubleT = 0;
  private stumbleT = 0;
  private invulnT = 0;
  collisions = 0;
  // board (shop tool)
  boardT = 0;
  boardChargesLeft = 0;
  boardChargesUsed = 0;
  readonly loadout: Loadout;
  readonly mode: GameMode;
  // temple mode
  junctions: Junction[] = [];
  private nextJunctionZ = 110;
  /** 1 = pursuers right behind you, decays to 0. */
  chaser = 0;
  revived = false;
  guardiansDefeated = 0;
  private walletForRevive: number;

  // world
  entities: Entity[] = [];
  encounters: Encounter[] = [];
  activeQuestion: { encounter: Encounter; question: GameQuestion; shownAtReal: number } | null = null;

  private track: TrackGenerator;
  private rng: Rng;
  private provider: QuestionProvider;
  private nextEncounterZ: number;
  private spacing: [number, number] | null;
  private calmMode: boolean;
  private encounterCount = 0;
  private lastGauntletZ = 0;
  private lastGuardianZ = 0;
  private accumulator = 0;
  private realTime = 0; // seconds of real (unscaled) running time
  private now: () => number;
  private startedAt: number;
  private answers: AnswerEvent[] = [];
  private listeners: ((e: SimEvent) => void)[] = [];

  constructor(opts: SimOptions) {
    this.seed = opts.seed;
    this.runId = opts.runId ?? `run-${opts.seed}`;
    this.provider = opts.provider;
    this.track = new TrackGenerator(opts.seed);
    this.rng = new Rng(opts.seed + ":director");
    this.districts = districtOrder(new Rng(opts.seed + ":districts"));
    this.quizPace = opts.quizPace ?? "normal";
    const pace = QUIZ_PACE[this.quizPace];
    this.promptDistance = pace.prompt;
    this.spacing = opts.encounterSpacing === undefined ? pace.spacing : opts.encounterSpacing;
    this.maxHearts = Math.max(1, opts.hearts ?? MAX_HEARTS);
    this.hearts = this.maxHearts;
    this.calmMode = opts.calmMode ?? false;
    this.walletForRevive = opts.startQuills ?? 0;
    this.now = opts.now ?? (() => Date.now());
    this.startedAt = this.now();
    this.nextEncounterZ = 150;
    this.loadout = opts.loadout ?? {};
    this.mode = opts.mode ?? "city";
    this.track.allowCarts = this.mode === "city";
    this.track.allowTrains = this.mode === "city";
    this.boardChargesLeft = this.loadout.board ? (this.loadout.boardCharges ?? 0) : 0;
    if (this.loadout.startShield) this.shield = true;
    if (this.loadout.startMultiplier) this.multiplier = Math.min(5, Math.max(1, this.loadout.startMultiplier));
    this.fillTrack();
  }

  on(listener: (e: SimEvent) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }
  private emit(e: SimEvent) {
    for (const l of this.listeners) l(e);
  }

  // ---------- public controls ----------

  input(intent: Intent) {
    if (this.state !== "running") return;
    if (intent === "board") {
      this.startBoard();
      return;
    }
    if (this.mode === "temple" && (intent === "left" || intent === "right")) {
      const j = this.junctions.find((k) => !k.resolved && k.z - this.z < TURN_WINDOW && k.z - this.z > -0.5);
      if (j && !j.turned && j.dir === intent) {
        j.turned = true;
        this.emit({ type: "turn", dir: intent });
        return;
      }
    }
    if (!this.tryApply(intent)) this.buffered = { intent, age: 0 };
  }

  /** briefly safe after a hit or a revive (the view blinks the runner) */
  get invulnerable(): boolean {
    return this.invulnT > 0;
  }

  get boardActive(): boolean {
    return this.boardT > 0;
  }

  /** Ride the equipped board for BOARD_SEC; it absorbs one crash. Uses one charge. */
  startBoard(): boolean {
    if (this.state !== "running" || this.boardT > 0 || !this.loadout.board || this.boardChargesLeft <= 0) return false;
    this.boardChargesLeft--;
    this.boardChargesUsed++;
    this.boardT = BOARD_SEC;
    this.emit({ type: "boardStart", ability: this.loadout.board.ability });
    return true;
  }

  pause() {
    if (this.state === "running" || this.state === "question" || this.state === "feedback") {
      this.resumeState = this.state;
      this.state = "paused";
    }
  }
  resume() {
    if (this.state === "paused") this.state = this.resumeState;
  }

  canRevive(): boolean {
    return this.state === "crashed" && !this.revived && this.walletForRevive + this.quills >= REVIVE_COST;
  }

  /** Revive once per run for quills. Clears nearby obstacles. */
  revive(): boolean {
    if (!this.canRevive()) return false;
    this.revived = true;
    // pay from run quills first, then wallet
    const fromRun = Math.min(this.quills, REVIVE_COST);
    this.quills -= fromRun;
    this.walletSpent = REVIVE_COST - fromRun;
    this.walletForRevive -= this.walletSpent;
    this.entities = this.entities.filter((e) => !(isObstacle(e.kind) && e.z - halfDepth(e) < this.z + 40));
    this.invulnT = INVULNERABLE_SEC * 2;
    this.hearts = Math.min(this.maxHearts, 2);
    this.chaser = 0;
    this.state = "running";
    return true;
  }

  /** Quills taken from the wallet (not from this run) by a revive; the app deducts this. */
  walletSpent = 0;

  endRun(): RunResult {
    const result = this.result();
    if (this.state !== "over") {
      this.state = "over";
      this.emit({ type: "over", result });
    }
    return result;
  }

  /** Answer the active checkpoint/door/guardian question. */
  submitAnswer(input: AnswerInput): AnswerFeedback | null {
    const active = this.activeQuestion;
    if (this.state !== "question" || !active) return null;
    const responseMs = Math.round(this.now() - active.shownAtReal);
    const feedback = active.question.check(input, responseMs);
    this.record(active.question, active.encounter.kind, input, feedback.correct, responseMs);
    this.applyOutcome(feedback.correct, active.encounter.kind);
    const g = active.encounter.guardian;
    if (g) {
      g.asked++;
      if (feedback.correct) g.correct++;
    }
    active.encounter.feedback = feedback;
    this.state = "feedback";
    this.emit({ type: "answered", encounter: active.encounter, correct: feedback.correct, feedback });
    return feedback;
  }

  /** After the feedback card, continue the run (or the next guardian question). */
  continueRun() {
    if (this.state !== "feedback" || !this.activeQuestion) return;
    const enc = this.activeQuestion.encounter;
    const g = enc.guardian;
    if (g && g.asked < g.total && g.correct + (g.total - g.asked) >= g.needed) {
      if (this.askQuestion(enc, false)) return;
    }
    if (g) {
      const defeated = g.correct >= g.needed;
      if (defeated) {
        this.guardiansDefeated++;
        this.addQuills(50);
      }
      this.emit({ type: "guardianResult", defeated, correct: g.correct, total: g.asked });
    }
    enc.resolved = true;
    this.activeQuestion = null;
    this.state = "running";
  }

  // ---------- stepping ----------

  /** Advance by real elapsed seconds (fixed internal timestep). */
  update(realDt: number) {
    this.accumulator += Math.min(realDt, 0.25);
    while (this.accumulator >= TICK) {
      this.accumulator -= TICK;
      this.tick();
    }
  }

  /** Interpolation alpha for rendering between ticks. */
  get alpha(): number {
    return this.accumulator / TICK;
  }

  tick() {
    if (this.state !== "running") return;
    this.realTime += TICK;
    const dt = TICK * this.timeScale;

    // timers
    if (this.buffered) {
      this.buffered.age += TICK;
      if (this.tryApply(this.buffered.intent)) this.buffered = null;
      else if (this.buffered.age > INPUT_BUFFER_SEC) this.buffered = null;
    }
    this.stumbleT = Math.max(0, this.stumbleT - dt);
    this.invulnT = Math.max(0, this.invulnT - dt);
    this.magnetT = Math.max(0, this.magnetT - dt);
    this.doubleT = Math.max(0, this.doubleT - dt);
    this.boostT = Math.max(0, this.boostT - dt);
    if (this.boardT > 0) {
      this.boardT = Math.max(0, this.boardT - dt);
      if (this.boardT === 0) this.emit({ type: "boardEnd", reason: "time" });
    }

    // lane interpolation
    if (this.laneT < 1) {
      // while stumbling the runner steers sluggishly
      this.laneT = Math.min(1, this.laneT + dt / (LANE_CHANGE_SEC * (this.stumbleT > 0 ? 1.5 : 1)));
      const t = easeOut(this.laneT);
      this.x = this.laneFromX + (laneX(this.lane) - this.laneFromX) * t;
    } else this.x = laneX(this.lane);

    // jump / slide / fall, over whatever surface is underfoot (track, ramp or train roof)
    const floor = floorAt(this.entities, this.z, this.x);
    if (this.jumpT >= 0) {
      this.jumpT += dt;
      const p = this.jumpT / JUMP_SEC;
      if (p >= 1) {
        this.jumpT = -1;
        if (floor < this.base - 0.05) this.fallV = 0; // jumped off the end: keep falling
        else this.land(floor);
      } else {
        this.y = this.base + jumpCurve(p) * (this.boardT > 0 && this.loadout.board?.ability === "high_jump" ? 1.5 : 1);
        if (this.y < floor) {
          // came down onto a higher surface (a ramp under the arc)
          this.jumpT = -1;
          this.land(floor);
        }
      }
    } else if (this.fallV !== null) {
      this.fallV += GRAVITY * dt;
      this.y -= this.fallV * dt;
      if (this.y <= floor) {
        this.fallV = null;
        this.land(floor);
      }
    } else {
      if (floor > this.base) this.base = floor; // up a ramp
      else if (floor < this.base - 0.05) this.fallV = 0; // stepped off a roof or into a gap
      this.y = this.base;
    }
    if (this.slideT >= 0) {
      this.slideT += dt;
      if (this.slideT >= SLIDE_SEC) this.slideT = -1;
    }

    // forward motion
    const steady = this.boardT > 0 && this.loadout.board?.ability === "steady";
    // a stumble drops you to STUMBLE_SPEED_FACTOR, then you recover smoothly back to full speed
    const trip = this.stumbleT > 0 && !steady ? STUMBLE_SPEED_FACTOR + (1 - STUMBLE_SPEED_FACTOR) * Math.pow(1 - this.stumbleT / STUMBLE_SEC, 2) : 1;
    // the dash after a right answer: a burst of speed that eases off over its last 0.4 s
    const dash = this.boostT > 0 ? 1 + BOOST_SPEED * Math.min(1, this.boostT / 0.4) : 1;
    this.speed = speedAt(this.z) * trip * dash;
    this.z += this.speed * dt;
    // carts only start rolling when close, so they stay inside their own chunk
    for (const e of this.entities) if (e.vz && e.z - halfDepth(e) - this.z < CART_WAKE_DISTANCE + (e.kind === "train" ? 15 : 0)) e.z += e.vz * dt;

    this.chaser = Math.max(0, this.chaser - dt / CHASER_SEC);
    if (this.mode === "temple") {
      for (const j of this.junctions) {
        if (j.resolved || this.z < j.z) continue;
        j.resolved = true;
        if (!j.turned) {
          // ran straight off the edge of the path: it costs a heart (you scramble back on and round the corner)
          this.emit({ type: "fell" });
          if (this.loseHeart("fell")) return;
          j.turned = true;
          this.emit({ type: "turn", dir: j.dir });
        }
      }
    }
    this.updateEncounters();
    this.collide();
    this.fillTrack();
    this.entities = this.entities.filter((e) => e.z + (e.kind === "train" ? halfDepth(e) : 0) > this.z - 12 && !e.collected);
  }

  // ---------- internals ----------

  private tryApply(intent: Intent): boolean {
    switch (intent) {
      case "left":
      case "right": {
        const target = this.lane + (intent === "left" ? -1 : 1);
        if (target < 0 || target > 2) return true; // ignore, don't buffer
        this.laneFromX = this.x;
        this.lane = target;
        this.laneT = 0;
        this.emit({ type: "laneChange" });
        return true;
      }
      case "jump":
        if (this.jumpT >= 0 || this.fallV !== null) return false;
        this.slideT = -1;
        this.jumpT = 0;
        this.emit({ type: "jump" });
        return true;
      case "board":
        return this.startBoard() || true;
      case "slide":
        if (this.fallV !== null) {
          this.fallV = Math.max(this.fallV, 14); // drop faster
          return false;
        }
        if (this.jumpT >= 0) {
          // fast drop: end the jump early, then slide (or fall to the surface below)
          this.jumpT = -1;
          if (floorAt(this.entities, this.z, this.x) < this.base - 0.05) {
            this.fallV = 14;
            return false;
          }
          this.y = this.base;
        }
        this.slideT = 0;
        this.emit({ type: "slide" });
        return true;
    }
  }

  private land(floor: number) {
    this.y = floor;
    this.base = floor;
    this.emit({ type: "land" });
  }
  /** in the air from a fall (off a roof or into a gap) */
  get falling(): boolean {
    return this.fallV !== null;
  }
  get sliding(): boolean {
    return this.slideT >= 0;
  }
  get jumping(): boolean {
    return this.jumpT >= 0;
  }

  private collide() {
    const height = this.sliding ? PLAYER_SLIDE_HEIGHT : PLAYER_HEIGHT;
    const pBottom = this.y;
    const pTop = this.y + height;
    for (const e of this.entities) {
      if (e.collected) continue;
      const dz = Math.abs(e.z - this.z);
      if (isPickup(e.kind)) {
        const magnetOn = this.magnetT > 0 || (this.boardT > 0 && this.loadout.board?.ability === "magnet");
        const reach = e.kind === "quill" && magnetOn ? MAGNET_RANGE : 0;
        const laneOk = reach > 0 ? true : Math.abs(laneX(e.lane) - this.x) < 1.0;
        const yOk = reach > 0 || e.y === undefined || Math.abs((e.y ?? 0) - (pBottom + 0.6)) < 1.4;
        if (dz < 0.9 + reach && laneOk && yOk) this.collect(e);
        continue;
      }
      if (e.kind === "minor") {
        // small debris (cones, rocks, bushes): trip over it, lose speed, the pursuer closes in
        if (dz > 0.5 || Math.abs(laneX(e.lane) - this.x) > 0.9 || pBottom - (e.base ?? 0) > 0.5 || this.invulnT > 0 || this.boardT > 0) continue;
        e.collected = true;
        if (this.shield) {
          // a shield takes the knock instead
          this.shield = false;
          this.emit({ type: "shieldUsed", reason: "crash" });
          continue;
        }
        this.stumbleT = STUMBLE_SEC;
        this.emit({ type: "stumble" });
        if (this.chaserStumble()) return;
        continue;
      }
      if (!isObstacle(e.kind)) continue;
      const kind = e.kind as ObstacleKind;
      if (dz > halfDepth(e) + PLAYER_HALF_DEPTH) continue;
      const dx = Math.abs(laneX(e.lane) - this.x);
      if (dx > 0.9 + PLAYER_HALF_WIDTH) continue;
      const [b0, t0] = OBSTACLE_BOUNDS[kind];
      const bottom = b0 + (e.base ?? 0);
      const top = t0 + (e.base ?? 0);
      // standing on a roof (pBottom at its top) is not a collision
      if (!(pBottom < top - 0.05 && pTop > bottom)) continue;
      if (this.invulnT > 0) continue;
      if (this.boostT > 0 && dx <= 0.9) {
        // the dash smashes small obstacles out of the way; long ones (trains, long walls) shove you aside
        if (kind !== "train" && halfDepth(e) < 3) {
          e.collected = true;
          this.emit({ type: "smash", id: e.id });
        } else this.knockAside(e);
        continue;
      }
      if (dx > 0.9) {
        // clipped the side while changing lanes: bounce back and stumble
        const back = 1 - Math.round(this.laneFromX / LANE_WIDTH);
        this.laneFromX = this.x;
        this.lane = Math.max(0, Math.min(2, back));
        this.laneT = 0;
        this.stumbleT = STUMBLE_SEC;
        this.invulnT = 0.4;
        this.emit({ type: "sideswipe" });
        if (this.chaserStumble()) return;
        continue;
      }
      this.collisions++;
      if (this.boardT > 0) {
        this.boardT = 0;
        this.invulnT = INVULNERABLE_SEC;
        e.collected = true;
        this.emit({ type: "boardEnd", reason: "crash" });
        continue;
      }
      if (this.shield) {
        this.shield = false;
        this.invulnT = INVULNERABLE_SEC;
        e.collected = true;
        this.emit({ type: "shieldUsed", reason: "crash" });
        continue;
      }
      if (this.loseHeart("crash")) return;
      // still standing: knocked aside (or the obstacle is knocked over), a stumble and a moment of safety
      this.knockAside(e);
      this.stumbleT = STUMBLE_SEC;
      this.invulnT = INVULNERABLE_SEC * 1.25;
      this.chaser = 1;
      continue;
    }
  }

  /**
   * Costs a heart. Returns true when that was the last one (the run is over: crashed).
   * The multiplier resets with every hit.
   */
  private loseHeart(reason: "crash" | "caught" | "fell"): boolean {
    this.hearts = Math.max(0, this.hearts - 1);
    this.multiplier = 1;
    this.boostT = 0;
    if (this.hearts <= 0) {
      this.state = "crashed";
      if (reason === "caught") this.emit({ type: "caught" });
      this.emit({ type: "crash" });
      return true;
    }
    this.emit({ type: "hit", hearts: this.hearts, reason });
    return false;
  }

  /** after a hit: a long blocker shoves the runner into an open neighbouring lane; anything else is knocked over */
  private knockAside(e: Entity) {
    const long = e.kind === "train" || halfDepth(e) >= 3;
    if (long) {
      const blocked = (lane: number) =>
        this.entities.some((o) => !o.collected && o.lane === lane && isObstacle(o.kind) && (o.kind === "train" || o.kind === "wall" || o.kind === "cart") && Math.abs(o.z - this.z) < halfDepth(o) + 2);
      const options = [this.lane - 1, this.lane + 1].filter((l) => l >= 0 && l <= 2 && !blocked(l));
      const to = options.sort((a, b) => Math.abs(a - 1) - Math.abs(b - 1))[0];
      if (to !== undefined) {
        this.laneFromX = this.x;
        this.lane = to;
        this.laneT = 0;
        return;
      }
    }
    e.collected = true;
  }

  /** Temple mode: returns true when the pursuers catch the runner. */
  /**
   * A stumble lets the pursuer (security patrol / temple guardian) close in; a second stumble while
   * they're close gets you caught. Wrong answers bring them close but can never catch you.
   */
  private chaserStumble(fromAnswer = false): boolean {
    if (this.chaser > 0 && !fromAnswer && this.shield) {
      // a shield saves you from being caught (and is used up)
      this.shield = false;
      this.emit({ type: "shieldUsed", reason: "crash" });
      this.chaser = 1;
      return false;
    }
    if (this.chaser > 0 && !fromAnswer) {
      // caught: it costs a heart; with hearts left you shake free and the pursuers drop back
      if (this.loseHeart("caught")) return true;
      this.chaser = 0;
      this.invulnT = INVULNERABLE_SEC;
      return false;
    }
    this.chaser = 1;
    this.emit({ type: "chaserClose" });
    return false;
  }

  private collect(e: Entity) {
    e.collected = true;
    if (e.kind === "quill") this.addQuills(1);
    else if (e.kind === "magnet") {
      this.magnetT = this.loadout.magnetSec ?? POWERUP_SEC;
      this.emit({ type: "powerup", kind: "magnet" });
    } else if (e.kind === "double") {
      this.doubleT = this.loadout.doubleSec ?? POWERUP_SEC;
      this.emit({ type: "powerup", kind: "double" });
    } else if (e.kind === "shield") {
      this.shield = true;
      this.emit({ type: "powerup", kind: "shield" });
    } else if (e.kind === "heart") {
      // a heart back; with every heart full it's a bag of coins instead
      if (this.hearts < this.maxHearts) this.hearts++;
      else this.addQuills(15);
      this.emit({ type: "powerup", kind: "heart" });
    }
  }

  private addQuills(base: number) {
    const amount = base * this.multiplier * (this.doubleT > 0 ? 2 : 1);
    this.quills += amount;
    this.emit({ type: "quill", amount });
  }

  private applyOutcome(correct: boolean, kind: EncounterKind, rewardScale = 1) {
    if (correct) {
      this.addQuills(Math.round((kind === "door" ? 25 : 10) * rewardScale));
      this.multiplier = Math.min(5, this.multiplier + 1);
      const healed = this.hearts < this.maxHearts;
      if (healed) this.hearts++;
      this.boostT = BOOST_SEC;
      this.emit({ type: "boost", hearts: this.hearts, healed });
    } else if (this.shield) {
      this.shield = false;
      this.emit({ type: "shieldUsed", reason: "wrong" });
    } else {
      this.multiplier = 1;
      this.stumbleT = kind === "gate" || kind === "gauntlet" ? STUMBLE_SEC : 0;
      if (this.stumbleT > 0) this.chaserStumble(true);
    }
  }

  private record(q: GameQuestion, encounter: EncounterKind, given: AnswerInput, correct: boolean, responseMs: number) {
    this.answers.push({
      clientEventId: `${this.runId}:${this.answers.length}`,
      questionId: q.id,
      mode: "runner",
      encounter,
      runId: this.runId,
      correct,
      given,
      responseMs,
      timeAllowanceMs: q.timeAllowanceSec === null ? null : Math.round(q.timeAllowanceSec * 1000),
      hintsUsed: 0,
      choicesCount: q.choices.length,
      answeredAt: new Date(this.now()).toISOString(),
    });
  }

  private askQuestion(enc: Encounter, gateOnly: boolean): boolean {
    const q = this.provider.next({ encounter: enc.kind, gateOnly });
    if (!q) return false;
    this.activeQuestion = { encounter: enc, question: q, shownAtReal: this.now() };
    this.state = "question";
    this.emit({ type: "questionShown", encounter: enc, question: q });
    return true;
  }

  private updateEncounters() {
    let slow = 1;
    for (const enc of this.encounters) {
      if (enc.resolved) continue;
      const ahead = enc.z - this.z;
      if (enc.kind === "gate" || enc.kind === "gauntlet") {
        if (!enc.shown && ahead <= this.promptDistance) {
          enc.shown = true;
          enc.shownAtReal = this.now();
          this.emit({ type: "gateShown", encounter: enc });
        }
        if (enc.shown && ahead > 0 && enc.question) {
          const pace = QUIZ_PACE[this.quizPace];
          const allowance = (enc.question.timeAllowanceSec ?? 6) * pace.timeFactor;
          const needed = this.promptDistance / (speedAt(this.z) * allowance);
          slow = Math.min(slow, clamp(needed, MIN_TIME_SCALE, Math.max(MAX_GATE_TIME_SCALE, pace.maxSlow)));
        }
        if (ahead <= 0) this.resolveGate(enc);
      } else if (ahead <= 0) {
        if (enc.kind === "door" && Math.abs(laneX(enc.doorLane ?? 1) - this.x) > 1.0) {
          enc.resolved = true; // ran past the door: skipping is free
          continue;
        }
        enc.shown = true;
        if (!this.askQuestion(enc, false)) enc.resolved = true;
        return; // state changed; stop processing this tick
      }
    }
    this.timeScale = slow;
  }

  private resolveGate(enc: Encounter) {
    enc.resolved = true;
    const q = enc.question;
    if (!q) return;
    const choice = enc.choicesByLane[this.lane] ?? null;
    const responseMs = Math.round(this.now() - (enc.shownAtReal ?? this.now()));
    const input: AnswerInput = choice ? { kind: "choice", choiceIds: [choice.id] } : { kind: "timeout" };
    const feedback = q.check(input, responseMs);
    enc.feedback = feedback;
    this.record(q, enc.kind, input, feedback.correct, responseMs);
    this.applyOutcome(feedback.correct, enc.kind, q.rewardScale ?? 1);
    this.emit({ type: "gateResolved", encounter: enc, correct: feedback.correct, feedback });
  }

  private fillTrack() {
    while (this.track.cursor < this.z + HORIZON) {
      if (this.mode === "temple" && this.track.cursor >= this.nextJunctionZ) {
        // corners sit on a 40 m boundary with a clear run-up and run-out
        let pad = (JUNCTION_ALIGN - (this.track.cursor % JUNCTION_ALIGN)) % JUNCTION_ALIGN;
        if (pad < 32) pad += JUNCTION_ALIGN; // room for at least one jump/slide row before the clear approach
        // keep the run-up busy with jumps and slides (no lane blockers, so the turn stays readable);
        // only the last 22 m before the corner are clear
        const runUp = this.track.cursor;
        // rows are laid back from the corner, so the last one always sits exactly 22 m before it
        for (let dz = pad - 22, i = 0; dz >= 6; dz -= 17, i++) {
          const z = runUp + dz;
          const kind = (i + Math.floor(z / 7)) % 2 ? "high" : "low";
          const skip = this.rng.int(-1, 2); // sometimes one lane is left open
          for (let lane = 0; lane < 3; lane++) if (lane !== skip) this.entities.push({ id: this.track.newId(), kind, lane, z });
        }
        this.track.calm(pad);
        const z = this.track.cursor;
        const dir = this.rng.next() < 0.5 ? "left" : "right";
        const j: Junction = { id: this.track.newId(), z, dir, turned: false, resolved: false };
        this.junctions.push(j);
        this.entities.push({ id: j.id, kind: "junction", lane: 1, z, encounterId: j.id });
        this.track.calm(16);
        this.nextJunctionZ = this.track.cursor + this.rng.int(40, 100);
        if (this.spacing && this.nextEncounterZ < this.track.cursor + 40) this.nextEncounterZ = this.track.cursor + 40;
        continue;
      }
      if (this.mode === "city" && this.track.cursor >= this.nextStageZ && !(this.spacing && this.track.cursor >= this.nextEncounterZ - 60)) {
        this.placeStage();
        continue;
      }
      if (this.spacing && this.track.cursor >= this.nextEncounterZ) {
        this.placeEncounter();
        this.nextEncounterZ = this.track.cursor + this.rng.int(this.spacing[0], this.spacing[1]);
      } else {
        if (this.mode === "city") {
          this.track.pace = paceAt(this.track.cursor);
          this.track.trainBias = TRAIN_BIAS[this.districtAt(this.track.cursor)];
        }
        this.entities.push(...this.track.chunk(tierAt(this.track.cursor)));
      }
    }
  }

  /**
   * The next stage of the town: train roofs or an underground stretch (never the same twice in a
   * row), then ordinary street for a while.
   */
  private placeStage() {
    const last = this.stages[this.stages.length - 1]?.kind;
    const kind = this.forceStage ?? (last === "trainTop" ? "tunnel" : last === "tunnel" ? "trainTop" : this.rng.next() < 0.55 ? "trainTop" : "tunnel");
    this.forceStage = null;
    if (kind === "trainTop") {
      const z0 = Math.max(this.track.cursor, this.track.lastBlockerEnd + 16, this.track.lastActionZ + 18) + 6;
      const { entities, end } = buildTrainTop(this.rng, z0, () => this.track.newId());
      this.entities.push(...entities);
      this.stages.push({ kind, z0, z1: end });
      this.track.cursor = end;
      this.track.calm(26); // a clear landing after the drop back to the track
      this.track.lastBlockerEnd = end;
      this.track.lastActionZ = end + 10;
    } else {
      // the tunnel is a place: the view builds its portal, tunnels and station; the gameplay inside
      // is the normal mix (with the tunnel's own look and light)
      const z0 = Math.ceil(this.track.cursor / 40) * 40; // the view builds 40 m stretches
      this.stages.push({ kind, z0, z1: z0 + 40 * this.rng.int(6, 8) });
    }
    if (this.spacing && this.nextEncounterZ < this.track.cursor + 40) this.nextEncounterZ = this.track.cursor + 40;
    this.nextStageZ = (kind === "tunnel" ? this.stages[this.stages.length - 1]!.z1 : this.track.cursor) + this.rng.int(260, 520);
  }
  /** QA and tutorials: the kind of the next stage to place */
  forceStage: "trainTop" | "tunnel" | null = null;
  /** QA: starts the next stage right ahead of the runner */
  stageNow(kind: "trainTop" | "tunnel") {
    this.entities = this.entities.filter((e) => e.z < this.z + 15);
    this.encounters = this.encounters.filter((e) => e.z < this.z);
    if (this.spacing) this.nextEncounterZ = this.z + 600;
    this.track.cursor = this.z + 25;
    this.track.lastBlockerEnd = this.track.lastActionZ = this.z;
    this.forceStage = kind;
    this.nextStageZ = 0;
    this.stages = this.stages.filter((st) => st.z1 < this.z);
    this.fillTrack();
  }
  /** the height of the surface at a point (track 0, ramps, train roofs 3.2) */
  surfaceAt(z: number, x = this.x): number {
    return floorAt(this.entities, z, x);
  }
  /** which stage a point of the track is in */
  stageAt(z: number): Stage["kind"] {
    for (let i = this.stages.length - 1; i >= 0; i--) {
      const st = this.stages[i]!;
      if (z >= st.z0 && z < st.z1) return st.kind;
    }
    return "street";
  }

  private placeEncounter() {
    const at = this.track.cursor;
    this.encounterCount++;
    const pace = QUIZ_PACE[this.quizPace];
    if (!pace.stops && !this.calmMode) {
      // quick-fire: one short gate, only its last 38 m kept clear (the question shows up while you're still dodging)
      const start = this.track.calm(45);
      const enc = this.makeGate("gate", start + 38, true) ?? this.makeGate("gate", start + 38);
      if (enc) this.encounters.push(enc);
      return;
    }
    let kind: EncounterKind;
    if (at - this.lastGuardianZ > 2500 && this.encounterCount > 4) kind = "guardian";
    else if (this.quizPace !== "easy" && at - this.lastGauntletZ > 1500 && this.encounterCount > 2) kind = "gauntlet";
    else kind = this.rng.pick(["gate", "gate", "gate", "checkpoint", "door"] as const);
    if (this.calmMode && kind !== "guardian") kind = "checkpoint";

    if (kind === "gate" || kind === "gauntlet") {
      const count = kind === "gauntlet" ? this.rng.int(3, 5) : 1;
      // the whole reading stretch before each gate is clear of obstacles
      const start = this.track.calm(40 + count * this.promptDistance);
      let placed = 0;
      for (let i = 0; i < count; i++) {
        const enc = this.makeGate(kind, start + this.promptDistance + 10 + i * this.promptDistance);
        if (enc) {
          this.encounters.push(enc);
          placed++;
        }
      }
      if (kind === "gauntlet") this.lastGauntletZ = at;
      if (placed === 0) {
        // nothing short enough: turn this stretch into a checkpoint
        this.encounters.push(this.makeStop("checkpoint", start + 30));
      }
      return;
    }
    const start = this.track.calm(kind === "door" ? 45 : 35);
    const enc = this.makeStop(kind, start + 20);
    if (kind === "door") {
      enc.doorLane = this.rng.int(0, 2);
      const door: Entity = { id: this.track.newId(), kind: "door", lane: enc.doorLane, z: enc.z, encounterId: enc.id };
      this.entities.push(door);
    } else {
      this.entities.push({ id: this.track.newId(), kind: "checkpoint", lane: 1, z: enc.z, encounterId: enc.id });
    }
    if (kind === "guardian") {
      enc.guardian = { asked: 0, correct: 0, total: 5, needed: 4 };
      this.lastGuardianZ = at;
    }
    this.encounters.push(enc);
  }

  private makeStop(kind: EncounterKind, z: number): Encounter {
    return { id: this.track.newId(), kind, z, question: null, choicesByLane: [null, null, null], resolved: false, shown: false };
  }

  private makeGate(kind: EncounterKind, z: number, quick = false): Encounter | null {
    const q = this.provider.next(quick ? { encounter: kind, gateOnly: true, quick: true } : { encounter: kind, gateOnly: true });
    if (!q || q.choices.length < 2 || q.choices.length > 3) return null;
    const lanes: (Choice | null)[] = q.choices.length === 3 ? [...q.choices] : [q.choices[0] ?? null, null, q.choices[1] ?? null];
    const enc: Encounter = { id: this.track.newId(), kind, z, question: q, choicesByLane: lanes, resolved: false, shown: false };
    this.entities.push({ id: this.track.newId(), kind: "gate", lane: 1, z, encounterId: enc.id });
    return enc;
  }

  result(): RunResult {
    return {
      runId: this.runId,
      seed: this.seed,
      startedAt: new Date(this.startedAt).toISOString(),
      durationMs: Math.round(this.realTime * 1000),
      distanceM: Math.round(this.z),
      quills: this.quills,
      score: Math.round(this.z) + this.quills * 5,
      collisions: this.collisions,
      revived: this.revived,
      guardiansDefeated: this.guardiansDefeated,
      answers: [...this.answers],
    };
  }
}

function isObstacle(kind: string): boolean {
  return kind === "low" || kind === "high" || kind === "wall" || kind === "cart" || kind === "train";
}
function isPickup(kind: string): boolean {
  return kind === "quill" || kind === "magnet" || kind === "shield" || kind === "double" || kind === "heart";
}
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const easeOut = (t: number) => 1 - (1 - t) * (1 - t);
