// A keyboard player who never lets go of the gas and only taps left and right must still get round every track.
// They keep to the wide road: turning off into a narrow alley or onto dirt is meant to need a lift.
import { Race, autopilot } from '../src/game/race.js';
import { TRACKS } from '../src/data/tracks.js';
import { CARS } from '../src/data/cars.js';
const SEED = +(process.argv[2] || 7); // which roadblocks appear
let bad = 0;
for (const def of TRACKS) {
  const out = [];
  for (const car of CARS) {
    const r = new Race({ seed: SEED, track: def, laps: 1, playerCar: car.id, rivals: [], need: { place: 1 } });
    let walls = 0, hard = 0, key = 0; const late = Array(10).fill(0); // presses land a sixth of a second late, like a person's
    while (r.state !== 'finished' && r.time < 200) {
      for (const f of r.track.forks) if (f.half < 8) r.player.take[f.k] = false;
      const want = autopilot(r.player, r.track, 1).steer;
      key = Math.abs(want) > (key ? 0.12 : 0.3) ? Math.sign(want) : 0;
      r.step(1 / 60, { steer: (late.push(key), late.shift()), throttle: 1, brake: 0, boost: false });
      for (const e of r.events) if (e.type === 'wall') { walls++; if (e.force > 7) hard++; }
      r.events.length = 0;
    }
    if (r.state !== 'finished' || hard > (r.player.spec.top > 72 ? 4 : 1)) bad++; // the fastest cars do need a lift in a mountain bend
    out.push(`${car.id} ${r.time.toFixed(1)}s walls ${walls} hard ${hard}`);
  }
  console.log(def.id.padEnd(9), out.join(' | '));
}
console.log(bad ? `Holding the gas failed on ${bad} car and track pairs` : 'Holding the gas works everywhere'); process.exit(bad ? 1 : 0);
