# How the game is put together

Plain JavaScript modules, built by Vite, drawn by Three.js (WebGL 2). No other libraries.

```
src/main.js      screens, race flow, main loop, picking the graphics level
src/data/        what exists: cars, tracks, story, list of sounds, list of pictures and models
src/game/        the race itself: track shape, driving, collisions, rivals, lesson. Draws nothing
src/core/        input, sound manager, gearbox, saving, offline copy, install
src/render/      everything drawn in 3D
src/ui/          menus, race display, styles
public/assets/   sounds, models, textures, pictures: all replaceable
tools/           scripts that made those files
desktop/         the Mac and Windows app around the built game
tests/           checks
```

**The rule that keeps it safe to change:** `src/game` knows nothing about drawing or sound. Each frame, `main.js` advances the race, then the renderer and the sound manager only read from it. Looks can change without touching how the game plays, and the tests in Node run whole races with no screen.

## Drawing

| File | Job |
|---|---|
| `quality.js` | What Low, Medium, High and Ultra switch on |
| `assets.js` | Loads each file once, with a stand-in if it is missing |
| `looks.js` | Sun, haze, lamps, wetness and exposure for each place |
| `kit.js` | Added to every material: street lamps, player headlights, sun-lit haze, shading |
| `world.js` | Sky, terrain, road, barriers, lamps, scenery placement |
| `city.js` | Streets of buildings and neon signs |
| `crowd.js` | Draws many copies cheaply; detailed near, simple far |
| `carModel.js` | Paint, glass, lamps, suspension and wheels for one car |
| `people.js` | The crowd, and the few on the road who get out of the way |
| `human.js` | One person: shape, recorded movement, face. For the crowd and for the story |
| `cutscene.js` | Plays a story scene on the race's own road with its own cars |
| `ramps.js` | The ramps you see (`src/game/ramps.js` is the jump itself) |
| `forks.js` | Signs and breakable roadblocks where the road splits |
| `effects.js` | Smoke, dust, spray, sparks, tyre marks, lamp flares |
| `raceView.js` | Joins a race to its world, cars and the four cameras |
| `driver.js` | The person at the wheel: hands on the rim, feet on the pedals, leaning and looking into bends |
| `traffic.js` | Other people's vehicles, their lamps and signals |
| `roadblock.js` | Police roadblocks: cars, barriers, flares and officers |
| `structures.js` | Tunnels, bridges, the railway, road signs and roadside grass |
| `studio.js` | The garage behind the menus |
| `post.js` | Contact shading, wet reflections, glow, motion blur, boost streaks, colour grading |
| `guide.js` | The arrow over the road, chevrons, target ring, pulse shots, checkpoint gates |
| `pickups.js` | Coins, power-ups and the shield you see (`src/game/pickups.js` decides where they are) |

Street lamps are not real light sources, which would be far too slow for forty lamps. Each stretch of road stores its three nearest lamps and works out only those. Reflections in the paint are captured from the finished track at up to eight places, while it loads.

## Keeping it fast

- **Low** graphics swaps realistic materials for simple ones (`mode.lite` in `kit.js`), skips the effects pass, and draws less, nearer.
- Everything a race needs is sent to the graphics chip while the loading screen is up (`warm()` in `raceView.js`), so nothing stalls mid-race. Pictures and models the next place does not use are let go (`release()` in `assets.js`).
- On Auto, `watchSpeed()` in `main.js` softens the picture, then draws less, then uses a lower level from the next race, and remembers that for ten races.
- The crowd's movement is worked out on the graphics chip from one small picture. A story scene adds only its two to five people.

## Police, ramps and tip-overs

`src/game/police.js` decides when police join, where each car aims and how the Busted bar fills. Ramps are listed per track in `src/data/tracks.js`; the same tracks run mirrored for the later nights. In `race.js`, `collide()` adds up how shaken a car is: that is what tips it.

## Damage and smashing things

`src/game/smash.js` places the breakable things, scores them and keeps each car's damage: six crushed zones and four windows. None of it changes how a car drives. `src/render/smash.js` draws every piece of scenery in three draw calls, whole or flying apart. Dents, scrapes and broken glass are done in the car's shaders (`src/render/carModel.js`) from those ten numbers, so all cars still share one shape. `tests/smash.mjs` checks the rules.

## Story

`src/data/story.js` holds the characters and the twelve races. `src/data/scenes.js` holds what is said and staged before and after each. Lines frame themselves: only opening shots name a camera position. `tests/scenes.js` lays a whole scene out as a contact sheet in the dev game.

## Directions, objectives, pulse and pickups

All in `src/game`, with no drawing, so tests can run them:

- `route.js` works out the next bend, split or finish, for the arrow over the road.
- `run.js` counts what the player does in one race and judges its objectives. They are listed in `src/data/goals.js`, with challenges, badges, driver levels and upgrades. To add a kind of objective, add how it is measured to `run.js` and its words to `goals.js`.
- `career.js` turns a finished race into credits, badges and prize cars in the save.
- `pulse.js` aims and fires. `pickups.js` places coins and power-ups; what each one is lives in `src/data/powers.js`.

## Acting

`src/data/scenes.js` gives every line a mood for each sentence, and says how the listener takes it. `src/data/acting.js` says what a mood does to the face, eyes and body. `human.js` blends 28 face shapes and recorded movement from that, and `cutscene.js` picks the framing, light and camera for the mood, and cuts to the listener. Lips follow `src/data/lipTimes.js`, the time of every spoken word, made by `tools/lip_times.mjs`.

## Split roads

In `src/data/tracks.js`, each track has `forks: [{ at, len, side }]`: where the split starts, how long it is (310 metres or more), and which side the second road is on (1 right, -1 left). `track.js` works out its shape, `race.js` picks what is closed and handles smashing through and tipping over, and `world.js` builds the road, walls and lamps. A car on the second road is still measured by its distance along the main one, so places and laps need no special cases.

Side routes add `kind` (see `GROUND` in `track.js`: alley, works, forest, gravel, dirt, sand), `wide` and `ease` (how far away it runs and how gently it leaves) and `rise`. Anything sharper than about 50 metres over 170 throws a fast driver into the wall.

`works` in the same file lists tunnels, bridges and overhead signs, in metres from the start. Keep them off splits and ramps.

## Traffic, roadblocks and phases

- `src/data/traffic.js`: the vehicles, how common each is on each track, and `BUSY`, the amounts a race can ask for with `busy: 'quiet'`. `src/game/traffic.js` drives them. Traffic and police together are much harder than either alone: `tests/easy.mjs` guards the first chase.
- `src/game/roadblock.js` picks a place and a layout with a gap that can always be reached. How many a race has is `police: { blocks }`.
- `src/data/phases.js` lists every race after the twelfth, ten to a phase. After the last written phase, races are made up from the same parts. Their talk is text only, with no recorded voices.
- Weather and time of day: `AIR` in `src/render/looks.js`.

## Checking changes

`npm test` runs the race checks in Node. Several take a number that changes which roads are closed, for example `node tests/easy.mjs 21`. `tests/sim.mjs 5-8` and `tests/phases.mjs 13-22` run only those races; `tests/roadblock.mjs city,pass` only those tracks. In the dev game's browser console, `tests/drive.js` drives any track and measures frame cost, and `tests/layout.js` checks every screen for cut-off parts at many screen sizes.
