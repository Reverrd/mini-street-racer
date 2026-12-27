// ALL THE GAME'S SOUND FILES, IN ONE PLACE.
//
// To change a sound you do not need to touch this file: drop a new file with the same name into
// public/assets/audio/ and refresh. See AUDIO_ASSETS.md for the full guide.
//
// Edit this file only to change how loud something is, or to point at a differently named file.
//   file    where it is, inside public/assets/audio/
//   volume  0 is silent, 1 is as recorded (above 1 is louder still)
//   loop    true = repeats until told to stop, false = plays once
//   bus     which volume slider moves it: music, engine, environment or effects
//   rpm     engine loops only: the engine speed heard in the recording. The game speeds the
//           recording up or down from here, so a wrong number makes the engine sound too high or low
//   max     how many copies may sound at once (one-shots; 4 if left out)
//   gap     shortest time between two copies, in seconds (one-shots; 0.03 if left out)

export const AUDIO_ASSETS = {
  folder: 'assets/audio/',

  sounds: {
    // ---- music ----
    menuMusic:    { file: 'music/menu-music.mp3',    bus: 'music', volume: 0.75, loop: true },
    raceMusic:    { file: 'music/race-music.mp3',    bus: 'music', volume: 0.6,  loop: true },
    victoryMusic: { file: 'music/victory-music.mp3', bus: 'music', volume: 0.75, loop: false },
    defeatMusic:  { file: 'music/defeat-music.mp3',  bus: 'music', volume: 0.75, loop: false },

    // ---- the player's car ----
    engineIdle:    { file: 'vehicles/engine-idle.mp3',         bus: 'engine', volume: 0.5,  loop: true, rpm: 900 },
    engineAccel:   { file: 'vehicles/engine-acceleration.mp3', bus: 'engine', volume: 0.6,  loop: true, rpm: 3500 },
    engineRev:     { file: 'vehicles/engine-revving.mp3',      bus: 'engine', volume: 0.6,  loop: true, rpm: 6500 },
    engineBraking: { file: 'vehicles/engine-braking.mp3',      bus: 'engine', volume: 0.5,  loop: true, rpm: 3500 },
    skid:          { file: 'vehicles/engine-skid.mp3',         bus: 'engine', volume: 0.55, loop: true },
    boost:         { file: 'vehicles/engine-boost.mp3',        bus: 'engine', volume: 0.6,  loop: true },
    gearShift:     { file: 'vehicles/gear-shift.mp3',          bus: 'engine', volume: 0.6,  loop: false, max: 2, gap: 0.1 },

    // ---- surroundings ----
    wind:    { file: 'environment/wind.mp3',    bus: 'environment', volume: 0.7,  loop: true },   // also the rush of air at speed
    rain:    { file: 'environment/rain.mp3',    bus: 'environment', volume: 0.6,  loop: true },
    traffic: { file: 'environment/traffic.mp3', bus: 'environment', volume: 0.6,  loop: true },
    night:   { file: 'environment/night.mp3',   bus: 'environment', volume: 0.6,  loop: true },
    sea:     { file: 'environment/sea.mp3',     bus: 'environment', volume: 0.65, loop: true },

    // ---- effects ----
    collision:  { file: 'effects/collision.mp3',       bus: 'effects', volume: 0.9,  loop: false, max: 3, gap: 0.06 },
    glass:      { file: 'effects/glass.wav',           bus: 'effects', volume: 0.55, loop: false, max: 3, gap: 0.09 },  // a car window
    wreckage:   { file: 'effects/wreckage.wav',        bus: 'effects', volume: 0.75, loop: false, max: 3, gap: 0.08 },  // billboards, signs, shelters
    explosion:  { file: 'effects/explosion.wav',       bus: 'effects', volume: 0.95, loop: false, max: 1, gap: 0.5 },   // a fuel stop
    crashBig:   { file: 'effects/crash-big.wav',       bus: 'effects', volume: 0.95, loop: false, max: 1, gap: 0.6 },   // into a roadblock
    siren:      { file: 'effects/siren.wav',           bus: 'effects', volume: 0.3,  loop: true },
    policeRadio: { file: 'effects/police-radio.wav',   bus: 'effects', volume: 0.4,  loop: false, max: 1, gap: 4 },     // a burst of chatter
    roadblock:  { file: 'effects/roadblock.wav',       bus: 'effects', volume: 0.6,  loop: false, max: 1, gap: 3 },     // police cars taking up places ahead
    horn:       { file: 'effects/horn.wav',            bus: 'effects', volume: 0.5,  loop: false, max: 2, gap: 0.25 },  // other people's cars
    hornBig:    { file: 'effects/horn-big.wav',        bus: 'effects', volume: 0.6,  loop: false, max: 1, gap: 0.6 },   // lorries and buses
    passBy:     { file: 'effects/pass-by.wav',         bus: 'effects', volume: 0.6,  loop: false, max: 3, gap: 0.12 },  // a near miss
    gravel:     { file: 'effects/gravel.wav',          bus: 'engine',  volume: 0.75, loop: true },                      // tyres on dirt, sand, stones or snow
    scrape:     { file: 'effects/scrape.mp3',          bus: 'effects', volume: 0.5,  loop: true },
    countdown:  { file: 'effects/countdown.mp3',       bus: 'effects', volume: 0.8,  loop: false },   // 3, 2, 1
    go:         { file: 'effects/countdown-go.mp3',    bus: 'effects', volume: 0.8,  loop: false },
    click:      { file: 'effects/button-click.mp3',    bus: 'effects', volume: 0.8,  loop: false },
    back:       { file: 'effects/menu-back.mp3',       bus: 'effects', volume: 0.8,  loop: false },
    transition: { file: 'effects/menu-transition.mp3', bus: 'effects', volume: 0.6,  loop: false, max: 1, gap: 0.2 },
    denied:     { file: 'effects/denied.mp3',          bus: 'effects', volume: 0.7,  loop: false, max: 2, gap: 0.1 },
    lap:        { file: 'effects/lap.mp3',             bus: 'effects', volume: 0.8,  loop: false },
    driftBonus: { file: 'effects/drift-bonus.mp3',     bus: 'effects', volume: 0.7,  loop: false },
    pulseFire:  { file: 'effects/pulse-fire.wav',      bus: 'effects', volume: 0.6,  loop: false, max: 3, gap: 0.1 },   // the pulse leaving the car
    pulseHit:   { file: 'effects/pulse-hit.wav',       bus: 'effects', volume: 0.7,  loop: false, max: 3, gap: 0.05 },  // and landing
    lock:       { file: 'effects/lock.wav',            bus: 'effects', volume: 0.22, loop: false, max: 1, gap: 0.35 },  // a new target
    coinPick:   { file: 'effects/coin-pick.wav',       bus: 'effects', volume: 0.4,  loop: false, max: 5, gap: 0.04 },  // a coin on the road
    powerUp:    { file: 'effects/power-up.wav',        bus: 'effects', volume: 0.65, loop: false, max: 2, gap: 0.1 },
    checkpoint: { file: 'effects/checkpoint.wav',      bus: 'effects', volume: 0.55, loop: false, max: 1, gap: 0.3 },
    objective:  { file: 'effects/objective.wav',       bus: 'effects', volume: 0.7,  loop: false, max: 2, gap: 0.2 },   // done, or lower for a new one
    milestone:  { file: 'effects/milestone.wav',       bus: 'effects', volume: 0.75, loop: false, max: 1, gap: 0.5 },
    coin:       { file: 'effects/coin.mp3',            bus: 'effects', volume: 0.7,  loop: false },
    unlockCar:  { file: 'effects/unlock.mp3',          bus: 'effects', volume: 0.8,  loop: false, max: 1 },
    victory:    { file: 'effects/victory.mp3',         bus: 'effects', volume: 0.8,  loop: false, max: 1 },
    defeat:     { file: 'effects/defeat.mp3',          bus: 'effects', volume: 0.8,  loop: false, max: 1 },
  },

  // Which surroundings play on each kind of track.
  ambience: {
    harbour: ['sea', 'traffic'],
    city:    ['rain', 'traffic'],
    pass:    ['wind', 'night'],
    desert:  ['wind'],
    coast:   ['sea', 'wind'],
  },

  // Optional: different race music for one track. Empty means race-music.mp3 plays everywhere.
  // Put the new file in public/assets/audio/music/ and add a line such as:
  //   city: 'music/city-music.mp3',
  // Track names to use: harbour, city, pass, desert, causeway
  raceMusicByTrack: {
  },

  // Engine character for each type of car: below 1 is deeper, above 1 is higher.
  enginePitch: {
    'Hot hatch': 1.08, Muscle: 0.84, Lightweight: 1.1, 'Drift coupe': 1, Hypercar: 1.12, 'Works special': 1.16, 'Midnight tune': 1.08, 'League special': 1.04, 'Stripped racer': 0.94, 'One of one': 1.14,
  },
};
