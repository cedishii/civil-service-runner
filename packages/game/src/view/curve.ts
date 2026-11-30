import * as THREE from "three";

/**
 * The "rolling world" look: geometry bends down (and gently sideways) with distance from the camera,
 * so the track seems to crest a hill and curve away, like running over the surface of a globe.
 * Purely visual: positions, lanes and hitboxes are untouched. Applied in the vertex shader of each
 * material once (shared uniform), capped at 140 m so distant scenery doesn't sink out of sight.
 */
export const CURVE = { value: new THREE.Vector2(0, 0) };

const done = new WeakSet<THREE.Material>();
const BEND = `
  { float cz = min(-mvPosition.z, 140.0); cz = max(cz, 0.0);
    mvPosition.y -= uCurve.x * cz * cz;
    mvPosition.x += uCurve.y * cz * cz; }
`;

export function curveMaterial(m: THREE.Material) {
  if (done.has(m) || (m as THREE.ShaderMaterial).isShaderMaterial) return;
  done.add(m);
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (shader, renderer) => {
    prev?.call(m, shader, renderer);
    shader.uniforms.uCurve = CURVE;
    let vs = shader.vertexShader;
    vs = "uniform vec2 uCurve;\n" + vs;
    if (vs.includes("#include <project_vertex>")) {
      vs = vs.replace("#include <project_vertex>", `#include <project_vertex>\n${BEND}\n  gl_Position = projectionMatrix * mvPosition;`);
    } else if (vs.includes("gl_Position = projectionMatrix * mvPosition;")) {
      // sprites build mvPosition themselves
      vs = vs.replace("gl_Position = projectionMatrix * mvPosition;", `${BEND}\n  gl_Position = projectionMatrix * mvPosition;`);
    }
    shader.vertexShader = vs;
  };
  m.customProgramCacheKey = () => "curved";
  m.needsUpdate = true;
}

/**
 * Patches every material under an object (cheap after the first time: materials are remembered), and
 * gives long, coarse meshes enough vertices to follow the bend. The bend is applied per vertex, so a
 * 40 m strip with vertices only at its ends stays straight between them: the track looked like a ring
 * of flat facets and small, finely built obstacles seemed to float above those straight chords.
 */
export function curveObject(o: THREE.Object3D) {
  o.traverse((c) => {
    const mat = (c as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!mat) return;
    if (Array.isArray(mat)) mat.forEach(curveMaterial);
    else curveMaterial(mat);
    tessellate(c);
  });
}

const MAX_EDGE = 2.5; // metres: short enough that a chord never visibly departs from the curve
const checked = new WeakSet<THREE.Object3D>();
const finer = new Map<string, THREE.BufferGeometry>();
const ids = new WeakMap<THREE.BufferGeometry, number>();
let nextId = 1;

function tessellate(o: THREE.Object3D) {
  const mesh = o as THREE.Mesh;
  if (checked.has(o) || !mesh.isMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh) return;
  checked.add(o);
  const g = mesh.geometry;
  // multi-material meshes keep their groups as they are
  if (!g?.getAttribute("position") || g.drawRange.count !== Infinity || g.groups.length > 1 || Array.isArray(mesh.material)) return;
  g.computeBoundingBox();
  mesh.updateWorldMatrix(true, false);
  const scale = mesh.matrixWorld.getMaxScaleOnAxis();
  const size = g.boundingBox!.getSize(new THREE.Vector3()).multiplyScalar(scale);
  const extent = Math.max(size.x, size.z);
  if (extent < MAX_EDGE * 1.6 || extent > 400) return;
  // far bigger pieces (backdrops) get a coarser grid so the triangle count stays small
  const edge = Math.max(MAX_EDGE, extent / 40) / scale;
  let id = ids.get(g);
  if (!id) ids.set(g, (id = nextId++));
  const key = `${id}:${edge.toFixed(3)}`;
  let out = finer.get(key);
  if (!out) {
    out = subdivide(g, edge);
    finer.set(key, out);
  }
  if (out !== g) mesh.geometry = out;
}

/** Splits triangles along their longest edge until no edge is longer than `maxLen` (all attributes interpolated). */
function subdivide(src: THREE.BufferGeometry, maxLen: number): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src;
  const names = Object.keys(g.attributes);
  const attrs = names.map((n) => g.getAttribute(n) as THREE.BufferAttribute);
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  // quick check: nothing to do if every edge is already short
  let long = false;
  for (let i = 0; i < pos.count && !long; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = i + k, b = i + ((k + 1) % 3);
      if (Math.hypot(pos.getX(a) - pos.getX(b), pos.getY(a) - pos.getY(b), pos.getZ(a) - pos.getZ(b)) > maxLen) long = true;
    }
  }
  if (!long) return src;
  type V = number[][]; // per attribute, its components
  const read = (i: number): V => attrs.map((a) => Array.from({ length: a.itemSize }, (_, c) => a.getComponent(i, c)));
  const mid = (a: V, b: V): V => a.map((comp, k) => comp.map((v, c) => (v + b[k]![c]!) / 2));
  const dist = (a: V, b: V) => Math.hypot(a[0]![0]! - b[0]![0]!, a[0]![1]! - b[0]![1]!, a[0]![2]! - b[0]![2]!);
  const outs: number[][] = attrs.map(() => []);
  const emit = (v: V) => v.forEach((comp, k) => outs[k]!.push(...comp));
  let budget = 60000; // triangles
  const split = (a: V, b: V, c: V, depth: number) => {
    const ab = dist(a, b), bc = dist(b, c), ca = dist(c, a);
    const m = Math.max(ab, bc, ca);
    if (m <= maxLen || depth > 10 || budget <= 0) {
      emit(a); emit(b); emit(c);
      budget--;
      return;
    }
    if (m === ab) { const x = mid(a, b); split(a, x, c, depth + 1); split(x, b, c, depth + 1); }
    else if (m === bc) { const x = mid(b, c); split(a, b, x, depth + 1); split(a, x, c, depth + 1); }
    else { const x = mid(c, a); split(a, b, x, depth + 1); split(x, b, c, depth + 1); }
  };
  for (let i = 0; i < pos.count; i += 3) split(read(i), read(i + 1), read(i + 2), 0);
  const out = new THREE.BufferGeometry();
  attrs.forEach((a, k) => {
    const arr = new Float32Array(outs[k]!);
    out.setAttribute(names[k]!, new THREE.BufferAttribute(arr, a.itemSize, false)); // values were read decoded
  });
  out.computeBoundingSphere();
  return out;
}
