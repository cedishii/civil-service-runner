import * as THREE from "three";
import { Rng } from "../sim/rng";
import { bake, place, type AssetLibrary } from "./assets";
import { TILE, type TileKind } from "./sections";
import { mistMaterial, torchFlame, waterMaterial, waterfallMaterial } from "./living";

/**
 * Ruins Run scenery. Design rules (from playtest feedback):
 * - The path is always unmistakable: a paved causeway with carved raised curbs, and the world
 *   drops away (ravine, chasm or walls) right beside it. No open ground at path level.
 * - Corners are announced by the world itself: the run-up clears on the turn side, a torch-lit
 *   arch frames the side passage, and a carved wall closes the way straight ahead.
 * - Each area has its own identity: Jungle Causeway, Temple Halls, Cliffside Falls.
 */

const HALF = 4.5; // paved path spans x -4.5..4.5
const CURB = 4.75; // carved curb centre line

type Q = "low" | "medium" | "high";

// ---------- materials painted at runtime (no image files) ----------

const slabs = new Map<string, THREE.MeshStandardMaterial>();
const stones = new Map<string, THREE.MeshStandardMaterial>();

const SLAB_TONES: Record<string, { base: string; tones: string[]; moss: number }> = {
  jungle: { base: "#4f5a3c", tones: ["#a39a84", "#968d77", "#aea58e", "#8e8a72", "#9fa088", "#b1a78f"], moss: 0.5 },
  halls: { base: "#3a2c22", tones: ["#b08f6a", "#a08060", "#bf9c74", "#9a7a58", "#b8946c"], moss: 0.15 },
  falls: { base: "#3f4a4a", tones: ["#9aa3a0", "#8c9693", "#a6aeaa", "#86908e", "#9fa8a4"], moss: 0.35 },
};

/** Weathered paving slabs, hand-painted at runtime. */
export function slabMaterial(theme = "jungle"): THREE.MeshStandardMaterial {
  const hit = slabs.get(theme);
  if (hit) return hit;
  const t = SLAB_TONES[theme] ?? SLAB_TONES.jungle!;
  const S = 512;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.fillStyle = t.base;
  g.fillRect(0, 0, S, S);
  const rng = new Rng(`slab-${theme}`);
  const rows = 4;
  const rh = S / rows;
  for (let r = 0; r < rows; r++) {
    let x = r % 2 ? -rh * 0.6 : 0;
    while (x < S) {
      const w = rh * (1 + rng.next() * 0.8);
      const pad = 5;
      const draw = (ox: number) => {
        g.beginPath();
        g.roundRect(x + pad + ox, r * rh + pad, w - pad * 2, rh - pad * 2, 10 + rng.next() * 8);
        g.fillStyle = rng.pick(t.tones);
        g.fill();
        const grad = g.createLinearGradient(x + ox, r * rh, x + ox + w, r * rh + rh);
        grad.addColorStop(0, "rgba(255,250,230,0.25)");
        grad.addColorStop(1, "rgba(30,40,20,0.3)");
        g.fillStyle = grad;
        g.fill();
        for (let m = 0; m < 3; m++) {
          if (rng.next() > t.moss) continue;
          g.fillStyle = `rgba(${90 + rng.int(0, 30)},${120 + rng.int(0, 30)},${50 + rng.int(0, 20)},${0.25 + rng.next() * 0.3})`;
          g.beginPath();
          g.ellipse(x + ox + rng.next() * w, r * rh + rng.next() * rh, 6 + rng.next() * 18, 4 + rng.next() * 10, rng.next() * 3, 0, Math.PI * 2);
          g.fill();
        }
        if (rng.next() < 0.5) {
          g.strokeStyle = "rgba(40,40,30,0.45)";
          g.lineWidth = 2;
          g.beginPath();
          let cx = x + ox + w * 0.3;
          let cy = r * rh + rh * 0.2;
          g.moveTo(cx, cy);
          for (let k = 0; k < 4; k++) {
            cx += (rng.next() - 0.3) * 30;
            cy += rng.next() * 25;
            g.lineTo(cx, cy);
          }
          g.stroke();
        }
      };
      draw(0);
      if (x + w > S) draw(-S);
      x += w;
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 });
  slabs.set(theme, m);
  return m;
}

const STONE_TONES: Record<string, [string, string, string]> = {
  jungle: ["#8f927c", "#a4a58c", "#6f7a55"],
  halls: ["#b8946c", "#c9a57a", "#7a5a3a"],
  falls: ["#8f9a98", "#a3acaa", "#5f6e6a"],
};

/** Carved temple blocks with glyphs: used for curbs, walls, pillars and lintels. */
export function carvedStone(theme = "jungle"): THREE.MeshStandardMaterial {
  const hit = stones.get(theme);
  if (hit) return hit;
  const [a, b, moss] = STONE_TONES[theme] ?? STONE_TONES.jungle!;
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.fillStyle = "#3a352c";
  g.fillRect(0, 0, S, S);
  const rng = new Rng(`carve-${theme}`);
  const rows = 4;
  const rh = S / rows;
  for (let r = 0; r < rows; r++) {
    let x = r % 2 ? -rh * 0.7 : 0;
    while (x < S) {
      const w = rh * (1.3 + rng.next() * 0.7);
      for (const ox of [0, -S]) {
        if (ox && x + w <= S) continue;
        const bx = x + ox + 3;
        const by = r * rh + 3;
        g.fillStyle = rng.next() < 0.5 ? a : b;
        g.fillRect(bx, by, w - 6, rh - 6);
        const grad = g.createLinearGradient(bx, by, bx, by + rh);
        grad.addColorStop(0, "rgba(255,245,220,0.3)");
        grad.addColorStop(1, "rgba(20,15,10,0.35)");
        g.fillStyle = grad;
        g.fillRect(bx, by, w - 6, rh - 6);
        // glyph carvings on some blocks
        if (rng.next() < 0.45) {
          g.strokeStyle = "rgba(40,30,20,0.55)";
          g.lineWidth = 3;
          const cx = bx + (w - 6) / 2;
          const cy = by + (rh - 6) / 2;
          const kind = rng.int(0, 3);
          g.beginPath();
          if (kind === 0) g.arc(cx, cy, rh * 0.25, 0, Math.PI * 2);
          else if (kind === 1) {
            for (let k = 0; k < 3; k++) g.arc(cx, cy, rh * (0.08 + k * 0.08), k, k + 4);
          } else if (kind === 2) {
            g.moveTo(cx - rh * 0.3, cy);
            g.lineTo(cx, cy - rh * 0.25);
            g.lineTo(cx + rh * 0.3, cy);
            g.lineTo(cx, cy + rh * 0.25);
            g.closePath();
          } else {
            g.rect(cx - rh * 0.25, cy - rh * 0.2, rh * 0.5, rh * 0.4);
            g.moveTo(cx, cy - rh * 0.2);
            g.lineTo(cx, cy + rh * 0.2);
          }
          g.stroke();
        }
        if (rng.next() < 0.35) {
          g.fillStyle = moss + "aa";
          g.beginPath();
          g.ellipse(bx + rng.next() * w, by + (rh - 6) * (0.6 + rng.next() * 0.4), 10 + rng.next() * 18, 5 + rng.next() * 6, 0, 0, Math.PI * 2);
          g.fill();
        }
      }
      x += w;
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 });
  stones.set(theme, m);
  return m;
}

/** A box of carved stone with world-scaled texture coordinates (1 texture repeat = 2 m). */
export function stoneBox(theme: string, w: number, h: number, d: number, x: number, y: number, z: number): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  const nor = geo.getAttribute("normal") as THREE.BufferAttribute;
  const uv = geo.getAttribute("uv") as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(nor.getX(i));
    const ny = Math.abs(nor.getY(i));
    const px = pos.getX(i) + x;
    const py = pos.getY(i) + y;
    const pz = pos.getZ(i) + z;
    if (ny > 0.5) uv.setXY(i, px / 2, pz / 2);
    else if (nx > 0.5) uv.setXY(i, pz / 2, py / 2);
    else uv.setXY(i, px / 2, py / 2);
  }
  const m = new THREE.Mesh(geo, carvedStone(theme));
  m.position.set(x, y, z);
  return m;
}

const woods: THREE.MeshStandardMaterial[] = [];
let rope: THREE.MeshStandardMaterial | null = null;
export function woodMaterial(i: 0 | 1): THREE.MeshStandardMaterial {
  if (!woods.length) woods.push(new THREE.MeshStandardMaterial({ color: "#a0703f", roughness: 0.9 }), new THREE.MeshStandardMaterial({ color: "#7d5430", roughness: 0.9 }));
  return woods[i]!;
}
export function ropeMaterial(): THREE.MeshStandardMaterial {
  return (rope ??= new THREE.MeshStandardMaterial({ color: "#d8c08a", roughness: 1 }));
}

function box(mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.y = ry;
  return m;
}

function pathSlab(theme: string, from = 0, to = TILE): THREE.Mesh {
  const len = to - from;
  const geo = new THREE.PlaneGeometry(HALF * 2, len);
  geo.rotateX(-Math.PI / 2);
  const uv = geo.getAttribute("uv") as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, (uv.getY(i) * len) / 4.4);
  const m = new THREE.Mesh(geo, slabMaterial(theme));
  m.position.set(0, 0.02, from + len / 2);
  return m;
}

// ---------- building blocks ----------

interface Ctx {
  lib: AssetLibrary;
  rng: Rng;
  q: Q;
  theme: string;
  parts: THREE.Object3D[];
  live: THREE.Object3D[];
  /** Side of a cleared corner opening (approach stretches), or 0. */
  open: -1 | 0 | 1;
  /** Skip decoration before this z (exit stretches overlap the corner square). */
  startZ: number;
}

const STATUE_TINT: Record<string, string> = { jungle: "#b9b48f", halls: "#e6bd8c", falls: "#a9bcba" };
const ROCK_TINT: Record<string, string> = { jungle: "#9c917a", halls: "#a07a58", falls: "#8c8a84" };
const tints = new Map<string, THREE.Material>();
/** Recolours a kit model (statues, cliffs) to the area's stone so pale kit colours never clash. */
export function tintTo(o: THREE.Object3D, color: string) {
  const c = new THREE.Color(color);
  o.traverse((m) => {
    const mesh = m as THREE.Mesh;
    if (!mesh.isMesh) return;
    const src = mesh.material as THREE.MeshStandardMaterial;
    const key = `${src.uuid}:${color}`;
    let t = tints.get(key) as THREE.MeshStandardMaterial | undefined;
    if (!t) {
      t = src.clone();
      t.color.multiply(c);
      tints.set(key, t);
    }
    mesh.material = t;
  });
}
export const statueTint = (theme: string) => STATUE_TINT[theme] ?? STATUE_TINT.jungle!;

const T = (ctx: Ctx, name: string, x: number, y: number, z: number, ry = 0, s: number | [number, number, number] = 3) => {
  const o = place(ctx.lib, `t:${name}`, x, y, z, ry, s);
  if (name.startsWith("statue_")) tintTo(o, statueTint(ctx.theme));
  else if (name.startsWith("cliff_") || name.startsWith("rock_tall")) tintTo(o, ROCK_TINT[ctx.theme] ?? ROCK_TINT.jungle!);
  ctx.parts.push(o);
};

/** A carved square column with base and capital (matches the area's stone). */
function column(ctx: Ctx, x: number, z: number, h: number, w = 1.1) {
  ctx.parts.push(stoneBox(ctx.theme, w + 0.5, 0.5, w + 0.5, x, 0.25, z));
  ctx.parts.push(stoneBox(ctx.theme, w, h - 1, w, x, (h - 1) / 2 + 0.5, z));
  ctx.parts.push(stoneBox(ctx.theme, w + 0.6, 0.6, w + 0.6, x, h - 0.2, z));
}

/** True where decoration may go: not in the cleared corner opening, not inside the corner square. */
function free(ctx: Ctx, side: number, z: number, opening = 26): boolean {
  if (z < ctx.startZ) return false;
  if (ctx.open !== 0 && side === ctx.open && z > opening) return false;
  return true;
}

/** Carved raised curbs along both edges, with little gaps, so the path edge reads from far away. */
function curbs(ctx: Ctx, h = 0.5) {
  for (const side of [-1, 1]) {
    for (let z = 0.2; z < TILE; z += 4) {
      const len = 3.6;
      const zc = z + len / 2;
      if (!free(ctx, side, zc, 35.2)) continue;
      ctx.parts.push(stoneBox(ctx.theme, 0.55, h, len, side * CURB, h / 2 - 0.02, zc));
    }
  }
}

/** The rock spine under the causeway, dropping into the ravine. */
function spine(ctx: Ctx, depth = 3) {
  for (let z = 2; z < TILE; z += 4) {
    if (z < ctx.startZ - 2) continue;
    for (const side of [-1, 1]) {
      for (let k = 0; k < depth; k++) T(ctx, "cliff_block_rock", side * 3.4, -4 - k * 4, z, ctx.rng.int(0, 3) * (Math.PI / 2), [4.2, 4, 4.2]);
    }
  }
}

function mist(ctx: Ctx, y = -9) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(160, TILE).rotateX(-Math.PI / 2), mistMaterial());
  m.position.set(0, y, TILE / 2);
  m.renderOrder = -1;
  ctx.live.push(m);
}

function torch(ctx: Ctx, x: number, y: number, z: number, size = 1) {
  ctx.live.push(torchFlame(x, y, z, size));
}

/** Rope-and-plank bridge over a chasm. */
function ropeBridge(ctx: Ctx) {
  const rng2 = new Rng(`planks-${ctx.rng.next()}`);
  for (let z = 0.7; z < TILE; z += 1.35) {
    if (z < ctx.startZ) continue;
    const plank = box(rng2.next() < 0.5 ? woodMaterial(0) : woodMaterial(1), HALF * 2 + 0.4, 0.22, 1.1, (rng2.next() - 0.5) * 0.3, -0.12, z, (rng2.next() - 0.5) * 0.06);
    ctx.parts.push(plank);
  }
  for (const side of [-1, 1]) {
    ctx.parts.push(box(woodMaterial(1), 0.35, 0.4, TILE, side * (HALF + 0.1), -0.3, TILE / 2));
    for (let z = 4; z < TILE; z += 8) {
      if (!free(ctx, side, z, 35)) continue;
      ctx.parts.push(box(woodMaterial(1), 0.25, 1.5, 0.25, side * (HALF + 0.15), 0.6, z));
    }
    ctx.parts.push(box(ropeMaterial(), 0.08, 0.08, TILE, side * (HALF + 0.15), 1.2, TILE / 2));
  }
}

/** A carved archway spanning the path, with vines hanging from the lintel: frames the run like a gate. */
function archway(ctx: Ctx, z: number, height = 7) {
  if (!free(ctx, 1, z, 26) || !free(ctx, -1, z, 26)) return;
  for (const side of [-1, 1]) {
    ctx.parts.push(stoneBox(ctx.theme, 1.1, height, 1.1, side * 5.4, height / 2, z));
    ctx.parts.push(stoneBox(ctx.theme, 1.5, 0.5, 1.5, side * 5.4, 0.25, z));
  }
  ctx.parts.push(stoneBox(ctx.theme, 12.4, 1.1, 1.4, 0, height + 0.5, z));
  ctx.parts.push(stoneBox(ctx.theme, 8.6, 0.5, 1.0, 0, height - 0.25, z));
  if (ctx.q !== "low") for (const x of [-3.6, -1.2, 1.5, 3.8]) if (ctx.rng.next() < 0.7) T(ctx, "hanging_moss", x, height - 1.6 - ctx.rng.next() * 0.8, z, 0, [8, 4 + ctx.rng.next() * 3, 8]);
  torch(ctx, 4.7, height * 0.55, z - 0.6, 1.1);
  torch(ctx, -4.7, height * 0.55, z - 0.6, 1.1);
}

const FLAG_COLORS = ["#c9473a", "#e8b04a", "#3f8f7a", "#e6dcc4", "#5a6fb0"];
let flagMat: THREE.MeshStandardMaterial | null = null;
/** Strings of faded cloth prayer flags across the path, swaying. */
function prayerFlags(ctx: Ctx, z: number, y = 7.5) {
  const pos: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  const half = 6;
  for (let i = 0; i < 16; i++) {
    const t0 = i / 16;
    const t1 = (i + 0.75) / 16;
    const sag = (t: number) => y - Math.sin(t * Math.PI) * 1.2;
    const x0 = -half + t0 * half * 2;
    const x1 = -half + t1 * half * 2;
    pos.push(x0, sag(t0), 0, x1, sag(t1), 0, x1, sag(t1) - 0.7, 0, x0, sag(t0), 0, x1, sag(t1) - 0.7, 0, x0, sag(t0) - 0.7, 0);
    c.set(FLAG_COLORS[i % FLAG_COLORS.length]!);
    for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  flagMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 });
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, flagMat));
  g.position.z = z;
  g.userData.anim = "sway";
  g.userData.phase = z * 0.7;
  ctx.live.push(g);
}

// ---------- areas ----------

function jungle(ctx: Ctx, variant: number) {
  const { rng, q } = ctx;
  const bridge = variant % 4 === 3;
  if (bridge) ropeBridge(ctx);
  else {
    ctx.parts.push(pathSlab("jungle", ctx.startZ));
    curbs(ctx);
    spine(ctx);
  }
  mist(ctx);
  // the jungle rises out of the ravine on both sides: canopies around and above path height
  for (const side of [-1, 1]) {
    for (let z = 2 + rng.next() * 4; z < TILE; z += 4.5 + rng.next() * 4) {
      if (!free(ctx, side, z)) continue;
      const x = side * (9 + rng.next() * 16);
      const pick = rng.next();
      if (pick < 0.55) T(ctx, rng.pick(["tree_fat_darkh", "tree_detailed_dark", "tree_oak_dark"]), x, -9, z, rng.next() * 6, 9 + rng.next() * 4);
      else if (pick < 0.85) T(ctx, rng.pick(["tree_palmTall", "tree_palmDetailedTall", "tree_palmBend"]), x, -8, z, rng.next() * 6, 8 + rng.next() * 3);
      else {
        // a rock pillar rising from the mist
        const s = 4 + rng.next() * 2;
        T(ctx, rng.pick(["rock_tallA", "rock_tallB", "rock_tallE"]), x, -12, z, rng.next() * 6, [s, s * 2.4, s]);
      }
    }
    // near the path: ferns and flowers clinging to the spine edge, below the curb line
    if (q !== "low") {
      for (let z = 3; z < TILE; z += 7 + rng.next() * 6) {
        if (!free(ctx, side, z)) continue;
        T(ctx, rng.pick(["plant_bushLarge", "plant_flatTall", "grass_leafsLarge", "plant_bushLargeTriangle"]), side * (5.6 + rng.next() * 0.8), -0.9, z, rng.next() * 6, 2.6 + rng.next() * 1.4);
      }
    }
  }
  // ruins along the causeway: broken columns on the curbs, now and then carrying a torch
  if (!bridge) {
    for (let z = 6 + (variant % 3) * 4; z < TILE; z += 14) {
      const side = (Math.round(z) + variant) % 2 ? 1 : -1;
      if (!free(ctx, side, z)) continue;
      const broken = rng.next() < 0.5;
      T(ctx, broken ? "statue_columnDamaged" : "statue_column", side * (CURB + 0.6), 0, z, rng.next() * 6, [3.4, broken ? 3.6 : 4.6, 3.4]);
      if (!broken) torch(ctx, side * (CURB + 0.6), 4.7, z, 1.2);
    }
  }
  // carved archways over the causeway
  if (!bridge && variant % 2 === 0) archway(ctx, 20 + (variant % 4) * 3);
  else if (bridge) prayerFlags(ctx, 20, 6.5);
  // a half-sunken statue head watching from the jungle
  if (variant % 3 === 1 && q !== "low") {
    const side = variant % 2 ? 1 : -1;
    if (free(ctx, side, 20)) T(ctx, "statue_head", side * 17, -5, 20, side > 0 ? -Math.PI / 2 : Math.PI / 2, 7);
  }
}

function halls(ctx: Ctx, variant: number) {
  const { rng } = ctx;
  const th = "halls";
  ctx.parts.push(pathSlab(th, ctx.startZ));
  curbs(ctx, 0.35);
  spine(ctx, 2);
  const courtyard = variant % 3 === 2; // roof open to the sky, low walls
  const wallH = courtyard ? 2.4 : 8;
  for (const side of [-1, 1]) {
    // massive carved walls, broken by the corner opening when there is one
    const a = Math.max(0, ctx.startZ);
    const b = ctx.open === side ? 34.8 : TILE;
    if (b > a) ctx.parts.push(stoneBox(th, 1.4, wallH, b - a, side * 7.2, wallH / 2 - 0.5, (a + b) / 2));
    // columns in front of the walls, torches on every other one
    for (let z = 3.3; z < TILE; z += 6.67) {
      if (!free(ctx, side, z, 33)) continue;
      column(ctx, side * 5.8, z, courtyard ? 2.6 : 6.6);
      if (Math.round(z / 6.67) % 2 === (side > 0 ? 0 : 1)) torch(ctx, side * 5.4, courtyard ? 2.3 : 3.9, z - 0.2, 1.2);
    }
    // niches with statue heads
    if (!courtyard && rng.next() < 0.6) {
      const z = 10 + rng.next() * 20;
      if (free(ctx, side, z)) T(ctx, "statue_head", side * 6.4, 1.4, z, side > 0 ? -Math.PI / 2 : Math.PI / 2, 2.2);
    }
  }
  if (!courtyard) {
    // roof beams overhead with hanging moss
    for (let z = 5; z < TILE; z += 10) {
      if (z < ctx.startZ) continue;
      ctx.parts.push(stoneBox(th, 15.8, 1.2, 1.6, 0, 7.6, z));
      if (ctx.q !== "low") for (const x of [-3.8, 3.9]) if (rng.next() < 0.6) T(ctx, "hanging_moss", x, 6.2, z + 0.85, 0, [7, 4 + rng.next() * 2, 7]);
    }
    // a dark ceiling far above, so the halls feel enclosed
    const ceil = stoneBox(th, 16, 0.6, TILE - ctx.startZ, 0, 8.5, (TILE + ctx.startZ) / 2);
    ceil.castShadow = false;
    ctx.live.push(ceil); // unbaked so it casts no shadow over the whole hall
  } else {
    // courtyard: the jungle looms over the low walls
    for (const side of [-1, 1]) for (let z = 4; z < TILE; z += 9) if (free(ctx, side, z)) T(ctx, rng.pick(["tree_palmTall", "tree_fat_darkh", "tree_palmBend"]), side * (11 + rng.next() * 6), -1, z, rng.next() * 6, 6 + rng.next() * 3);
  }
}

function falls(ctx: Ctx, variant: number) {
  const { rng, q } = ctx;
  const th = "falls";
  const bridge = variant % 4 === 3;
  const cliffSide = variant % 2 ? 1 : -1; // the cliff rises on one side, the chasm opens on the other
  if (bridge) ropeBridge(ctx);
  else {
    ctx.parts.push(pathSlab(th, ctx.startZ));
    curbs(ctx);
    spine(ctx, 4);
  }
  // river far below
  const river = new THREE.Mesh(new THREE.PlaneGeometry(220, TILE).rotateX(-Math.PI / 2), waterMaterial());
  river.position.set(-cliffSide * 30, -24, TILE / 2);
  ctx.live.push(river);
  mist(ctx, -14);
  if (!bridge) {
    // the cliff wall: two tiers of rock with ferns, waterfalls pouring past the path into the gorge
    for (let z = 2; z < TILE; z += 4) {
      if (!free(ctx, cliffSide, z, 30)) continue;
      // stepped, uneven rock: each block a little in or out, taller or shorter
      const inset = rng.next() * 1.4;
      T(ctx, "cliff_block_rock", cliffSide * (8.4 + inset), -10, z, rng.int(0, 3) * (Math.PI / 2), [4.4, 10, 4.4]);
      T(ctx, "cliff_block_rock", cliffSide * (9.2 + rng.next() * 1.6), 0, z + rng.next(), rng.int(0, 3) * (Math.PI / 2), [4.4, 6 + rng.next() * 6, 4.4]);
      if (rng.next() < 0.5) T(ctx, rng.pick(["rock_largeA", "rock_largeC", "stone_largeC"]), cliffSide * (6.4 + inset), 0, z + 1, rng.next() * 6, 2.6 + rng.next() * 1.4);
      if (q !== "low" && rng.next() < 0.5) T(ctx, rng.pick(["plant_bushLarge", "grass_leafsLarge", "plant_flatTall"]), cliffSide * (6.6 + inset), 3 + rng.next() * 6, z, rng.next() * 6, 2.8);
      if (q !== "low" && rng.next() < 0.35) T(ctx, "hanging_moss", cliffSide * (6.3 + inset), 4 + rng.next() * 4, z, cliffSide > 0 ? -Math.PI / 2 : Math.PI / 2, [8, 6, 8]);
    }
    const wz = 8 + (variant % 3) * 10;
    if (free(ctx, cliffSide, wz, 30)) {
      const fall = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 34), waterfallMaterial());
      fall.position.set(cliffSide * 6.1, -4, wz);
      fall.rotation.y = cliffSide > 0 ? -Math.PI / 2 : Math.PI / 2;
      ctx.live.push(fall);
    }
    // a wooden rail on the chasm side
    for (let z = 2; z < TILE; z += 5) if (free(ctx, -cliffSide, z, 34)) ctx.parts.push(box(woodMaterial(1), 0.22, 1.3, 0.22, -cliffSide * (CURB + 0.05), 0.6, z));
    const railLen = ctx.open === -cliffSide ? 34 - ctx.startZ : TILE - ctx.startZ;
    ctx.parts.push(box(ropeMaterial(), 0.07, 0.07, railLen, -cliffSide * (CURB + 0.05), 1.15, ctx.startZ + railLen / 2));
  }
  if (variant % 2 === 1) prayerFlags(ctx, 14, 7.2);
  else if (!bridge) archway(ctx, 26, 6.6);
  // across the gorge: rock spires rising from the river, then distant cliffs with waterfalls
  const far = -cliffSide;
  for (let z = 6; z < TILE; z += 13) {
    if (!free(ctx, far, z, 20)) continue;
    const sp = 5 + rng.next() * 4;
    T(ctx, rng.pick(["rock_tallA", "rock_tallB", "rock_tallE"]), far * (16 + rng.next() * 10), -26, z, rng.next() * 6, [sp, sp * 4.4, sp]);
    if (q !== "low") T(ctx, rng.pick(["tree_palmTall", "plant_bushLarge"]), far * (16 + rng.next() * 2), -26 + sp * 4.4 - 0.6, z, rng.next() * 6, 4);
  }
  for (let z = 0; z < TILE; z += 10) {
    if (!free(ctx, far, z, 18)) continue;
    const x = far * (38 + rng.next() * 14);
    T(ctx, "cliff_block_rock", x, -24, z, rng.next() * 6, [12, 26, 12]);
    if (q !== "low" && rng.next() < 0.6) T(ctx, rng.pick(["tree_palmTall", "tree_fat_darkh"]), x, 2, z + 2, rng.next() * 6, 6);
  }
  if (q !== "low" && variant % 2 === 0 && free(ctx, far, 20, 18)) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(7, 30), waterfallMaterial());
    f.position.set(far * 32, -10, 20);
    f.rotation.y = far > 0 ? -Math.PI / 2 : Math.PI / 2;
    ctx.live.push(f);
  }
}

/** A monumental gateway marking the start of a new area. */
function gateway(ctx: Ctx, theme: string) {
  const z = 20;
  for (const side of [-1, 1]) {
    ctx.parts.push(stoneBox(theme, 2.2, 10, 2.2, side * 6.3, 4.5, z));
    ctx.parts.push(stoneBox(theme, 3, 1, 3, side * 6.3, -0.2, z));
    T(ctx, "statue_head", side * 6.3, 10.6, z, Math.PI, 2.6);
    torch(ctx, side * 5.0, 3.6, z - 1.2, 1.4);
  }
  ctx.parts.push(stoneBox(theme, 15, 1.8, 2.8, 0, 9.4, z));
  ctx.parts.push(stoneBox(theme, 11, 0.8, 2.2, 0, 8.2, z));
}

/** One 40 m stretch of the Ruins Run world, plus its animated parts (torches, water, mist). */
export function buildTempleTile(lib: AssetLibrary, section: string, variant: number, kind: TileKind, quality: Q): THREE.Group {
  const ctx: Ctx = {
    lib,
    rng: new Rng(`temple-${section}-${variant}-${kind}`),
    q: quality,
    theme: section,
    parts: [],
    live: [],
    open: kind === "approach-left" ? 1 : kind === "approach-right" ? -1 : 0,
    startZ: kind === "exit" ? 5.2 : 0,
  };
  if (section === "halls") halls(ctx, variant);
  else if (section === "falls") falls(ctx, variant);
  else jungle(ctx, variant);
  if (kind === "gate") gateway(ctx, section);
  return finish(ctx);
}

function finish(ctx: Ctx): THREE.Group {
  const group = new THREE.Group();
  for (const p of ctx.parts) group.add(p);
  const out = new THREE.Group();
  for (const m of bake([group])) out.add(m);
  for (const l of ctx.live) out.add(l);
  return out;
}

/**
 * The corner itself, placed at the junction: paving for the corner square, a carved wall closing the
 * way ahead, and a torch-lit arch framing the side passage so the turn reads from far away.
 * Positions are relative to the junction (z = 0 is the centre line of the side passage).
 */
export function buildCorner(lib: AssetLibrary, dir: "left" | "right", section: string): THREE.Group {
  const theme = section;
  const turn = dir === "left" ? 1 : -1; // lane 0 / screen-left is world +x
  const away = -turn;
  const ctx: Ctx = { lib, rng: new Rng(`corner-${dir}-${section}`), q: "medium", theme, parts: [], live: [], open: 0, startZ: 0 };
  ctx.parts.push(pathSlab(theme, 0, HALF + 0.1));
  for (const z of [2, 6]) for (const side of [-1, 1]) T(ctx, "cliff_block_rock", side * 3.4, -4, z, 0, [4.2, 4, 4.2]);
  // the wall straight ahead: a carved temple face with a great statue head
  ctx.parts.push(stoneBox(theme, 18, 11, 2.4, 0, 4.3, HALF + 1.6));
  ctx.parts.push(stoneBox(theme, 19, 1.4, 3, 0, 10.2, HALF + 1.6));
  T(ctx, "statue_head", away * 2.2, 0, HALF + 0.2, Math.PI, 5.5);
  T(ctx, "statue_column", away * 4.4, 0, HALF + 0.1, 0, [3.6, 6, 3.6]);
  // the far side of the corner stays closed: curb and a rock wall
  ctx.parts.push(stoneBox(theme, 0.55, 0.5, HALF * 2 + 0.6, away * CURB, 0.23, 0.1));
  for (const z of [-2.5, 1.5]) T(ctx, "cliff_block_rock", away * 8, -6, z, 0, [4.2, 12, 4.2]);
  // the side passage: an arch with torches, facing the runner
  for (const zz of [-HALF - 0.5, HALF + 0.5]) {
    ctx.parts.push(stoneBox(theme, 1.3, 8, 1.3, turn * 5.1, 3.6, zz));
    torch(ctx, turn * 4.2, 3.3, zz - (zz < 0 ? 0.8 : -0.1), 1.5);
  }
  ctx.parts.push(stoneBox(theme, 1.6, 1.4, HALF * 2 + 3, turn * 5.1, 8.1, 0));
  T(ctx, "statue_head", turn * 5.1, 8.8, 0, (-turn * Math.PI) / 2, 2.2);
  return finish(ctx);
}
