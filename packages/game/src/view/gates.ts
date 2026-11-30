import * as THREE from "three";
import type { Choice } from "@app/contracts";
import { LANE_WIDTH, laneX } from "../sim/constants";

/**
 * Answer gates drawn in the world: the question on a big billboard over the track, and each answer
 * on its own sign standing in its lane. You answer by running through a sign. The signs are cheap
 * canvas textures (one per gate), so a gate costs a handful of draw calls.
 */

const FONT = "Fredoka, Inter, system-ui, sans-serif";
/** billboard texture height (1024 wide): a wide, slim board that sits just above the signs */
const BB_H = 300;
const INK = "#1d2147";
const LANE_COLORS = ["#7C6CF2", "#2BB8A6", "#F2994A"];

/** plain text for a sign: markdown and inline maths markers removed */
export function signText(s: string): string {
  return s
    .replace(/\$\$?([^$]*)\$\$?/g, "$1")
    .replace(/\\(?:frac)\{([^}]*)\}\{([^}]*)\}/g, "$1/$2")
    .replace(/\\[a-zA-Z]+/g, "")
    .replace(/[*_`#>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > width && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

/** the largest font size (from `max` down) at which the text fits the box in at most `maxLines` lines */
function fit(ctx: CanvasRenderingContext2D, text: string, w: number, h: number, max: number, min: number, maxLines: number, weight = 700) {
  for (let size = max; size >= min; size -= 2) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    const lines = wrap(ctx, text, w);
    if (lines.length <= maxLines && lines.length * size * 1.18 <= h) return { size, lines };
  }
  ctx.font = `${weight} ${min}px ${FONT}`;
  let lines = wrap(ctx, text, w);
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    lines[maxLines - 1] = lines[maxLines - 1]!.replace(/\s*\S*$/, "…");
  }
  return { size: min, lines };
}

function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function texture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function billboardTexture(prompt: string, topic: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = BB_H;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#1d2147";
  rounded(ctx, 0, 0, 1024, BB_H, 46);
  ctx.fill();
  ctx.fillStyle = "#FBF7EF";
  rounded(ctx, 16, 16, 992, BB_H - 32, 32);
  ctx.fill();
  // topic tab
  ctx.font = `800 30px ${FONT}`;
  const tab = signText(topic).toUpperCase().slice(0, 34);
  const tw = ctx.measureText(tab).width + 40;
  ctx.fillStyle = "#7C6CF2";
  rounded(ctx, 512 - tw / 2, 28, tw, 44, 22);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(tab, 512, 51);
  ctx.fillStyle = INK;
  const { size, lines } = fit(ctx, signText(prompt), 940, BB_H - 110, 64, 26, 3, 800);
  const top = 80 + (BB_H - 100 - lines.length * size * 1.18) / 2 + size * 0.59;
  lines.forEach((l, i) => ctx.fillText(l, 512, top + i * size * 1.18));
  return texture(c);
}

function answerTexture(text: string, lane: number, state: "idle" | "right" | "wrong" = "idle"): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 340;
  const ctx = c.getContext("2d")!;
  const edge = state === "right" ? "#2BB86A" : state === "wrong" ? "#E5484D" : LANE_COLORS[lane]!;
  ctx.fillStyle = edge;
  rounded(ctx, 0, 0, 512, 340, 40);
  ctx.fill();
  ctx.fillStyle = state === "right" ? "#E9FBEF" : state === "wrong" ? "#FDECEC" : "#FBF7EF";
  rounded(ctx, 14, 14, 484, 312, 30);
  ctx.fill();
  // letter badge
  ctx.fillStyle = edge;
  ctx.beginPath();
  ctx.arc(256, 62, 40, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 52px ${FONT}`;
  ctx.fillText(state === "right" ? "✓" : state === "wrong" ? "✗" : String.fromCharCode(65 + lane), 256, 66);
  ctx.fillStyle = INK;
  const { size, lines } = fit(ctx, signText(text), 452, 210, 64, 24, 4, 700);
  const top = 110 + (216 - lines.length * size * 1.18) / 2 + size * 0.59;
  lines.forEach((l, i) => ctx.fillText(l, 256, top + i * size * 1.18));
  return c;
}

const POST = new THREE.MeshStandardMaterial({ color: 0x2a2f55, roughness: 0.5, metalness: 0.4 });
const LEG = new THREE.MeshStandardMaterial({ color: 0x3a4070, roughness: 0.6, metalness: 0.3 });
const LIGHT = new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffd36b, emissiveIntensity: 1.4 });
const postGeo = new THREE.BoxGeometry(0.34, 1, 0.34);
const legGeo = new THREE.CylinderGeometry(0.06, 0.06, 1, 8);
const bulbGeo = new THREE.SphereGeometry(0.12, 10, 8);

export interface AnswerSign {
  lane: number;
  group: THREE.Group;
  canvasText: string;
  material: THREE.MeshBasicMaterial;
  /** 0 = standing; > 0 seconds since it was smashed */
  broken: number;
  spin: THREE.Vector3;
  vel: THREE.Vector3;
}

/** the gate: a billboard with the question and an answer sign per lane */
export function buildAnswerGate(prompt: string, topic: string, choicesByLane: (Choice | null)[]): THREE.Group {
  const g = new THREE.Group();
  const own: THREE.Material[] = [];
  // the billboard stands just behind the signs, high over the track, on two posts outside the lanes
  // (low, like a shop sign over the lanes: the chase camera looks down, so anything high is off screen)
  const board = new THREE.Group();
  board.name = "billboard";
  board.position.z = 4;
  const W = 3 * LANE_WIDTH + 1.0;
  const H = W * (BB_H / 1024);
  const BOTTOM = 3.05;
  const bbMat = new THREE.MeshBasicMaterial({ map: billboardTexture(prompt, topic), fog: false, toneMapped: false });
  bbMat.userData.ownTexture = true;
  own.push(bbMat);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W, H), bbMat);
  face.position.y = BOTTOM + H / 2;
  face.rotation.y = Math.PI;
  board.add(face);
  const back = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, H + 0.3, 0.25), POST);
  back.position.set(0, BOTTOM + H / 2, 0.16);
  board.add(back);
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(postGeo, POST);
    post.scale.y = BOTTOM + H;
    post.position.set(side * (W / 2 - 0.4), (BOTTOM + H) / 2, 0.3);
    board.add(post);
    // lamps along the top edge light up the board at night and in tunnels
    for (let k = 0; k < 3; k++) {
      const bulb = new THREE.Mesh(bulbGeo, LIGHT);
      bulb.position.set(side * (W / 2 - 0.6 - k * 1.4), BOTTOM + H + 0.22, -0.2);
      board.add(bulb);
    }
  }
  g.add(board);

  const signs: AnswerSign[] = [];
  choicesByLane.forEach((choice, lane) => {
    if (!choice) return;
    const sg = new THREE.Group();
    sg.position.set(laneX(lane), 0, 0);
    const canvas = answerTexture(choice.text, lane);
    const mat = new THREE.MeshBasicMaterial({ map: texture(canvas), fog: false, toneMapped: false, side: THREE.DoubleSide });
    mat.userData.ownTexture = true;
    own.push(mat);
    const SW = LANE_WIDTH - 0.25;
    const SH = SW * (340 / 512);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), mat);
    panel.position.y = 1.15 + SH / 2;
    panel.rotation.y = Math.PI;
    sg.add(panel);
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, LEG);
      leg.scale.y = 1.15 + SH * 0.5;
      leg.position.set(side * (SW / 2 - 0.15), leg.scale.y / 2, 0.04);
      sg.add(leg);
    }
    g.add(sg);
    signs.push({ lane, group: sg, canvasText: choice.text, material: mat, broken: 0, spin: new THREE.Vector3(), vel: new THREE.Vector3() });
  });
  g.userData.signs = signs;
  g.userData.ownMaterials = own;
  return g;
}

/** the runner went through a sign: it breaks loose and tumbles away; the right answer lights up green */
export function resolveGate(gate: THREE.Object3D, chosenLane: number, correctLane: number | null, speed = 15, rnd = Math.random) {
  gate.userData.resolvedAt = 0.0001;
  const signs = gate.userData.signs as AnswerSign[] | undefined;
  if (!signs) return;
  for (const s of signs) {
    const state = s.lane === correctLane ? "right" : s.lane === chosenLane ? "wrong" : "idle";
    if (state !== "idle") {
      s.material.map?.dispose();
      s.material.map = texture(answerTexture(s.canvasText, s.lane, state));
      s.material.needsUpdate = true;
    }
    if (s.lane === chosenLane) {
      s.broken = 0.0001;
      // kicked ahead of the runner and out to the side, so it never flies back into the camera
      const side = s.lane === 0 ? 1 : s.lane === 2 ? -1 : rnd() < 0.5 ? -1 : 1;
      s.vel.set(side * (5 + rnd() * 3), 6 + rnd() * 3, speed + 8 + rnd() * 4);
      s.spin.set((rnd() - 0.5) * 9, (rnd() - 0.5) * 6, (rnd() - 0.5) * 9);
    }
  }
}

/** tumbling broken signs */
export function animateGate(gate: THREE.Object3D, dt: number) {
  const signs = gate.userData.signs as AnswerSign[] | undefined;
  if (!signs) return;
  // once passed, the billboard swings up and away (the camera passes where it stood)
  if (gate.userData.resolvedAt) {
    const t = (gate.userData.resolvedAt += dt);
    const bb = gate.getObjectByName("billboard");
    if (bb) {
      const k = Math.min(1, t / 0.6);
      bb.position.y = k * k * 9;
      bb.rotation.x = -k * 1.1;
      bb.visible = k < 1;
    }
  }
  for (const s of signs) {
    if (!s.broken) continue;
    s.broken += dt;
    s.vel.y -= 22 * dt;
    s.group.position.addScaledVector(s.vel, dt);
    s.group.rotation.x += s.spin.x * dt;
    s.group.rotation.y += s.spin.y * dt;
    s.group.rotation.z += s.spin.z * dt;
    if (s.group.position.y < -2 || s.broken > 2) s.group.visible = false;
  }
}
