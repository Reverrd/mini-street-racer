// Breakable things and car damage: well placed, paid once, back next lap, and never a handicap.
import { Race, autopilot } from '../src/game/race.js';
import { readFileSync } from 'node:fs';
import { KINDS, dent, wreck, fresh } from '../src/game/smash.js';
import { LEVELS, levelSetup } from '../src/data/story.js';
import { trackById } from '../src/data/tracks.js';
import { ROAD_HALF, WALL } from '../src/game/track.js';

let bad = 0; const ok = (yes, what) => { if (!yes) { bad++; console.log('FAIL', what); } };
const idle = { steer: 0, throttle: 0, brake: 0, boost: false };
const at = (r, c, s, lat, v) => { const p = r.track.at(s); Object.assign(c, { x: p.x - p.tz * lat, z: p.z + p.tx * lat, y: p.y, h: p.h, vx: p.tx * v, vz: p.tz * v, speed: v, s: r.track.wrap(s), lat, mid: 0, side: false, idx: null, hop: 0, airT: 0, progress: s }); };
const race = (i) => { const r = new Race({ ...levelSetup(i, trackById), seed: 5, playerCar: 'pip' }); r.state = 'racing'; r.time = 20; return r; };

for (const [i, L] of LEVELS.entries()) {
  const r = race(i), T = r.track, name = `race ${i + 1}`, kinds = new Set(r.things.map((t) => t.kind));
  ok(r.things.length >= 9, `${name}: only ${r.things.length} things to smash`); for (const k of ['billboard', 'station', 'sign', 'drums']) ok(kinds.has(k), `${name}: no ${k}`);
  for (const t of r.things) {
    const K = KINDS[t.kind]; ok(Math.abs(t.lat) - K.half > 5.6 && Math.abs(t.lat) + K.half <= WALL, `${name}: ${t.kind} at ${Math.round(t.s)} is in the way`);
    ok(t.s > 170 && T.forks.every((f) => t.s < f.s0 - 40 || t.s > f.s1 + 20) && r.ramps.every((p) => t.s < p.s0 - 20 || t.s > p.s1 + 10), `${name}: ${t.kind} at ${Math.round(t.s)} blocks the start, a split or a ramp`);
  }
  // Drive through the first of each kind
  for (const k of kinds) {
    const q = race(i), p = q.player, t = q.things.find((x) => x.kind === k); q.cars.forEach((c) => { if (c !== p) c.parked = true; }); at(q, p, t.s - 6, t.lat, 45); const v0 = 45; let n = 0, v = 0;
    for (let j = 0; j < 30; j++) { q.step(1 / 60, idle); for (const e of q.events) if (e.type === 'break' && e.p === t) { n++; v = Math.hypot(p.vx, p.vz); } q.events.length = 0; }
    ok(n === 1 && t.broken && p.smashed === KINDS[k].pts, `${name}: ${k} broke ${n} times for ${p.smashed}`); ok(v > v0 * 0.8, `${name}: ${k} cost too much speed (${v.toFixed(0)} from ${v0})`);
    at(q, p, t.s + 300, 0, 30); q.step(1 / 60, idle); ok(!t.broken, `${name}: ${k} is not put back`);
  }
}
{ // On the road itself nothing is ever hit
  const r = race(0), p = r.player; for (const t of r.things) { at(r, p, t.s, 0, 40); r.step(1 / 60, idle); } ok(!p.smashed, 'hit something from the middle of the road');
}
{ // A fuel stop takes out police close behind, and only those
  const i = LEVELS.findIndex((L) => L.police), r = race(i), p = r.player, t = r.things.find((x) => x.kind === 'station'), [a, b] = r.cars.filter((c) => c.cop); r.police.on = true;
  at(r, p, t.s - 1, t.lat, 45); at(r, a, t.s - 26, 2, 45); a.parked = false; at(r, b, t.s - 120, 2, 45); b.parked = false; const had = r.police.tips; r.step(1 / 60, idle);
  ok(a.flip && !b.flip, 'the blast should reach the near police car only'); ok(r.police.tips === had, 'a blast does not count as tipping one over');
}
{ // Damage: small knocks leave no mark, big ones add up, windows crack before they go, and driving is unchanged
  const r = race(0), p = r.player, Z = p.dmg.zones; dent(r, p, 1, 1, 3.5); ok(Z.every((z) => z === 0), 'a gentle touch left a dent');
  dent(r, p, 1, 1, 14); ok(Z[0] > 0.1 && Z[1] === 0 && Z[2] === 0, 'a knock on the front left dents the front left'); dent(r, p, 1, 1, 14); dent(r, p, 1, 1, 14); ok(p.dmg.glass[2] === 0.5, 'the left windows crack first'); for (let i = 0; i < 9; i++) dent(r, p, 1, 1, 20);
  ok(p.dmg.glass[2] === 1 && Z.every((z) => z <= 1), 'then go, and damage has a limit');
  const run = (hurt) => { const q = race(0), c = q.player; if (hurt) wreck(q, c); at(q, c, 60, 0, 0); q.cars.forEach((x) => { if (x !== c) x.parked = true; }); for (let i = 0; i < 300; i++) { q.step(1 / 60, autopilot(c, q.track, 1)); q.events.length = 0; } return c.progress; };
  ok(run(true) === run(false), 'a wrecked car must drive like a new one');
}
{ // A new car has whole windows (an empty Vector4 ends in 1, which once broke every right-hand window)
  ok(fresh().glass.every((g) => g === 0) && /uGlass: \{ value: new THREE\.Vector4\(0, 0, 0, 0\) \}/.test(readFileSync(new URL('../src/render/carModel.js', import.meta.url), 'utf8')), 'a new car must start with whole windows');
}
{ // Rivals leave most of it for the player
  const r = new Race({ ...levelSetup(1, trackById), seed: 5, playerCar: 'pip' }); let n = 0; for (let i = 0; i < 60 * 45; i++) { r.step(1 / 60, autopilot(r.player, r.track, 1)); for (const e of r.events) if (e.type === 'break' && !e.car.isPlayer) n++; r.events.length = 0; } ok(n <= 5, `rivals smashed ${n} things in one lap`); console.log(`rivals smashed ${n}`);
}
console.log(bad ? `${bad} smash checks failed` : 'Smashing and damage are fine'); process.exit(bad ? 1 : 0);
