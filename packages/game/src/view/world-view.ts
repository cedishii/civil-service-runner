import * as THREE from "three";
import type { GameMode, Junction, RunSimulation, SimEvent } from "../sim/simulation";
import type { Entity } from "../sim/track";
import { JUMP_SEC, SLIDE_SEC, laneX } from "../sim/constants";
import { CURVE, RouteProfile, TEXTURE, curveObject } from "./curve";
import { Rng } from "../sim/rng";
import { KIT, bake, place, type AssetLibrary, type CharacterRig, type PoseOffsets } from "./assets";
import { buildCloud, buildIsland } from "./scenery";
import { buildCorner, buildTempleTile } from "./temple-scenery";
import { buildCityTile } from "./city-scenery";
import { buildObstacle } from "./obstacles";
import { buildDebris, buildRamp, buildRoofEquipment } from "./barricades";
import { buildUndergroundTile, type UndergroundKind } from "./underground";
import { buildDistrictTile, type DistrictId, type DistrictTileKind } from "./districts";
import { mixPalette, setCityDistricts } from "./sections";
import { buildTrain } from "./trains";
import { Birds, animateLive, animateShared } from "./living";
import { SECTIONS, SECTION_TILES, TILE, paletteAt, sectionAtZ, sectionFor, type Palette, type TileKind } from "./sections";
import { Drifters, Particles, SpeedLines } from "./vfx";
import { makeLetterLabel, type Cosmetics, type Quality } from "./game-view";
import { buildBoard } from "./character";
import { animateGate, buildAnswerGate, resolveGate } from "./gates";
import { CoinNumbers, POWER_COLOR, PowerAura, animatePickup, buildPickup, type PowerKind } from "./pickups";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const SLOTS = 5;
const GOLD = new THREE.MeshStandardMaterial({ color: 0xffc93a, metalness: 0.7, roughness: 0.28, emissive: 0x8a5200, emissiveIntensity: 0.35 });
type TileSpec = { section: string; variant: number; kind: TileKind; key: string; underground?: UndergroundKind; district?: { id: DistrictId; kind: DistrictTileKind; prev?: DistrictId; next?: DistrictId } };
const CHAR_SCALE = 2.6;
/** inside the metro: dark, warm pools of light, short haze */
const UNDERGROUND: Palette = { top: "#141019", horizon: "#2a2030", bottom: "#0e0b12", sun: "#ffd9a0", sunDir: new THREE.Vector3(0.2, 0.9, 0.3).normalize(), hemiSky: 0xffe0b8, hemiGround: 0x2a2030, sunIntensity: 0.25, hemiIntensity: 1.25, fogNear: 22, fogFar: 120, exposure: 1.2 }; // a touch smaller than before so obstacles read taller
// chase camera framing (after the reference: high, steep, the track fills the screen)
// A low chase camera close behind the runner, looking down the lane: obstacles and trains loom
// over you, the lane fills the screen and the world visibly bends away at the horizon.
// Telephoto framing: far back with a narrow lens, so the runner stays small near the bottom while
// everything ahead looks big and tall (runner ~18% of the height at ~79% down, horizon ~1/3 down).
const CAM_H = 4.5;
const CAM_BACK = 11;
const CAM_LOOK_Y = 0.1;
const CAM_AHEAD = 13;

/** Shop sky themes override the area palettes in the town. */
function skyOverride(c: Cosmetics, mode: GameMode): Palette | null {
  if (mode !== "city") return null;
  const base = SECTIONS.city[0]!.palette;
  if (c.sky === "#071a24") return { ...base, top: "#071a24", horizon: "#13506a", bottom: "#0a2a38", sun: "#7ff6ff", sunDir: new THREE.Vector3(0.3, 0.35, 1).normalize(), hemiSky: 0x6fd6ff, hemiGround: 0x1b3a4a, sunIntensity: 1.4 };
  if (c.sky === "#F6C9A0") return { ...base, top: "#7fb3e6", horizon: "#ffd6b0", bottom: "#f4c9a8", sun: "#fff1d6", sunDir: new THREE.Vector3(-0.5, 0.25, 1).normalize(), hemiSky: 0xcfe3ff, hemiGround: 0xe8c3a0, sunIntensity: 2.6 };
  return null;
}

function skyDome(p: Palette): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { top: { value: new THREE.Color(p.top) }, horizon: { value: new THREE.Color(p.horizon) }, bottom: { value: new THREE.Color(p.bottom) }, sun: { value: new THREE.Color(p.sun) }, sunDir: { value: p.sunDir } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; uniform vec3 sun; uniform vec3 sunDir; varying vec3 vDir;
      void main(){ float h = vDir.y; vec3 c = h > 0.0 ? mix(horizon, top, pow(min(1.0, h * 1.6), 0.7)) : mix(horizon, bottom, min(1.0, -h * 3.0));
        float s = max(0.0, dot(normalize(vDir), normalize(sunDir)));
        c += sun * (pow(s, 600.0) * 1.5 + pow(s, 12.0) * 0.35);
        gl_FragColor = vec4(c, 1.0); }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(380, 32, 16), mat);
}

/**
 * Production renderer for the runner: Kenney CC0 kit world, animated character, lighting, VFX and camera feel.
 * It only reads the simulation (and listens to its events for effects); gameplay is unchanged.
 */
export class WorldView {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private sun: THREE.DirectionalLight;
  private sky: THREE.Mesh;
  private tiles = new Map<string, THREE.Group>();
  private slots: { group: THREE.Group; index: number; key: string; live: THREE.Object3D[] }[] = [];
  private hemi: THREE.HemisphereLight;
  private override: Palette | null;
  private birds: Birds | null;
  private liveEntities = new Set<THREE.Object3D>();
  private corners = new Map<number, { group: THREE.Group; live: THREE.Object3D[] }>();
  private islands: { obj: THREE.Group; phase: number; baseY: number }[] = [];
  private clouds: { mesh: THREE.Mesh; speed: number }[] = [];
  private rig: CharacterRig;
  private current = "";
  private board: THREE.Group | null = null;
  private meshes = new Map<number, THREE.Object3D>();
  private sparks: Particles;
  private dust: Particles;
  private drifters: Drifters | null;
  private lines: SpeedLines;
  private time = 0;
  private camX = 0;
  private camBase = 0;
  private route!: RouteProfile;
  private shake = 0;
  private wasJumping = false;
  private squash = 0;
  private lean = 0;
  private fovBase = 60;
  private ratio = 1;
  private maxRatio = 1;
  private frameAvg = 16.7;
  private sinceAdjust = 0;
  private off: () => void;
  private quality: Quality;
  private mode: GameMode;
  // temple mode: everything is drawn inside a pivot so corners can swing the world round the runner
  private pivot = new THREE.Group();
  private world = new THREE.Group();
  private bend = new THREE.Group();
  private worldYaw = 0;
  private pursuers: CharacterRig[] = [];
  private chaserDist = 16;
  // animation state
  private takeoff = 0;
  private landKick = 0;
  private slideBlend = 0;
  private camDip = 0;
  private camHint = 0;
  /** Pre-run intro (0..1): the camera sweeps from the runner's face round to the chase view. */
  introT = 1;
  // tricks: purely visual flourishes layered on top of the simulated movement
  private jumpTrick: "none" | "flip" | "spin" | "roll" = "none";
  private jumpStart = 0;
  private slideTrick: "none" | "barrel" | "roll" = "none";
  private slideStart = 0;
  private spinStart = -10;
  private nextSpin = 8;
  private kickflipStart = -10;
  private frameNo = 0;
  private bones: Record<string, THREE.Object3D> = {};
  private landingUntil = 0;
  private aura = new PowerAura();
  private numbers = new CoinNumbers(10);
  private lastDt = 1 / 60;
  private hitFlash = 0;

  constructor(canvas: HTMLCanvasElement, private sim: RunSimulation, private lib: AssetLibrary, quality: Quality, cosmetics: Cosmetics, characterId: string, mode: GameMode = "city") {
    this.quality = quality;
    // the ruins already turn at corners, so their route bends more gently
    this.route = new RouteProfile(sim.seed, mode === "temple" ? 0.6 : 1);
    // the city's areas follow this run's district order
    setCityDistricts(mode === "city" ? (z) => sim.districtAt(z) : null);
    this.mode = mode;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== "low", powerPreference: "high-performance" });
    // A fixed, sharp render resolution per preset. (It used to drop to 0.6x the CSS size whenever a
    // frame took over 19 ms, which on a phone's 3x screen meant a fifth of the native resolution:
    // that was the blur.) The renderer is the screen's own up to these caps.
    this.maxRatio = Math.min(window.devicePixelRatio, quality === "high" ? 2.5 : quality === "medium" ? 2 : 1.5);
    this.ratio = this.maxRatio;
    this.renderer.setPixelRatio(this.ratio);
    TEXTURE.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = quality !== "low";
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    // soft studio reflections so metal (coins, lanterns) catches light
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.35;
    pmrem.dispose();
    this.override = skyOverride(cosmetics, mode);
    const pal = this.override ?? SECTIONS[mode][0]!.palette;
    this.scene.add(this.pivot);
    this.pivot.add(this.world);
    this.world.add(this.bend);
    this.scene.fog = new THREE.Fog(new THREE.Color(pal.horizon), pal.fogNear, pal.fogFar);
    this.sky = skyDome(pal);
    this.scene.add(this.sky);
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 500);

    this.hemi = new THREE.HemisphereLight(pal.hemiSky, pal.hemiGround, pal.hemiIntensity);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(new THREE.Color(pal.sun), pal.sunIntensity * 0.8);
    this.sun.castShadow = quality !== "low";
    const s = quality === "high" ? 2048 : 1024;
    this.sun.shadow.mapSize.set(s, s);
    Object.assign(this.sun.shadow.camera, { left: -16, right: 16, top: 20, bottom: -14, near: 1, far: 90 });
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target);

    // world stretches are built per area and kind on demand (and cached), see tileFor()
    for (let i = 0; i < SLOTS; i++) {
      const g = new THREE.Group();
      this.world.add(g);
      this.slots.push({ group: g, index: -1, key: "", live: [] });
    }
    this.birds = quality === "low" ? null : new Birds(mode === "temple" ? 18 : 24, mode === "temple" ? 0x2a3a2a : 0x3a3a52);
    if (this.birds) this.scene.add(this.birds.mesh);

    // distant floating islands and clouds
    const rng = new Rng("backdrop");
    const islandCount = quality === "low" ? 4 : 9;
    for (let i = 0; i < islandCount; i++) {
      const obj = buildIsland(lib, i);
      const side = i % 2 === 0 ? 1 : -1;
      const baseY = -14 + rng.next() * 22;
      obj.position.set(side * (30 + rng.next() * 30), baseY, rng.next() * 320);
      obj.scale.setScalar(0.8 + rng.next() * 0.8);
      if (mode === "city") this.scene.add(obj);
      this.islands.push({ obj, phase: rng.next() * 6, baseY });
    }
    const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffe2c4, emissiveIntensity: 0.35 });
    for (let i = 0; i < (quality === "low" ? 5 : 12); i++) {
      const c = buildCloud(rng, cloudMat);
      // clouds float high above or far below the town, never in the road's line of sight
      const high = rng.next() < 0.55;
      const side = rng.next() < 0.5 ? -1 : 1;
      c.position.set(side * (high ? 15 + rng.next() * 90 : 35 + rng.next() * 80), high ? 32 + rng.next() * 30 : -30 - rng.next() * 15, rng.next() * 380);
      c.scale.setScalar(0.9 + rng.next() * 1.2);
      this.scene.add(c);
      this.clouds.push({ mesh: c, speed: 0.5 + rng.next() });
    }

    // the pursuers: a security patrol in the city (two officers with torches), an awakened stone
    // guardian in the ruins (one hulking statue with glowing eyes). They close in when you stumble.
    const tint = (p: CharacterRig, color: string, emissive: string, k = 1) =>
      p.root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const mat = (m.material as THREE.MeshStandardMaterial).clone();
        mat.color.set(color);
        mat.emissive.set(emissive);
        mat.emissiveIntensity = k;
        mat.roughness = 0.9;
        m.material = mat;
      });
    const headOf = (p: CharacterRig) => {
      let h: THREE.Object3D | null = null;
      p.root.traverse((o) => (o.name === "head" ? (h ??= o) : null));
      return h as THREE.Object3D | null;
    };
    if (mode === "temple") {
      const p = lib.character("knight");
      p.root.scale.setScalar(CHAR_SCALE * 1.2);
      tint(p, "#8e8a7e", "#0a1412");
      const head = headOf(p);
      if (head) {
        const eye = new THREE.MeshBasicMaterial({ color: "#5ff0dc" });
        for (const x of [-0.07, 0.07]) {
          const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), eye);
          e.position.set(x, 0.12, 0.17);
          head.add(e);
        }
      }
      p.actions["sprint"]?.play();
      this.scene.add(p.root);
      this.pursuers.push(p);
    } else {
      for (let i = 0; i < 2; i++) {
        const p = lib.character("worker");
        p.root.scale.setScalar(CHAR_SCALE * 1.02);
        tint(p, i ? "#2a3a66" : "#22305a", "#05070f");
        const torch = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.6, 10, 1, true), new THREE.MeshBasicMaterial({ color: "#fff3b0", transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
        torch.rotation.x = -Math.PI / 2 - 0.25;
        torch.position.set(i ? -0.25 : 0.25, 0.55, 0.9);
        p.root.add(torch);
        p.actions["sprint"]?.play();
        this.scene.add(p.root);
        this.pursuers.push(p);
      }
    }
    this.rig = lib.character(characterId);
    this.rig.root.scale.setScalar(CHAR_SCALE);
    this.scene.add(this.rig.root);
    this.play("idle", 0);
    if (cosmetics.board) {
      this.board = buildBoard(cosmetics.board);
      this.board.scale.setScalar(1.1);
      this.board.visible = false;
      this.scene.add(this.board);
    }

    // effects
    this.sparks = new Particles(quality === "low" ? 120 : 320);
    this.dust = new Particles(quality === "low" ? 40 : 120, false);
    this.drifters = quality === "low" ? null : new Drifters(quality === "high" ? 70 : 40);
    this.lines = new SpeedLines(quality === "low" ? 12 : 26);
    this.scene.add(this.sparks.points, this.dust.points, this.lines.mesh, this.aura.group, this.numbers.group);
    if (this.drifters) this.scene.add(this.drifters.mesh);

    this.off = sim.on((e) => this.onEvent(e));
  }

  // ---------- animation ----------

  private play(name: string, fade = 0.15, once = false) {
    if (this.current === name) return;
    const next = this.rig.actions[name];
    if (!next) return;
    const prev = this.rig.actions[this.current];
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = once;
    next.enabled = true;
    next.setEffectiveWeight(1);
    if (prev && fade > 0) next.crossFadeFrom(prev, fade, true);
    else if (prev) prev.stop();
    next.play();
    this.current = name;
  }

  private onEvent(e: SimEvent) {
    const at = new THREE.Vector3(this.sim.x, this.sim.y + 1.2, this.sim.z + 0.6);
    switch (e.type) {
      case "quill":
        this.sparks.emit(at, new THREE.Color(1, 0.82, 0.35), 6, { speed: 2.5, up: 2, size: 0.28, life: 0.45 });
        this.numbers.pop(new THREE.Vector3(this.sim.x, this.sim.y + 2.6, this.sim.z + 1.2), e.amount, this.sim.multiplier);
        break;
      case "powerup":
        this.sparks.emit(at, new THREE.Color(POWER_COLOR[e.kind]), 50, { speed: 5.5, up: 2.5, size: 0.42, life: 0.85 });
        this.sparks.emit(at, new THREE.Color(0xffffff), 16, { speed: 3, up: 3, size: 0.3, life: 0.6 });
        break;
      case "hit":
        // a hit costs a heart: a hard jolt, a red burst and the runner blinks while safe
        this.shake = 0.6;
        this.camDip = 1;
        this.hitFlash = 1;
        this.stumbleStart = this.time;
        this.sparks.emit(at, new THREE.Color(0xff4f5e), 36, { speed: 6, up: 2.5, size: 0.45, life: 0.7 });
        this.dust.emit(new THREE.Vector3(this.sim.x, 0.2, this.sim.z + 0.8), new THREE.Color(0.85, 0.75, 0.6), 24, { speed: 4, up: 1.4, size: 0.8, life: 0.7, gravity: 2 });
        break;
      case "boost":
        // a right answer: a burst of light, the dash trail, and a heart floating up if one came back
        this.sparks.emit(at, new THREE.Color(0x8ff0ff), 50, { speed: 6, up: 2, size: 0.4, life: 0.7 });
        if (e.healed) this.sparks.emit(at.clone().add(new THREE.Vector3(0, 1, 0)), new THREE.Color(0xff4f7a), 30, { speed: 2.5, up: 4, size: 0.5, life: 0.9 });
        break;
      case "smash": {
        const m = this.meshes.get(e.id);
        const p = m ? new THREE.Vector3(m.position.x, 1, m.position.z) : at;
        this.shake = Math.max(this.shake, 0.25);
        this.sparks.emit(p, new THREE.Color(0x8ff0ff), 30, { speed: 7, up: 3, size: 0.4, life: 0.6 });
        this.dust.emit(p, new THREE.Color(0.8, 0.72, 0.6), 18, { speed: 6, up: 2, size: 0.7, life: 0.6, gravity: 3 });
        break;
      }
      case "gateResolved": {
        // the sign you ran through breaks loose; the right answer's sign turns green
        const ent = this.sim.entities.find((x) => x.kind === "gate" && x.encounterId === e.encounter.id);
        const gm = ent ? this.meshes.get(ent.id) : undefined;
        if (gm) {
          const lanes = e.encounter.choicesByLane;
          const right = e.correct ? this.sim.lane : lanes.findIndex((c) => c && c.text === e.feedback.correctAnswerText);
          resolveGate(gm, this.sim.lane, right >= 0 ? right : null, this.sim.speed);
        }
      }
        this.sparks.emit(at.add(new THREE.Vector3(0, 0.6, 1)), new THREE.Color(e.correct ? 0x46e0c8 : 0xff6b5c), e.correct ? 60 : 30, { speed: 6, up: 3, size: 0.45, life: 0.9 });
        if (e.correct) {
          const yes = this.rig.actions["emote-yes"];
          if (yes) {
            yes.reset().setLoop(THREE.LoopOnce, 1).setEffectiveWeight(0.6).play();
          }
        }
        break;
      case "crash":
        this.shake = 0.6;
        this.play("die", 0.08, true);
        this.dust.emit(at, new THREE.Color(0.85, 0.75, 0.6), 30, { speed: 4, up: 1, size: 0.9, life: 0.9, gravity: 2 });
        break;
      case "stumble":
        // tripped over debris: a lurch forward, a jolt of the camera and a puff of dust
        this.stumbleStart = this.time;
        this.shake = 0.32;
        this.camDip = 1;
        this.dust.emit(new THREE.Vector3(this.sim.x, 0.15, this.sim.z + 0.5), new THREE.Color(0.8, 0.7, 0.55), 18, { speed: 3, up: 1.2, size: 0.6, life: 0.6, gravity: 2 });
        break;
      case "sideswipe":
      case "shieldUsed":
        this.shake = 0.3;
        this.sparks.emit(at, new THREE.Color(0x5ff0dc), 24, { speed: 5, size: 0.35 });
        break;
      case "jump":
        this.takeoff = 1;
        this.dust.emit(new THREE.Vector3(this.sim.x, 0.1, this.sim.z), new THREE.Color(0.92, 0.85, 0.7), 8, { speed: 2, up: 0.4, size: 0.6, life: 0.4, gravity: 1 });
        this.play("jump", 0.06, true);
        { const a = this.rig.actions["jump"]; if (a) a.timeScale = 1.6; }
        this.jumpStart = this.time;
        if (this.sim.boardActive) {
          this.jumpTrick = "none";
          this.kickflipStart = this.time; // the board flips under the rider
        } else {
          const r = Math.random();
          this.jumpTrick = r < 0.48 ? "none" : r < 0.72 ? "flip" : r < 0.88 ? "spin" : "roll";
          if (this.jumpTrick !== "none") this.onTrick?.();
        }
        break;
      case "land":
        this.landKick = 1;
        this.camDip = 1;
        this.landingUntil = this.time + 0.16;
        break;
      case "slide":
        this.slideStart = this.time;
        { const r = Math.random(); this.slideTrick = this.sim.boardActive ? "none" : r < 0.5 ? "none" : r < 0.82 ? "barrel" : "roll"; }
        if (this.slideTrick !== "none") this.onTrick?.();
        this.dust.emit(new THREE.Vector3(this.sim.x, 0.1, this.sim.z + 0.4), new THREE.Color(0.9, 0.82, 0.66), 14, { speed: 3, up: 0.5, size: 0.7, life: 0.45, gravity: 1 });
        break;
      case "turn":
        // the world swings round the runner instead of snapping
        break;
      case "caught":
        this.shake = 0.7;
        break;
      case "boardStart":
        this.sparks.emit(new THREE.Vector3(this.sim.x, 0.2, this.sim.z), new THREE.Color(0xffffff), 30, { speed: 4, up: 1, size: 0.35 });
        break;
      case "boardEnd":
        if (e.reason === "crash") this.shake = 0.35;
        break;
    }
  }

  // ---------- frame ----------

  resize(width: number, height: number) {
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.fovBase = this.camera.aspect < 0.7 ? 48 : 42;
    this.camera.updateProjectionMatrix();
  }

  get renderScale(): number {
    return this.ratio;
  }

  /** Profiling: time spent per frame in world updates and in the draw call, plus renderer counts. */
  readonly perf = { frames: 0, updateMs: 0, drawMs: 0, maxUpdateMs: 0, maxDrawMs: 0, calls: 0, triangles: 0, geometries: 0, textures: 0, slotRebuilds: 0, entitiesBuilt: 0, maxSlotMs: 0, maxBuildMs: 0, maxCurveMs: 0, maxEntityMs: 0 };
  render(dt: number) {
    const tStart = performance.now();
    const sim = this.sim;
    this.time += dt;
    this.lastDt = dt;
    this.adaptResolution(dt);
    const pz = sim.z;

    // world slots: slot k shows the stretch that starts at tileIndex * TILE
    const tSlots = performance.now();
    const first = Math.floor((pz - 10) / TILE);
    for (let idx = first; idx < first + SLOTS; idx++) {
      const slot = this.slots[((idx % SLOTS) + SLOTS) % SLOTS]!;
      const spec = this.tileSpec(idx);
      const key = `${idx}|${spec.key}`;
      if (slot.key === key) continue;
      // stretches repeat, so their copies are pooled by key: reusing one is far cheaper than cloning
      if (slot.key) {
        const oldKey = slot.key.slice(slot.key.indexOf("|") + 1);
        const pool = this.slotPool.get(oldKey) ?? [];
        if (pool.length < 3) pool.push([...slot.group.children]);
        this.slotPool.set(oldKey, pool);
      }
      slot.group.clear();
      slot.live = [];
      this.perf.slotRebuilds++;
      const reuse = this.slotPool.get(spec.key)?.pop();
      for (const c of reuse ?? this.tileFor(spec).children.map((m) => m.clone(true))) {
        slot.group.add(c);
        c.traverse((o) => o.userData.anim && slot.live.push(o));
      }
      slot.group.position.z = idx * TILE;
      slot.index = idx;
      slot.key = key;
    }
    for (const slot of this.slots) this.parentFor(slot.group, slot.index * TILE);
    const tBuild = performance.now();
    this.perf.maxSlotMs = Math.max(this.perf.maxSlotMs, tBuild - tSlots);
    // build the next stretches ahead of time, one per frame, so new areas never stall the run
    for (let idx = first + SLOTS; idx < first + SLOTS + 3; idx++) {
      const spec = this.tileSpec(idx);
      if (!this.tiles.has(spec.key)) {
        this.tileFor(spec);
        break;
      }
    }
    const tCurve = performance.now();
    this.perf.maxBuildMs = Math.max(this.perf.maxBuildMs, tCurve - tBuild);
    this.applyPalette(this.override ?? this.stagePalette(pz));
    // rolling world: the road crests and bends away; slow drifts give rises, dips and curves
    // a rare safety pass for anything added elsewhere (cheap: patched objects are remembered)
    if ((this.frameNo++ & 127) === 0) curveObject(this.scene);
    this.perf.maxCurveMs = Math.max(this.perf.maxCurveMs, performance.now() - tCurve);
    // stronger rolling world: the road visibly falls away over the crest and swings left and right
    // the route's shape: straights, gentle turns, slopes and dips, keyed to distance (see RouteProfile)
    const [down, side] = this.route.at(pz);
    CURVE.value.set(down, side);
    animateShared(this.time);
    for (const slot of this.slots) for (const o of slot.live) animateLive(o, this.time);
    for (const o of this.liveEntities) animateLive(o, this.time);
    for (const c of this.corners.values()) for (const o of c.live) animateLive(o, this.time);
    this.birds?.update(this.time, pz);

    // backdrop drifts and recycles ahead
    for (const isl of this.islands) {
      if (isl.obj.position.z < pz - 60) isl.obj.position.z += 380;
      isl.obj.position.y = isl.baseY + Math.sin(this.time * 0.4 + isl.phase) * 0.8;
      isl.obj.rotation.y += dt * 0.02;
    }
    for (const c of this.clouds) {
      c.mesh.position.x += c.speed * dt;
      if (c.mesh.position.z < pz - 60) c.mesh.position.z += 420;
      if (c.mesh.position.x > 120) c.mesh.position.x = -120;
    }
    this.sky.position.set(0, 0, pz);

    this.updateCharacter(dt);
    { const tE = performance.now(); this.updateEntities(); this.perf.maxEntityMs = Math.max(this.perf.maxEntityMs, performance.now() - tE); }
    if (this.mode === "temple") this.updateTemple(dt);

    // sun and shadow box follow the runner
    // key light: high and from the side so shadows stay short and fall diagonally behind objects
    this.sun.position.set(sim.x + 22, 38, pz + 18);
    this.sun.target.position.set(sim.x * 0.5, 0, pz + 6);

    // effects
    this.sparks.update(dt);
    this.dust.update(dt);
    this.drifters?.update(dt, this.time, pz);
    this.lines.update(dt, pz, sim.speed, sim.boardActive || sim.magnetT > 0 || sim.boostT > 0);
    // power-up auras on the runner, the dash trail and the coin numbers
    this.aura.group.position.set(sim.x, sim.y, sim.z);
    this.aura.group.visible = sim.state !== "crashed" && sim.state !== "over";
    this.aura.update(this.time, { shield: sim.shield, magnet: sim.magnetT > 0, double: sim.doubleT > 0, boost: sim.boostT });
    if (sim.boostT > 0 && sim.state === "running") this.sparks.emit(new THREE.Vector3(sim.x + (Math.random() - 0.5) * 0.8, sim.y + 0.4 + Math.random() * 1.2, sim.z - 0.6), new THREE.Color(Math.random() < 0.5 ? 0x8ff0ff : 0xffffff), 2, { speed: 1.2, up: 0.4, size: 0.32, life: 0.4, gravity: 0 });
    if (sim.doubleT > 0 && Math.random() < 0.25) this.sparks.emit(new THREE.Vector3(sim.x + (Math.random() - 0.5) * 1.4, sim.y + Math.random() * 2, sim.z), new THREE.Color(0xffd34a), 1, { speed: 0.6, up: 1, size: 0.26, life: 0.6, gravity: 0 });
    this.numbers.update(dt, new THREE.Vector3(sim.x, sim.y, sim.z));
    this.hitFlash = Math.max(0, this.hitFlash - dt * 2.5);

    // camera: smooth follow, speed FOV kick, shake
    this.camX = THREE.MathUtils.damp(this.camX, sim.x * 0.85, 9, dt); // stay on the runner's lane
    const shakeX = (Math.random() - 0.5) * this.shake;
    const shakeY = (Math.random() - 0.5) * this.shake;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    this.camDip = Math.max(0, this.camDip - dt * 4);
    const dip = Math.sin(this.camDip * Math.PI) * 0.35;
    // a high chase camera looking down the track (~25°): the road fills the screen and reads in depth
    // up on the roofs the camera rises with the surface; jumps are followed only partly so they read
    this.camBase = THREE.MathUtils.damp(this.camBase, sim.base, 4, dt);
    const camY = CAM_H + this.camBase + (sim.y - sim.base) * 0.45 - dip;
    this.camera.position.set(this.camX + shakeX, camY + shakeY, pz - CAM_BACK);
    // approaching a corner, the camera leans toward the side passage so the turn reads early
    let hint = 0;
    if (this.mode === "temple") {
      const j = this.nextJunction();
      if (j && !j.turned) {
        const d = j.z - pz;
        if (d > 0 && d < 45) hint = (j.dir === "left" ? 1 : -1) * Math.sin((1 - d / 45) * Math.PI * 0.5) * 1.6;
      }
    }
    this.camHint = THREE.MathUtils.damp(this.camHint, hint, 4, dt);
    this.camera.lookAt(this.camX * 0.8 + this.camHint, CAM_LOOK_Y + this.camBase * 0.9 + (sim.y - sim.base) * 0.35 - dip * 0.5, pz + CAM_AHEAD);
    if (this.introT < 1) {
      // start in front of the runner looking at them, then swing round behind on an arc
      const k = THREE.MathUtils.smootherstep(this.introT, 0, 1);
      const ang = (1 - k) * Math.PI * 0.95;
      const r = THREE.MathUtils.lerp(6.5, CAM_BACK, k);
      // stay within the path's width and arc up and over, so scenery beside the path never blocks the shot
      const from = new THREE.Vector3(sim.x + Math.sin(ang) * 2.2, THREE.MathUtils.lerp(2.3, CAM_H, k) + Math.sin(ang) * 2.4, pz - Math.cos(ang) * r);
      this.camera.position.copy(from);
      const look = new THREE.Vector3().lerpVectors(new THREE.Vector3(sim.x, 1.5, pz), new THREE.Vector3(this.camX * 0.8, CAM_LOOK_Y, pz + CAM_AHEAD), k);
      this.camera.lookAt(look);
    }
    // lean slightly into the route's turns
    this.camera.rotateZ(-CURVE.value.y * 18);
    const fov = this.fovBase + Math.max(0, sim.speed - 10) * 0.25 + (sim.boardActive ? 2 : 0) + (sim.boostT > 0 ? 4 : 0);
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, fov, 3, dt);
      this.camera.updateProjectionMatrix();
    }
    const tDraw = performance.now();
    this.renderer.render(this.scene, this.camera);
    const tEnd = performance.now();
    const P = this.perf;
    P.frames++;
    P.updateMs += tDraw - tStart;
    P.drawMs += tEnd - tDraw;
    P.maxUpdateMs = Math.max(P.maxUpdateMs, tDraw - tStart);
    P.maxDrawMs = Math.max(P.maxDrawMs, tEnd - tDraw);
    const info = this.renderer.info;
    P.calls = info.render.calls;
    P.triangles = info.render.triangles;
    P.geometries = info.memory.geometries;
    P.textures = info.memory.textures;
  }

  private updateCharacter(dt: number) {
    const sim = this.sim;
    const root = this.rig.root;
    // state machine driven by the simulation
    const falling = this.isFalling();
    if (this.introT < 1) this.play(this.introT > 0.82 ? "crouch" : "idle", 0.25); // ready… set…
    else if (sim.state === "crashed" || sim.state === "over") this.play("die", 0.08, true);
    else if (sim.state !== "running") this.play("idle", 0.25);
    else if (sim.sliding) this.play(this.slideTrick === "none" ? "sit" : "crouch", 0.07); // feet-first slide, or tucked for a roll
    else if (sim.jumping) {
      const p = (this.time - this.jumpStart) / JUMP_SEC;
      if (this.jumpTrick !== "none" && p > 0.12 && p < 0.72) this.play("crouch", 0.08); // tuck for the trick
      else if (falling && sim.y < 2.0) this.play("fall", 0.16);
    } else if (this.time < this.landingUntil) this.play("crouch", 0.05); // landing squat
    else if (sim.boardActive) this.play("idle", 0.2); // riding stance is layered on below
    else this.play("sprint", 0.12);
    const sprint = this.rig.actions["sprint"];
    if (sprint) sprint.timeScale = sim.state === "running" ? Math.min(1.45, 0.85 + sim.speed / 40) : 1;
    this.rig.mixer.update(sim.state === "running" || sim.state === "crashed" ? dt : dt * 0.6);
    this.rig.pose(this.poseOffsets(dt));

    // landing squash and dust
    if (this.wasJumping && !sim.jumping && sim.state === "running") {
      this.squash = 1;
      this.dust.emit(new THREE.Vector3(sim.x, 0.1, sim.z), new THREE.Color(0.9, 0.82, 0.68), 10, { speed: 2.5, up: 0.6, size: 0.7, life: 0.5, gravity: 1 });
    }
    this.wasJumping = sim.jumping;
    this.squash = Math.max(0, this.squash - dt * 5);
    const sq = Math.sin(this.squash * Math.PI) * 0.16;
    // stretch at take-off, squash on landing
    this.takeoff = Math.max(0, this.takeoff - dt * 6);
    this.landKick = Math.max(0, this.landKick - dt * 5);
    const stretch = Math.sin(this.takeoff * Math.PI) * 0.14;

    // lean into lane changes (from lateral offset to the target lane), never snapping
    const targetLean = THREE.MathUtils.clamp((laneX(sim.lane) - sim.x) * 0.22, -0.35, 0.35);
    this.lean = THREE.MathUtils.damp(this.lean, targetLean, 12, dt);
    const ride = sim.boardActive ? 0.28 : 0;
    // slide: lean back into a low, feet-first slide and ease out of it
    this.slideBlend = THREE.MathUtils.damp(this.slideBlend, sim.sliding ? 1 : 0, 16, dt);
    const airTilt = sim.jumping ? (this.falling ? 0.12 : -0.18) : 0;
    root.position.set(sim.x, sim.y + ride - this.slideBlend * 0.18, sim.z);
    root.rotation.set(-this.slideBlend * 0.55 + airTilt, -this.lean * 0.9, this.lean);
    root.scale.set(CHAR_SCALE * (1 + sq * 0.6 - stretch * 0.4), CHAR_SCALE * (1 - sq + stretch), CHAR_SCALE * (1 + sq * 0.6 - stretch * 0.4));
    this.applyTricks(root, sim);
    // stumble: pitch forward and dip, arms thrown out, then recover over ~0.8 s
    const st = (this.time - this.stumbleStart) / 0.8;
    if (st >= 0 && st < 1) {
      const k = Math.sin(st * Math.PI) * (1 - st * 0.4);
      root.rotation.x += 0.55 * k;
      root.position.y -= 0.18 * k;
      root.position.z -= 0.15 * k;
    }
    // blink while safe after a hit (not during the dash)
    root.visible = !(sim.invulnerable && sim.boostT <= 0 && sim.state === "running") || Math.floor(this.time * 14) % 2 === 0;
    if (sim.sliding && Math.random() < 0.6) this.dust.emit(new THREE.Vector3(sim.x + (Math.random() - 0.5) * 0.6, 0.08, sim.z - 0.2), new THREE.Color(0.88, 0.8, 0.64), 1, { speed: 1.2, up: 0.3, size: 0.5, life: 0.35, gravity: 0.5 });
    if (this.board) {
      this.board.visible = sim.boardActive && (sim.boardT > 3 || Math.floor(this.time * 8) % 2 === 0);
      // the board carves with the rider: yaw into the sway, tilt into lane changes, flip on jumps
      const carve = Math.sin(this.time * 2.3) * 0.12;
      const kf = THREE.MathUtils.clamp((this.time - this.kickflipStart) / 0.55, 0, 1);
      const flip = kf < 1 ? THREE.MathUtils.smootherstep(kf, 0, 1) * Math.PI * 2 : 0;
      this.board.position.set(sim.x, sim.y + 0.12 + (kf < 1 ? Math.sin(kf * Math.PI) * 0.35 : 0), sim.z);
      this.board.rotation.set(0, carve - this.lean * 0.8, this.lean * 1.4 + carve * 0.6 + flip);
    }
  }

  /** Visual tricks on jumps, slides and runs. Never changes the simulated position or timing. */
  private applyTricks(root: THREE.Object3D, sim: RunSimulation) {
    const turn = Math.PI * 2;
    if (sim.jumping && this.jumpTrick !== "none") {
      const p = (this.time - this.jumpStart) / JUMP_SEC;
      const a = THREE.MathUtils.smootherstep(THREE.MathUtils.clamp((p - 0.08) / 0.7, 0, 1), 0, 1) * turn;
      const H = 0.95; // rotate about the hips, not the feet
      if (this.jumpTrick === "flip") {
        root.rotation.x += a;
        root.position.y += H - H * Math.cos(a);
        root.position.z -= H * Math.sin(a);
      } else if (this.jumpTrick === "spin") root.rotation.y += a;
      else {
        root.rotation.z += a;
        root.position.x += H * Math.sin(a);
        root.position.y += H - H * Math.cos(a);
      }
    } else if (sim.sliding && this.slideTrick !== "none") {
      const p = (this.time - this.slideStart) / SLIDE_SEC;
      const a = THREE.MathUtils.smootherstep(THREE.MathUtils.clamp((p - 0.05) / 0.8, 0, 1), 0, 1) * turn;
      const H = 0.5; // low and tucked
      root.rotation.x += this.slideBlend * 0.55; // undo the lean-back: rolls are tucked, not lying down
      if (this.slideTrick === "barrel") {
        root.rotation.z += a;
        root.position.x += H * Math.sin(a);
        root.position.y += H - H * Math.cos(a);
      } else {
        root.rotation.x += a;
        root.position.y += H - H * Math.cos(a);
        root.position.z -= H * Math.sin(a);
      }
    } else if (!sim.jumping && !sim.sliding && sim.state === "running" && this.introT >= 1) {
      // now and then a stylish 360 while running (or a little hop-spin on the board)
      if (this.time > this.nextSpin) {
        this.spinStart = this.time;
        this.nextSpin = this.time + 7 + Math.random() * 7;
      }
      const sp = (this.time - this.spinStart) / 0.5;
      if (sp >= 0 && sp < 1) root.rotation.y += THREE.MathUtils.smootherstep(sp, 0, 1) * turn;
    }
    if (sim.boardActive && !sim.sliding) {
      // riding stance: side-on, knees bent, swaying and carving into the turns
      const carve = Math.sin(this.time * 2.3);
      root.rotation.y += 1.15;
      root.rotation.z += carve * 0.07 - this.lean * 0.5;
      root.rotation.x += 0.08;
      root.position.y -= 0.06;
    }
  }

  /** Arms out for balance and legs set apart while riding the board (layered on the clip's pose). */
  private rideOffsets(dt: number): PoseOffsets | undefined {
    const on = this.sim.boardActive && !this.sim.sliding && !this.sim.jumping;
    this.rideBlend = THREE.MathUtils.damp(this.rideBlend, on ? 1 : 0, 8, dt);
    const k = this.rideBlend;
    if (k < 0.01) return undefined;
    const sway = Math.sin(this.time * 2.3);
    return {
      "arm-left": { z: k * (0.95 + sway * 0.15) },
      "arm-right": { z: -k * (0.95 - sway * 0.15) },
      "leg-left": { z: k * 0.22, x: -k * 0.25 },
      "leg-right": { z: -k * 0.22, x: k * 0.2 },
      torso: { x: k * (0.18 + sway * 0.04) },
    };
  }
  private rideBlend = 0;
  /** called when the runner starts a flip, spin or roll (the game plays a whoosh) */
  onTrick?: () => void;
  private stumbleStart = -10;
  /** riding stance plus the stumble's flailing arms, layered on the clip */
  private poseOffsets(dt: number): PoseOffsets | undefined {
    const ride = this.rideOffsets(dt);
    const st = (this.time - this.stumbleStart) / 0.8;
    if (st < 0 || st >= 1) return ride;
    const k = Math.sin(st * Math.PI);
    const o: PoseOffsets = { ...(ride ?? {}) };
    o["arm-left"] = { x: -1.3 * k, z: 0.6 * k };
    o["arm-right"] = { x: -1.1 * k, z: -0.7 * k };
    o.torso = { x: 0.35 * k };
    return o;
  }

  private prevY = 0;
  private falling = false;
  private isFalling(): boolean {
    const y = this.sim.y;
    this.falling = y < this.prevY - 0.001;
    this.prevY = y;
    return this.falling;
  }

  // ---------- entities ----------

  private updateEntities() {
    const sim = this.sim;
    const seen = new Set<number>();
    for (const e of sim.entities) {
      if (e.collected) continue;
      seen.add(e.id);
      let obj = this.meshes.get(e.id);
      if (!obj) {
        obj = this.makeEntity(e);
        this.meshes.set(e.id, obj);
        this.world.add(obj);
        curveObject(obj);
      }
      obj.position.z = e.z;
      this.parentFor(obj, e.z);
      if (e.kind === "quill") {
        obj.rotation.y = this.time * 3 + e.id;
        obj.position.y = (e.y ?? 0.35) - 0.25 + Math.sin(this.time * 4 + e.id) * 0.1;
        // magnet: coins fly toward the runner
        if (sim.magnetT > 0 && Math.abs(e.z - sim.z) < 7) obj.position.x = THREE.MathUtils.lerp(obj.position.x, sim.x, 0.15);
      } else if (obj.userData.power) animatePickup(obj, this.time, e.id);
      else if (e.kind === "gate") animateGate(obj, this.lastDt);
    }
    for (const [id, obj] of this.meshes) {
      if (!seen.has(id)) {
        obj.removeFromParent();
        (obj.userData.dispose as (() => void) | undefined)?.();
        obj.traverse((o) => {
          const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
          // (material arrays, like the ×2 coin's, are shared and never disposed here)
          if (m && !Array.isArray(m) && m.map && m.userData.ownTexture) {
            m.map.dispose();
            m.dispose();
          }
        });
        this.meshes.delete(id);
      }
    }
  }

  /** The next corner ahead that hasn't been passed (temple mode). */
  private nextJunction(): Junction | undefined {
    return this.sim.junctions.find((j) => !j.resolved);
  }

  /**
   * Temple mode: anything past the next corner is drawn turned 90 degrees around the corner,
   * so the path visibly bends. Positions stay in path space; only the parent changes.
   */
  private parentFor(obj: THREE.Object3D, z: number) {
    if (this.mode !== "temple") return;
    const j = this.nextJunction();
    const beyond = !!j && z >= j.z - 0.001 && obj.userData.kind !== "junction";
    const want = beyond ? this.bend : this.world;
    if (obj.parent !== want) want.add(obj);
    // children of the bend group are positioned relative to the corner
    const offset = beyond ? j!.z : 0;
    obj.position.z = z - offset;
  }

  private passed = new Set<number>();
  private updateTemple(dt: number) {
    const sim = this.sim;
    const j = this.nextJunction();
    if (j) {
      this.bend.position.set(0, 0, j.z);
      this.bend.rotation.y = j.dir === "left" ? Math.PI / 2 : -Math.PI / 2;
      if (!this.corners.has(j.id)) {
        const proto = this.cornerFor(j.dir, sectionAtZ("temple", j.z).id);
        const d = proto.clone(true);
        const live: THREE.Object3D[] = [];
        d.traverse((o) => o.userData.anim && live.push(o));
        d.position.z = j.z;
        this.world.add(d);
        this.corners.set(j.id, { group: d, live });
      }
    }
    // a corner was just passed: swing the world from the turned view back to straight ahead
    for (const k of sim.junctions) {
      if (k.resolved && k.turned && !this.passed.has(k.id)) {
        this.passed.add(k.id);
        this.worldYaw = k.dir === "left" ? Math.PI / 2 : -Math.PI / 2;
        const d = this.corners.get(k.id);
        d?.group.removeFromParent();
        this.corners.delete(k.id);
      }
    }
    this.worldYaw = THREE.MathUtils.damp(this.worldYaw, 0, 7, dt);
    this.pivot.position.set(sim.x, 0, sim.z);
    this.pivot.rotation.y = this.worldYaw;
    this.world.position.set(-sim.x, 0, -sim.z);
    // pursuers close in after a stumble, then fall back
    // right on your heels (in frame) just after a stumble, dropping back as you recover
    const target = sim.state === "crashed" ? 1.0 : sim.chaser > 0 ? 1.2 + (1 - sim.chaser) * 3.4 : 14;
    this.chaserDist = THREE.MathUtils.damp(this.chaserDist, target, 2.5, dt);
    this.pursuers.forEach((p, i) => {
      p.mixer.update(dt * (0.8 + sim.speed / 22));
      p.pose();
      // the guardian looms beside the path (never between the camera and the runner); the patrol flanks you
      const solo = this.pursuers.length === 1;
      const side = sim.x > 0.5 ? -1 : 1;
      p.root.position.set(sim.x + (solo ? side * 2.2 : i ? 1.0 : -1.0), 0, sim.z - this.chaserDist - (solo ? 0.6 : i * 0.9));
      p.root.visible = this.chaserDist < 13;
    });
  }

  private makeEntity(e: Entity): THREE.Object3D {
    const lib = this.lib;
    this.perf.entitiesBuilt++;
    if (e.kind === "junction") return new THREE.Group(); // drawn by the corner piece and the bent path
    if (e.kind === "train") {
      // underground, trains are metro cars
      const look = this.mode === "city" && this.sim.stageAt(e.z) === "tunnel" ? "metro" : sectionAtZ(this.mode, e.z).id;
      const g = buildTrain(lib, look, e.len ?? 20, e.id, !!e.vz);
      g.position.set(laneX(e.lane), 0, e.z);
      g.traverse((o) => o.userData.anim && this.liveEntities.add(o));
      g.userData.dispose = () => g.traverse((o) => this.liveEntities.delete(o));
      return g;
    }
    if (e.kind === "ramp") {
      const g = buildRamp(sectionAtZ(this.mode, e.z).id, e.len ?? 12);
      g.position.set(laneX(e.lane), 0, e.z);
      return g;
    }
    if (e.base && (e.kind === "low" || e.kind === "high" || e.kind === "wall")) {
      const g = buildRoofEquipment(e.kind, e.id);
      g.position.set(laneX(e.lane), e.base, e.z);
      return g;
    }
    if (e.kind === "minor") {
      const g = buildDebris(sectionAtZ(this.mode, e.z).id, e.id);
      g.position.set(laneX(e.lane), 0, e.z);
      return g;
    }
    if (e.kind === "low" || e.kind === "high" || e.kind === "wall" || e.kind === "cart") {
      const g = buildObstacle(lib, sectionAtZ(this.mode, e.z).id, e.kind, e.id, e.len);
      g.position.set(laneX(e.lane), 0, e.z);
      const live = g.userData.liveChild as THREE.Object3D | undefined;
      if (live) {
        this.liveEntities.add(live);
        g.userData.dispose = () => this.liveEntities.delete(live);
      }
      return g;
    }
    const x = laneX(e.lane);
    const g = new THREE.Group();
    g.position.set(x, 0, e.z);
    switch (e.kind) {
      case "quill": {
        const coin = place(lib, "p:coin-gold", 0, 0, 0, 0, 1.5);
        coin.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            (o as THREE.Mesh).material = GOLD;
            o.castShadow = false;
          }
        });
        g.add(coin);
        g.position.x = x;
        break;
      }
      case "magnet":
      case "shield":
      case "double":
      case "heart": {
        const p = buildPickup(e.kind as PowerKind);
        p.position.copy(g.position);
        return p;
      }
      case "gate": {
        // the question on a billboard over the track, each answer on a sign in its lane: run through one
        g.position.x = 0;
        const enc = this.sim.encounters.find((en) => en.id === e.encounterId);
        if (enc?.question) {
          const gate = buildAnswerGate(enc.question.prompt, enc.question.topicLabel, enc.choicesByLane);
          gate.position.set(0, 0, e.z);
          return gate;
        }
        g.add(place(lib, "pillar-stone", 0, 0, 0, 0, [KIT, KIT * 1.6, KIT]));
        break;
      }
      case "checkpoint": {
        g.position.x = 0;
        for (const side of [-1, 1]) {
          g.add(place(lib, "pillar-stone", side * 4.2, 0, 0, 0, [KIT, KIT * 1.9, KIT]));
          g.add(place(lib, "p:flag", side * 4.2, KIT * 1.9, 0, 0, 2.2));
        }
        const arch = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.22, 10, 40, Math.PI), new THREE.MeshStandardMaterial({ color: 0x8d7cff, emissive: 0x4b3bd1, emissiveIntensity: 0.9, roughness: 0.4 }));
        arch.position.y = KIT * 1.9 - 0.4;
        g.add(arch);
        break;
      }
      case "door": {
        g.add(place(lib, "wall-wood-door", 0, 0, 0, -Math.PI / 2, [2.4, 2.6, 2.4]));
        const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.4), new THREE.MeshBasicMaterial({ color: 0x46e0c8, transparent: true, opacity: 0.35, depthWrite: false }));
        glow.position.set(0, 1.2, -0.2);
        g.add(glow);
        break;
      }
    }
    return g;
  }

  // ---------- world stretches ----------

  private junctionAtZ(z: number): Junction | undefined {
    return this.sim.junctions.find((j) => Math.abs(j.z - z) < 0.01);
  }

  /** Which area, look and kind of stretch goes at tile index idx. */
  private tileSpec(idx: number): TileSpec {
    const section = sectionFor(this.mode, idx).id;
    // underground stretches: portal, bores and a station, each tunnel in its own colours
    if (this.mode === "city") {
      const z = idx * TILE + 1;
      const st = this.sim.stages.find((x) => x.kind === "tunnel" && z >= x.z0 && z < x.z1);
      if (st) {
        const first = Math.round(st.z0 / TILE);
        const last = Math.round(st.z1 / TILE) - 1;
        const n = this.sim.stages.indexOf(st);
        const mid = Math.floor((first + last) / 2);
        const ug: UndergroundKind = idx === first ? "portal-in" : idx === last ? "portal-out" : idx === mid ? "station" : "tunnel";
        const variant = (n * 3 + (ug === "tunnel" ? idx % 2 : 0)) % 10;
        return { section, variant, kind: "normal", key: `ug:${ug}:${variant}`, underground: ug };
      }
    }
    let kind: TileKind = "normal";
    if (this.mode === "temple") {
      const here = this.junctionAtZ(idx * TILE);
      const ahead = this.junctionAtZ((idx + 1) * TILE);
      if (here) kind = "exit";
      else if (ahead) kind = ahead.dir === "left" ? "approach-left" : "approach-right";
    }
    if (kind === "normal" && idx > 0 && idx % SECTION_TILES === 0) kind = "gate";
    if (this.mode === "city") {
      // districts: an entrance at each boundary, hints of the next district in the two stretches before it
      const into = idx % SECTION_TILES;
      const dk: DistrictTileKind = kind === "gate" ? "entrance" : into >= SECTION_TILES - 2 ? "approach" : "normal";
      const n = this.quality === "low" ? 3 : 6;
      const variant = (Math.imul(idx + 7, 0x9e3779b1) >>> 0) % n;
      const prev = dk === "entrance" ? sectionFor(this.mode, idx - 1).id : "";
      const next = dk === "approach" ? sectionFor(this.mode, idx + (SECTION_TILES - into)).id : "";
      return { section, variant, kind, key: `dist:${section}:${variant}:${dk}:${prev}:${next}`, district: { id: section as DistrictId, kind: dk, prev: (prev || undefined) as DistrictId | undefined, next: (next || undefined) as DistrictId | undefined } };
    }
    const n = this.quality === "low" ? 2 : 4;
    const variant = (Math.imul(idx + 7, 0x9e3779b1) >>> 0) % n;
    return { section, variant, kind, key: `${section}:${variant}:${kind}` };
  }

  private tileFor(spec: TileSpec): THREE.Group {
    let t = this.tiles.get(spec.key);
    if (!t) {
      t = spec.underground ? buildUndergroundTile(spec.underground, spec.variant) : spec.district ? buildDistrictTile(spec.district.id, spec.variant, spec.district.kind, this.quality, spec.district) : this.mode === "temple" ? buildTempleTile(this.lib, spec.section, spec.variant, spec.kind, this.quality) : buildCityTile(this.lib, spec.section, spec.variant, spec.kind, this.quality);
      // the town's buildings (one baked kit mesh per stretch, ~8k triangles) only receive shadows:
      // drawing them into the shadow map as well doubled the GPU work for shadows nobody sees
      if (this.mode !== "temple")
        t.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh && (m.material as THREE.Material)?.name === "colormap") m.castShadow = false;
        });
      // prepare the curve (materials and finer geometry) now, while the stretch is built ahead of
      // the runner, so nothing heavy happens when it scrolls into view
      curveObject(t);
      this.tiles.set(spec.key, t);
    }
    return t;
  }

  private slotPool = new Map<string, THREE.Object3D[][]>();
  private cornerProtos = new Map<string, THREE.Group>();
  private cornerFor(dir: "left" | "right", section: string): THREE.Group {
    const key = `${dir}:${section}`;
    let c = this.cornerProtos.get(key);
    if (!c) {
      c = buildCorner(this.lib, dir, section);
      this.cornerProtos.set(key, c);
    }
    return c;
  }

  /** the area's palette, blended toward the underground's inside a tunnel (past its portal) */
  private stagePalette(pz: number): Palette {
    const base = paletteAt(this.mode, pz);
    const st = this.mode === "city" ? this.sim.stages.find((x) => x.kind === "tunnel" && pz > x.z0 - 30 && pz < x.z1 + 10) : undefined;
    if (!st) return base;
    const inAt = st.z0 + 22; // the headwall sits 22 m into the portal stretch
    const outAt = st.z1 - TILE + 18.6;
    const k = Math.max(0, Math.min(1, (pz - inAt + 6) / 18, (outAt + 8 - pz) / 18));
    return k > 0 ? mixPalette(base, UNDERGROUND, k) : base;
  }
  private applyPalette(p: Palette) {
    const u = (this.sky.material as THREE.ShaderMaterial).uniforms;
    (u.top!.value as THREE.Color).set(p.top);
    (u.horizon!.value as THREE.Color).set(p.horizon);
    (u.bottom!.value as THREE.Color).set(p.bottom);
    (u.sun!.value as THREE.Color).set(p.sun);
    (u.sunDir!.value as THREE.Vector3).copy(p.sunDir);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.set(p.horizon);
    fog.near = p.fogNear;
    fog.far = p.fogFar;
    this.hemi.color.set(p.hemiSky);
    this.hemi.groundColor.set(p.hemiGround);
    this.hemi.intensity = p.hemiIntensity;
    this.sun.color.set(p.sun);
    this.sun.intensity = p.sunIntensity * 0.8;
    this.renderer.toneMappingExposure = p.exposure;
  }

  /**
   * If the device clearly can't keep up, lower the resolution once, by a single step, after a settling
   * period, and never below what still looks sharp; no continual changes in sharpness.
   */
  private adaptResolution(dt: number) {
    if (dt <= 0 || dt > 0.25) return;
    this.frameAvg = this.frameAvg * 0.97 + dt * 1000 * 0.03;
    this.sinceAdjust += dt;
    if (this.sinceAdjust < 8 || this.ratio < this.maxRatio) return;
    const floor = Math.min(this.maxRatio, Math.max(1, window.devicePixelRatio * 0.5));
    let next = this.ratio;
    if (this.frameAvg > 26) next = Math.max(floor, this.ratio * 0.8);
    if (next !== this.ratio) {
      this.ratio = next;
      const size = this.renderer.getSize(new THREE.Vector2());
      this.renderer.setPixelRatio(next);
      this.renderer.setSize(size.x, size.y, false);
      this.sinceAdjust = 0;
    }
  }

  dispose() {
    this.off();
    this.sparks.dispose();
    this.dust.dispose();
    this.renderer.dispose();
    void bake;
    void this.quality;
  }
}
