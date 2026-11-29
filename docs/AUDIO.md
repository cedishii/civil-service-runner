# Audio

How music and sound effects work in the game, and how to replace the built-in music with your own tracks.

## What plays when

| Screen | Track | File name (in `apps/client/public/audio/music/`) |
|---|---|---|
| Menus (home, play, shop, profile…) | Adventure ambience | `adventure-ambience.mp3` |
| Sky Town Dash (city mode) | Track 01 – Urban Rush | `urban-rush.mp3` |
| Ruins Run (temple mode) | Track 02 – Relic Pursuit | `relic-pursuit.mp3` |
| Run over | Short defeat cue | `defeat-cue.mp3` |
| New best distance | Short celebration cue | `victory-cue.mp3` |

- **Until a file exists, the game plays its own built-in music** for that slot. The built-in music is generated in code (no samples, no licence issues). Drop in an MP3 with the exact name and it is used automatically on the next launch. No code changes are needed.
- **The run music builds.** Each mode's built-in score has five intensity levels that follow the distance run: about 0–120 m calm, then 450 m, 1 km and 1.8 km steps up. Layers enter on bar lines with two-bar fades, and the music eases back while a question card is open. Ruins Run starts as a mysterious drone with a lone flute. Toms and a plucked ostinato come in next, then taiko, driving strings and bass, then a group of warriors chanting ("HA!", "OH… HEY!") with brass, and finally choir, taiko rolls and a horn on the melody. Sky Town Dash opens from a filtered pad into groove, hook, arpeggio lift and full energy, with verse/chorus changes every 8 bars and rotating melodies.
- The music is built to be intense: 118–128 BPM, heavy drums and sub-bass, warrior chants from about 250 m, full force by about 1.1 km. A compressor and limiter on the music bus keep it loud without clipping, and big sound effects (jumps, crashes) briefly dip the music so they always cut through. Default music volume is 75%.
- Music crossfades over about 1.2 s when you change screen. It keeps playing (no restart) through revives and "Run again".
- Cues duck the music, play once, then the music comes back up.
- Loops are seamless: files are decoded once and looped sample-accurately (no gap at the loop point).

Code: `apps/client/src/lib/audio.ts` (`audio.setMusic()`, `audio.cue()`, `audio.sfx()`; file names are in `TRACK_FILES`).

## Settings

Profile → Audio has master, music and sound-effect volume sliders and separate mute switches for music and sound effects. They are saved on the device and applied smoothly (no clicks).

## Sound effects

All sound effects are by Kenney (CC0, public domain), in `apps/client/public/audio/sfx/` (licence: `LICENSE-kenney.txt`).

| Checklist item | File | Plays on |
|---|---|---|
| Jump takeoff: short energetic whoosh | `jump.ogg` | jump |
| Landing: satisfying impact | `land.ogg` | touching the ground after a jump |
| Slide: fast friction/swoosh | `slide.ogg` | slide start |
| Coin collection: bright metallic chime | `coin.ogg` | each coin (pitch varies slightly) |
| Power-up activation: magical electronic | `powerup.ogg` | picking up a power-up |
| Obstacle collision: impactful thud | `crash.ogg` | crash (softer, higher for a sideswipe) |
| Button click: soft UI feedback | `click.ogg` | any button |
| Game over: short descending cue | `gameover.ogg` / `defeat-cue.mp3` | run ends |
| Victory: uplifting jingle | `victory.ogg` / `victory-cue.mp3` | new best distance |
| Running footsteps: synced, rhythmic | `step-stone-0..4.ogg`, `step-grass-0..4.ogg` | every stride, faster as you speed up (stone in the city, grass in the ruins) |

Also: `turn.ogg` (turning a corner), `correct.ogg` / `wrong.ogg` (answers), `board.ogg` (board ride), `card.ogg` (question card opens).

To replace a sound, overwrite the file with one of the same name (OGG, mono or stereo, 44.1 kHz).

## Making your own music with AI

### Stems (optional, for music that builds)

To make your own tracks build with the run like the built-in ones, export **stems**: the same loop split into layers, all exactly the same length and starting together.

| File | Plays from |
|---|---|
| `relic-pursuit.mp3` | the start (calm base layer) |
| `relic-pursuit-2.mp3` | level 1 (~120 m) |
| `relic-pursuit-3.mp3` | level 2 (~450 m) |
| `relic-pursuit-4.mp3` | level 3 (~1 km) |
| `relic-pursuit-5.mp3` | level 4 (~1.8 km) |

The same pattern works for `urban-rush`. Any stem you leave out is skipped; with only the main file, it simply loops.

### Export format

- **MP3, 192–320 kbps, 44.1 kHz, stereo.** (OGG also works if you change the extension in `TRACK_FILES`.)
- **Loops:** trim the start and end on bar boundaries so the end flows into the start. Remove any fade-in/fade-out and any silence at the start or end. Cues (defeat, victory) should be 2–4 s and not loop.
- **Length:** 1–3 minutes for loops. Longer files only cost download size.
- **Loudness:** about −14 LUFS integrated with peaks below −1 dBTP, so all tracks sit at a similar volume. The in-game music bus also turns music down under sound effects.

### Licences (check before publishing)

Free plans on AI music tools usually allow **personal, non-commercial use only**, and some keep ownership of what you generate. As researched on 2026-11-29: Suno's free plan is non-commercial and Suno owns the output; Stable Audio's and ElevenLabs Music's free tiers come with non-commercial or attribution terms (sources disagree). **Read the current terms of the exact plan you use** before putting the tracks in a public or paid release. For a commercial release, use a paid plan that grants commercial rights, or keep the built-in music.

### Prompts

**Main menu – Adventure ambience**
> Calm, inviting adventure ambience for a mobile game main menu. Warm marimba and plucked strings over soft pads, light hand percussion, gentle wind chimes, a hopeful melody that makes you want to press Play. 90–95 BPM, relaxed but not sleepy, bright and friendly, no vocals. Seamless loop, no intro, no fade-out.

**Track 01 – Urban Rush (city mode)**
> Upbeat, high-energy electronic track for an endless runner set in a lively city. Punchy drums, funky bassline, bright synth leads, playful melodies. Energetic, catchy and fun, giving a sense of speed and movement. 125–130 BPM. Modern pop-electronic with hip-hop influences, no vocals. Seamless loop, consistent energy, no long intro or ending.

**Track 02 – Relic Pursuit (temple mode)**
> Cinematic adventure soundtrack for an endless runner escaping through ancient jungle ruins, 100–110 BPM, D minor. It builds in layers: it starts atmospheric and mysterious (low drone, wind, a lone wooden flute), adds rhythmic hand percussion and a plucked ostinato, then deep taiko drums, driving low strings and bass, then a group of ancient warriors chanting together in rhythm (deep, powerful "HA!" on the downbeats and an "OH… HEY!" call), with brass on the chord changes, and finally a full choir, taiko rolls and a heroic horn melody. Chants are rhythmic and atmospheric, not shouting. No lead vocals with lyrics. Seamless loop; export the layers as separate stems if the tool allows.

**Short defeat cue**
> A short 2–3 second game-over sting for a cheerful mobile runner game. A descending melodic phrase on marimba or soft synth, a little sad but light and friendly, ending on a soft low note. No vocals, no loop, clean ending.

**Short celebration cue**
> A short 2–4 second victory jingle for a cheerful mobile runner game. Rising, uplifting brass-and-synth fanfare with a sparkly chime on top, bright and rewarding, ending on a satisfying major chord. No vocals, no loop, clean ending.

### Checklist before you drop files in

- [ ] Exact file names from the table above, in `apps/client/public/audio/music/`
- [ ] MP3 (192–320 kbps, 44.1 kHz, stereo)
- [ ] Loops trimmed on bars, no fades or silence at either end; cues 2–4 s
- [ ] Levels matched (about −14 LUFS)
- [ ] Licence checked for how you'll publish
- [ ] Rebuild (`npm run build`), then play each mode and check that the loop point is seamless
