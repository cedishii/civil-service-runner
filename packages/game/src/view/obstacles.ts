import * as THREE from "three";
import type { ObstacleKind } from "../sim/track";
import { place, type AssetLibrary } from "./assets";
import { torchFlame } from "./living";
import { buildBarricade } from "./barricades";
import { statueTint, stoneBox, tintTo } from "./temple-scenery";

/**
 * Obstacle looks per area. Jumps and slides use the barricade library (barricades.ts: several
 * distinct designs per area, sized to the hitboxes). Short blocks sometimes use a themed prop
 * instead (a market stall, a crate stack, a siege engine, a statue head, a brazier), and rolling
 * carts are props. Hitboxes come from the simulation (OBSTACLE_BOUNDS).
 */
export function buildObstacle(lib: AssetLibrary, section: string, kind: ObstacleKind, id: number, len?: number): THREE.Group {
  const city = ["rail", "chinatown", "yards", "downtown"].includes(section);
  if (kind === "low" || kind === "high" || (kind === "wall" && (city || len !== undefined || id % 4 !== 3))) return buildBarricade(section, kind, len, Math.floor(id / 3));
  if (city) section = "market"; // delivery carts
  const g = new THREE.Group();
  const add = (name: string, x: number, y: number, z: number, ry = 0, s: number | [number, number, number] = 1) => {
    const o = place(lib, name, x, y, z, ry, s);
    if (name.startsWith("t:statue_") || name.startsWith("t:stone_") || name.startsWith("t:rock_tall")) tintTo(o, statueTint(section));
    g.add(o);
    return o;
  };
  const v = id % 3;
  const wall = kind === "wall";
  if (wall) g.scale.y = 1.35; // as tall as the barricade blocks
  switch (section) {
    case "market":
      if (wall) {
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
    case "docks":
      if (wall) {
        add("h:crate", -0.52, 0, 0, 0.05, 0.95);
        add("h:crate", 0.52, 0, 0.05, -0.05, 0.95);
        add("h:crate", -0.45, 0.73, 0, 0.12, 0.92);
        add("h:crate-bottles", 0.5, 0.73, 0, -0.1, 0.9);
        add("h:barrel", 0, 1.46, 0, 0, 0.8);
        add("h:crate", 0.1, 2.1, 0, 0.3, 0.9);
      } else {
        add("cart", 0, 0, 0, Math.PI, 2.3);
        add("h:crate", 0, 1.2, 0, 0.2, 0.95);
        add("h:barrel", 0, 1.95, 0, 0, 0.55);
      }
      return g;
    case "ramparts":
      if (wall) {
        if (v === 0) add("c:siege-tower", 0, 0, 0, Math.PI / 2, [1.1, 1.15, 1.1]);
        else {
          g.add(stoneBox("halls", 2.0, 2.3, 1.7, 0, 1.15, 0));
          add("c:tower-slant-roof", 0, 2.3, 0, 0, [1.75, 0.55, 1.5]);
          add("c:flag-banner-short", 0, 1.0, -0.88, Math.PI / 2, 1.6);
        }
      } else add("c:siege-ram", 0, 0, 0, Math.PI / 2, [1.6, 1.7, 1.6]);
      return g;
    case "halls": {
      // a fire brazier on a carved plinth
      g.add(stoneBox("halls", 1.8, 2.5, 1.6, 0, 1.25, 0));
      add("t:campfire_stones", 0, 2.5, 0, 0, 2.6);
      const f = torchFlame(0, 2.6, 0, 2.2);
      g.add(f);
      g.userData.liveChild = f;
      return g;
    }
    case "falls":
      add("t:rock_tallA", 0, -0.05, 0, id, [2.1, 3.2, 2.7]);
      add("t:plant_bushLarge", 0.2, 2.9, 0, 0, 1.6);
      return g;
    default:
      // a fallen guardian's head, an obelisk, or a mossy standing stone
      if (v === 0) add("t:statue_head", 0, -0.05, 0, Math.PI, 3.2);
      else if (v === 1) add("t:statue_obelisk", 0, -0.05, 0, id, [5.6, 3.7, 5.6]);
      else {
        add("t:stone_tallA", 0, -0.05, 0, id, [2.1, 3.3, 2.6]);
        add("t:hanging_moss", 0.5, 2.4, -0.85, 0, [2.2, 1.4, 2.2]);
      }
      return g;
  }
}
