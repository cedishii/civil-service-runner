import * as THREE from "three";
import { Rng } from "../sim/rng";
import { KIT, bake, place, type AssetLibrary } from "./assets";
import { FACE, buildTile, cobbleMaterial, roadGeometry, townhouse } from "./scenery";
import { TILE, type TileKind } from "./sections";

/**
 * Sky Town Dash scenery: Market Quarter (the original town stretches), Skyship Docks and Castle
 * Ramparts, joined by fortified gateways. Animated parts (flags, moored skyships) stay unbaked.
 */

type Q = "low" | "medium" | "high";
const ROAD_HALF = 4.5;

interface Ctx {
  lib: AssetLibrary;
  rng: Rng;
  q: Q;
  parts: THREE.Object3D[];
  live: THREE.Object3D[];
}

const P = (ctx: Ctx, name: string, x: number, y: number, z: number, ry = 0, s: number | [number, number, number] = KIT) => {
  const o = place(ctx.lib, name, x, y, z, ry, s);
  ctx.parts.push(o);
  return o;
};
const L = (ctx: Ctx, name: string, x: number, y: number, z: number, ry = 0, s: number | [number, number, number] = KIT, anim = "sway") => {
  const o = place(ctx.lib, name, x, y, z, ry, s);
  o.userData.anim = anim;
  o.userData.phase = (x * 3.1 + z * 1.7) % 6.28;
  ctx.live.push(o);
  return o;
};

function road(ctx: Ctx) {
  const r = new THREE.Mesh(roadGeometry(), cobbleMaterial());
  r.position.set(0, 0.02, TILE / 2);
  ctx.parts.push(r);
}

/** Causeway walls under the road, as in the market stretches. */
function causeway(ctx: Ctx, material = "wall", depth = 2) {
  const rows = Math.round(TILE / KIT);
  const zs = TILE / rows;
  for (let r = 0; r < rows; r++) {
    const z = (r + 0.5) * zs;
    for (const side of [-1, 1]) for (let k = 1; k <= depth; k++) P(ctx, material, side * KIT, -k * KIT, z, side > 0 ? FACE["+x"] : FACE["-x"], [KIT, KIT, zs]);
  }
}

// ---------- Skyship Docks ----------

function docks(ctx: Ctx, variant: number) {
  const { rng, q } = ctx;
  road(ctx);
  causeway(ctx);
  const pier = variant % 3 === 2; // an open pier with ships on both sides
  const sides = pier ? [-1, 1] : [1];
  // quay rail along the road
  for (const side of [-1, 1]) for (let z = 1.5; z < TILE; z += KIT) P(ctx, "fence", side * KIT, 0, z, side > 0 ? FACE["+x"] : FACE["-x"], [KIT, KIT * 0.75, KIT]);
  for (const side of sides) {
    // wooden jetties reaching out into the sky, with skyships moored alongside
    for (const jz of [8, 28]) {
      for (let k = 0; k < 4; k++) P(ctx, "h:platform-planks", side * (6.4 + k * 2.6), -0.2, jz, Math.PI / 2, [1.4, 1.4, 1.0]);
      P(ctx, "h:structure-platform-dock-small", side * 5.8, -1.1, jz, side > 0 ? 0 : Math.PI, 1.0);
      // cargo on the jetty
      P(ctx, rng.pick(["h:crate", "h:crate-bottles"]), side * 8.2, 0, jz - 0.8, rng.next() * 0.4, 0.9);
      P(ctx, "h:barrel", side * 10.4, 0, jz + 0.8, 0, 0.75);
      if (rng.next() < 0.5) P(ctx, "h:chest", side * 12.4, 0, jz - 0.6, side > 0 ? -Math.PI / 2 : Math.PI / 2, 0.8);
      // the moored ship: hull level with the jetty, sails up, bobbing gently
      const ship = rng.pick(["h:ship-small", "h:ship-medium", "h:ship-large"]);
      L(ctx, ship, side * 19, -2.4, jz + 2, side > 0 ? 0 : Math.PI, 1.25, "bob");
      L(ctx, "h:flag-high", side * 14.8, 0, jz + 1.2, 0, 1.2);
    }
    if (q !== "low") P(ctx, "h:tower-complete-large", side * 34, -6, 18 + rng.next() * 6, rng.next() * 6, 1.6);
  }
  if (!pier) {
    // warehouse side: storehouses with cargo, cranes and the odd townhouse
    const side = -1;
    for (let z = 2; z < TILE - 6; z += 12) {
      if (rng.next() < 0.5) {
        P(ctx, "h:structure", side * 8.6, 0, z + 3, Math.PI / 2, 2.1);
        P(ctx, "h:structure-roof", side * 8.6, 4.6, z + 3, Math.PI / 2, 2.1);
      } else {
        const h = townhouse(ctx.lib, rng, 2, rng.int(2, 4), "+x");
        h.scale.setScalar(1.3);
        h.position.set(-6.2 - KIT * 1.3, 0, z);
        ctx.parts.push(h);
      }
      // cargo stacks by the doors
      P(ctx, "h:crate", side * 5.6, 0, z + 8.6, 0.2, 0.9);
      P(ctx, "h:crate", side * 5.7, 0.7, z + 8.7, -0.3, 0.85);
      P(ctx, "h:barrel", side * 5.4, 0, z + 10, 0, 0.7);
    }
    if (q !== "low") P(ctx, "h:mast-ropes", side * 6.4, 0, 20, Math.PI / 2, 1.1);
    for (let z = 4; z < TILE; z += 6.24) P(ctx, "p:block-grass-overhang-large", side * 7.6, -3, z, 0, KIT);
  }
  // lanterns
  for (let z = 5; z < TILE; z += 10) P(ctx, "lantern", ((Math.round(z / 10) + variant) % 2 ? 1 : -1) * (ROAD_HALF - 0.4), 0, z, 0, 2.7);
}

// ---------- Castle Ramparts ----------

function tower(ctx: Ctx, x: number, z: number, floors: number, base = -12, s = 4.2, roof = "c:tower-square-top-roof-high") {
  P(ctx, "c:tower-square-base", x, base, z, 0, s);
  let y = base + 1.01 * s;
  for (let f = 0; f < floors; f++) {
    P(ctx, f % 2 ? "c:tower-square-mid-windows" : "c:tower-square-mid", x, y, z, 0, s);
    y += 1.01 * s;
  }
  P(ctx, roof, x, y, z, 0, s);
  L(ctx, "c:flag-pennant", x, y + 1.3 * s, z, 0, s * 0.7);
}

function ramparts(ctx: Ctx, variant: number) {
  const { rng, q } = ctx;
  road(ctx);
  // the road runs along the top of a great wall
  const rows = Math.round(TILE / KIT);
  const zs = TILE / rows;
  for (let r = 0; r < rows; r++) {
    const z = (r + 0.5) * zs;
    for (const side of [-1, 1]) {
      for (let k = 1; k <= 4; k++) P(ctx, "c:wall", side * (ROAD_HALF + 1.4), -k * 3.9, z, 0, [KIT, KIT, zs]);
      // crenellated parapet at the road edge
      P(ctx, "c:wall-narrow", side * (ROAD_HALF + 0.35), 0, z, 0, [1.4, 0.95, zs]);
    }
  }
  // towers on alternating sides, banners on the parapet
  const ts = variant % 2 ? 1 : -1;
  tower(ctx, ts * 8.6, 12, 3);
  tower(ctx, -ts * 8.6, 32, 2);
  for (const z of [6, 22, 38]) L(ctx, "c:flag-banner-long", ((Math.round(z) + variant) % 2 ? 1 : -1) * (ROAD_HALF + 0.85), -2.6, z, Math.PI / 2, 2.4);
  // the courtyard far below: siege engines, trees, a drilling ground
  const below = -ts;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, TILE).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#7aa35a", roughness: 1 }));
  ground.position.set(below * 36, -15.6, TILE / 2);
  ctx.parts.push(ground);
  if (q !== "low") {
    P(ctx, rng.pick(["c:siege-trebuchet", "c:siege-catapult", "c:siege-tower"]), below * 22, -15.6, 10, rng.next() * 6, 3.2);
    P(ctx, rng.pick(["c:siege-ballista", "c:siege-ram"]), below * 30, -15.6, 28, rng.next() * 6, 3);
    for (let k = 0; k < 5; k++) P(ctx, rng.pick(["c:tree-large", "c:tree-small"]), below * (14 + rng.next() * 30), -15.6, rng.next() * TILE, rng.next() * 6, 4 + rng.next() * 2);
  }
  // the far keep on the horizon
  if (variant % 3 === 0 && q !== "low") tower(ctx, ts * 60, 20, 6, -30, 9, "c:tower-square-roof");
}

// ---------- lanes and overhead structures ----------

let trackMat: THREE.MeshStandardMaterial | null = null;
let railMat: THREE.MeshStandardMaterial | null = null;
/** A gravel track bed with wooden sleepers, painted at runtime, one per lane. */
function trackMaterial(): THREE.MeshStandardMaterial {
  if (trackMat) return trackMat;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const g = c.getContext("2d")!;
  const rng = new Rng("ballast");
  g.fillStyle = "#7a6656";
  g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 900; i++) {
    const v = 90 + rng.int(0, 60);
    g.fillStyle = `rgb(${v + 20},${v + 8},${v})`;
    g.fillRect(rng.next() * 128, rng.next() * 256, 2 + rng.next() * 3, 2 + rng.next() * 3);
  }
  for (let y = 8; y < 256; y += 32) {
    g.fillStyle = "#5a3d26";
    g.fillRect(6, y, 116, 14);
    g.fillStyle = "rgba(255,230,190,0.18)";
    g.fillRect(6, y, 116, 3);
    g.fillStyle = "rgba(0,0,0,0.35)";
    g.fillRect(6, y + 14, 116, 3);
  }
  // soft edges so the bed blends into the cobbles
  const grad = g.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0, "rgba(140,115,86,0.9)");
  grad.addColorStop(0.08, "rgba(140,115,86,0)");
  grad.addColorStop(0.92, "rgba(140,115,86,0)");
  grad.addColorStop(1, "rgba(140,115,86,0.9)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 256);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  trackMat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 });
  return trackMat;
}

/** Three lanes of track (bed, sleepers, two steel rails each) so lanes read at a glance. */
/** The three lane tracks (beds and rails) for one stretch, for other scenery builders. */
export function trackBed(parts: THREE.Object3D[]) {
  laneTracks({ parts } as unknown as Ctx);
}
function laneTracks(ctx: Ctx) {
  railMat ??= new THREE.MeshStandardMaterial({ color: "#c9cdd6", metalness: 0.85, roughness: 0.3 });
  for (const lx of [2.2, 0, -2.2]) {
    const geo = new THREE.PlaneGeometry(1.9, TILE).rotateX(-Math.PI / 2);
    const uv = geo.getAttribute("uv") as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), (uv.getY(i) * TILE) / 8);
    const bed = new THREE.Mesh(geo, trackMaterial());
    bed.position.set(lx, 0.035, TILE / 2);
    ctx.parts.push(bed);
    for (const rx of [-0.58, 0.58]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, TILE), railMat);
      rail.position.set(lx + rx, 0.09, TILE / 2);
      ctx.parts.push(rail);
    }
  }
}

const LIGHT_COLORS = ["#4ef0c0", "#ff4d5e", "#3fa7ff", "#ffd23f", "#c06cff"];
let gantryMat: THREE.MeshStandardMaterial | null = null;
const bulbMats = new Map<string, THREE.MeshStandardMaterial>();
/**
 * A steel gantry over the street every 20 m with cables strung to the next one and little coloured
 * lantern lights hanging from them: frames the view and sells depth and speed.
 */
function gantries(ctx: Ctx, height = 9.4) { // well above the chase camera (6.9 m, more in a jump)
  gantryMat ??= new THREE.MeshStandardMaterial({ color: "#1f1d26", roughness: 0.6, metalness: 0.4 });
  const half = 5.0;
  for (const z of [0, 20]) {
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, height, 0.28), gantryMat);
      post.position.set(side * half, height / 2, z + 0.5);
      ctx.parts.push(post);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(half * 2 + 0.3, 0.3, 0.3), gantryMat);
    beam.position.set(0, height, z + 0.5);
    ctx.parts.push(beam);
    for (let x = -3.3; x <= 3.3; x += 2.2) {
      const hanger = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.35, 0.12), gantryMat);
      hanger.position.set(x, height - 0.3, z + 0.5);
      ctx.parts.push(hanger);
    }
  }
  // cables sagging between gantries, each carrying lantern lights
  const cables = new THREE.Group();
  const lineMat = new THREE.LineBasicMaterial({ color: 0x1a1820 });
  let k = 0;
  for (let x = -3.3; x <= 3.3; x += 2.2) {
    for (const [z0, z1] of [[0.5, 20.5], [20.5, 40.5]] as const) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        pts.push(new THREE.Vector3(x, height - 0.45 - Math.sin(t * Math.PI) * 0.9, z0 + (z1 - z0) * t)); // lowest point stays above the camera
      }
      cables.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
      for (let i = 3; i < 16; i += 4) {
        const color = LIGHT_COLORS[(k++ + Math.round(x)) % LIGHT_COLORS.length]!;
        let m = bulbMats.get(color);
        if (!m) {
          m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.9, roughness: 0.4 });
          bulbMats.set(color, m);
        }
        const shade = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.3, 10, 1, true), m);
        const p = pts[i]!;
        shade.position.set(p.x, p.y - 0.25, p.z);
        cables.add(shade);
      }
    }
  }
  cables.userData.anim = "sway";
  cables.userData.phase = 0.3;
  ctx.live.push(cables);
}

// ---------- shared street life ----------

const BUNTING = ["#e5484d", "#ffd23f", "#3fa7d6", "#59cd90", "#ffffff", "#f78c40"];
let buntingMat: THREE.MeshStandardMaterial | null = null;
/** A string of little triangular flags across the street, swaying in the breeze. */
function bunting(ctx: Ctx, z: number, y = 8.8, half = 5.6) { // strung above the chase camera
  const pos: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  const n = 14;
  for (let i = 0; i < n; i++) {
    const t0 = i / n;
    const t1 = (i + 0.7) / n;
    const x0 = -half + t0 * half * 2;
    const x1 = -half + t1 * half * 2;
    const sag = (t: number) => y - Math.sin(t * Math.PI) * 0.9;
    const xm = (x0 + x1) / 2;
    const ym = (sag(t0) + sag(t1)) / 2 - 0.55;
    pos.push(x0, sag(t0), 0, x1, sag(t1), 0, xm, ym, 0);
    c.set(BUNTING[(i + Math.round(z)) % BUNTING.length]!);
    for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  buntingMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 });
  const m = new THREE.Mesh(geo, buntingMat);
  const line: THREE.Vector3[] = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    line.push(new THREE.Vector3(-half + t * half * 2, y - Math.sin(t * Math.PI) * 0.9, 0));
  }
  const g = new THREE.Group();
  g.add(m, new THREE.Line(new THREE.BufferGeometry().setFromPoints(line), new THREE.LineBasicMaterial({ color: 0x3a2a1a })));
  g.position.z = z;
  g.userData.anim = "sway";
  g.userData.phase = z;
  ctx.live.push(g);
}

/** A castle on the horizon: a landmark that tells you where you are heading. */
function landmark(ctx: Ctx, side: number, z: number) {
  const x = side * 72;
  tower(ctx, x, z, 5, -30, 9, "c:tower-square-roof");
  tower(ctx, x + side * 12, z - 10, 3, -30, 7);
  tower(ctx, x - side * 6, z + 12, 4, -30, 7, "c:tower-square-roof");
  for (let k = -1; k <= 1; k++) P(ctx, "c:wall", x + side * 3, -30 + 30, z + k * 7, Math.PI / 2, [7, 6, 7]);
}

// ---------- gateway between areas ----------

function gateway(ctx: Ctx) {
  const z = 20;
  for (const side of [-1, 1]) tower(ctx, side * 7.4, z, 2, 0, 3.8);
  // the wall walk over the road, hung with banners
  for (let x = -6; x <= 6; x += 3) P(ctx, "c:wall", x, 7.6, z, 0, [3, 2.4, 3]);
  for (const x of [-2.2, 2.2]) L(ctx, "c:flag-banner-long", x, 2.6, z - 1.6, Math.PI / 2, [2.6, 2.4, 2.6]);
}

// ---------- entry point ----------

export function buildCityTile(lib: AssetLibrary, section: string, variant: number, kind: TileKind, quality: Q): THREE.Group {
  const ctx: Ctx = { lib, rng: new Rng(`city-${section}-${variant}-${kind}`), q: quality, parts: [], live: [] };
  if (section === "docks") {
    docks(ctx, variant);
    laneTracks(ctx);
    if (variant % 2 === 0) gantries(ctx, 9.0);
    else bunting(ctx, 18, 8.6);
  } else if (section === "ramparts") {
    ramparts(ctx, variant);
    laneTracks(ctx);
  } else {
    // the market town, its street life, and the gate on gateway stretches
    const base = buildTile(lib, variant, quality);
    laneTracks(ctx);
    if (variant % 3 !== 2) gantries(ctx);
    else {
      bunting(ctx, 10);
      if (quality !== "low") bunting(ctx, 30, 9.2);
    }
    if (quality !== "low" && variant % 2 === 1) landmark(ctx, variant % 4 === 1 ? 1 : -1, 20);
    if (kind === "gate") gateway(ctx);
    const group = new THREE.Group();
    for (const p of ctx.parts) group.add(p);
    for (const m of bake([group])) base.add(m);
    for (const l of ctx.live) base.add(l);
    return base;
  }
  if (kind === "gate") gateway(ctx);
  const group = new THREE.Group();
  for (const p of ctx.parts) group.add(p);
  const out = new THREE.Group();
  for (const m of bake([group])) out.add(m);
  for (const l of ctx.live) out.add(l);
  return out;
}
