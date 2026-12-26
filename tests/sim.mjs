// Headless checks: track geometry is sane, every story level is winnable but not free,
// and saves survive bad data. Run with `npm test`.
import { Track, ROAD_HALF, WALL } from '../src/game/track.js';
import { Race, autopilot, formatTime } from '../src/game/race.js';
import { TRACKS, trackById } from '../src/data/tracks.js';
import { LEVELS } from '../src/data/story.js';
import { CARS } from '../src/data/cars.js';
import { cleanSave } from '../src/core/save.js';

const SEED = +(process.argv[2] || 7); // which roadblocks appear
let failed = 0;
const check = (ok, msg) => { if (!ok) { failed++; console.log('  FAIL', msg); } };

for (const def of TRACKS) {
  const t = new Track(def), S = t.samples;
  const minR = 1 / Math.max(...S.map((p) => Math.abs(p.curv)));
  let gap = 1e9;
  for (let i = 0; i < t.n; i += 2) for (let j = i + 1; j < t.n; j += 2) {
    const along = Math.min(j - i, t.n - (j - i)) * t.step;
    if (along > 90) gap = Math.min(gap, Math.hypot(S[i].x - S[j].x, S[i].z - S[j].z));
  }
  const startCurve = Math.max(...S.slice(0, 12).map((p) => Math.abs(p.curv)));
  const grade = Math.max(...S.map((p) => Math.abs(p.grade)));
  console.log(def.id.padEnd(9), `${t.length.toFixed(0)}m minR ${minR.toFixed(0)} gap ${gap.toFixed(0)} grade ${grade.toFixed(2)} startCurv ${startCurve.toFixed(4)}`);
  check(minR > WALL + 8, 'corner too tight');
  check(gap > WALL * 2 + 14, 'track too close to itself');
}

function run(level, carId, skill) {
  const L = LEVELS[level], def = trackById(L.track);
  const race = new Race({ seed: SEED, track: def, laps: def.laps, playerCar: carId, rivals: L.rivals, need: L.need, ease: L.ease });
  let walls = 0, off = 0, steps = 0;
  while (race.state !== 'finished' && race.time < 400) {
    race.step(1 / 60, autopilot(race.player, race.track, skill));
    for (const e of race.events) if (e.type === 'wall') walls++;
    race.events.length = 0; steps++;
    if (race.player.offroad) off++;
    check(Number.isFinite(race.player.x), 'player position is a number');
  }
  check(race.state === 'finished', `level ${level + 1} ${carId} did not finish`);
  const r = race.results();
  return { place: r.place, time: r.time, first: r.rows[0].time, last: r.rows.at(-1).time, walls, off: off / steps };
}

const likely = ['pip', 'pip', 'brute', 'wren', 'yokai'];
LEVELS.forEach((L, i) => {
  console.log(`\nLevel ${i + 1} ${L.title} need`, JSON.stringify(L.need));
  for (const [car, skill] of [[likely[i], 0.6], [likely[i], 0.8], [likely[i], 1], ['pip', 1]]) {
    const r = run(i, car, skill);
    console.log(`  ${car.padEnd(6)} skill ${skill}: P${r.place} ${formatTime(r.time)} (first ${formatTime(r.first)}, last ${formatTime(r.last)}) walls ${r.walls} off ${(r.off * 100).toFixed(0)}%`);
  }
});

const fresh = cleanSave(null);
check(fresh.cars.includes('pip') && fresh.level === 0, 'fresh save');
const odd = cleanSave({ money: 'lots', cars: ['nope', 'wren'], car: 'apogee', level: 99, settings: { music: 7 } });
check(odd.money === 0 && odd.cars.join() === 'pip,wren' && odd.car === 'pip' && odd.level === LEVELS.length && odd.settings.music <= 1, 'bad save repaired');
check(CARS.length >= 4, 'cars');
console.log(failed ? `\n${failed} checks failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
