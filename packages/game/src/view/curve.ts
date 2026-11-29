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

/** Patches every material under an object (cheap after the first time: materials are remembered). */
export function curveObject(o: THREE.Object3D) {
  o.traverse((c) => {
    const mat = (c as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!mat) return;
    if (Array.isArray(mat)) mat.forEach(curveMaterial);
    else curveMaterial(mat);
  });
}
