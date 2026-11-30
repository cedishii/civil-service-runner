import * as THREE from "three";
import type { GameMode } from "../sim/simulation";

/** World stretches are 40 m long; a section (one themed area of the world) is 12 of them. */
export const TILE = 40;
export const SECTION_TILES = 13; // 520 m: matches the simulation's DISTRICT_LEN

export interface Palette {
  top: string;
  horizon: string;
  bottom: string;
  sun: string;
  sunDir: THREE.Vector3;
  hemiSky: number;
  hemiGround: number;
  sunIntensity: number;
  hemiIntensity: number;
  fogNear: number;
  fogFar: number;
  exposure: number;
}

export interface SectionDef {
  id: string;
  name: string;
  palette: Palette;
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();

/** The areas each mode runs through, in order. They repeat after the last one. */
export const SECTIONS: Record<GameMode, SectionDef[]> = {
  city: [
    {
      id: "rail",
      name: "Rail District",
      palette: { top: "#3a2c78", horizon: "#ff9a7a", bottom: "#b0607a", sun: "#ffd6b0", sunDir: v(0.45, 0.28, 1), hemiSky: 0xc8b8ff, hemiGround: 0xd99a8a, sunIntensity: 2.7, hemiIntensity: 1.65, fogNear: 55, fogFar: 210, exposure: 1.08 },
    },
    {
      id: "chinatown",
      name: "Chinatown",
      palette: { top: "#3a1830", horizon: "#ff7a3a", bottom: "#8a3030", sun: "#ffc890", sunDir: v(-0.35, 0.25, 1), hemiSky: 0xffc0a0, hemiGround: 0xb05040, sunIntensity: 2.5, hemiIntensity: 1.7, fogNear: 45, fogFar: 190, exposure: 1.1 },
    },
    {
      id: "yards",
      name: "Freight Yards",
      palette: { top: "#2a3a4a", horizon: "#e8b070", bottom: "#5a5a5a", sun: "#ffe0b0", sunDir: v(0.6, 0.35, 1), hemiSky: 0xc0ccd8, hemiGround: 0x8a7a6a, sunIntensity: 2.8, hemiIntensity: 1.6, fogNear: 60, fogFar: 230, exposure: 1.04 },
    },
    {
      id: "downtown",
      name: "Downtown",
      palette: { top: "#1a2a5a", horizon: "#ff9ac0", bottom: "#3a3a6a", sun: "#ffd8e8", sunDir: v(-0.5, 0.3, 1), hemiSky: 0xc0c8ff, hemiGround: 0x6a6a9a, sunIntensity: 2.6, hemiIntensity: 1.7, fogNear: 70, fogFar: 280, exposure: 1.06 },
    },
  ],
  temple: [
    {
      id: "jungle",
      name: "Jungle Causeway",
      palette: { top: "#3f7f8c", horizon: "#f2d19a", bottom: "#4a5a3a", sun: "#fff0c8", sunDir: v(-0.4, 0.3, 1), hemiSky: 0xcfe8d0, hemiGround: 0x6b7a45, sunIntensity: 2.6, hemiIntensity: 1.6, fogNear: 45, fogFar: 190, exposure: 1.05 },
    },
    {
      id: "halls",
      name: "Relic Halls",
      palette: { top: "#2b2a3a", horizon: "#c98a4a", bottom: "#2a2018", sun: "#ffc890", sunDir: v(0.3, 0.45, 1), hemiSky: 0xffd6a8, hemiGround: 0x4a3a2a, sunIntensity: 1.9, hemiIntensity: 1.25, fogNear: 30, fogFar: 140, exposure: 1.15 },
    },
    {
      id: "falls",
      name: "Cliffside Falls",
      palette: { top: "#4f8fb0", horizon: "#d8eef0", bottom: "#5f8a8a", sun: "#f4fbff", sunDir: v(0.5, 0.4, 1), hemiSky: 0xd8f0ff, hemiGround: 0x5f7a6a, sunIntensity: 2.7, hemiIntensity: 1.7, fogNear: 50, fogFar: 220, exposure: 1.0 },
    },
  ],
};

/** How a stretch of world is used: a normal stretch, the gateway into a new area, the run-up to a corner, or the stretch right after one. */
export type TileKind = "normal" | "gate" | "approach-left" | "approach-right" | "exit";

export function sectionIndex(tileIdx: number): number {
  return Math.floor(Math.max(0, tileIdx) / SECTION_TILES);
}

/** The run's district order for the city (set by the view from the simulation). */
let cityDistrict: ((z: number) => string) | null = null;
export function setCityDistricts(fn: ((z: number) => string) | null) {
  cityDistrict = fn;
}
const byId = (mode: GameMode, id: string) => SECTIONS[mode].find((d) => d.id === id) ?? SECTIONS[mode][0]!;

export function sectionFor(mode: GameMode, tileIdx: number): SectionDef {
  if (mode === "city" && cityDistrict) return byId(mode, cityDistrict(tileIdx * TILE + 1));
  const list = SECTIONS[mode];
  return list[sectionIndex(tileIdx) % list.length]!;
}

/** Section of a point along the track. */
export function sectionAtZ(mode: GameMode, z: number): SectionDef {
  return sectionFor(mode, Math.floor(z / TILE));
}

const tmpA = new THREE.Color();
const tmpB = new THREE.Color();
/** Blends two palettes (t = 0 → a, 1 → b). */
export function mixPalette(a: Palette, b: Palette, t: number): Palette {
  const c = (x: string, y: string) => "#" + tmpA.set(x).lerp(tmpB.set(y), t).getHexString();
  const n = (x: number, y: number) => tmpA.set(x).lerp(tmpB.set(y), t).getHex();
  const l = (x: number, y: number) => x + (y - x) * t;
  return {
    top: c(a.top, b.top),
    horizon: c(a.horizon, b.horizon),
    bottom: c(a.bottom, b.bottom),
    sun: c(a.sun, b.sun),
    sunDir: a.sunDir.clone().lerp(b.sunDir, t).normalize(),
    hemiSky: n(a.hemiSky, b.hemiSky),
    hemiGround: n(a.hemiGround, b.hemiGround),
    sunIntensity: l(a.sunIntensity, b.sunIntensity),
    hemiIntensity: l(a.hemiIntensity, b.hemiIntensity),
    fogNear: l(a.fogNear, b.fogNear),
    fogFar: l(a.fogFar, b.fogFar),
    exposure: l(a.exposure, b.exposure),
  };
}

/** The palette at a point: blends into the next area across its gateway stretch. */
export function paletteAt(mode: GameMode, z: number): Palette {
  if (mode === "city" && cityDistrict) {
    // districts blend across 90 m centred on the boundary (where the entrance structure stands)
    const len = SECTION_TILES * TILE;
    const k = Math.round(z / len);
    const edge = k * len + 20;
    const cur = byId(mode, cityDistrict(z)).palette;
    if (k === 0 || Math.abs(z - edge) > 45) return cur;
    const before = byId(mode, cityDistrict(edge - 30)).palette;
    const after = byId(mode, cityDistrict(edge + 30)).palette;
    return mixPalette(before, after, THREE.MathUtils.smoothstep(z, edge - 45, edge + 45));
  }
  const tile = Math.floor(z / TILE);
  const sec = sectionIndex(tile);
  const list = SECTIONS[mode];
  const cur = list[sec % list.length]!.palette;
  if (sec === 0) return cur;
  const prev = list[(sec - 1) % list.length]!.palette;
  // blend over 80 m centred on the gateway arch (20 m into the gate stretch)
  const gateZ = sec * SECTION_TILES * TILE + 20;
  const t = THREE.MathUtils.smoothstep(z, gateZ - 40, gateZ + 40);
  return t >= 1 ? cur : mixPalette(prev, cur, t);
}
