import * as THREE from "three";
import { proportionsFor } from "./assets";
import { humanoidPose, isHumanoid, prepareHumanoid } from "./humanoid";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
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
  // a shaped glider deck: rounded outline, bevelled edges, a contrasting stripe and a glowing underside
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  const w = 0.42, l = 0.85, r = 0.38;
  shape.moveTo(-w, -l + r);
  shape.quadraticCurveTo(-w, -l, -w + r * 0.9, -l);
  shape.lineTo(w - r * 0.9, -l);
  shape.quadraticCurveTo(w, -l, w, -l + r);
  shape.lineTo(w, l - r);
  shape.quadraticCurveTo(w, l, w - r * 0.9, l);
  shape.lineTo(-w + r * 0.9, l);
  shape.quadraticCurveTo(-w, l, -w, l - r);
  shape.closePath();
  const deckGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.03, bevelSegments: 3, curveSegments: 12 });
  deckGeo.rotateX(-Math.PI / 2);
  // kick up the tail and nose slightly
  const pos = deckGeo.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const t = Math.max(0, Math.abs(z) - 0.55) / 0.35;
    pos.setY(i, pos.getY(i) + t * t * 0.12);
  }
  deckGeo.computeVertexNormals();
  const deck = new THREE.Mesh(deckGeo, std(hex(color, "#FBF7EF"), { roughness: 0.45, metalness: 0.15 }));
  const base = new THREE.Color(color);
  const stripeColor = base.getHSL({ h: 0, s: 0, l: 0 }).l > 0.6 ? 0x7c6cf2 : 0xffd27a;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 1.3), std(stripeColor, { roughness: 0.4 }));
  stripe.position.y = 0.085;
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.7), new THREE.MeshBasicMaterial({ color: 0x8ff6ff, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = -0.04;
  g.add(deck, stripe, glow);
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

// ---------- shop previews with the real character models ----------

type CharAsset = { scene: THREE.Object3D; animations: THREE.AnimationClip[]; humanoid: boolean };
const gltfCache = new Map<string, Promise<CharAsset>>();
/** a character file, with generated clips for humanoids (loaded once per url) */
function loadGltf(url: string): Promise<CharAsset> {
  if (!gltfCache.has(url))
    gltfCache.set(
      url,
      new GLTFLoader().loadAsync(url).then((g) => {
        if (!isHumanoid(g.scene)) return { scene: g.scene, animations: g.animations, humanoid: false };
        const h = prepareHumanoid(g.scene);
        return { scene: h.scene, animations: h.clips, humanoid: true };
      }),
    );
  return gltfCache.get(url)!;
}

function studio(): { scene: THREE.Scene; camera: THREE.PerspectiveCamera } {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x3a3f6a, 2.2));
  const key = new THREE.DirectionalLight(0xffe2b0, 2.2);
  key.position.set(2, 4, 3);
  const rim = new THREE.DirectionalLight(0x8fb8ff, 1.4);
  rim.position.set(-3, 2, -3);
  scene.add(key, rim);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 1.0, 3.1);
  camera.lookAt(0, 0.62, 0);
  return { scene, camera };
}

/** Turntable preview of a character model playing its idle animation (and its board, if any). */
export function mountCharacterPreview(canvas: HTMLCanvasElement, url: string, boardColor?: string | null, gesture?: string): () => void {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const { scene, camera } = studio();
  const holder = new THREE.Group();
  scene.add(holder);
  let mixer: THREE.AnimationMixer | null = null;
  let pose: () => void = () => {};
  let disposed = false;
  // the character's own gesture now and then, between idles
  let gestureAt = 1.2;
  let playGesture: (() => void) | null = null;
  void loadGltf(url).then((g) => {
    if (disposed) return;
    const model = cloneSkinned(g.scene);
    model.scale.setScalar(g.humanoid ? 1.35 : 1.3);
    holder.add(model);
    const mx = new THREE.AnimationMixer(model);
    mixer = mx;
    pose = g.humanoid ? humanoidPose(model) : proportionsFor(model);
    const idleClip = g.animations.find((a) => a.name === "idle");
    const idle = idleClip ? mx.clipAction(idleClip) : null;
    idle?.play();
    const gClip = gesture ? g.animations.find((a) => a.name === gesture) : undefined;
    if (gClip && idle) {
      const act = mx.clipAction(gClip);
      act.setLoop(THREE.LoopOnce, 1);
      act.clampWhenFinished = false;
      playGesture = () => {
        act.reset().setEffectiveWeight(1).play();
        act.crossFadeFrom(idle, 0.25, true);
        setTimeout(() => !disposed && idle.reset().play().crossFadeFrom(act, 0.3, true), gClip.duration * 1000 - 250);
      };
    }
    if (boardColor) {
      const b = buildBoard(boardColor);
      b.scale.setScalar(0.8);
      holder.add(b);
      model.position.y = 0.12;
    }
  });
  let raf = 0;
  let last = performance.now();
  const loop = (t: number) => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.floor(w * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    }
    const dt = (t - last) / 1000;
    mixer?.update(dt);
    pose();
    last = t;
    if (playGesture && (gestureAt -= dt) <= 0) {
      gestureAt = 4.5;
      playGesture();
    }
    holder.rotation.y = Math.sin(t / 1800) * 0.6;
    renderer.render(scene, camera);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return () => {
    disposed = true;
    cancelAnimationFrame(raf);
    renderer.dispose();
  };
}

const portraitCache = new Map<string, Promise<string>>();
let portraitRenderer: THREE.WebGLRenderer | null = null;

/** A small rendered portrait (PNG data URL) of a character, made once with one shared renderer. */
export function characterPortrait(url: string): Promise<string> {
  if (!portraitCache.has(url)) {
    portraitCache.set(
      url,
      loadGltf(url).then((g) => {
        portraitRenderer ??= new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
        const r = portraitRenderer;
        r.setSize(160, 160, false);
        r.outputColorSpace = THREE.SRGBColorSpace;
        r.toneMapping = THREE.ACESFilmicToneMapping;
        const { scene, camera } = studio();
        camera.position.set(0.3, 0.95, 2.3);
        camera.lookAt(0, 0.66, 0);
        const model = cloneSkinned(g.scene);
        model.scale.setScalar(g.humanoid ? 1.2 : 1.15);
        model.rotation.y = -0.35;
        const mixer = new THREE.AnimationMixer(model);
        const idle = g.animations.find((a) => a.name === "idle");
        if (idle) {
          mixer.clipAction(idle).play();
          mixer.update(0.4);
          (g.humanoid ? humanoidPose(model) : proportionsFor(model))();
        }
        scene.add(model);
        r.render(scene, camera);
        return r.domElement.toDataURL("image/png");
      }),
    );
  }
  return portraitCache.get(url)!;
}
