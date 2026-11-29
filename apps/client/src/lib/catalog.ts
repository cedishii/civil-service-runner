import type { Accessory, BoardAbility, Cosmetics, Loadout } from "@app/game";

// Shop catalog. Original items; prices in coins earned by playing and studying.
// No real money, no random boxes, and nothing here affects questions, hints or mastery.

export type ItemKind = "character" | "board" | "trail" | "environment";

export interface CatalogItem {
  id: string;
  kind: ItemKind;
  name: string;
  description: string;
  price: number;
  swatch: string;
  // character looks
  accent?: string;
  skin?: string;
  accessory?: Accessory;
  // board ability
  ability?: BoardAbility;
  /** 3D model id for characters (apps/client/public/assets/characters/<model>.glb). */
  model?: string;
}

export const CATALOG: CatalogItem[] = [
  { id: "char-courier", kind: "character", name: "Marco", description: "The town's fastest courier.", price: 0, swatch: "#2BB3A3", model: "male-a" },
  { id: "char-courier-midnight", kind: "character", name: "Ana", description: "Never misses a delivery.", price: 250, swatch: "#7C6CF2", model: "female-a" },
  { id: "char-scholar", kind: "character", name: "Rafael", description: "Reads while he runs.", price: 400, swatch: "#E5675A", model: "male-c" },
  { id: "char-sunrise", kind: "character", name: "Bea", description: "Up before the sun.", price: 400, swatch: "#F2B84B", model: "female-c" },
  { id: "char-brasswright", kind: "character", name: "Jun", description: "Tinkerer of the brass district.", price: 700, swatch: "#E0A93B", model: "male-e" },
  { id: "char-nightowl", kind: "character", name: "Lia", description: "Studies late, runs later.", price: 900, swatch: "#1F2A6B", model: "female-e" },
  { id: "char-worker", kind: "character", name: "Dante", description: "Builds the bridges you run on.", price: 1200, swatch: "#F28C38", model: "worker" },
  { id: "char-archivist", kind: "character", name: "Sir Archivist", description: "Guardian of the endless archive.", price: 2000, swatch: "#B9B4C8", model: "knight" },

  { id: "board-paper", kind: "board", name: "Paper Glider", description: "Basic board: absorbs one crash per ride.", price: 0, swatch: "#FBF7EF", ability: "none" },
  { id: "board-ink", kind: "board", name: "Ink Skimmer", description: "Absorbs a crash and jumps much higher.", price: 600, swatch: "#3B4A8F", ability: "high_jump" },
  { id: "board-brass", kind: "board", name: "Steady Brass", description: "Absorbs a crash and never stumbles.", price: 800, swatch: "#E0A93B", ability: "steady" },
  { id: "board-lodestone", kind: "board", name: "Lodestone", description: "Absorbs a crash and pulls in coins.", price: 1000, swatch: "#E5675A", ability: "magnet" },

  { id: "trail-none", kind: "trail", name: "No trail", description: "", price: 0, swatch: "#343B63" },
  { id: "trail-ink", kind: "trail", name: "Ink trail", description: "Drops of ink behind you.", price: 200, swatch: "#14182B" },
  { id: "trail-spark", kind: "trail", name: "Brass sparks", description: "Bright sparks behind you.", price: 400, swatch: "#E0A93B" },
  { id: "trail-mint", kind: "trail", name: "Mint ribbon", description: "A cool ribbon of light.", price: 400, swatch: "#2BB3A3" },

  { id: "env-archive", kind: "environment", name: "Endless Archive (dusk)", description: "", price: 0, swatch: "#1B2140" },
  { id: "env-dawn", kind: "environment", name: "Archive at dawn", description: "Warm morning light.", price: 500, swatch: "#F2B880" },
  { id: "env-grid", kind: "environment", name: "Neon data grid", description: "A glowing digital city.", price: 800, swatch: "#0E3B4A" },
];

/** Power-up upgrades: each level adds 3 seconds (10 s → 25 s at level 5). */
export const UPGRADES = {
  magnet: { name: "Magnet", description: "Pulls in nearby coins" },
  double: { name: "Double coins", description: "Every coin counts twice" },
} as const;
export type UpgradeId = keyof typeof UPGRADES;
/**
 * Upgrade prices. Each level adds the same +3 s, so later seconds cost progressively more (about
 * ×2 per level early, easing to ×1.7): level 1 is a couple of good runs, maxing one power-up is a
 * long-term goal (13,750 coins).
 */
export const UPGRADE_COSTS = [450, 1000, 2000, 3800, 6500];
export const upgradeSeconds = (level: number) => 10 + 3 * level;

/** Consumables: bought in packs, used up when you play. */
export const CONSUMABLES = {
  boardRides: { name: "Board rides ×3", description: "Double-tap (or press B) during a run to ride your board for 30 s.", price: 150, amount: 3 },
  headStart: { name: "Head start", description: "Start a run with a shield already up.", price: 200, amount: 1 },
  scoreBooster: { name: "Score booster", description: "Start a run with a ×2 coin multiplier.", price: 250, amount: 1 },
} as const;
export type ConsumableId = keyof typeof CONSUMABLES;

export interface Equipped {
  character: string;
  board: string;
  trail: string;
  environment: string;
}

export function characterModel(equipped: Equipped): string {
  return CATALOG.find((c) => c.id === equipped.character)?.model ?? "male-a";
}

export function cosmeticsFor(equipped: Equipped): Cosmetics {
  const ch = CATALOG.find((c) => c.id === equipped.character) ?? CATALOG[0]!;
  const trail = equipped.trail === "trail-none" ? null : (CATALOG.find((c) => c.id === equipped.trail)?.swatch ?? null);
  const board = CATALOG.find((c) => c.id === equipped.board)?.swatch ?? null;
  const env = equipped.environment;
  return {
    body: ch.swatch,
    accent: ch.accent,
    skin: ch.skin,
    accessory: ch.accessory ?? "none",
    board,
    trail,
    sky: env === "env-dawn" ? "#F6C9A0" : env === "env-grid" ? "#071a24" : "#1B2140",
    fog: env === "env-dawn" ? "#F4D7B8" : env === "env-grid" ? "#0E3B4A" : "#2A2F55",
    deck: env === "env-grid" ? "#123b48" : "#EFE6D2",
  };
}

export function loadoutFor(p: { equipped: Equipped; upgrades: Record<UpgradeId, number>; consumables: Record<ConsumableId, number> }, use: { headStart: boolean; scoreBooster: boolean }): Loadout {
  const board = CATALOG.find((c) => c.id === p.equipped.board && c.kind === "board");
  return {
    magnetSec: upgradeSeconds(p.upgrades.magnet),
    doubleSec: upgradeSeconds(p.upgrades.double),
    board: board ? { id: board.id, ability: board.ability ?? "none", color: board.swatch } : null,
    boardCharges: p.consumables.boardRides,
    startShield: use.headStart && p.consumables.headStart > 0,
    startMultiplier: use.scoreBooster && p.consumables.scoreBooster > 0 ? 2 : 1,
  };
}
