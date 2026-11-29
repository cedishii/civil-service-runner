# Art Direction and Visual Overhaul Plan

**Date:** 2026-11-29 · **Status:** Phases V1–V6 built; V7 review pass done for the run, results, HUD and shop (see §8) · **Owner of this doc:** art direction

## 1. Assessment of the current visuals (v0.2.0)

Inspected from the running game (screenshots in `docs/screenshots/`) and the code (`packages/game/src/view/`).

| Area | Current state | Problem |
|---|---|---|
| Engine/architecture | Three.js renderer reading a deterministic simulation; React HUD overlay | Fine. The view can be replaced without touching gameplay |
| Character | Capsule body, sphere head, box limbs, procedural swing | Reads as a placeholder; no real animation, no squash or anticipation |
| Track | One flat beige box per 40 m tile, two thin lines | Empty, flat, no material detail |
| Scenery | Random grey/beige boxes ("towers") | Boxy, repetitive, procedural-looking, no identity |
| Obstacles | Plain boxes (wall, bar, low block, cart) | Unreadable as objects; no theme |
| Pickups | Octahedron "quills", icosahedron power-ups | Abstract; no satisfying collect feedback |
| Lighting | Hemisphere + one directional light, no shadows, flat fog | No depth, no time of day, objects float |
| Sky | Solid colour | No atmosphere |
| VFX | None except a box trail | No feedback for pickups, landings, crashes, speed |
| Camera | Fixed follow | No feel for speed, impacts or boosts |
| UI/HUD | Clean but generic dark pills and cards | Functional, not game-like; no loading screen |

## 2. Art direction: "Storybook Sky Town"

A courier dashes along a stone-and-plank causeway through a cheerful, hand-made-looking floating town at golden hour. Market stalls, timber houses with red and teal roofs, lanterns, banners, hedges and trees line the road, and grassy floating islands drift in a warm, hazy sky.

- **Shapes:** soft, bevelled, chunky forms with readable silhouettes (no raw cubes). Slightly exaggerated proportions: big heads on characters, tall roofs, fat lanterns.
- **Palette:** warm sand and stone road; terracotta, teal and red roofs; leaf greens; a golden sun against a blue-violet sky. Gameplay colours stay distinct: gold for coins, teal for good, coral for danger, violet for questions.
- **Light:** low warm key light with soft shadows, cool sky fill, horizon haze. Fog colour matches the horizon so the world fades instead of popping.
- **Motion:** everything alive but calm. Banners sway, lanterns bob, leaves drift, coins spin and bounce, clouds slide.
- **Readability first:** obstacles keep consistent, learnable silhouettes (low = barrels and fences → jump; overhead = market awning or banner beam → slide; full block = cart or stacked crates → change lane).

Visual references (inspiration only, nothing copied): the stylized, bevelled diorama look of modern mobile runners and platformers (bright readable obstacles, golden-hour lighting, juicy pickups), cozy town builders (modular timber and roof architecture), and Kenney's own sample scenes (consistent kit-based worlds).

## 3. Elements to improve

1. **Character:** a real rigged, animated model with state-blended animation (idle, sprint, jump, fall, crouch-slide, crash, celebrate), lane-change lean, landing squash, a board pose.
2. **Track:** cobblestone and plank causeway with kerbs, side rails, lamp posts, a visible edge with depth below.
3. **Scenery:** modular storybook houses assembled from wall, window, door, roof and chimney pieces in many variants; market stalls, trees, hedges, fountains, banners and floating grass islands at varied distances.
4. **Obstacles and props:** themed models per obstacle type, keeping the same hitboxes.
5. **Pickups:** gold coins with spin, bob, glint and a sparkle burst; power-ups as distinct glowing items.
6. **Gates and checkpoints:** stone archways with hanging wooden answer signs.
7. **Lighting and atmosphere:** golden-hour sun with shadows on medium/high quality, gradient sky dome with sun glow, matching fog, ACES tone mapping.
8. **VFX:** coin sparkles, landing dust, speed lines, crash shake, board glow, correct/wrong bursts, drifting leaves.
9. **Camera:** smooth follow with speed-based FOV, shake on impact, a gentle lane-change lag.
10. **UI/HUD:** game typography (Fredoka + Inter, OFL), icon-led HUD, loading screen, a richer results screen.

## 4. Free tools and asset libraries: checked and chosen

| Tool / library | Checked (2026-11-29) | Verdict for this project |
|---|---|---|
| **Kenney** (Fantasy Town Kit, Nature Kit, Platformer Kit) | CC0; GLB models; downloaded through the public "continue without donating" flow; consistent bevelled style; Platformer Kit has 5 rigged characters with 25 animations each (idle, sprint, jump, fall, crouch, die, emotes…) | **Used now** as the base of the whole world, the characters and their animations |
| **Poly Haven / ambientCG** | CC0; API reachable | Realistic PBR textures clash with the stylized kit. **Used only lightly** (none needed in phase 1); the art direction prefers the kit's flat colour atlas |
| **three.js built-ins** (GLTFLoader, SkeletonUtils, AnimationMixer, BufferGeometryUtils) | MIT, already a dependency | **Used** for loading, cloning, animation blending and merging |
| **glTF-Transform** | MIT, npm | **Used** to merge kit files, dedupe the shared texture, prune and quantize |
| **Fontsource** (Fredoka, Inter) | OFL fonts as npm packages | **Used** for UI typography (bundled, works offline) |
| **Mixamo** | free with an Adobe ID; FBX only; humanoid rigs | **Not needed now**: the Kenney characters already ship the needed animations. Useful later if a custom humanoid hero is made |
| **Meshy** | free plan: 100 credits/month, CC BY 4.0 (attribution), newest-model downloads excluded on free | **Owner-optional** for a unique hero character or landmark later; needs the owner's account |
| **Tripo** | free tier license reported as CC BY 4.0 by Tripo, non-commercial by a competitor (unresolved) | Same as Meshy; verify the licence on the account first |
| **Hunyuan3D 2.1** | Tencent community licence (not valid in EU/UK/South Korea); needs 10 GB VRAM for shape, 29 GB with texture | **Not usable on this PC** (RTX 3060 Laptop, 6 GB) |
| **TRELLIS.2** | MIT (reported); about 24 GB VRAM | **Not usable on this PC** |
| **Krea / Leonardo** | free daily credits, account required, terms vary | Owner-optional for concept art; not required because the kit defines the look |
| **Blender** | free; not installed here | Not required: merging and optimising happen in glTF-Transform. Owner can install it later for custom edits |
| **Cascadeur** | free tier for non-commercial use | Not needed (kit animations plus code blending and procedural lean) |

**Workflow for future custom assets:** export GLB → put the file in `art/sources/` → run `npm run assets` (glTF-Transform optimise) → reference the node or clip name in `packages/game/src/view/assets.ts`. Characters need clips named `idle`, `sprint`, `jump`, `fall`, `crouch`, `die` (the Kenney names), so a Mixamo or Meshy character can be dropped in by renaming its clips.

## 5. Animation plan

- `AnimationMixer` per character with cross-fades (0.1–0.18 s) between states driven by the simulation: idle (pre-run, pause) → sprint (time scale follows run speed) → jump (on take-off) → fall (descending) → sprint (on landing, with a squash). Slide uses `crouch` with a forward lean; crash plays `die`; correct answers play a quick `emote-yes` upper-body flourish; board rides use `idle`, crouched and leaning.
- Procedural layers on top: lean into lane changes (roll and yaw follow lateral velocity, never snapping), landing squash/stretch, a breathing bob in idle, and an anticipation crouch on jump.
- Environment animation: swaying banners and trees, bobbing lanterns, spinning coins, drifting clouds and islands, falling leaves.

## 6. Technical approach

- **Assets:** a build script (`scripts/build-assets.mjs`) uses glTF-Transform to merge the selected kit models into a few files (`env.glb`, `props.glb`, `characters/*.glb`), dedupe the shared `colormap` texture, prune and quantize. They're served from `apps/client/public/assets/` and cached by the service worker.
- **Runtime:** `AssetLibrary` loads once (with a progress callback for the loading screen) and gives shared-geometry clones by name. Static scenery for each track tile is merged per material, so draw calls stay low. Instances are pooled.
- **Gameplay untouched:** the simulation, hitboxes and timings stay exactly the same; only the view changes. All existing unit and end-to-end tests keep passing.
- **Quality presets:** low = no shadows, fewer props, no particles beyond essentials; medium = shadows 1024, props; high = shadows 2048, more particles. Adaptive resolution stays.
- **Fallback:** if assets fail to load (offline first launch without cache), the game still runs with the current procedural shapes.

## 7. Phases

| Phase | Work | QA |
|---|---|---|
| V1 | Asset pipeline, AssetLibrary, loading screen | assets load in browser, sizes measured |
| V2 | Animated character with blended states | screenshots: idle, run, jump, slide, crash |
| V3 | Environment: causeway, modular houses, props, islands, sky, golden-hour light and shadows | gameplay screenshots, draw calls and frame time |
| V4 | Themed obstacles, coins, power-ups, gates and checkpoints | readability check in screenshots |
| V5 | VFX and camera feel | screenshots of pickups, landing, crash |
| V6 | UI/HUD and screen polish, fonts | screenshots of every screen |
| V7 | Review pass: compare with this direction, fix what still looks unfinished | final screenshot set |

## 8. As built and review log (2026-11-29)

**Built:**
- `scripts/build-assets.mjs` merges 62 Fantasy Town and 31 Platformer Kit models into `env.glb` (725 KB) and `props.glb` (311 KB) with one shared texture each. 8 Mini Characters (about 150 KB each, 25+ animations) live in `characters/`; only the equipped one loads. Sources and Kenney licences are in `art/sources/kenney/`.
- `WorldView` (`packages/game/src/view/world-view.ts`) replaces the boxy renderer:
  - **Light and sky:** golden-hour sky dome with sun glow, matching fog, ACES tone mapping, soft studio reflections, a high side key light with shadows (medium/high quality).
  - **World:** pooled 40 m stretches baked into a few draw calls each, and floating islands and clouds for depth.
- **Scenery** (`scenery.ts`):
  - **Road:** hand-painted cobblestone road (generated texture), timber bridges with right-sized planks, a stone causeway dropping away below the road.
  - **Town:** modular storybook townhouses (stone ground floor, timber upper floors, windows, doors, balconies, gable roofs, chimneys); plazas with trees, stalls, fountains, hedges and flowers; lanterns and banners.
- **Character:** animated Mini Character with cross-faded idle/sprint/jump/fall/crouch/die states, sprint speed tied to run speed, a celebrate flourish on correct gate answers, lean into lane changes, landing squash, and a shaped glider board.
- **Obstacles:** barrel-and-crate rows (jump), timber banner gates (slide), market stalls and loaded carts (change lanes), moving carts; gold coins with reflections; star/heart/jewel power-ups with glow rings; stone-pillar answer gates with wooden signs; a checkpoint arch with flags.
- **VFX:** coin sparkles, power-up and correct/wrong bursts, landing dust, crash dust and camera shake, drifting leaves, speed lines, a speed-based FOV kick.
- **UI:** Fredoka/Inter fonts, icon HUD badges with depth, a loading screen with tips, raised buttons, card and toast animations, a styled pause/crash card, a shop with a turntable 3D character preview and rendered portraits.

**Review passes (screenshots inspected each time):**
1. First render: road flat and lilac, giant blue shadows, a cloud wall in front, dull coins → hand-painted cobbles, a higher side sun, clouds moved out of the sightline, gold coin material.
2. Second render: oversized cobbles and planks, dark metal → finer cobbles, 1.5 m planks, environment reflections.
3. HUD pass: generic pills → icon badges, Fredoka numerals, coin icon.
4. Board looked like a white slab → shaped, bevelled deck with stripe and glow.
5. Shop preview still showed the old procedural figure in a T-pose → real models via skeleton-aware cloning, idle animation, rendered portraits.

**Known remaining gaps (next art iteration):**
- Characters are from a shared CC0 library; a unique hero (Meshy/Tripo plus Mixamo, owner account needed) would give the game its own identity.
- No post-processing bloom (kept off for mobile performance); glow is faked with additive sprites.
- The answer signs are readable only in the last ~40 m; the banner HUD carries the question until then.
- Frame time on real phones is unmeasured (TD-004 gate); headless CPU rendering is slow, so the functional end-to-end test uses the low preset.
