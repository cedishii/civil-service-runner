// Builds the runner characters from 100Avatars VRM files (Polygonal Mind, free to use in any project;
// see docs/CREDITS.md). Each VRM is a glTF with one skinned mesh on a standard Mixamo skeleton.
//
//   node scripts/build-characters.mjs <dir-with-vrm-files>
//
// Output: apps/client/public/assets/characters/h-<name>.glb, small enough to ship many of them:
// textures down to 512 px WebP, face morph targets and the VRM extension data dropped, geometry
// welded and quantized-free (the skinning stays exact). Animation is generated in the game.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTTextureWebP } from "@gltf-transform/extensions";
import { dedup, prune, textureCompress } from "@gltf-transform/functions";
import sharp from "sharp";
import { readdirSync, statSync, mkdirSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const OUT = process.env.OUT_DIR ?? join(ROOT, "apps", "client", "public", "assets", "characters");
const src = process.argv[2];
if (!src) {
  console.error("usage: node scripts/build-characters.mjs <dir-with-vrm-files>");
  process.exit(1);
}
mkdirSync(OUT, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

for (const file of readdirSync(src).filter((f) => f.toLowerCase().endsWith(".vrm"))) {
  const name = basename(file, ".vrm").replace(/^100Avatars_\d+_/, "").replace(/[^A-Za-z0-9]+/g, "").toLowerCase();
  const doc = await io.read(join(src, file));
  const root = doc.getRoot();
  // drop facial blend shapes (the game never uses them; they are most of the file)
  for (const mesh of root.listMeshes())
    for (const prim of mesh.listPrimitives()) for (const t of prim.listTargets()) { prim.removeTarget(t); t.dispose(); }
  for (const mesh of root.listMeshes()) mesh.setWeights([]);
  // flat, slightly glossy toon-friendly materials
  for (const m of root.listMaterials()) {
    m.setMetallicFactor(0);
    m.setRoughnessFactor(0.75);
    m.setAlphaMode(m.getAlphaMode() === "BLEND" ? "MASK" : m.getAlphaMode());
  }
  // a fresh document drops the VRM extension data (unknown to the loader anyway)
  root.setExtras({});
  doc.createExtension(EXTTextureWebP).setRequired(true);
  await doc.transform(prune(), dedup(), textureCompress({ encoder: sharp, targetFormat: "webp", resize: [512, 512], quality: 82 }));
  const out = join(OUT, `h-${name}.glb`);
  await io.write(out, doc);
  console.log(`h-${name}`.padEnd(22), `${(statSync(join(src, file)).size / 1024).toFixed(0)} KB ->`, `${(statSync(out).size / 1024).toFixed(0)} KB`);
}
