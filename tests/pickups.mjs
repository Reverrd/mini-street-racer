// Coins and power-ups: sensibly placed on every track, random, collectable, and each power does what it says.
import { Race, autopilot } from '../src/game/race.js';
import { TRACKS, mirrored } from '../src/data/tracks.js';
import { POWERS, COIN } from '../src/data/powers.js';
import { dent, damage } from '../src/game/smash.js';
let failed = 0; const check = (ok, msg) => { if (!ok && failed++ < 14) console.log('  FAIL', msg); };
const mk = (def, seed, police) => new Race({ seed, track: def, laps: 2, playerCar: 'yokai', rivals: [], need: { place: 1 }, police: police && { cars: 2, from: 200, heat: 0.4 } });
const seen = new Set();
for (const def of [...TRACKS, ...TRACKS.map(mirrored)]) {
  const r = mk(def, 5), P = r.pickups, T = r.track, coins = P.items.filter((o) => o.kind === 'coin'), powers = P.items.filter((o) => o.kind !== 'coin');
  check(coins.length >= 12 && powers.length >= 2, `${def.name}: ${coins.length} coins, ${powers.length} powers`); const key = (x) => x.pickups.items.map((o) => o.kind + o.lat.toFixed(1)).join(); check(key(mk(def, 5)) === key(mk(def, 5)) && key(mk(def, 5)) !== key(mk(def, 6)), `${def.name}: random by race`);
  for (let seed = 1; seed < 25; seed++) for (const o of mk(def, seed, true).pickups.items) { seen.add(o.kind); check(Math.abs(o.lat) < 7.5 && o.s > 60 && o.s < T.length - 20, `${def.name}: ${o.kind} at ${o.s.toFixed(0)}, ${o.lat.toFixed(1)}`); check(!T.forks.some((f) => o.s > f.s0 - 5 && o.s < f.s1 + 5 && !(o.split && f.edge(f.off(o.s)) > 11 && Math.abs(o.lat) < (o.arm ? f.half : 7.5) && Math.abs(o.s - f.mid) > 12)), `${def.name}: ${o.kind} in a split`); check(o.high || !r.ramps.some((q) => o.s > q.s0 - 5 && o.s < q.s1), `${def.name}: ${o.kind} inside a ramp`); }
  const before = key(r); let got = 0, pay = 0, power = 0; for (let i = 0; i < 240 * 80 && r.player.finish == null; i++) { r.step(1 / 80, autopilot(r.player, T, 0.9)); for (const e of r.events) { if (e.type === 'coin') { got++; pay += e.n; } if (e.type === 'power') power++; } r.events.length = 0; }
  check(r.player.finish != null, `${def.name}: finished`); check(got > 5 && got === P.coins && pay === P.earned && pay >= got * COIN, `${def.name}: collected ${got}`); check(key(r) !== before, `${def.name}: new ones on the next lap`); console.log(def.name.padEnd(24), `${coins.length} coins, ${powers.length} power-ups; the bot took ${got} coins (${pay} credits) and ${power} power-ups`);
}
check(Object.keys(POWERS).every((k) => seen.has(k)), `every power turns up: ${[...seen]}`);
{ const r = mk(TRACKS[0], 3); check(!r.pickups.items.some((o) => o.kind === 'jammer'), 'no jammer without police'); }
{ const r = mk(TRACKS[0], 3, true), p = r.player, take = (kind) => r.pickups.take({ kind }); r.state = 'racing'; r.time = 5; const hit = () => dent(r, p, 0, 1, 25);
  p.boost = 0; take('nitro'); check(p.boost === 1, 'nitro'); hit(); check(damage(p) > 0, 'dented'); take('repair'); check(damage(p) === 0, 'repair'); take('shield'); hit(); r.run.sinceKnock = 9; r.run.knock(); check(damage(p) === 0 && r.run.knocks === 0, 'shield'); r.pulse.charge = 0; take('charge'); check(r.pulse.charge === 3, 'charge');
  take('double'); const e = r.pickups.earned; take('coin'); check(r.pickups.earned === e + COIN * 2, 'double'); const c = r.cars.find((x) => x.cop); c.parked = false; take('jammer'); check(c.stun > 0, 'jammer'); for (let i = 0; i < 80 * 13; i++) r.pickups.update(1 / 80); check(!r.pickups.has('shield') && !r.pickups.has('double'), 'they wear off'); hit(); check(damage(p) > 0, 'dents again'); }
{ const r = mk(TRACKS[0], 3), P = r.pickups, p = r.player, o = P.items.find((x) => x.kind === 'coin' && !x.high && Math.abs(x.lat) < 6); Object.assign(p, { s: o.s - 8, lat: o.lat + 7, hop: 0 }); P.update(0.01); check(!o.gone, 'out of reach'); P.take({ kind: 'magnet' }); P.update(0.01); check(o.gone, 'magnet'); }
console.log(failed ? `${failed} pickup checks failed` : 'Pickups: all good'); process.exit(failed ? 1 : 0);
