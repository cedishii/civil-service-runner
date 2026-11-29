import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** Kenney CC0 kit models are 1 unit per grid cell. World scale for town pieces. */
export const KIT = 3;

export interface CharacterRig {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Record<string, THREE.AnimationAction>;
  /** Re-applies the taller proportions after each animation update (the clips animate bone scale). */
  pose: () => void;
}

const LEG_STRETCH = 1.25;
/**
 * Taller, more natural proportions for the chunky kit characters: longer legs (the rest of the body
 * rides up to match), so they read less squat next to the scenery. Call after every mixer update.
 */
export function proportionsFor(model: THREE.Object3D): () => void {
  let legs: THREE.Object3D[] = [];
  let root: THREE.Object3D | undefined;
  model.traverse((o) => {
    if (o.name === "leg-left" || o.name === "leg-right") legs.push(o);
    if (o.name === "root" && (o as THREE.Bone).isBone) root = o;
  });
  const hip = legs[0]?.position.y ?? 0.18;
  // only adjust values the animation has just written (otherwise the stretch would compound)
  const legSet = new Map<THREE.Object3D, number>();
  let rootSet = NaN;
  return () => {
    for (const l of legs) {
      if (legSet.get(l) === l.scale.y) continue;
      l.scale.y *= LEG_STRETCH;
      legSet.set(l, l.scale.y);
    }
    if (root && root.position.y !== rootSet) {
      root.position.y += hip * (LEG_STRETCH - 1);
      rootSet = root.position.y;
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
      ...characterIds.map((id) => [`characters/${id}.glb`, (g: G) => lib.characters.set(id, { scene: g.scene, clips: g.animations })] as [string, (g: G) => void]),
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
    return { root, mixer, actions, pose: proportionsFor(root) };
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
