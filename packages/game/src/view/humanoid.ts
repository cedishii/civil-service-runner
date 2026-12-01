import * as THREE from "three";
import type { PoseOffsets } from "./assets";

/**
 * Humanoid characters (100Avatars, on the standard Mixamo skeleton) with animation generated in code.
 *
 * The models come without animation, and the usual animation sources (Mixamo) can't be shipped in a
 * web app. So every clip the game plays (run, jump, fall, slide, crouch, idle, celebrate, crash, the
 * lobby's walk and gestures, and a personal gesture per character) is built here from joint angles,
 * keyed against each model's own rest pose. The clips have the same names as the old characters', so
 * the run, the lobby and the shop play them through the same animation mixer.
 *
 * Joint angles are written in the model's space at rest (T-pose, facing -Z, its left at -X):
 * positive X rotation swings a leg forward, negative bends a knee back or leans the spine forward.
 */

type Joint =
  | "Hips" | "Spine" | "Spine1" | "Spine2" | "Neck" | "Head"
  | "LeftShoulder" | "LeftArm" | "LeftForeArm" | "LeftHand"
  | "RightShoulder" | "RightArm" | "RightForeArm" | "RightHand"
  | "LeftUpLeg" | "LeftLeg" | "LeftFoot" | "RightUpLeg" | "RightLeg" | "RightFoot";

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const qa = (axis: THREE.Vector3, a: number) => new THREE.Quaternion().setFromAxisAngle(axis, a);
/** rotations applied right to left (b first, then a), all about the model's axes */
const mul = (...qs: THREE.Quaternion[]) => qs.reduce((acc, q) => acc.multiply(q), new THREE.Quaternion());

/** one frame of a clip: joint rotations plus how far the hips drop or rise (in hip heights) */
interface Pose {
  q: Partial<Record<Joint, THREE.Quaternion>>;
  hipsY?: number;
  hipsZ?: number;
}

/** builds a pose from anatomical angles (radians); anything left out stays at rest */
interface Angles {
  /** forward lean of the body at the hips (+ forward), twist, side tilt */
  body?: [number, number, number];
  /** spine lean forward (+), twist, side bend */
  spine?: [number, number, number];
  head?: [number, number, number];
  /** hip flex (+ forward), knee bend (+), sideways spread (+ out), foot pitch */
  lLeg?: [number, number, number?, number?];
  rLeg?: [number, number, number?, number?];
  /** arm lowered from the T-pose (+ down, ~1.4 hangs), swung forward (+), elbow bend (+), arm twist */
  lArm?: [number, number, number, number?];
  rArm?: [number, number, number, number?];
  hipsY?: number;
  hipsZ?: number;
}

/** the joints every clip drives (anything a pose leaves out is held at rest, so clips never leak into each other) */
const DRIVEN: Joint[] = ["Hips", "Spine", "Spine1", "Spine2", "Head", "LeftArm", "LeftForeArm", "RightArm", "RightForeArm", "LeftUpLeg", "LeftLeg", "LeftFoot", "RightUpLeg", "RightLeg", "RightFoot"];

function pose(a: Angles): Pose {
  const q: Pose["q"] = {};
  for (const j of DRIVEN) q[j] = new THREE.Quaternion();
  // arms hang by default (the T-pose is never a resting look)
  a = { lArm: [ARMS_DOWN, 0, 0.2], rArm: [ARMS_DOWN, 0, 0.2], ...a };
  if (a.body) q.Hips = mul(qa(Y, a.body[1]), qa(X, -a.body[0]), qa(Z, a.body[2]));
  if (a.spine) {
    // spread over the three spine joints so the back curves instead of folding
    const s = mul(qa(Y, a.spine[1] / 3), qa(X, -a.spine[0] / 3), qa(Z, a.spine[2] / 3));
    q.Spine = s.clone();
    q.Spine1 = s.clone();
    q.Spine2 = s.clone();
  }
  if (a.head) q.Head = mul(qa(Y, a.head[1]), qa(X, -a.head[0]), qa(Z, a.head[2]));
  const leg = (side: 1 | -1, v?: [number, number, number?, number?]) => {
    if (!v) return;
    const [flex, knee, spread = 0, foot = 0] = v;
    const up: Joint = side < 0 ? "LeftUpLeg" : "RightUpLeg";
    q[up] = mul(qa(X, flex), qa(Z, side * spread));
    q[side < 0 ? "LeftLeg" : "RightLeg"] = qa(X, -knee);
    q[side < 0 ? "LeftFoot" : "RightFoot"] = qa(X, foot);
  };
  leg(-1, a.lLeg);
  leg(1, a.rLeg);
  const arm = (side: 1 | -1, v?: [number, number, number, number?]) => {
    if (!v) return;
    const [lower, swing, elbow, twist = 0] = v;
    // the left arm points to -X at rest, so lowering it is a +Z turn; the right arm's is -Z
    // twist turns the arm about its own length first: + rolls it so the elbow hinges upward (a flex, a salute)
    q[side < 0 ? "LeftArm" : "RightArm"] = mul(qa(X, swing), qa(Z, -side * lower), qa(X, twist));
    // the elbow hinges forward: about -Y on the left, +Y on the right (in the T-pose frame)
    q[side < 0 ? "LeftForeArm" : "RightForeArm"] = qa(Y, side * elbow);
  };
  arm(-1, a.lArm);
  arm(1, a.rArm);
  return { q, hipsY: a.hipsY, hipsZ: a.hipsZ };
}

const TAU = Math.PI * 2;
const ARMS_DOWN = 1.35;

/** the clip library: name, length (s), loop?, and the pose at time t (0..1 of the clip) */
type ClipDef = { name: string; dur: number; f: (t: number) => Pose; /** drives only the spine, head and arms (layered over running) */ upper?: boolean };
const CLIPS: ClipDef[] = [
  {
    // a springy run: long strides, knees driving high, arms pumping with bent elbows, a little bounce
    name: "sprint",
    dur: 0.62,
    f: (t) => {
      const s = Math.sin(t * TAU);
      const c = Math.cos(t * TAU);
      return pose({
        body: [0.2, -0.12 * s, 0],
        spine: [0.12, 0.3 * s, 0],
        head: [-0.15, -0.18 * s, 0],
        lLeg: [0.85 * s + 0.15, 0.35 + 1.25 * Math.max(0, c) ** 1.5 + 0.25 * Math.max(0, -s), 0.04, -0.2 * s],
        rLeg: [-0.85 * s + 0.15, 0.35 + 1.25 * Math.max(0, -c) ** 1.5 + 0.25 * Math.max(0, s), 0.04, 0.2 * s],
        lArm: [1.2, -0.95 * s, 1.5 + 0.2 * s],
        rArm: [1.2, 0.95 * s, 1.5 - 0.2 * s],
        hipsY: -0.04 + 0.05 * Math.abs(Math.cos(t * TAU)),
      });
    },
  },
  {
    name: "walk",
    dur: 1.0,
    f: (t) => {
      const s = Math.sin(t * TAU);
      const c = Math.cos(t * TAU);
      return pose({
        body: [0.03, -0.06 * s, 0],
        spine: [0.02, 0.12 * s, 0],
        lLeg: [0.45 * s, 0.1 + 0.6 * Math.max(0, c) ** 2],
        rLeg: [-0.45 * s, 0.1 + 0.6 * Math.max(0, -c) ** 2],
        lArm: [ARMS_DOWN, -0.4 * s, 0.25],
        rArm: [ARMS_DOWN, 0.4 * s, 0.25],
        hipsY: 0.015 * Math.abs(c),
      });
    },
  },
  {
    // breathing, a weight shift and a look around
    name: "idle",
    dur: 3.2,
    f: (t) => {
      const b = Math.sin(t * TAU);
      const w = Math.sin(t * TAU * 0.5);
      return pose({
        body: [0, 0.05 * w, 0.03 * w],
        spine: [0.02 + 0.02 * b, 0, -0.02 * w],
        head: [0.04 * b, 0.25 * Math.sin(t * TAU * 0.5 + 1), 0],
        lLeg: [0.02, 0.06 + 0.04 * Math.max(0, w), 0.06],
        rLeg: [-0.02, 0.06 + 0.04 * Math.max(0, -w), 0.06],
        lArm: [ARMS_DOWN - 0.03 * b, 0.05, 0.2 + 0.05 * b],
        rArm: [ARMS_DOWN - 0.03 * b, 0.05, 0.2 + 0.05 * b],
      });
    },
  },
  {
    // take-off, reach, tuck, open for landing
    name: "jump",
    dur: 0.9,
    f: (t) => {
      const tuck = Math.sin(Math.min(1, t / 0.75) * Math.PI);
      const reach = Math.max(0, 1 - t / 0.35);
      return pose({
        body: [0.15 - 0.1 * tuck, 0, 0],
        spine: [0.1 + 0.15 * tuck, 0, 0],
        head: [-0.1, 0, 0],
        lLeg: [0.25 + 1.0 * tuck, 0.2 + 1.5 * tuck],
        rLeg: [-0.3 + 0.9 * tuck, 0.4 + 1.2 * tuck],
        lArm: [0.4 + 0.5 * tuck, 1.1 * reach + 0.5 * tuck - 0.3, 0.6 + 0.6 * tuck],
        rArm: [0.4 + 0.5 * tuck, -0.5 * reach + 0.6 * tuck, 0.6 + 0.6 * tuck],
      });
    },
  },
  {
    // coming down: legs reaching, arms out for balance
    name: "fall",
    dur: 0.8,
    f: (t) => {
      const s = Math.sin(t * TAU);
      return pose({
        body: [-0.05, 0, 0],
        spine: [-0.05, 0, 0],
        head: [0.1, 0, 0],
        lLeg: [0.45 + 0.1 * s, 0.35],
        rLeg: [-0.1 - 0.1 * s, 0.55],
        lArm: [0.55 + 0.1 * s, 0.25, 0.5],
        rArm: [0.55 - 0.1 * s, 0.25, 0.5],
      });
    },
  },
  {
    name: "crouch",
    dur: 1.0,
    f: () =>
      pose({
        body: [0.35, 0, 0],
        spine: [0.25, 0, 0],
        head: [-0.3, 0, 0],
        lLeg: [1.1, 1.9, 0.12, -0.6],
        rLeg: [1.1, 1.9, 0.12, -0.6],
        lArm: [1.0, 0.6, 1.0],
        rArm: [1.0, 0.6, 1.0],
        hipsY: -0.32,
      }),
  },
  {
    // the slide: feet first, one knee tucked, leaning back with an arm out behind for balance
    name: "sit",
    dur: 1.0,
    f: (t) => {
      const s = Math.sin(t * TAU) * 0.04;
      return pose({
        body: [-0.2, 0.15, 0],
        spine: [-0.15 + s, 0, 0],
        head: [0.25, 0, 0],
        lLeg: [1.45, 0.15, 0.05],
        rLeg: [1.0, 1.6, 0.1],
        lArm: [0.9, -0.9, 0.3],
        rArm: [0.5, 0.6, 0.9],
        hipsY: -0.35,
      });
    },
  },
  {
    // hit: thrown back, arms flung up, legs buckling
    name: "die",
    dur: 0.8,
    f: (t) => {
      const k = Math.min(1, t / 0.35);
      return pose({
        body: [-0.45 * k, 0.2 * k, 0.1 * k],
        spine: [-0.4 * k, 0, 0],
        head: [0.4 * k, 0.3 * k, 0],
        lLeg: [0.6 * k, 0.7 * k, 0.2 * k],
        rLeg: [0.2 * k, 1.1 * k, 0.2 * k],
        lArm: [ARMS_DOWN - 1.9 * k, 0.6 * k, 0.4],
        rArm: [ARMS_DOWN - 2.0 * k, 0.4 * k, 0.4],
        hipsY: -0.2 * k,
      });
    },
  },
  {
    // a happy fist pump and nod
    name: "emote-yes",
    dur: 1.2,
    upper: true,
    f: (t) => {
      const k = Math.sin(Math.min(1, t / 0.9) * Math.PI);
      const pump = Math.sin(t * TAU * 2) * k;
      return pose({
        spine: [-0.05 * k, 0, 0],
        head: [0.2 * Math.sin(t * TAU * 2) * k, 0, 0],
        lArm: [ARMS_DOWN, 0.05, 0.25],
        rArm: [ARMS_DOWN - 2.1 * k, 0.3 * k, 1.2 * k + 0.3 * pump],
      });
    },
  },
  {
    name: "emote-no",
    dur: 1.0,
    f: (t) => {
      const k = Math.sin(t * Math.PI);
      return pose({
        head: [0, 0.4 * Math.sin(t * TAU * 2.5) * k, 0],
        lArm: [ARMS_DOWN - 0.4 * k, 0.6 * k, 1.2 * k],
        rArm: [ARMS_DOWN - 0.4 * k, 0.6 * k, 1.2 * k],
      });
    },
  },
  {
    name: "interact-right",
    dur: 1.2,
    f: (t) => {
      const s = Math.sin(t * TAU);
      return pose({ spine: [0.08, -0.1, 0], head: [0.15, -0.1, 0], lArm: [ARMS_DOWN, 0.1, 0.3], rArm: [0.6, 1.1 + 0.1 * s, 0.6 + 0.2 * s] });
    },
  },
  {
    name: "interact-left",
    dur: 1.2,
    f: (t) => {
      const s = Math.sin(t * TAU);
      return pose({ spine: [0.12, 0.1, 0], head: [0.25, 0.1, 0], lArm: [0.7, 1.0 + 0.1 * s, 1.0 + 0.3 * s], rArm: [0.7, 1.0 - 0.1 * s, 1.0 - 0.3 * s] });
    },
  },
  {
    name: "attack-kick-right",
    dur: 0.9,
    f: (t) => {
      const k = Math.sin(Math.min(1, t / 0.7) * Math.PI);
      return pose({ body: [-0.25 * k, 0, 0], lLeg: [0, 0.2 * k], rLeg: [1.6 * k, 0.2 + 0.6 * (1 - k)], lArm: [0.6, -0.4 * k, 0.8], rArm: [0.6, 0.6 * k, 0.8] });
    },
  },
  {
    name: "pick-up",
    dur: 1.1,
    f: (t) => {
      const k = Math.sin(Math.min(1, t / 0.9) * Math.PI);
      return pose({ body: [0.5 * k, 0, 0], spine: [0.4 * k, 0, 0], lLeg: [1.0 * k, 1.5 * k], rLeg: [0.6 * k, 1.2 * k], lArm: [ARMS_DOWN, 0.3 * k, 0.3], rArm: [ARMS_DOWN - 0.2 * k, 0.9 * k, 0.2], hipsY: -0.25 * k });
    },
  },
  // ---------- personality gestures (one per character, played in the shop and the lobby) ----------
  {
    name: "gesture-wave",
    dur: 1.6,
    f: (t) => {
      const k = Math.sin(Math.min(1, t / 1.4) * Math.PI);
      const w = Math.sin(t * TAU * 3);
      return pose({ spine: [0, 0.1 * k, -0.06 * k], head: [0.05, 0.15 * k, 0.1 * k], lArm: [ARMS_DOWN, 0.05, 0.25], rArm: [ARMS_DOWN - 2.3 * k, 0.15 * k, 0.9 * k + 0.35 * w * k] });
    },
  },
  {
    // a bouncy hip-hop groove
    name: "gesture-dance",
    dur: 1.6,
    f: (t) => {
      const b = Math.sin(t * TAU * 2);
      const sw = Math.sin(t * TAU);
      return pose({
        body: [0.05, 0.3 * sw, 0.1 * sw],
        spine: [0.1, -0.3 * sw, 0.1 * b],
        head: [0.15 * b, 0.2 * sw, 0],
        lLeg: [0.2 + 0.2 * Math.max(0, b), 0.35 + 0.3 * Math.max(0, b), 0.15],
        rLeg: [0.2 + 0.2 * Math.max(0, -b), 0.35 + 0.3 * Math.max(0, -b), 0.15],
        lArm: [0.6 + 0.4 * sw, 0.8 + 0.4 * b, 1.4],
        rArm: [0.6 - 0.4 * sw, 0.8 - 0.4 * b, 1.4],
        hipsY: -0.08 + 0.05 * b,
      });
    },
  },
  {
    // a strong-arm flex
    name: "gesture-flex",
    dur: 1.6,
    f: (t) => {
      const k = Math.sin(Math.min(1, t / 1.4) * Math.PI);
      const p = Math.sin(t * TAU * 2) * 0.1 * k;
      return pose({ body: [0, 0, 0], spine: [-0.1 * k, 0, 0], head: [-0.1 * k, 0.3 * k, 0], lLeg: [0, 0.1, 0.15 * k], rLeg: [0, 0.1, 0.15 * k], lArm: [ARMS_DOWN - 1.35 * k, 0.15 * k, 2.1 * k + p, 1.5 * k], rArm: [ARMS_DOWN - 1.35 * k, 0.15 * k, 2.1 * k - p, 1.5 * k] });
    },
  },
  {
    // a crisp salute
    name: "gesture-salute",
    dur: 1.6,
    f: (t) => {
      const k = Math.min(1, t / 0.3) * Math.min(1, (1.6 - t * 1.6) / 0.35);
      return pose({ spine: [-0.05 * k, 0, 0], head: [-0.05 * k, 0, 0], lArm: [ARMS_DOWN, 0, 0.1], rArm: [ARMS_DOWN - 1.4 * k, 0.6 * k, 2.3 * k, 0.4 * k] });
    },
  },
  {
    // both arms up, cheering, with a hop
    name: "gesture-cheer",
    dur: 1.4,
    f: (t) => {
      const k = Math.sin(Math.min(1, t / 1.2) * Math.PI);
      const hop = Math.max(0, Math.sin(t * TAU * 2)) * k;
      return pose({ spine: [-0.1 * k, 0, 0], head: [-0.25 * k, 0, 0], lLeg: [0.3 * hop, 0.5 * hop], rLeg: [0.3 * hop, 0.5 * hop], lArm: [ARMS_DOWN - 2.6 * k, 0.2, 0.3 + 0.3 * hop], rArm: [ARMS_DOWN - 2.6 * k, 0.2, 0.3 + 0.3 * hop], hipsY: 0.08 * hop });
    },
  },
  {
    // a cool lean back with arms crossed
    name: "gesture-cool",
    dur: 2.0,
    f: (t) => {
      const k = Math.min(1, t / 0.4) * Math.min(1, (2 - t * 2) / 0.4);
      const nod = Math.sin(t * TAU * 2) * 0.08 * k;
      return pose({ body: [-0.08 * k, 0.2 * k, 0], spine: [-0.05 * k, 0, 0], head: [nod + 0.1 * k, -0.25 * k, 0.1 * k], lLeg: [0, 0.1, 0.05], rLeg: [0.15 * k, 0.3 * k, 0.1 * k], lArm: [ARMS_DOWN - 0.15 * k, 1.0 * k, 2.2 * k], rArm: [ARMS_DOWN - 0.15 * k, 1.0 * k, 2.2 * k] });
    },
  },
  {
    // a full twirl on one foot
    name: "gesture-spin",
    dur: 1.5,
    f: (t) => {
      const k = Math.sin(Math.min(1, t / 1.3) * Math.PI);
      const sp = THREE.MathUtils.smootherstep(Math.min(1, t / 1.1), 0, 1) * TAU;
      return pose({ body: [0, sp, 0], lLeg: [0, 0.1], rLeg: [0.3 * k, 1.2 * k, 0.1], lArm: [ARMS_DOWN - 1.2 * k, 0.2, 0.4], rArm: [ARMS_DOWN - 1.2 * k, 0.2, 0.4], hipsY: 0.03 * k });
    },
  },
];

const UPPER = new Set<Joint>(["Spine", "Spine1", "Spine2", "Neck", "Head", "LeftArm", "LeftForeArm", "RightArm", "RightForeArm"]);

export const GESTURES = ["gesture-wave", "gesture-dance", "gesture-flex", "gesture-salute", "gesture-cheer", "gesture-cool", "gesture-spin"] as const;
export type Gesture = (typeof GESTURES)[number];

/** true for a model on the Mixamo skeleton (the humanoid characters) */
export function isHumanoid(scene: THREE.Object3D): boolean {
  let found = false;
  scene.traverse((o) => {
    if (!found && (o as THREE.Bone).isBone && /mixamorig.?Hips$/i.test(o.name)) found = true;
  });
  return found;
}

const jointOf = (name: string) => name.replace(/^.*mixamorig[:_]?/i, "") as Joint;

/** how tall the characters stand in model units (the old characters' height, so the camera framing holds) */
export const HUMANOID_HEIGHT = 0.8;

/**
 * Wraps a loaded humanoid so it faces +Z at the old characters' height, and generates its clips.
 * The returned scene is a group: the game moves, turns and squashes the group; the model inside
 * keeps its own facing and scale.
 */
export function prepareHumanoid(src: THREE.Object3D): { scene: THREE.Group; clips: THREE.AnimationClip[] } {
  src.updateMatrixWorld(true);
  const bones = new Map<Joint, THREE.Bone>();
  src.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones.set(jointOf(o.name), o as THREE.Bone);
    const m = o as THREE.SkinnedMesh;
    if (m.isMesh) {
      o.castShadow = true;
      o.frustumCulled = false;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats as THREE.MeshStandardMaterial[]) {
        if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
        mat.side = THREE.FrontSide;
      }
    }
  });
  // height from the skinned mesh at rest
  const box = new THREE.Box3().setFromObject(src);
  const h = Math.max(0.1, box.max.y - box.min.y);
  const inner = new THREE.Group();
  inner.add(src);
  inner.rotation.y = Math.PI; // the models face -Z; the game's runner faces +Z
  inner.scale.setScalar(HUMANOID_HEIGHT / h);
  inner.position.y = -box.min.y * (HUMANOID_HEIGHT / h);
  const scene = new THREE.Group();
  scene.add(inner);
  scene.userData.humanoid = true;
  return { scene, clips: buildClips(bones) };
}

/** every clip for this skeleton, keyed to its rest pose */
function buildClips(bones: Map<Joint, THREE.Bone>): THREE.AnimationClip[] {
  const hips = bones.get("Hips");
  if (!hips) return [];
  // each joint's rest rotation, and its parent's rest orientation in model space
  const rest = new Map<Joint, { bone: THREE.Bone; local: THREE.Quaternion; parentWorld: THREE.Quaternion }>();
  const rootInv = new THREE.Quaternion();
  hips.parent?.getWorldQuaternion(rootInv);
  rootInv.invert();
  for (const [j, bone] of bones) {
    const pw = new THREE.Quaternion();
    bone.parent?.getWorldQuaternion(pw);
    rest.set(j, { bone, local: bone.quaternion.clone(), parentWorld: rootInv.clone().multiply(pw) });
  }
  const hipsRest = hips.position.clone();
  const hipH = Math.abs(hipsRest.y) || 1;
  const out: THREE.AnimationClip[] = [];
  const tmp = new THREE.Quaternion();
  for (const def of CLIPS) {
    const n = Math.max(8, Math.round(def.dur * 30));
    const times = Array.from({ length: n + 1 }, (_, i) => (i / n) * def.dur);
    const values = new Map<Joint, number[]>();
    const hipsPos: number[] = [];
    const used = new Set<Joint>();
    const frames = times.map((t) => def.f(t / def.dur));
    for (const fr of frames) for (const j of Object.keys(fr.q) as Joint[]) if (!def.upper || UPPER.has(j)) used.add(j);
    for (const j of used) values.set(j, []);
    for (const fr of frames) {
      for (const j of used) {
        const r = rest.get(j);
        if (!r) continue;
        const d = fr.q[j] ?? new THREE.Quaternion();
        // the joint turned by d in model space, with its parent at rest: local = P^-1 · d · P · L
        tmp.copy(r.parentWorld).invert().multiply(d).multiply(r.parentWorld).multiply(r.local);
        values.get(j)!.push(tmp.x, tmp.y, tmp.z, tmp.w);
      }
      hipsPos.push(hipsRest.x, hipsRest.y + (fr.hipsY ?? 0) * hipH, hipsRest.z - (fr.hipsZ ?? 0) * hipH);
    }
    const tracks: THREE.KeyframeTrack[] = [];
    for (const [j, v] of values) {
      const r = rest.get(j);
      if (r && v.length) tracks.push(new THREE.QuaternionKeyframeTrack(`${r.bone.name}.quaternion`, times, v));
    }
    if (!def.upper) tracks.push(new THREE.VectorKeyframeTrack(`${hips.name}.position`, times, hipsPos));
    out.push(new THREE.AnimationClip(def.name, def.dur, tracks));
  }
  return out;
}

/**
 * The game's pose layer for humanoids: the old characters' offsets (ride stance, stumble) mapped onto
 * this skeleton. Offsets are small extra turns added after the mixer each frame.
 */
export function humanoidPose(model: THREE.Object3D): (offsets?: PoseOffsets) => void {
  const map: Record<string, Joint> = { "arm-left": "LeftArm", "arm-right": "RightArm", "leg-left": "LeftUpLeg", "leg-right": "RightUpLeg", torso: "Spine1", head: "Head" };
  const bones = new Map<Joint, THREE.Bone>();
  model.traverse((o) => (o as THREE.Bone).isBone && bones.set(jointOf(o.name), o as THREE.Bone));
  const e = new THREE.Euler();
  const dq = new THREE.Quaternion();
  // what the mixer last wrote and what we wrote on top, per bone: offsets never compound, even on a
  // frame where the mixer leaves a bone alone
  const state = new Map<THREE.Bone, { base: THREE.Quaternion; wrote: THREE.Quaternion | null }>();
  for (const j of Object.values(map)) {
    const b = bones.get(j);
    if (b) state.set(b, { base: b.quaternion.clone(), wrote: null });
  }
  return (offsets) => {
    for (const [b, st] of state) {
      if (!st.wrote || !b.quaternion.equals(st.wrote)) st.base.copy(b.quaternion);
      b.quaternion.copy(st.base);
      st.wrote = null;
    }
    if (!offsets) return;
    for (const [key, off] of Object.entries(offsets)) {
      const b = off && bones.get(map[key] ?? ("" as Joint));
      if (!b || !off) continue;
      // the old rig's conventions: arms hung down (+z lifted the left arm out, -x raised an arm
      // forward), +x on the torso leaned forward, +z on a leg spread it
      if (key === "arm-left" || key === "arm-right") dq.setFromEuler(e.set(-(off.x ?? 0), 0, -(off.z ?? 0)));
      else if (key === "torso" || key === "head") dq.setFromEuler(e.set(-(off.x ?? 0), off.y ?? 0, off.z ?? 0));
      else dq.setFromEuler(e.set(-(off.x ?? 0), 0, -(off.z ?? 0)));
      b.quaternion.premultiply(dq);
      state.get(b)!.wrote = b.quaternion.clone();
    }
  };
}
