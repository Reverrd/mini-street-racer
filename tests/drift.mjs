// How a human-ish drifter fares: taps the brake into corners, then balances steer on the throttle.
import { Race, autopilot, formatTime } from '../src/game/race.js';
import { LEVELS } from '../src/data/story.js';
import { trackById } from '../src/data/tracks.js';
const SEED = +(process.argv[2] || 7); // which roadblocks appear
let bad = 0; // every level should be clearable by driving this way
for (const [lv, car] of [[0,'pip'],[1,'pip'],[2,'pip'],[2,'brute'],[2,'wren'],[3,'wren'],[4,'yokai']]) {
  const L = LEVELS[lv], def = trackById(L.track), r = new Race({ seed: SEED, track: def, laps: def.laps, playerCar: car, rivals: L.rivals, need: L.need, ease: L.ease });
  let walls = 0, off = 0, n = 0, slides = 0, boostT = 0, tap = 0, maxSlip = 0;
  while (r.state !== 'finished' && r.time < 300) {
    const p = r.player, i = autopilot(p, r.track, 0.9), k = r.track.at(p.s + p.speed * 0.25).curv;
    if (!p.drifting && Math.abs(k) > 0.011 && p.speed > 22 && Math.abs(p.lat) < 5.5 && Math.sign(i.steer) === Math.sign(k)) tap = 0.12;
    if (tap > 0) { tap -= 1 / 60; i.brake = 1; i.steer = Math.sign(k); }
    else if (p.drifting) { i.brake = 0; i.throttle = 1; }
    i.boost = p.boost > 0.25 && Math.abs(k) < 0.004 || (p.boosting && Math.abs(k) < 0.004);
    r.step(1 / 60, i);
    for (const e of r.events) { if (e.type === 'wall') walls++; if (e.type === 'drift') slides++; }
    r.events.length = 0; n++; if (p.offroad) off++; if (p.boosting) boostT += 1 / 60; maxSlip = Math.max(maxSlip, Math.abs(p.slip));
  }
  const s = r.results();
  if (!s.won) bad++;
  console.log(`L${lv + 1} ${car.padEnd(6)} P${s.place} ${formatTime(s.time)} drift ${s.driftScore} in ${slides} slides, boost ${boostT.toFixed(1)}s, walls ${walls}, off ${(off / n * 100).toFixed(0)}%, max slip ${(maxSlip * 57).toFixed(0)}°, ${s.won ? 'CLEARED' : 'missed'}`);
}
console.log(bad ? 'A level could not be cleared' : 'Drift run cleared every level'); process.exit(bad ? 1 : 0);
