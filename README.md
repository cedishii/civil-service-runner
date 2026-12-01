# Civil Service Runner (working name)

A mobile-first study game: import almost any learning material (PDF, Word, PowerPoint, notes, photos of pages), turn it into a source-cited, validated question bank, then practise it inside a 3D endless runner and calm study modes that adapt to what you still need to learn.

The Philippine Civil Service Exam is the first bundled subject (680 community practice questions, MIT-licensed, plus original math questions). The platform works for any subject.

## Status

The MVP is built and tested (see [docs/ROADMAP.md](docs/ROADMAP.md)). Still waiting on owner actions: the phone performance test, a Supabase project and an AI key.

## Screenshots

| | | |
|---|---|---|
| ![Home](docs/screenshots/01-home.jpg) | ![Run with board](docs/screenshots/03-run-board.jpg) | ![Answer gate](docs/screenshots/04-run-answer-gate.jpg) |
| ![Checkpoint feedback](docs/screenshots/06-run-feedback.jpg) | ![Results](docs/screenshots/07-results.jpg) | ![Progress](docs/screenshots/08-progress.jpg) |
| ![Shop](docs/screenshots/09-shop-characters.jpg) | ![Boards](docs/screenshots/10-shop-boards.jpg) | ![Mock exam](docs/screenshots/13-mock-exam.jpg) |

Regenerate with `npx playwright test screenshots`.

## Run it

Requirements: Node 22+ (24 used), npm.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests
npx playwright test   # end-to-end (after: npx playwright install chromium)
```

### Android

```bash
npm run build
cd apps/client && npx cap sync android
cd android && gradlew.bat assembleDebug    # needs JAVA_HOME = a JDK 21
```

The debug APK lands in `apps/client/android/app/build/outputs/apk/debug/app-debug.apk`.

### Optional AI generation (free)

Imports work offline with the built-in generator. For AI-written questions at no cost, get a free Groq key (console.groq.com/keys) and paste it into Profile → AI questions → Free AI key. Alternatively, deploy `supabase/functions/generate` (the API key stays on the server) and paste its URL into Profile → AI generation. See [docs/AI_SYSTEM.md](docs/AI_SYSTEM.md).

## Structure

```
apps/client          React + Vite app, Capacitor Android project
packages/game        3D runner (simulation + Three.js view), knows nothing about subjects
packages/questions   question checking, gate fit, validation
packages/learning    FSRS scheduling, mastery, sessions, analytics, plans
packages/reviewer    on-device document import and question generation
packages/content     bundled reviewers (vendor/mrph is MIT, see its LICENSE)
packages/contracts   shared types
supabase/            cloud schema with RLS and the AI proxy function
docs/                project knowledge base
```

## Documentation

All project knowledge lives in [docs/](docs/README.md).

License: All rights reserved (see LICENSE). Bundled third-party content keeps its own licence: questions (`packages/content/vendor/mrph/LICENSE`, MIT) 3D models (Fantasy Town, Platformer, Nature, Castle, Pirate, Furniture, Mini Characters kits), sound effects and music jingles by Kenney (`art/sources/kenney/*/License.txt`, `apps/client/public/audio/sfx/LICENSE-kenney.txt`, CC0). Runner characters from 100Avatars by Polygonal Mind (free to use in any project; `apps/client/public/assets/characters/CREDITS.txt`), animated in code. The soundtrack is composed in code and played on instrument samples from the FluidR3_GM soundfont by Frank Wen (CC BY 3.0, via midi-js-soundfonts; `apps/client/public/audio/inst/CREDITS.txt`).
