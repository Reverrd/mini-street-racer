// Walk a pupil through the driving lesson, on keys only, with every car.
import { Race, autopilot } from '../src/game/race.js';
import { Lesson, STEPS } from '../src/game/lesson.js';
import { trackById } from '../src/data/tracks.js';
import { CARS } from '../src/data/cars.js';
let bad = 0;
for (const car of CARS) {
  const race = new Race({ lesson: true, track: trackById('harbour'), laps: 99, playerCar: car.id, need: { place: 1 }, rivals: [['Marlo', 'brute', '#888', 0.6]], ease: 1 });
  const L = new Lesson(race), at = []; let t = 0, seen = 0, tap = 0;
  while (!L.finished && t < 240) {
    const p = race.player, c = autopilot(p, race.track, 0.8), id = L.step.id; t += 1 / 60;
    if (id === 'steer') { c.steer = L.a > 0.25 ? 1 : -1; if (Math.abs(p.lat) > 5) c.steer = autopilot(p, race.track, 0.8).steer; }
    if (id === 'brake') c.brake = 1;
    const k = race.track.at(p.s + p.speed * 0.25).curv;
    if (id === 'drift' && !p.drifting && p.speed > 20 && Math.abs(k) > 0.011) tap = 0.15;
    if (tap > 0) { tap -= 1 / 60; c.brake = 1; c.steer = Math.sign(k); } else if (p.drifting) { c.brake = 0; c.throttle = 1; }
    c.boost = id === 'boost';
    race.step(1 / 60, c); if (L.update(1 / 60, c)) at.push(`${STEPS[seen++].id} ${t.toFixed(0)}s`);
    if (L.step.id !== 'pass' && !L.other.parked) bad++;
  }
  if (!L.finished) bad++;
  console.log(car.id.padEnd(7), at.join(', '), L.finished ? 'done' : `STUCK on ${L.step.id}`);
}
console.log(bad ? 'Lesson is broken' : 'Lesson can be finished in every car'); process.exit(bad ? 1 : 0);
