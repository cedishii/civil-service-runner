import * as THREE from "three";
import type { ObstacleKind } from "../sim/track";
import { place, type AssetLibrary } from "./assets";
import { torchFlame } from "./living";
import { buildBarricade } from "./barricades";
import { statueTint, stoneBox, tintTo, woodMaterial, ropeMaterial } from "./temple-scenery";

/**
 * Obstacle looks per area. Each one is built to read instantly from a distance:
 * - jump obstacles ("low") stay under ~0.9 m and are wide and solid,
 * - slide obstacles ("high") have an obvious gap below ~1.1 m and something heavy above it,
 * - lane blockers ("wall", "cart") are tall (2–3.3 m) and fill the lane.
 * Hitboxes come from the simulation (OBSTACLE_BOUNDS); these never exceed the 2.2 m lane by much.
 */

const box = (mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

export function buildObstacle(lib: AssetLibrary, section: string, kind: ObstacleKind, id: number, len?: number): THREE.Group {
  // lane-wide barricades are the main look; the themed prop obstacles mix in for variety
  if ((kind === "low" || kind === "high" || kind === "wall") && (len !== undefined || id % 3 !== 2)) return buildBarricade(section, kind, len);
  const g = new THREE.Group();
  const add = (name: string, x: number, y: number, z: number, ry = 0, s: number | [number, number, number] = 1) => {
    const o = place(lib, name, x, y, z, ry, s);
    if (name.startsWith("t:statue_") || name.startsWith("t:stone_") || name.startsWith("t:rock_tall")) tintTo(o, statueTint(section === "market" || section === "docks" || section === "ramparts" ? "jungle" : section));
    g.add(o);
    return o;
  };
  const v = id % 3;
  switch (section) {
    // ---------- Sky Town: Market Quarter ----------
    case "market":
      if (kind === "low") {
        // a market barricade: barrels and a strong crate, with a sack of apples on top
        add("p:barrel", -0.72, 0, 0, 0.3, 1.75);
        add(v ? "p:crate-strong" : "p:chest", 0, 0, 0.05, 0.1, 1.4);
        add("p:barrel", 0.72, 0, -0.05, 1.2, 1.75);
      } else if (kind === "high") {
        // a timber gateway with a striped awning and a hanging shop sign: slide under
        add("pillar-wood", 1.05, 0, 0, 0, [1.8, 3.2, 1.8]);
        add("pillar-wood", -1.05, 0, 0, 0, [1.8, 3.2, 1.8]);
        add("overhang", 0, -1.2, 0.45, -Math.PI / 2, [2.6, 3.8, 2.6]);
        add(id % 2 ? "banner-red" : "banner-green", 0, 1.0, 0.25, Math.PI / 2, [1.8, 1.8, 2.8]);
        add("lantern", 0.9, 2.2, -0.1, 0, 0.6);
      } else if (kind === "wall") {
        if (v === 0) {
          add("cart-high", 0, 0, 0, 0, 2.5);
          add("p:crate", -0.3, 2.15, 0.2, 0.3, 1.5);
          add("p:barrel", 0.45, 2.15, -0.3, 0, 1.3);
        } else {
          add(v === 1 ? "stall-red" : "stall-green", 0, 0, 0, Math.PI, [2.05, 2.6, 1.7]);
          add("p:crate", -0.6, 0, -1.05, 0.2, 1.3);
          add("p:barrel", 0.6, 0, -1.0, 0, 1.4);
        }
      } else {
        add("cart", 0, 0, 0, Math.PI, 2.4);
        add("p:barrel", -0.3, 1.25, 0.2, 0, 1.3);
        add("p:crate", 0.35, 1.25, -0.4, 0.4, 1.2);
      }
      return g;
    // ---------- Sky Town: Skyship Docks ----------
    case "docks":
      if (kind === "low") {
        add("h:crate", -0.55, 0, 0, 0.08, 0.95);
        add(v ? "h:crate-bottles" : "h:crate", 0.55, 0, 0.05, -0.1, [0.95, 0.75, 0.95]);
        add("h:cannon-ball", 0, 0.35, -0.85, 0, 0.8);
      } else if (kind === "high") {
        // cargo hoisted across the lane: slide under the swinging crate
        g.add(box(woodMaterial(1), 0.26, 3.2, 0.26, 1.05, 1.6, 0));
        g.add(box(woodMaterial(1), 0.26, 3.2, 0.26, -1.05, 1.6, 0));
        g.add(box(woodMaterial(0), 2.5, 0.28, 0.3, 0, 3.1, 0));
        g.add(box(ropeMaterial(), 0.05, 0.85, 0.05, 0, 2.55, 0));
        const crate = add("h:crate", 0, 1.25, 0, 0.3, [1.4, 1.2, 1.1]);
        crate.userData.anim = "sway";
        g.userData.liveChild = crate;
      } else if (kind === "wall") {
        // a stack of cargo waiting to be loaded
        add("h:crate", -0.52, 0, 0, 0.05, 0.95);
        add("h:crate", 0.52, 0, 0.05, -0.05, 0.95);
        add("h:crate", -0.45, 0.73, 0, 0.12, 0.92);
        add("h:crate-bottles", 0.5, 0.73, 0, -0.1, 0.9);
        add("h:barrel", 0, 1.46, 0, 0, 0.8);
        add("h:flag-pennant", 0.3, 2.4, 0, 0, 0.5);
      } else {
        add("cart", 0, 0, 0, Math.PI, 2.3);
        add("h:crate", 0, 1.2, 0, 0.2, 0.95);
        add("h:barrel", 0, 1.95, 0, 0, 0.55);
      }
      return g;
    // ---------- Sky Town: Castle Ramparts ----------
    case "ramparts":
      if (kind === "low") {
        add("c:wall-narrow-wood-fence", 0, 0, 0, Math.PI / 2, [1.9, 0.6, 1.0]);
        add("c:rocks-small", -0.4, 0, -0.7, 0.5, 1.1);
      } else if (kind === "high") {
        // a half-raised portcullis between stone posts: slide under the spikes
        g.add(stoneBox("halls", 0.45, 3.1, 0.6, 1.1, 1.55, 0));
        g.add(stoneBox("halls", 0.45, 3.1, 0.6, -1.1, 1.55, 0));
        g.add(stoneBox("halls", 2.7, 0.5, 0.7, 0, 3.0, 0));
        add("c:metal-gate", 0, 1.15, 0, Math.PI / 2, [2.2, 2.0, 3.0]);
      } else if (kind === "wall") {
        if (v === 0) add("c:siege-tower", 0, 0, 0, Math.PI / 2, [1.1, 1.15, 1.1]);
        else if (v === 1) {
          // a catapult on a stone plinth
          g.add(stoneBox("halls", 2.0, 1.4, 1.8, 0, 0.7, 0));
          add("c:siege-catapult", 0, 1.4, 0, Math.PI / 2, 1.1);
        } else {
          // a guard post with a pointed roof and a banner
          g.add(stoneBox("halls", 2.0, 2.3, 1.7, 0, 1.15, 0));
          add("c:tower-slant-roof", 0, 2.3, 0, 0, [1.75, 0.55, 1.5]);
          add("c:flag-banner-short", 0, 1.0, -0.88, Math.PI / 2, 1.6);
        }
      } else {
        add("c:siege-ram", 0, 0, 0, Math.PI / 2, [1.6, 1.7, 1.6]);
      }
      return g;
    // ---------- Ruins: Temple Halls ----------
    case "halls":
      if (kind === "low") {
        add("t:statue_block", -0.5, -0.05, 0, 0.3, 2.1);
        add("t:statue_block", 0.55, -0.05, 0.15, 1.1, 1.9);
        add("t:stone_largeA", 0, -0.05, -0.6, 0.6, [1.2, 0.6, 1.0]);
      } else if (kind === "high") {
        // a fallen carved lintel resting on two broken pillars
        g.add(stoneBox("halls", 0.55, 2.6, 0.7, 1.0, 1.3, 0));
        g.add(stoneBox("halls", 0.55, 2.6, 0.7, -1.0, 1.3, 0));
        g.add(stoneBox("halls", 2.6, 1.1, 0.9, 0, 1.85, 0));
        add("t:hanging_moss", 0.4, 1.0, -0.47, 0, [2.2, 0.8, 2.2]);
      } else {
        // a fire brazier on a carved plinth
        g.add(stoneBox("halls", 1.8, 2.5, 1.6, 0, 1.25, 0));
        add("t:campfire_stones", 0, 2.5, 0, 0, 2.6);
        const f = torchFlame(0, 2.6, 0, 2.2);
        g.add(f);
        g.userData.liveChild = f;
      }
      return g;
    // ---------- Ruins: Cliffside Falls ----------
    case "falls":
      if (kind === "low") {
        add("t:log_stack", 0, -0.05, 0, Math.PI / 2, [2.4, 2.4, 2.9]);
      } else if (kind === "high") {
        add("t:crops_bambooStageB", 1.0, -0.05, 0, 0, [3, 3.4, 3]);
        add("t:crops_bambooStageB", -1.0, -0.05, 0, 2, [3, 3.4, 3]);
        add("t:log", 0, 1.35, 0, Math.PI / 2, [3.6, 3.6, 3.4]);
        g.add(box(ropeMaterial(), 0.05, 0.6, 0.05, 0.6, 2.1, 0));
      } else {
        add("t:rock_tallA", 0, -0.05, 0, id, [2.1, 3.2, 2.7]);
        add("t:plant_bushLarge", 0.2, 2.9, 0, 0, 1.6);
      }
      return g;
    // ---------- Ruins: Jungle Causeway (default) ----------
    default:
      if (kind === "low") {
        add("t:log_large", 0, -0.05, 0, Math.PI / 2 + (id % 2) * 0.08, [2.1, 1.95, 1.9]);
        add("t:mushroom_redGroup", 0.6, 0.75, 0.1, 0, 1.4);
      } else if (kind === "high") {
        // a toppled column across two old stumps
        add("t:stump_oldTall", 0.95, -0.05, 0, 0, [2.4, 2.0, 2.4]);
        add("t:stump_oldTall", -0.95, -0.05, 0, 2, [2.4, 2.0, 2.4]);
        const col = add("t:statue_column", -1.25, 1.6, 0, 0, [3.0, 2.5, 3.0]);
        col.rotation.set(0, 0, -Math.PI / 2);
        add("t:hanging_moss", 0.3, 1.0, 0.45, 0, [2.6, 0.9, 2.6]);
      } else {
        if (v === 0) add("t:statue_head", 0, -0.05, 0, Math.PI, 3.2);
        else if (v === 1) add("t:statue_obelisk", 0, -0.05, 0, id, [5.6, 3.7, 5.6]);
        else {
          add("t:stone_tallA", 0, -0.05, 0, id, [2.1, 3.3, 2.6]);
          add("t:hanging_moss", 0.5, 2.4, -0.85, 0, [2.2, 1.4, 2.2]);
        }
      }
      return g;
  }
}
