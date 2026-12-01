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
  /** characters: how rare (and pricey) they are, their style, and the gesture they show off in the shop */
  rarity?: Rarity;
  vibe?: string;
  gesture?: string;
}

export type Rarity = "common" | "rare" | "epic" | "legendary" | "classic";
export const RARITY_LABEL: Record<Rarity, string> = { common: "Common", rare: "Rare", epic: "Epic", legendary: "Legendary", classic: "Classic" };

export const CATALOG: CatalogItem[] = [
  // ---- the runner collection: 100Avatars by Polygonal Mind (see docs/CREDITS.md) ----
  { id: "char-kate", kind: "character", name: "Kate", description: "City courier with a pink bob and no brakes.", price: 0, swatch: "#E8557A", model: "h-kate", rarity: "common", vibe: "Streetwear", gesture: "gesture-wave" },
  { id: "char-shiro", kind: "character", name: "Shiro", description: "Sketches comics between stations.", price: 300, swatch: "#8FA6D8", model: "h-shiro", rarity: "common", vibe: "Anime", gesture: "gesture-salute" },
  { id: "char-erika", kind: "character", name: "Erika", description: "Never takes the shades off. Not even underground.", price: 400, swatch: "#7DA05A", model: "h-erika", rarity: "common", vibe: "Streetwear", gesture: "gesture-cool" },
  { id: "char-retroman", kind: "character", name: "Retroman", description: "Dressed for 1955, running in the present.", price: 500, swatch: "#9A9AA6", model: "h-retroman", rarity: "common", vibe: "Retro", gesture: "gesture-cool" },
  { id: "char-cappy", kind: "character", name: "Cappy", description: "One cap, a hundred shortcuts.", price: 500, swatch: "#3D7BE0", model: "h-cappy", rarity: "common", vibe: "Streetwear", gesture: "gesture-wave" },
  { id: "char-jimmy", kind: "character", name: "Jimmy", description: "Grins first, asks questions later.", price: 1000, swatch: "#F2A65A", model: "h-jimmy", rarity: "rare", vibe: "Goofball", gesture: "gesture-cheer" },
  { id: "char-jennifer", kind: "character", name: "Jen", description: "Big hair, bigger beats.", price: 1200, swatch: "#D9A43A", model: "h-jennifer", rarity: "rare", vibe: "Hip-hop", gesture: "gesture-dance" },
  { id: "char-polydancer", kind: "character", name: "Polydancer", description: "Turns every platform into a dance floor.", price: 1200, swatch: "#3FA34D", model: "h-polydancer", rarity: "rare", vibe: "Dancer", gesture: "gesture-dance" },
  { id: "char-froggy", kind: "character", name: "Froggy", description: "Leaps trains for fun.", price: 1200, swatch: "#5CC45A", model: "h-froggy", rarity: "rare", vibe: "Costume", gesture: "gesture-cheer" },
  { id: "char-olivia", kind: "character", name: "Olivia", description: "Maps the tunnels nobody else will.", price: 1500, swatch: "#C99A2E", model: "h-olivia", rarity: "rare", vibe: "Explorer", gesture: "gesture-salute" },
  { id: "char-samuela", kind: "character", name: "Samuela", description: "Half circuitry, all hustle.", price: 1500, swatch: "#6CCB8A", model: "h-samuela", rarity: "rare", vibe: "Cyberpunk", gesture: "gesture-flex" },
  { id: "char-coolpirate", kind: "character", name: "Captain Cool", description: "Sails the rails with a skull and a smile.", price: 2500, swatch: "#2B3A66", model: "h-coolpirate", rarity: "epic", vibe: "Pirate", gesture: "gesture-salute" },
  { id: "char-rose", kind: "character", name: "Rose", description: "Her compass always points to the right answer.", price: 2500, swatch: "#A8333A", model: "h-rose", rarity: "epic", vibe: "Pirate", gesture: "gesture-cool" },
  { id: "char-dinokid", kind: "character", name: "Dino Kid", description: "Rawr means 'run' in dinosaur.", price: 2500, swatch: "#2FD46A", model: "h-dinokid", rarity: "epic", vibe: "Costume", gesture: "gesture-cheer" },
  { id: "char-unicornperson", kind: "character", name: "Uni", description: "Sparkles optional, speed guaranteed.", price: 2500, swatch: "#F2A3C8", model: "h-unicornperson", rarity: "epic", vibe: "Costume", gesture: "gesture-spin" },
  { id: "char-sharkperson", kind: "character", name: "Finn", description: "Smells coins from a kilometre away.", price: 2500, swatch: "#7FC4E8", model: "h-sharkperson", rarity: "epic", vibe: "Costume", gesture: "gesture-flex" },
  { id: "char-coolbanana", kind: "character", name: "Cool Banana", description: "Appeals to everyone.", price: 2500, swatch: "#F2D43A", model: "h-coolbanana", rarity: "epic", vibe: "Costume", gesture: "gesture-cool" },
  { id: "char-teddy", kind: "character", name: "Teddy", description: "Soft on the outside, fast on the inside.", price: 2500, swatch: "#B07A4A", model: "h-teddy", rarity: "epic", vibe: "Costume", gesture: "gesture-cheer" },
  { id: "char-moongirl", kind: "character", name: "Moon Girl", description: "Runs fastest under a full moon.", price: 3000, swatch: "#6A4AD9", model: "h-moongirl", rarity: "epic", vibe: "Magical", gesture: "gesture-spin" },
  { id: "char-david", kind: "character", name: "Gnome David", description: "Escaped the garden. Never going back.", price: 3000, swatch: "#E53B32", model: "h-david", rarity: "epic", vibe: "Fairytale", gesture: "gesture-wave" },
  { id: "char-astronaut", kind: "character", name: "Astronaut", description: "Trained for zero gravity. Still runs on coffee.", price: 6000, swatch: "#F28C1E", model: "h-astronaut", rarity: "legendary", vibe: "Space", gesture: "gesture-salute" },
  { id: "char-hugo", kind: "character", name: "Hugo", description: "Came for the questions, stayed for the trains.", price: 6000, swatch: "#B44AD9", model: "h-hugo", rarity: "legendary", vibe: "Alien", gesture: "gesture-dance" },
  { id: "char-aesthetica", kind: "character", name: "Aesthetica", description: "Sees every answer before the gate appears.", price: 6000, swatch: "#7FE0A0", model: "h-aesthetica", rarity: "legendary", vibe: "Mystic", gesture: "gesture-spin" },
  { id: "char-astrodisco", kind: "character", name: "Astrodisco", description: "Brought the disco ball to the space race.", price: 6000, swatch: "#D94AB4", model: "h-astrodisco", rarity: "legendary", vibe: "Disco", gesture: "gesture-dance" },
  // ---- classic runners (the first characters) ----
  { id: "char-courier", kind: "character", name: "Marco", description: "The town's fastest courier.", price: 0, swatch: "#2BB3A3", model: "male-a", rarity: "classic" },
  { id: "char-courier-midnight", kind: "character", name: "Ana", description: "Never misses a delivery.", price: 250, swatch: "#7C6CF2", model: "female-a", rarity: "classic" },
  { id: "char-scholar", kind: "character", name: "Rafael", description: "Reads while he runs.", price: 400, swatch: "#E5675A", model: "male-c", rarity: "classic" },
  { id: "char-sunrise", kind: "character", name: "Bea", description: "Up before the sun.", price: 400, swatch: "#F2B84B", model: "female-c", rarity: "classic" },
  { id: "char-brasswright", kind: "character", name: "Jun", description: "Tinkerer of the brass district.", price: 700, swatch: "#E0A93B", model: "male-e", rarity: "classic" },
  { id: "char-nightowl", kind: "character", name: "Lia", description: "Studies late, runs later.", price: 900, swatch: "#1F2A6B", model: "female-e", rarity: "classic" },
  { id: "char-worker", kind: "character", name: "Dante", description: "Builds the bridges you run on.", price: 1200, swatch: "#F28C38", model: "worker", rarity: "classic" },
  { id: "char-archivist", kind: "character", name: "Sir Archivist", description: "Guardian of the endless archive.", price: 2000, swatch: "#B9B4C8", model: "knight", rarity: "classic" },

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

/** the free starting runner */
export const DEFAULT_CHARACTER = "char-kate";
export const DEFAULT_MODEL = "h-kate";

export function characterModel(equipped: Equipped): string {
  return CATALOG.find((c) => c.id === equipped.character)?.model ?? DEFAULT_MODEL;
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
