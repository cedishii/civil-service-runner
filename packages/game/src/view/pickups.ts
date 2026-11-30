import * as THREE from "three";

/**
 * Power-up pickups, each a readable icon you can tell apart at a glance and at a distance:
 * a red horseshoe magnet, a teal shield with a gold rim, a gold ×2 coin and a red heart. Each floats
 * in a soft bubble over a glow on the ground with a beam of light, so it pops out of busy scenery.
 * Built from primitives (no assets); shared geometry and materials, so a pickup is a few draw calls.
 */
export type PowerKind = "magnet" | "shield" | "double" | "heart";

export const POWER_COLOR: Record<PowerKind, number> = { magnet: 0xff5a4e, shield: 0x2fd6c0, double: 0xffc93a, heart: 0xff4f7a };

const std = (color: number, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.15, ...o });
const RED = std(0xe8352b, { emissive: 0x5a0d08, emissiveIntensity: 0.6 });
const SILVER = std(0xe9eef5, { metalness: 0.85, roughness: 0.18 });
const TEAL = std(0x22c7b2, { emissive: 0x0b4c44, emissiveIntensity: 0.7 });
const GOLD = std(0xffc93a, { metalness: 0.75, roughness: 0.25, emissive: 0x8a5200, emissiveIntensity: 0.45 });
const WHITE = std(0xffffff, { emissive: 0x666666, emissiveIntensity: 0.5 });
const HEART = std(0xff3d6e, { emissive: 0x70102c, emissiveIntensity: 0.7, roughness: 0.22 });

function shapeGeo(shape: THREE.Shape, depth: number, bevel = 0.05) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 14 });
  g.center();
  return g;
}

function heartShape(s: number) {
  const h = new THREE.Shape();
  h.moveTo(0, -0.9 * s);
  h.bezierCurveTo(-0.15 * s, -0.7 * s, -1.0 * s, -0.25 * s, -1.0 * s, 0.25 * s);
  h.bezierCurveTo(-1.0 * s, 0.75 * s, -0.4 * s, 0.95 * s, 0, 0.5 * s);
  h.bezierCurveTo(0.4 * s, 0.95 * s, 1.0 * s, 0.75 * s, 1.0 * s, 0.25 * s);
  h.bezierCurveTo(1.0 * s, -0.25 * s, 0.15 * s, -0.7 * s, 0, -0.9 * s);
  return h;
}
function shieldShape(s: number) {
  const p = new THREE.Shape();
  p.moveTo(0, 0.9 * s);
  p.quadraticCurveTo(0.45 * s, 0.98 * s, 0.8 * s, 0.75 * s);
  p.quadraticCurveTo(0.82 * s, -0.2 * s, 0, -0.95 * s);
  p.quadraticCurveTo(-0.82 * s, -0.2 * s, -0.8 * s, 0.75 * s);
  p.quadraticCurveTo(-0.45 * s, 0.98 * s, 0, 0.9 * s);
  return p;
}
function starShape(r: number) {
  const p = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    if (i === 0) p.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else p.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  p.closePath();
  return p;
}

let shared: Record<string, THREE.BufferGeometry> | null = null;
function geos() {
  if (shared) return shared;
  shared = {
    // magnet: a horseshoe (half torus) with straight arms and silver pole tips
    arc: new THREE.TorusGeometry(0.34, 0.13, 12, 28, Math.PI),
    arm: new THREE.CylinderGeometry(0.13, 0.13, 0.32, 14),
    tip: new THREE.CylinderGeometry(0.135, 0.135, 0.16, 14),
    shieldRim: shapeGeo(shieldShape(0.62), 0.1, 0.04),
    shield: shapeGeo(shieldShape(0.52), 0.16, 0.04),
    star: shapeGeo(starShape(0.22), 0.06, 0.02),
    coin: new THREE.CylinderGeometry(0.5, 0.5, 0.14, 32),
    heart: shapeGeo(heartShape(0.5), 0.26, 0.08),
    bubble: new THREE.SphereGeometry(0.82, 24, 16),
    disc: new THREE.CircleGeometry(1, 32),
    beam: new THREE.CylinderGeometry(0.32, 0.5, 2.6, 20, 1, true),
    spark: new THREE.OctahedronGeometry(0.07),
  };
  return shared;
}

function glowTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,0.9)");
  grad.addColorStop(0.5, "rgba(255,255,255,0.35)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
function beamTexture(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, "rgba(255,255,255,0)");
  grad.addColorStop(1, "rgba(255,255,255,0.75)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 64);
  return new THREE.CanvasTexture(c);
}
let glowTex: THREE.Texture | null = null;
let beamTex: THREE.Texture | null = null;
const fx = new Map<string, THREE.Material>();
function fxMat(kind: PowerKind, what: "bubble" | "disc" | "beam" | "spark"): THREE.Material {
  const key = `${kind}:${what}`;
  let m = fx.get(key);
  if (!m) {
    const color = POWER_COLOR[kind];
    glowTex ??= glowTexture();
    beamTex ??= beamTexture();
    if (what === "bubble") m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.25, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, depthWrite: false });
    else if (what === "disc") m = new THREE.MeshBasicMaterial({ color, map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    else if (what === "beam") m = new THREE.MeshBasicMaterial({ color, alphaMap: beamTex, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
    else m = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
    fx.set(key, m);
  }
  return m;
}

let doubleFace: THREE.MeshStandardMaterial | null = null;
function doubleFaceMat() {
  if (doubleFace) return doubleFace;
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(128, 110, 20, 128, 128, 128);
  grad.addColorStop(0, "#ffe680");
  grad.addColorStop(1, "#f0a91c");
  g.fillStyle = grad;
  g.beginPath();
  g.arc(128, 128, 128, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "#b97400";
  g.lineWidth = 12;
  g.beginPath();
  g.arc(128, 128, 108, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = "#8a4b00";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "900 120px Fredoka, Inter, system-ui, sans-serif";
  g.fillText("×2", 128, 136);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  doubleFace = new THREE.MeshStandardMaterial({ map: t, metalness: 0.55, roughness: 0.3, emissive: 0x6a3a00, emissiveIntensity: 0.35 });
  return doubleFace;
}

function icon(kind: PowerKind): THREE.Group {
  const G = geos();
  const g = new THREE.Group();
  if (kind === "magnet") {
    const arc = new THREE.Mesh(G.arc, RED);
    arc.position.y = 0.12;
    g.add(arc);
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(G.arm, RED);
      arm.position.set(side * 0.34, -0.04, 0);
      g.add(arm);
      const tip = new THREE.Mesh(G.tip, SILVER);
      tip.position.set(side * 0.34, -0.27, 0);
      g.add(tip);
    }
  } else if (kind === "shield") {
    g.add(new THREE.Mesh(G.shieldRim, GOLD));
    const face = new THREE.Mesh(G.shield, TEAL);
    face.position.z = 0.04;
    g.add(face);
    const star = new THREE.Mesh(G.star, WHITE);
    star.position.set(0, 0.04, 0.16);
    g.add(star);
  } else if (kind === "double") {
    const coin = new THREE.Mesh(G.coin, [GOLD, doubleFaceMat(), doubleFaceMat()]);
    coin.rotation.x = Math.PI / 2;
    g.add(coin);
    const behind = new THREE.Mesh(G.coin, GOLD);
    behind.rotation.x = Math.PI / 2;
    behind.position.set(0.22, 0.16, -0.16);
    behind.scale.setScalar(0.8);
    g.add(behind);
  } else {
    g.add(new THREE.Mesh(G.heart, HEART));
  }
  g.traverse((o) => ((o as THREE.Mesh).isMesh ? (o.castShadow = true) : null));
  return g;
}

/** a floating power-up: icon in a bubble, a ground glow, a light beam and orbiting sparkles */
export function buildPickup(kind: PowerKind): THREE.Group {
  const G = geos();
  const root = new THREE.Group();
  const float = new THREE.Group();
  float.name = "float";
  const ic = icon(kind);
  ic.name = "icon";
  ic.scale.setScalar(1.15);
  float.add(ic);
  const bubble = new THREE.Mesh(G.bubble, fxMat(kind, "bubble"));
  bubble.name = "bubble";
  float.add(bubble);
  const sparks = new THREE.Group();
  sparks.name = "sparks";
  for (let i = 0; i < 3; i++) {
    const sp = new THREE.Mesh(G.spark, fxMat(kind, "spark"));
    const a = (i / 3) * Math.PI * 2;
    sp.position.set(Math.cos(a) * 1.0, Math.sin(a * 2) * 0.25, Math.sin(a) * 1.0);
    sparks.add(sp);
  }
  float.add(sparks);
  root.add(float);
  const disc = new THREE.Mesh(G.disc, fxMat(kind, "disc"));
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.03;
  disc.scale.setScalar(1.4);
  root.add(disc);
  const beam = new THREE.Mesh(G.beam, fxMat(kind, "beam"));
  beam.position.y = 1.3;
  root.add(beam);
  root.userData.power = kind;
  return root;
}

/** per-frame motion: bob, spin, sparkles orbit, the bubble breathes */
export function animatePickup(root: THREE.Object3D, t: number, seed: number) {
  const float = root.getObjectByName("float");
  if (!float) return;
  float.position.y = 1.15 + Math.sin(t * 3 + seed) * 0.16;
  const ic = float.getObjectByName("icon");
  if (ic) ic.rotation.y = t * 2.2 + seed;
  const sparks = float.getObjectByName("sparks");
  if (sparks) sparks.rotation.y = -t * 3;
  const bubble = float.getObjectByName("bubble");
  if (bubble) bubble.scale.setScalar(1 + Math.sin(t * 5 + seed) * 0.04);
}

// ---------- effects on the runner while a power-up is active ----------

/** the shield bubble, the magnet's field ring and the ×2 glow around the runner */
export class PowerAura {
  readonly group = new THREE.Group();
  private shield: THREE.Mesh;
  private ring: THREE.Mesh;
  private ring2: THREE.Mesh;
  private gold: THREE.Mesh;
  private dash: THREE.Mesh;
  constructor() {
    glowTex ??= glowTexture();
    // the shield: a bright hex-patterned bubble (additive, so it reads on light and dark ground alike)
    this.shield = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.35, 2),
      new THREE.MeshBasicMaterial({ color: 0x3ff0da, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
    );
    const hex = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(1.37, 1)), new THREE.LineBasicMaterial({ color: 0x9ffff0, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.shield.add(hex);
    this.shield.position.y = 1.15;
    this.shield.scale.set(1, 1.18, 1);
    const ringMat = (c: number) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.04, 6, 40, Math.PI * 1.2), ringMat(0xff5a4e));
    this.ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.04, 6, 40, Math.PI * 0.8), ringMat(0x6aa8ff));
    for (const r of [this.ring, this.ring2]) {
      r.rotation.x = -Math.PI / 2;
      r.position.y = 0.15;
    }
    this.gold = new THREE.Mesh(new THREE.CircleGeometry(1.3, 28), new THREE.MeshBasicMaterial({ color: 0xffc93a, map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.gold.rotation.x = -Math.PI / 2;
    this.gold.position.y = 0.05;
    // the dash: a stretched glow trailing behind the runner
    // (normal blending: additive cyan vanished on the pale track)
    this.dash = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 7), new THREE.MeshBasicMaterial({ color: 0x19c8f0, alphaMap: dashAlpha(), transparent: true, opacity: 0.85, depthWrite: false, fog: false }));
    this.dash.rotation.x = -Math.PI / 2;
    this.dash.position.set(0, 0.08, -3.4);
    this.group.add(this.shield, this.ring, this.ring2, this.gold, this.dash);
  }
  update(t: number, s: { shield: boolean; magnet: boolean; double: boolean; boost: number }) {
    this.shield.visible = s.shield;
    if (s.shield) {
      (this.shield.material as THREE.MeshBasicMaterial).opacity = 0.16 + Math.sin(t * 4) * 0.06;
      this.shield.rotation.y = t * 0.8;
    }
    this.ring.visible = this.ring2.visible = s.magnet;
    this.ring.rotation.z = t * 4;
    this.ring2.rotation.z = -t * 3 + 1;
    this.gold.visible = s.double;
    if (s.double) this.gold.scale.setScalar(1 + Math.sin(t * 6) * 0.08);
    this.dash.visible = s.boost > 0;
    if (s.boost > 0) {
      (this.dash.material as THREE.MeshBasicMaterial).opacity = Math.min(1, s.boost / 0.4) * 0.9;
      this.dash.scale.y = 0.8 + Math.sin(t * 30) * 0.1;
    }
  }
}

/** a streak fading out behind the runner */
function dashAlpha(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 32;
  c.height = 128;
  const g = c.getContext("2d")!;
  const v = g.createLinearGradient(0, 0, 0, 128);
  // bright at the runner (the plane's near end is the canvas bottom), fading out behind
  v.addColorStop(0, "#000");
  v.addColorStop(1, "#fff");
  g.fillStyle = v;
  g.fillRect(0, 0, 32, 128);
  // soft edges across
  const h = g.createLinearGradient(0, 0, 32, 0);
  h.addColorStop(0, "rgba(0,0,0,1)");
  h.addColorStop(0.3, "rgba(0,0,0,0)");
  h.addColorStop(0.7, "rgba(0,0,0,0)");
  h.addColorStop(1, "rgba(0,0,0,1)");
  g.fillStyle = h;
  g.fillRect(0, 0, 32, 128);
  return new THREE.CanvasTexture(c);
}

// ---------- "+N" coin numbers ----------

const numberTex = new Map<string, THREE.Texture>();
function numberTexture(text: string, color: string): THREE.Texture {
  const key = text + color;
  let t = numberTex.get(key);
  if (!t) {
    const c = document.createElement("canvas");
    c.width = 160;
    c.height = 80;
    const g = c.getContext("2d")!;
    g.font = "900 60px Fredoka, Inter, system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineWidth = 10;
    g.strokeStyle = "rgba(30,24,60,0.85)";
    g.strokeText(text, 80, 42);
    g.fillStyle = color;
    g.fillText(text, 80, 42);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    numberTex.set(key, t);
  }
  return t;
}

/** floating "+N" numbers over collected coins (pooled sprites) */
export class CoinNumbers {
  readonly group = new THREE.Group();
  private pool: { s: THREE.Sprite; life: number }[] = [];
  private next = 0;
  constructor(size = 10) {
    for (let i = 0; i < size; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, fog: false }));
      s.scale.set(1.1, 0.55, 1);
      s.visible = false;
      s.renderOrder = 10;
      this.group.add(s);
      this.pool.push({ s, life: 0 });
    }
  }
  pop(at: THREE.Vector3, amount: number, multiplier: number) {
    const p = this.pool[this.next++ % this.pool.length]!;
    const color = multiplier >= 4 ? "#ff8ad8" : multiplier >= 2 ? "#7ef0ff" : "#ffe27a";
    (p.s.material as THREE.SpriteMaterial).map = numberTexture(`+${amount}`, color);
    (p.s.material as THREE.SpriteMaterial).needsUpdate = true;
    p.s.position.copy(at);
    p.s.visible = true;
    p.life = 0.7;
  }
  update(dt: number, follow: THREE.Vector3) {
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      // drift up and keep pace with the runner
      p.s.position.y += dt * 1.8;
      p.s.position.z = THREE.MathUtils.lerp(p.s.position.z, follow.z + 1.2, 0.25);
      (p.s.material as THREE.SpriteMaterial).opacity = Math.min(1, p.life / 0.3);
      if (p.life <= 0) p.s.visible = false;
    }
  }
}
