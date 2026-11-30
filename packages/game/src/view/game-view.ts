import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { RunSimulation } from "../sim/simulation";
import type { Entity } from "../sim/track";
import { LANE_WIDTH, laneX } from "../sim/constants";
import { Rng } from "../sim/rng";
import { buildBoard, buildCharacter, poseLimbs, type Limbs } from "./character";

export type Quality = "low" | "medium" | "high";

/** Cosmetic choices only; they never change gameplay or learning. */
export type Accessory = "none" | "cap" | "headphones" | "glasses" | "hood" | "crown";
export interface Cosmetics {
  body: string;
  accent?: string;
  skin?: string;
  accessory?: Accessory;
  board?: string | null; // board colour, when a board is equipped
  trail: string | null;
  sky: string;
  fog: string;
  deck: string;
}
const DEFAULT_COSMETICS: Cosmetics = { body: "#2BB3A3", trail: null, sky: "#1B2140", fog: "#2A2F55", deck: "#EFE6D2" };
const TRAIL_LEN = 24;

const COLORS = {
  sky: 0x1b2140,
  fog: 0x2a2f55,
  bridge: 0xefe6d2,
  bridgeEdge: 0xc9b98f,
  ink: 0x252b48,
  brass: 0xe0a93b,
  teal: 0x2bb3a3,
  coral: 0xe5675a,
  violet: 0x7c6cf2,
  paper: 0xfbf7ef,
};

const TILE = 40;
const TILE_COUNT = 6;
const MAX_QUILLS = 256;

/**
 * Three.js renderer for a RunSimulation. Reads simulation state every frame; never mutates it.
 * Art is original low-poly placeholder geometry ("The Endless Archive").
 */
export class GameView {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private tiles: THREE.Group[] = [];
  private player: THREE.Group;
  private playerBody: THREE.Mesh;
  private limbs: Limbs;
  private meshes = new Map<number, THREE.Object3D>();
  private quills: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();
  private geo: Record<string, THREE.BufferGeometry>;
  private mat: Record<string, THREE.Material>;
  private gateLabelCache = new Map<number, THREE.Mesh[]>();
  private time = 0;
  // adaptive resolution: lower the render scale when frames are slow, raise it when there is headroom
  private maxRatio = 1;
  private ratio = 1;
  private frameAvg = 16.7;
  private sinceAdjust = 0;
  private camX = 0;
  private sim: RunSimulation;
  private trail: THREE.InstancedMesh | null = null;
  private board: THREE.Group | null = null;
  private trailPoints: THREE.Vector3[] = [];

  constructor(canvas: HTMLCanvasElement, sim: RunSimulation, quality: Quality = "medium", cosmetics: Cosmetics = DEFAULT_COSMETICS) {
    this.sim = sim;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== "low", powerPreference: "high-performance" });
    this.maxRatio = Math.min(window.devicePixelRatio, quality === "high" ? 2 : quality === "medium" ? 1.5 : 1);
    this.ratio = this.maxRatio;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setClearColor(cosmetics.sky);
    this.scene.fog = new THREE.Fog(cosmetics.fog, 40, 150);
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 220);

    this.scene.add(new THREE.HemisphereLight(0xfff4e0, 0x30365e, 1.6));
    const sun = new THREE.DirectionalLight(0xffe2b0, 1.4);
    sun.position.set(-6, 12, -4);
    this.scene.add(sun);

    this.geo = {
      wall: new THREE.BoxGeometry(1.8, 3, 1.6),
      low: new THREE.BoxGeometry(1.9, 0.8, 0.5),
      high: new THREE.BoxGeometry(1.9, 0.35, 0.4),
      post: new THREE.CylinderGeometry(0.08, 0.08, 2.6, 6),
      cart: new THREE.BoxGeometry(1.7, 2.0, 2.4),
      quill: new THREE.OctahedronGeometry(0.28, 0),
      orb: new THREE.IcosahedronGeometry(0.45, 0),
      arch: new THREE.TorusGeometry(3.6, 0.18, 6, 24, Math.PI),
      panel: new THREE.PlaneGeometry(1.9, 1.1),
      door: new THREE.BoxGeometry(1.8, 2.6, 0.2),
      tower: new THREE.BoxGeometry(1, 1, 1),
    };
    const std = (color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
      new THREE.MeshStandardMaterial({ color, roughness: 0.75, flatShading: true, ...extra });
    this.mat = {
      bridge: std(new THREE.Color(cosmetics.deck).getHex()),
      edge: std(COLORS.bridgeEdge),
      ink: std(COLORS.ink),
      wall: std(0x8f5f3a),
      low: std(COLORS.ink, { emissive: 0x111428 }),
      high: std(COLORS.brass, { metalness: 0.6, roughness: 0.4 }),
      cart: std(0x5b6b8f),
      quill: std(COLORS.brass, { emissive: 0x6b4a10, metalness: 0.5, roughness: 0.3 }),
      magnet: std(COLORS.coral, { emissive: 0x5a1a14 }),
      shield: std(COLORS.teal, { emissive: 0x0f4a44 }),
      double: std(COLORS.violet, { emissive: 0x2a2266 }),
      heart: std(0xff3d6e, { emissive: 0x70102c }),
      arch: std(COLORS.violet, { emissive: 0x3a2f99 }),
      door: std(COLORS.teal, { emissive: 0x16766a, transparent: true, opacity: 0.75 }),
      tower: std(0xd9cbb0),
      towerDark: std(0x3a4170),
    };

    // bridge tiles with side "book towers": each tile is merged into one mesh per material
    // (about 3 draw calls per tile instead of ~20)
    const rng = new Rng("scenery");
    const deckGeo = new THREE.BoxGeometry(LANE_WIDTH * 3 + 1, 0.4, TILE).translate(0, -0.2, TILE / 2);
    for (let i = 0; i < TILE_COUNT; i++) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(deckGeo, this.mat.bridge));
      const edges: THREE.BufferGeometry[] = [];
      const light: THREE.BufferGeometry[] = [];
      const dark: THREE.BufferGeometry[] = [];
      for (const side of [-1, 1]) {
        edges.push(new THREE.BoxGeometry(0.3, 0.5, TILE).translate(side * (LANE_WIDTH * 1.5 + 0.5), 0.1, TILE / 2));
        if (quality !== "low") {
          for (let k = 0; k < 4; k++) {
            const h = 3 + rng.next() * 14;
            const w = 2 + rng.next() * 3;
            const d = 2 + rng.next() * 3;
            const box = new THREE.BoxGeometry(w, h, d).translate(side * (9 + rng.next() * 10), h / 2 - 6, k * 10 + rng.next() * 6);
            (rng.next() < 0.5 ? light : dark).push(box);
          }
        }
      }
      for (const lx of [-LANE_WIDTH / 2, LANE_WIDTH / 2]) edges.push(new THREE.BoxGeometry(0.06, 0.02, TILE).translate(lx, 0.01, TILE / 2));
      g.add(new THREE.Mesh(mergeGeometries(edges)!, this.mat.edge));
      if (light.length) g.add(new THREE.Mesh(mergeGeometries(light)!, this.mat.tower));
      if (dark.length) g.add(new THREE.Mesh(mergeGeometries(dark)!, this.mat.towerDark));
      for (const geo of [...edges, ...light, ...dark]) geo.dispose();
      g.position.z = i * TILE;
      this.scene.add(g);
      this.tiles.push(g);
    }

    // player: original courier figure made of simple shapes (shared with the shop preview)
    const built = buildCharacter(cosmetics);
    this.player = built.group;
    this.playerBody = built.body;
    this.limbs = built.limbs;
    this.scene.add(this.player);
    if (cosmetics.board) {
      this.board = buildBoard(cosmetics.board);
      this.board.visible = false;
      this.scene.add(this.board);
    }

    if (cosmetics.trail && quality !== "low") {
      const tm = new THREE.MeshBasicMaterial({ color: cosmetics.trail, transparent: true, opacity: 0.55 });
      this.trail = new THREE.InstancedMesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), tm, TRAIL_LEN);
      this.trail.count = 0;
      this.scene.add(this.trail);
    }

    this.quills = new THREE.InstancedMesh(this.geo.quill!, this.mat.quill!, MAX_QUILLS);
    this.quills.count = 0;
    this.scene.add(this.quills);
  }

  resize(width: number, height: number) {
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    // keep all three lanes visible on narrow portrait screens
    this.camera.fov = this.camera.aspect < 0.7 ? 72 : 62;
    this.camera.updateProjectionMatrix();
  }

  render(dt: number) {
    const sim = this.sim;
    this.time += dt;
    this.adaptResolution(dt);
    const pz = sim.z;

    // recycle bridge tiles
    for (const t of this.tiles) if (t.position.z + TILE < pz - 10) t.position.z += TILE * TILE_COUNT;

    // player pose
    this.player.position.set(sim.x, sim.y, pz);
    const running = sim.state === "running";
    const bob = running && !sim.jumping ? Math.abs(Math.sin(this.time * 14)) * 0.08 : 0;
    this.playerBody.scale.y = sim.sliding ? 0.45 : 0.85;
    poseLimbs(this.limbs, this.time, !running ? "idle" : sim.jumping ? "jump" : sim.sliding ? "slide" : sim.boardActive ? "idle" : "run");
    this.player.position.y += bob;
    this.player.rotation.z = THREE.MathUtils.lerp(this.player.rotation.z, (laneX(sim.lane) - sim.x) * -0.25, 0.3);
    this.player.rotation.x = sim.sliding ? -0.5 : 0;

    // board ride (blinks in the last 3 seconds)
    if (this.board) {
      const riding = sim.boardActive;
      this.board.visible = riding && (sim.boardT > 3 || Math.floor(this.time * 8) % 2 === 0);
      this.board.position.set(sim.x, sim.y + 0.05, pz);
      if (riding) this.player.position.y += 0.15;
    }

    // cosmetic trail
    if (this.trail) {
      if (running) this.trailPoints.unshift(new THREE.Vector3(sim.x, sim.y + 0.8, pz - 0.5));
      if (this.trailPoints.length > TRAIL_LEN) this.trailPoints.length = TRAIL_LEN;
      this.trailPoints.forEach((p, i) => {
        this.dummy.position.copy(p);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.setScalar(1 - i / TRAIL_LEN);
        this.dummy.updateMatrix();
        this.trail!.setMatrixAt(i, this.dummy.matrix);
      });
      this.dummy.scale.setScalar(1);
      this.trail.count = this.trailPoints.length;
      this.trail.instanceMatrix.needsUpdate = true;
    }

    // camera follows
    this.camX = THREE.MathUtils.lerp(this.camX, sim.x * 0.6, 0.12);
    this.camera.position.set(this.camX, 4.2, pz - 7.5);
    this.camera.lookAt(this.camX * 0.5, 1.2, pz + 10);

    // entities
    const seen = new Set<number>();
    let qi = 0;
    for (const e of sim.entities) {
      if (e.collected) continue;
      if (e.kind === "quill") {
        if (qi >= MAX_QUILLS) continue;
        this.dummy.position.set(laneX(e.lane), (e.y ?? 0.6) + Math.sin(this.time * 3 + e.id) * 0.08, e.z);
        this.dummy.rotation.set(0, this.time * 3 + e.id, 0);
        this.dummy.updateMatrix();
        this.quills.setMatrixAt(qi++, this.dummy.matrix);
        continue;
      }
      seen.add(e.id);
      let obj = this.meshes.get(e.id);
      if (!obj) {
        obj = this.makeEntity(e);
        this.meshes.set(e.id, obj);
        this.scene.add(obj);
      }
      obj.position.z = e.z;
      if (e.kind === "magnet" || e.kind === "shield" || e.kind === "double" || e.kind === "heart") obj.rotation.y = this.time * 2;
    }
    this.quills.count = qi;
    this.quills.instanceMatrix.needsUpdate = true;
    for (const [id, obj] of this.meshes) {
      if (!seen.has(id)) {
        this.scene.remove(obj);
        obj.traverse((o) => {
          const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
          if (m && m.map) {
            m.map.dispose();
            m.dispose();
          }
        });
        this.meshes.delete(id);
        this.gateLabelCache.delete(id);
      }
    }
    this.renderer.render(this.scene, this.camera);
  }

  private adaptResolution(dt: number) {
    if (dt <= 0 || dt > 0.25) return;
    this.frameAvg = this.frameAvg * 0.95 + dt * 1000 * 0.05;
    this.sinceAdjust += dt;
    if (this.sinceAdjust < 2) return;
    let next = this.ratio;
    if (this.frameAvg > 19 && this.ratio > 0.6) next = Math.max(0.6, this.ratio - 0.15);
    else if (this.frameAvg < 13 && this.ratio < this.maxRatio) next = Math.min(this.maxRatio, this.ratio + 0.1);
    if (next !== this.ratio) {
      this.ratio = next;
      const size = this.renderer.getSize(new THREE.Vector2());
      this.renderer.setPixelRatio(next);
      this.renderer.setSize(size.x, size.y, false);
      this.sinceAdjust = 0;
    }
  }

  /** Current render scale (for the FPS overlay). */
  get renderScale(): number {
    return this.ratio;
  }

  private makeEntity(e: Entity): THREE.Object3D {
    const x = laneX(e.lane);
    switch (e.kind) {
      case "wall": {
        const m = new THREE.Mesh(this.geo.wall, this.mat.wall);
        m.position.set(x, 1.5, e.z);
        if (e.len) m.scale.z = e.len / 1.6; // long barricades
        return m;
      }
      case "low": {
        const m = new THREE.Mesh(this.geo.low, this.mat.low);
        m.position.set(x, 0.4, e.z);
        return m;
      }
      case "high": {
        const g = new THREE.Group();
        const bar = new THREE.Mesh(this.geo.high, this.mat.high);
        bar.position.y = 1.35;
        const p1 = new THREE.Mesh(this.geo.post, this.mat.ink);
        p1.position.set(-0.95, 1.3, 0);
        const p2 = p1.clone();
        p2.position.x = 0.95;
        g.add(bar, p1, p2);
        g.position.set(x, 0, e.z);
        return g;
      }
      case "cart": {
        const m = new THREE.Mesh(this.geo.cart, this.mat.cart);
        m.position.set(x, 1.0, e.z);
        return m;
      }
      case "train": {
        const m = new THREE.Mesh(new THREE.BoxGeometry(2.0, 3.0, e.len ?? 20), this.mat.cart);
        m.position.set(x, 1.5, e.z);
        return m;
      }
      case "magnet":
      case "shield":
      case "double":
      case "heart": {
        const m = new THREE.Mesh(this.geo.orb, this.mat[e.kind]);
        m.position.set(x, 1.0, e.z);
        return m;
      }
      case "gate":
      case "checkpoint": {
        const g = new THREE.Group();
        const arch = new THREE.Mesh(this.geo.arch, this.mat.arch);
        arch.position.y = 0;
        g.add(arch);
        if (e.kind === "gate") {
          const enc = this.sim.encounters.find((en) => en.id === e.encounterId);
          enc?.choicesByLane.forEach((choice, lane) => {
            if (!choice) return;
            const label = makeLetterLabel(String.fromCharCode(65 + lane));
            const panel = new THREE.Mesh(this.geo.panel, label);
            panel.position.set(laneX(lane), 2.0, 0);
            panel.rotation.y = Math.PI; // face the camera (camera looks toward +z)
            g.add(panel);
          });
        }
        g.position.set(0, 0, e.z);
        return g;
      }
      case "door": {
        const m = new THREE.Mesh(this.geo.door, this.mat.door);
        m.position.set(x, 1.3, e.z);
        return m;
      }
      default:
        return new THREE.Object3D();
    }
  }

  dispose() {
    this.renderer.dispose();
    for (const g of Object.values(this.geo)) g.dispose();
    for (const m of Object.values(this.mat)) m.dispose();
  }
}

/** Text panel for gate answers. Large, high-contrast, wraps to 3 lines. */
/** A big single letter for an answer sign (the full answers are listed in the question panel). */
export function makeLetterLabel(letter: string): THREE.MeshBasicMaterial {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 296;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#FBF7EF";
  roundRect(ctx, 6, 6, 500, 284, 36);
  ctx.fill();
  ctx.lineWidth = 12;
  ctx.strokeStyle = "#7C6CF2";
  ctx.stroke();
  ctx.fillStyle = "#7C6CF2";
  ctx.beginPath();
  ctx.arc(256, 148, 118, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "800 190px Fredoka, Inter, system-ui, sans-serif";
  ctx.fillText(letter, 256, 160);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: tex, transparent: true, fog: false });
}

export function makeLabel(text: string): THREE.MeshBasicMaterial {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 296;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#FBF7EF";
  roundRect(ctx, 6, 6, 500, 284, 36);
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = "#7C6CF2";
  ctx.stroke();
  ctx.fillStyle = "#14182B";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  let size = 64;
  let lines: string[] = [];
  do {
    ctx.font = `700 ${size}px Inter, system-ui, sans-serif`;
    lines = wrap(ctx, text, 460);
    size -= 4;
  } while ((lines.length > 3 || lines.length * size * 1.2 > 250) && size > 26);
  lines.forEach((l, i) => ctx.fillText(l, 256, 148 + (i - (lines.length - 1) / 2) * size * 1.2));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: tex, transparent: true, fog: false });
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > max && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
