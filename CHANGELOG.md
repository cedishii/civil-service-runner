# Changelog

Notable changes to the project. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [Semantic Versioning](https://semver.org/).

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
