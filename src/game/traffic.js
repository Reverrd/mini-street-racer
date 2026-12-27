// Civilian traffic. Everyone keeps a lane, a safe gap and a temper: they brake for what is ahead, indicate before
// they change lanes, let faster cars by, pull over for sirens, and now and then do something nobody expected.
// Vehicles only exist near the player. One that drops out of range is reused further up the road.
// Decisions are made ten times a second, a few vehicles per step. Movement is every step.
import { ROAD_HALF, WALL } from './track.js';
import { VEHICLES, MIX } from '../data/traffic.js';
import { dent } from './smash.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), THINK = 0.1, CAR_LEN = 2.1, CAR_WID = 1;
const AHEAD = [270, 430], BEHIND = -95, GONE = 500, SPOTS = [2, 6]; // four lanes, 4 m each

const THIN = { harbour: 0.7 }; // narrow and full of lorries: fewer vehicles feel just as busy

export class Traffic {
  // opts: { n, oncoming, events, mix }, see BUSY in src/data/traffic.js
  constructor(race, opts) {
    this.race = race; this.opts = opts; this.oncoming = opts.oncoming || 0; this.nextEvent = 9; this.honk = 0; this.passed = 0; this.close = 0; this.hits = 0; this.crashed = -9;
    const mix = opts.mix || MIX[race.opts.track.theme.kind] || MIX.city; this.mix = Object.entries(mix); this.sum = this.mix.reduce((a, [, w]) => a + w, 0);
    this.list = Array.from({ length: Math.round(opts.n * (THIN[race.opts.track.theme.kind] || 1)) }, (_, i) => ({ k: i, on: false, civil: true, wait: 0 })); // the pool: these are all there will ever be
    for (const v of this.list) this.spawn(v, true);
  }

  rand() { return this.race.rand(); }
  // Signed metres from distance a to distance b round the loop
  ahead(a, b) { const L = this.race.track.length, d = this.race.track.wrap(b - a); return d > L / 2 ? d - L : d; }

  // Lanes a vehicle may use, kerb side last
  lanes(v) { return this.oncoming ? SPOTS.map((x) => x * v.dir) : v.lane < 0 ? [-2, 2, -6, 6] : [2, -2, 6, -6]; }

  // Where a lane runs, in metres right of its road's centre. A ramp stands in the road, so near one the lanes bend round it: one along
  // the shoulder and the others closer together. Nobody has to merge, so nobody has to wait.
  path(lane, s, side) {
    if (side) return lane; for (const r of this.race.ramps) { const a = this.ahead(s, r.s0), b = this.ahead(r.s1, s); if (a > 85 || b > 75) continue; const k = clamp(Math.min((85 - a) / 65, (75 - b) / 65), 0, 1), e = k * k * (3 - 2 * k), sg = r.lat > 0 ? 1 : -1, x = lane * sg; return lane + (sg * (x > 4 ? 9 : x > 0 ? -0.35 : x > -4 ? -3.3 : -6.4) - lane) * e; } return lane;
  }

  spawn(v, first) {
    const R = this.race, T = R.track, p = R.player; v.on = false; v.wait = 0.4;
    let k = this.rand() * this.sum, kind = this.mix[0][0]; for (const [n, w] of this.mix) if ((k -= w) <= 0) { kind = n; break; }
    const K = VEHICLES[kind], dir = this.rand() < this.oncoming ? -1 : 1, slow = !first && Math.abs(p.speed) < 9 && dir > 0 && this.rand() < 0.5;
    const d = first ? (dir > 0 ? 110 : 330) + this.rand() * (dir > 0 ? 330 : 110) : slow ? BEHIND + 8 : AHEAD[0] + this.rand() * (AHEAD[1] - AHEAD[0]), s = T.wrap(p.s + d), f = T.forkAt(s);
    if (R.ramps.some((r) => Math.abs(this.ahead(r.s0, s)) < 45)) return; if (this.block && Math.abs(this.ahead(this.block.s, s)) < 60) return;
    Object.assign(v, { kind, K, dir, s, hl: K.len / 2, hw: K.wid / 2, mass: K.mass, seed: this.rand(), paint: K.paints[Math.floor(this.rand() * K.paints.length)], side: false, mid: 0, arm: {}, lane: 0, next: null, hold: 0, latV: 0, acc: 0, blink: 0, hazard: false, braking: false, hop: 0, out: null, act: null, actT: 0, brakeT: 0, cool: 1 + this.rand() * 4, think: this.rand() * THINK, yaw: 0, spin: 0, roll: 0, was: null, gave: false, siren: 0, ver: (v.ver || 0) + 1 });
    v.pace = K.pace[0] + (K.pace[1] - K.pace[0]) * this.rand(); this.choose(v, f); const L = this.lanes(v); v.lane = L[Math.floor(this.rand() * L.length)]; v.lat = v.mid + this.path(v.lane, s, v.side); v.speed = v.pace * 0.9;
    for (const o of this.list) if (o !== v && o.on && Math.abs(o.lat - v.lat) < 3.6) { const gap = Math.abs(this.ahead(o.s, s)) - o.hl - v.hl, rush = Math.abs(v.speed * v.dir - (o.out ? 0 : o.speed * o.dir)); if (gap < 14 + rush * 4) return; } // no room: try again shortly
    for (const c of R.cars) if (!c.parked && Math.abs(this.ahead(c.s, s)) < 40) return;
    v.on = true; this.put(v);
  }

  // Civilians take the open, made-up road at a split. Dirt tracks are left to people in a hurry.
  arm(v, f) { if (v.arm[f.k] == null) v.arm[f.k] = f.half < ROAD_HALF || f.blocked === 'side' ? false : f.blocked === 'main' ? true : v.seed > 0.5; }
  choose(v, f) { if (!f) { v.side = false; v.mid = 0; return; } this.arm(v, f); v.side = v.arm[f.k]; v.mid = v.side ? f.off(v.s) * f.side : 0; }

  put(v) {
    const T = this.race.track, r = T.route(v.s, v.side, v.r || (v.r = {})), m = T.at(v.s, this._m || (this._m = {})); v.x = m.x - m.tz * v.lat; v.z = m.z + m.tx * v.lat; v.y = r.y; v.grade = r.grade * v.dir; v.curv = r.curv;
    v.h = (v.dir > 0 ? r.h : r.h + Math.PI) - v.dir * Math.atan2(v.latV, Math.max(7, v.speed)) + v.yaw;
  }

  // How far right of my own road something is, over there where it is. On a split the two roads part, so plain sideways distance would lie.
  beside(v, o) { return o.lat - this.centre(v, o.s); }
  centre(v, s) { const T = this.race.track, f = T.forkAt(s); if (!f) return 0; const side = (v.arm || v.take)[f.k]; return (side ?? v.side) ? f.off(s) * f.side : 0; }

  // Everything solid a driver could run into: other traffic, racers and police. fn(thing, metres ahead, its speed along my way, half length, half width)
  around(v, reach, fn) {
    for (const o of this.list) if (o !== v && o.on) { const d = this.ahead(v.s, o.s) * v.dir; if (d < reach && d > -60) fn(o, d, o.out ? o.out.vs * v.dir : o.speed * o.dir * v.dir, o.hl, o.hw); }
    for (const c of this.race.cars) if (!c.parked) { const d = this.ahead(v.s, c.s) * v.dir; if (d < reach && d > -150) fn(c, d, c.speed * v.dir, CAR_LEN, CAR_WID); }
  }

  // Two roads about to become one: someone on the other arm counts as being in my lane if that is where they are heading
  joins(v, o, lane) { if (!o.civil || o.side === v.side) return false; const f = this.race.track.forkAt(v.s); return !!f && this.race.track.forkAt(o.s) === f && (v.dir > 0 ? f.s1 - v.s : v.s - f.s0) < 105 && Math.abs((o.next ?? o.lane) - lane) < o.hw + v.hw + 0.5; }

  nearRamp(v, d) { return !v.side && this.race.ramps.some((q) => { const a = this.ahead(v.s, q.s0) * v.dir; return a < d && a > -40; }); }

  // Is there room at `lane`? Also looks back, for anyone coming up fast.
  free(v, lane, nerve = 1) {
    const at = this.path(lane, v.s, v.side); let ok = true; this.around(v, 70, (o, d, u, hl, hw) => {
      if (!ok) return; const x = this.beside(v, o), y = o.civil ? o.mid - this.centre(v, o.s) : 0; // where it is, and where its lane is
      if (Math.abs(x - at) > hw + v.hw + 0.7 && !(o.civil && (Math.abs(y + this.path(o.lane, o.s, o.side) - at) < hw + v.hw + 0.5 || (o.next != null && Math.abs(y + this.path(o.next, o.s, o.side) - at) < hw + v.hw + 0.5))) && !this.joins(v, o, lane)) return;
      const gap = Math.abs(d) - hl - v.hl; if (gap < 3.5 * nerve || (d > 0 ? gap < (v.speed - u) * 1.8 + 5 * nerve : gap < (u - v.speed) * (o.civil ? 1.7 * nerve : 2.8) + 3)) ok = false;
    }); return ok;
  }

  // A racer about to go by, whichever side they pick: hold the line and let them. Moving now would put us in their way
  passing(v, sec = 2.4) { return this.race.cars.some((c) => { if (c.parked) return false; const d = this.ahead(c.s, v.s) * v.dir, u = c.speed * v.dir - v.speed; return d > 0 && u > 6 && d - v.hl < u * sec + 4; }); }

  think(v) {
    const R = this.race, T = R.track, p = R.player, K = v.K, want = this.want(v); let acc = K.accel * (1 - (v.speed / Math.max(1, want)) ** 4), slow = null; if (v.speed > want) acc = Math.max(-K.brake * 0.6, -(v.speed - want) * 0.9);
    // Keep a gap: the closer and the quicker we are closing, the harder the brakes (the intelligent driver model)
    const follow = (gap, u, o) => { const s0 = 2.6, g = Math.max(0.1, gap), need = s0 + Math.max(0, v.speed * (1.1 + v.seed * 0.6) + (v.speed * (v.speed - u)) / (2 * Math.sqrt(K.accel * K.brake * 0.55))), a = K.accel * (1 - (v.speed / Math.max(1, want)) ** 4 - (need / g) ** 2); if (a < acc) { acc = a; slow = o; } };
    const goal = this.path(v.lane, v.s, v.side), rel = v.lat - v.mid; let danger = null;
    this.around(v, 30 + v.speed * 3.4, (o, d, u, hl, hw) => {
      if (d <= 0) return; const w = hw + v.hw + (o.civil ? 0.14 : 0.3), x = this.beside(v, o); if (Math.abs(x - rel) > w && Math.abs(x - this.path(v.lane, o.s, v.side)) > w && !(o.civil && ((Math.abs(o.mid - this.centre(v, o.s) + this.path(o.lane, o.s, o.side) - rel) < w && d < 30) || this.joins(v, o, v.lane)))) return;
      follow(d - hl - v.hl, u, o); if (u < -6 && d < 90) danger = o; // someone is coming straight at us
    });
    for (const f of T.forks) if (f.blocked && !f.smashed && (f.blocked === 'side') === v.side) { const d = this.ahead(v.s, f.mid) * v.dir; if (d > 0 && d < 90 && T.forkAt(v.s) === f) follow(d - v.hl - 3, 0, null); }
    if (this.block) { const d = this.ahead(v.s, this.block.s) * v.dir; if (d > 0 && d < 100 && Math.abs((this.block.gap ?? Math.sign(v.lat) * 8) - v.lat) > 4) follow(d - v.hl - 14, 0, null); } // those in line with the way past carry on, so no queue closes it
    for (const f of T.forks) { const d = this.ahead(v.s, v.dir > 0 ? f.s0 : f.s1) * v.dir; if (d > 0 && d < 180) this.arm(v, f); }
    const L = this.lanes(v), tight = this.nearRamp(v, 150); if (!v.side) for (const q of R.ramps) { const d = this.ahead(v.s, v.dir > 0 ? q.s0 : q.s1) * v.dir; if (d > 0 && d < 45 && Math.abs(v.lat - q.lat) < 3.2 + v.hw) follow(Math.max(0.3, d - v.hl), 3, null); } // not clear of the ramp yet: ease off until it is
    v.acc = clamp(acc, -K.brake * 1.5, K.accel); v.slowed = slow; if (v.act === 'brake') v.acc = -K.brake * 0.85;

    // Sideways: get out of the way, get past, or go back
    v.cool -= THINK; if (v.act === 'stall' || v.act === 'stop') { // pull in to the kerb, one lane at a time, and only when it is clear
      const sg = this.oncoming || v.lane * v.dir > 0 ? v.dir : -v.dir, kerb = sg * (ROAD_HALF - 0.5 - v.hw), step = Math.abs(v.lane) < 4 ? sg * 6 : kerb; if (Math.abs(step - v.lane) > 0.1 && Math.abs(v.lat - v.mid - v.lane) < 0.4 && (step === kerb || this.free(v, step))) v.lane = step; v.next = null; if (Math.abs(v.lane) < 4 && v.act === 'stop') v.act = null; return; }
    if (danger && !v.dodge) { v.dodge = 1.4; this.toot(v); } if (v.dodge > 0) { v.dodge -= THINK; if (v.dodge <= 0) v.dodge = 0; }
    if (v.next != null) { v.hold -= THINK; if (v.hold <= 0 && this.passing(v)) { v.next = null; v.blink = 0; v.cool = 1; } else if (v.hold <= 0) { if (this.free(v, v.next)) { v.lane = v.next; v.next = null; v.cool = 4 + v.seed * 5; } else if (v.hold < -2.2) { v.next = null; v.blink = 0; v.cool = 1.5; } } return; }
    if (Math.abs(rel - goal) > 0.5) return; v.blink = 0;
    const go = (lane, hold) => { v.next = lane; v.hold = hold; v.blink = Math.sign(lane - v.lane) * v.dir; }, near = L.filter((x) => Math.abs(x - v.lane) < 4.5 && Math.abs(x - v.lane) > 0.5 && !(tight && x * v.lane > 0 && R.ramps.some((q) => q.lat * x > 0))).sort((a, b) => b * v.dir - a * v.dir);
    // Sirens close behind: move to the kerb and slow down
    if (R.police?.on && v.dir > 0) { const c = R.police.cars.find((c) => !c.parked && !c.post && this.ahead(c.s, v.s) > 0 && this.ahead(c.s, v.s) < 85); if (c) { v.siren = 2.5; const edge = Math.max(...L.map((x) => x * v.dir)) * v.dir; if (Math.abs(edge - v.lane) > 0.5 && near.length && this.free(v, near[0], 0.7)) return go(near[0], 0.35); } }
    if (v.cool > 0 || this.passing(v)) return;
    // A fast car filling the mirror: some move over, some only think about it
    const d = this.ahead(p.s, v.s) * 1, quick = p.speed * v.dir - v.speed; if (v.dir > 0 && d > 26 + quick * 2.6 && d < 40 + quick * 4 && quick > 9 && Math.abs(p.lat - v.lat) < 3 && !v.gave) { v.gave = true; if (v.seed < K.shy) for (const x of near) if (this.free(v, x)) return go(x, 0.45); }
    if (slow && v.speed < v.pace - 3) { for (const x of [...near].reverse()) if (this.free(v, x)) return go(x, 0.8 + v.seed * 0.5); v.cool = 0.7; return; }
    if (this.rand() < 0.006 + v.seed * 0.006) for (const x of near) if (this.free(v, x, 1.6)) return go(x, 1.1); // no reason at all
  }

  want(v) { const lat = v.K.mass > 2 ? 4.2 : 6, k = Math.max(Math.abs(v.curv || 0), Math.abs(this.race.track.route(v.s + v.dir * (12 + v.speed * 1.5), v.side, this._w || (this._w = {})).curv)); let w = Math.min(v.pace, Math.sqrt(lat / Math.max(k, 1e-4))); if (v.siren > 0) w *= 0.6; if (v.act === 'stall' || v.act === 'stop') w = Math.abs(v.lat - v.mid - v.lane) > 0.4 || (Math.abs(v.lane) < 4 && v.actT > 34) ? 6 : 0.01; return w; }
  toot(v) { if (this.honk > 0) return; this.honk = 1.1; this.race.emit('horn', { v }); }

  // Now and then: somebody brakes for nothing, swerves without looking, or breaks down
  surprise() {
    const clear = (v) => this.race.ramps.every((q) => Math.abs(this.ahead(q.s0, v.s)) > 170); const p = this.race.player, pick = this.list.filter((v) => { const d = this.ahead(p.s, v.s); return v.on && !v.out && !v.act && d > 75 && d < 260 && v.next == null && clear(v); }), v = pick[Math.floor(this.rand() * pick.length)]; if (!v) return false; const n = this.rand();
    if (v.K.stops && n < 0.7) { v.act = 'stop'; v.actT = 7; v.blink = 1; } else if (n < 0.45) { v.act = 'brake'; v.actT = 1.1 + this.rand() * 0.8; } else if (n < 0.75) { v.act = 'stall'; v.actT = 40; v.hazard = true; } else { const x = this.lanes(v).find((x) => Math.abs(Math.abs(x - v.lane) - 4) < 0.6); if (x == null || this.passing(v, 3) || !this.free(v, x)) return false; v.lane = x; v.blink = Math.sign(x - v.lat + v.mid) * v.dir; } return true;
  }

  update(dt) {
    const R = this.race, T = R.track, p = R.player; this.honk -= dt; if (R.time > 0 && (this.nextEvent -= dt) < 0) this.nextEvent = this.surprise() ? (60 / Math.max(0.1, this.opts.events || 0.1)) * (0.6 + this.rand() * 0.8) : 1;
    for (const v of this.list) {
      if (!v.on) { if ((v.wait -= dt) < 0) this.spawn(v); continue; }
      const gap = this.ahead(p.s, v.s); if (gap < BEHIND || gap > GONE) { v.on = false; v.wait = this.rand() * 0.8; continue; }
      if (v.out) { this.slide(v, dt); continue; }
      if ((v.think -= dt) <= 0) { v.think += THINK; this.think(v); } if (v.siren > 0) v.siren -= dt; if (v.act && (v.actT -= dt) < 0) { v.act = null; v.blink = 0; v.hazard = false; const L = this.lanes(v); v.lane = L.reduce((a, x) => (Math.abs(x - v.lat + v.mid) < Math.abs(a - v.lat + v.mid) ? x : a)); v.cool = 2; }
      v.speed = Math.max(0, v.speed + v.acc * dt); const o = v.slowed; if (o) { const g = this.ahead(v.s, o.s) * v.dir - v.hl - (o.hl || CAR_LEN); if (g < 1.2 && g > -3) v.speed = Math.min(v.speed, Math.max(0, (o.out ? o.out.vs : o.speed * (o.dir || 1)) * v.dir - (g < 0.4 ? 0.6 : 0))); } v.brakeT = v.acc < -1.6 || (v.speed < 0.5 && !v.act) ? 0.25 : v.brakeT - dt; v.braking = v.brakeT > 0;
      if (v.yaw && !v.out) v.yaw *= Math.exp(-dt * Math.min(2.2, v.speed * 0.7)); const rel = v.lat - v.mid, top = v.K.mass > 2 ? 1.7 : 2.6, aim = this.path(v.lane, v.s, v.side) + (v.dodge > 0 && Math.abs(v.lane) > 4 ? v.dir * 1.3 : 0), wantV = clamp((aim - rel) * 1.5, -top, top) * Math.min(1, v.speed / 6), old = v.latV; v.latV += (wantV - v.latV) * (1 - Math.exp(-4 * dt));
      const r = v.r; v.s = T.wrap(v.s + (v.dir * v.speed * dt) / clamp((r.len || 1) - rel * r.curv, 0.5, 1.5)); this.choose(v, T.forkAt(v.s)); v.lat = v.mid + clamp(rel + v.latV * dt, -9.2, 9.2); this.put(v);
      const lean = clamp((v.curv * v.speed * v.speed * v.dir - ((v.latV - old) / Math.max(dt, 1e-3)) * v.dir * 0.5) * 0.008 * Math.min(1.6, v.mass ** 0.4), -0.09, 0.09); v.roll += (lean - v.roll) * (1 - Math.exp(-5 * dt));
      // Going by with centimetres to spare is worth something
      const side = gap > 0; if (v.was != null && v.was !== side && Math.abs(gap) < 20 && !side && !p.airT) { this.passed++; const room = Math.abs(p.lat - v.lat) - v.hw - CAR_WID, rush = Math.abs(p.speed - v.speed * v.dir); if (room > 0 && room < 1.15 && rush > 14 && p.finish == null) { this.close++; p.boost = Math.min(1, p.boost + 0.07); R.emit('close', { v, room }); if (this.rand() < 0.5) this.toot(v); } } v.was = side;
    }
    for (const c of R.cars) if (!c.parked && !c.flip && !(c.ghost > 0) && c.hop < 1.5 && this.touch(c)) { const l = T.lanes(c.s, c.lat), over = c.lat > l.hi - 1 ? c.lat - l.hi + 1 : c.lat < l.lo + 1 ? c.lat - l.lo - 1 : 0; if (over) R.shove(c, 0, -over, 0, 0); } // pushed aside, but never through the barrier
    this.settle(dt);
  }

  // Knocked out of its lane: slides, turns and comes to rest with its hazard lights on
  slide(v, dt) {
    const o = v.out, T = this.race.track, drag = Math.exp(-0.5 * dt); o.t += dt; o.vs -= Math.sign(o.vs) * Math.min(Math.abs(o.vs), 7.5 * dt); o.vl *= Math.exp(-1.6 * dt); o.vs *= drag; v.yaw += o.spin * dt; o.spin *= Math.exp(-(1.1 + 2 / (1 + Math.abs(o.vs) * 0.2)) * dt); if (Math.abs(o.vs) < 1) { o.spin *= Math.exp(-6 * dt); o.vl *= Math.exp(-5 * dt); }
    v.s = T.wrap(v.s + o.vs * dt); const f = T.forkAt(v.s); if (f) { v.mid = v.side ? f.off(v.s) * f.side : 0; } else v.mid = 0; const lim = WALL - 0.3 - v.hw; let rel = v.lat - v.mid + o.vl * dt; if (Math.abs(rel) > lim) { rel = Math.sign(rel) * lim; if (Math.abs(o.vl) > 2.5) this.race.emit('clatter', { v, force: Math.abs(o.vl) * 2 }); o.vl *= -0.35; o.spin *= 0.7; }
    if ((o.rest = Math.abs(o.vs) < 0.4 ? (o.rest || 0) + dt : 0) > 5 + v.seed * 4) { v.out = null; v.yaw = Math.atan2(Math.sin(v.yaw), Math.cos(v.yaw)); v.speed = 0; v.act = null; const L = this.lanes(v); v.lane = L.reduce((a, x) => (Math.abs(x - rel) < Math.abs(a - rel) ? x : a)); v.cool = 5; v.limp = true; v.pace = Math.min(v.pace, 13); } // shaken, but it still drives: off home, slowly, with the hazards on
    v.lat = v.mid + rel; v.speed = Math.abs(o.vs); v.latV = 0; v.braking = true; v.roll += (clamp(-o.vl * 0.02, -0.14, 0.14) - v.roll) * (1 - Math.exp(-6 * dt)); this.put(v);
  }

  knock(v, vs, vl, spin) { if (!v.out) { v.out = { t: 0, vs, vl, spin }; v.hazard = true; v.act = null; v.next = null; v.blink = 0; this.hits++; } else if (v.out.t > 0.3) { v.out.vs = vs; v.out.vl += vl; v.out.spin += spin * 0.5; } }

  // Traffic against traffic only touches when one of them has been knocked into the other
  settle() {
    const A = this.list; for (let i = 0; i < A.length; i++) { const a = A[i]; if (!a.on) continue; if (!a.out) { for (let j = i + 1; j < A.length; j++) if (A[j].on && !A[j].out) this.part(a, A[j]); continue; } for (const b of A) { if (b === a || !b.on || (b.out && b.k < a.k)) continue; const ds = this.ahead(a.s, b.s), dl = b.lat - a.lat, ps = a.hl + b.hl - Math.abs(ds), pl = a.hw + b.hw + 0.15 - Math.abs(dl); if (ps <= 0 || pl <= 0) continue;
      const u = b.out ? b.out.vs : b.speed * b.dir, dv = a.out.vs - u, m = a.mass / (a.mass + b.mass), sg = Math.sign(ds) || 1, sl = Math.sign(dl) || 1; if (pl < ps) { a.lat -= sl * pl * (1 - m); b.lat += sl * pl * m; } else { a.s = this.race.track.wrap(a.s - sg * ps * (1 - m)); b.s = this.race.track.wrap(b.s + sg * ps * m); }
      if (Math.abs(dv) > 3 && dv * sg > 0) { this.race.emit('clatter', { v: b, force: Math.abs(dv) }); this.knock(b, u + dv * m * 0.8, sl * Math.min(3, Math.abs(dv) * 0.15), -sl * Math.min(1.6, Math.abs(dv) * 0.06)); a.out.vs -= dv * (1 - m) * 0.8; } else if (Math.abs(a.out.vl) > 3) { this.knock(b, u, a.out.vl * m, 0.3 * sl); a.out.vl *= 0.3; } } }
  }

  // Two drivers squeezing each other: the one behind waits, or both edge apart
  part(a, b) {
    const ds = this.ahead(a.s, b.s), ps = a.hl + b.hl + 0.25 - Math.abs(ds); if (ps <= 0) return; const dl = b.lat - a.lat, pl = a.hw + b.hw + 0.3 - Math.abs(dl); if (pl <= 0) return;
    if (a.dir === b.dir && ps < pl * 4) { const back = ds * a.dir > 0 ? a : b, front = back === a ? b : a; back.s = this.race.track.wrap(back.s - back.dir * Math.min(ps, 0.2)); back.speed = Math.min(back.speed, front.speed); }
    else { const sl = Math.sign(dl) || 1, k = Math.min(pl, 0.05) / 2; a.lat -= sl * k; b.lat += sl * k; }
  }

  // A racer or police car against a civilian
  touch(c) {
    const R = this.race; let any = false; for (const v of this.list) {
      if (!v.on) continue; const ds = this.ahead(c.s, v.s); if (Math.abs(ds) > v.hl + CAR_LEN) continue; const turn = v.out ? Math.abs(Math.sin(v.yaw)) : 0, hl = v.hl + (v.hw - v.hl) * turn, hw = v.hw + (v.hl - v.hw) * turn, dl = v.lat - c.lat, ps = hl + CAR_LEN - Math.abs(ds), pl = hw + CAR_WID - Math.abs(dl); if (ps <= 0 || pl <= 0) continue; any = true;
      const me = c.isPlayer, sg = Math.sign(ds) || 1, sl = Math.sign(dl) || 1, m = v.mass / (v.mass + 1.1), u = v.out ? v.out.vs : v.speed * v.dir, dv = (c.speed - u) * sg; v.hitT ??= -9; const fresh = R.time - v.hitT > 0.35;
      if (pl * 1.2 < ps || dv <= 0) { // side against side
        const r = R.track.route(c.s, c.side, this._t || (this._t = {})), swipe = Math.max(0, me ? (c.vx * -r.tz + c.vz * r.tx) * sl : (c.latV || 0) * sl); R.shove(c, 0, -sl * pl * (0.5 + 0.5 * m), me ? -Math.min(2, swipe * 0.15) : 0, -sl * (0.6 + swipe * m * 1.2)); v.lat += sl * pl * (1 - m) * 0.5;
        if (fresh && swipe > 1) { v.hitT = R.time; if (swipe * (1 - m) > 2.6) this.knock(v, u, sl * swipe * (1 - m), -sl * swipe * 0.05); else v.dodge = 0.6; if (me) { dent(R, c, sl, 0, swipe * 1.4); R.emit('crash', { v, car: c, force: swipe, side: sl }); } } continue;
      }
      // Nose to tail, or head on: speed is shared by weight
      R.shove(c, -sg * ps * 1.02, 0, -sg * dv * m * (me ? (R.safe(c) ? 0.35 : 0.85) : c.cop ? 0.6 : 0.5), 0);
      if (fresh && dv > 2) { v.hitT = R.time; const off = clamp(dl / hw, -1, 1), push = u + sg * dv * (1 - m) * 1.1; if (dv > 7) this.knock(v, push, off * Math.min(5, dv * 0.14), -off * Math.min(2.6, dv * 0.07) + (this.rand() - 0.5) * 0.4); else { v.speed = Math.max(0, push * v.dir); v.acc = 0; }
        if (me) { this.crashed = R.time; dent(R, c, 0, sg, dv * 0.9); if (dv > 11 && Math.abs(off) > 0.3) R.shove(c, 0, 0, 0, -sl * dv * 0.12); } R.emit(me ? 'crash' : 'clatter', { v, car: c, force: dv, side: sl, head: v.dir < 0, front: sg > 0 }); }
    } return any;
  }

  // Finds a racer a way through. lane, rel: metres right of its road's centre. Returns [lane, speed, busy].
  weave(c, lane, want) {
    const T = this.race.track, rel = c.lat - c.mid, near = [], v0 = Math.max(6, c.speed); for (const v of this.list) { if (!v.on) continue; const ds = this.ahead(c.s, v.s); if (ds < -v.hl - 3 || ds > 170) continue; const u = v.out ? v.out.vs : v.speed * v.dir, t = Math.max(0, ds - v.hl - 3) / Math.max(0.5, v0 - u); if (t > 3.6) continue; const at = T.wrap(v.s + u * t), off = this.centre(v, at) - this.centre(c, at), now = v.lat - v.mid; // where the two of us will meet
      const p = this.path(v.next ?? v.lane, at, v.side), to = v.out ? now : p, from = t > 1.5 || v.out ? to : now, w = (v.out ? (v.hw + v.hl) / 2 + 0.3 : v.hw) + 1.65; near.push([Math.min(from, to) + off - w, Math.max(from, to) + off + w, t, u, ds]); }
    if (!near.length) { c.aim = null; return [lane, want, false]; } const lim = 7.3; let best = null, cost = 1e9;
    for (const x of [lane, rel, ...near.flatMap((b) => [b[0] - 0.05, b[1] + 0.05])]) { if (Math.abs(x) > lim) continue; let k = Math.abs(x - lane) * 0.4 + Math.abs(x - rel) * 0.6 + (c.aim == null ? 0 : Math.min(3, Math.abs(x - c.aim) * 0.8)); for (const b of near) { if (x > b[0] && x < b[1]) k += 60 - b[2] * 13; else { const crossing = (rel < b[0] && x > b[1]) || (rel > b[1] && x < b[0]), clear = rel > b[0] && rel < b[1] ? Math.min(Math.abs(x - rel), Math.abs(x > rel ? b[1] - rel : rel - b[0])) : crossing ? Math.abs(x - rel) : 0; if (clear && clear / 5.5 + 0.12 > b[2]) k += 25 + (clear / 5.5 - b[2]) * 10; } } if (k < cost) { cost = k; best = x; } }
    if (best == null) best = rel; c.aim = best; for (const b of near) if (rel > b[0] + 0.45 && rel < b[1] - 0.45) { const out = Math.abs(best > rel ? b[1] - rel : rel - b[0]) / 5 + 0.15; if (out > b[2] || (best > b[0] && best < b[1])) want = Math.min(want, Math.max(b[4] > 8.5 ? 7 : 3.5, b[3]) + Math.max(0, b[4] - 9) * 0.5); }
    return [best, want, Math.abs(best - lane) > 0.4];
  }
}
