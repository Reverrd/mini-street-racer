// Split roads, roadblocks and tip-overs: the roads fit, nobody gets stuck or lost, and a crash is always recovered from.
import { Track, WALL, ISLAND } from '../src/game/track.js';
import { Race, autopilot, GAP } from '../src/game/race.js';
import { TRACKS } from '../src/data/tracks.js';
import { QUICK_RIVALS } from '../src/data/story.js';
let failed = 0; const check = (ok, msg) => { if (!ok && failed++ < 12) console.log('  FAIL', msg); };
const only = process.argv[2]?.split(','), LIST = TRACKS.filter((t) => !only || only.includes(t.id)); // node tests/forks.mjs city,pass
const rivals = QUICK_RIVALS.map((r, i) => [...r, 0.8 + i * 0.02]);

for (const def of LIST) {
  const t = new Track(def), notes = [];
  for (const f of t.forks) {
    let gap = 1e9, curv = 0, path = 0;
    f.pts.forEach((p, i) => { curv = Math.max(curv, Math.abs(p.curv)); path += p.len * t.step; for (let j = 0; j < t.n; j++) { const d = Math.hypot(t.samples[j].x - p.x, t.samples[j].z - p.z), along = Math.abs(j - f.i0 - i) * t.step; if (Math.min(along, t.length - along) > 90) gap = Math.min(gap, d); else check(d > Math.abs(p.off) * 0.85 - 0.5, `${def.id} fork ${f.k} folds over the main road`); } });
    check(gap > WALL * 2 + (f.rough ? 9 : 12), `${def.id} fork ${f.k} runs into another part of the track`); check(1 / curv > (f.half < 8 ? 33 : 40), `${def.id} fork ${f.k} bends too tightly`); check(f.s0 > 100 && f.s1 < t.length - 90, 'fork too close to the start line'); check(f.edge(f.off(f.mid)) > ISLAND, 'no island at the roadblock');
    notes.push(`${path > f.s1 - f.s0 ? '+' : ''}${Math.round(path - f.s1 + f.s0)}m R${Math.round(1 / curv)} gap ${Math.round(gap)}`);
  }
  // Six races with different roadblocks. Everyone must finish on an open road.
  const seen = new Set(); let flips = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const r = new Race({ seed, track: def, laps: 2, playerCar: 'wren', rivals, need: { place: 1 }, ease: 0.4 }); let still = 0;
    while (r.state !== 'finished' && r.time < 300) {
      r.step(1 / 60, autopilot(r.player, r.track, 0.92));
      for (const e of r.events) { if (e.type === 'fork') seen.add(`${e.f.k}${e.f.blocked}`); if (e.type === 'smash') check(false, 'the open road was blocked'); if (e.type === 'flip') flips++; } r.events.length = 0;
      for (const c of r.cars) { const l = r.track.lanes(c.s, c.lat); check(c.lat > l.lo - 0.3 && c.lat < l.hi + 0.3, `${def.id} ${c.name} left the road at ${c.s.toFixed(0)}`); check(Number.isFinite(c.x + c.y + c.z), 'position is a number'); if (!c.isPlayer && c.flip && r.time > 0) still = Math.max(still, c.flip.t); }
    }
    check(r.state === 'finished', `${def.id} seed ${seed} did not finish`); check(still < 4, 'a tipped car stayed down');
  }
  console.log(def.id.padEnd(9), notes.join(' | '), `| layouts ${seen.size}, accidental tips ${flips}`);
  check(seen.size >= 4, 'roadblocks do not vary');
}

// Drive at the roadblock on purpose: through the gap costs nothing, through the barriers costs speed, and either way you get past.
for (const def of LIST) for (const f0 of new Track(def).forks) for (const side of f0.half < 8 ? [false] : [false, true]) for (const thread of [true, false]) {
  const r = new Race({ seed: 3, track: def, laps: 2, playerCar: 'pip', rivals: [], need: { place: 1 } }), f = r.track.forks[f0.k], p = r.player; r.pickups.groups = []; r.pickups.gather(); r.time = 0; r.state = 'racing'; f.blocked = side ? 'side' : 'main';
  p.near[f.k] = true; p.take[f.k] = side; const a = r.track.route(f.s0 - 60, false); Object.assign(p, { s: f.s0 - 60, idx: null, progress: f.s0 - 60, x: a.x, z: a.z, h: a.h, vx: a.tx * 25, vz: a.tz * 25 });
  let smash = 0, before = 0, after = 0;
  for (let i = 0; i < 60 * 40 && p.s < f.s1 + 20; i++) {
    const c = autopilot(p, r.track, 0.7); if (p.s > f.mid - 90 && p.s < f.mid) { const w = r.track.route(p.s + 16, side), L = thread ? f.gap * 7 : -f.gap * 2, h = Math.atan2(w.x - w.tz * L - p.x, w.z + w.tx * L - p.z) - p.h; c.steer = Math.max(-1, Math.min(1, -Math.atan2(Math.sin(h), Math.cos(h)) * 3)); }
    const v = p.speed; r.step(1 / 60, c); for (const e of r.events) if (e.type === 'smash') { smash++; before = v; after = Math.hypot(p.vx, p.vz); } r.events.length = 0;
  }
  check(p.s >= f.s1, `${def.id} fork ${f.k} stuck at the roadblock`); check(smash === (thread ? 0 : 1), `${def.id} fork ${f.k} ${side ? 'side' : 'main'} ${thread ? 'gap was not open' : 'barrier was not hit'}`); if (smash) check(after < before * 0.4, 'barriers cost speed');
}

// Tipping takes work: no single hit does it, a few in a row do, and hits far apart never add up
const HITS = { 'one swipe': [[0], 11, 0], 'one huge ram': [[0], 0, 0, 62], 'four swipes': [[0, 1, 2, 3], 13, 1], 'swipes 9 s apart': [[0, 9, 18], 9, 0], nudges: [[0, 1, 2, 3, 4], 3, 0] };
for (const [how, [at, side, want, ram]] of Object.entries(HITS)) {
  const r = new Race({ seed: 5, track: { ...TRACKS[3], ramps: [] }, laps: 2, playerCar: 'yokai', rivals: [rivals[0]], need: { place: 1 } }), p = r.player, c = r.cars[0]; r.time = 6; r.state = 'racing';
  const put = (x, s, lat, v, sd) => { const a = r.track.at(s); Object.assign(x, { s, idx: null, progress: s, lat, x: a.x - a.tz * lat, z: a.z + a.tx * lat, h: a.h, speed: v, vx: a.tx * v - a.tz * sd, vz: a.tz * v + a.tx * sd, latV: 0, side: false, mid: 0 }); };
  let tips = 0, back = 0, top = 0; const len = (at.at(-1) + 6) * 60;
  for (let i = 0; i < len; i++) {
    if (at.includes(i / 60) && !c.flip) { put(c, 60, 2, 30, 0); ram ? put(p, 55, 2, ram, 0) : put(p, 60, -0.4, 34, side); }
    r.step(1 / 60, { steer: 0, throttle: 0.5, brake: 0, boost: false }); for (const e of r.events) { if (e.type === 'flip') tips++; if (e.type === 'righted') back++; } r.events.length = 0; top = Math.max(top, Math.abs(c.roll));
  }
  check(tips === want && back === want && (!want || top > 3), `${how}: tips ${tips}, back ${back}, roll ${top.toFixed(1)}, shaken ${c.shaken.toFixed(2)}`); check(c.speed > 5 && !c.flip && c.roll === 0, `${how}: rival carries on`);
}
console.log(failed ? `${failed} fork checks failed` : 'Split roads and tip-overs work'); process.exit(failed ? 1 : 0);
