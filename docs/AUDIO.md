# Audio

How the soundtrack and sound effects work, what plays when, and the audio checklist.

## The soundtrack

The music is composed for this game and arranged live while you play (`apps/client/src/lib/orchestra.ts`). It is played on recorded instrument samples from the FluidR3_GM soundfont by Frank Wen (CC BY 3.0, via midi-js-soundfonts), stored in `apps/client/public/audio/inst/` (17 instruments, every third semitone, 5.3 MB; neighbouring notes are pitch-shifted). Credits: `apps/client/public/audio/inst/CREDITS.txt` and Profile → About.

| Screen | Song | Instruments |
|---|---|---|
| Menus | A calm piano theme in G major, 96 BPM | piano, strings, pizzicato |
| Neon City Run | Urban funk in E dorian, 124 BPM | piano, electric piano, trumpet, trombones, brass section, muted, clean and overdriven guitar, finger bass and sub, strings, "ooh" voices, drum kit with shaker and rimshots |
| The Lost Relic | A cinematic chase in D harmonic minor, 138 BPM | piano, strings, pizzicato, harp, choir, French horns, trumpet, trombones, brass section, timpani, taiko, snare, shaker |

Each run song has a four-phrase form of 8 bars each (verse, hook, bridge, hook) with written melodies. The arrangement escalates with the distance run, changing only on phrase boundaries so it builds like an arrangement rather than a volume knob:

| Level | Distance | What changes |
|---|---|---|
| 0 | countdown | the theme alone on piano |
| 1 | 0–250 m | theme, bass, light drums, a string pad |
| 2 | 250–600 m | brass enters with call-and-response riffs (the trumpet calls, the trombones answer an octave down), piano sixteenth-note arpeggios, the full groove |
| 3 | 600–1100 m | the piano plays the theme as fast repeated notes in octaves with runs and cascades at phrase ends, a sixteenth-note string ostinato, overdriven guitar, offbeat brass stabs, rips and falls; the key rises a semitone |
| 4 | 1.1–2 km | the brass section takes the theme (horns doubling below), piano octaves and 32nd-note cascades, drum fills, the tempo pushes about 8% |
| 5 | beyond 2 km | everything, another key lift and tempo push, and every second cycle the bridge becomes a breakdown (piano alone) that rebuilds into the hook |

### Layers on top of the core arrangement

| Layer | Neon City Run | The Lost Relic |
|---|---|---|
| Groove and ghost notes | shaker, rimshots, ghost snares, open hat on the "and" of four, a light swing, every hit slightly varied in timing and strength | shaker, wooden rim clicks, frame-drum shimmer, taiko hits varied in strength |
| Sub bass | a sine sub locked to the kick on the chord root (felt more than heard) | a deep boom under the downbeats from level 3 |
| Transitions | a noise riser through the bar before each phrase, a reverse cymbal into the downbeat, an impact when it lands, a fill every 4 bars | the same, with taiko fills |
| Strip back before the drop | kick, sub and bass sit out the last half bar of every phrase from level 2 | taiko sits out the last half bar |
| Chords and pads | electric piano: held chords, then syncopated comping | a choir pad from level 2, the choir singing the theme's long notes at level 4 |
| Counter-melody | a high clean-guitar pluck on the off-beats that answers the groove | a harp rolling through the chord |
| Vocal colour | pitched "ooh" chops from level 3 | choir swells |
| Texture | vinyl crackle | jungle wind |
| Variation | snare swaps to a clap in the second half of a phrase, hat rolls every 4th bar, the lead rests for a bar in the verse while the chops take over | fills and accents change every 4 bars |
| Space | every part except the bass section has a low cut; the trumpet, plucks, harp and chops get a tempo-synced dotted-eighth echo | same |

Phones (the Android app, or devices with 6 cores or fewer) get a lighter arrangement: every layer stays, but the fast sixteenth-note parts (ostinatos, hats, shakers) play in eighths and the room is shorter. Measured on one desktop core at the busiest level: full 1.9-2.6x faster than real time, light 2.8-4x.

Brass answers are picked from a set of written riffs and varied (which riff, blue notes in the city, rips into the first note, falls on the last), so the call-and-response never repeats exactly. Every phrase swells toward its end; the bar before a new phrase has a snare roll (plus a timpani roll in the ruins) and a rising string run, and from level 3 a new phrase lands on a crash, a low hit and a brass chord. While a question is on screen the level is capped at 2 so you can read.

The samples load in the background when a mode starts (about 1 s); the countdown covers it. The music bus has a gentle compressor and a limiter, and loud sound effects briefly dip the music.

### Measured (offline render, same mix chain as the game)

`ART_QA=1 npx playwright test apps/client/e2e/audio-qa.spec.ts` renders each mode through a whole escalating run (two phrases per level), reports loudness, peaks, band balance and the instruments heard per level, and writes `test-results/art/soundtrack-<mode>.wav` to listen to. See TESTING.md for the latest numbers.

## District soundscapes

`apps/client/src/lib/ambience.ts`: each place has a background soundscape under the music (Rail District, Chinatown, Freight Yards, Downtown, the underground, and the ruins' jungle). They're built in the browser from noise beds, hums, a plucked-string model and CC0 samples (footsteps, metal clanks), with randomised one-off events placed left or right (passing trains, station chimes, bicycle bells, horns, clanks, reversing beeps, cars, birds). The run screen picks the scene from where the runner is, and scenes crossfade over about 3 s. Underground, the sound is muffled (lowpass) and echoing (a long convolution reverb). Phones get fewer layers.

## Sound effects

All effects are by Kenney (CC0), in `apps/client/public/audio/sfx/`. At most 3 copies of a sound play at once, and coins are throttled and rise in pitch through a streak, so nothing smears.

### Audio checklist

| Moment | Sound | File |
|---|---|---|
| Countdown 3-2-1 | clean tick | `tick.ogg` |
| GO | recorded brass sting | `go.ogg` |
| Music at the start | the theme on piano during the countdown, the band enters on GO (level 1) | orchestra |
| Jump | short whoosh | `jump.ogg` |
| Land | footfall impact | `land.ogg` |
| Slide / roll | cloth swoosh | `slide.ogg`, `roll.ogg` |
| Flip, spin, barrel roll | swish | `whoosh.ogg` |
| Running | footsteps synced to stride (stone in the city, grass in the ruins) | `step-*.ogg` |
| Skateboard | board clack | `board.ogg` |
| Lane switch | very soft switch | `lane.ogg` |
| Stumble (minor debris) | soft heavy thud + scuffle | `stumble.ogg` + `roll.ogg` |
| Recovery | a little pluck 0.9 s later | `recover.ogg` |
| Pursuer closes in | warning | `warn.ogg` + "Security / The guardian is right behind you!" |
| Caught / crash | heavy impact | `crash.ogg` |
| Sideswipe | lighter impact | `bump.ogg` |
| Coin | glass chime, rising through a streak | `coin.ogg` |
| Power-up | bright pickup | `powerup.ogg` |
| Question appears | card | `card.ogg` |
| Correct / wrong | answer cues | `correct.ogg`, `wrong.ogg` |
| Hide / show question | minimise / maximise | `minimize.ogg`, `maximize.ogg` |
| Buttons | soft click | `click.ogg` |
| Pause / resume | panel open / close | `open.ogg`, `close.ogg` |
| Mode select | select | `select.ogg` |
| Purchases | coins in hand | `buy.ogg` |
| Game over / new best | recorded jingles | `gameover.ogg`, `victory.ogg` |

Not yet covered: a dedicated near-miss sound (the simulation has no near-miss event yet).

## Settings

Profile → Audio has master, music and sound-effect volume sliders and separate mute switches. They are saved on the device and applied smoothly.
