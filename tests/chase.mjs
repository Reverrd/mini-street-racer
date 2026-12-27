// Jumps and police: ramps throw cars and set them down on the road, police press but can be beaten, and stopping gets you caught.
import { Race, autopilot } from '../src/game/race.js';
import { WALL } from '../src/game/track.js';
import { RAMP, flightTime } from '../src/game/ramps.js';
import { TRACKS, mirrored, trackById } from '../src/data/tracks.js';
import { LEVELS, levelSetup } from '../src/data/story.js';
let failed = 0; const check = (ok, msg) => { if (!ok && failed++ < 14) console.log('  FAIL', msg); };
const idle = { steer: 0, throttle: 0, brake: 0, boost: false };
const put = (r, s, lat, v, turn = 0) => { const p = r.player, a = r.track.at(s), h = a.h - turn; r.time = 6; r.state = 'racing'; Object.assign(p, { s, idx: null, progress: s, lat, x: a.x - a.tz * lat, z: a.z + a.tx * lat, h, speed: v, vx: Math.sin(h) * v, vz: Math.cos(h) * v, hop: 0, airT: 0, vy: 0, tilt: 0 }); return p; };

for (const def of [...TRACKS, ...TRACKS.map(mirrored)]) {
  const mk = () => new Race({ seed: 2, track: def, laps: 2, playerCar: 'yokai', rivals: [], need: { place: 1 } }), ramps = mk().ramps, notes = [];
  check(ramps.length >= 2, `${def.name}: ramps`);
  for (const q of ramps) {
    const T = mk().track; for (const f of T.forks) check(q.s0 > f.s1 + 10 || q.s1 + 70 < f.s0, `${def.name} ramp ${q.k} is too close to a split`); check(q.s0 > 100 && q.s1 < T.length - 60, 'ramp too close to the start');
    for (const v of [12, 30, 48, 70]) { // straight over it, hands off the wheel
      const r = mk(), p = put(r, q.s0 - 3, q.lat, v); let high = 0, air = 0, wall = 0, guess = null; for (let i = 0; i < 200; i++) { r.step(1 / 60, idle); high = Math.max(high, p.hop); for (const e of r.events) { if (e.type === 'launch') guess = flightTime(p); if (e.type === 'land') air = Math.max(air, e.air); if (e.type === 'wall') wall++; } r.events.length = 0; check(Math.abs(p.lat) <= WALL && p.hop >= 0 && Number.isFinite(p.x + p.y + p.z), 'jump stays inside the road'); }
      check(p.hop === 0 && !p.airT, `${def.name} ramp ${q.k} at ${v}: came down`); check(guess == null || Math.abs(guess - air) < 0.08, `${def.name} ramp ${q.k} at ${v}: the slow-motion shot expects ${guess?.toFixed(2)} s in the air, it was ${air.toFixed(2)}`); // it must be back behind the car before it lands
      check(v < 30 || air > 0.7, `${def.name} ramp ${q.k} at ${v}: only ${air.toFixed(2)} s of air`); check(air < 2.2 && high < 6, `${def.name} ramp ${q.k} at ${v}: too high (${high.toFixed(1)} m)`); if (v === 48) notes.push(`${air.toFixed(1)}s ${high.toFixed(1)}m`);
    }
    for (const side of [-1, 1]) { // into its side, and into its back: pushed off, never stuck or lifted
      const r = mk(), p = put(r, q.s0 + 2, q.lat + side * (RAMP.half + 2.5), 25, -side * 0.35); let jump = 0; for (let i = 0; i < 150; i++) { const was = p.hop; r.step(1 / 60, { ...idle, throttle: 1 }); jump = Math.max(jump, p.hop - was); r.events.length = 0; } check(jump < 0.7, `${def.name}: lifted ${jump.toFixed(1)} m by a ramp's side`); check(p.progress > q.s1, `${def.name}: stuck at a ramp's side`);
      const b = mk(), o = put(b, q.s1 + 4, q.lat, 10, Math.PI); for (let i = 0; i < 60; i++) { b.step(1 / 60, idle); check(o.hop < 0.7, 'drove up the back of a ramp'); b.events.length = 0; }
    }
  }
  console.log(def.name.padEnd(24), notes.join(', '));
}

// Police: every chase, driven well and driven badly
const cars = ['pip', 'pip', 'pip', 'brute', 'wren', 'wren', 'yokai', 'yokai', 'yokai', 'yokai', 'yokai', 'yokai'];
for (const [i, L] of LEVELS.entries()) if (L.police) for (const mode of ['well', 'stops']) {
  const r = new Race({ ...levelSetup(i, trackById), seed: 4, playerCar: cars[i] }), p = r.player; let near = 0, n = 0, jump = 0; const at = L.police.from + 500;
  while (r.state !== 'finished' && r.time < 260) {
    const c = autopilot(p, r.track, 0.85); if (mode === 'stops' && p.progress > at) Object.assign(c, { throttle: 0, brake: p.speed > 1 ? 1 : 0 });
    r.step(1 / 60, c); r.events.length = 0; if (r.police.on && p.finish == null) { n++; if (r.police.gap < 25) near++; } check(r.order.every((x) => !x.cop), 'police do not count as racers');
    for (const x of r.cars) { check(Number.isFinite(x.x + x.y + x.z), 'position is a number'); if (x.cop && !r.police.on) check(x.parked, 'police wait their turn'); }
  }
  const q = r.results(); check(mode === 'well' ? !q.busted : q.busted, `race ${i + 1} ${mode}: ${q.busted ? 'caught' : 'not caught'}`); check(mode === 'stops' || near / n > 0.4, `race ${i + 1} ${mode}: police are never close`); if (mode === 'stops') check(!q.won && q.place === q.rows.length, 'caught means last');
  console.log(`race ${i + 1} ${mode}: ${q.busted ? 'caught' : `P${q.place}`} at ${r.time.toFixed(0)} s, close ${Math.round((100 * near) / n)}% of the chase`);
}
// Parking never works, wherever it is, split roads included
for (const [i, L] of LEVELS.entries()) if (L.police) for (let at = 250; at < 1500; at += 125) {
  const r = new Race({ ...levelSetup(i, trackById), seed: 3 + (at % 4), playerCar: cars[i] }), p = r.player; let stop = null; while (r.state !== 'finished' && r.time < 260 && !(stop && r.time - stop > 60)) { const go = p.progress < L.police.from + at; if (!go) stop ??= r.time; r.step(1 / 60, go ? autopilot(p, r.track, 1) : idle); r.events.length = 0; } check(r.busted || p.finish != null, `race ${i + 1}: parked ${at} m after the police joined and was left alone`);
}
console.log(failed ? `${failed} jump and police checks failed` : 'Jumps and police work'); process.exit(failed ? 1 : 0);
