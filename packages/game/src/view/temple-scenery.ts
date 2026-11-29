import * as THREE from "three";
import { Rng } from "../sim/rng";
import { KIT, bake, place, type AssetLibrary } from "./assets";
import { TILE } from "./scenery";

const HALF = 4.5; // path spans x -4.5..4.5

let slab: THREE.MeshStandardMaterial | null = null;
let slabGeo: THREE.PlaneGeometry | null = null;

/** Mossy ancient stone slabs, hand-painted at runtime (no image file). */
export function slabMaterial(): THREE.MeshStandardMaterial {
  if (slab) return slab;
  const S = 512;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.fillStyle = "#4f5a3c";
  g.fillRect(0, 0, S, S);
  const rng = new Rng("slab");
  const tones = ["#a39a84", "#968d77", "#aea58e", "#8e8a72", "#9fa088", "#b1a78f"];
  const rows = 4;
  const rh = S / rows;
  for (let r = 0; r < rows; r++) {
    let x = r % 2 ? -rh * 0.6 : 0;
    while (x < S) {
      const w = rh * (1 + rng.next() * 0.8);
      const pad = 5;
      const draw = (ox: number) => {
        g.beginPath();
        g.roundRect(x + pad + ox, r * rh + pad, w - pad * 2, rh - pad * 2, 10 + rng.next() * 8);
        g.fillStyle = rng.pick(tones);
        g.fill();
        // weathering: cracks, chips and moss
        const grad = g.createLinearGradient(x + ox, r * rh, x + ox + w, r * rh + rh);
        grad.addColorStop(0, "rgba(255,250,230,0.25)");
        grad.addColorStop(1, "rgba(30,40,20,0.3)");
        g.fillStyle = grad;
        g.fill();
        for (let m = 0; m < 3; m++) {
          g.fillStyle = `rgba(${90 + rng.int(0, 30)},${120 + rng.int(0, 30)},${50 + rng.int(0, 20)},${0.25 + rng.next() * 0.3})`;
          g.beginPath();
          g.ellipse(x + ox + rng.next() * w, r * rh + rng.next() * rh, 6 + rng.next() * 18, 4 + rng.next() * 10, rng.next() * 3, 0, Math.PI * 2);
          g.fill();
        }
        if (rng.next() < 0.5) {
          g.strokeStyle = "rgba(40,40,30,0.45)";
          g.lineWidth = 2;
          g.beginPath();
          let cx = x + ox + w * 0.3;
          let cy = r * rh + rh * 0.2;
          g.moveTo(cx, cy);
          for (let k = 0; k < 4; k++) {
            cx += (rng.next() - 0.3) * 30;
            cy += rng.next() * 25;
            g.lineTo(cx, cy);
          }
          g.stroke();
        }
      };
      draw(0);
      if (x + w > S) draw(-S);
      x += w;
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  slab = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 });
  return slab;
}

const woods: THREE.MeshStandardMaterial[] = [];
let rope: THREE.MeshStandardMaterial | null = null;
let plankGeo: THREE.BoxGeometry | null = null;
function woodMaterial(i: 0 | 1): THREE.MeshStandardMaterial {
  if (!woods.length) woods.push(new THREE.MeshStandardMaterial({ color: "#a0703f", roughness: 0.9 }), new THREE.MeshStandardMaterial({ color: "#7d5430", roughness: 0.9 }));
  return woods[i]!;
}
function ropeMaterial(): THREE.MeshStandardMaterial {
  return (rope ??= new THREE.MeshStandardMaterial({ color: "#d8c08a", roughness: 1 }));
}
function plankGeometry(): THREE.BoxGeometry {
  return (plankGeo ??= new THREE.BoxGeometry(HALF * 2 + 0.4, 0.22, 1.1));
}

function slabGeometry(): THREE.PlaneGeometry {
  if (!slabGeo) {
    slabGeo = new THREE.PlaneGeometry(HALF * 2, TILE);
    slabGeo.rotateX(-Math.PI / 2);
    const uv = slabGeo.getAttribute("uv") as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 9);
  }
  return slabGeo;
}

/** One 40 m stretch of jungle ruins: stone path on a cliff spine, jungle and ruins on both sides. */
export function buildTempleTile(lib: AssetLibrary, variant: number, quality: "low" | "medium" | "high"): THREE.Group {
  const rng = new Rng(`temple-${variant}`);
  const parts: THREE.Object3D[] = [];
  const bridge = variant % 4 === 3;
  if (bridge) {
    // rope-and-plank bridge over a chasm
    const rng2 = new Rng(`planks-${variant}`);
    for (let z = 0.7; z < TILE; z += 1.35) {
      const plank = new THREE.Mesh(plankGeometry(), rng2.next() < 0.5 ? woodMaterial(0) : woodMaterial(1));
      plank.position.set((rng2.next() - 0.5) * 0.3, -0.12, z);
      plank.rotation.y = (rng2.next() - 0.5) * 0.06;
      parts.push(plank);
    }
    // side beams and rope rails
    for (const side of [-1, 1]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.4, TILE), woodMaterial(1));
      beam.position.set(side * (HALF + 0.1), -0.3, TILE / 2);
      parts.push(beam);
      for (let z = 4; z < TILE; z += 8) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.5, 0.25), woodMaterial(1));
        post.position.set(side * (HALF + 0.15), 0.6, z);
        parts.push(post);
      }
      const rope = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, TILE), ropeMaterial());
      rope.position.set(side * (HALF + 0.15), 1.2, TILE / 2);
      parts.push(rope);
    }
    for (const side of [-1, 1]) for (const z of [0.5, TILE - 0.5]) parts.push(place(lib, "t:statue_column", side * (HALF + 0.3), -1, z, 0, [KIT, KIT * 1.4, KIT]));
  } else {
    const path = new THREE.Mesh(slabGeometry(), slabMaterial());
    path.position.set(0, 0.02, TILE / 2);
    parts.push(path);
    // cliff spine under the path and crumbling edges
    for (let z = 2; z < TILE; z += 4) {
      for (const side of [-1, 1]) {
        parts.push(place(lib, "t:cliff_block_rock", side * 3.5, -4, z, rng.int(0, 3) * (Math.PI / 2), [4, 4, 4.2]));
        parts.push(place(lib, "t:cliff_block_rock", side * 3.5, -8, z, 0, [4, 4, 4.2]));
        if (rng.next() < 0.5) parts.push(place(lib, rng.next() < 0.5 ? "t:rock_smallA" : "t:rock_largeA", side * (HALF + 0.2), 0, z + rng.next() * 2, rng.next() * 6, 2 + rng.next() * 1.5));
      }
    }
    // jungle and ruins on both sides
    for (const side of [-1, 1]) {
      for (let z = 3 + rng.next() * 4; z < TILE; z += 5 + rng.next() * 5) {
        const x = side * (HALF + 2.2 + rng.next() * 7);
        const pick = rng.next();
        if (pick < 0.4) parts.push(place(lib, rng.pick(["t:tree_palmTall", "t:tree_palmDetailedTall", "t:tree_palmBend", "t:tree_fat_darkh", "t:tree_detailed_dark"]), x, -0.3, z, rng.next() * 6, 4 + rng.next() * 3));
        else if (pick < 0.6) parts.push(place(lib, rng.pick(["t:statue_column", "t:statue_columnDamaged", "t:statue_obelisk"]), x, -0.2, z, rng.next() * 6, 4 + rng.next() * 2));
        else if (pick < 0.75 && quality !== "low") parts.push(place(lib, rng.pick(["t:statue_head", "t:statue_block", "t:stone_tallA", "t:stone_tallC"]), x, -0.2, z, rng.next() * 6, 4.5));
        else parts.push(place(lib, rng.pick(["t:plant_bushLarge", "t:plant_bushDetailed", "t:grass_large", "t:grass_leafsLarge"]), x, -0.1, z, rng.next() * 6, 3 + rng.next() * 2));
        if (quality !== "low" && rng.next() < 0.5) parts.push(place(lib, rng.pick(["t:flower_redA", "t:flower_yellowA", "t:mushroom_redGroup", "t:grass_leafsLarge"]), side * (HALF + 0.9 + rng.next()), 0, z + 1.5, rng.next() * 6, 2.2));
      }
      // jungle floor islands so plants don't float
      for (let z = 4; z < TILE; z += 8) parts.push(place(lib, "t:cliff_top_rock", side * (HALF + 5.5), -1.2, z, 0, [9, 1.4, 8.5]));
    }
  }
  const group = new THREE.Group();
  for (const p of parts) group.add(p);
  const out = new THREE.Group();
  for (const m of bake([group])) out.add(m);
  return out;
}

/** The dead end straight ahead at a corner: a cliff wall with ruins, shown until the runner turns. */
export function buildDeadEnd(lib: AssetLibrary, dir: "left" | "right"): THREE.Group {
  const g = new THREE.Group();
  const parts: THREE.Object3D[] = [];
  // the corner platform itself and the wall beyond it
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2).rotateX(-Math.PI / 2), slabMaterial());
  floor.position.set(0, 0.03, HALF);
  parts.push(floor);
  for (let x = -6; x <= 6; x += 4) parts.push(place(lib, "t:cliff_large_rock", x, -2, HALF * 2 + 2.5, 0, [4.2, 7, 4]));
  parts.push(place(lib, "t:statue_head", dir === "left" ? -2.5 : 2.5, 0, HALF * 2 + 0.5, Math.PI, 5));
  // the far side of the corner, opposite the turn
  const away = dir === "left" ? -1 : 1;
  for (let z = 0; z <= HALF * 2; z += 4) parts.push(place(lib, "t:cliff_large_rock", away * (HALF + 2), -2, z, 0, [4, 6.5, 4.2]));
  // torches mark the way to turn
  const turnSide = -away;
  for (const z of [1, HALF * 2 - 1]) parts.push(place(lib, "t:campfire_stones", turnSide * (HALF - 0.4), 0, z, 0, 1.8));
  for (const p of parts) g.add(p);
  return g;
}
