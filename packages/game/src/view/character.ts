import * as THREE from "three";
import type { Accessory, Cosmetics } from "./game-view";

const std = (color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, flatShading: true, ...extra });
const hex = (c: string | undefined, fallback: string) => new THREE.Color(c ?? fallback).getHex();

/** The original courier figure, built from primitives, dressed with the given cosmetics. */
export interface Limbs {
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
}

/** A limb that rotates around its top end (shoulder or hip). */
function limb(color: number, length: number, width: number, x: number, y: number): THREE.Object3D {
  const pivot = new THREE.Group();
  const m = new THREE.Mesh(new THREE.BoxGeometry(width, length, width), std(color));
  m.position.y = -length / 2;
  pivot.add(m);
  pivot.position.set(x, y, 0);
  return pivot;
}

/** Running pose: arms and legs swing opposite each other; tucked in the air; stretched in a slide. */
export function poseLimbs(l: Limbs, t: number, mode: "run" | "jump" | "slide" | "idle") {
  const s = mode === "run" ? Math.sin(t * 14) * 0.9 : mode === "idle" ? Math.sin(t * 2) * 0.12 : 0;
  l.legL.rotation.x = mode === "jump" ? -0.9 : mode === "slide" ? -1.3 : s;
  l.legR.rotation.x = mode === "jump" ? 0.4 : mode === "slide" ? -1.3 : -s;
  l.armL.rotation.x = mode === "jump" ? -2.4 : mode === "slide" ? 0.8 : -s * 0.8;
  l.armR.rotation.x = mode === "jump" ? -2.4 : mode === "slide" ? 0.8 : s * 0.8;
}

export function buildCharacter(c: Pick<Cosmetics, "body" | "accent" | "skin" | "accessory">): { group: THREE.Group; body: THREE.Mesh; limbs: Limbs } {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 0.8, 4, 8), std(hex(c.body, "#2BB3A3")));
  body.position.y = 0.95;
  const accent = hex(c.accent, "#E5675A");
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), std(hex(c.skin, "#F2C9A0")));
  head.position.y = 1.65;
  const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.25), std(0xe0a93b));
  satchel.position.set(0.25, 0.95, -0.3);
  const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.7), std(accent));
  scarf.position.set(-0.1, 1.42, -0.4);
  const bodyColor = hex(c.body, "#2BB3A3");
  const limbs: Limbs = {
    armL: limb(bodyColor, 0.55, 0.14, -0.42, 1.3),
    armR: limb(bodyColor, 0.55, 0.14, 0.42, 1.3),
    legL: limb(0x252b48, 0.6, 0.17, -0.16, 0.6),
    legR: limb(0x252b48, 0.6, 0.17, 0.16, 0.6),
  };
  body.scale.set(1, 0.85, 1);
  body.position.y = 1.0;
  group.add(body, head, satchel, scarf, limbs.armL, limbs.armR, limbs.legL, limbs.legR, ...accessoryMeshes(c.accessory ?? "none", accent));
  return { group, body, limbs };
}

export function buildBoard(color: string): THREE.Group {
  const g = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 1.7), std(hex(color, "#FBF7EF"), { metalness: 0.3, roughness: 0.4 }));
  const glow = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.03, 1.76), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }));
  glow.position.y = -0.05;
  g.add(deck, glow);
  return g;
}

function accessoryMeshes(kind: Accessory, color: number): THREE.Object3D[] {
  switch (kind) {
    case "cap": {
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), std(color));
      crown.position.y = 1.72;
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.3), std(color));
      brim.position.set(0, 1.74, 0.3);
      return [crown, brim];
    }
    case "headphones": {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 6, 16, Math.PI), std(0x14182b));
      band.position.y = 1.68;
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 10), std(color));
      l.rotation.z = Math.PI / 2;
      l.position.set(-0.3, 1.65, 0);
      const r = l.clone();
      r.position.x = 0.3;
      return [band, l, r];
    }
    case "glasses": {
      const g = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.04), std(0x14182b));
      g.position.set(0, 1.68, 0.27);
      return [g];
    }
    case "hood": {
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.6), std(color));
      h.position.set(0, 1.66, -0.04);
      return [h];
    }
    case "crown": {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.16, 6, 1, true), std(0xe0a93b, { metalness: 0.8, roughness: 0.25, side: THREE.DoubleSide }));
      c.position.y = 1.95;
      return [c];
    }
    default:
      return [];
  }
}

/** Small turntable preview for the shop. Returns a dispose function. */
export function mountPreview(canvas: HTMLCanvasElement, look: Pick<Cosmetics, "body" | "accent" | "skin" | "accessory"> & { board?: string | null }): () => void {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x30365e, 1.8));
  const sun = new THREE.DirectionalLight(0xffe2b0, 1.4);
  sun.position.set(2, 4, 3);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
  camera.position.set(0, 1.4, 4.4);
  camera.lookAt(0, 1, 0);
  const holder = new THREE.Group();
  const built = buildCharacter(look);
  holder.add(built.group);
  if (look.board) {
    const b = buildBoard(look.board);
    b.position.y = 0.04;
    holder.add(b);
    holder.children[0]!.position.y = 0.12;
  }
  scene.add(holder);
  let raf = 0;
  const loop = (t: number) => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.floor(w * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    }
    holder.rotation.y = t / 1400;
    poseLimbs(built.limbs, t / 1000, "idle");
    renderer.render(scene, camera);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return () => {
    cancelAnimationFrame(raf);
    renderer.dispose();
  };
}
