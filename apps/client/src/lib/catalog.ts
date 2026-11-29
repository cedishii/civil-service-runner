import type { Accessory, BoardAbility, Cosmetics, Loadout } from "@app/game";

// Shop catalog. Original items; prices in quills earned by playing and studying.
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
}

export const CATALOG: CatalogItem[] = [
  { id: "char-courier", kind: "character", name: "Courier", description: "Teal jacket, red scarf. Ready to deliver.", price: 0, swatch: "#2BB3A3", accent: "#E5675A" },
  { id: "char-courier-midnight", kind: "character", name: "Courier · Midnight", description: "The night-shift outfit.", price: 250, swatch: "#252B48", accent: "#E0A93B" },
  { id: "char-scholar", kind: "character", name: "Scholar", description: "Violet robes and round glasses.", price: 400, swatch: "#7C6CF2", accent: "#FBF7EF", skin: "#C68E62", accessory: "glasses" },
  { id: "char-sunrise", kind: "character", name: "Sunrise", description: "Coral tracksuit and a cap.", price: 400, swatch: "#E5675A", accent: "#FBF7EF", skin: "#8D5A3B", accessory: "cap" },
  { id: "char-brasswright", kind: "character", name: "Brasswright", description: "Gold overalls, big headphones.", price: 700, swatch: "#E0A93B", accent: "#14182B", skin: "#E8B48A", accessory: "headphones" },
  { id: "char-nightowl", kind: "character", name: "Night Owl", description: "Deep-blue hoodie for late study.", price: 900, swatch: "#1F2A6B", accent: "#2BB3A3", skin: "#F2C9A0", accessory: "hood" },
  { id: "char-archivist", kind: "character", name: "Head Archivist", description: "Paper-white coat and a brass crown.", price: 2000, swatch: "#EFE6D2", accent: "#E0A93B", skin: "#B9784F", accessory: "crown" },

  { id: "board-paper", kind: "board", name: "Paper Glider", description: "Basic board: absorbs one crash per ride.", price: 0, swatch: "#FBF7EF", ability: "none" },
  { id: "board-ink", kind: "board", name: "Ink Skimmer", description: "Absorbs a crash and jumps much higher.", price: 600, swatch: "#3B4A8F", ability: "high_jump" },
  { id: "board-brass", kind: "board", name: "Steady Brass", description: "Absorbs a crash and never stumbles.", price: 800, swatch: "#E0A93B", ability: "steady" },
  { id: "board-lodestone", kind: "board", name: "Lodestone", description: "Absorbs a crash and pulls in quills.", price: 1000, swatch: "#E5675A", ability: "magnet" },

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
  magnet: { name: "Magnet", description: "Pulls in nearby quills" },
  double: { name: "Double quills", description: "Every quill counts twice" },
} as const;
export type UpgradeId = keyof typeof UPGRADES;
export const UPGRADE_COSTS = [150, 300, 600, 1200, 2400];
export const upgradeSeconds = (level: number) => 10 + 3 * level;

/** Consumables: bought in packs, used up when you play. */
export const CONSUMABLES = {
  boardRides: { name: "Board rides ×3", description: "Double-tap (or press B) during a run to ride your board for 30 s.", price: 150, amount: 3 },
  headStart: { name: "Head start", description: "Start a run with a shield already up.", price: 200, amount: 1 },
  scoreBooster: { name: "Score booster", description: "Start a run with a ×2 quill multiplier.", price: 250, amount: 1 },
} as const;
export type ConsumableId = keyof typeof CONSUMABLES;

export interface Equipped {
  character: string;
  board: string;
  trail: string;
  environment: string;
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
