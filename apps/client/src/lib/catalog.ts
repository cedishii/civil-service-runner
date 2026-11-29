import type { Cosmetics } from "@app/game";

export interface CatalogItem {
  id: string;
  kind: "character" | "trail" | "environment";
  name: string;
  price: number; // quills only; no real money (GAME_DESIGN §7)
  swatch: string;
}

export const CATALOG: CatalogItem[] = [
  { id: "char-courier", kind: "character", name: "Courier (teal)", price: 0, swatch: "#2BB3A3" },
  { id: "char-scholar", kind: "character", name: "Scholar (violet)", price: 300, swatch: "#7C6CF2" },
  { id: "char-sunrise", kind: "character", name: "Sunrise (coral)", price: 300, swatch: "#E5675A" },
  { id: "char-brass", kind: "character", name: "Brasswright (gold)", price: 600, swatch: "#E0A93B" },
  { id: "trail-none", kind: "trail", name: "No trail", price: 0, swatch: "#343B63" },
  { id: "trail-ink", kind: "trail", name: "Ink trail", price: 200, swatch: "#14182B" },
  { id: "trail-spark", kind: "trail", name: "Brass sparks", price: 400, swatch: "#E0A93B" },
  { id: "env-archive", kind: "environment", name: "Endless Archive (dusk)", price: 0, swatch: "#1B2140" },
  { id: "env-dawn", kind: "environment", name: "Archive at dawn", price: 500, swatch: "#F2B880" },
  { id: "env-grid", kind: "environment", name: "Neon data grid", price: 800, swatch: "#0E3B4A" },
];

export function cosmeticsFor(equipped: { character: string; trail: string; environment: string }): Cosmetics {
  const body = CATALOG.find((c) => c.id === equipped.character)?.swatch ?? "#2BB3A3";
  const trail = equipped.trail === "trail-none" ? null : (CATALOG.find((c) => c.id === equipped.trail)?.swatch ?? null);
  const env = equipped.environment;
  return {
    body,
    trail,
    sky: env === "env-dawn" ? "#F6C9A0" : env === "env-grid" ? "#071a24" : "#1B2140",
    fog: env === "env-dawn" ? "#F4D7B8" : env === "env-grid" ? "#0E3B4A" : "#2A2F55",
    deck: env === "env-grid" ? "#123b48" : "#EFE6D2",
  };
}
