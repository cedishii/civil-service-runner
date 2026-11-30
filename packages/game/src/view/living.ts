import * as THREE from "three";
import { Rng } from "../sim/rng";

/**
 * Things that move in the world: flowing water, falling water, flickering torch flames, swaying
 * flags, bobbing skyships and flocks of birds. Shared materials are animated once per frame, so a
 * hundred torches cost the same as one.
 */

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let water: THREE.MeshStandardMaterial | null = null;
/** Calm water with drifting ripples (canals, rivers far below). */
export function waterMaterial(): THREE.MeshStandardMaterial {
  if (water) return water;
  const rng = new Rng("water");
  const tex = canvasTexture(256, 256, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, "#3f9fb0");
    grad.addColorStop(1, "#2f7f99");
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 90; i++) {
      g.strokeStyle = `rgba(220,250,255,${0.15 + rng.next() * 0.3})`;
      g.lineWidth = 1 + rng.next() * 2;
      const x = rng.next() * 256;
      const y = rng.next() * 256;
      const w = 10 + rng.next() * 30;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + w / 2, y - 3, x + w, y);
      g.stroke();
    }
  });
  water = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.92 });
  return water;
}

let falls: THREE.MeshBasicMaterial | null = null;
/** Falling water: streaks scrolling downwards, foam at the edges. */
export function waterfallMaterial(): THREE.MeshBasicMaterial {
  if (falls) return falls;
  const rng = new Rng("falls");
  const tex = canvasTexture(128, 256, (g) => {
    g.fillStyle = "#9fdcef";
    g.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 70; i++) {
      g.fillStyle = `rgba(255,255,255,${0.25 + rng.next() * 0.55})`;
      const x = rng.next() * 128;
      g.fillRect(x, rng.next() * 256, 1.5 + rng.next() * 3, 20 + rng.next() * 60);
    }
  });
  falls = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, fog: true });
  return falls;
}

let flame: THREE.SpriteMaterial | null = null;
/** A soft torch flame sprite (additive), flickered every frame. */
export function flameMaterial(): THREE.SpriteMaterial {
  if (flame) return flame;
  const tex = canvasTexture(64, 96, (g) => {
    const grad = g.createRadialGradient(32, 64, 2, 32, 56, 34);
    grad.addColorStop(0, "rgba(255,250,200,1)");
    grad.addColorStop(0.35, "rgba(255,190,70,0.95)");
    grad.addColorStop(0.7, "rgba(255,110,30,0.5)");
    grad.addColorStop(1, "rgba(255,60,10,0)");
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(32, 2);
    g.quadraticCurveTo(62, 60, 32, 94);
    g.quadraticCurveTo(2, 60, 32, 2);
    g.fill();
  });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  flame = new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  return flame;
}

let glow: THREE.SpriteMaterial | null = null;
export function glowMaterial(): THREE.SpriteMaterial {
  if (glow) return glow;
  const tex = canvasTexture(64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(255,200,120,0.6)");
    grad.addColorStop(1, "rgba(255,140,60,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  });
  glow = new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  return glow;
}

let mist: THREE.MeshBasicMaterial | null = null;
/** Low-lying mist in ravines: hides the bottom and gives depth. */
export function mistMaterial(): THREE.MeshBasicMaterial {
  if (mist) return mist;
  const rng = new Rng("mist");
  const tex = canvasTexture(256, 256, (g) => {
    for (let i = 0; i < 40; i++) {
      const x = rng.next() * 256;
      const y = rng.next() * 256;
      const r = 30 + rng.next() * 60;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, "rgba(255,255,255,0.35)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
  mist = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.8 });
  return mist;
}

/** A torch: flame sprite plus a faint glow. Marked so the view can flicker it. */
export function torchFlame(x: number, y: number, z: number, size = 1): THREE.Group {
  const g = new THREE.Group();
  const f = new THREE.Sprite(flameMaterial());
  f.scale.set(0.55 * size, 0.85 * size, 1);
  f.position.y = 0.3 * size;
  const h = new THREE.Sprite(glowMaterial());
  h.scale.setScalar(2.6 * size);
  h.position.y = 0.3 * size;
  g.add(h, f);
  g.position.set(x, y, z);
  g.userData.anim = "flame";
  g.userData.phase = (x * 13.1 + z * 7.7) % 6.28;
  return g;
}

/** Animates one live object (cloned per world stretch). */
export function animateLive(o: THREE.Object3D, time: number) {
  const ph = (o.userData.phase as number) ?? 0;
  switch (o.userData.anim) {
    case "flame": {
      const f = o.children[1]!;
      const s = 1 + Math.sin(time * 17 + ph) * 0.08 + Math.sin(time * 7.3 + ph * 2) * 0.06;
      f.scale.y = (o.userData.fy ??= f.scale.y) * s;
      break;
    }
    case "sway":
      o.rotation.z = Math.sin(time * 1.6 + ph) * 0.06;
      o.rotation.x = Math.sin(time * 1.1 + ph) * 0.03;
      break;
    case "bob":
      o.position.y = ((o.userData.baseY as number) ??= o.position.y) + Math.sin(time * 0.8 + ph) * 0.6;
      o.rotation.z = Math.sin(time * 0.6 + ph) * 0.04;
      break;
    case "spin":
      o.rotation.z = time * 0.6 + ph;
      break;
    case "flicker": {
      // a tired tube light: mostly on, with the odd stutter
      const k = Math.sin(time * 23 + ph * 7) + Math.sin(time * 3.1 + ph);
      o.visible = k > -1.6;
      break;
    }
    case "advert": {
      // an advert board cycling through its panels
      const n = o.children.length;
      const cur = Math.floor((time + ph) / 3) % n;
      o.children.forEach((c, i) => (c.visible = i === cur));
      break;
    }
    case "pass":
      // a train's lights rushing past in the next tunnel bore
      o.position.z = (((time * 38 + ph * 13) % 60) + 60) % 60 - 10;
      break;
  }
}

/** Shared material animation, once per frame. */
export function animateShared(time: number) {
  if (water?.map) water.map.offset.set(time * 0.01, time * 0.03);
  if (falls?.map) falls.map.offset.y = time * 1.6;
  if (mist?.map) mist.map.offset.x = time * 0.01;
}

/** A loose flock of birds circling in the distance (one draw call). */
export class Birds {
  readonly mesh: THREE.InstancedMesh;
  private data: { r: number; h: number; s: number; ph: number; cx: number; cz: number }[] = [];
  private dummy = new THREE.Object3D();
  constructor(count: number, color = 0x3a3a48) {
    const geo = new THREE.BufferGeometry();
    // a simple V of two wings
    geo.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, -0.9, 0.25, -0.2, -0.2, 0, 0.2, 0, 0, 0, 0.2, 0, 0.2, 0.9, 0.25, -0.2], 3));
    geo.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, fog: true }), count);
    this.mesh.frustumCulled = false;
    const rng = new Rng("birds");
    for (let i = 0; i < count; i++) {
      const flock = Math.floor(i / 6);
      this.data.push({ r: 6 + rng.next() * 8, h: 18 + flock * 5 + rng.next() * 4, s: 0.25 + rng.next() * 0.15, ph: rng.next() * 6.28, cx: (flock % 2 ? 1 : -1) * (30 + flock * 9), cz: 60 + flock * 50 });
    }
  }
  update(time: number, z: number) {
    this.data.forEach((b, i) => {
      const a = time * b.s + b.ph;
      const cz = z + ((b.cz - (z % 400) + 800) % 400) - 60;
      this.dummy.position.set(b.cx + Math.cos(a) * b.r, b.h + Math.sin(time * 0.7 + b.ph) * 0.8, cz + Math.sin(a) * b.r);
      this.dummy.rotation.set(0, -a, Math.sin(time * 9 + b.ph) * 0.5);
      this.dummy.scale.setScalar(1.2);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
