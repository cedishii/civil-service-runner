// Builds optimized game assets from the CC0 Kenney source models in art/sources/.
// Each output GLB holds many models as named top-level nodes sharing one de-duplicated texture.
//
//   node scripts/build-assets.mjs            (uses art/sources)
//   node scripts/build-assets.mjs --import <kenney-download-dir>   (copies the selected sources first)
import { NodeIO, Document } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, prune, weld, mergeDocuments, unpartition } from "@gltf-transform/functions";
import { copyFileSync, existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SRC = join(ROOT, "art", "sources", "kenney");
const OUT = join(ROOT, "apps", "client", "public", "assets");

const SETS = {
  env: {
    kit: "fantasy-town-kit",
    models: [
      "wall", "wall-window-shutters", "wall-window-glass", "wall-window-round", "wall-door", "wall-doorway-round", "wall-corner",
      "wall-wood", "wall-wood-window-shutters", "wall-wood-window-glass", "wall-wood-window-round", "wall-wood-door", "wall-wood-corner",
      "roof-gable", "roof-gable-end", "roof-gable-top", "roof-high-gable", "roof-high-gable-end", "roof-high-gable-top", "roof-point", "roof-high-point",
      "chimney", "chimney-top", "balcony-wall-fence", "overhang",
      "road", "planks", "stairs-stone", "pillar-stone", "pillar-wood",
      "lantern", "banner-red", "banner-green", "poles", "poles-horizontal",
      "stall", "stall-red", "stall-green", "stall-bench", "stall-stool", "cart", "cart-high",
      "fence", "fence-gate", "hedge", "hedge-large", "tree", "tree-high", "tree-crooked", "tree-high-round",
      "rock-large", "rock-wide", "rock-small", "fountain-round", "fountain-round-detail",
      "wall-arch", "wall-arch-top", "wall-arch-top-detail", "windmill", "watermill", "wheel",
    ],
  },
  props: {
    kit: "platformer-kit",
    models: [
      "coin-gold", "coin-silver", "barrel", "crate", "crate-strong", "chest", "heart", "jewel", "star", "key", "sign", "flag",
      "flowers", "flowers-tall", "grass", "plant", "mushrooms", "rocks", "stones", "tree", "tree-pine",
      "block-grass-large", "block-grass-large-tall", "block-grass-overhang-large", "block-grass-low-large", "block-grass-hexagon", "block-grass-overhang-hexagon",
      "fence-straight", "fence-low-straight", "spring", "platform",
    ],
  },
  temple: {
    kit: "nature-kit",
    models: [
      "tree_palmTall", "tree_palmDetailedTall", "tree_palmBend", "tree_palm", "tree_fat_darkh", "tree_detailed_dark", "tree_oak_dark",
      "plant_bushLarge", "plant_bushDetailed", "plant_bush", "grass_large", "grass_leafsLarge", "flower_redA", "flower_yellowA", "mushroom_redGroup", "lily_large",
      "cliff_block_rock", "cliff_large_rock", "cliff_top_rock", "cliff_blockHalf_rock", "cliff_block_stone", "cliff_large_stone",
      "rock_largeA", "rock_largeC", "rock_smallA", "stone_tallA", "stone_tallC", "stone_largeA",
      "statue_column", "statue_columnDamaged", "statue_head", "statue_obelisk", "statue_block", "statue_ring",
      "log", "log_large", "stump_old", "bridge_wood", "bridge_woodNarrow", "path_stone", "campfire_stones", "pot_large", "platform_stone",
      "cliff_waterfall_rock", "cliff_waterfallTop_rock", "cliff_rock", "cliff_half_rock", "cliff_steps_rock", "cliff_cave_rock", "cliff_blockCave_rock", "cliff_large_stone", "cliff_block_stone",
      "hanging_moss", "rock_tallA", "rock_tallB", "rock_tallE", "stone_tallB", "stone_tallE", "stone_largeC", "stump_oldTall", "tree_palmDetailedShort", "tree_palmShort",
      "plant_flatTall", "plant_bushLargeTriangle", "crops_bambooStageB", "mushroom_tanGroup", "canoe", "log_stack", "bridge_stone", "campfire_logs", "pot_small", "tent_detailedOpen", "ground_riverStraight", "lily_small",
    ],
  },
  castle: {
    kit: "castle-kit",
    models: [
      "wall", "wall-corner", "wall-doorway", "wall-half", "wall-pillar", "wall-narrow", "wall-narrow-gate", "wall-narrow-wood-fence", "gate", "metal-gate", "door",
      "tower-base", "tower-top", "tower-square-base", "tower-square-mid", "tower-square-mid-windows", "tower-square-top-roof", "tower-square-top-roof-high", "tower-square-roof", "tower-square-arch",
      "tower-hexagon-base", "tower-hexagon-mid", "tower-hexagon-roof", "tower-hexagon-top", "tower-slant-roof",
      "flag", "flag-banner-long", "flag-banner-short", "flag-pennant", "flag-wide",
      "siege-catapult", "siege-trebuchet", "siege-ballista", "siege-tower", "siege-ram", "bridge-straight", "bridge-straight-pillar", "stairs-stone", "rocks-large", "rocks-small", "tree-large", "tree-small", "tree-log",
    ],
  },
  harbor: {
    kit: "pirate-kit",
    models: [
      "boat-row-large", "boat-row-small", "ship-small", "ship-medium", "ship-large", "barrel", "crate", "crate-bottles", "chest", "cannon", "cannon-ball", "mast", "mast-ropes", "flag-high", "flag-pennant",
      "structure-platform-dock", "structure-platform-dock-small", "structure-platform", "structure-platform-small", "structure", "structure-roof", "structure-fence", "structure-fence-sides", "platform-planks", "platform",
      "tower-complete-large", "tower-complete-small", "tower-watch", "rocks-a", "rocks-b", "rocks-c", "palm-straight", "palm-bend", "bottle-large", "tool-paddle", "castle-wall", "castle-gate", "castle-window",
    ],
  },
  lobby: {
    kit: "furniture-kit",
    models: [
      "loungeSofa", "loungeChair", "loungeChairRelax", "loungeSofaOttoman", "bookcaseOpen", "bookcaseOpenLow", "books", "desk", "chairDesk", "laptop", "lampRoundFloor", "lampSquareTable", "radio", "speaker", "speakerSmall",
      "pottedPlant", "plantSmall1", "plantSmall2", "plantSmall3", "rugRound", "rugRectangle", "tableCoffee", "sideTable", "cardboardBoxOpen", "cardboardBoxClosed", "pillow", "pillowBlue", "benchCushion", "coatRackStanding", "bear", "trashcan",
    ],
  },
  characters: { kit: "mini-characters", models: ["character-male-a", "character-female-a", "character-male-c", "character-female-c", "character-male-e", "character-female-e", "character-worker", "character-knight", "character-raider"], separate: true },
};

function importSources(downloadDir) {
  for (const [, set] of Object.entries(SETS)) {
    const from = join(downloadDir, set.kit, "Models", set.kit === "nature-kit" || set.kit === "furniture-kit" ? "GLTF format" : "GLB format");
    const to = join(SRC, set.kit);
    mkdirSync(to, { recursive: true });
    for (const m of set.models) copyFileSync(join(from, `${m}.glb`), join(to, `${m}.glb`));
    copyFileSync(join(downloadDir, set.kit, "License.txt"), join(to, "License.txt"));
    // kits keep their shared texture either in Textures/ or next to the models (the Nature Kit has none)
    const tex = existsSync(join(from, "Textures", "colormap.png")) ? join(from, "Textures", "colormap.png") : existsSync(join(from, "colormap.png")) ? join(from, "colormap.png") : null;
    if (tex) {
      mkdirSync(join(to, "Textures"), { recursive: true });
      copyFileSync(tex, join(to, "Textures", "colormap.png"));
      if (!existsSync(join(from, "Textures"))) copyFileSync(tex, join(to, "colormap.png"));
    }
  }
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

async function buildMerged(name, set) {
  const doc = new Document();
  doc.createBuffer();
  const scene = doc.createScene(name);
  for (const m of set.models) {
    const src = await io.read(join(SRC, set.kit, `${m}.glb`));
    const map = mergeDocuments(doc, src);
    // gather the merged source's root nodes under one named node so the game can clone it by name
    const holder = doc.createNode(m);
    for (const s of src.getRoot().listScenes()) {
      const merged = map.get(s);
      for (const child of merged.listChildren()) {
        holder.addChild(child);
      }
      merged.dispose();
    }
    scene.addChild(holder);
  }
  await doc.transform(unpartition(), dedup(), weld(), prune({ keepLeaves: false }));
  const file = join(OUT, `${name}.glb`);
  await io.write(file, doc);
  return file;
}

async function main() {
  const i = process.argv.indexOf("--import");
  if (i > 0) importSources(process.argv[i + 1]);
  if (!existsSync(SRC)) throw new Error(`Missing ${SRC}. Run with --import <dir with the Kenney kits>.`);
  mkdirSync(join(OUT, "characters"), { recursive: true });
  const report = [];
  for (const [name, set] of Object.entries(SETS)) {
    if (set.separate) {
      for (const m of set.models) {
        const doc = await io.read(join(SRC, set.kit, `${m}.glb`));
        await doc.transform(dedup(), prune());
        const file = join(OUT, "characters", `${m.replace("character-", "")}.glb`);
        await io.write(file, doc);
        report.push([file, statSync(file).size]);
      }
    } else {
      const file = await buildMerged(name, set);
      report.push([file, statSync(file).size]);
    }
  }
  writeFileSync(join(OUT, "CREDITS.txt"), "3D models: Kenney (www.kenney.nl) Fantasy Town, Platformer, Nature, Castle, Pirate, Furniture and Mini Characters kits, CC0 1.0 Universal.\n");
  for (const [f, size] of report) console.log(`${(size / 1024).toFixed(0).padStart(6)} KB  ${f.slice(ROOT.length)}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
