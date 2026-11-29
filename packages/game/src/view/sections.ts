import * as THREE from "three";
import type { GameMode } from "../sim/simulation";

/** World stretches are 40 m long; a section (one themed area of the world) is 12 of them. */
export const TILE = 40;
export const SECTION_TILES = 12;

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
      id: "market",
      name: "Market Quarter",
      palette: { top: "#4d6fb8", horizon: "#ffc98f", bottom: "#c98a7a", sun: "#fff0c8", sunDir: v(0.45, 0.32, 1), hemiSky: 0xb8d0ff, hemiGround: 0xd9a77a, sunIntensity: 2.8, hemiIntensity: 1.7, fogNear: 55, fogFar: 210, exposure: 1.05 },
    },
    {
      id: "docks",
      name: "Skyship Docks",
      palette: { top: "#3b86d6", horizon: "#cfe9ff", bottom: "#9cc3e0", sun: "#fffaf0", sunDir: v(-0.3, 0.55, 1), hemiSky: 0xd6ecff, hemiGround: 0xb9c9d6, sunIntensity: 3.0, hemiIntensity: 1.8, fogNear: 70, fogFar: 260, exposure: 1.0 },
    },
    {
      id: "ramparts",
      name: "Castle Ramparts",
      palette: { top: "#3a3a7a", horizon: "#ff9f8a", bottom: "#7a4a6a", sun: "#ffd2b0", sunDir: v(-0.55, 0.2, 1), hemiSky: 0xc8b8ff, hemiGround: 0xc98a7a, sunIntensity: 2.5, hemiIntensity: 1.55, fogNear: 50, fogFar: 200, exposure: 1.08 },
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
      name: "Temple Halls",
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

export function sectionFor(mode: GameMode, tileIdx: number): SectionDef {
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
