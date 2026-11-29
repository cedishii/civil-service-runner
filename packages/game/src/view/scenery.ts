import * as THREE from "three";
import { Rng } from "../sim/rng";
import { KIT, bake, place, type AssetLibrary } from "./assets";

export const TILE = 40;
const ROAD_HALF = 4.5; // road spans x -4.5..4.5 (three 3 m kit tiles)

/** Wall panels sit on a cell's +x face; this rotation moves them to another face. */
export const FACE: Record<"+x" | "-x" | "+z" | "-z", number> = { "+x": 0, "-x": Math.PI, "-z": Math.PI / 2, "+z": -Math.PI / 2 };

/**
 * A narrow storybook townhouse: `cols` cells along the road, one cell deep, 1–3 floors.
 * Stone ground floor, timber upper floors, gable roof, chimney, optional balcony.
 * `front` is the face that looks at the road.
 */
export function townhouse(lib: AssetLibrary, rng: Rng, cols: number, floors: number, front: "+x" | "-x"): THREE.Group {
  const g = new THREE.Group();
  const back = front === "+x" ? "-x" : "+x";
  const doorAt = rng.int(0, cols - 1);
  for (let f = 0; f < floors; f++) {
    const stone = f === 0;
    const pre = stone ? "wall" : "wall-wood";
    for (let i = 0; i < cols; i++) {
      const cx = 0.5 * KIT;
      const cz = (i + 0.5) * KIT;
      const y = f * KIT;
      let frontPiece: string;
      if (stone && i === doorAt) frontPiece = rng.next() < 0.5 ? `${pre}-door` : "wall-doorway-round";
      else frontPiece = rng.pick([`${pre}-window-shutters`, `${pre}-window-glass`, `${pre}-window-round`, `${pre}-window-shutters`]);
      g.add(place(lib, frontPiece, cx, y, cz, FACE[front]));
      g.add(place(lib, rng.next() < 0.3 ? `${pre}-window-glass` : pre, cx, y, cz, FACE[back]));
      if (i === 0) g.add(place(lib, rng.next() < 0.5 ? `${pre}-window-shutters` : pre, cx, y, cz, FACE["-z"]));
      if (i === cols - 1) g.add(place(lib, rng.next() < 0.5 ? `${pre}-window-round` : pre, cx, y, cz, FACE["+z"]));
      if (!stone && i === doorAt && rng.next() < 0.5) g.add(place(lib, "balcony-wall-fence", cx, y, cz, FACE[front]));
    }
  }
  // roof: ridge runs along the road, gable ends on the short sides
  const high = floors >= 2 && rng.next() < 0.5;
  for (let i = 0; i < cols; i++) {
    const name = cols === 1 ? (high ? "roof-high-point" : "roof-point") : i === 0 || i === cols - 1 ? (high ? "roof-high-gable-end" : "roof-gable-end") : high ? "roof-high-gable" : "roof-gable";
    const rot = i === 0 ? Math.PI / 2 : -Math.PI / 2;
    g.add(place(lib, name, 0.5 * KIT, floors * KIT, (i + 0.5) * KIT, cols === 1 ? 0 : rot));
  }
  const ci = rng.int(0, cols - 1);
  g.add(place(lib, "chimney", 0.5 * KIT, floors * KIT, (ci + 0.5) * KIT, FACE[back], [KIT, KIT * (high ? 1.25 : 0.8), KIT]));
  return g;
}

let cobble: THREE.MeshStandardMaterial | null = null;
let roadGeo: THREE.PlaneGeometry | null = null;

export function roadGeometry(): THREE.PlaneGeometry {
  if (!roadGeo) {
    roadGeo = new THREE.PlaneGeometry(ROAD_HALF * 2, TILE, 1, 1);
    roadGeo.rotateX(-Math.PI / 2);
    // repeat the texture: 2 across, 8 along a 40 m stretch
    const uv = roadGeo.getAttribute("uv") as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 13);
  }
  return roadGeo;
}

/**
 * Hand-painted cobblestones drawn at runtime: irregular rounded stones in warm sandstone tones,
 * darker mortar, a soft highlight and shadow on each stone, and faint lane dividers.
 */
export function cobbleMaterial(): THREE.MeshStandardMaterial {
  if (cobble) return cobble;
  const S = 512;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.fillStyle = "#8c7356";
  g.fillRect(0, 0, S, S);
  const rng = new Rng("cobble");
  const tones = ["#d8c09a", "#cfb48c", "#e2cfaa", "#c9ab80", "#dcc39b", "#bfa07a"];
  const rows = 9;
  const rh = S / rows;
  for (let r = 0; r < rows; r++) {
    let x = r % 2 ? -rh * 0.5 : 0;
    while (x < S) {
      const w = rh * (0.9 + rng.next() * 0.7);
      const pad = 3 + rng.next() * 2;
      const sx = x + pad;
      const sy = r * rh + pad;
      const sw = w - pad * 2;
      const sh = rh - pad * 2;
      const rad = Math.min(sw, sh) * (0.28 + rng.next() * 0.15);
      const draw = (ox: number) => {
        g.beginPath();
        g.roundRect(sx + ox, sy, sw, sh, rad);
        g.fillStyle = rng.pick(tones);
        g.fill();
        // soft bevel: highlight top-left, shade bottom-right
        const grad = g.createLinearGradient(sx + ox, sy, sx + ox + sw, sy + sh);
        grad.addColorStop(0, "rgba(255,250,235,0.35)");
        grad.addColorStop(0.5, "rgba(255,255,255,0)");
        grad.addColorStop(1, "rgba(60,40,20,0.28)");
        g.fillStyle = grad;
        g.fill();
      };
      draw(0);
      if (sx + sw > S) draw(-S); // wrap so the texture tiles seamlessly
      x += w;
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cobble = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0 });
  return cobble;
}

/** A floating grass plaza block whose top surface is at y = 0. */
function plaza(lib: AssetLibrary, x: number, z: number, tall = false): THREE.Object3D {
  return place(lib, tall ? "p:block-grass-large-tall" : "p:block-grass-overhang-large", x, tall ? -6 : -3, z, 0, KIT);
}

/** Builds one 40 m stretch of world (road, causeway, kerbs, lanterns, plazas, houses, props) as a few baked meshes. */
export function buildTile(lib: AssetLibrary, variant: number, quality: "low" | "medium" | "high"): THREE.Group {
  const rng = new Rng(`tile-${variant}`);
  const parts: THREE.Object3D[] = [];
  const rows = Math.round(TILE / KIT); // 13
  const zs = TILE / rows;
  const bridge = variant % 3 === 2; // every third stretch is a timber bridge
  if (bridge) {
    // planks at a believable size: 1.5 m boards, six across
    const pr = Math.round(TILE / 1.5);
    for (let r = 0; r < pr; r++) for (let c = 0; c < 6; c++) parts.push(place(lib, "planks", (c - 2.5) * 1.5, 0, (r + 0.5) * (TILE / pr), 0, [1.5, 1.5, TILE / pr]));
  } else {
    const road = new THREE.Mesh(roadGeometry(), cobbleMaterial());
    road.position.set(0, 0.02, TILE / 2);
    parts.push(road);
  }
  for (let r = 0; r < rows; r++) {
    const z = (r + 0.5) * zs;
    // causeway walls dropping away below the road
    for (const side of [-1, 1]) {
      const face = side > 0 ? FACE["+x"] : FACE["-x"];
      parts.push(place(lib, bridge ? "wall-wood" : "wall", side * KIT, -KIT, z, face, [KIT, KIT, zs]));
      if (!bridge) parts.push(place(lib, "wall", side * KIT, -2 * KIT, z, face, [KIT, KIT, zs]));
      // kerb: low fence or hedge
      if (r % 2 === 0) parts.push(place(lib, bridge ? "fence" : rng.next() < 0.5 ? "fence" : "fence", side * KIT, 0, z, face, [KIT, KIT * 0.75, zs]));
    }
  }
  // stone piers under timber bridges
  if (bridge) for (const z of [8, 32]) for (const side of [-1, 1]) parts.push(place(lib, "pillar-stone", side * 3.6, -9, z, 0, [KIT * 1.6, KIT * 3, KIT * 1.6]));
  // lanterns, alternating sides
  for (let z = 5; z < TILE; z += 10) {
    const side = (Math.round(z / 10) + variant) % 2 === 0 ? 1 : -1;
    parts.push(place(lib, "lantern", side * (ROAD_HALF - 0.4), 0, z, 0, 2.7));
  }
  if (!bridge) {
    // grass plazas on both sides, with townhouses facing the road
    for (const side of [-1, 1]) {
      for (let z = 3.1; z < TILE; z += 6.24) {
        parts.push(plaza(lib, side * 7.6, z));
        if (quality !== "low") parts.push(plaza(lib, side * 13.8, z, rng.next() < 0.3));
      }
      let z = rng.next() * 3;
      while (z < TILE - 6) {
        const cols = rng.int(1, 3);
        const floors = rng.int(1, 3);
        const h = townhouse(lib, rng, cols, floors, side > 0 ? "-x" : "+x");
        // buildings at a scale that stands up to the characters (3.9 m floors)
        const HS = 1.3;
        const x0 = side > 0 ? 6.2 : -6.2 - KIT * HS;
        h.scale.setScalar(HS);
        h.position.set(x0, 0, z);
        parts.push(h);
        // something between houses: tree, stall, fountain or hedge
        const gapZ = z + cols * KIT * HS + 1.6;
        const pick = rng.next();
        if (pick < 0.35) parts.push(place(lib, rng.pick(["tree", "tree-high", "tree-crooked", "tree-high-round"]), side * 7.6, 0, gapZ, rng.next() * 6, KIT * 1.3));
        else if (pick < 0.6) parts.push(place(lib, rng.pick(["stall-red", "stall-green", "stall"]), side * 7.0, 0, gapZ, side > 0 ? Math.PI : 0, KIT * 1.1));
        else if (pick < 0.75 && quality !== "low") parts.push(place(lib, "fountain-round-detail", side * 8.0, 0, gapZ, 0, KIT * 1.15));
        else parts.push(place(lib, rng.pick(["hedge", "hedge-large"]), side * 6.4, 0, gapZ, FACE["+z"], KIT));
        if (quality !== "low" && rng.next() < 0.6) parts.push(place(lib, rng.pick(["p:flowers", "p:flowers-tall", "p:grass", "p:plant", "p:mushrooms"]), side * (5.4 + rng.next()), 0, gapZ + 1.2, rng.next() * 6, KIT * 0.9));
        z = gapZ + 2.4;
      }
      // a second, taller row behind the street: depth and a layered skyline
      if (quality !== "low") {
        let rz = rng.next() * 4;
        while (rz < TILE - 6) {
          const cols = rng.int(2, 3);
          const h = townhouse(lib, rng, cols, rng.int(3, 4), side > 0 ? "-x" : "+x");
          h.scale.setScalar(1.4);
          h.position.set(side > 0 ? 10.8 : -10.8 - KIT * 1.4, 0, rz);
          parts.push(h);
          rz += cols * KIT * 1.4 + 0.4 + rng.next() * 2.5;
        }
        for (let k = 0; k < 2; k++) parts.push(place(lib, rng.pick(["tree-high", "tree-high-round", "p:tree-pine"]), side * (17.5 + rng.next() * 4), 0, 4 + rng.next() * 32, rng.next() * 6, KIT * (1.5 + rng.next() * 0.5)));
      }
      // kerbside life: barrels, crates, benches and flower pots by the doors
      for (let kz = 2 + rng.next() * 4; kz < TILE - 2; kz += 6 + rng.next() * 5) {
        const pick = rng.next();
        const kx = side * (5.5 + rng.next() * 0.3);
        if (pick < 0.35) {
          parts.push(place(lib, "p:barrel", kx, 0, kz, rng.next() * 6, 1.6));
          parts.push(place(lib, "p:crate", kx, 0, kz + 0.9, rng.next(), 1.5));
          if (rng.next() < 0.5) parts.push(place(lib, "p:crate", kx, 0.75, kz + 0.9, rng.next(), 1.3));
        } else if (pick < 0.6) parts.push(place(lib, "stall-bench", kx + side * 0.2, 0, kz, side > 0 ? Math.PI : 0, KIT * 0.9));
        else if (pick < 0.8 && quality !== "low") parts.push(place(lib, rng.pick(["p:flowers-tall", "p:plant", "p:flowers"]), kx, 0, kz, rng.next() * 6, KIT * 1.1));
      }
    }
  } else {
    // bridge stretch: banners on the rails and a view down to the islands
    for (const side of [-1, 1]) for (const z of [12, 28]) parts.push(place(lib, rng.next() < 0.5 ? "banner-red" : "banner-green", side * (ROAD_HALF - 0.2), 0, z, side > 0 ? 0 : Math.PI, [2.2, 2.6, 2.2]));
  }
  const group = new THREE.Group();
  for (const p of parts) group.add(p);
  group.updateMatrixWorld(true);
  const baked = bake([group]);
  const out = new THREE.Group();
  for (const m of baked) out.add(m);
  return out;
}

/** Distant floating islands with trees and mills, for parallax depth. Rebuilt rarely, moved as the player advances. */
export function buildIsland(lib: AssetLibrary, seed: number): THREE.Group {
  const rng = new Rng(`island-${seed}`);
  const parts: THREE.Object3D[] = [];
  const blocks = rng.int(1, 3);
  for (let b = 0; b < blocks; b++) parts.push(place(lib, rng.next() < 0.5 ? "p:block-grass-large-tall" : "p:block-grass-overhang-hexagon", b * 5.5 - 3, rng.next() * 1.5 - 6, rng.next() * 4, rng.next() * 6, KIT));
  parts.push(place(lib, rng.pick(["windmill", "watermill", "tree-high", "tree"]), 0, 0, 1, rng.next() * 6, KIT * 1.1));
  for (let t = 0; t < 2; t++) parts.push(place(lib, rng.pick(["tree", "tree-high-round", "p:tree-pine"]), rng.next() * 8 - 4, 0, rng.next() * 4 - 1, rng.next() * 6, KIT));
  const g = new THREE.Group();
  for (const p of parts) g.add(p);
  const out = new THREE.Group();
  for (const m of bake([g], { castShadow: false })) out.add(m);
  return out;
}

/** Soft cloud made of overlapping spheres (organic silhouette, one draw call). */
export function buildCloud(rng: Rng, material: THREE.Material): THREE.Mesh {
  const geos: THREE.BufferGeometry[] = [];
  const n = rng.int(4, 7);
  for (let i = 0; i < n; i++) {
    const r = 2 + rng.next() * 2.5;
    const s = new THREE.IcosahedronGeometry(r, 2);
    s.translate(i * 2.6 - n * 1.3, rng.next() * 1.5, rng.next() * 2);
    s.scale(1, 0.62, 1);
    geos.push(s);
  }
  const merged = mergeAll(geos);
  return new THREE.Mesh(merged, material);
}

function mergeAll(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  for (const g of geos) {
    const ng = g.index ? g.toNonIndexed() : g;
    positions.push(...(ng.getAttribute("position").array as Float32Array));
    normals.push(...(ng.getAttribute("normal").array as Float32Array));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  return out;
}
