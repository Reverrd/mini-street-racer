# The game's sounds, and how to change them

Every sound is an ordinary audio file. To change one, replace the file with your own **of the same name** and refresh the page. No code needed.

## Where they are

```
public/assets/audio/
  music/        menu-music  race-music  victory-music  defeat-music
  vehicles/     engine-idle  engine-acceleration  engine-revving  engine-braking
                engine-skid  engine-boost  gear-shift
  environment/  wind  rain  traffic  night  sea
  effects/      collision  scrape  countdown  countdown-go  button-click  menu-back
                menu-transition  denied  lap  drift-bonus  coin  unlock  victory  defeat
                horn  horn-big  pass-by  gravel  crash-big  police-radio  roadblock  siren  ...
```

Most are `.mp3`; the newer effects are `.wav`. Keep the ending when you replace one, or see *Other formats* below.

## Swap a sound

1. Name your file exactly like the one you are replacing, for example `race-music.mp3`. Small letters, with dashes.
2. Put it in the same folder and let it replace the old one. Keep a copy of the old one first if you may want it back.
3. Refresh the game (the one started with `npm run dev`).

**The published game** does not change until you publish again. After that, players get the new sound the next time they open the game, sometimes the time after, because the game keeps a copy on their device.

## Every file

"Loop" repeats until the game stops it. "Once" plays through one time.

| File | What it is | Type | Good length |
|---|---|---|---|
| `music/menu-music` | Menus and garage | Loop | 45 to 90 s |
| `music/race-music` | During races, on every track | Loop | 60 to 120 s |
| `music/victory-music` | Results screen after a win | Once | 10 to 20 s |
| `music/defeat-music` | Results screen after a loss | Once | 10 to 20 s |
| `vehicles/engine-idle` | Engine ticking over, car still | Loop | 3 to 6 s |
| `vehicles/engine-acceleration` | On the gas, middle revs | Loop | 3 to 6 s |
| `vehicles/engine-revving` | On the gas, high revs | Loop | 3 to 6 s |
| `vehicles/engine-braking` | Off the gas, engine slowing the car | Loop | 3 to 6 s |
| `vehicles/engine-skid` | Tyres sliding | Loop | 3 to 6 s |
| `vehicles/engine-boost` | While boosting | Loop | 3 to 6 s |
| `vehicles/gear-shift` | Each gear change | Once | under 0.5 s |
| `effects/glass` | A car window breaking | Once | under 1 s |
| `effects/wreckage` | Driving through a billboard, sign or shelter | Once | about 1 s |
| `effects/explosion` | A fuel stop going up | Once | about 2 s |
| `environment/wind` | Fog Pass, Dry Lake and Sunrise Causeway, plus air rushing past at speed on every track | Loop | 10 to 20 s |
| `environment/rain` | Glass Mile | Loop | 10 to 20 s |
| `environment/traffic` | Container Row and Glass Mile | Loop | 10 to 20 s |
| `environment/night` | Fog Pass: crickets | Loop | 10 to 20 s |
| `environment/sea` | Container Row and Sunrise Causeway | Loop | 10 to 20 s |
| `effects/collision` | Hitting a wall or a car (harder hits are louder) | Once | 0.5 to 2 s |
| `effects/horn` | Somebody else's car horn | Once | about 0.8 s |
| `effects/horn-big` | A lorry or bus horn | Once | about 1 s |
| `effects/pass-by` | A near miss: air and tyres rushing past | Once | about 1 s |
| `effects/gravel` | Your tyres on dirt, gravel, sand or grass | Loop | 3 to 6 s |
| `effects/crash-big` | Running into a police roadblock | Once | 2 to 3 s |
| `effects/police-radio` | A burst of radio chatter during a chase | Once | 1 to 2 s |
| `effects/roadblock` | Police cars taking up places ahead | Once | about 2 s |
| `effects/siren` | Police sirens, louder when they are close | Loop | 2 to 5 s |
| `effects/scrape` | Rubbing along a wall | Loop | 2 to 5 s |
| `effects/countdown` | 3, 2, 1 | Once | under 0.8 s |
| `effects/countdown-go` | Go | Once | 1 to 1.5 s |
| `effects/button-click` | Pressing a button | Once | under 0.2 s |
| `effects/menu-back` | Going back | Once | under 0.3 s |
| `effects/menu-transition` | Moving between screens | Once | 0.5 to 1 s |
| `effects/denied` | Not allowed: too expensive, boost empty | Once | under 0.5 s |
| `effects/lap` | Finishing a lap | Once | about 1 s |
| `effects/drift-bonus` | Points for a slide | Once | under 1 s |
| `effects/coin` | Being paid | Once | under 1 s |
| `effects/unlock` | Buying a car | Once | 2 to 3 s |
| `effects/victory` | Crossing the line, race won | Once | 2 to 4 s |
| `effects/defeat` | Crossing the line, race lost | Once | 2 to 4 s |

## Other formats

MP3 is the safe choice: it works everywhere. You can also use `.wav`, `.m4a` or `.ogg`. Keep the first part of the name and **delete the old file**, or the old one still wins. For example, add `collision.wav` and delete `collision.mp3`. Notes:

- `.ogg` does not play on some iPhones and older Macs.
- `.wav` files are very large. Avoid them for music.
- Every player downloads every file, so try to keep the whole folder under about 10 MB.

## Different music for one track

`race-music` plays on every track. To give one track its own:

1. Put the file in `music/`, for example `city-music.mp3`.
2. Open `src/data/audioAssets.js`, find `raceMusicByTrack`, and add a line between its brackets: `city: 'music/city-music.mp3',`

| Track | Name to use |
|---|---|
| Container Row | `harbour` |
| Glass Mile | `city` |
| Fog Pass | `pass` |
| Dry Lake | `desert` |
| Sunrise Causeway | `causeway` |

If that file goes missing, the track goes back to `race-music`.

## Too loud or too quiet?

In `src/data/audioAssets.js` every sound has a `volume`. Lower the number to make it quieter: `0.3` is half of `0.6`. The same file sets which surroundings each kind of track uses.

## Making a good loop

- The end must run straight into the beginning. Cut music on an exact bar, with no fade in, fade out or silence.
- For engines, skids, wind and rain, pick a steady stretch. Anything that stands out, such as a bang or a horn, will be noticed each time it comes round.
- The game trims the tiny silence that MP3 adds to each end (up to about 0.15 s). It cannot repair a longer gap.

## Engine loops: tell the game the revs

Each engine loop must hold **one steady speed**. The game speeds the recording up and down to follow the car, so it needs to know the revs you recorded. That is the `rpm` number next to each engine file in `src/data/audioAssets.js`:

| File | rpm now |
|---|---|
| `engine-idle` | 900 |
| `engine-acceleration` | 3500 |
| `engine-revving` | 6500 |
| `engine-braking` | 3500 |

If your recording is at 4000, change the number to 4000. If you do not know it, guess: if the engine sounds too high, raise the number; too low, lower it.

## Sounds for objectives, the pulse and pickups

In `public/assets/audio/effects/`: `pulse-fire`, `pulse-hit`, `lock` (a new target), `checkpoint`, `objective`, `milestone`, `coin-pick` and `power-up`. Replace them like any other sound.

## If a file is missing or broken

The game carries on, and only that sound is silent. The browser's console (right-click the page, Inspect, Console) shows a line starting `Sound skipped:` with the name of the file. Check the spelling, put the file back and refresh.

## The original sounds

They were generated for this game by `tools/make_audio.py`; no recordings or samples from anyone else were used. To bring one back, run this in the project folder with its name:

```
python3 tools/make_audio.py --only collision
```

Several names can be joined with commas. Without `--only` it remakes **all** of them, including any you replaced, and takes a few minutes. `--check` measures the files and changes nothing.

## Story voices

Every spoken line in the story scenes is a small file in `public/assets/audio/voices/`, named after the character and the words, for example `marlo-38292735.mp3`. If you change a line in `src/data/scenes.js`, it shows as subtitles only until you record it again. `npm test` lists any line without a recording.

There are three tools:

- `tools/record_acting.mjs` records lines with feeling, in the mood the scene gives each sentence. It uses **Chatterbox** (Resemble AI, MIT licence), which runs on this computer and needs no account. It is slow: about a minute a line on an older laptop.
- `tools/make_voices.py` records plain lines with **Kokoro** (Apache 2.0, runs on this computer) or **ElevenLabs** (your own account and key, kept in `.env.voices`, which is never published; check their terms before publishing).
- `tools/lip_times.mjs` finds when each word is said, so lips match. Run it after changing any recording.

How to run each is at the top of its file.

Players can set the loudness, or switch voices off, under Settings, **Voices**.
