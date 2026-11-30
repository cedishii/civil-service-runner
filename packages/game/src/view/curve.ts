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

/** Max anisotropic filtering for textures (set by the renderer): keeps the track sharp at grazing angles. */
export const TEXTURE = { anisotropy: 4 };

export function curveMaterial(m: THREE.Material) {
  if (done.has(m) || (m as THREE.ShaderMaterial).isShaderMaterial) return;
  done.add(m);
  const mm = m as THREE.MeshStandardMaterial;
  for (const t of [mm.map, mm.emissiveMap, mm.normalMap]) {
    if (t && t.anisotropy < TEXTURE.anisotropy) {
      t.anisotropy = TEXTURE.anisotropy;
      t.needsUpdate = true;
    }
  }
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
  // only long runs along the track need more vertices (the bend grows with distance ahead)
  const extent = size.z;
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

/**
 * Splits triangles along the track (z) until no triangle spans more than `maxLen` in depth. All vertex
 * attributes are interpolated. Works on flat typed arrays: this runs while new stretches are built.
 */
function subdivide(src: THREE.BufferGeometry, maxLen: number): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src;
  const names = Object.keys(g.attributes);
  const attrs = names.map((n) => g.getAttribute(n) as THREE.BufferAttribute);
  const sizes = attrs.map((a) => a.itemSize);
  const stride = sizes.reduce((a, b) => a + b, 0);
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  const n = pos.count;
  // gather every vertex into one interleaved array (position first, so z is at index 2)
  const order = [names.indexOf("position"), ...names.map((_, i) => i).filter((i) => names[i] !== "position")];
  const offs: number[] = [];
  let o = 0;
  for (const k of order) {
    offs[k] = o;
    o += sizes[k]!;
  }
  const verts = new Float32Array(n * stride);
  for (let i = 0; i < n; i++) for (const k of order) for (let c = 0; c < sizes[k]!; c++) verts[i * stride + offs[k]! + c] = attrs[k]!.getComponent(i, c);
  let long = false;
  for (let i = 0; i < n && !long; i += 3) {
    const za = verts[i * stride + 2]!, zb = verts[(i + 1) * stride + 2]!, zc = verts[(i + 2) * stride + 2]!;
    if (Math.max(za, zb, zc) - Math.min(za, zb, zc) > maxLen) long = true;
  }
  if (!long) return src;
  let out = new Float32Array(Math.max(1024, n * stride * 2));
  let len = 0;
  const push = (v: Float32Array, at: number) => {
    if (len + stride > out.length) {
      const bigger = new Float32Array(out.length * 2);
      bigger.set(out);
      out = bigger;
    }
    for (let c = 0; c < stride; c++) out[len + c] = v[at + c]!;
    len += stride;
  };
  const scratch: Float32Array[] = [];
  let budget = 60000; // triangles
  // a, b, c: (array, offset) pairs
  const split = (A: Float32Array, a: number, B: Float32Array, b: number, C: Float32Array, c: number, depth: number) => {
    const ab = Math.abs(A[a + 2]! - B[b + 2]!), bc = Math.abs(B[b + 2]! - C[c + 2]!), ca = Math.abs(C[c + 2]! - A[a + 2]!);
    const m = Math.max(ab, bc, ca);
    if (m <= maxLen || depth > 10 || budget <= 0) {
      push(A, a); push(B, b); push(C, c);
      budget--;
      return;
    }
    const X = scratch[depth] ?? (scratch[depth] = new Float32Array(stride));
    const mid = (P: Float32Array, p: number, Q: Float32Array, q: number) => { for (let k = 0; k < stride; k++) X[k] = (P[p + k]! + Q[q + k]!) / 2; };
    // copy X before recursing (deeper levels reuse their own scratch)
    if (m === ab) { mid(A, a, B, b); const x = X.slice(); split(A, a, x, 0, C, c, depth + 1); split(x, 0, B, b, C, c, depth + 1); }
    else if (m === bc) { mid(B, b, C, c); const x = X.slice(); split(A, a, B, b, x, 0, depth + 1); split(A, a, x, 0, C, c, depth + 1); }
    else { mid(C, c, A, a); const x = X.slice(); split(A, a, B, b, x, 0, depth + 1); split(x, 0, B, b, C, c, depth + 1); }
  };
  for (let i = 0; i < n; i += 3) split(verts, i * stride, verts, (i + 1) * stride, verts, (i + 2) * stride, 0);
  const count = len / stride;
  const res = new THREE.BufferGeometry();
  attrs.forEach((a, k) => {
    const arr = new Float32Array(count * a.itemSize);
    for (let i = 0; i < count; i++) for (let c = 0; c < a.itemSize; c++) arr[i * a.itemSize + c] = out[i * stride + offs[k]! + c]!;
    res.setAttribute(names[k]!, new THREE.BufferAttribute(arr, a.itemSize, false)); // values were read decoded
  });
  res.computeBoundingSphere();
  return res;
}


/**
 * The route's shape along the run, so the track feels like a real line through the city rather than
 * the surface of a globe: mostly straights, gentle left and right turns, the odd long curve, downhill
 * and uphill stretches and short dips, each 90-420 m long, blended over ~60 m. It's seeded per run and
 * keyed to distance (not time). Values feed the curved-world shader: x bends the far track down (a
 * crest or downhill; negative = it rises ahead), y bends it sideways (a turn).
 */
export class RouteProfile {
  private segs: { z0: number; len: number; down: number; side: number }[] = [];
  private rnd: () => number;
  constructor(seed: string, private scale = 1) {
    let a = 0;
    for (const ch of seed) a = (Math.imul(a, 31) + ch.charCodeAt(0)) | 0;
    this.rnd = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    this.segs.push({ z0: -100, len: 260, down: 0.00045, side: 0 }); // a straight start
  }
  private extend(z: number) {
    let last = this.segs[this.segs.length - 1]!;
    while (last.z0 + last.len < z + 200) {
      const r = this.rnd();
      const base = 0.00045;
      let seg: { len: number; down: number; side: number };
      const prevTurn = last.side !== 0;
      if (r < 0.4 || prevTurn) seg = { len: 120 + this.rnd() * 160, down: base, side: 0 }; // straights between features
      else if (r < 0.7) seg = { len: 140 + this.rnd() * 120, down: base + 0.0001, side: (this.rnd() < 0.5 ? -1 : 1) * (0.0008 + this.rnd() * 0.0004) }; // a gentle turn
      else if (r < 0.8) seg = { len: 300 + this.rnd() * 120, down: base, side: (this.rnd() < 0.5 ? -1 : 1) * 0.0006 }; // a long curve
      else if (r < 0.88) seg = { len: 140 + this.rnd() * 100, down: 0.0013, side: 0 }; // the line falls away: downhill
      else if (r < 0.95) seg = { len: 140 + this.rnd() * 100, down: -0.0005, side: 0 }; // an uphill: the track rises ahead
      else seg = { len: 90, down: 0.0016, side: 0 }; // a short dip
      last = { z0: last.z0 + last.len, ...seg };
      this.segs.push(last);
    }
    // forget what's far behind
    while (this.segs.length > 3 && this.segs[1]!.z0 + this.segs[1]!.len < z - 200) this.segs.shift();
  }
  /** [down, side] at distance z, blended over ~60 m into each new segment */
  at(z: number): [number, number] {
    this.extend(z);
    const i = this.segs.findIndex((g) => z >= g.z0 && z < g.z0 + g.len);
    const cur = this.segs[Math.max(0, i)]!;
    const prev = this.segs[Math.max(0, i - 1)]!;
    const t = Math.min(1, Math.max(0, (z - cur.z0) / 60));
    const k = t * t * (3 - 2 * t);
    return [(prev.down + (cur.down - prev.down) * k) * this.scale, (prev.side + (cur.side - prev.side) * k) * this.scale];
  }
}
