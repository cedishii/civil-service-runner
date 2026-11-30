import * as THREE from "three";
import { bake } from "./assets";
import { carvedStone } from "./temple-scenery";

/**
 * Lane-wide obstacles, a small library of distinct designs per mode (not one model recoloured):
 *
 * Neon City Run (market / docks / ramparts): concrete jersey barriers, tire barriers, construction
 * barriers, roadwork gantries, scaffolding, neon signs, shipping containers, graffiti hoardings.
 * The Lost Relic (jungle / halls / falls): fallen logs, pillar rubble, boulders, carved lintels with
 * glowing glyphs, fallen trees, bamboo gates, collapsed temple walls, stacked pillar drums.
 *
 * Every design matches the simulation's hitbox (OBSTACLE_BOUNDS) so what you see is what you hit:
 * - jump ("low"):  solid from the ground to ~1.2 m (designed at 0.95 m, stretched ×1.25),
 * - slide ("high"): a clear opening below 1.05 m and tall, heavy mass above it up to ~3.6-4 m,
 * - block ("wall"): 4-4.5 m tall (designed at 3-3.3 m, stretched ×1.35) and the full lane wide.
 * Each design is built once per area, variant and length, merged into a few meshes and shared.
 */

const W = 2.1;
const CITY = new Set(["rail", "chinatown", "yards", "downtown", "market", "docks", "ramparts"]);

// ---------- materials (built once, shared) ----------
const mats = new Map<string, THREE.Material>();
function memo(key: string, make: () => THREE.Material): THREE.Material {
  let m = mats.get(key);
  if (!m) mats.set(key, (m = make()));
  return m;
}
function canvasMat(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, opts: THREE.MeshStandardMaterialParameters = {}): THREE.Material {
  return memo(key, () => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d")!);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.75, ...opts });
  });
}
const solid = (color: string, metal = 0, rough = 0.8) => memo(`s${color}${metal}${rough}`, () => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }));
const glow = (color: string, k = 1.6) => memo(`g${color}${k}`, () => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: k, roughness: 0.4 }));
const flat = (color: string) => memo(`f${color}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true }));

/** diagonal or straight stripes (hazard tape, construction boards) */
function stripes(a: string, b: string, diagonal: boolean) {
  return canvasMat(`stripe${a}${b}${diagonal}`, 128, 32, (g) => {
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
    g.fillStyle = "rgba(0,0,0,0.2)";
    g.fillRect(0, 28, 128, 4);
    g.fillStyle = "rgba(255,255,255,0.3)";
    g.fillRect(0, 0, 128, 3);
  });
}
/** an orange roadwork board with big white chevrons */
const chevrons = () =>
  canvasMat("chevrons", 256, 128, (g) => {
    g.fillStyle = "#ff7a1a";
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = "#fff6e8";
    for (let x = -40; x < 280; x += 64) {
      g.beginPath();
      g.moveTo(x, 18);
      g.lineTo(x + 26, 18);
      g.lineTo(x + 54, 64);
      g.lineTo(x + 26, 110);
      g.lineTo(x, 110);
      g.lineTo(x + 28, 64);
      g.fill();
    }
    g.strokeStyle = "#1c1c1c";
    g.lineWidth = 10;
    g.strokeRect(5, 5, 246, 118);
  }, { emissive: "#ff5a00", emissiveIntensity: 0.18 });
/** weathered concrete for jersey barriers */
const concrete = (tone: string) =>
  canvasMat(`concrete${tone}`, 128, 64, (g) => {
    g.fillStyle = tone;
    g.fillRect(0, 0, 128, 64);
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(${Math.random() < 0.5 ? "0,0,0" : "255,255,255"},${0.04 + Math.random() * 0.06})`;
      g.fillRect(Math.random() * 128, Math.random() * 64, 2 + Math.random() * 4, 2 + Math.random() * 3);
    }
    for (let x = 0; x < 128; x += 32) {
      g.fillStyle = "#e5322d";
      g.fillRect(x, 0, 16, 8);
      g.fillStyle = "#f4f4f4";
      g.fillRect(x + 16, 0, 16, 8);
    }
  });
/** spray-paint tags: bright, loose shapes, never readable words (no brands) */
function graffiti(seed: number) {
  return canvasMat(`graffiti${seed}`, 256, 128, (g) => {
    const rnd = mulberry(seed * 977 + 13);
    g.fillStyle = ["#2b2f3a", "#3a2b3f", "#1f3a3a", "#40342a"][seed % 4]!;
    g.fillRect(0, 0, 256, 128);
    const cols = ["#ff3fa4", "#38e8ff", "#ffe23f", "#7dff5a", "#ff7a2f", "#b06bff"];
    for (let k = 0; k < 5; k++) {
      g.strokeStyle = cols[Math.floor(rnd() * cols.length)]!;
      g.lineWidth = 8 + rnd() * 14;
      g.lineCap = "round";
      g.beginPath();
      let x = rnd() * 60 + k * 40;
      let y = 30 + rnd() * 70;
      g.moveTo(x, y);
      for (let s = 0; s < 4; s++) {
        x += 20 + rnd() * 30;
        y = 20 + rnd() * 90;
        g.quadraticCurveTo(x - 20, rnd() * 128, x, y);
      }
      g.stroke();
    }
    for (let k = 0; k < 3; k++) {
      const x = 40 + rnd() * 180;
      const y = 30 + rnd() * 70;
      const r = 14 + rnd() * 18;
      g.fillStyle = cols[Math.floor(rnd() * cols.length)]!;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = 5;
      g.strokeStyle = "#111";
      g.stroke();
    }
    g.fillStyle = "rgba(255,255,255,0.08)";
    for (let i = 0; i < 40; i++) g.fillRect(rnd() * 256, rnd() * 128, 2, 2);
  }, { emissive: "#ffffff", emissiveIntensity: 0.06 });
}
/** corrugated container steel with rust streaks */
function corrugated(color: string) {
  return canvasMat(`corr${color}`, 128, 128, (g) => {
    g.fillStyle = color;
    g.fillRect(0, 0, 128, 128);
    for (let x = 0; x < 128; x += 8) {
      g.fillStyle = "rgba(0,0,0,0.22)";
      g.fillRect(x, 0, 3, 128);
      g.fillStyle = "rgba(255,255,255,0.12)";
      g.fillRect(x + 4, 0, 2, 128);
    }
    for (let i = 0; i < 10; i++) {
      g.fillStyle = "rgba(120,60,20,0.25)";
      g.fillRect(Math.random() * 128, 0, 2 + Math.random() * 3, 20 + Math.random() * 60);
    }
    g.fillStyle = "rgba(0,0,0,0.3)";
    g.fillRect(0, 0, 128, 6);
    g.fillRect(0, 122, 128, 6);
  }, { metalness: 0.35, roughness: 0.6 });
}
const bark = () =>
  canvasMat("bark", 64, 128, (g) => {
    g.fillStyle = "#6e4e2e";
    g.fillRect(0, 0, 64, 128);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = Math.random() < 0.5 ? "rgba(40,24,10,0.45)" : "rgba(160,120,80,0.25)";
      g.fillRect(Math.random() * 64, Math.random() * 128, 2 + Math.random() * 3, 18 + Math.random() * 40);
    }
    g.fillStyle = "rgba(90,140,60,0.35)";
    for (let i = 0; i < 6; i++) g.fillRect(Math.random() * 64, Math.random() * 128, 10, 8);
  }, { roughness: 1 });
const RELIC_GLOW = "#3fe0c8";

function mulberry(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- geometry helpers ----------
type Parts = THREE.Object3D[];
function box(p: Parts, m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  p.push(mesh);
  return mesh;
}
function cyl(p: Parts, m: THREE.Material, r: number, len: number, x: number, y: number, z: number, axis: "x" | "y" | "z", seg = 12, r2 = r) {
  const g = new THREE.CylinderGeometry(r, r2, len, seg);
  if (axis === "x") g.rotateZ(Math.PI / 2);
  if (axis === "z") g.rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z);
  p.push(mesh);
  return mesh;
}
/** a sign or decal facing the runner (who approaches from -z) */
function face(p: Parts, m: THREE.Material, w: number, h: number, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  mesh.position.set(x, y, z);
  mesh.rotation.y = Math.PI;
  p.push(mesh);
  return mesh;
}
function rock(p: Parts, m: THREE.Material, sx: number, sy: number, sz: number, x: number, z: number, rnd: () => number) {
  const g = new THREE.IcosahedronGeometry(0.5, 1);
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const k = 0.85 + rnd() * 0.3;
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k);
  }
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, m);
  mesh.scale.set(sx, sy, sz);
  mesh.position.set(x, sy * 0.5 - 0.04, z);
  mesh.rotation.y = rnd() * 3;
  p.push(mesh);
  return mesh;
}
const tire = (p: Parts, x: number, y: number, z: number) => {
  const g = new THREE.TorusGeometry(0.3, 0.13, 6, 12);
  g.rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(g, solid("#1d1d20", 0, 0.95));
  mesh.position.set(x, y + 0.13, z);
  p.push(mesh);
};
function tireStack(p: Parts, x: number, z: number, n: number) {
  for (let i = 0; i < n; i++) tire(p, x + (i % 2 ? 0.02 : -0.02), i * 0.26, z);
}

// ---------- Neon City Run ----------
function cityLow(p: Parts, v: number, section: string) {
  if (v === 0) {
    // concrete jersey barrier with a graffiti tag on the face
    const s = new THREE.Shape();
    s.moveTo(-0.38, 0);
    s.lineTo(0.38, 0);
    s.lineTo(0.38, 0.12);
    s.lineTo(0.2, 0.32);
    s.lineTo(0.13, 0.95);
    s.lineTo(-0.13, 0.95);
    s.lineTo(-0.2, 0.32);
    s.lineTo(-0.38, 0.12);
    const g = new THREE.ExtrudeGeometry(s, { depth: W, bevelEnabled: false });
    g.rotateY(Math.PI / 2);
    g.translate(-W / 2, 0, 0);
    p.push(new THREE.Mesh(g, concrete(section === "docks" ? "#b9b4a8" : "#a9a49a")));
    face(p, graffiti(section.length + 1), 1.5, 0.48, 0, 0.55, -0.27);
  } else if (v === 1) {
    // tire barrier: three stacks lashed under a hazard plank
    for (const x of [-0.68, 0, 0.68]) tireStack(p, x, 0, 3);
    box(p, stripes("#ffd21f", "#1a1a1a", true), W, 0.16, 0.2, 0, 0.88, -0.05);
    box(p, solid("#d7262b"), 0.08, 0.3, 0.86, -1.0, 0.62, 0);
  } else {
    // construction barrier: striped boards on A-frame legs with a blinking lamp
    for (const x of [-0.92, 0.92]) {
      box(p, solid("#e8e2d6"), 0.09, 1.0, 0.09, x, 0.48, -0.18, 0.32);
      box(p, solid("#e8e2d6"), 0.09, 1.0, 0.09, x, 0.48, 0.18, -0.32);
    }
    for (const y of [0.2, 0.42, 0.65, 0.88]) box(p, stripes("#ff6a1a", "#fbf6ec", true), W, 0.2, 0.06, 0, y, -0.2);
    box(p, solid("#2a2a2e", 0.3), W - 0.1, 0.5, 0.04, 0, 0.3, -0.16); // backing panel
    for (const x of [-0.92, 0.92]) box(p, solid("#8a7a5a"), 0.4, 0.16, 0.5, x, 0.08, 0); // sandbags
    box(p, glow("#ffb020", 2.2), 0.18, 0.12, 0.14, 0.72, 1.0, -0.2);
  }
}
function cityHigh(p: Parts, v: number, section: string) {
  if (v === 0) {
    // roadwork gantry: hazard posts and a chevron board, warning lamps on top
    for (const x of [-0.97, 0.97]) {
      box(p, stripes("#ffd21f", "#1a1a1a", true), 0.18, 2.95, 0.18, x, 1.47, 0);
      box(p, solid("#2a2a2e", 0.4), 0.5, 0.1, 0.6, x, 0.05, 0);
    }
    box(p, solid("#26262b", 0.5), W, 1.22, 0.14, 0, 1.78, 0.03);
    face(p, chevrons(), W - 0.12, 1.1, 0, 1.78, -0.05);
    box(p, stripes("#ffd21f", "#1a1a1a", true), W, 0.18, 0.2, 0, 2.5, 0);
    for (const x of [-0.6, 0, 0.6]) box(p, glow("#ffb020", 2.4), 0.2, 0.16, 0.16, x, 2.68, 0);
  } else if (v === 1) {
    // scaffolding: steel tubes, a plank deck and a hanging graffiti tarp
    const tube = solid("#8d949e", 0.7, 0.4);
    for (const x of [-0.98, 0.98]) for (const z of [-0.35, 0.35]) cyl(p, tube, 0.05, 2.9, x, 1.45, z, "y", 6);
    for (const y of [1.15, 2.55]) for (const z of [-0.35, 0.35]) cyl(p, tube, 0.05, W, 0, y, z, "x", 6);
    box(p, solid("#a8743a"), W + 0.1, 0.1, 0.85, 0, 2.62, 0);
    box(p, graffiti(7 + section.length), W - 0.1, 1.32, 0.03, 0, 1.87, -0.38);
    box(p, solid("#b07a40"), W - 0.1, 1.32, 0.03, 0, 1.87, 0.38); // boards behind
    for (const z of [-0.2, 0, 0.2]) box(p, solid("#a8743a"), W + 0.1, 0.06, 0.18, 0, 2.72, z);
    box(p, solid("#e8e2d6"), 0.32, 0.36, 0.32, -0.5, 2.85, 0); // paint bucket
    box(p, solid("#3f6bd8"), 0.26, 0.3, 0.26, 0.55, 2.82, 0.1);
  } else {
    // a neon sign hung across the lane on two black poles
    for (const x of [-0.98, 0.98]) cyl(p, solid("#1a1a22", 0.6, 0.4), 0.07, 3.0, x, 1.5, 0, "y", 8);
    box(p, solid("#14121f", 0.3, 0.5), W - 0.1, 1.3, 0.5, 0, 1.85, 0.1);
    box(p, solid("#2b2838", 0.5, 0.4), W, 0.12, 0.6, 0, 2.56, 0.1);
    const pink = glow("#ff3fa4", 2.6);
    const cyan = glow("#38e8ff", 2.6);
    box(p, pink, W - 0.12, 0.06, 0.06, 0, 2.48, -0.1);
    box(p, pink, W - 0.12, 0.06, 0.06, 0, 1.22, -0.1);
    box(p, pink, 0.06, 1.26, 0.06, -(W - 0.18) / 2, 1.85, -0.1);
    box(p, pink, 0.06, 1.26, 0.06, (W - 0.18) / 2, 1.85, -0.1);
    // a lightning bolt and a star: pure shapes, no words
    box(p, cyan, 0.1, 0.62, 0.06, -0.35, 1.95, -0.11, 0, 0, 0.5);
    box(p, cyan, 0.1, 0.62, 0.06, -0.12, 1.72, -0.11, 0, 0, 0.5);
    box(p, cyan, 0.36, 0.08, 0.06, -0.24, 1.84, -0.11);
    for (let k = 0; k < 3; k++) box(p, glow("#ffe23f", 2.6), 0.5, 0.08, 0.06, 0.48, 1.85, -0.11, 0, 0, (k * Math.PI) / 3);
  }
}
const CONTAINER_COLORS = ["#c2412f", "#1f8a8a", "#d9822b", "#2f5fb8", "#6b8a2f"];
function cityWall(p: Parts, v: number, L: number, section: string) {
  if (v === 0 || L > 6) {
    // a shipping container, as long as the block needs to be
    const col = CONTAINER_COLORS[(v + section.length) % CONTAINER_COLORS.length]!;
    const body = new THREE.Mesh(new THREE.BoxGeometry(W - 0.06, 2.95, L), corrugated(col));
    const uv = body.geometry.getAttribute("uv") as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * Math.max(1, L / 2.4));
    body.position.y = 1.475;
    p.push(body);
    const frame = solid("#2b2b2b", 0.6, 0.5);
    for (const x of [-(W - 0.06) / 2, (W - 0.06) / 2]) for (const y of [0.04, 2.91]) box(p, frame, 0.1, 0.1, L + 0.04, x, y, 0);
    // door end facing the runner: locking bars and a tag
    box(p, frame, W - 0.04, 2.95, 0.05, 0, 1.475, -L / 2 - 0.02);
    face(p, corrugated(col), W - 0.2, 2.8, 0, 1.475, -L / 2 - 0.05);
    for (const x of [-0.55, -0.2, 0.2, 0.55]) box(p, solid("#d0d0d0", 0.8, 0.3), 0.04, 2.6, 0.04, x, 1.475, -L / 2 - 0.08);
    face(p, graffiti(3 + (v % 5)), 1.6, 0.8, 0, 0.75, -L / 2 - 0.1);
  } else if (v === 1 && L <= 3) {
    // a wall of stacked tires topped with a warning lamp
    for (const z of L > 2 ? [-0.4, 0.4] : [0]) for (const x of [-0.66, 0, 0.66]) tireStack(p, x, z, 11);
    box(p, stripes("#ffd21f", "#1a1a1a", true), W, 0.2, 0.3, 0, 2.95, -0.1);
    box(p, glow("#ff3a2a", 2.4), 0.24, 0.2, 0.24, 0, 3.15, -0.1);
  } else {
    // a construction hoarding covered in graffiti, on scaffold posts
    const n = Math.max(1, Math.round(L / 2));
    const seg = L / n;
    for (let i = 0; i <= n; i++) for (const x of [-W / 2 + 0.08, W / 2 - 0.08]) box(p, solid("#3a3a40", 0.5), 0.14, 3.2, 0.14, x, 1.6, -L / 2 + i * seg);
    for (let i = 0; i < n; i++) {
      const z = -L / 2 + (i + 0.5) * seg;
      for (const side of [-1, 1]) box(p, graffiti(i + v + section.length), seg - 0.04, 3.0, 0.04, side * (W / 2 - 0.03), 1.55, z, 0, side * Math.PI / 2);
    }
    box(p, solid("#c99a5a"), W, 3.0, 0.06, 0, 1.55, -L / 2);
    face(p, graffiti(11 + v), W - 0.1, 2.8, 0, 1.55, -L / 2 - 0.04);
    box(p, solid("#c99a5a"), W, 3.0, 0.06, 0, 1.55, L / 2);
    box(p, stripes("#ffd21f", "#1a1a1a", true), W + 0.04, 0.2, L + 0.04, 0, 3.12, 0);
    box(p, glow("#ffb020", 2.4), 0.22, 0.18, 0.22, 0, 3.32, -L / 2);
  }
}

// ---------- The Lost Relic ----------
function relicLow(p: Parts, v: number, section: string, rnd: () => number) {
  const stone = carvedStone(section);
  if (v === 0) {
    // a fallen log, mossy and heavy
    cyl(p, bark(), 0.43, W + 0.25, 0, 0.43, 0, "x", 14);
    for (const x of [-(W + 0.25) / 2, (W + 0.25) / 2]) cyl(p, solid("#c9a46a"), 0.4, 0.02, x, 0.43, 0, "x", 14);
    for (let k = 0; k < 3; k++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 7, 5), flat("#5f8a3a"));
      m.scale.set(1.4, 0.45, 1);
      m.position.set(-0.7 + k * 0.7 + rnd() * 0.2, 0.83, -0.05 + rnd() * 0.1);
      p.push(m);
    }
  } else if (v === 1) {
    // rubble: fallen pillar drums and a carved block
    cyl(p, stone, 0.42, 0.78, -0.62, 0.39, 0, "y", 14);
    cyl(p, stone, 0.4, 0.84, 0.66, 0.42, 0.06, "z", 14).rotation.y = 0.25;
    box(p, stone, 0.62, 0.92, 0.7, 0.02, 0.46, -0.05, 0, 0.15);
    box(p, glow(RELIC_GLOW, 1.4), 0.36, 0.06, 0.02, 0.02, 0.62, -0.42); // a glyph still glowing
  } else {
    // a pile of boulders
    const m = flat(section === "falls" ? "#8f9a98" : "#9a8a72");
    rock(p, m, 0.95, 0.92, 0.9, -0.6, 0, rnd);
    rock(p, m, 0.85, 0.82, 0.85, 0.08, 0.1, rnd);
    rock(p, m, 0.8, 0.95, 0.85, 0.66, -0.05, rnd);
  }
}
function relicHigh(p: Parts, v: number, section: string, rnd: () => number) {
  const stone = carvedStone(section);
  if (v === 0) {
    // a carved lintel on broken pillars, its glyphs glowing, vines hanging (never below 1.15 m)
    box(p, stone, 0.5, 2.9, 0.62, -0.92, 1.45, 0);
    box(p, stone, 0.5, 2.75, 0.62, 0.92, 1.37, 0);
    box(p, stone, W + 0.35, 1.0, 0.85, 0, 2.15, 0, 0, 0, 0.03);
    for (const x of [-0.6, -0.2, 0.2, 0.6]) box(p, glow(RELIC_GLOW, 1.8), 0.18, 0.18, 0.02, x, 2.15, -0.44);
    for (let k = 0; k < 6; k++) box(p, flat("#4f7a2e"), 0.05, 0.3 + rnd() * 0.25, 0.05, -0.75 + k * 0.3, 1.45 + rnd() * 0.15, -0.38);
  } else if (v === 1) {
    // a fallen tree caught between two boulders
    const m = flat("#8a7f6a");
    rock(p, m, 0.7, 1.25, 0.9, -0.95, 0, rnd);
    rock(p, m, 0.75, 1.3, 0.9, 0.95, 0.05, rnd);
    cyl(p, bark(), 0.48, W + 0.6, 0, 1.64, 0, "x", 14).rotation.y = 0.08;
    cyl(p, bark(), 0.2, 1.6, 0.2, 2.35, 0.1, "x", 8).rotation.z = Math.PI / 2 - 0.25;
    cyl(p, bark(), 0.32, W + 0.3, 0, 2.45, -0.15, "x", 12).rotation.y = -0.1;
    for (let k = 0; k < 5; k++) box(p, flat("#4f7a2e"), 0.05, 0.25 + rnd() * 0.2, 0.05, -0.7 + k * 0.35, 1.2 + rnd() * 0.1, -0.4);
    const leaves = new THREE.Mesh(new THREE.SphereGeometry(0.45, 7, 5), flat("#4d7a34"));
    leaves.scale.set(1.3, 0.7, 1);
    leaves.position.set(0.7, 2.4, 0.15);
    p.push(leaves);
  } else {
    // a bamboo gate: lashed poles overhead with rope bindings and sharpened tips
    const pole = solid(section === "falls" ? "#9db55a" : "#a7b862");
    for (const x of [-0.98, 0.98]) cyl(p, pole, 0.1, 3.0, x, 1.5, 0, "y", 8);
    for (let y = 1.25, k = 0; y < 2.7; y += 0.2, k++) cyl(p, k % 2 ? pole : solid("#7f9a44"), 0.09, W + 0.15, 0, y, 0, "x", 8);
    for (const x of [-0.7, 0, 0.7]) box(p, solid("#d8c08a"), 0.06, 1.5, 0.22, x, 1.95, 0);
    for (let k = 0; k < 5; k++) cyl(p, pole, 0.06, 0.3, -0.8 + k * 0.4, 1.2, -0.05, "y", 5, 0.01).rotation.x = Math.PI;
  }
}
function relicWall(p: Parts, v: number, L: number, section: string, rnd: () => number) {
  const stone = carvedStone(section);
  if (v === 0 || L > 4) {
    // a collapsed temple wall: courses of carved blocks with glowing glyphs on the end
    const courses = 4;
    const h = 3.1 / courses;
    for (let c = 0; c < courses; c++) {
      const n = Math.max(1, Math.round(L / 1.6));
      const seg = L / n;
      for (let i = 0; i < n; i++) box(p, stone, W - (c === courses - 1 ? 0.25 * rnd() : 0), h - 0.03, seg - 0.04, (rnd() - 0.5) * 0.06, h / 2 + c * h, -L / 2 + (i + 0.5) * seg);
    }
    for (const y of [0.9, 1.9]) for (const x of [-0.5, 0.5]) box(p, glow(RELIC_GLOW, 1.6), 0.22, 0.22, 0.02, x, y, -L / 2 - 0.02);
    for (let k = 0; k < 4; k++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.28, 7, 5), flat("#557f35"));
      m.scale.set(1.5, 0.5, 1.2);
      m.position.set(-0.7 + k * 0.45, 3.12, (rnd() - 0.5) * L * 0.8);
      p.push(m);
    }
  } else if (v === 1) {
    // a boulder blockade
    const m = flat(section === "falls" ? "#7f8a88" : "#8f8270");
    rock(p, m, 2.0, 2.95, 1.7, 0, 0, rnd);
    rock(p, m, 0.9, 1.0, 0.9, -0.75, -0.7, rnd);
    rock(p, m, 0.7, 0.7, 0.7, 0.8, -0.75, rnd);
  } else {
    // stacked pillar drums under a fallen capital, a glowing seal at its heart
    for (let k = 0; k < 3; k++) cyl(p, stone, 0.95 - k * 0.04, 0.9, (rnd() - 0.5) * 0.08, 0.45 + k * 0.92, 0, "y", 16).rotation.y = rnd() * 3;
    box(p, stone, W + 0.1, 0.42, 1.4, 0, 2.98, 0, 0, 0.1, 0.04);
    cyl(p, glow(RELIC_GLOW, 2), 0.3, 0.04, 0, 1.4, -0.95, "z", 16);
  }
}

// ---------- Chinatown ----------
function ctLow(p: Parts, v: number) {
  // a delivery cart loaded with produce crates under a red cloth
  box(p, solid("#7a5030"), W - 0.2, 0.18, 1.2, 0, 0.5, 0);
  for (const x of [-0.8, 0.8]) cyl(p, solid("#3a2a1a"), 0.3, 0.12, x, 0.3, 0.45, "x", 12);
  for (let k = 0; k < 3; k++) box(p, solid(["#ff7a2a", "#7bd34a", "#ffd23f"][(k + v) % 3]!), 0.55, 0.38, 0.8, -0.65 + k * 0.65, 0.8, 0);
  box(p, solid("#c8302a"), W - 0.4, 0.04, 0.5, 0, 1.0, -0.2);
  box(p, solid("#3a2a1a"), 0.08, 0.08, 1.4, 1.05, 0.7, -0.9);
}
function ctHigh(p: Parts, v: number) {
  // a festival arch: red posts, a lacquered beam with gold trim, lanterns hung above the opening
  const red = solid("#b8261e", 0.1, 0.5);
  for (const x of [-0.98, 0.98]) cyl(p, red, 0.13, 2.9, x, 1.45, 0, "y", 10);
  box(p, red, W + 0.2, 1.3, 0.35, 0, 1.95, 0);
  box(p, solid("#d4a017", 0.6, 0.4), W + 0.3, 0.12, 0.4, 0, 2.62, 0);
  box(p, solid("#d4a017", 0.6, 0.4), W + 0.3, 0.12, 0.4, 0, 1.3, 0);
  box(p, solid("#2a6a4a"), W + 0.6, 0.3, 0.7, 0, 2.85, 0);
  for (const x of [-0.5, 0.5]) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), glow("#ff3b2a", 1.4));
    l.scale.y = 1.25;
    l.position.set(x, 1.95, -0.3);
    p.push(l);
  }
  void v;
}
function ctWall(p: Parts, v: number) {
  // a market stall pushed out onto the line: counter, goods, poles and a striped awning
  box(p, solid("#6a4a2a"), W - 0.1, 1.1, 1.4, 0, 0.55, 0);
  for (let k = 0; k < 6; k++) box(p, solid(["#ff7a2a", "#7bd34a", "#ffd23f", "#e84a3a", "#5ac8ff", "#ffffff"][(k + v) % 6]!), 0.5, 0.35, 0.45, -0.75 + (k % 3) * 0.75, 1.28, -0.35 + Math.floor(k / 3) * 0.6);
  for (const x of [-0.95, 0.95]) for (const z of [-0.6, 0.6]) box(p, solid("#3a2a1a"), 0.08, 2.9, 0.08, x, 1.45, z);
  box(p, stripes(v ? "#e8402a" : "#2a8a5a", "#fbf3e0", false), W + 0.3, 0.1, 1.9, 0, 2.95, 0);
  box(p, solid("#c8302a"), 1.4, 0.5, 0.05, 0, 2.4, -0.72);
}

// ---------- the Freight Yards ----------
function ydLow(p: Parts, v: number) {
  if (v === 1) {
    // a bundle of steel pipes strapped on timbers
    for (const x of [-0.8, 0.8]) box(p, solid("#7a5a3a"), 0.2, 0.2, 1.2, x, 0.1, 0);
    for (let row = 0; row < 3; row++) for (let k = 0; k < 4 - row; k++) cyl(p, solid("#7a8088", 0.7, 0.35), 0.16, W + 0.1, 0, 0.36 + row * 0.27, -0.45 + k * 0.32 + row * 0.16, "x", 10);
    box(p, solid("#e8b020"), 0.08, 0.95, 1.1, 0.4, 0.5, 0);
  } else {
    // pallets of shrink-wrapped boxes
    for (const x of [-0.55, 0.55]) {
      box(p, solid("#9a7a4a"), 1.0, 0.14, 1.0, x, 0.07, 0);
      box(p, solid(v ? "#c8b48a" : "#b0b8c0", 0, 0.5), 0.92, 0.78, 0.92, x, 0.55, 0);
    }
    box(p, glow("#ff6a1a", 1.2), 0.3, 0.1, 0.02, 0.55, 0.7, -0.47);
  }
}
function ydHigh(p: Parts) {
  // an overhead pipe rack: steel posts with a bundle of pipes across the lane
  const st = solid("#3a3d44", 0.6, 0.4);
  for (const x of [-0.98, 0.98]) box(p, st, 0.2, 3.0, 0.2, x, 1.5, 0);
  box(p, st, W + 0.1, 0.18, 0.5, 0, 1.25, 0);
  for (let k = 0; k < 4; k++) cyl(p, solid(["#b0b8c0", "#c2412f", "#e8b020", "#7a8088"][k]!, 0.6, 0.4), 0.2, W + 0.4, 0, 1.6 + k * 0.32, (k % 2) * 0.1, "x", 10);
  box(p, stripes("#ffd21f", "#1a1a1a", true), W, 0.16, 0.06, 0, 1.25, -0.28);
}

const cache = new Map<string, THREE.Group>();
function cached(key: string, build: (parts: Parts) => void, stretch?: (y: number) => number): THREE.Group {
  let proto = cache.get(key);
  if (!proto) {
    const parts: Parts = [];
    build(parts);
    const g = new THREE.Group();
    for (const o of parts) g.add(o);
    proto = new THREE.Group();
    for (const m of bake([g])) {
      if (stretch) {
        // make it taller after baking: every vertex height goes through the stretch
        const pos = m.geometry.getAttribute("position") as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) pos.setY(i, stretch(pos.getY(i)));
        pos.needsUpdate = true;
        m.geometry.computeBoundingBox();
        m.geometry.computeBoundingSphere();
      }
      proto.add(m);
    }
    cache.set(key, proto);
  }
  return proto.clone(true);
}
/** jumps ×1.25, slides keep their opening and grow upward ×1.55 above it, blocks ×1.35 */
const STRETCH = {
  low: (y: number) => y * 1.25,
  high: (y: number) => (y <= 1.05 ? y : 1.05 + (y - 1.05) * 1.55),
  wall: (y: number) => y * 1.35,
};

/** A lane-wide obstacle for the area; `variant` picks among that area's designs. */
export function buildBarricade(section: string, kind: "low" | "high" | "wall", len = 0, variant = 0): THREE.Group {
  const L = kind === "wall" ? Math.max(1.6, Math.round((len || 1.6) * 2) / 2) : 0;
  const v = ((variant % 3) + 3) % 3;
  const key = `${section}:${kind}:${v}:${L}`;
  return cached(key, (parts) => {
    const rnd = mulberry(key.length * 131 + v * 17 + Math.round(L * 10));
    if (section === "chinatown") {
      if (kind === "low") ctLow(parts, v);
      else if (kind === "high") ctHigh(parts, v);
      else if (L > 2.5) cityWall(parts, 2, L, section); // long blocks: a hoarding along the market
      else ctWall(parts, v);
    } else if (section === "yards") {
      if (kind === "low") ydLow(parts, v);
      else if (kind === "high") ydHigh(parts);
      else cityWall(parts, v === 1 && L <= 3 ? 1 : 0, L, section); // containers and tire walls
    } else if (CITY.has(section)) {
      if (kind === "low") cityLow(parts, v, section);
      else if (kind === "high") cityHigh(parts, v, section);
      else cityWall(parts, v, L, section);
    } else if (kind === "low") relicLow(parts, v, section, rnd);
    else if (kind === "high") relicHigh(parts, v, section, rnd);
    else relicWall(parts, v, L, section, rnd);
  }, STRETCH[kind]);
}

/**
 * Small debris you can trip over (kind "minor", up to ~0.5 m): traffic cones, a trash bag and a
 * toppled sign in the city; rocks, a bush or a small stump in the ruins. Jump it or change lanes.
 */
export function buildDebris(section: string, variant: number): THREE.Group {
  const v = ((variant % 3) + 3) % 3;
  const city = CITY.has(section);
  return cached(`minor:${city ? "city" : section}:${v}`, (p) => {
    const rnd = mulberry(v * 71 + section.length);
    if (city) {
      if (v === 0) {
        for (const x of [-0.45, 0.35]) {
          cyl(p, solid("#ff6a1a"), 0.03, 0.55, x, 0.3, 0, "y", 12, 0.2);
          cyl(p, solid("#f7f3ea"), 0.1, 0.1, x, 0.33, 0, "y", 12, 0.13);
          box(p, solid("#1a1a1a"), 0.46, 0.04, 0.46, x, 0.02, 0);
        }
      } else if (v === 1) {
        const bag = new THREE.Mesh(new THREE.SphereGeometry(0.36, 8, 6), solid("#1f2226", 0.1, 0.35));
        bag.scale.set(1.1, 0.8, 1);
        bag.position.set(-0.15, 0.28, 0);
        p.push(bag);
        box(p, solid("#8a6a44"), 0.5, 0.36, 0.42, 0.42, 0.18, 0.05, 0, 0.4);
      } else {
        box(p, stripes("#ff6a1a", "#fbf6ec", true), 1.3, 0.05, 0.36, 0, 0.32, 0, 0.25);
        box(p, solid("#e8e2d6"), 0.06, 0.4, 0.06, -0.55, 0.16, 0.1);
        box(p, solid("#e8e2d6"), 0.06, 0.4, 0.06, 0.55, 0.16, 0.1);
        box(p, glow("#ffb020", 2), 0.14, 0.1, 0.12, 0.45, 0.42, -0.05);
      }
    } else if (v === 0) {
      const m = flat(section === "falls" ? "#8f9a98" : "#9a8a72");
      rock(p, m, 0.55, 0.42, 0.5, -0.3, 0, rnd);
      rock(p, m, 0.42, 0.34, 0.4, 0.28, 0.1, rnd);
    } else if (v === 1) {
      for (let k = 0; k < 4; k++) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.28, 7, 5), flat(k % 2 ? "#4d7a34" : "#5f8f3c"));
        m.position.set(-0.3 + k * 0.2, 0.24 + (k % 2) * 0.08, (rnd() - 0.5) * 0.2);
        p.push(m);
      }
    } else {
      cyl(p, bark(), 0.32, 0.45, 0, 0.22, 0, "y", 10, 0.36);
      cyl(p, solid("#c9a46a"), 0.3, 0.02, 0, 0.45, 0, "y", 10);
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 4), flat("#c8452f"));
      m.scale.y = 0.6;
      m.position.set(0.3, 0.1, -0.2);
      p.push(m);
    }
  });
}

/**
 * A ramp car: a flatbed whose steel deck rises from the track to roof height (it tops out 82% along,
 * matching the simulation's ramp), with chevron edges, guard rails, bogies and wheels.
 */
export function buildRamp(section: string, len: number): THREE.Group {
  return cached(`ramp:${CITY.has(section) ? "city" : section}:${Math.round(len)}`, (p) => {
    const top = 3.2;
    const s = new THREE.Shape();
    s.moveTo(-len / 2, 0.35);
    s.lineTo(len / 2, 0.35);
    s.lineTo(len / 2, top);
    s.lineTo(-len / 2 + len * 0.82, top);
    s.lineTo(-len / 2, 0.35);
    const g = new THREE.ExtrudeGeometry(s, { depth: W - 0.1, bevelEnabled: false });
    g.rotateY(-Math.PI / 2);
    g.translate((W - 0.1) / 2, 0, 0);
    p.push(new THREE.Mesh(g, solid("#7b8594", 0.6, 0.45)));
    // deck surface stripes and chevrons up the slope
    const slope = Math.atan2(top - 0.35, len * 0.82);
    const deckLen = Math.hypot(len * 0.82, top - 0.35);
    const deck = box(p, stripes("#ffd21f", "#1a1a1a", true), W - 0.2, 0.03, deckLen, 0, (top + 0.35) / 2 + 0.02, -len / 2 + (len * 0.82) / 2, -slope);
    void deck;
    for (const x of [-(W - 0.1) / 2, (W - 0.1) / 2]) {
      const rail = box(p, solid("#ffd21f", 0.3, 0.5), 0.08, 0.08, deckLen, x, (top + 0.35) / 2 + 0.45, -len / 2 + (len * 0.82) / 2, -slope);
      void rail;
    }
    // chassis, bogies and wheels
    box(p, solid("#2b2b30", 0.5, 0.5), W - 0.3, 0.3, len, 0, 0.3, 0);
    for (const z of [-len / 2 + 2, len / 2 - 2]) for (const x of [-0.8, 0.8]) cyl(p, solid("#1a1a1e", 0.7, 0.4), 0.32, 0.18, x, 0.32, z, "x", 14);
  });
}

/**
 * Equipment on train roofs (positioned at roof height by the view):
 * - low: a ventilation unit with spinning fan housings and a grille (jump it),
 * - high: a signal gantry hung from above across the lane, its lamps lit (slide under it),
 * - wall: an electrical housing with a warning sign (step across to the next roof).
 */
export function buildRoofEquipment(kind: "low" | "high" | "wall", id: number): THREE.Group {
  const v = id % 2;
  return cached(`roof:${kind}:${v}`, (p) => {
    if (kind === "low") {
      box(p, solid("#8a929c", 0.5, 0.5), 1.9, 0.75, 1.1, 0, 0.375, 0);
      for (let x = -0.8; x <= 0.8; x += 0.16) box(p, solid("#3a3f46", 0.4), 0.05, 0.5, 0.02, x, 0.38, -0.56);
      for (const x of v ? [-0.5, 0.5] : [-0.6, 0, 0.6]) {
        cyl(p, solid("#5a626c", 0.5, 0.5), 0.26, 0.35, x, 0.92, 0, "y", 16);
        cyl(p, solid("#1a1a1e"), 0.22, 0.02, x, 1.1, 0, "y", 16);
      }
      box(p, glow("#ff6a1a", 1.6), 0.12, 0.08, 0.12, 0.85, 0.82, -0.5);
    } else if (kind === "high") {
      // hung from a truss above: nothing stands between the lanes
      box(p, solid("#2b2f38", 0.6, 0.4), W + 0.1, 0.3, 0.4, 0, 4.4, 0);
      for (const x of [-0.7, 0.7]) box(p, solid("#2b2f38", 0.6, 0.4), 0.12, 1.6, 0.12, x, 3.55, 0);
      box(p, stripes("#ffd21f", "#1a1a1a", true), W, 1.35, 0.32, 0, 2.0, 0);
      for (const x of [-0.55, 0, 0.55]) {
        box(p, solid("#111"), 0.34, 0.34, 0.1, x, 1.85, -0.2);
        box(p, glow(x === 0 ? "#3bff7a" : "#ff3b30", 2.8), 0.2, 0.2, 0.04, x, 1.85, -0.26);
      }
    } else {
      box(p, solid(v ? "#5b6b5e" : "#5e6470", 0.3, 0.6), W - 0.2, 2.6, 1.6, 0, 1.3, 0);
      box(p, solid("#2b2f38", 0.5, 0.5), W - 0.1, 0.12, 1.7, 0, 2.66, 0);
      for (let y = 0.5; y < 2.3; y += 0.3) box(p, solid("#3a3f46"), 1.2, 0.05, 0.02, -0.2, y, -0.81);
      // a yellow warning triangle
      const tri = new THREE.Shape();
      tri.moveTo(-0.35, -0.3);
      tri.lineTo(0.35, -0.3);
      tri.lineTo(0, 0.32);
      const tg = new THREE.ShapeGeometry(tri);
      const tm = new THREE.Mesh(tg, glow("#ffd21f", 0.4));
      tm.position.set(0.55, 1.6, -0.82);
      tm.rotation.y = Math.PI;
      p.push(tm);
      cyl(p, solid("#1a1a1e"), 0.06, 1.6, -0.9, 2.2, 0, "z", 6);
    }
  });
}
