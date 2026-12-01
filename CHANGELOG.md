# Changelog

Notable changes to the project. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [Semantic Versioning](https://semver.org/).

## [0.17.0] - 2026-12-03

### Added
- **The runner collection:** 24 new runners with their own looks, styles and personalities, from the 100Avatars set by Polygonal Mind, sorted by rarity in the shop:
  - **Common:** Kate (the new free starter), Shiro, Erika, Retroman, Cappy.
  - **Rare:** Jimmy, Jen (hip-hop), Polydancer, Froggy, Olivia (explorer), Samuela (cyberpunk).
  - **Epic:** Captain Cool and Rose (pirates), Dino Kid, Uni, Finn the shark, Cool Banana, Teddy, Moon Girl, Gnome David.
  - **Legendary:** Astronaut, Hugo the alien, Aesthetica, Astrodisco.
  - The original runners stay as the **Classic** collection; anything already bought is kept.
- **Animation made for them in code:** a springy sprint with pumping arms and a bounce, a jump with a tuck, falling, a feet-first slide, crouch, idle with breathing and a look around, walking, the lobby's gestures, a crash, and a celebration on right answers that only moves the upper body so the legs keep running.
- **Personal gestures:** every runner shows off in the shop preview with their own move: a wave, a hip-hop groove, a flex, a salute, a cheer, a cool crossed-arms lean or a twirl.
- **Shop:** each runner shows a rarity badge (Common, Rare, Epic, Legendary, Classic) and a style tag; the grid is sorted by rarity and price, with a coloured edge for rare, epic and legendary.

### Changed
- New players start as Kate; players still on the old free starter (Marco) are switched to Kate once. Marco stays owned and can be equipped again.
- Character files: each new runner is about 200 KB (512 px WebP texture, no facial blend shapes), built by `scripts/build-characters.mjs`.

## [0.16.0] - 2026-12-03

### Added
- **Answer gates in the world:** the question now stands on a billboard over the track and every answer on its own sign in its lane. You answer by running through a sign: it breaks loose and tumbles away, the right answer's sign turns green, a wrong pick turns red, and the billboard swings up out of the way. The question panel stays up as before; once the signs are close enough to read, it keeps only the question.
- **Question difficulty**, picked on the Play screen before a run and remembered:
  - **Easy:** a question now and then (about every 500–750 m), extra reading time, no gauntlets.
  - **Normal:** the classic mix of gates, checkpoints, doors and gauntlets, as before.
  - **Hard:** quick-fire questions about every 10 seconds, all answered on the run (no stops). Only short questions are used (prompts of up to 16 words, answers of up to 5), the question appears 120 m ahead, and obstacles keep coming in between: only the last 38 m before each gate are clear.
- **Hearts:** a run starts with 3. A crash costs a heart instead of ending the run: small obstacles are knocked over, long trains and walls shove you into an open lane, and you blink while briefly safe. Being caught by the patrol or guardian, or missing a corner in the ruins, also costs a heart. The run ends when the last heart is gone; a revive gives two back.
- **Right answers:** every right answer wins a heart back (if one was lost), raises the coin multiplier (up to ×5) and gives a 1.4 s **dash**: a burst of speed with a light trail that smashes through small obstacles. Every hit resets the multiplier.
- **Heart pickup:** a new rare power-up that wins back a heart (15 coins when every heart is full).
- **Coin numbers:** "+N" pops up over every coin you collect, coloured by the multiplier.

### Changed
- **Power-ups redesigned:** a red horseshoe magnet with silver poles, a teal shield with a gold rim and a star, a gold ×2 coin and a red heart, each floating in a bubble over a glow on the ground with a soft beam of light and orbiting sparkles.
- **Effects on the runner:** a hex-patterned bubble while the shield is up, spinning red and blue field rings under the magnet, a gold glow and sparkles with double coins, and a light trail with sparks during the dash.
- **HUD:** hearts at the top that shake when one is lost and pop when one comes back; a multiplier badge that changes colour from ×2 to ×5; power-up chips with icons and a draining timer bar instead of emoji.

## [0.15.0] - 2026-12-02

### Added
- **Districts of Neon City:** a run travels through the Rail District, Chinatown, the Freight Yards and Downtown in its own shuffled order (never the same district twice in a row), 520 m each, plus the underground. Each district has its own buildings, obstacles, trains, light and sound, and its own gameplay:
  - **Rail District:** apartment blocks, overhead power lines, retaining walls, stations with platforms, canopies and commuters, billboards, trains passing on other lines.
  - **Chinatown:** shophouses in red, jade and ochre with upturned eaves and neon signs, strings of lanterns swaying across the line, market stalls with steam, a ceremonial gate. Obstacles are delivery carts, festival arches and market stalls. Far fewer trains.
  - **Freight Yards:** sawtooth warehouses, container stacks, silos, a gantry crane, steam vents, freight passing. Obstacles are pallets, pipe bundles, overhead pipe racks and containers. The most trains, as container freight.
  - **Downtown:** an elevated railway on a viaduct above streets with moving traffic, glass towers with blinking aircraft lights, animated billboards.
- **Transitions:** the two stretches before a district show what's coming (lanterns, containers, power lines), the boundary has an entrance (Chinatown's gate, the yard gantry, the viaduct's abutment), and the light blends across 90 m.
- **District soundscapes:** each district (and the underground and the ruins) has its own background sound under the music: trains and station chimes, market murmur with bicycle bells and plucked strings, machinery and clanks, traffic and horns far below, tunnel ventilation with echoes, insects and birds. One-off sounds are randomised and placed left or right; scenes crossfade over about 3 s; underground is muffled and echoing. Built in the browser from noise, oscillators, a plucked-string model and CC0 samples.

### Changed
- **Modern trains with flat roofs:** commuter and metro cars whose roof deck is exactly at the simulation's 3.2 m roof height. There's a clear walkway with yellow edge lines down the middle, AC pods and cable trays along the edges, gangway bellows joining a train's carriages, and real gaps between cars. Each district has its own livery; Freight Yards trains are container flatcars, flat-topped at 3.2 m.
- **Route shape:** the constant globe bend and endless sway are replaced by a seeded route keyed to distance: mostly straights, gentle left and right turns, the odd long curve, downhill and uphill stretches and short dips, blended over about 60 m, with a slight camera roll into turns.
- **Slimmer characters:** narrower torso and limbs, longer legs, smaller head.
- **Power lines** sit above the camera even on train roofs.

### Performance
- City at Balanced: 99k triangles and 167 draw calls per frame (was about 290k and 240).

## [0.14.0] - 2026-12-02

### Added
- **Stages:** runs in Neon City Run now pass through a varied sequence of stages (never the same kind twice in a row) with ordinary street in between, so no two runs follow the same route.
- **Train-top sections:**
  - Run up a ramp car onto a line of parked trains and along their roofs, 3.2 m up.
  - Gaps between cars must be jumped. If you miss, you drop into the gap and hit the next car.
  - Roof equipment: ventilation units to jump, signal gantries hung across the roofs to slide under, and electrical housings you step around onto the neighbouring roof line.
  - The section ends with a drop back to the track.
  - The camera rises with you, so the town spreads out below.
  - The simulation now has real surfaces: ramps, roofs, falling with gravity, landing, stepping off a roof safely onto empty track, and obstacles with a base height.
  - The layout always leaves a ground route, and the main line runs on an outer lane so a runner who stays down is never boxed in.
- **Underground sections:**
  - You see a portal in a concrete headwall with a lit line sign, then enter ribbed tunnels with strip lights (some flicker), cable trays, signal lamps, and a train's lights rushing past in the next bore.
  - Midway there's a station with platforms, yellow safety edges, tiled walls in the line colour, columns, benches, line signs and advert boards that cycle.
  - You leave through an exit portal back into daylight.
  - The lighting fades into a dark, warm underground palette and back, trains underground are silver metro cars with lit windows, and each tunnel has its own colours.

### Tested
- 20 roof layouts crossed from ramp to drop.
- An unjumped gap crashes into the next car; a jumped gap lands on the next car.
- Stepping off a roof drops safely; roof vents collide at roof height.
- 12 runs produce 12 different stage sequences.
- The 2.5 km fairness run (25 seeds) still passes with stages in the mix.

## [0.13.0] - 2026-12-02

### Fixed
- **Blurry graphics:** the game lowered its render resolution down to 0.6× the screen's CSS size whenever a frame took over 19 ms, which most phones hit, and stayed there. On a 3× phone screen that's a fifth of the native resolution. Each preset now renders at a fixed, sharp resolution (Smooth 1.5×, Balanced 2×, Sharp up to 2.5×). If a device truly can't keep up, it lowers resolution once, by one step, after 8 s, and never below half the native density. Textures now use anisotropic filtering, so the track stays sharp at the low camera's grazing angle.
- **Lag and stutter** (measured, with the CPU throttled 4× to approximate a phone):
  - The curve subdivision split meshes in every direction. It now splits only along the track: city triangles went from 553k to about 290k at Balanced, and the ruins from 104k to 33-48k.
  - The town's buildings no longer draw into the shadow map (246k shadow triangles a frame nobody could see).
  - The per-frame curve pass subdivided new scenery on the spot with slow nested arrays, causing spikes up to 404 ms. Subdivision now uses typed arrays and runs while stretches are pre-built ahead of the runner (spike down to about 33 ms), and the scene-wide pass runs every 128 frames instead of every 16.
  - Scenery stretches are pooled and reused instead of re-cloned. City memory went from 256 MB to 82 MB. The worst update spike fell from 1.8 s to about 0.2 s (throttled).
- Debris now counts as a jump action in the generator, so a jump barrier never follows it too closely across chunk boundaries.

### Changed
- **Brisker start:** the run starts at 13 m/s (was 10).
- **Graphics presets renamed:** Smooth, Balanced and Sharp, each saying what it trades.

## [0.12.0] - 2026-12-02

### Changed
- **Game-style menu sheets for the shop, achievements and results:** a currency bar on top, bright panels with bold outlined titles, icon tiles on sunburst backgrounds, chunky green price buttons, segmented level bars, progress pills with counts, and tabs along the bottom with a big round close button.
  - **Shop:** a large preview of the selected character or board with one clear Buy / Equip button, a grid with a selection ring and Owned/On tags, upgrade cards with level segments showing the seconds, boosts with how many you have, and trails and worlds under More.
  - **Achievements:** their own sheet with Running and Studying tabs. Each card shows a medallion, the goal with its number highlighted, a progress bar ("640/1,000"), the reward, and a Claim award button once it's earned (rewards are now claimed rather than paid silently). Tabs show how many rewards are waiting.
  - **Results:** your runner standing next to Distance and Coins panels, a bar toward your best, the knowledge report and mistakes in clean panels, and Home / Practice mistakes / Run again along the bottom.
- New hand-drawn icons: magnet, double coins, shield, rocket, trophy, medal, runner, star, brain, lock, close.
- **Shields** now also absorb a trip over debris and save you from being caught by the pursuer (the shield is used up).

## [0.11.0] - 2026-12-02

### Fixed
- **Faceted track and floating obstacles:** the curve is applied per vertex, and the ground, track and long walls had too few vertices along their length. So the track looked like a ring of flat facets (an octagon), and finely built obstacles sat on the true curve above those straight chords, looking like they floated. Long meshes are now subdivided into pieces of about 2.5 m, so everything follows one smooth bend.

### Changed
- **Camera:** a telephoto chase view, low behind the runner with a narrow lens, centred on the lane. The runner sits small near the bottom, obstacles and trains loom, and the world visibly bends away at the horizon.
- **Taller obstacles, hitboxes to match:** jumps about 1.2 m (the jump peaks at 2.3 m), slides tower to 3.6-4 m over the same opening, blocks 4-4.5 m. The sparser designs (construction barriers, scaffolding, neon signs, fallen trees) are filled in so they read heavier.

## [0.10.0] - 2026-12-02

### Added
- **Music layers:**
  - Groove: shakers, rimshots, ghost notes, open hats, a light swing in the city, and humanised timing and velocity.
  - A sub bass locked to the kick.
  - Transitions: risers, reverse cymbals and impacts into each phrase, with fills every 4 bars and the beat stripping back for the half bar before a phrase lands.
  - Harmony and melody: electric-piano chords and a clean-guitar pluck in the city; a choir pad and harp in the ruins.
  - Vocal colour: "ooh" chops in the city, choir swells in the ruins.
  - Texture: vinyl crackle in the city, jungle wind in the ruins.
  - Variation every 4-8 bars.
  - Space: low cuts on everything except the bass, and a tempo-synced echo on the leads.
- **Phone-friendly arrangement:** the app keeps every layer but plays the fast parts in eighths.

## [0.9.0] - 2026-12-02

### Added
- **Two mode identities:** "Neon City Run" (a street runner escaping a security patrol through a neon rail district at dusk) and "The Lost Relic" (an explorer fleeing the stone guardian of a stolen relic). Names, story lines, pursuers, areas, obstacles and music follow each theme.
- **Stumble and recover:** small debris (cones, trash, a toppled sign; rocks, bushes, small stumps) trips you instead of ending the run: a lurch forward, slower speed and sluggish steering for 1.5 s, a camera jolt and sound, then you recover. The pursuer closes in; trip again while they're close and you're caught. Works in both modes (the city patrol now chases too).
- **Obstacle library:** several distinct designs per mode, sized to the hitboxes. City: jersey barriers, tire barriers, construction barriers, roadwork gantries, scaffolding, neon signs, shipping containers, graffiti hoardings, tire walls. Ruins: fallen logs, pillar rubble, boulders, carved lintels with glowing glyphs, fallen trees, bamboo gates, collapsed temple walls, pillar drums. The old tree stumps are gone.
- **A new soundtrack:** original compositions per mode played on recorded instrument samples (piano, trumpet, trombones, brass section, horns, strings, guitars, bass, taiko, timpani), arranged live in six levels that build with the run: theme, groove, brass call-and-response, fast repeated-note piano with runs, brass on the theme with key lifts and a tempo push, and a breakdown-and-rebuild beyond 2 km.
- **Sound checklist completed:** lane switch, trick whoosh, stumble and recovery, caught, pause and resume, hide/show question, mode select, purchases.

### Changed
- **Question selection rebuilt:** a persistent shuffled deck shared by both modes and kept across restarts. Every question is served once per pass in an order that's never the same; questions you got wrong come up a little more often; the deck reshuffles without replaying what you just saw. Statistically tested over hundreds of simulated runs.
- **More time to answer:** gate time now comes from reading and reaction time (7-15 s, median 11.9 s on the bundled bank, up from a 9 s cap), the whole approach is kept clear, and the question panel stays up until its gate (hide it if you like) with a bar showing how much of the approach is left. Twice as many questions can appear on gates (329 of 680, up from 168).
- **Camera and proportions:** a slightly smaller runner and a camera pulled back and up, so obstacles read taller and more of the track is visible.
- **Corner run-ups** in the ruins are always busy up to the clear 22 m before the turn.

## [0.8.0] - 2026-12-01

### Added
- **Launch screen:** a branded splash painted instantly (no blank screen), then a progress screen while storage, fonts and the lobby load (never longer than needed, capped at 2.5 s), fading into the lobby.
- **Audio at launch:** the Android app starts the menu music straight away; in browsers, which require a tap before any sound, a clear "Tap for sound" chip appears until audio is on.
- **Gate panel:** compact, high on the screen, with a "Got it ✓" button; it also minimises itself after a reading time scaled to the question's length, leaving a small chip with the answer letters (tap to read again).
- **Visual identity everywhere:** one game design language (panels, chunky buttons, ribbon headers, fields, pop-in dialogs) with a look per section: a market awning in the shop, a gold hall of records in Progress, a wooden library for study sets, sky blue for the profile, chalkboard green for practice.

### Changed
- **Soundtrack rebuilt:** clean synthesis with no saturation (the source of the distorted, buzzy tone), a 64-bar song form per track (intro, A, B, breakdown, build, drop) with 16-bar melodies, a sine-based bass instead of low sawtooths, FM bells and soft leads, mid-register horns, short group shouts instead of buzzing chants. Renders at about half the CPU.
- **Sound effects remapped** to cleaner samples at natural pitch (nothing pitched down), coin chimes that rise through a streak and never smear, at most 3 copies of a sound at once; recorded CC0 jingles (Kenney Music Jingles) for game over, victory and GO; clean countdown ticks.
- **Character animation:** a pose layer that never accumulates (this fixes the leg spinning like a wheel on the board), hip swing limited to a natural range, a calmer run cycle at speed, slimmer proportions (narrower torso and limbs, smaller head, longer legs).
- **Stronger curved world:** the track visibly falls away and swings left and right.
- **Pacing:** worst empty stretch 2.09 s in the town (test-enforced 2.1 s), 2.56 s in the ruins.

## [0.7.0] - 2026-11-30

### Added
- **Rolling world:** the track crests, dips and bends away into the distance (a vertex bend applied to every material; purely visual), with a higher, steeper chase camera, like the classic runners.
- **Track lanes and overhead structures (town):** every lane has a gravel bed, sleepers and steel rails; steel gantries every 20 m carry swaying cables of coloured lantern lights.
- **Ruins details:** carved archways with hanging vines and torches over the causeway, prayer flags across bridges and cliff paths.
- **Tricks:** jumps are sometimes front flips, 360 spins or side flips; slides are sometimes barrel rolls or forward rolls; an occasional 360 while running; kickflips on the board. Visual only, so hitboxes and timing never change.
- **Skateboard riding:** a side-on stance with arms out and legs apart, swaying and carving into turns; the board yaws, tilts and flips.
- **Mode picker:** START opens a sheet to choose Sky Town Dash or Ruins Run.
- Pause works during the countdown (it waits); Resume continues it; End run works any time.
- Gate answers are listed in full in the question panel; the lane signs show big A/B/C letters.

### Changed
- **Denser, harder runs:** dead space at the start and end of every pattern is trimmed; coin-only and cart patterns got obstacles; corner run-ups in Ruins Run have jump/slide rows. Measured: the town's worst empty stretch fell from ~5.6 s to 2.3 s (mean 0.8 s), Ruins from ~5.2 s to 2.7 s.
- **Barricades:** lane-wide, substantial barriers per area (striped boards, hazard boards, palisades, lashed logs, carved stone, bamboo); long barricades run along a lane (new barricade sequences: corridor, chicane, gauntlet, wall run, stagger). The jump barricade is 1.0 m tall.
- **Fairness, enforced by tests:** reachability check (from any lane there is a path through), safe seams between chunks (14 m between lane blockers, 16 m between jump/slide obstacles), no slide within 18 m after a required jump; the autopilot survives 2.5 km on 25 seeds.
- **Questions:** game runs shuffle due/weak items and draw fresh ones from the whole pool, skip questions shown in the last 3 runs, and a question answered correctly in the last 24 h pays 20% of the coins (no farming).
- **Upgrades** cost 450 / 1,000 / 2,000 / 3,800 / 6,500 coins (13,750 to max).
- Taller characters (longer legs, slightly larger) and buildings scaled up to match (3.9 m floors, taller back row, bigger trees and stalls).
- Safe areas: screens, the run HUD, tab bar and controls keep clear of the status bar and gesture/nav bar (with minimums in the Android app).
- Performance: barricades and trains are built once per look and merged into a few meshes.

## [0.6.0] - 2026-11-30

### Added
- **Long trains in Sky Town Dash:** caravans of painted wagons (Market Quarter), cargo trains of crates and barrels (Skyship Docks) and armoured supply trains (Castle Ramparts) block a whole lane for 20–40 m. There are patterns where two trains leave one safe lane, trains you switch between, trains combined with walls and jump/slide obstacles, and oncoming trains with headlamps.
- **Start sequence:** a tile reveal into the level, a banner with the mode, area and your best to beat, then 3, 2, 1, GO! with sound and a camera sweep from the runner's face to the chase view. Nothing moves and input is ignored until GO.
- **Game-style lobby UI:** a top resource bar (profile, streak, board rides, coins), a striped daily-goal bar with a reward chest, a chapter-style mode title with arrows, labelled icon rails, a big START button, chunky illustrated bottom tabs, and a full set of hand-drawn icons.
- Town streets: a second, taller row of buildings, kerbside barrels, crates, benches and flowers, bunting strung across the street, and a castle on the horizon.

### Changed
- **Music is much more intense:** faster tempos, heavier drums and sub-bass, saturation, a hall for the chants and brass, warrior chants from 250 m (louder, with a deeper octave), impacts when the music steps up, and full intensity by ~1.1 km. A compressor and limiter on the music bus make it loud without clipping; big sound effects briefly dip the music. Default music volume is 75%.
- **Harder town runs:** more frequent obstacles (trains favoured), difficulty tiers unlock sooner (300 m, 1 km), and chunks tighten to 85% of their length by ~2 km. Combos that couldn't be dodged at top speed were widened.

## [0.5.0] - 2026-11-30

### Added
- **Lobby:** the home screen is now the runner's rooftop hideout above Sky Town at golden hour (sofa and bookcase of reviewers, study desk, pinned study board, string lights, your board on a crate, the town and floating islands behind). Your character is always doing something: looking around, waving, stretching, checking the study board, typing at the desk, sitting on the sofa, taking in the view, kicking, hopping, picking up a coin. Tap them and they wave. A game-style HUD shows best run, level, daily goal, streak, shop, practice, mistakes and the game mode; tap anywhere to play. Study cards are below.
- **World areas that change as you run:** Sky Town Dash goes Market Quarter → Skyship Docks (jetties with moored skyships bobbing among the clouds) → Castle Ramparts (a road along a great wall, towers, siege engines in the courtyard below). Ruins Run goes Jungle Causeway → Temple Halls (torch-lit carved corridors) → Cliffside Falls (cliff walls, waterfalls, a river far below). Each area has its own sky, fog and light, blended across a monumental gateway.
- **Living world:** flickering torches, flowing waterfalls and rivers, drifting mist, swaying flags and banners, bobbing skyships, flocks of birds.
- **Music that builds:** five intensity levels per mode that follow the run. Ruins Run grows from a mysterious flute into taiko, strings, warrior group chants, brass and choir; Sky Town Dash grows from a filtered intro into a full groove with rotating melodies. Optional stem files for your own tracks (docs/AUDIO.md).
- New hand-designed obstacle patterns: coin arcs, slalom, split choice, jump-then-slide, narrow pass, rhythm (jump, slide, jump).

### Changed
- **Ruins Run path readability:** a paved causeway with carved raised curbs over a misty drop, so the path is unmistakable. Corners come every 120–200 m instead of 200–320 m. Before a corner, the turn side opens up, a torch-lit arch frames the side passage, a carved temple wall closes the way ahead, and the camera leans toward the turn.
- **Obstacles** are larger and more detailed and themed per area (market barricades and awnings, hoisted cargo, portcullises and siege engines, toppled columns, carved lintels, fire braziers, bamboo gates, statue heads). Hitboxes are unchanged.
- Each mode loads only its own models.

## [0.4.0] - 2026-11-29

### Added
- **Ruins Run**, a second game mode: a winding stone path through jungle ruins with rope bridges, corners you must turn at (swipe left/right) or fall, raiders who chase you after a stumble and catch you on the second, and its own obstacles and scenery. Modes are picked on the Play screen; the last choice is remembered.
- Music: a menu theme, a theme per game mode and defeat/victory cues, with crossfades between screens and no restart on revive. Built-in generated music plays until you add your own MP3s (see docs/AUDIO.md, with AI prompts and export settings).
- Sound effects for jump, landing, slide, coins, power-ups, crashes, buttons, corners, answers and rhythmic footsteps (Kenney, CC0).
- Audio settings: master, music and effects volume, mute music, mute effects; saved on the device.

### Changed
- Jumps are higher (2.3 m apex, 0.8 s) with a fast rise and a heavier fall, a takeoff stretch, an airborne pose, and a landing squat with camera dip and dust.
- The slide is a low feet-first slide with a lean back, smooth blend in and out, and a dust trail.
- The home screen button now just says "Play".

## [0.3.0] - 2026-11-29

### Added
- Complete visual overhaul ("Storybook Sky Town"): modular townhouses, hand-painted cobblestone streets, timber bridges over a stone causeway, floating islands, market stalls, lanterns, banners and trees, built from Kenney CC0 kits.
- Animated characters (8 to choose from) with blended idle, sprint, jump, fall, slide, crash and celebrate animations, lane-change lean and landing squash.
- Golden-hour lighting with soft shadows, sky dome, fog, reflections; coin sparkles, dust, bursts, drifting leaves, speed lines, camera shake and speed FOV.
- Themed obstacles (barrel rows, banner gates, market stalls, carts), gold coins, glowing power-ups, stone answer gates with wooden signs.
- New HUD, game fonts, loading screen with tips, shop with a 3D turntable preview and character portraits.
- Asset pipeline (`scripts/build-assets.mjs`) and art direction document.

### Changed
- The in-game currency is shown as coins.

## [0.2.0] - 2026-11-29

### Added
- Free AI questions with your own key: Groq, OpenRouter, Gemini or any OpenAI-compatible API, paced for free-tier limits, with an optional double-check.
- Runner-style shop: characters with outfits and accessories, boards you ride (absorb a crash; high jump, steady or magnet), power-up upgrades, consumables (board rides, head start, score booster), trails and worlds, with a 3D preview.
- Animated arms and legs on the runner.
- Screenshots in docs/screenshots.

### Changed
- Faster start: heavy screens, the 3D engine, import parsers and bundled questions load only when needed (main bundle 1,005 KB → 590 KB).
- Smoother play on weak phones: merged scenery (fewer draw calls), adaptive render resolution, graphics quality picked from the device.

### Fixed
- Topic mastery no longer shows 100% right after wrong answers.
- Gate answer labels no longer leak GPU memory.
- The gate question banner no longer covers the quill counter.

## [0.1.0] - 2026-11-29

### Added
- 3D endless runner: three lanes, jump, slide, obstacles, quills, magnet/shield/double power-ups, rising speed, revive, pause, high score, FPS meter.
- Question encounters in the run: answer gates (slow motion), checkpoints, knowledge doors, gauntlets and guardian bosses; wrong answers never end a run.
- Results screen with a knowledge report (per topic, mistakes with explanations, next review) before the run score.
- Study modes: practice, flashcards with self-rating, error notebook, timed mock exams (CSE Professional/Subprofessional blueprints).
- FSRS spaced repetition, topic mastery with coverage and an evidence threshold, adaptive session builder, progress screen, study plans with realism warnings, streaks with a freeze day.
- Reviewers: create, import, manage, approve, edit, report questions; view the source page of any question.
- On-device import of PDF, DOCX, PPTX, TXT/Markdown and images (OCR), with outline detection, existing-question extraction, answer keys, generated questions, validation, duplicate removal and a processing report listing unreadable pages.
- Bundled reviewers: Civil Service Exam community set (680 questions, Mock Reviewer PH, MIT) and Math Starter (41 original questions).
- Study assistant with cited passages (AI answers through the optional proxy).
- Cosmetics shop (quills only), achievements, accessibility settings (text size, reduced motion, calm mode, on-screen buttons).
- Data export and delete-all; local-first storage.
- Android app (Capacitor) and offline web app (service worker).
- Supabase schema with Row Level Security and the AI proxy Edge Function (not yet deployed).
- Phase 0 documentation and research.

### Changed
- Licence changed to all rights reserved.
