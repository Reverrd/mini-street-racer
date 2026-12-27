// Traffic: keeps its lanes and its distance, never drives into itself, can be overtaken, reacts, and does not decide races.
import { Race, autopilot } from '../src/game/race.js';
import { TRACKS, mirrored } from '../src/data/tracks.js';
import { QUICK_RIVALS } from '../src/data/story.js';
import { BUSY, VEHICLES, MIX } from '../src/data/traffic.js';
const only = process.argv[2]?.split(','); // node tests/traffic.mjs city,pass
let failed = 0; const check = (ok, msg) => { if (!ok && failed++ < 16) console.log('  FAIL', msg); };
const rivals = QUICK_RIVALS.map((r, i) => [...r, 0.82 + i * 0.02]);
for (const [k, m] of Object.entries(MIX)) for (const v of Object.keys(m)) check(VEHICLES[v], `${k}: no such vehicle ${v}`);

// On its own: a stationary player far from everybody, so the only thing traffic can hit is traffic
const PLACES = TRACKS.filter((t) => !only || only.includes(t.id));
for (const def of [...PLACES, ...(only && !only.includes('city') ? [] : [mirrored(TRACKS[1])])]) for (const busy of ['steady', 'rush']) {
  const r = new Race({ seed: 11, track: def, laps: 3, playerCar: 'pip', rivals: [], need: { place: 1 }, traffic: { ...BUSY[busy], events: 8 } }), T = r.traffic, p = r.player; const why = {}; let hits = 0, changes = 0, blind = 0, hard = 0, stop = 0, n = 0, on = 0; r.state = 'racing'; r.time = 5; const kinds = new Set(), lane = new Map();
  for (let i = 0; i < 60 * 90; i++) {
    const s = r.track.wrap(i * 0.25), a = r.track.at(s); Object.assign(p, { s, idx: null, lat: 0, x: a.x, z: a.z, speed: 15, hop: 9 }); T.update(1 / 60); r.time += 1 / 60; r.events.length = 0; // a balloon, floating along at 15 m/s
    for (const v of T.list) { if (!v.on) continue; on++; kinds.add(v.kind); if (v.speed < 0.3) stop++; if (v.acc < -6) hard++; n++; const key = v.k + ':' + v.ver; if (lane.has(key) && Math.abs(lane.get(key) - v.lane) > 2) { changes++; if (!v.blink) blind++; } lane.set(key, v.lane);
      check(Number.isFinite(v.x + v.y + v.z + v.h), 'position is a number'); check(Math.abs(v.lat - v.mid) < 9.3, `${def.id} ${v.kind} off the road`); for (const o of T.list) if (o.k > v.k && o.on && Math.abs(T.ahead(v.s, o.s)) < v.hl + o.hl - 0.1 && Math.abs(v.lat - o.lat) < v.hw + o.hw - 0.05) { hits++; const w = `${v.side !== o.side ? 'join' : v.dir !== o.dir ? 'opposite' : v.act || o.act ? 'act ' + (v.act || o.act) : Math.abs(v.lat - v.mid - v.lane) > 0.5 || Math.abs(o.lat - o.mid - o.lane) > 0.5 ? 'changing' : 'lane'}`; why[w] = (why[w] || 0) + 1; } for (const q of r.ramps) check(v.side || !(T.ahead(q.s0, v.s) > -v.hl && T.ahead(v.s, q.s1) > -v.hl && Math.abs(v.lat - q.lat) < 3.1 + v.hw - 0.3), `${def.id}: ${v.kind} drove into a ramp`); }
  }
  console.log(def.name.padEnd(22), busy.padEnd(7), `${(on / 5400).toFixed(1)} on the road, ${kinds.size} kinds, ${changes} lane changes (${blind} without a signal), stopped ${((100 * stop) / n).toFixed(1)}%, hard braking ${((100 * hard) / n).toFixed(1)}%, touching ${hits}`, hits ? why : '');
  check(hits < 15, `${def.id} ${busy}: traffic touched itself for ${hits} steps`); check(changes > 5, 'nobody changes lanes'); check(on / 5400 > BUSY[busy].n * 0.6, 'the road is empty'); check(stop / n < 0.35, 'traffic is jammed'); 
}
// A race through it: the driver gets by, and every rival finishes on the road
for (const def of PLACES) for (const busy of [null, 'light', 'heavy', 'rush']) for (const seed of [2, 5]) {
  const r = new Race({ seed, track: def, laps: 2, playerCar: 'yokai', rivals, need: { place: 1 }, ease: 0.3, traffic: busy && BUSY[busy], police: busy === 'heavy' ? { cars: 2, from: 500, heat: 0.4 } : null }); let crash = 0, worst = 0, slow = 0, n = 0;
  while (r.state !== 'finished' && r.time < 260) { r.step(1 / 60, autopilot(r.player, r.track, 0.9)); for (const e of r.events) if (e.type === 'crash') { crash++; worst = Math.max(worst, e.force); } r.events.length = 0; if (r.time > 8) { n++; if (r.player.speed < 8) slow++; } for (const c of r.cars) { const l = r.track.lanes(c.s, c.lat); check(c.lat > l.lo - 0.4 && c.lat < l.hi + 0.4 && Number.isFinite(c.x), `${def.id} ${c.name} left the road`); } }
  const q = r.results(); check(r.state === 'finished', `${def.id} ${busy} not finished${r.busted ? ' (caught)' : ''}`); check(r.busted || slow / n < ({ rush: 0.4, heavy: 0.25 }[busy] || 0.15), `${def.id} ${busy}: stuck ${((100 * slow) / n).toFixed(0)}% of the time`); if (busy && !r.busted) check(r.traffic.passed > 10, `${def.id} ${busy}: only passed ${r.traffic.passed}`);
  console.log(def.id.padEnd(9), String(busy).padEnd(6), `P${q.place} ${r.player.finish?.toFixed(1)} s, last ${q.rows.at(-1).time.toFixed(1)}`, busy ? `passed ${r.traffic.passed}, close ${r.traffic.close}, crashes ${crash} (hardest ${worst.toFixed(0)}), all knocks ${r.traffic.hits}` : '');
}
console.log(failed ? `${failed} traffic checks failed` : 'Traffic works'); process.exit(failed ? 1 : 0);
