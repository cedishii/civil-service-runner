import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** Kenney CC0 kit models are 1 unit per grid cell. World scale for town pieces. */
export const KIT = 3;

import { humanoidPose, prepareHumanoid } from "./humanoid";

export interface CharacterRig {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Record<string, THREE.AnimationAction>;
  /** Re-applies the refined proportions (and optional pose offsets) after each animation update. */
  pose: (offsets?: PoseOffsets) => void;
}

/** Per-bone shape: scale multipliers (children inherit, so the head compensates for the torso). */
const SHAPE: Record<string, [number, number, number]> = {
  "leg-left": [0.7, 1.3, 0.72], // long, slim legs
  "leg-right": [0.7, 1.3, 0.72],
  torso: [0.72, 1.08, 0.72], // a lean torso: narrow shoulders and waist, less depth
  "arm-left": [0.82, 1.1, 0.82], // slim arms (on top of the torso's narrowing)
  "arm-right": [0.82, 1.1, 0.82],
  head: [0.86 / 0.72, 0.86 / 1.08, 0.86 / 0.72], // a smaller head overall (undoing the torso's scale)
};
const LEG_SWING_LIMIT = 0.85; // radians: hips swing like hips, not like a wheel

export type PoseOffsets = Partial<Record<string, { x?: number; y?: number; z?: number }>>;

/**
 * Applies refined proportions and optional pose offsets on top of whatever the animation mixer wrote
 * this frame. It remembers what the mixer last wrote for each bone, so nothing ever compounds even
 * when a clip doesn't touch a bone every frame (that compounding is what made legs spin like a wheel).
 */
export function proportionsFor(model: THREE.Object3D): (offsets?: PoseOffsets) => void {
  type Rec = { bone: THREE.Object3D; base: { p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3 }; last: { p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3 } | null };
  const recs = new Map<string, Rec>();
  model.traverse((o) => {
    if (["root", "leg-left", "leg-right", "torso", "arm-left", "arm-right", "head"].includes(o.name) && (o as THREE.Bone).isBone)
      recs.set(o.name, { bone: o, base: { p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() }, last: null });
  });
  const hip = recs.get("leg-left")?.bone.position.y ?? 0.18;
  const e = new THREE.Euler();
  const dq = new THREE.Quaternion();
  return (offsets) => {
    for (const [name, r] of recs) {
      const b = r.bone;
      // take the mixer's fresh values as the base; if it didn't write this frame, keep the old base
      if (!r.last || !b.position.equals(r.last.p)) r.base.p.copy(b.position);
      if (!r.last || !b.quaternion.equals(r.last.q)) r.base.q.copy(b.quaternion);
      if (!r.last || !b.scale.equals(r.last.s)) r.base.s.copy(b.scale);
      b.position.copy(r.base.p);
      b.quaternion.copy(r.base.q);
      b.scale.copy(r.base.s);
      const sh = SHAPE[name];
      if (sh) b.scale.multiply(new THREE.Vector3(sh[0], sh[1], sh[2]));
      if (name === "root") b.position.y += hip * (SHAPE["leg-left"]![1] - 1);
      if (name === "leg-left" || name === "leg-right") {
        e.setFromQuaternion(b.quaternion, "XYZ");
        e.x = THREE.MathUtils.clamp(e.x * 0.85, -LEG_SWING_LIMIT, LEG_SWING_LIMIT);
        e.z = THREE.MathUtils.clamp(e.z, -0.35, 0.35);
        b.quaternion.setFromEuler(e);
      }
      const off = offsets?.[name];
      if (off) b.quaternion.multiply(dq.setFromEuler(e.set(off.x ?? 0, off.y ?? 0, off.z ?? 0)));
      r.last = { p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() };
    }
  };
}

/**
 * Loads the optimized model files once and hands out clones that share geometry and materials.
 * Environment names are plain ("tree"); prop-kit names are prefixed ("p:tree").
 */
export class AssetLibrary {
  private models = new Map<string, THREE.Object3D>();
  private characters = new Map<string, { scene: THREE.Object3D; clips: THREE.AnimationClip[] }>();

  /** Model files and the name prefix their models get ("p:tree", "c:tower-base", ...). */
  static readonly KITS = { env: "", props: "p:", temple: "t:", castle: "c:", harbor: "h:", lobby: "f:" } as const;

  /** Loads only what a screen needs: city runs skip the jungle kit, the lobby skips the castle, and so on. */
  static async load(baseUrl: string, characterIds: string[], onProgress?: (done: number, total: number) => void, kits: (keyof typeof AssetLibrary.KITS)[] = ["env", "props", "temple"]): Promise<AssetLibrary> {
    const lib = new AssetLibrary();
    const loader = new GLTFLoader();
    type G = { scene: THREE.Group; animations: THREE.AnimationClip[] };
    const files: [string, (g: G) => void][] = [
      ...kits.map((k) => [`${k}.glb`, (g: G) => lib.addKit(g.scene, AssetLibrary.KITS[k])] as [string, (g: G) => void]),
      // humanoid characters ("h-...") come without animation: their clips are generated for their skeleton
      ...characterIds.map((id) => [`characters/${id}.glb`, (g: G) => lib.characters.set(id, id.startsWith("h-") ? prepareHumanoid(g.scene) : { scene: g.scene, clips: g.animations })] as [string, (g: G) => void]),
    ];
    let done = 0;
    await Promise.all(
      files.map(async ([file, add]) => {
        const g = await loader.loadAsync(`${baseUrl.replace(/\/$/, "")}/${file}`);
        add(g as unknown as G);
        onProgress?.(++done, files.length);
      }),
    );
    return lib;
  }

  private addKit(scene: THREE.Object3D, prefix: string) {
    for (const child of [...scene.children]) {
      child.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          m.receiveShadow = true;
          const mat = m.material as THREE.MeshStandardMaterial;
          if (mat.map) {
            mat.map.anisotropy = 4;
            mat.map.colorSpace = THREE.SRGBColorSpace;
          }
          mat.roughness = 0.85;
          mat.metalness = 0;
        }
      });
      this.models.set(prefix + child.name, child);
    }
  }

  has(name: string): boolean {
    return this.models.has(name);
  }

  /** A clone sharing geometry and materials. Throws for unknown names so mistakes show up early. */
  model(name: string): THREE.Object3D {
    const m = this.models.get(name);
    if (!m) throw new Error(`Unknown model "${name}"`);
    const c = m.clone(true);
    c.position.set(0, 0, 0);
    c.rotation.set(0, 0, 0);
    c.scale.set(1, 1, 1);
    return c;
  }

  /** A skinned character clone with one action per animation clip. */
  character(id: string): CharacterRig {
    const src = this.characters.get(id) ?? [...this.characters.values()][0];
    if (!src) throw new Error("No character loaded");
    const root = cloneSkinned(src.scene);
    root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.frustumCulled = false; // skinned bounds don't follow the animation
      }
    });
    const mixer = new THREE.AnimationMixer(root);
    const actions: Record<string, THREE.AnimationAction> = {};
    for (const clip of src.clips) actions[clip.name] = mixer.clipAction(clip);
    return { root, mixer, actions, pose: src.scene.userData.humanoid ? humanoidPose(root) : proportionsFor(root) };
  }
}

/**
 * Merges a set of placed objects into one mesh per material, so a whole stretch of scenery costs
 * only a few draw calls. The inputs are not added to the scene.
 */
export function bake(objects: THREE.Object3D[], opts: { castShadow?: boolean; receiveShadow?: boolean } = {}): THREE.Mesh[] {
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const obj of objects) {
    obj.updateMatrixWorld(true);
    obj.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      let g = m.geometry.clone();
      if (g.index) g = g.toNonIndexed();
      for (const name of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
      // normalise quantized attributes so geometries from different files merge
      for (const name of ["position", "normal", "uv"]) {
        const a = g.getAttribute(name) as THREE.BufferAttribute | undefined;
        if (a && (a.normalized || !(a.array instanceof Float32Array))) {
          const f = new Float32Array(a.count * a.itemSize);
          for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) f[i * a.itemSize + k] = a.getComponent(i, k);
          g.setAttribute(name, new THREE.BufferAttribute(f, a.itemSize));
        }
      }
      if (!g.getAttribute("uv")) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.getAttribute("position").count * 2), 2));
      g.applyMatrix4(m.matrixWorld);
      const mat = Array.isArray(m.material) ? m.material[0]! : m.material;
      const list = byMat.get(mat) ?? [];
      list.push(g);
      byMat.set(mat, list);
    });
  }
  const out: THREE.Mesh[] = [];
  for (const [mat, geos] of byMat) {
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = opts.castShadow ?? true;
    mesh.receiveShadow = opts.receiveShadow ?? true;
    out.push(mesh);
  }
  return out;
}

/** Places a model with scale, position (metres) and Y rotation. */
export function place(lib: AssetLibrary, name: string, x: number, y: number, z: number, rotY = 0, scale: number | [number, number, number] = KIT): THREE.Object3D {
  const o = lib.model(name);
  o.position.set(x, y, z);
  o.rotation.y = rotY;
  if (Array.isArray(scale)) o.scale.set(scale[0], scale[1], scale[2]);
  else o.scale.setScalar(scale);
  return o;
}
