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
| `forks.js` | Signs and breakable roadblocks where the road splits |
| `effects.js` | Smoke, dust, spray, sparks, tyre marks, lamp flares |
| `raceView.js` | Joins a race to its world, cars and the three cameras |
| `studio.js` | The garage behind the menus |
| `post.js` | Contact shading, wet reflections, glow, motion blur, final colour |

Street lamps are not real light sources, which would be far too slow for forty lamps. Each stretch of road stores its three nearest lamps and works out only those. Reflections in the paint are captured from the finished track at up to eight places, while it loads.

## Split roads

In `src/data/tracks.js`, each track has `forks: [{ at, len, side }]`: where the split starts, how long it is (310 metres or more), and which side the second road is on (1 right, -1 left). `track.js` works out its shape, `race.js` picks what is closed and handles smashing through and tipping over, and `world.js` builds the road, walls and lamps. A car on the second road is still measured by its distance along the main one, so places and laps need no special cases.

## Checking changes

`npm test` runs the race checks in Node. Several take a number that changes where the roadblocks are, for example `node tests/sim.mjs 21`. In the dev game's browser console, `tests/drive.js` drives any track and measures frame cost, and `tests/layout.js` checks every screen for cut-off parts at many screen sizes.
