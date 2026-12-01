import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { GESTURES, HUMANOID_HEIGHT, humanoidPose, isHumanoid, prepareHumanoid } from "../src/view/humanoid";

/** a minimal Mixamo-style skeleton in T-pose, facing -Z with its left at -X (like the 100Avatars) */
function skeleton(prefix = "mixamorig") {
  const root = new THREE.Group();
  const bones: Record<string, THREE.Bone> = {};
  const mk = (name: string, x: number, y: number, parent?: THREE.Object3D) => {
    const b = new THREE.Bone();
    b.name = prefix + name;
    b.position.set(x, y, 0);
    (parent ?? root).add(b);
    bones[name] = b;
    return b;
  };
  const hips = mk("Hips", 0, 0.9);
  const s2 = mk("Spine2", 0, 0.1, mk("Spine1", 0, 0.1, mk("Spine", 0, 0.1, hips)));
  mk("Head", 0, 0.15, mk("Neck", 0, 0.1, s2));
  for (const [side, sx] of [["Left", -1], ["Right", 1]] as const) {
    mk(`${side}Hand`, sx * 0.25, 0, mk(`${side}ForeArm`, sx * 0.3, 0, mk(`${side}Arm`, sx * 0.1, 0, mk(`${side}Shoulder`, sx * 0.05, 0.1, s2))));
    mk(`${side}Foot`, 0, -0.4, mk(`${side}Leg`, 0, -0.4, mk(`${side}UpLeg`, sx * 0.1, -0.05, hips)));
  }
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.8, 0.2));
  body.position.y = 0.9;
  root.add(body);
  return { root, bones };
}

const play = (scene: THREE.Object3D, clips: THREE.AnimationClip[], name: string, at = 0.45) => {
  const mixer = new THREE.AnimationMixer(scene);
  const clip = clips.find((c) => c.name === name)!;
  mixer.clipAction(clip).play();
  mixer.setTime(clip.duration * at);
  scene.updateMatrixWorld(true);
};
const dir = (a: THREE.Object3D, b: THREE.Object3D) => b.getWorldPosition(new THREE.Vector3()).sub(a.getWorldPosition(new THREE.Vector3())).normalize();

describe("humanoid characters: generated animation", () => {
  it("recognises the Mixamo skeleton, with or without a name prefix", () => {
    expect(isHumanoid(skeleton().root)).toBe(true);
    expect(isHumanoid(skeleton("vis_char_058mixamorig").root)).toBe(true);
    expect(isHumanoid(new THREE.Group())).toBe(false);
  });

  it("generates every clip the run, the lobby and the shop play, plus the gestures", () => {
    const { clips } = prepareHumanoid(skeleton().root);
    const names = clips.map((c) => c.name);
    for (const n of ["idle", "sprint", "walk", "jump", "fall", "crouch", "sit", "die", "emote-yes", "emote-no", "interact-left", "interact-right", "attack-kick-right", "pick-up", ...GESTURES]) expect(names).toContain(n);
    // prefixed bone names still get their tracks
    const prefixed = prepareHumanoid(skeleton("vis_char_058mixamorig").root).clips.find((c) => c.name === "sprint")!;
    expect(prefixed.tracks.length).toBeGreaterThan(10);
  });

  it("stands at the old characters' height, facing +Z, feet on the ground", () => {
    const { scene } = prepareHumanoid(skeleton().root);
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene);
    expect(box.max.y - box.min.y).toBeCloseTo(HUMANOID_HEIGHT, 2);
    expect(box.min.y).toBeCloseTo(0, 3);
  });

  it("poses read right: arms hang at idle, the sprint pumps bent arms and swings the legs, a salute's forearm goes up", () => {
    const sk = skeleton();
    const { scene, clips } = prepareHumanoid(sk.root);
    const b = sk.bones;
    play(scene, clips, "idle");
    expect(dir(b.LeftArm!, b.LeftForeArm!).y).toBeLessThan(-0.9);
    expect(dir(b.RightArm!, b.RightForeArm!).y).toBeLessThan(-0.9);
    play(scene, clips, "sprint", 0.25);
    // a quarter into the stride: the left leg forward (+Z in the game), the right back
    expect(dir(b.LeftUpLeg!, b.LeftLeg!).z).toBeGreaterThan(0.4);
    expect(dir(b.RightUpLeg!, b.RightLeg!).z).toBeLessThan(-0.4);
    // elbows bent: the forearm points well away from the upper arm
    expect(dir(b.LeftArm!, b.LeftForeArm!).dot(dir(b.LeftForeArm!, b.LeftHand!))).toBeLessThan(0.5);
    play(scene, clips, "gesture-salute", 0.5);
    expect(dir(b.RightForeArm!, b.RightHand!).y).toBeGreaterThan(0.4);
    play(scene, clips, "gesture-flex", 0.5);
    expect(dir(b.LeftForeArm!, b.LeftHand!).y).toBeGreaterThan(0.6);
  });

  it("the celebration layered over running moves only the upper body", () => {
    const { clips } = prepareHumanoid(skeleton().root);
    const yes = clips.find((c) => c.name === "emote-yes")!;
    expect(yes.tracks.some((t) => /UpLeg|Leg\.|Hips/.test(t.name))).toBe(false);
    expect(yes.tracks.some((t) => /RightArm/.test(t.name))).toBe(true);
  });

  it("the pose layer adds the stumble and ride offsets without compounding", () => {
    const sk = skeleton();
    const { scene, clips } = prepareHumanoid(sk.root);
    const mixer = new THREE.AnimationMixer(scene);
    mixer.clipAction(clips.find((c) => c.name === "idle")!).play();
    const pose = humanoidPose(scene);
    const arm = sk.bones.LeftArm!;
    mixer.update(0.1);
    pose({ "arm-left": { x: -1.2, z: 0.6 } });
    const once = arm.quaternion.clone();
    // the mixer leaves the bone alone this frame (zero step): the same offset must not stack
    mixer.update(0);
    pose({ "arm-left": { x: -1.2, z: 0.6 } });
    expect(arm.quaternion.angleTo(once)).toBeLessThan(1e-6);
    mixer.update(0);
    pose();
    expect(arm.quaternion.angleTo(once)).toBeGreaterThan(0.3);
  });
});
