// Coins and power-ups on the road, for the player to collect. Where they are and which ones they are is random, and
// changes again on every lap. Always clear of the start, the splits and the ramps, and never against the wall.
// Some coins hang in the air behind a ramp, where a jump carries the car.
import { POWERS, COIN } from '../data/powers.js';
import { fresh } from './smash.js';
import { ISLAND } from './track.js';
const EVERY = [70, 115], REACH = 1.9, PULL = 20, LANES = [-5, -2.4, 0, 2.4, 5];

const clear2 = (race, s) => !race.ramps.some((p) => s + 45 > p.s0 - 25 && s < p.s1 + 45);

export class Pickups {
  constructor(race) {
    this.race = race; this.r = (race.seed ^ 0x5bd1e995) >>> 0; this.coins = 0; this.earned = 0; this.taken = 0; this.streak = 0; this.last = -9; this.on = {}; this.groups = []; this.items = [];
    const T = race.track, clear = (a, b) => !T.forks.some((f) => b > f.s0 - 30 && a < f.s1 + 20) && !race.ramps.some((p) => b > p.s0 - 25 && a < p.s1 + 45);
    for (let s = 95; s < T.length - 75; s += EVERY[0] + this.rand() * (EVERY[1] - EVERY[0])) if (clear(s, s + 45)) this.groups.push({ s, kind: 'road', items: [] });
    // Where the road splits, both roads get some, so either choice pays. `arm`: true on the side road, false on the main one; places are then measured from that road's own centre
    for (const f of T.forks) for (const s of [f.mid - 64, f.mid + 20]) if ([s, s + 44].every((x) => f.edge(f.off(x)) > ISLAND)) for (const arm of [true, false]) if (arm || clear2(race, s)) this.groups.push({ s, kind: 'road', arm, thin: arm ? f.half / 8 : 1, items: [] });
    for (const p of race.ramps) if (!T.forks.some((f) => p.s1 + 40 > f.s0 && p.s0 < f.s1)) this.groups.push({ s: p.s1 + 5, kind: 'jump', lat: p.lat, items: [] });
    this.pool = Object.entries(POWERS).filter(([, p]) => !p.police || race.opts.police).flatMap(([k, p]) => Array(p.share).fill(k)); this.dry = 0; for (const g of this.groups) this.fill(g);
  }
  rand() { this.r = (Math.imul(this.r, 1664525) + 1013904223) >>> 0; return this.r / 4294967296; }
  has(k) { return this.on[k] > 0; }

  // Put something new in a spot. One jammer a race: two would take the chase out of a police race
  fill(g) {
    const pick = (a) => a[Math.floor(this.rand() * a.length)], power = () => { let k = pick(this.pool); if (k === 'jammer' && (this.jams = (this.jams || 0) + 1) > 1) k = 'charge'; return k; }, put = (o) => g.items.push({ gone: false, high: 0, arm: !!g.arm, split: g.arm != null, ...o, lat: o.lat * (g.thin || 1) }); g.items = []; g.ver = (g.ver || 0) + 1; g.used = false;
    if (g.kind === 'jump') { [1.7, 2.6, 2.7, 2].forEach((high, i) => put({ kind: 'coin', s: g.s + i * 5.5, lat: g.lat, high })); return this.gather(); }
    // About two spots in five hold a power-up, and never more than two in a row go without
    if (this.rand() < 0.38 || this.dry > 1) { this.dry = 0; const a = power(); put({ kind: a, s: g.s, lat: pick(LANES) }); if (this.rand() < 0.35) { const b = power(); if (b !== a) { g.items[0].lat = -3.6 * (g.thin || 1); put({ kind: b, s: g.s, lat: 3.6 }); } } } // sometimes a choice of two: you can only reach one
    else { this.dry++; const n = 5 + Math.floor(this.rand() * 4), from = pick(LANES), to = pick(LANES), wave = this.rand() < 0.3; for (let i = 0; i < n; i++) { const k = i / (n - 1); put({ kind: 'coin', s: g.s + i * 5.5, lat: wave ? Math.sin(k * Math.PI * 2) * 3.6 : from + (to - from) * k * k * (3 - 2 * k) }); } }
    this.gather();
  }
  gather() { this.items = this.groups.flatMap((g) => g.items); }

  update(dt) {
    const R = this.race, T = R.track, p = R.player, L = T.length; for (const k in this.on) if (this.on[k] > 0 && (this.on[k] -= dt) <= 0) { this.on[k] = 0; R.emit('powerEnd', { kind: k }); } if (p.finish != null) return;
    const step = Math.abs(p.speed) * dt; for (const g of this.groups) {
      let d = p.s - g.s; if (d > L / 2) d -= L; else if (d < -L / 2) d += L; if (d > -30 && d < 60) g.used = true; else if (g.used && d > 110) { this.fill(g); continue; } if (d < -30 || d > 60 || !!g.arm !== p.side) continue;
      for (const o of g.items) {
        if (o.gone) continue; let e = p.s - o.s; if (e > L / 2) e -= L; else if (e < -L / 2) e += L; const x = p.lat - p.mid - o.lat, near = e > -REACH - 0.6 && e < REACH + step && Math.abs(x) < (o.kind === 'coin' ? REACH : REACH + 0.35) && p.hop > o.high - 1.9 && p.hop < o.high + 1.5;
        if (near || (o.kind === 'coin' && this.has('magnet') && e > -PULL && e < 5)) this.take(o);
      }
    }
  }

  take(o) {
    const R = this.race, p = R.player; o.gone = true;
    if (o.kind === 'coin') { const n = COIN * (this.has('double') ? 2 : 1); this.streak = R.time - this.last < 1.2 ? this.streak + 1 : 1; this.last = R.time; this.coins++; this.earned += n; R.emit('coin', { o, n, streak: this.streak }); return; }
    const P = POWERS[o.kind]; this.taken++; if (P.time) this.on[o.kind] = P.time;
    if (o.kind === 'nitro') { p.boost = 1; p.spent = false; } else if (o.kind === 'repair') p.dmg = { ...fresh(), ver: p.dmg.ver + 1 }; else if (o.kind === 'charge') { if (R.pulse) R.pulse.charge = 3; } else if (o.kind === 'jammer') for (const c of R.cars) if (c.cop && !c.parked && !c.flip) { c.stun = 2.2; c.rest = Math.max(c.rest || 0, 3); c.wob = 0.9; }
    R.emit('power', { o, kind: o.kind });
  }
}
