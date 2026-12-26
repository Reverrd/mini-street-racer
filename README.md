# Mini Street Racer

A small arcade street-racing game for desktop and mobile browsers. Five races, one night, from dusk at the harbour to sunrise on the coast.

## Run it

```bash
npm install
npm run dev      # play on this computer
npm run phone    # also prints an address to open on a phone on the same Wi-Fi
npm run build    # static files in dist/, ready for any web host
npm test         # headless race simulations: track sanity, difficulty, save repair
```

## Controls

| | Keyboard | Touch |
|---|---|---|
| Steer | A/D or left/right | Slide on the left pad; further out turns harder |
| Gas | W or up | Gas |
| Brake, reverse | S or down | Brake |
| Boost | Space, Shift or E | Boost |
| Pause / back on track | Esc or P / R | Pause button |

Brake while turning to start a drift, then hold the turn on the gas. Boost refills slowly as you drive, and much faster while drifting.

## How it fits together

- `src/data/`: cars, tracks and themes, story levels. Most tuning happens here.
- `src/game/`: track geometry and race simulation. No rendering, so tests run it in Node.
- `src/render/`: Three.js drawing: procedural cars, scenery, effects, the menu car park.
- `src/ui/`: screens, HUD, styles.
- `src/core/`: input, synthesised audio, localStorage saving.
- `tests/`: `sim.mjs` and `drift.mjs` run in Node; `playtest.js` drives the real app from the browser console in dev.

**Add a car:** add an entry to `CARS` in `src/data/cars.js`. **Add a track:** add a loop of points and a theme to `TRACKS`, then run `npm test` to check that its corners are drivable. **Add a level:** add an entry to `LEVELS` in `src/data/story.js`.

Everything visible and audible is generated in code. The typeface is Anybody (SIL Open Font License); Three.js is MIT.

## Driving lesson and difficulty

`src/game/lesson.js` lists the lesson steps: the words shown and what counts as done. New players are offered it once; it stays under How to play.
`ease` (0 to 1) in `src/data/story.js` sets how much rivals wait, chase and make room. `tests/easy.mjs` checks a beginner can pass on Easy.

## Offline play and updates

The build writes `sw.js`, which saves every file on the player's device after the first visit. Publishing a new build changes it, so players get the update the next time they are online. It is off in `npm run dev`.

## Install as an app

Open the game, choose **Get the app** on the main menu, and follow the steps for your device. In short:

- **iPhone or iPad:** Safari > Share > Add to Home Screen > Add
- **Android:** Chrome > three dots > Add to Home screen > Install
- **Windows, Mac or Linux:** Chrome > three dots > Cast, save and share > Install page as app
- **Edge:** three dots > Apps (may be under More tools) > Install
- **Safari on Mac (macOS Sonoma or newer):** File > Add to Dock

Open the installed app once while online so it can save itself for offline play.

## Play online

https://reverrd.github.io/mini-street-racer/

Every push to `main` is tested, built and published there automatically.
