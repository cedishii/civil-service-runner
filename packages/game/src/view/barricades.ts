import * as THREE from "three";
import { bake } from "./assets";
import { carvedStone } from "./temple-scenery";

/**
 * Lane-wide barricades: substantial, readable barriers that fill a lane (2.1 m wide).
 * - jump barricade ("low"): a solid striped barrier up to 1.0 m,
 * - slide barricade ("high"): a tall frame with a heavy board from 1.15 m to 2.6 m,
 * - block barricade ("wall"): a 3.2 m barrier wall, any length (long ones run along the lane).
 * Each design is built once per area and length, merged into a few meshes and shared, so a busy
 * track stays cheap to draw.
 */

const W = 2.1;
type Style = { a: string; b: string; frame: string; kind: "boards" | "hazard" | "palisade" | "logs" | "stone" | "bamboo" };
const STYLES: Record<string, Style> = {
  market: { a: "#d93a32", b: "#f6efe0", frame: "#6b4a2a", kind: "boards" },
  docks: { a: "#f2c230", b: "#262626", frame: "#4a4f57", kind: "hazard" },
  ramparts: { a: "#8a5a33", b: "#6b4424", frame: "#3a3d44", kind: "palisade" },
  jungle: { a: "#8a6a3e", b: "#6e522e", frame: "#d8c08a", kind: "logs" },
  halls: { a: "#b8946c", b: "#9a7a58", frame: "#7a5a3a", kind: "stone" },
  falls: { a: "#9db55a", b: "#7f9a44", frame: "#d8c08a", kind: "bamboo" },
};

const mats = new Map<string, THREE.Material>();
function stripeMat(a: string, b: string, diagonal: boolean): THREE.Material {
  const key = `${a}${b}${diagonal}`;
  let m = mats.get(key);
  if (!m) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 32;
    const g = c.getContext("2d")!;
    g.fillStyle = b;
    g.fillRect(0, 0, 128, 32);
    g.fillStyle = a;
    for (let x = -32; x < 160; x += 32) {
      g.beginPath();
      if (diagonal) {
        g.moveTo(x, 32);
        g.lineTo(x + 16, 32);
        g.lineTo(x + 32, 0);
        g.lineTo(x + 16, 0);
      } else g.rect(x, 0, 16, 32);
      g.fill();
    }
    g.fillStyle = "rgba(0,0,0,0.18)";
    g.fillRect(0, 28, 128, 4);
    g.fillStyle = "rgba(255,255,255,0.25)";
    g.fillRect(0, 0, 128, 3);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.anisotropy = 4;
    m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 });
    mats.set(key, m);
  }
  return m;
}
function solid(color: string, metal = 0): THREE.Material {
  const key = `solid${color}${metal}`;
  let m = mats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: metal ? 0.45 : 0.85, metalness: metal });
    mats.set(key, m);
  }
  return m;
}
const lamp = () => {
  let m = mats.get("lamp");
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: "#ffb347", emissive: "#ff8a1f", emissiveIntensity: 1.2 });
    mats.set("lamp", m);
  }
  return m;
};

function box(m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, rz = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  mesh.rotation.set(0, ry, rz);
  return mesh;
}
function cyl(m: THREE.Material, r: number, len: number, x: number, y: number, z: number, axis: "x" | "y" | "z"): THREE.Mesh {
  const g = new THREE.CylinderGeometry(r, r, len, 10);
  if (axis === "x") g.rotateZ(Math.PI / 2);
  if (axis === "z") g.rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z);
  return mesh;
}

/** One lane-wide panel row (a "rail") of the area's style, spanning x -W/2..W/2 at height y. */
function rail(s: Style, parts: THREE.Object3D[], y: number, h: number, z: number, depth = 0.22) {
  switch (s.kind) {
    case "boards":
    case "hazard":
      parts.push(box(stripeMat(s.a, s.b, s.kind === "hazard"), W, h, depth, 0, y, z));
      break;
    case "palisade":
      for (let x = -W / 2 + 0.15; x <= W / 2 - 0.1; x += 0.3) parts.push(box(solid(x % 0.6 < 0.3 ? s.a : s.b), 0.26, h, depth, x, y, z));
      parts.push(box(solid(s.frame, 0.5), W + 0.05, 0.08, depth + 0.04, 0, y + h * 0.3, z), box(solid(s.frame, 0.5), W + 0.05, 0.08, depth + 0.04, 0, y - h * 0.3, z));
      break;
    case "logs":
      for (let k = 0, yy = y - h / 2 + 0.17; yy < y + h / 2; yy += 0.32, k++) parts.push(cyl(solid(k % 2 ? s.a : s.b), 0.17, W + 0.2, 0, yy, z, "x"));
      for (const x of [-0.75, 0.75]) parts.push(box(solid(s.frame), 0.06, h + 0.04, depth + 0.16, x, y, z));
      break;
    case "bamboo":
      for (let k = 0, yy = y - h / 2 + 0.1; yy < y + h / 2; yy += 0.2, k++) parts.push(cyl(solid(k % 2 ? s.a : s.b), 0.09, W + 0.1, 0, yy, z, "x"));
      for (const x of [-0.8, 0, 0.8]) parts.push(box(solid(s.frame), 0.05, h + 0.04, depth + 0.1, x, y, z));
      break;
    case "stone":
      parts.push(carvedBlock(W, h, depth + 0.3, 0, y, z));
      break;
  }
}
function carvedBlock(w: number, h: number, d: number, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), carvedStone("halls"));
  m.position.set(x, y, z);
  return m;
}
function post(s: Style, parts: THREE.Object3D[], x: number, h: number, z: number) {
  if (s.kind === "stone") parts.push(carvedBlock(0.35, h, 0.4, x, h / 2, z));
  else if (s.kind === "logs" || s.kind === "bamboo") parts.push(cyl(solid(s.kind === "logs" ? "#5a4228" : "#6f8a38"), 0.12, h, x, h / 2, z, "y"));
  else parts.push(box(solid(s.frame, s.kind === "hazard" ? 0.6 : 0), 0.16, h, 0.16, x, h / 2, z));
}

const cache = new Map<string, THREE.Group>();

export function buildBarricade(section: string, kind: "low" | "high" | "wall", len = 0): THREE.Group {
  const L = kind === "wall" ? Math.max(1.6, Math.round((len || 1.6) * 2) / 2) : 0;
  const key = `${section}:${kind}:${L}`;
  let proto = cache.get(key);
  if (!proto) {
    const s = STYLES[section] ?? STYLES.market!;
    const parts: THREE.Object3D[] = [];
    if (kind === "low") {
      // a solid jump barricade: two stacked rails on sturdy feet, about 1 m tall
      for (const x of [-W / 2 + 0.12, W / 2 - 0.12]) {
        post(s, parts, x, 1.0, 0);
        parts.push(box(solid(s.frame), 0.16, 0.12, 0.9, x, 0.06, 0));
      }
      rail(s, parts, 0.78, 0.32, 0);
      rail(s, parts, 0.38, 0.32, 0);
      if (s.kind === "boards" || s.kind === "hazard") parts.push(box(lamp(), 0.18, 0.14, 0.18, W / 2 - 0.12, 1.07, 0));
    } else if (kind === "high") {
      // a slide barricade: tall posts, a heavy double board overhead, lamps on top
      for (const x of [-W / 2 + 0.12, W / 2 - 0.12]) {
        post(s, parts, x, 2.95, 0);
        parts.push(box(solid(s.frame), 0.16, 0.12, 0.9, x, 0.06, 0));
      }
      rail(s, parts, 2.25, 0.62, 0, 0.26);
      rail(s, parts, 1.55, 0.62, 0, 0.26);
      if (s.kind === "boards" || s.kind === "hazard") for (const x of [-0.6, 0.6]) parts.push(box(lamp(), 0.18, 0.16, 0.18, x, 2.66, 0));
    } else {
      // a block barricade wall: 3.2 m panels with posts every ~2 m along its length
      const n = Math.max(1, Math.round(L / 2));
      const seg = L / n;
      for (let i = 0; i <= n; i++) {
        const z = -L / 2 + i * seg;
        for (const x of [-W / 2 + 0.1, W / 2 - 0.1]) post(s, parts, x, 3.25, z);
      }
      // both long faces carry rails, the ends are capped so it reads as one solid barrier
      for (const face of [-1, 1]) {
        for (const y of [0.55, 1.35, 2.15, 2.9]) {
          const r: THREE.Object3D[] = [];
          rail(s, r, y, 0.7, 0, 0.12);
          const rg = new THREE.Group();
          for (const o of r) rg.add(o);
          rg.rotation.y = Math.PI / 2;
          rg.scale.x = L / W; // stretch the rail along the barricade length
          rg.position.x = face * (W / 2 - 0.06);
          parts.push(rg);
        }
      }
      for (const end of [-1, 1]) for (const y of [0.55, 1.35, 2.15, 2.9]) rail(s, parts, y, 0.7, end * (L / 2), 0.12);
      parts.push(box(solid(s.frame), W, 0.14, L + 0.1, 0, 3.25, 0));
      if (s.kind === "boards" || s.kind === "hazard") parts.push(box(lamp(), 0.2, 0.18, 0.2, 0, 3.4, -L / 2));
    }
    const g = new THREE.Group();
    for (const p of parts) g.add(p);
    proto = new THREE.Group();
    for (const m of bake([g])) proto.add(m);
    cache.set(key, proto);
  }
  return proto.clone(true);
}
