import * as THREE from "three";
import { Rng } from "../sim/rng";
import { bake, place, type AssetLibrary } from "./assets";
import { glowMaterial } from "./living";

/**
 * Long lane-blocking trains for Sky Town Dash, one look per area:
 * - Market Quarter: a caravan of painted wagons with striped canvas roofs,
 * - Skyship Docks: a cargo train of flatcars stacked with crates and barrels,
 * - Castle Ramparts: an armoured supply train with iron plates, shields and banners.
 * Built from carriages (~7 m) coupled together; z = 0 is the centre, the near end faces the runner.
 */

const W = 2.0; // body width (lane is 2.2 m)
const textures = new Map<string, THREE.Texture>();
const mats = new Map<string, THREE.MeshStandardMaterial>();

function tex(key: string, draw: (g: CanvasRenderingContext2D, s: number) => void, size = 128): THREE.Texture {
  let t = textures.get(key);
  if (!t) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    draw(c.getContext("2d")!, size);
    t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    textures.set(key, t);
  }
  return t;
}

/** Vertical boards with grooves and a bit of grain. */
const boards = () =>
  tex("boards", (g, s) => {
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, s, s);
    const rng = new Rng("boards");
    for (let i = 0; i < 8; i++) {
      g.fillStyle = `rgba(0,0,0,${0.04 + rng.next() * 0.08})`;
      g.fillRect(i * (s / 8), 0, s / 8, s);
      g.fillStyle = "rgba(0,0,0,0.35)";
      g.fillRect(i * (s / 8), 0, 2, s);
    }
    g.fillStyle = "rgba(255,255,255,0.25)";
    g.fillRect(0, 0, s, 4);
  });

/** Riveted iron plates. */
const plates = () =>
  tex("plates", (g, s) => {
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, s, s);
    g.strokeStyle = "rgba(0,0,0,0.4)";
    g.lineWidth = 3;
    for (let i = 0; i <= 2; i++) {
      g.beginPath();
      g.moveTo(0, (i * s) / 2);
      g.lineTo(s, (i * s) / 2);
      g.moveTo((i * s) / 2, 0);
      g.lineTo((i * s) / 2, s);
      g.stroke();
    }
    g.fillStyle = "rgba(0,0,0,0.45)";
    for (let x = 8; x < s; x += 16) for (const y of [8, s / 2 + 8, s / 2 - 8, s - 8]) {
      g.beginPath();
      g.arc(x, y, 2.5, 0, Math.PI * 2);
      g.fill();
    }
  });

/** Canvas stripes for wagon covers. */
const stripes = (a: string, b: string) =>
  tex(`stripes-${a}-${b}`, (g, s) => {
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? a : b;
      g.fillRect((i * s) / 8, 0, s / 8, s);
    }
    g.fillStyle = "rgba(0,0,0,0.12)";
    g.fillRect(0, s * 0.85, s, s * 0.15);
  });

function mat(key: string, make: () => THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  let m = mats.get(key);
  if (!m) {
    m = make();
    mats.set(key, m);
  }
  return m;
}

function box(m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, repeat?: [number, number]): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  if (repeat) {
    const uv = geo.getAttribute("uv") as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * repeat[0], uv.getY(i) * repeat[1]);
  }
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

const dark = () => mat("dark", () => new THREE.MeshStandardMaterial({ color: "#2b2622", roughness: 0.8 }));
const iron = () => mat("iron", () => new THREE.MeshStandardMaterial({ color: "#59606a", roughness: 0.55, metalness: 0.5 }));
const brass = () => mat("brass", () => new THREE.MeshStandardMaterial({ color: "#d9a441", roughness: 0.35, metalness: 0.8 }));
const glass = () => mat("glass", () => new THREE.MeshStandardMaterial({ color: "#ffd98a", emissive: "#ffb347", emissiveIntensity: 0.6, roughness: 0.3 }));

function wheels(g: THREE.Group, len: number) {
  const geo = new THREE.CylinderGeometry(0.42, 0.42, 0.2, 18);
  geo.rotateZ(Math.PI / 2);
  const hub = new THREE.CylinderGeometry(0.14, 0.14, 0.24, 10);
  hub.rotateZ(Math.PI / 2);
  for (const z of [-len / 2 + 1.1, len / 2 - 1.1]) {
    for (const x of [-W / 2 + 0.05, W / 2 - 0.05]) {
      const w = new THREE.Mesh(geo, dark());
      w.position.set(x, 0.42, z);
      w.castShadow = true;
      const h = new THREE.Mesh(hub, brass());
      h.position.set(x * 1.04, 0.42, z);
      g.add(w, h);
    }
  }
  // chassis
  g.add(box(dark(), W - 0.25, 0.3, len - 0.4, 0, 0.7, 0));
}


/**
 * Modern trains for Neon City, with FLAT roofs: the roof deck is exactly 3.2 m up, where the
 * simulation's roof surface is, so a runner up there stands right on it. The centre of the roof is a
 * clear walkway (a darker anti-slip deck with yellow edge lines); air-conditioning pods, cable trays
 * and a pantograph sit along the edges. Each district has its own livery; the Freight Yards run
 * container flatcars, whose container tops are flat at 3.2 m too.
 */
const LIVERY: Record<string, { body: string; stripe: string; band: string }> = {
  rail: { body: "#eef0f4", stripe: "#2a6ab0", band: "#ffd21f" },
  chinatown: { body: "#b8261e", stripe: "#d4a017", band: "#ffe8a0" },
  downtown: { body: "#c9ced8", stripe: "#e84ab0", band: "#5ff0dc" },
  metro: { body: "#c9ced8", stripe: "#2fc4c4", band: "#2fc4c4" },
};
export const ROOF_TOP = 3.2;
function modernCar(g: THREE.Group, len: number, look: string, front: boolean) {
  const lv = LIVERY[look] ?? LIVERY.rail!;
  const body = mat(`mb-${look}`, () => new THREE.MeshStandardMaterial({ color: lv.body, metalness: 0.55, roughness: 0.35 }));
  const stripe = mat(`ms-${look}`, () => new THREE.MeshStandardMaterial({ color: lv.stripe, roughness: 0.4 }));
  const lit = mat("m-lit", () => new THREE.MeshStandardMaterial({ color: "#fff4d0", emissive: "#ffe6a8", emissiveIntensity: 1.3 }));
  const deck = mat("m-deck", () => new THREE.MeshStandardMaterial({ color: "#4a4f58", roughness: 0.95 }));
  const edge = mat("m-edge", () => new THREE.MeshStandardMaterial({ color: "#ffd21f", roughness: 0.6 }));
  const gear = mat("m-gear", () => new THREE.MeshStandardMaterial({ color: "#8a9099", metalness: 0.6, roughness: 0.4 }));
  g.add(box(dark(), W - 0.1, 0.45, len, 0, 1.0, 0)); // underframe skirt
  g.add(box(body, W, 2.0, len, 0, 2.15, 0)); // body: 1.15 .. 3.15
  g.add(box(deck, W, 0.05, len, 0, ROOF_TOP - 0.025, 0)); // flat roof deck, top at 3.2
  for (const x of [-0.62, 0.62]) g.add(box(edge, 0.06, 0.012, len - 0.3, x, ROOF_TOP + 0.006, 0));
  for (const sd of [-1, 1]) {
    // cable trays and AC pods along the roof edges, leaving the walkway clear
    g.add(box(gear, 0.14, 0.12, len - 0.4, sd * 0.88, ROOF_TOP + 0.06, 0));
    g.add(box(gear, 0.32, 0.26, 1.4, sd * 0.8, ROOF_TOP + 0.13, -len / 2 + 1.2));
    // livery: a stripe, a band of lit windows, doors
    g.add(box(stripe, 0.03, 0.24, len, sd * (W / 2 + 0.01), 1.45, 0));
    g.add(box(stripe, 0.03, 0.08, len, sd * (W / 2 + 0.01), 3.0, 0));
    for (let z = -len / 2 + 0.9; z < len / 2 - 0.6; z += 1.3) g.add(box(lit, 0.03, 0.55, 0.95, sd * (W / 2 + 0.02), 2.35, z));
    for (const z of [-len / 4, len / 4]) g.add(box(dark(), 0.04, 1.65, 1.0, sd * (W / 2 + 0.025), 1.98, z));
  }
  if (front) {
    g.add(box(dark(), W - 0.25, 0.85, 0.05, 0, 2.45, -len / 2 - 0.02)); // windscreen
    g.add(box(stripe, W, 0.3, 0.05, 0, 1.55, -len / 2 - 0.025));
    for (const x of [-0.62, 0.62]) g.add(box(lit, 0.3, 0.16, 0.05, x, 1.35, -len / 2 - 0.03));
    // a folded pantograph at the front edge of the roof
    g.add(box(gear, 0.06, 0.06, 1.4, 0.7, ROOF_TOP + 0.08, -len / 2 + 2.2));
  }
}
function freightCar(g: THREE.Group, len: number, rng: Rng) {
  const deck = mat("f-deck", () => new THREE.MeshStandardMaterial({ color: "#3a3d44", metalness: 0.5, roughness: 0.6 }));
  g.add(box(deck, W, 0.18, len, 0, 1.06, 0));
  const colours = ["#c2412f", "#1f8a8a", "#d9822b", "#2f5fb8", "#6b8a2f", "#8a8a8a"];
  const c = colours[Math.floor(rng.next() * colours.length)]!;
  const cm = mat(`f-${c}`, () => new THREE.MeshStandardMaterial({ color: c, metalness: 0.35, roughness: 0.6, map: ridges() }));
  g.add(box(cm, W - 0.04, ROOF_TOP - 1.15, len - 0.3, 0, (ROOF_TOP + 1.15) / 2, 0, [len / 2.4, 1])); // container: flat top at 3.2
  g.add(box(deck, W - 0.02, 0.06, len - 0.28, 0, ROOF_TOP - 0.03, 0));
  for (const sd of [-1, 1]) g.add(box(mat("f-door", () => new THREE.MeshStandardMaterial({ color: "#d0d0d0", metalness: 0.7, roughness: 0.3 })), 0.03, 1.8, 0.05, sd * (W / 2 - 0.02), 2.2, -len / 2 + 0.2));
}
const ridges = () =>
  tex("ridges", (g, s) => {
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += 8) {
      g.fillStyle = "rgba(0,0,0,0.22)";
      g.fillRect(x, 0, 3, s);
    }
  });
const MODERN = new Set(["rail", "chinatown", "downtown", "metro"]);
function carriage(lib: AssetLibrary, section: string, len: number, rng: Rng, front: boolean): THREE.Group {
  const g = new THREE.Group();
  wheels(g, len);
  if (MODERN.has(section)) {
    modernCar(g, len, section, front);
    return g;
  }
  if (section === "yards") {
    freightCar(g, len, rng);
    return g;
  }
  const sidesWindows = (y: number, color: THREE.Material) => {
    for (let z = -len / 2 + 1.2; z < len / 2 - 0.8; z += 1.5) {
      for (const s of [-1, 1]) {
        g.add(box(color, 0.06, 0.62, 0.86, s * (W / 2 + 0.02), y, z));
        g.add(box(glass(), 0.05, 0.46, 0.66, s * (W / 2 + 0.04), y, z));
      }
    }
  };
  if (section === "metro") {
    // a metro car: brushed silver, a line-colour stripe, a band of lit windows, sliding doors
    const body = mat("metro-body", () => new THREE.MeshStandardMaterial({ color: "#c9ced8", metalness: 0.75, roughness: 0.32 }));
    const stripe = mat("metro-stripe", () => new THREE.MeshStandardMaterial({ color: "#2fc4c4", emissive: "#1a8a8a", emissiveIntensity: 0.4, roughness: 0.4 }));
    const lit = mat("metro-window", () => new THREE.MeshStandardMaterial({ color: "#fff4d0", emissive: "#ffe6a8", emissiveIntensity: 1.4 }));
    g.add(box(body, W, 2.05, len, 0, 2.0, 0));
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(W / 2, W / 2, len, 12, 1, false, -Math.PI / 2, Math.PI), body);
    roof.rotation.x = Math.PI / 2;
    roof.scale.set(1, 1, 0.22);
    roof.position.set(0, 3.02, 0);
    g.add(roof);
    for (const sd of [-1, 1]) {
      g.add(box(stripe, 0.03, 0.22, len, sd * (W / 2 + 0.01), 1.35, 0));
      for (let z = -len / 2 + 0.9; z < len / 2 - 0.6; z += 1.3) g.add(box(lit, 0.03, 0.55, 0.95, sd * (W / 2 + 0.02), 2.35, z));
      for (const z of [-len / 4, len / 4]) g.add(box(dark(), 0.04, 1.6, 1.0, sd * (W / 2 + 0.025), 1.8, z));
    }
    if (front) {
      g.add(box(dark(), W - 0.2, 0.9, 0.05, 0, 2.35, -len / 2 - 0.02));
      for (const x of [-0.6, 0.6]) g.add(box(lit, 0.3, 0.16, 0.05, x, 1.35, -len / 2 - 0.03));
    }
    return g;
  }
  if (section === "docks") {
    // flatcar with cargo under rope
    const deck = mat("deck", () => new THREE.MeshStandardMaterial({ map: boards(), color: "#9a6a3e", roughness: 0.85 }));
    g.add(box(deck, W, 0.25, len, 0, 0.95, 0, [len / 2, 1]));
    for (const s of [-1, 1]) for (let z = -len / 2 + 0.3; z < len / 2; z += 1.6) g.add(box(iron(), 0.1, 0.5, 0.1, s * (W / 2 - 0.05), 1.3, z));
    let z = -len / 2 + 0.9;
    while (z < len / 2 - 0.8) {
      const pick = rng.next();
      if (pick < 0.55) {
        // a two-high crate stack
        g.add(place(lib, rng.next() < 0.5 ? "h:crate" : "h:crate-bottles", 0, 1.07, z, rng.next() * 0.3 - 0.15, [1.6, 1.15, 1.0]));
        g.add(place(lib, "h:crate", 0.05, 1.07 + 0.88, z, rng.next() * 0.4 - 0.2, [1.45, 1.05, 0.95]));
        z += 1.5;
      } else {
        for (const x of [-0.45, 0.45]) g.add(place(lib, "h:barrel", x, 1.07, z, 0, [0.62, 0.95, 0.62]));
        g.add(place(lib, "h:barrel", 0, 1.07 + 1.15, z, 0, [0.6, 0.8, 0.6]));
        z += 1.4;
      }
    }
    // ropes over the cargo
    const rope = mat("rope", () => new THREE.MeshStandardMaterial({ color: "#d8c08a", roughness: 1 }));
    for (const rz of [-len / 4, len / 4]) g.add(box(rope, W + 0.05, 0.06, 0.06, 0, 2.95, rz));
  } else if (section === "ramparts") {
    // armoured wagon: iron plates, a slit window row, shields and a banner
    const armour = mat("armour", () => new THREE.MeshStandardMaterial({ map: plates(), color: "#8a8f99", roughness: 0.5, metalness: 0.55 }));
    g.add(box(armour, W, 2.0, len, 0, 1.85, 0, [len / 2, 2]));
    g.add(box(iron(), W + 0.12, 0.18, len + 0.1, 0, 2.92, 0));
    g.add(box(iron(), W + 0.12, 0.18, len + 0.1, 0, 0.92, 0));
    for (let z = -len / 2 + 1; z < len / 2 - 0.5; z += 1.2) for (const s of [-1, 1]) g.add(box(dark(), 0.05, 0.12, 0.7, s * (W / 2 + 0.03), 2.45, z));
    const red = mat("shield-red", () => new THREE.MeshStandardMaterial({ color: "#b83b3b", roughness: 0.6 }));
    const blue = mat("shield-blue", () => new THREE.MeshStandardMaterial({ color: "#3b5bb8", roughness: 0.6 }));
    for (let z = -len / 2 + 1.6; z < len / 2 - 1; z += 2.4) {
      for (const s of [-1, 1]) {
        const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 14).rotateZ(Math.PI / 2), rng.next() < 0.5 ? red : blue);
        sh.position.set(s * (W / 2 + 0.07), 1.65, z);
        const boss = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), brass());
        boss.position.set(s * (W / 2 + 0.12), 1.65, z);
        g.add(sh, boss);
      }
    }
    const pennant = place(lib, "c:flag-pennant", 0.6, 3.0, len / 2 - 0.6, 0, 1.6);
    pennant.userData.anim = "sway";
    g.add(pennant);
  } else {
    // market caravan wagon: painted boards, windows, a striped canvas roof
    const palettes = [["#c0392b", "#f3e3c3"], ["#2e7d6b", "#f3e3c3"], ["#d68a1f", "#fff2d0"], ["#5b4aa8", "#f3e3c3"]];
    const [a, b] = palettes[rng.int(0, palettes.length - 1)] as [string, string];
    const paint = mat(`paint-${a}`, () => new THREE.MeshStandardMaterial({ map: boards(), color: a, roughness: 0.75 }));
    const trim = mat(`trim-${b}`, () => new THREE.MeshStandardMaterial({ color: b, roughness: 0.7 }));
    g.add(box(paint, W, 1.7, len, 0, 1.7, 0, [len / 1.4, 1]));
    g.add(box(trim, W + 0.1, 0.14, len + 0.06, 0, 2.6, 0));
    g.add(box(trim, W + 0.1, 0.14, len + 0.06, 0, 0.9, 0));
    sidesWindows(1.9, trim);
    const canvas = mat(`canvas-${a}`, () => new THREE.MeshStandardMaterial({ map: stripes(a, b), roughness: 0.9, side: THREE.DoubleSide }));
    // a half-cylinder hoop roof, axis along the wagon, bulging upward
    const roofGeo = new THREE.CylinderGeometry(W / 2 + 0.12, W / 2 + 0.12, len + 0.2, 16, 1, true, -Math.PI / 2, Math.PI);
    roofGeo.rotateX(-Math.PI / 2);
    roofGeo.scale(1, 0.6, 1);
    const uv = roofGeo.getAttribute("uv") as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * (len / 2));
    const roof = new THREE.Mesh(roofGeo, canvas);
    roof.position.y = 2.66;
    roof.castShadow = true;
    g.add(roof);
    const lantern = place(lib, "lantern", W / 2 + 0.1, 1.6, len / 2 - 0.4, 0, 0.9);
    g.add(lantern);
  }
  if (front) {
    // the end facing the runner: a buffer beam and two lamps
    g.add(box(iron(), W + 0.2, 0.28, 0.3, 0, 0.95, -len / 2 - 0.12));
    for (const x of [-0.65, 0.65]) {
      g.add(box(brass(), 0.28, 0.28, 0.12, x, 1.45, -len / 2 - 0.05));
      g.add(box(glass(), 0.2, 0.2, 0.06, x, 1.45, -len / 2 - 0.12));
    }
  }
  return g;
}

const trainCache = new Map<string, THREE.Group>();

/** A train, built once per look and length, merged into a few meshes (cheap to draw), then cloned. */
export function buildTrain(lib: AssetLibrary, section: string, len: number, id: number, moving: boolean): THREE.Group {
  const key = `${section}:${Math.round(len)}:${id % 3}:${moving}`;
  let proto = trainCache.get(key);
  if (!proto) {
    const raw = assembleTrain(lib, section, Math.round(len), id % 3, moving);
    proto = new THREE.Group();
    // animated bits (pennants, headlamp glows) stay separate; everything else is baked
    const live: THREE.Object3D[] = [];
    raw.traverse((o) => { if (o.userData.anim || (o as THREE.Sprite).isSprite) live.push(o); });
    for (const o of live) o.removeFromParent();
    for (const m of bake([raw])) proto.add(m);
    for (const o of live) proto.add(o);
    trainCache.set(key, proto);
  }
  const out = proto.clone(true);
  out.scale.z = len / Math.round(len);
  return out;
}

function assembleTrain(lib: AssetLibrary, section: string, len: number, id: number, moving: boolean): THREE.Group {
  const rng = new Rng(`train-${id}`);
  const out = new THREE.Group();
  const gap = 0.7;
  const n = Math.max(1, Math.round(len / 7.6));
  const cl = (len - gap * (n - 1)) / n;
  for (let i = 0; i < n; i++) {
    const c = carriage(lib, section, cl, rng, i === 0);
    c.position.z = -len / 2 + cl / 2 + i * (cl + gap);
    out.add(c);
    if (i < n - 1) {
      out.add(box(dark(), 0.3, 0.25, gap + 0.4, 0, 0.95, c.position.z + cl / 2 + gap / 2));
      // a gangway bellows joins the cars into one train (its top sits just under the roof line)
      if (MODERN.has(section)) out.add(box(dark(), W - 0.3, 1.9, gap + 0.1, 0, 2.1, c.position.z + cl / 2 + gap / 2));
      else if (section === "yards") out.add(box(dark(), 0.5, 0.2, gap + 0.4, 0, 1.06, c.position.z + cl / 2 + gap / 2));
    }
  }
  if (moving) {
    // oncoming: bright headlamps so it reads from far away
    for (const x of [-0.65, 0.65]) {
      const glow = new THREE.Sprite(glowMaterial());
      glow.scale.setScalar(2.2);
      glow.position.set(x, 1.45, -len / 2 - 0.4);
      out.add(glow);
    }
  }
  return out;
}
