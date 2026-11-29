import * as THREE from "three";
import { Rng } from "../sim/rng";
import { KIT, bake, place, type AssetLibrary, type CharacterRig } from "./assets";
import { buildCloud, buildIsland, townhouse } from "./scenery";
import { SECTIONS } from "./sections";
import { Birds, animateLive, glowMaterial } from "./living";
import { buildBoard } from "./character";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/**
 * The lobby: the runner's rooftop hideout above Sky Town at golden hour. A wooden deck with a
 * sofa and a bookcase of reviewers, a desk with a laptop, a pinned study board, string lights,
 * the board leaning on a crate, and the town and floating islands behind.
 *
 * The character is never frozen: an activity scheduler picks something to do every few seconds
 * (look around, wave, stretch, check the study board, type at the desk, sit on the sofa, take in
 * the view, kick, hop, pick up a coin) and always returns to idle on the rug. Tapping the
 * character makes them wave.
 */

const CHAR = 2.75;
const F = 2.4; // furniture kit scale (kit units → metres next to the characters)
const HOME = new THREE.Vector2(0, 0.4);

type Step =
  | { t: "anim"; clip: string; dur: number; once?: boolean; speed?: number }
  | { t: "walk"; to: THREE.Vector2 }
  | { t: "face"; yaw: number; dur: number }
  | { t: "sit"; on: boolean }
  | { t: "fx"; kind: "coin" | "spark" };

function planks(): THREE.MeshStandardMaterial {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const g = c.getContext("2d")!;
  const rng = new Rng("deck");
  const tones = ["#b9844f", "#a8743f", "#c48f5a", "#9e6a3a", "#b47d48"];
  for (let i = 0; i < 8; i++) {
    g.fillStyle = rng.pick(tones);
    g.fillRect(i * 32, 0, 32, 256);
    g.fillStyle = "rgba(60,30,10,0.55)";
    g.fillRect(i * 32, 0, 2, 256);
    const cut = rng.next() * 256;
    g.fillRect(i * 32, cut, 32, 2);
    g.strokeStyle = "rgba(90,50,20,0.25)";
    for (let k = 0; k < 4; k++) {
      g.beginPath();
      const x = i * 32 + 6 + rng.next() * 20;
      g.moveTo(x, 0);
      g.bezierCurveTo(x + 4, 80, x - 4, 170, x + 2, 256);
      g.stroke();
    }
    g.fillStyle = "rgba(40,20,5,0.7)";
    g.fillRect(i * 32 + 14, cut - 8, 3, 3);
    g.fillRect(i * 32 + 14, cut + 6, 3, 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(5, 6);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 });
}

/** A corkboard of study notes: a timetable, a mind map, sticky notes and a photo. */
function studyBoard(): THREE.Mesh {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 340;
  const g = c.getContext("2d")!;
  g.fillStyle = "#6b4a2a";
  g.fillRect(0, 0, 512, 340);
  g.fillStyle = "#c99a62";
  g.fillRect(14, 14, 484, 312);
  const rng = new Rng("cork");
  for (let i = 0; i < 600; i++) {
    g.fillStyle = `rgba(110,70,30,${rng.next() * 0.25})`;
    g.fillRect(14 + rng.next() * 484, 14 + rng.next() * 312, 2, 2);
  }
  const note = (x: number, y: number, w: number, h: number, color: string, rot: number, lines: string[]) => {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.fillStyle = "rgba(0,0,0,0.25)";
    g.fillRect(4, 5, w, h);
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#333";
    g.font = "bold 20px sans-serif";
    lines.forEach((l, i) => g.fillText(l, 10, 30 + i * 24));
    g.fillStyle = "#d33";
    g.beginPath();
    g.arc(w / 2, 6, 6, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };
  note(30, 30, 170, 130, "#fff6c2", -0.05, ["EXAM DAY", "is coming!", "★ 20/day"]);
  note(220, 26, 140, 110, "#c6f1ff", 0.04, ["Verbal ✓", "Math ✓", "Gen Info"]);
  note(372, 40, 120, 120, "#ffd0e0", -0.03, ["best run", "1 km!", ":)"]);
  note(60, 190, 150, 110, "#d6ffc9", 0.03, ["review", "mistakes", "→ Sun"]);
  // a little mind map
  g.strokeStyle = "#7a3";
  g.lineWidth = 3;
  g.beginPath();
  g.arc(330, 240, 28, 0, Math.PI * 2);
  for (const [dx, dy] of [[-70, -30], [70, -20], [-60, 50], [60, 50]] as const) {
    g.moveTo(330 + dx * 0.4, 240 + dy * 0.4);
    g.lineTo(330 + dx, 240 + dy);
  }
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.53), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }));
  m.castShadow = true;
  return m;
}

export class LobbyView {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(46, 1, 0.1, 400);
  private rig: CharacterRig;
  private current = "";
  private steps: Step[] = [];
  private stepT = 0;
  private idleFor = 2.5;
  private lastActivity = "";
  private time = 0;
  private yaw = 0;
  private yawFrom = 0;
  private live: THREE.Object3D[] = [];
  private bulbs: THREE.Sprite[] = [];
  private birds: Birds;
  private sparkles: THREE.Points;
  private sparkleLife = 0;
  private raf = 0;
  private last = 0;
  private sitting = false;
  private rng = new Rng(String(Date.now()));
  private disposed = false;

  constructor(private canvas: HTMLCanvasElement, private lib: AssetLibrary, characterId: string, boardColor: string | null, quality: "low" | "medium" | "high") {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== "low", alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality === "high" ? 2 : 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = quality !== "low";
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.3;
    pmrem.dispose();

    const pal = SECTIONS.city[0]!.palette;
    this.scene.fog = new THREE.Fog(new THREE.Color(pal.horizon), 30, 160);
    this.scene.add(this.sky(pal.top, pal.horizon, pal.bottom, pal.sun));
    this.scene.add(new THREE.HemisphereLight(pal.hemiSky, pal.hemiGround, 1.5));
    const sun = new THREE.DirectionalLight(new THREE.Color("#ffd9a8"), 2.6);
    sun.position.set(-8, 10, -6); // low golden sun from behind-left: warm rim light on the character
    sun.castShadow = quality !== "low";
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight(new THREE.Color("#c8d8ff"), 0.9);
    fill.position.set(4, 5, 8); // soft front fill so the face reads
    this.scene.add(fill);

    this.buildHideout(boardColor);
    this.buildSkyline();

    this.rig = lib.character(characterId);
    this.rig.root.scale.setScalar(CHAR);
    this.rig.root.position.set(HOME.x, 0, HOME.y);
    this.rig.root.traverse((o) => ((o as THREE.Mesh).isMesh ? (o.castShadow = true) : null));
    this.scene.add(this.rig.root);
    this.play("idle", 0);

    this.birds = new Birds(12, 0x4a4a62);
    this.scene.add(this.birds.mesh);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(30 * 3), 3));
    this.sparkles = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffd76a, size: 0.12, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.sparkles.visible = false;
    this.scene.add(this.sparkles);

    this.last = performance.now();
    const loop = (now: number) => {
      if (this.disposed) return;
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - this.last) / 1000);
      if (dt < 1 / 45) return; // the lobby doesn't need more than ~40 fps
      this.last = now;
      this.frame(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  private sky(top: string, horizon: string, bottom: string, sun: string): THREE.Mesh {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { top: { value: new THREE.Color(top) }, horizon: { value: new THREE.Color(horizon) }, bottom: { value: new THREE.Color(bottom) }, sun: { value: new THREE.Color(sun) }, sunDir: { value: new THREE.Vector3(-0.6, 0.18, -1).normalize() } },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; uniform vec3 sun; uniform vec3 sunDir; varying vec3 vDir;
        void main(){ float h = vDir.y; vec3 c = h > 0.0 ? mix(horizon, top, pow(min(1.0, h * 1.5), 0.75)) : mix(horizon, bottom, min(1.0, -h * 3.0));
          float s = max(0.0, dot(normalize(vDir), normalize(sunDir)));
          c += sun * (pow(s, 400.0) * 1.6 + pow(s, 10.0) * 0.4);
          gl_FragColor = vec4(c, 1.0); }`,
    });
    return new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), mat);
  }

  private buildHideout(boardColor: string | null) {
    const lib = this.lib;
    const parts: THREE.Object3D[] = [];
    const P = (n: string, x: number, y: number, z: number, ry = 0, s: number | [number, number, number] = F) => {
      const o = place(lib, n, x, y, z, ry, s);
      parts.push(o);
      return o;
    };
    // the deck and the low brick parapet around the roof
    const deck = new THREE.Mesh(new THREE.PlaneGeometry(13, 14).rotateX(-Math.PI / 2), planks());
    deck.position.set(0, 0, 1.4);
    deck.receiveShadow = true;
    this.scene.add(deck);
    const brick = new THREE.MeshStandardMaterial({ color: "#c98d6a", roughness: 0.9 });
    const cap = new THREE.MeshStandardMaterial({ color: "#e8d3b0", roughness: 0.8 });
    for (const [w, x, z, ry] of [[13, 0, -5.4, 0], [10, -6.4, -0.6, Math.PI / 2], [10, 6.4, -0.6, Math.PI / 2]] as const) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 0.9, 0.35), brick);
      wall.position.set(x, 0.45, z);
      wall.rotation.y = ry;
      const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.12, 0.5), cap);
      top.position.set(x, 0.96, z);
      top.rotation.y = ry;
      parts.push(wall, top);
    }
    // the roof drops away below the deck
    const roof = new THREE.Mesh(new THREE.BoxGeometry(13.4, 6, 10.4), brick);
    roof.position.set(0, -3.02, -0.6);
    parts.push(roof);

    // left: the reading corner
    P("f:rugRectangle", -3.2, 0.01, -2.4, 0, F);
    P("f:loungeSofa", -3.3, 0, -3.3, 0, F);
    P("f:pillowBlue", -4.1, 0.55, -3.1, 0.2, F);
    P("f:pillow", -2.5, 0.55, -3.1, -0.3, F);
    P("f:bookcaseOpen", -5.5, 0, -4.6, 0, F);
    P("f:bookcaseOpenLow", -5.6, 0, -2.6, Math.PI / 2, F);
    for (const [x, y, z, r] of [[-5.85, 0.95, -4.55, 0], [-5.3, 0.95, -4.55, 0.3], [-5.6, 1.5, -4.55, 0], [-5.2, 0.45, -4.55, 0], [-5.7, 0.98, -2.6, 1.2]] as const) P("f:books", x, y, z, r, F);
    P("f:pottedPlant", -5.7, 0, -0.8, 0, F * 1.2);
    P("f:tableCoffee", -3.2, 0, -1.7, 0, F * 0.9);
    P("f:plantSmall2", -2.8, 0.52, -1.7, 0, F * 1.4);
    P("f:radio", -3.6, 0.52, -1.75, 0.3, F * 0.9);
    // right: the study desk
    P("f:desk", 3.2, 0, -4.4, 0, F);
    P("f:laptop", 3.1, 0.92, -4.45, 0, F);
    P("f:lampSquareTable", 4.2, 0.92, -4.5, 0, F);
    P("f:books", 2.3, 0.92, -4.5, 0.4, F);
    P("f:chairDesk", 3.1, 0, -3.4, Math.PI, F);
    P("f:speaker", 5.6, 0, -4.7, 0, F);
    P("f:pottedPlant", 5.7, 0, -2.9, 0.6, F * 1.1);
    P("f:coatRackStanding", 5.6, 0, -1.2, 0, F);
    // front corners: crates with the board leaning on them, boxes, a teddy
    P("p:crate", 3.9, 0, 1.0, 0.2, 2.0);
    P("p:crate", 4.9, 0, 0.9, -0.1, 2.0);
    P("p:crate-strong", 4.4, 1.0, 0.95, 0.4, 1.6);
    P("f:cardboardBoxOpen", -4.4, 0, 1.2, 0.5, F);
    P("f:cardboardBoxClosed", -4.9, 0, 0.6, -0.2, F);
    P("f:bear", -4.6, 0.67, 1.2, 0.5, F * 0.8);
    P("chimney", 5.4, 0, -5.0, 0, KIT);
    P("lantern", -6.2, 1.0, 1.8, 0, 1.6);
    P("lantern", 6.2, 1.0, 1.8, 0, 1.6);
    const group = new THREE.Group();
    for (const p of parts) group.add(p);
    for (const m of bake([group])) this.scene.add(m);

    // the round rug the character stands on
    const rug = place(lib, "f:rugRound", HOME.x, 0.012, HOME.y, 0, F * 1.3);
    this.scene.add(rug);
    if (boardColor) {
      const b = buildBoard(boardColor);
      b.scale.setScalar(1.3);
      b.position.set(3.5, 0.75, 1.55);
      b.rotation.set(-1.2, 0.3, 0.1);
      this.scene.add(b);
    }
    // the study board on the back wall
    const board = studyBoard();
    board.position.set(-0.6, 1.95, -5.2);
    this.scene.add(board);
    const legs = new THREE.MeshStandardMaterial({ color: "#6b4a2a" });
    for (const x of [-1.5, 0.3]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.0, 0.12), legs);
      leg.position.set(x, 1.0, -5.22);
      this.scene.add(leg);
    }
    // string lights across the back of the deck
    const wire: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const x = -6.2 + t * 12.4;
      const y = 3.5 - Math.sin(t * Math.PI) * 0.7;
      wire.push(new THREE.Vector3(x, y, -4.9 + Math.sin(t * Math.PI) * 0.5));
    }
    this.scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(wire), new THREE.LineBasicMaterial({ color: 0x3a2a1a })));
    for (const x of [-6.2, 6.2]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.6), legs);
      pole.position.set(x, 1.8, -4.9);
      this.scene.add(pole);
    }
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe0a0 });
    wire.forEach((p, i) => {
      if (i === 0 || i === wire.length - 1) return;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), bulbMat);
      bulb.position.copy(p).add(new THREE.Vector3(0, -0.1, 0));
      this.scene.add(bulb);
      const glow = new THREE.Sprite(glowMaterial());
      glow.position.copy(bulb.position);
      glow.scale.setScalar(0.9);
      glow.userData.phase = i * 1.7;
      this.scene.add(glow);
      this.bulbs.push(glow);
    });
    // a pennant on a pole, fluttering
    const flag = place(lib, "p:flag", -6.1, 1.0, -4.9, 0.4, 2.4);
    flag.userData.anim = "sway";
    flag.userData.phase = 1;
    this.scene.add(flag);
    this.live.push(flag);
  }

  private buildSkyline() {
    const lib = this.lib;
    const rng = new Rng("skyline");
    const parts: THREE.Object3D[] = [];
    // rows of rooftops below and behind the deck, the town falling away toward the islands
    for (let row = 0; row < 3; row++) {
      const z = -12 - row * 9;
      const y = -5 - row * 3;
      for (let x = -26 + rng.next() * 4; x < 26; x += 7 + rng.next() * 3) {
        const h = townhouse(lib, rng, rng.int(1, 2), rng.int(2, 3), "+x");
        h.position.set(x, y, z);
        h.rotation.y = -Math.PI / 2;
        parts.push(h);
        if (rng.next() < 0.35) parts.push(place(lib, rng.pick(["tree", "tree-high-round", "tree-high"]), x + 4.5, y, z + 2, 0, KIT));
      }
    }
    parts.push(place(lib, "windmill", 18, -14, -48, 0.6, KIT * 1.4));
    const group = new THREE.Group();
    for (const p of parts) group.add(p);
    for (const m of bake([group], { castShadow: false })) this.scene.add(m);
    for (let i = 0; i < 6; i++) {
      const isl = buildIsland(lib, i + 20);
      isl.position.set((i % 2 ? 1 : -1) * (24 + rng.next() * 30), -6 + rng.next() * 16, -60 - rng.next() * 60);
      isl.scale.setScalar(0.9 + rng.next() * 0.6);
      isl.userData.anim = "bob";
      isl.userData.phase = i;
      this.scene.add(isl);
      this.live.push(isl);
    }
    const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffd2b0, emissiveIntensity: 0.4 });
    for (let i = 0; i < 8; i++) {
      const c = buildCloud(rng, cloudMat);
      c.position.set(-80 + rng.next() * 160, 18 + rng.next() * 30, -70 - rng.next() * 80);
      c.scale.setScalar(1.2 + rng.next() * 1.4);
      c.userData.drift = 0.4 + rng.next() * 0.6;
      this.scene.add(c);
      this.live.push(c);
    }
  }

  // ---------- character ----------

  private play(name: string, fade = 0.25, once = false, speed = 1) {
    const next = this.rig.actions[name];
    if (!next) return;
    if (this.current === name && !once) return;
    const prev = this.rig.actions[this.current];
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = once;
    next.timeScale = speed;
    next.enabled = true;
    next.setEffectiveWeight(1);
    if (prev && prev !== next && fade > 0) next.crossFadeFrom(prev, fade, true);
    else if (prev && prev !== next) prev.stop();
    next.play();
    this.current = name;
  }

  /** Called when the player taps the character. */
  poke() {
    if (this.steps.length && this.steps[0]!.t === "walk") return;
    if (this.sitting) return;
    this.steps = [{ t: "face", yaw: 0, dur: 0.3 }, { t: "anim", clip: "emote-yes", dur: 1.4, once: true }, { t: "fx", kind: "spark" }];
    this.stepT = 0;
  }

  private plan(): Step[] {
    const home = HOME.clone();
    const back: Step[] = [{ t: "walk", to: home }, { t: "face", yaw: 0, dur: 0.5 }];
    const options: Record<string, () => Step[]> = {
      lookAround: () => [{ t: "face", yaw: 0.7, dur: 0.9 }, { t: "anim", clip: "idle", dur: 1.4 }, { t: "face", yaw: -0.8, dur: 1.2 }, { t: "anim", clip: "idle", dur: 1.2 }, { t: "face", yaw: 0, dur: 0.8 }],
      wave: () => [{ t: "anim", clip: "emote-yes", dur: 1.4, once: true }],
      stretch: () => [{ t: "anim", clip: "crouch", dur: 0.9, speed: 0.7 }, { t: "anim", clip: "emote-yes", dur: 1.5, once: true, speed: 0.6 }],
      studyBoard: () => [{ t: "walk", to: new THREE.Vector2(-0.6, -4.1) }, { t: "face", yaw: Math.PI, dur: 0.5 }, { t: "anim", clip: "interact-right", dur: 2.2 }, { t: "anim", clip: "emote-yes", dur: 1.2, once: true }, ...back],
      desk: () => [{ t: "walk", to: new THREE.Vector2(3.1, -3.5) }, { t: "face", yaw: Math.PI, dur: 0.5 }, { t: "anim", clip: "interact-left", dur: 3.2 }, { t: "anim", clip: "emote-no", dur: 1.0, once: true }, { t: "anim", clip: "interact-left", dur: 1.6 }, ...back],
      sofa: () => [{ t: "walk", to: new THREE.Vector2(-3.3, -2.5) }, { t: "face", yaw: 0, dur: 0.5 }, { t: "sit", on: true }, { t: "anim", clip: "sit", dur: 5.5 }, { t: "sit", on: false }, { t: "anim", clip: "crouch", dur: 0.4 }, ...back],
      view: () => [{ t: "walk", to: new THREE.Vector2(1.6, -4.5) }, { t: "face", yaw: Math.PI + 0.3, dur: 0.6 }, { t: "anim", clip: "idle", dur: 3.2 }, { t: "face", yaw: Math.PI - 0.4, dur: 1.2 }, { t: "anim", clip: "idle", dur: 1.5 }, ...back],
      kick: () => [{ t: "face", yaw: 0.5, dur: 0.4 }, { t: "anim", clip: "attack-kick-right", dur: 1.0, once: true }, { t: "fx", kind: "spark" }, { t: "face", yaw: 0, dur: 0.4 }],
      hop: () => [{ t: "anim", clip: "jump", dur: 0.7, once: true, speed: 1.4 }, { t: "anim", clip: "jump", dur: 0.7, once: true, speed: 1.4 }, { t: "anim", clip: "emote-yes", dur: 1.1, once: true }],
      pickup: () => [{ t: "walk", to: new THREE.Vector2(1.4, 0.6) }, { t: "anim", clip: "pick-up", dur: 1.2, once: true }, { t: "fx", kind: "coin" }, { t: "anim", clip: "emote-yes", dur: 1.1, once: true }, ...back],
    };
    const keys = Object.keys(options).filter((k) => k !== this.lastActivity);
    const pick = keys[Math.floor(this.rng.next() * keys.length)]!;
    this.lastActivity = pick;
    return options[pick]!();
  }

  private frame(dt: number) {
    this.time += dt;
    const root = this.rig.root;
    // run the current activity step by step
    if (!this.steps.length) {
      this.play("idle", 0.35);
      this.idleFor -= dt;
      if (this.idleFor <= 0) {
        this.steps = this.plan();
        this.stepT = 0;
        this.idleFor = 2.5 + this.rng.next() * 3.5;
      }
    } else {
      const s = this.steps[0]!;
      const startStep = this.stepT === 0;
      this.stepT += dt;
      let done = false;
      switch (s.t) {
        case "anim":
          if (startStep) this.play(s.clip, 0.25, !!s.once, s.speed ?? 1);
          done = this.stepT >= s.dur;
          break;
        case "face":
          if (startStep) this.yawFrom = this.yaw;
          this.yaw = THREE.MathUtils.lerp(this.yawFrom, s.yaw, THREE.MathUtils.smootherstep(this.stepT / s.dur, 0, 1));
          if (this.current !== "idle" && this.current !== "walk") this.play("idle", 0.3);
          done = this.stepT >= s.dur;
          break;
        case "walk": {
          const pos = new THREE.Vector2(root.position.x, root.position.z);
          const d = s.to.clone().sub(pos);
          if (d.length() < 0.06) {
            done = true;
            break;
          }
          this.play("walk", 0.2);
          const target = Math.atan2(d.x, d.y);
          let diff = target - this.yaw;
          diff = Math.atan2(Math.sin(diff), Math.cos(diff));
          this.yaw += diff * Math.min(1, dt * 8);
          const step = Math.min(d.length(), dt * 1.6);
          d.normalize().multiplyScalar(step);
          root.position.x += d.x;
          root.position.z += d.y;
          break;
        }
        case "sit":
          this.sitting = s.on;
          done = true;
          break;
        case "fx":
          this.burst(s.kind === "coin" ? 0xffd76a : 0x9ff0ff);
          done = true;
          break;
      }
      if (done) {
        this.steps.shift();
        this.stepT = 0;
      }
    }
    // seated on the sofa cushions, otherwise on the deck
    root.position.y = THREE.MathUtils.damp(root.position.y, this.sitting ? 0.42 : 0, 10, dt);
    root.rotation.y = this.yaw;
    // a gentle breath and weight shift while idle so the pose is never frozen
    const idle = this.current === "idle";
    root.rotation.z = idle ? Math.sin(this.time * 0.9) * 0.025 : 0;
    this.rig.mixer.update(dt);
    this.rig.pose();

    for (const o of this.live) {
      if (o.userData.drift) {
        o.position.x += (o.userData.drift as number) * dt;
        if (o.position.x > 90) o.position.x = -90;
      } else animateLive(o, this.time);
    }
    for (const b of this.bulbs) b.material.opacity = 1;
    this.bulbs.forEach((b) => b.scale.setScalar(0.85 + Math.sin(this.time * 3 + (b.userData.phase as number)) * 0.08));
    this.birds.update(this.time, -60);
    if (this.sparkleLife > 0) {
      this.sparkleLife -= dt;
      const pos = this.sparkles.geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + dt * (0.6 + (i % 5) * 0.3));
      pos.needsUpdate = true;
      (this.sparkles.material as THREE.PointsMaterial).opacity = Math.max(0, this.sparkleLife);
      this.sparkles.visible = this.sparkleLife > 0;
    }

    // camera: a slow, breathing drift around the hero shot
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (this.canvas.width !== Math.floor(w * this.renderer.getPixelRatio()) || this.canvas.height !== Math.floor(h * this.renderer.getPixelRatio())) {
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / Math.max(1, h);
      this.camera.fov = this.camera.aspect < 0.7 ? 52 : 40;
      this.camera.updateProjectionMatrix();
    }
    const portrait = this.camera.aspect < 0.7;
    this.camera.position.set(Math.sin(this.time * 0.12) * 0.4, portrait ? 2.3 : 2.2, portrait ? 7.4 : 6.6);
    this.camera.lookAt(Math.sin(this.time * 0.12) * 0.15, portrait ? 1.45 : 1.4, -0.8);
    this.renderer.render(this.scene, this.camera);
  }

  private burst(color: number) {
    const pos = this.sparkles.geometry.getAttribute("position") as THREE.BufferAttribute;
    const r = this.rig.root.position;
    for (let i = 0; i < pos.count; i++) pos.setXYZ(i, r.x + (Math.random() - 0.5) * 1.2, 1.2 + Math.random() * 1.2, r.z + (Math.random() - 0.5) * 1.2);
    pos.needsUpdate = true;
    (this.sparkles.material as THREE.PointsMaterial).color.set(color);
    this.sparkleLife = 1;
    this.sparkles.visible = true;
  }

  /** Where the character is on screen (0..1), for tap detection. */
  hitTest(nx: number, ny: number): boolean {
    const p = this.rig.root.position.clone().add(new THREE.Vector3(0, 1.0, 0)).project(this.camera);
    const sx = (p.x + 1) / 2;
    const sy = (1 - p.y) / 2;
    return Math.abs(sx - nx) < 0.14 && Math.abs(sy - ny) < 0.2;
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.renderer.dispose();
  }
}
