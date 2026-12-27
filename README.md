# Mini Street Racer

A small arcade street-racing game for desktop and mobile browsers. Twelve story races over three nights, with police chases, jumps and scenes acted by real-looking people.

## Run it

```bash
npm install
npm run dev      # play on this computer
npm run phone    # also prints an address to open on a phone on the same Wi-Fi
npm run build    # static files in dist/, ready for any web host
npm test         # whole races without a screen, plus sound, offline and split-road checks
```

## Controls

| | Keyboard | Touch |
|---|---|---|
| Steer | A/D or left/right, or the mouse | Slide on the left pad, or tilt the phone |
| Gas | W or up | Gas |
| Brake, reverse | S or down | Brake |
| Boost | Space, Shift or E | Boost |
| Fire the pulse | F or Enter | Pulse |
| Aim at another target | Q or Tab | |
| Change camera (behind, close, from the driver's seat, bonnet) | C | Camera button |
| Pause / back on track | Esc or P / R | Pause button |

**Game controller:** left stick steers, right trigger is gas, left trigger is brake, A boosts, X or RB fires, Y or LB changes target, Back is the camera, B puts you back on the track, Start pauses. The stick and A also work the menus.

Brake while turning to start a drift, then hold the turn on the gas. Boost refills slowly as you drive, and much faster while drifting.

**Full screen and the mouse:** races fill the screen, and the pointer disappears while you drive, so a stray click or a palm on the trackpad does nothing. It comes back when you pause (Esc or P). Esc also leaves full screen; Resume fills it again. Turn this off under Settings, **Fill the screen in races**. iPhone browsers do not allow it: add the game to the Home Screen instead.

**Mouse steering:** choose Mouse under Settings or on the pause screen. Move the pointer left or right of the middle to steer. Left button is gas, right button is brake, wheel button is boost. The keys still work.

**Tilt steering:** on a phone, choose Tilting in the same places, and allow motion access if asked. Turn the phone like a steering wheel. It needs the published (https) game: phones do not share the sensor with `npm run phone`.

## Finding your way

An arrow floats over the road before each bend. Yellow is an easy bend, red means you are too fast for it: brake. Small chevrons mark the bend itself. Where the road splits, the arrow points at the open side.

## Coins and power-ups

Coins and glowing power-ups are scattered over the road, somewhere new every race and every lap. Each coin is worth 5 credits at the finish. Power-ups: **Full boost**, **Shield** (hits cannot hurt you), **Coin magnet**, **Double coins**, **Repair**, **Pulse charge**, and in police races one **Radio jammer**, which makes the police drop back. Only you can take them.

## The pulse

Your car fires a short pulse at things that break. A ring closes on what it is aimed at, and small yellow markers float over anything a job asks you to destroy. You have three shots, which come back by themselves, sooner while you slide. It also breaks a hole in a roadblock and makes a police car drop back. It never hits rivals.

## Objectives, badges and driver level

Every race has three objectives, such as speed, clean checkpoints or things to destroy. They pay credits in full the first time and a third after that. **My career** shows your driver level and 14 badges with three stars each. Stars unlock two prize cars, and driver level unlocks **Challenges** (eight one-off jobs) and upgrades in the garage. It is all saved on your device, and saves from older versions keep everything they had.

## Split roads and tip-overs

Every track splits in several places. Some splits are two tarmac roads: usually one is closed at random, and the sign, the arrow and red crosses on the map say which. Others are narrow side routes: alleys, forest and farm tracks, gravel, sand. Most are shorter, but loose ground slides and slows you, so lift off as you turn in. Coins and power-ups lie on both roads. A barrier can be smashed, at the cost of most of your speed.

Swerve hard into a rival at speed, or ram one from behind much faster than it is going, to roll it over. You get 25% boost and a short slow-motion shot; the rival lands, recovers and races on. Turn the shot off under Settings, **Slow-motion crashes**.

One hit only rocks a car. It takes a few in quick succession, and a car that has just rolled cannot be rolled again for a while.

## Traffic

Some races run through ordinary traffic: cars, taxis, vans, lorries and buses that keep their lanes, signal, brake, sound the horn and pull over for sirens. Passing one closely fills some boost; hitting one costs you speed. It appears only in story races where it belongs, and in quick play if you choose it.

## Phases

After the twelve story races the story goes on in phases of ten races, each with its own rival, places, weather and prize. **Story mode** shows how far you are.

## Damage and smashing things

Cars dent where they are hit, scrape down to bare metal, lose their lamps, and their windows crack and then break. It is only for looks: a wrecked car drives like a new one, and every race starts with a clean car.

Billboards (500 points), fuel stops (1,000), bus shelters (400), signs (100) and drums (50) stand beside the road. Drive through them for points; every 10 points is a credit at the finish. They are back up the next lap. A fuel stop also takes out police close behind you.

To play the story from the first race, open **Story mode** and press **Start the story again**. You keep your cars, credits and lap times. **Settings, Saved progress** erases everything instead.

## Ramps, police and people

Hit a ramp fast and straight for a long jump, which fills your boost. Big jumps play in slow motion from the side; **Settings** can switch that off. In some story races, and in quick play if you switch **Police** on, police cars join and try to box you in: if they hold you nearly still, the Busted bar fills. In later chases they also set roadblocks across the road: look for the gap, slow down and thread it. Hitting one at speed wrecks the car in slow motion, and you carry on dented. People line the road and jump clear of it in time; nobody can be hit.

## Story scenes

You choose who you are before the first story race. Each race opens with a scene and a win closes with one. Every line is spoken, with subtitles. Tap, or press Space, for the next line; **Skip**, or Esc, ends the scene. Both choices are in Settings.

## How it fits together

See [ARCHITECTURE.md](ARCHITECTURE.md). To change sounds, see [AUDIO_ASSETS.md](AUDIO_ASSETS.md); for cars, textures, skies and scenery, see [ASSETS.md](ASSETS.md).

**Add a car:** add an entry to `CARS` in `src/data/cars.js` and a model at `public/assets/models/vehicles/<id>.glb`. **Add a track:** add a loop of points and a theme to `TRACKS`, then run `npm test` to check that its corners are drivable. **Add a level:** add an entry to `LEVELS` in `src/data/story.js`.

The cars, scenery, buildings and sounds were made for this game by the scripts in `tools/`. Skies and ground surfaces come from photographs by Poly Haven (CC0, free for any use). The typeface is Anybody (SIL Open Font License); Three.js is MIT.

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

## Mac and Windows installers

`desktop/` wraps the built game in Electron 22, the last version that runs on Windows 7 and macOS 10.13. To make new installers:

```bash
npm run build
```
```bash
cd desktop && npm install && npm run mac && npm run win
```

**New game versions reach installed apps by themselves.** Every push to `main` publishes `update.json`, the list of the game's files. The app checks it a few seconds after opening and every three hours, downloads only what changed (the menu shows how far it is; closing the app or losing the internet only pauses it), checks each file, and offers **Update ready** on the menu, or uses it the next time it opens. If a new version fails to open twice, the app goes back to the one it was installed with. New installers are only needed for changes to `desktop/` itself.

GitHub builds and tests the installers when a tag like `desktop-v1.1.1` is pushed, and leaves a draft release to check and publish. Built by hand, they appear in `desktop/out`. Raise `version` in `desktop/package.json` first, then attach both files to a new GitHub release: the download buttons in the game always point at the latest one. The desktop app keeps its own saved progress. It has no paid developer certificate, so Windows and macOS show a warning the first time.

## Play online

https://reverrd.github.io/mini-street-racer/

Every push to `main` is tested, built and published there automatically.
