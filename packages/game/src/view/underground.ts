import * as THREE from "three";
import { bake } from "./assets";
import { trackBed } from "./city-scenery";
import { TILE } from "./sections";

/**
 * The underground: Neon City's metro. A run enters through a portal in a concrete headwall, passes
 * through tunnels (ribbed concrete, cable trays, signal lamps, strip lights, a train's lights rushing
 * past in the parallel bore) and stations (platforms with yellow edges, columns, benches, line
 * signs, advert boards that cycle), and leaves through an exit portal back into daylight.
 * Station colours and tunnel lighting vary by variant so no two underground stretches look alike.
 */
export type UndergroundKind = "portal-in" | "tunnel" | "station" | "portal-out";

const W = 4.7; // half width of the bore
const H = 6.8; // ceiling height (well above the chase camera)
const mats = new Map<string, THREE.Material>();
const mat = (key: string, make: () => THREE.Material) => {
  let m = mats.get(key);
  if (!m) mats.set(key, (m = make()));
  return m;
};
const solid = (c: string, metal = 0, rough = 0.85) => mat(`s${c}${metal}${rough}`, () => new THREE.MeshStandardMaterial({ color: c, metalness: metal, roughness: rough }));
const glow = (c: string, k = 2) => mat(`g${c}${k}`, () => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: k }));
function canvasMat(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, emissive = 0) {
  return mat(key, () => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d")!);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, emissive: emissive ? "#ffffff" : "#000000", emissiveMap: emissive ? t : null, emissiveIntensity: emissive });
  });
}
/** ribbed tunnel concrete with stains and a painted band */
const concrete = (band: string) =>
  canvasMat(`conc${band}`, 256, 256, (g) => {
    g.fillStyle = "#4a4a52";
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(${Math.random() < 0.5 ? "0,0,0" : "255,255,255"},${0.03 + Math.random() * 0.05})`;
      g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 6, 2 + Math.random() * 4);
    }
    for (let x = 0; x < 256; x += 64) {
      g.fillStyle = "rgba(0,0,0,0.25)";
      g.fillRect(x, 0, 3, 256);
    }
    g.fillStyle = "rgba(20,10,0,0.25)";
    for (let i = 0; i < 6; i++) g.fillRect(Math.random() * 256, 0, 4 + Math.random() * 8, 60 + Math.random() * 120);
    g.fillStyle = band;
    g.fillRect(0, 150, 256, 18);
  });
/** glazed station tiles in the line colour */
const tiles = (c: string) =>
  canvasMat(`tile${c}`, 128, 128, (g) => {
    g.fillStyle = "#e9e6dc";
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = c;
    g.fillRect(0, 80, 128, 24);
    g.strokeStyle = "rgba(0,0,0,0.18)";
    g.lineWidth = 2;
    for (let i = 0; i <= 128; i += 16) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.stroke();
      g.beginPath(); g.moveTo(0, i); g.lineTo(128, i); g.stroke();
    }
  });
/** advert panels: bright, wordless graphics (no brands) */
const advert = (seed: number) =>
  canvasMat(`ad${seed}`, 256, 128, (g) => {
    const hues = [[330, 190], [40, 280], [160, 20], [210, 60], [280, 120]][seed % 5]!;
    const grd = g.createLinearGradient(0, 0, 256, 128);
    grd.addColorStop(0, `hsl(${hues[0]},90%,55%)`);
    grd.addColorStop(1, `hsl(${hues[1]},85%,45%)`);
    g.fillStyle = grd;
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = "rgba(255,255,255,0.85)";
    g.beginPath();
    g.arc(70 + (seed % 3) * 40, 64, 34, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(0,0,0,0.35)";
    g.fillRect(140, 30 + (seed % 2) * 20, 90, 14);
    g.fillRect(140, 56 + (seed % 2) * 20, 70, 10);
    g.strokeStyle = "#fff";
    g.lineWidth = 6;
    g.strokeRect(4, 4, 248, 120);
  }, 0.55);
/** a line sign: a coloured roundel and a big line number, our own (no real network's) */
const sign = (c: string, n: number) =>
  canvasMat(`sign${c}${n}`, 256, 64, (g) => {
    g.fillStyle = "#16161c";
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = c;
    g.beginPath();
    g.arc(34, 32, 22, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#fff";
    g.font = "bold 30px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(String(n), 34, 33);
    g.textAlign = "left";
    g.font = "bold 26px sans-serif";
    g.fillText("NEON LINE", 70, 33);
  }, 0.8);

const LINE_COLOURS = ["#2fc4c4", "#ff8a1a", "#e84ab0", "#7bd34a", "#4a7fe8"];

function box(p: THREE.Object3D[], m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  p.push(mesh);
  return mesh;
}
function cyl(p: THREE.Object3D[], m: THREE.Material, r: number, len: number, x: number, y: number, z: number) {
  const g = new THREE.CylinderGeometry(r, r, len, 8);
  g.rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z);
  p.push(mesh);
  return mesh;
}

/** one length of bored tunnel from z0 to z1 (walls, ceiling, ribs, trays, lights, signals) */
function bore(p: THREE.Object3D[], live: THREE.Object3D[], z0: number, z1: number, variant: number) {
  const len = z1 - z0;
  const zc = (z0 + z1) / 2;
  const band = LINE_COLOURS[variant % LINE_COLOURS.length]!;
  const wall = concrete(band);
  for (const side of [-1, 1]) {
    const w = box(p, wall, 0.4, H, len, side * W, H / 2, zc);
    const uv = w.geometry.getAttribute("uv") as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (len / 8));
    // cable trays and a pipe along the walls
    for (const y of [2.4, 2.75, 3.1]) cyl(p, solid("#1c1c22", 0.4, 0.6), 0.05, len, side * (W - 0.3), y, zc);
    cyl(p, solid(variant % 2 ? "#8a5a2a" : "#3a6a8a", 0.5, 0.5), 0.14, len, side * (W - 0.35), 4.6, zc);
  }
  box(p, solid("#2a2a30", 0, 0.95), W * 2 + 0.4, 0.4, len, 0, H + 0.2, zc);
  // ribs every 5 m with a strip light under each (some flicker), signal lamps now and then
  for (let z = z0 + 2.5; z < z1; z += 5) {
    for (const side of [-1, 1]) box(p, solid("#35353d", 0.3, 0.7), 0.5, H, 0.5, side * (W - 0.25), H / 2, z);
    box(p, solid("#35353d", 0.3, 0.7), W * 2, 0.5, 0.5, 0, H - 0.25, z);
    const light = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.22), glow(variant % 3 === 2 ? "#bfe8ff" : "#ffe2a8", 2.4));
    light.position.set(0, H - 0.55, z);
    if ((Math.floor(z) + variant) % 4 === 1) {
      light.userData.anim = "flicker";
      light.userData.phase = z;
      live.push(light);
    } else p.push(light);
  }
  for (let z = z0 + 7; z < z1; z += 20) {
    box(p, solid("#111"), 0.3, 0.7, 0.2, -(W - 0.3), 3.8, z);
    box(p, glow(z % 40 < 20 ? "#ff3b30" : "#3bff7a", 3), 0.16, 0.16, 0.05, -(W - 0.3), 4.0, z - 0.12);
  }
  // the next bore's train lights rushing past, seen through an opening in the right wall
  if (variant % 2 === 0 && len >= 20) {
    const gapZ = zc;
    box(p, solid("#08080a"), 0.05, 2.4, 14, W - 0.22, 2.2, gapZ);
    const lights = new THREE.Group();
    for (const dz of [0, 1.4, 12, 13.4]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.25, 0.5), glow("#fff2c0", 4));
      l.position.set(W - 0.25, 2.0 + (dz > 5 ? 0.6 : 0), dz);
      lights.add(l);
    }
    lights.userData.anim = "pass";
    lights.userData.phase = variant;
    live.push(lights);
  }
}

/** a station: platforms both sides, columns, benches, signs, cycling adverts, hanging lights */
function station(p: THREE.Object3D[], live: THREE.Object3D[], variant: number) {
  const c = LINE_COLOURS[(variant + 2) % LINE_COLOURS.length]!;
  const WW = 8.5;
  const HH = 7.6;
  for (const side of [-1, 1]) {
    // platform slab with a yellow safety edge
    box(p, solid("#8a8a90", 0, 0.9), WW - 3.6, 1.0, TILE, side * (3.6 + (WW - 3.6) / 2), 0.5, TILE / 2);
    box(p, solid("#ffd21f"), 0.35, 0.02, TILE, side * 3.8, 1.01, TILE / 2);
    // tiled back wall
    const w = box(p, tiles(c), 0.4, HH, TILE, side * WW, HH / 2, TILE / 2);
    const uv = w.geometry.getAttribute("uv") as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (TILE / 4), uv.getY(i) * (HH / 4));
    // columns, benches, signs and advert boards
    for (let z = 5; z < TILE; z += 10) {
      box(p, solid("#d8d4c8", 0, 0.6), 0.6, HH, 0.6, side * 5.2, HH / 2, z);
      box(p, solid(c), 0.62, 0.3, 0.62, side * 5.2, 2.2, z);
    }
    for (const z of [10, 30]) {
      box(p, solid("#6a4a2a"), 0.5, 0.12, 2.2, side * 7.2, 1.5, z);
      box(p, solid("#3a3a40", 0.6), 0.08, 0.5, 2.2, side * 7.5, 1.8, z);
    }
    const s = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.9), sign(c, 3 + (variant % 7)));
    s.position.set(side * (WW - 0.22), 4.4, 20);
    s.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    p.push(s);
    const board = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const a = new THREE.Mesh(new THREE.PlaneGeometry(4, 2), advert(variant * 3 + k + (side > 0 ? 1 : 0)));
      board.add(a);
    }
    board.position.set(side * (WW - 0.21), 3.0, 34);
    board.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    board.userData.anim = "advert";
    board.userData.phase = variant + side;
    live.push(board);
    box(p, solid("#222"), 0.1, 2.2, 4.2, side * (WW - 0.15), 3.0, 34); // frame
  }
  box(p, solid("#3a3a42", 0, 0.9), WW * 2, 0.4, TILE, 0, HH + 0.2, TILE / 2);
  for (let z = 4; z < TILE; z += 8) for (const x of [-4.5, 0, 4.5]) box(p, glow("#fff4dc", 2), 2.2, 0.1, 0.3, x, HH - 0.4, z);
}

/** the headwall of a portal at local z, with the bore's opening and a lit sign over it */
function headwall(p: THREE.Object3D[], z: number, variant: number, facing: 1 | -1) {
  const m = solid("#5a5650", 0, 0.9);
  box(p, m, 30, 14, 1.2, -(W + 15), 7, z);
  box(p, m, 30, 14, 1.2, W + 15, 7, z);
  box(p, m, W * 2, 14 - H, 1.2, 0, H + (14 - H) / 2, z);
  // hazard-striped lintel and the line sign
  box(p, solid("#ffd21f"), W * 2, 0.35, 1.25, 0, H + 0.2, z);
  const s = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.5), sign(LINE_COLOURS[variant % LINE_COLOURS.length]!, 1 + (variant % 9)));
  s.position.set(0, H + 1.6, z - facing * 0.62);
  if (facing > 0) s.rotation.y = Math.PI;
  p.push(s);
  for (const x of [-W - 0.6, W + 0.6]) box(p, glow("#ffb020", 2.5), 0.35, 0.35, 0.3, x, H - 0.4, z - facing * 0.7);
}

export function buildUndergroundTile(kind: UndergroundKind, variant: number): THREE.Group {
  const p: THREE.Object3D[] = [];
  const live: THREE.Object3D[] = [];
  trackBed(p);
  if (kind === "station") station(p, live, variant);
  else if (kind === "tunnel") bore(p, live, 0, TILE, variant);
  else if (kind === "portal-in") {
    // the approach in daylight, then the headwall and the first of the bore
    headwall(p, 22, variant, 1);
    bore(p, live, 22.6, TILE, variant);
    for (const side of [-1, 1]) box(p, solid("#6a665e", 0, 0.9), 0.8, 3 + side * 0.2, 22, side * (W + 0.6), 1.5, 11); // retaining walls
  } else {
    bore(p, live, 0, 18, variant);
    headwall(p, 18.6, variant, -1);
    for (const side of [-1, 1]) box(p, solid("#6a665e", 0, 0.9), 0.8, 3, 21, side * (W + 0.6), 1.5, 29.5);
  }
  const g = new THREE.Group();
  for (const o of p) g.add(o);
  const out = new THREE.Group();
  for (const m of bake([g], { castShadow: true, receiveShadow: true })) out.add(m);
  for (const l of live) out.add(l);
  return out;
}
