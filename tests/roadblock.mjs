// Roadblocks: they appear with fair warning, can be driven round, and running into one hurts but never ends or freezes the race.
import { Race, autopilot } from '../src/game/race.js'; import { TRACKS, trackById } from '../src/data/tracks.js'; import { WALL } from '../src/game/track.js';
let bad = 0; const ok = (c, m) => { if (!c && bad++ < 14) console.log('  FAIL', m); };
// round: nobody chasing, to see that the way past can be driven. ram: straight on, with four police cars about
const only = process.argv[2]?.split(',');
for (const def of TRACKS) for (const flip of [false, true]) { if (only && !only.includes(def.id)) continue; const t = trackById(def.id, flip), seen = {}, res = { round: 0, rammed: 0, sets: 0, caught: 0 }; let low = 999, by = {}, least = 99, gapS = [];
  for (let seed = 1; seed <= 4; seed++) for (const mode of ['round', 'ram']) {
    const r = new Race({ seed, track: t, laps: 2, playerCar: 'yokai', rivals: [], need: {}, police: { cars: mode === 'round' ? 0 : 4, from: 150, heat: 0.7, blocks: 3 } }), p = r.player, B = r.police.blocks; let since = 0, hits = 0, rams = 0, slow = 0, told = null; if (mode === 'ram') p.wall = null;
    while (r.state !== 'finished' && r.time < 240) { r.step(1 / 60, autopilot(p, r.track, 0.9)); if (B.now && told == null) told = r.time; if (!B.now) told = null;
      for (const e of r.events) { if (e.type === 'roadblock') { res.sets++; seen[e.fork ? 'split' : e.style] = 1; low = Math.min(low, e.d); } if (e.type === 'ram') { rams++; if (mode === 'round') { const k = B.now?.fork ? 'split' : B.now?.style; by[k] = (by[k] || 0) + 1; } since = r.time; if (told != null) least = Math.min(least, r.time - told); ok(e.k >= 0 && e.k <= 1, 'severity'); } } r.events.length = 0;
      ok(Number.isFinite(p.x + p.z + p.vx), 'player is a number'); for (const c of B.cars) if (!c.parked) ok(Number.isFinite(c.x + c.z + c.roll + c.h) && c.air < 6, `police car flew ${c.air.toFixed(1)} m`); slow = p.speed < 3 && r.time > 5 ? slow + 1 / 60 : 0; if (slow > 12 && !r.busted) { ok(false, `${t.name} seed ${seed} ${mode}: stuck at a roadblock`); break; } }
    ok(r.state === 'finished', `${t.name}: never ended`); if (r.busted) res.caught++; else if (mode === 'round') res.round++; if (rams) res.rammed++; if (mode === 'round') gapS.push(rams); }
  ok(res.sets >= 8, `${t.name}: only ${res.sets} roadblocks`); ok(low >= 200, 'set too close'); ok(gapS.filter((n) => n).length <= 1, `${t.name}: a careful driver hit ${gapS.join()}`); console.log(t.name.padEnd(28), JSON.stringify(res), Object.keys(seen).join(), `least warning ${least.toFixed(1)} s, careful hits`, gapS.join(), JSON.stringify(by)); }
console.log(bad ? `${bad} roadblock checks failed` : 'Roadblocks work'); process.exit(bad ? 1 : 0);
