// Easy has to be beatable by someone new: late reactions, on/off steering, no boost, no drifting.
import { Race, autopilot } from '../src/game/race.js';
import { TRACKS, trackById } from '../src/data/tracks.js';
import { DIFFICULTY, QUICK_RIVALS, LEVELS, levelSetup } from '../src/data/story.js';
const SEED = +(process.argv[2] || 7); // which roadblocks appear
let bad = 0;
function drive(opts, beginner) {
  const r = new Race({ seed: SEED, playerCar: 'pip', need: { place: 1 }, ...opts }), late = Array(beginner ? 14 : 8).fill(0);
  let key = 0; r.player.plain = true;
  while (r.state !== 'finished' && r.time < 300) {
    const a = autopilot(r.player, r.track, beginner ? 0.75 : 0.88);
    key = beginner ? (Math.abs(a.steer) > (key ? 0.12 : 0.3) ? Math.sign(a.steer) : 0) : a.steer;
    late.push(key);
    r.step(1 / 60, { steer: late.shift(), throttle: a.throttle, brake: a.brake, boost: false });
    r.events.length = 0;
  }
  return r.busted ? 'caught' : r.results().place;
}
for (const k of Object.keys(DIFFICULTY)) {
  const d = DIFFICULTY[k], places = TRACKS.map((track) => [true, false].map((b) => drive({ track, laps: 2, ease: d.ease, rivals: QUICK_RIVALS.map((r, i) => [...r, d.skill - 0.05 + i * 0.018]) }, b)));
  console.log(k.padEnd(7), TRACKS.map((t, i) => `${t.id} beginner P${places[i][0]}, steady P${places[i][1]}`).join(' | '));
  if (k === 'easy') for (const [a, b] of places) if (a > 4 || b > 1) bad++;
}
LEVELS.forEach((L, i) => { const o = levelSetup(i, trackById), a = drive(o, true), b = drive(o, false); console.log(`story ${i + 1} (${L.rivals.length + 1} cars, ${L.need.place ? `top ${L.need.place}` : 'chase'}) beginner ${a}, steady ${b}`); if ((!i && a > 3) || (i === 2 && a === 'caught')) bad++; });
console.log(bad ? `${bad} easy races are too hard` : 'Easy is easy enough'); process.exit(bad ? 1 : 0);
