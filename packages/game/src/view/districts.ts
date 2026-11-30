import * as THREE from "three";
import { bake } from "./assets";
import { trackBed } from "./city-scenery";
import { TILE } from "./sections";
import { Rng } from "../sim/rng";

/**
 * Neon City's districts, one 40 m stretch at a time. Each district has its own architecture, street
 * furniture, light and life:
 * - rail: the Rail District: overhead power lines, retaining walls, apartment blocks with lit
 *   windows, billboards, and every few stretches a station with platforms, canopies and commuters;
 * - chinatown: two- and three-storey shophouses in red, jade and ochre with upturned eaves, vertical
 *   signs, strings of lanterns across the line, market stalls with steam, and a ceremonial gate;
 * - yards: the Freight Yards: sawtooth warehouses, container stacks, silos, a gantry crane, steam vents;
 * - downtown: an elevated railway on a viaduct high above streets with moving traffic, between glass
 *   towers with blinking aircraft lights and animated billboards.
 * The two stretches before a district boundary already show some of what's coming (lanterns, a
 * container stack, power lines), the boundary stretch has the district's entrance (a gate, a yard
 * gantry, the viaduct abutment), and the light blends across it, so the city feels continuous.
 */
export type DistrictId = "rail" | "chinatown" | "yards" | "downtown";
export type DistrictTileKind = "normal" | "entrance" | "approach";
type Q = "low" | "medium" | "high";

const mats = new Map<string, THREE.Material>();
const mat = (k: string, make: () => THREE.Material) => {
  let m = mats.get(k);
  if (!m) mats.set(k, (m = make()));
  return m;
};
const solid = (c: string, metal = 0, rough = 0.85) => mat(`s${c}${metal}${rough}`, () => new THREE.MeshStandardMaterial({ color: c, metalness: metal, roughness: rough }));
const glow = (c: string, k = 2) => mat(`g${c}${k}`, () => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: k }));
function canvasMat(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, r: () => number) => void, emissive = 0): THREE.Material {
  return mat(key, () => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const rng = new Rng(key);
    draw(c.getContext("2d")!, () => rng.next());
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, emissive: emissive ? "#ffffff" : "#000000", emissiveMap: emissive ? t : null, emissiveIntensity: emissive });
  });
}
/** a facade: wall colour with a grid of windows, some lit (dusk) */
const facade = (wall: string, win: string, lit: string, cols = 4, rows = 4, frame = "#00000055") =>
  canvasMat(`fac${wall}${win}${lit}${cols}${rows}`, 128, 128, (g, r) => {
    g.fillStyle = wall;
    g.fillRect(0, 0, 128, 128);
    const cw = 128 / cols;
    const rh = 128 / rows;
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        g.fillStyle = frame;
        g.fillRect(i * cw + cw * 0.18, j * rh + rh * 0.2, cw * 0.64, rh * 0.6);
        g.fillStyle = r() < 0.38 ? lit : win;
        g.fillRect(i * cw + cw * 0.22, j * rh + rh * 0.24, cw * 0.56, rh * 0.52);
      }
  }, 0.35);
/** glass curtain wall for towers */
const glass = (tint: string) =>
  canvasMat(`glass${tint}`, 128, 256, (g, r) => {
    g.fillStyle = tint;
    g.fillRect(0, 0, 128, 256);
    for (let y = 0; y < 256; y += 8)
      for (let x = 0; x < 128; x += 8) {
        g.fillStyle = r() < 0.22 ? "rgba(255,230,170,0.9)" : `rgba(255,255,255,${0.04 + r() * 0.08})`;
        g.fillRect(x + 1, y + 1, 6, 6);
      }
    for (let x = 0; x < 128; x += 32) {
      g.fillStyle = "rgba(0,0,0,0.35)";
      g.fillRect(x, 0, 2, 256);
    }
  }, 0.55);
const corrugated = (c: string) =>
  canvasMat(`corr${c}`, 128, 128, (g) => {
    g.fillStyle = c;
    g.fillRect(0, 0, 128, 128);
    for (let x = 0; x < 128; x += 8) {
      g.fillStyle = "rgba(0,0,0,0.2)";
      g.fillRect(x, 0, 3, 128);
      g.fillStyle = "rgba(255,255,255,0.1)";
      g.fillRect(x + 4, 0, 2, 128);
    }
  });
/** a vertical shop sign: a coloured board with bold geometric "glyphs" and a neon frame (no words) */
const shopSign = (bg: string, fg: string, seed: number) =>
  canvasMat(`shop${bg}${fg}${seed}`, 64, 192, (g, r) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, 64, 192);
    g.strokeStyle = fg;
    g.lineWidth = 5;
    g.strokeRect(5, 5, 54, 182);
    g.fillStyle = fg;
    for (let k = 0; k < 4; k++) {
      const y = 22 + k * 42;
      g.fillRect(18, y, 28, 5);
      g.fillRect(29, y - 6, 6, 26);
      if (r() < 0.6) g.fillRect(18, y + 12, 28, 5);
      if (r() < 0.5) g.fillRect(16 + r() * 20, y - 4, 5, 18);
    }
    void seed;
  }, 0.9);
const advert = (seed: number) =>
  canvasMat(`dad${seed}`, 256, 128, (g, r) => {
    const h = Math.floor(r() * 360);
    const grd = g.createLinearGradient(0, 0, 256, 128);
    grd.addColorStop(0, `hsl(${h},90%,58%)`);
    grd.addColorStop(1, `hsl(${(h + 120) % 360},85%,45%)`);
    g.fillStyle = grd;
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = "rgba(255,255,255,0.9)";
    g.beginPath();
    g.arc(60 + r() * 60, 64, 30, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(0,0,0,0.3)";
    g.fillRect(150, 36, 80, 14);
    g.fillRect(150, 60, 60, 10);
  }, 0.8);

type P = THREE.Object3D[];
function box(p: P, m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, uvScale?: [number, number]) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (uvScale) {
    const uv = g.getAttribute("uv") as THREE.BufferAttribute;
    const nor = g.getAttribute("normal") as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      // faces along x use depth for u, faces along z use width
      const along = Math.abs(nor.getX(i)) > 0.5 ? d : w;
      uv.setXY(i, uv.getX(i) * (along / uvScale[0]), uv.getY(i) * (h / uvScale[1]));
    }
  }
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z);
  p.push(mesh);
  return mesh;
}
function cyl(p: P, m: THREE.Material, r: number, h: number, x: number, y: number, z: number, seg = 10) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m);
  mesh.position.set(x, y, z);
  p.push(mesh);
  return mesh;
}
function ground(p: P, c: string, y = 0, from = 4.4, z0 = 0, z1 = TILE) {
  for (const s of [-1, 1]) box(p, solid(c), 60, 0.2, z1 - z0, s * (from + 30), y - 0.1, (z0 + z1) / 2);
}
/** a simple standing figure (one merged mesh per tile after baking) */
function person(p: P, x: number, z: number, y: number, r: () => number) {
  const c = ["#3a5a9a", "#9a3a4a", "#3a8a6a", "#c9a03a", "#6a4a9a", "#2a2a2a"][Math.floor(r() * 6)]!;
  cyl(p, solid(c), 0.22, 1.1, x, y + 0.85, z, 7);
  cyl(p, solid("#2a2a34"), 0.18, 0.7, x, y + 0.35, z, 6);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), solid(["#e0b090", "#a0704a", "#7a4a2a", "#f0c8a0"][Math.floor(r() * 4)]!));
  head.position.set(x, y + 1.58, z);
  p.push(head);
}
/** a train's worth of lights and bodies sliding past on a side track */
function passingTrain(live: P, x: number, color: string, phase: number) {
  const g = new THREE.Group();
  for (let k = 0; k < 3; k++) {
    const car = new THREE.Mesh(new THREE.BoxGeometry(2, 2.6, 9), solid(color, 0.6, 0.4));
    car.position.set(0, 2.2, k * 9.6);
    g.add(car);
    const win = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.5, 8), glow("#fff2c8", 1.4));
    win.position.set(0, 2.6, k * 9.6);
    g.add(win);
  }
  g.position.x = x;
  g.userData.anim = "pass";
  g.userData.phase = phase;
  live.push(g);
}

// ---------- the Rail District ----------
function rail(p: P, live: P, r: () => number, variant: number, q: Q) {
  ground(p, "#7a7470");
  // retaining walls with graffiti-stained concrete, power-line masts and wires
  for (const s of [-1, 1]) {
    box(p, solid("#8a847c"), 0.5, 1.2, TILE, s * 4.7, 0.6, TILE / 2);
    // masts and arms well above the camera, even up on a train roof (~8 m)
    for (const z of [0, 20]) {
      box(p, solid("#3a3d44", 0.6, 0.4), 0.22, 10.2, 0.22, s * 4.5, 5.1, z + 2);
      box(p, solid("#3a3d44", 0.6, 0.4), 2.6, 0.14, 0.14, s * 3.3, 9.9, z + 2);
    }
  }
  for (const x of [-2.2, 0, 2.2]) box(p, solid("#1a1a20"), 0.03, 0.03, TILE, x, 9.5, TILE / 2);
  const station = variant % 4 === 3;
  if (station) {
    // a suburban station: platforms, canopies on the outer edge, signs and commuters
    for (const s of [-1, 1]) {
      box(p, solid("#9a9690"), 3.6, 1.0, 34, s * 5.6, 0.5, 20);
      box(p, solid("#ffd21f"), 0.3, 0.02, 34, s * 3.95, 1.01, 20);
      for (let z = 6; z < 36; z += 8) box(p, solid("#d8d8d8", 0.5, 0.4), 0.16, 3.6, 0.16, s * 6.8, 2.8, z);
      box(p, solid("#2a6ab0", 0.3, 0.5), 2.6, 0.12, 32, s * 6.2, 4.6, 20);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.6, 3), glow("#2a6ab0", 0.8));
      sign.position.set(s * 5.2, 3.6, 20);
      p.push(sign);
      if (q !== "low") for (let k = 0; k < 6; k++) person(p, s * (5.0 + r() * 1.6), 6 + r() * 28, 1.0, r);
    }
  }
  // apartment blocks behind, rooftop tanks and units, a billboard
  const tones = [["#b0755a", "#2a3040", "#ffd890"], ["#c9c2b4", "#283040", "#ffe2a0"], ["#8a9aa8", "#202838", "#fff0c0"]];
  for (const s of [-1, 1]) {
    let z = 0;
    while (z < TILE) {
      const w = 8 + r() * 6;
      const h = 10 + r() * 12;
      const d = 7 + r() * 4;
      const [wall, win, lit] = tones[Math.floor(r() * tones.length)]!;
      box(p, facade(wall!, win!, lit!), d, h, w - 0.6, s * (station ? 13 : 10 + d / 2), h / 2, z + w / 2, [4, 4]);
      if (r() < 0.6) cyl(p, solid("#6a5a4a"), 0.9, 1.6, s * (10 + d / 2), h + 0.8, z + w / 2, 10);
      z += w;
    }
  }
  if (variant % 2 === 0) {
    const s = variant % 4 === 0 ? -1 : 1;
    box(p, solid("#222"), 0.3, 4.6, 8.4, s * 9.4, 9, 20);
    const board = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const a = new THREE.Mesh(new THREE.PlaneGeometry(8, 4.2), advert(variant * 3 + k));
      a.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2;
      board.add(a);
    }
    board.position.set(s * 9.2, 9, 20);
    board.userData.anim = "advert";
    board.userData.phase = variant;
    live.push(board);
  }
  if (q !== "low" && variant % 3 === 1) passingTrain(live, variant % 2 ? -7.5 : 7.5, "#d8dce4", variant);
}

// ---------- Chinatown ----------
const CT_WALLS = ["#b8332a", "#2f8a6a", "#d49a3a", "#2a7a8a", "#c25a3a", "#8a3a5a"];
function lanternString(p: P, live: P, z: number, y = 9.8) {
  box(p, solid("#3a2a1a"), 10, 0.04, 0.04, 0, y, z);
  for (let x = -4.2; x <= 4.21; x += 1.4) {
    const l = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), glow("#ff3b2a", 1.3));
    body.scale.y = 1.25;
    l.add(body);
    for (const dy of [-0.44, 0.44]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 8), solid("#d4a017", 0.6, 0.4));
      cap.position.y = dy;
      l.add(cap);
    }
    l.position.set(x, y - 0.75 - Math.cos((x / 4.2) * 1.2) * 0.4, z);
    l.userData.anim = "sway";
    l.userData.phase = x + z;
    live.push(l);
  }
}
function shophouse(p: P, live: P, s: number, z: number, w: number, r: () => number) {
  const storeys = 2 + Math.floor(r() * 2);
  const h = storeys * 3.4;
  const c = CT_WALLS[Math.floor(r() * CT_WALLS.length)]!;
  const x = s * (7.5 + 2.5);
  box(p, facade(c, "#3a2a20", "#ffcf7a", 3, storeys, "#00000066"), 5, h, w - 0.3, x, h / 2, z + w / 2, [w, h]);
  // shopfront at street level with an awning
  box(p, glow("#ffdca0", 0.6), 0.1, 2.2, w - 1.2, s * 7.45, 1.4, z + w / 2);
  box(p, solid(r() < 0.5 ? "#c8302a" : "#2a8a5a"), 1.4, 0.12, w - 0.6, s * 6.8, 3.0, z + w / 2);
  // balcony and upturned eaves
  box(p, solid("#3a2a1a"), 1.0, 0.15, w - 0.8, s * 7.0, 3.6, z + w / 2);
  const roof = solid(r() < 0.5 ? "#2a6a4a" : "#a83a2a", 0.1, 0.6);
  box(p, roof, 6.2, 0.35, w + 0.4, x, h + 0.2, z + w / 2);
  for (const dz of [-w / 2 - 0.2, w / 2 + 0.2]) {
    const tip = box(p, roof, 0.6, 0.25, 0.9, s * 7.0, h + 0.5, z + w / 2 + dz);
    tip.rotation.x = dz > 0 ? 0.5 : -0.5;
  }
  // a vertical sign on the facade, its neon sometimes flickering
  const sign = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.6, 0.9), shopSign(["#c8302a", "#1a1a1a", "#2a6a4a"][Math.floor(r() * 3)]!, ["#ffd23f", "#ff5ac0", "#5ff0dc"][Math.floor(r() * 3)]!, Math.floor(r() * 99)));
  sign.position.set(s * 7.1, 5.2, z + 1.0);
  if (r() < 0.3) {
    sign.userData.anim = "flicker";
    sign.userData.phase = z;
    live.push(sign);
  } else p.push(sign);
}
function stall(p: P, live: P, s: number, z: number, r: () => number, q: Q) {
  const x = s * 5.4;
  box(p, solid("#6a4a2a"), 1.6, 0.9, 2.6, x, 0.45, z);
  for (let k = 0; k < 4; k++) box(p, solid(["#ff7a2a", "#7bd34a", "#ffd23f", "#e84a3a"][k]!), 0.4, 0.25, 0.5, x - 0.4 + (k % 2) * 0.8, 1.02, z - 0.8 + Math.floor(k / 2) * 1.1);
  for (const dz of [-1.2, 1.2]) box(p, solid("#3a2a1a"), 0.08, 2.4, 0.08, x + s * 0.7, 1.2, z + dz);
  box(p, solid(r() < 0.5 ? "#e8402a" : "#f0c03a"), 1.9, 0.08, 2.9, x, 2.4, z);
  if (q !== "low") {
    const steam = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), mat("steam", () => new THREE.MeshStandardMaterial({ color: "#ffffff", transparent: true, opacity: 0.35, depthWrite: false })));
    steam.position.set(x, 1.6, z);
    steam.userData.anim = "bob";
    steam.userData.phase = z;
    live.push(steam);
  }
}
function chinatown(p: P, live: P, r: () => number, variant: number, q: Q) {
  ground(p, "#8a6a5a");
  for (const s of [-1, 1]) {
    box(p, solid("#6a5040"), 0.3, 0.5, TILE, s * 4.6, 0.25, TILE / 2);
    let z = 0;
    while (z < TILE) {
      const w = 4 + r() * 3;
      shophouse(p, live, s, z, w, r);
      z += w;
    }
    for (let z2 = 6 + (variant % 2) * 8; z2 < TILE; z2 += 16) stall(p, live, s, z2, r, q);
    if (q !== "low") for (let k = 0; k < 4; k++) person(p, s * (6.0 + r() * 0.8), 2 + r() * 36, 0, r);
  }
  for (const z of [8, 28]) lanternString(p, live, z);
}
function chinatownGate(p: P, live: P) {
  const red = solid("#b8261e", 0.1, 0.5);
  for (const x of [-5.6, -3.0, 3.0, 5.6]) cyl(p, red, 0.32, 9, x, 4.5, 20, 12);
  box(p, red, 13, 0.7, 0.8, 0, 8.6, 20);
  box(p, solid("#d4a017", 0.6, 0.4), 3.2, 1.2, 0.2, 0, 9.8, 19.6);
  const roof = solid("#2a6a4a", 0.1, 0.6);
  box(p, roof, 14.5, 0.5, 2.2, 0, 10.7, 20);
  for (const x of [-7.3, 7.3]) {
    const tip = box(p, roof, 1.2, 0.35, 2.2, x, 11.1, 20);
    tip.rotation.z = x > 0 ? 0.45 : -0.45;
  }
  lanternString(p, live, 12, 9.4);
}

// ---------- the Freight Yards ----------
const CONTAINERS = ["#c2412f", "#1f8a8a", "#d9822b", "#2f5fb8", "#6b8a2f", "#8a8a8a"];
function containerStack(p: P, s: number, z: number, r: () => number, levels = 1 + Math.floor(r() * 3)) {
  for (let k = 0; k < levels; k++) box(p, corrugated(CONTAINERS[Math.floor(r() * CONTAINERS.length)]!), 2.4, 2.6, 6, s * (6.4 + (r() < 0.5 ? 0 : 2.6)), 1.3 + k * 2.62, z, [2.4, 2.6]);
}
function yards(p: P, live: P, r: () => number, variant: number, q: Q) {
  ground(p, "#6a6660");
  for (const s of [-1, 1]) {
    box(p, solid("#555"), 0.12, 2.2, TILE, s * 4.6, 1.1, TILE / 2); // chain-link fence (as a panel)
    for (let z = 4; z < TILE; z += 12) containerStack(p, s, z, r);
    // a long sawtooth warehouse
    const h = 8 + r() * 3;
    box(p, corrugated(r() < 0.5 ? "#8a8f96" : "#9a7a5a"), 12, h, TILE - 2, s * 18, h / 2, TILE / 2, [4, 4]);
    for (let z = 2; z < TILE - 2; z += 4) {
      const tooth = box(p, solid("#6a7078", 0.4, 0.5), 12, 1.4, 0.2, s * 18, h + 0.6, z);
      tooth.rotation.x = -0.6;
      box(p, glow("#cfe8ff", 0.5), 11.5, 1.0, 0.05, s * 18, h + 0.6, z + 0.5);
    }
    for (let z = 6; z < TILE; z += 10) box(p, solid("#3a3d44"), 0.1, 4, 3.6, s * 11.95, 2, z);
  }
  if (variant % 3 === 0) {
    // a gantry crane across the yard, high over the line
    const y = solid("#e8b020", 0.4, 0.5);
    for (const x of [-12, 12]) for (const dz of [-3, 3]) box(p, y, 0.6, 16, 0.6, x, 8, 20 + dz);
    box(p, y, 25, 1.2, 1.2, 0, 16.5, 17);
    box(p, y, 25, 1.2, 1.2, 0, 16.5, 23);
    box(p, solid("#333"), 3, 1.6, 7, 4 - variant, 15.6, 20);
  }
  if (variant % 2 === 1) for (const s of [-1, 1]) cyl(p, solid("#b8b8b0", 0.5, 0.4), 3, 14, s * 30, 7, 20, 16); // silos
  if (q !== "low") {
    const steam = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 6), mat("steam2", () => new THREE.MeshStandardMaterial({ color: "#eeeeee", transparent: true, opacity: 0.3, depthWrite: false })));
    steam.position.set(variant % 2 ? 14 : -14, 11, 12 + variant * 3);
    steam.userData.anim = "bob";
    steam.userData.phase = variant;
    live.push(steam);
    if (variant % 2 === 0) passingTrain(live, variant % 4 ? -9 : 9, "#8a5a3a", variant + 3);
  }
}
function yardsGate(p: P) {
  const st = solid("#3a3d44", 0.6, 0.4);
  for (const x of [-5.4, 5.4]) box(p, st, 0.5, 9, 0.5, x, 4.5, 20);
  box(p, st, 11.4, 0.8, 0.6, 0, 9, 20);
  const stripe = canvasMat("yardstripe", 128, 32, (g) => {
    g.fillStyle = "#ffd21f";
    g.fillRect(0, 0, 128, 32);
    g.fillStyle = "#1a1a1a";
    for (let x = -32; x < 160; x += 32) {
      g.beginPath();
      g.moveTo(x, 32); g.lineTo(x + 16, 32); g.lineTo(x + 32, 0); g.lineTo(x + 16, 0);
      g.fill();
    }
  });
  box(p, stripe, 11, 0.6, 0.65, 0, 8.2, 20);
  for (const x of [-4.6, 4.6]) box(p, glow("#ff8a1a", 2.4), 0.4, 0.4, 0.4, x, 9.6, 20);
}

// ---------- Downtown (elevated) ----------
const DEEP = -16;
function viaduct(p: P, z0: number, z1: number) {
  const len = z1 - z0;
  const zc = (z0 + z1) / 2;
  box(p, solid("#9a9690"), 9.4, 1.3, len, 0, -0.65, zc);
  for (const s of [-1, 1]) {
    box(p, solid("#b0aca4"), 0.35, 1.1, len, s * 4.6, 0.55, zc);
    box(p, solid("#4a4d54", 0.6, 0.4), 0.08, 0.08, len, s * 4.6, 1.25, zc);
  }
  for (let z = z0 + 10; z < z1; z += 20) box(p, solid("#8a8680"), 3.2, -DEEP - 1.3, 2.4, 0, (DEEP - 1.3) / 2, z);
}
function downtown(p: P, live: P, r: () => number, variant: number, q: Q, from = 0) {
  viaduct(p, from, TILE);
  // the streets far below, with traffic
  for (const s of [-1, 1]) {
    box(p, solid("#3a3a42"), 14, 0.2, TILE - from, s * 11, DEEP, (from + TILE) / 2);
    box(p, glow("#f0f0f0", 0.3), 0.2, 0.05, TILE - from, s * 11, DEEP + 0.12, (from + TILE) / 2);
    box(p, solid("#7a7a80"), 30, 0.2, TILE - from, s * 33, DEEP + 0.2, (from + TILE) / 2);
    if (q !== "low")
      for (let k = 0; k < 2; k++) {
        const car = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.2, 4), solid(["#e84a3a", "#2a6ab0", "#f0c03a", "#eaeaea"][Math.floor(r() * 4)]!, 0.5, 0.4));
        car.add(body);
        const lights = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.25, 0.1), glow(k ? "#ff3020" : "#fff2c0", 3));
        lights.position.z = k ? -2.02 : 2.02;
        car.add(lights);
        car.position.set(s * (9 + k * 4), DEEP + 0.8, 0);
        car.userData.anim = "pass";
        car.userData.phase = r() * 10;
        live.push(car);
      }
  }
  // glass towers rising from the streets, aircraft lights, billboards
  const tints = ["#1a3a6a", "#2a2a4a", "#3a5a7a", "#2a4a5a"];
  for (const s of [-1, 1]) {
    let z = from;
    while (z < TILE) {
      const w = 9 + r() * 8;
      const h = 30 + r() * 60;
      const x = s * (24 + r() * 10);
      box(p, glass(tints[Math.floor(r() * tints.length)]!), 12, h, w - 1.5, x, DEEP + h / 2, z + w / 2, [6, 12]);
      if (h > 60) {
        const blink = new THREE.Mesh(new THREE.SphereGeometry(0.4, 6, 4), glow("#ff2a2a", 4));
        blink.position.set(x, DEEP + h + 3, z + w / 2);
        box(p, solid("#555", 0.6), 0.2, 3, 0.2, x, DEEP + h + 1.5, z + w / 2);
        blink.userData.anim = "flicker";
        blink.userData.phase = z * 3;
        live.push(blink);
      }
      z += w;
    }
  }
  if (variant % 2 === 1) {
    const s = variant % 4 === 1 ? 1 : -1;
    const board = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const a = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), advert(40 + variant * 3 + k));
      a.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2;
      board.add(a);
    }
    board.position.set(s * 17.9, 6, 20);
    board.userData.anim = "advert";
    board.userData.phase = variant;
    live.push(board);
    box(p, solid("#222"), 0.3, 6.4, 12.4, s * 18.1, 6, 20);
  }
}
/** the viaduct's start: the ground falls away from the line into the streets below */
function downtownEntrance(p: P, live: P, r: () => number, variant: number, q: Q) {
  ground(p, "#7a7470", 0, 4.4, 0, 20);
  for (const s of [-1, 1]) box(p, solid("#8a8680"), 60, -DEEP, 1.2, s * 34.4, DEEP / 2, 20); // the abutment wall
  downtown(p, live, r, variant, q, 20);
}
/** coming off the viaduct onto an embankment: the far wall rises from the streets */
function abutmentAhead(p: P) {
  for (const s of [-1, 1]) box(p, solid("#8a8680"), 60, -DEEP, 1.2, s * 34.4, DEEP / 2, 0.6);
  box(p, solid("#8a8680"), 9.4, -DEEP, 1.2, 0, DEEP / 2 - 0.7, 0.6);
}

/** hints of the next district in the stretches before its entrance */
function foreshadow(p: P, live: P, next: DistrictId, r: () => number) {
  if (next === "chinatown") lanternString(p, live, 30);
  else if (next === "yards") for (const s of [-1, 1]) containerStack(p, s, 30, r, 2);
  else if (next === "rail") for (const s of [-1, 1]) box(p, solid("#3a3d44", 0.6, 0.4), 0.22, 10.2, 0.22, s * 4.5, 5.1, 34);
}

export function buildDistrictTile(id: DistrictId, variant: number, kind: DistrictTileKind, q: Q, neighbour: { prev?: DistrictId; next?: DistrictId } = {}): THREE.Group {
  const r = (() => {
    const rng = new Rng(`d-${id}-${variant}-${kind}-${neighbour.prev ?? ""}-${neighbour.next ?? ""}`);
    return () => rng.next();
  })();
  const p: P = [];
  const live: P = [];
  trackBed(p);
  if (id === "downtown") {
    if (kind === "entrance") downtownEntrance(p, live, r, variant, q);
    else downtown(p, live, r, variant, q);
  } else {
    if (id === "rail") rail(p, live, r, variant, q);
    else if (id === "chinatown") chinatown(p, live, r, variant, q);
    else yards(p, live, r, variant, q);
    if (kind === "entrance") {
      if (id === "chinatown") chinatownGate(p, live);
      else if (id === "yards") yardsGate(p);
      if (neighbour.prev === "downtown") abutmentAhead(p);
    }
  }
  if (kind === "approach" && neighbour.next && neighbour.next !== id) foreshadow(p, live, neighbour.next, r);
  const g = new THREE.Group();
  for (const o of p) g.add(o);
  const out = new THREE.Group();
  for (const m of bake([g], { castShadow: false, receiveShadow: true })) out.add(m);
  for (const l of live) out.add(l);
  return out;
}
