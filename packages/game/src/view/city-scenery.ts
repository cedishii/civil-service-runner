import * as THREE from "three";
import { Rng } from "../sim/rng";
import { KIT, bake, place, type AssetLibrary } from "./assets";
import { FACE, buildTile, cobbleMaterial, roadGeometry, townhouse } from "./scenery";
import { TILE, type TileKind } from "./sections";

/**
 * Sky Town Dash scenery: Market Quarter (the original town stretches), Skyship Docks and Castle
 * Ramparts, joined by fortified gateways. Animated parts (flags, moored skyships) stay unbaked.
 */

type Q = "low" | "medium" | "high";
const ROAD_HALF = 4.5;

interface Ctx {
  lib: AssetLibrary;
  rng: Rng;
  q: Q;
  parts: THREE.Object3D[];
  live: THREE.Object3D[];
}

const P = (ctx: Ctx, name: string, x: number, y: number, z: number, ry = 0, s: number | [number, number, number] = KIT) => {
  const o = place(ctx.lib, name, x, y, z, ry, s);
  ctx.parts.push(o);
  return o;
};
const L = (ctx: Ctx, name: string, x: number, y: number, z: number, ry = 0, s: number | [number, number, number] = KIT, anim = "sway") => {
  const o = place(ctx.lib, name, x, y, z, ry, s);
  o.userData.anim = anim;
  o.userData.phase = (x * 3.1 + z * 1.7) % 6.28;
  ctx.live.push(o);
  return o;
};

function road(ctx: Ctx) {
  const r = new THREE.Mesh(roadGeometry(), cobbleMaterial());
  r.position.set(0, 0.02, TILE / 2);
  ctx.parts.push(r);
}

/** Causeway walls under the road, as in the market stretches. */
function causeway(ctx: Ctx, material = "wall", depth = 2) {
  const rows = Math.round(TILE / KIT);
  const zs = TILE / rows;
  for (let r = 0; r < rows; r++) {
    const z = (r + 0.5) * zs;
    for (const side of [-1, 1]) for (let k = 1; k <= depth; k++) P(ctx, material, side * KIT, -k * KIT, z, side > 0 ? FACE["+x"] : FACE["-x"], [KIT, KIT, zs]);
  }
}

// ---------- Skyship Docks ----------

function docks(ctx: Ctx, variant: number) {
  const { rng, q } = ctx;
  road(ctx);
  causeway(ctx);
  const pier = variant % 3 === 2; // an open pier with ships on both sides
  const sides = pier ? [-1, 1] : [1];
  // quay rail along the road
  for (const side of [-1, 1]) for (let z = 1.5; z < TILE; z += KIT) P(ctx, "fence", side * KIT, 0, z, side > 0 ? FACE["+x"] : FACE["-x"], [KIT, KIT * 0.75, KIT]);
  for (const side of sides) {
    // wooden jetties reaching out into the sky, with skyships moored alongside
    for (const jz of [8, 28]) {
      for (let k = 0; k < 4; k++) P(ctx, "h:platform-planks", side * (6.4 + k * 2.6), -0.2, jz, Math.PI / 2, [1.4, 1.4, 1.0]);
      P(ctx, "h:structure-platform-dock-small", side * 5.8, -1.1, jz, side > 0 ? 0 : Math.PI, 1.0);
      // cargo on the jetty
      P(ctx, rng.pick(["h:crate", "h:crate-bottles"]), side * 8.2, 0, jz - 0.8, rng.next() * 0.4, 0.9);
      P(ctx, "h:barrel", side * 10.4, 0, jz + 0.8, 0, 0.75);
      if (rng.next() < 0.5) P(ctx, "h:chest", side * 12.4, 0, jz - 0.6, side > 0 ? -Math.PI / 2 : Math.PI / 2, 0.8);
      // the moored ship: hull level with the jetty, sails up, bobbing gently
      const ship = rng.pick(["h:ship-small", "h:ship-medium", "h:ship-large"]);
      L(ctx, ship, side * 19, -2.4, jz + 2, side > 0 ? 0 : Math.PI, 1.25, "bob");
      L(ctx, "h:flag-high", side * 14.8, 0, jz + 1.2, 0, 1.2);
    }
    if (q !== "low") P(ctx, "h:tower-complete-large", side * 34, -6, 18 + rng.next() * 6, rng.next() * 6, 1.6);
  }
  if (!pier) {
    // warehouse side: storehouses with cargo, cranes and the odd townhouse
    const side = -1;
    for (let z = 2; z < TILE - 6; z += 12) {
      if (rng.next() < 0.5) {
        P(ctx, "h:structure", side * 8.2, 0, z + 3, Math.PI / 2, 1.6);
        P(ctx, "h:structure-roof", side * 8.2, 3.5, z + 3, Math.PI / 2, 1.6);
      } else {
        const h = townhouse(ctx.lib, rng, 2, rng.int(2, 3), "+x");
        h.position.set(-6.2 - KIT, 0, z);
        ctx.parts.push(h);
      }
      // cargo stacks by the doors
      P(ctx, "h:crate", side * 5.6, 0, z + 8.6, 0.2, 0.9);
      P(ctx, "h:crate", side * 5.7, 0.7, z + 8.7, -0.3, 0.85);
      P(ctx, "h:barrel", side * 5.4, 0, z + 10, 0, 0.7);
    }
    if (q !== "low") P(ctx, "h:mast-ropes", side * 6.4, 0, 20, Math.PI / 2, 1.1);
    for (let z = 4; z < TILE; z += 6.24) P(ctx, "p:block-grass-overhang-large", side * 7.6, -3, z, 0, KIT);
  }
  // lanterns
  for (let z = 5; z < TILE; z += 10) P(ctx, "lantern", ((Math.round(z / 10) + variant) % 2 ? 1 : -1) * (ROAD_HALF - 0.4), 0, z, 0, 2.2);
}

// ---------- Castle Ramparts ----------

function tower(ctx: Ctx, x: number, z: number, floors: number, base = -12, s = 4.2, roof = "c:tower-square-top-roof-high") {
  P(ctx, "c:tower-square-base", x, base, z, 0, s);
  let y = base + 1.01 * s;
  for (let f = 0; f < floors; f++) {
    P(ctx, f % 2 ? "c:tower-square-mid-windows" : "c:tower-square-mid", x, y, z, 0, s);
    y += 1.01 * s;
  }
  P(ctx, roof, x, y, z, 0, s);
  L(ctx, "c:flag-pennant", x, y + 1.3 * s, z, 0, s * 0.7);
}

function ramparts(ctx: Ctx, variant: number) {
  const { rng, q } = ctx;
  road(ctx);
  // the road runs along the top of a great wall
  const rows = Math.round(TILE / KIT);
  const zs = TILE / rows;
  for (let r = 0; r < rows; r++) {
    const z = (r + 0.5) * zs;
    for (const side of [-1, 1]) {
      for (let k = 1; k <= 4; k++) P(ctx, "c:wall", side * (ROAD_HALF + 1.4), -k * 3.9, z, 0, [KIT, KIT, zs]);
      // crenellated parapet at the road edge
      P(ctx, "c:wall-narrow", side * (ROAD_HALF + 0.35), 0, z, 0, [1.4, 0.95, zs]);
    }
  }
  // towers on alternating sides, banners on the parapet
  const ts = variant % 2 ? 1 : -1;
  tower(ctx, ts * 8.6, 12, 3);
  tower(ctx, -ts * 8.6, 32, 2);
  for (const z of [6, 22, 38]) L(ctx, "c:flag-banner-long", ((Math.round(z) + variant) % 2 ? 1 : -1) * (ROAD_HALF + 0.85), -2.6, z, Math.PI / 2, 2.4);
  // the courtyard far below: siege engines, trees, a drilling ground
  const below = -ts;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, TILE).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#7aa35a", roughness: 1 }));
  ground.position.set(below * 36, -15.6, TILE / 2);
  ctx.parts.push(ground);
  if (q !== "low") {
    P(ctx, rng.pick(["c:siege-trebuchet", "c:siege-catapult", "c:siege-tower"]), below * 22, -15.6, 10, rng.next() * 6, 3.2);
    P(ctx, rng.pick(["c:siege-ballista", "c:siege-ram"]), below * 30, -15.6, 28, rng.next() * 6, 3);
    for (let k = 0; k < 5; k++) P(ctx, rng.pick(["c:tree-large", "c:tree-small"]), below * (14 + rng.next() * 30), -15.6, rng.next() * TILE, rng.next() * 6, 4 + rng.next() * 2);
  }
  // the far keep on the horizon
  if (variant % 3 === 0 && q !== "low") tower(ctx, ts * 60, 20, 6, -30, 9, "c:tower-square-roof");
}

// ---------- gateway between areas ----------

function gateway(ctx: Ctx) {
  const z = 20;
  for (const side of [-1, 1]) tower(ctx, side * 7.4, z, 2, 0, 3.8);
  // the wall walk over the road, hung with banners
  for (let x = -6; x <= 6; x += 3) P(ctx, "c:wall", x, 7.6, z, 0, [3, 2.4, 3]);
  for (const x of [-2.2, 2.2]) L(ctx, "c:flag-banner-long", x, 2.6, z - 1.6, Math.PI / 2, [2.6, 2.4, 2.6]);
}

// ---------- entry point ----------

export function buildCityTile(lib: AssetLibrary, section: string, variant: number, kind: TileKind, quality: Q): THREE.Group {
  if (section === "market" && kind !== "gate") return buildTile(lib, variant, quality);
  const ctx: Ctx = { lib, rng: new Rng(`city-${section}-${variant}-${kind}`), q: quality, parts: [], live: [] };
  if (section === "docks") docks(ctx, variant);
  else if (section === "ramparts") ramparts(ctx, variant);
  else {
    // a market gateway stretch: the town, plus the gate
    const base = buildTile(lib, variant, quality);
    gateway(ctx);
    const group = new THREE.Group();
    for (const p of ctx.parts) group.add(p);
    for (const m of bake([group])) base.add(m);
    for (const l of ctx.live) base.add(l);
    return base;
  }
  if (kind === "gate") gateway(ctx);
  const group = new THREE.Group();
  for (const p of ctx.parts) group.add(p);
  const out = new THREE.Group();
  for (const m of bake([group])) out.add(m);
  for (const l of ctx.live) out.add(l);
  return out;
}
