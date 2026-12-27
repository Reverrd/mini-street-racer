// Race simulation: driving model, AI, collisions, laps, objectives.
// No rendering or DOM here. The renderer and audio read car state and drain `events`.
import { AIRGRIP } from '../data/tracks.js';
import { Track, ROAD_HALF, WALL, wrapAngle } from './track.js';
import { carById } from '../data/cars.js';
import { rampsFor, fly, RAMP } from './ramps.js';
import { Police } from './police.js';
import { smashablesFor, smashInto, dent, wreck, fresh, CREDITS } from './smash.js';
import { Pulse } from './pulse.js';
import { Run } from './run.js';
import { Pickups } from './pickups.js';
import { Traffic } from './traffic.js';
import { tuned } from '../data/goals.js';

const COUNTDOWN = 3.6;
const HALF_LEN = 2.1, HALF_WID = 1.0;
export const GAP = 4.6; // a roadblock covers the road up to here; past it there is just room for one car
const ROLL = 1.35, WRECKED = 3.6; // seconds spent tumbling, and until a tipped car is back on its wheels
const CALM = 0.06, AGAIN = 9; // how fast a shaken car settles (per second), and seconds before anyone else can be tipped
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);

export class Race {
  // opts: { track (def), laps, playerCar, rivals: [[name, carId, paint, skill]], need, ease, police: { cars, from, heat } }
  // goals: side objectives, from src/data/goals.js. tune: the player's upgrades { engine, grip, drift }, 0 to 3 each.
  // seed: fixes the roadblocks, for tests. Otherwise every race is different.
  // ease 0..1: how forgiving rivals are. They wait more when ahead, chase less when passed, and make room.
  constructor(opts) {
    this.opts = opts;
    this.track = new Track(opts.track);
    this.laps = opts.laps; this.airGrip = AIRGRIP[opts.track.air] || 1; // wet or dusty roads hold a little less
    this.total = this.laps * this.track.length;
    this.ease = opts.ease || 0;
    this.need = opts.need || { place: 1 };
    this.time = -COUNTDOWN;
    this.state = 'countdown';
    this.beep = 4;
    this.events = [];
    this.seed = opts.seed ?? Math.floor(Math.random() * 1e9);
    if (!opts.lesson) for (const f of this.track.forks) this.block(f);
    this.ramps = opts.lesson ? [] : rampsFor(this.track, opts.track); this.things = opts.lesson ? [] : smashablesFor(this.track, opts.track, this.ramps); this.nextTip = 0; this.busted = false;
    this.cars = [];
    const grid = opts.rivals.length + 1;
    opts.rivals.forEach((r, i) => this.cars.push(this.makeCar(r[1], r[2], r[0], grid - 2 - i, r[3])));
    this.player = this.makeCar(opts.playerCar, null, 'You', grid - 1, null);
    this.player.isPlayer = true; this.player.spec = tuned(this.player.spec, opts.tune);
    this.cars.push(this.player);
    this.police = opts.police ? new Police(this, opts.police) : null;
    for (let i = 0; i < (opts.police?.cars || 0); i++) { const c = this.makeCar('brute', '#10141d', 'Police', 12 + i, 0.95); c.cop = c.parked = true; c.away = 0; this.cars.push(c); }
    this.police?.ready(); this.player.wall = this.police?.blocks; this.traffic = opts.traffic && !opts.lesson ? new Traffic(this, opts.traffic) : null; this.player.traffic = this.traffic; // so the automatic driver can see it too
    this.rank(); this.pulse = opts.lesson ? null : new Pulse(this); this.pickups = opts.lesson ? null : new Pickups(this); this.run = new Run(this, opts.goals);
  }

  makeCar(id, paint, name, slot, skill) {
    const spec = carById(id);
    const s = -10 - slot * 8, lat = slot % 2 ? 3.4 : -3.4, c = this.track.at(s);
    return {
      spec, paint: paint || spec.color, name, skill, isPlayer: false,
      x: c.x - c.tz * lat, z: c.z + c.tx * lat, y: c.y, h: c.h, grade: c.grade,
      vx: 0, vz: 0, speed: 0, slip: 0, steer: 0, idx: null, s: this.track.wrap(s), lat, latV: 0,
      progress: s, lap: 1, lapStart: 0, bestLap: null, place: slot + 1, finish: null,
      boost: 0.6, boosting: false, spent: false, drifting: false, driftRun: 0, driftScore: 0, braking: false,
      offroad: false, wrongWay: 0, bump: 0, lane: lat, take: [], near: [], side: false, mid: 0, roll: 0, air: 0, flip: null, ghost: 0, hop: 0, vy: 0, airT: 0, rise: 0, tilt: 0, shaken: 0, hitT: 0, wob: 0, cop: false, dmg: fresh(), smashed: 0, seed: (slot * 0.37 + 0.2) % 1, loose: 0,
    };
  }

  rand() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }

  // Close one of the two roads at a fork, or now and then neither.
  block(f) {
    // Rough branches are never shut: they are a choice, or now and then the diversion when the main road is
    const n = this.rand(); f.blocked = f.half < ROAD_HALF ? (n < 0.24 ? 'main' : null) : n < 0.46 ? 'main' : n < 0.92 ? 'side' : null;
    f.gap = this.rand() < 0.5 ? -1 : 1; f.smashed = false; f.ver++;
  }

  // Cars pick a road shortly before each fork. Once the player is well past, it is set up afresh for the next lap.
  forks(c) {
    for (const f of this.track.forks) {
      const d = this.track.wrap(f.s0 - c.s), near = d < 170;
      if (near && !c.near[f.k]) { c.take[f.k] = f.blocked ? f.blocked === 'main' : !this.opts.lesson && (c.seed * 7 + c.lap * 0.61 + f.k * 0.37) % 1 > (f.half < ROAD_HALF ? 0.72 : 0.5); if (c.isPlayer && !this.opts.lesson && c.finish == null) this.emit('fork', { f }); }
      if (c.wall?.now?.fork === f) c.take[f.k] = true; // the automatic driver goes round a closed road
      c.near[f.k] = near;
      if (c.isPlayer && !this.opts.lesson) { const past = this.track.wrap(c.s - f.s1); if (past < 90) f.used = true; else if (f.used && past < 300) { f.used = false; this.block(f); } }
    }
  }

  emit(type, data) { this.events.push({ type, ...data }); }

  step(dt, input) {
    this.time += dt;
    if (this.state === 'countdown') {
      const n = Math.ceil(-this.time);
      if (n < this.beep && n <= 3) { this.beep = n; this.emit(n > 0 ? 'count' : 'go', { n }); }
      if (this.time >= 0) this.state = 'racing';
      this.player.throttle = input.throttle; this.traffic?.update(dt);
      return;
    }
    const p = this.player, from = this.events.length; if (this.pulse) { if (input.swap) this.pulse.next(); if (input.fire) this.pulse.fire(); } for (const c of this.cars) { c.shaken = Math.max(0, c.shaken - CALM * dt); c.hitT -= dt; c.wob = Math.max(0, c.wob - dt); }
    if (p.finish == null) this.drive(p, input, dt);
    else this.drive(p, autopilot(p, this.track, 0.8), dt);
    for (const c of this.cars) if (!c.isPlayer) c.flip ? this.tumble(c, dt) : this.driveAI(c, dt);
    for (const c of this.cars) this.forks(c);
    if (this.things.length) for (const c of this.cars) if (!c.parked && !c.flip) smashInto(this, c);
    this.collide(); this.traffic?.update(dt);
    for (const c of this.cars) if (!c.cop) this.lapCheck(c);
    this.police?.update(dt);
    this.rank(); this.pulse?.update(dt); this.pickups?.update(dt); this.run.update(dt, from);
  }

  // ---- player: free-roaming arcade model with grip, slip and drift ----
  drive(c, input, dt) {
    const sp = c.spec, tr = this.track;
    c.throttle = input.throttle; const up = c.airT > 0; if (up) input = { steer: input.steer * 0.3, throttle: 0, brake: 0, boost: false }; // nothing for the tyres to push against
    const target = clamp(input.steer, -1, 1);
    c.steer += (target - c.steer) * damp(Math.abs(target) < Math.abs(c.steer) ? 16 : 13, dt);

    let sin = Math.sin(c.h), cos = Math.cos(c.h);
    let vf = c.vx * sin + c.vz * cos;
    const v = Math.abs(vf);

    // Drift: brake while turning to start, stays alive while you keep steering on the throttle.
    if (!c.drifting && input.brake > 0.3 && Math.abs(c.steer) > 0.35 && vf > 17) {
      c.drifting = true; c.driftRun = 0; c.driftDir = Math.sign(c.steer); c.driftAge = 0;
    }
    if (c.drifting) {
      c.driftAge += dt;
      const lost = c.steer * c.driftDir < 0.12 && c.driftAge > 0.3;
      if (lost || vf < 11 || c.offroad) this.endDrift(c);
    }

    // Boost
    // A full tank lasts about 3.5 s. It trickles back as you drive, and slides fill it much faster.
    // `spent`: ran dry, so wait for a fresh press instead of stuttering on every drop
    if (!input.boost) c.spent = false;
    else if (!c.spent && !c.boosting && c.boost < 0.12) { c.spent = true; if (c.isPlayer) this.emit('empty', {}); }
    c.boosting = !!input.boost && !c.spent && c.boost > 0 && vf > 4;
    if (c.boosting) { c.boost = Math.max(0, c.boost - dt * 0.28); if (!c.boost) c.spent = true; }
    else if (v > 8) c.boost = Math.min(1, c.boost + dt * 0.045);
    // Loose ground: the tyres dig and slip, so everything takes longer and the back steps out
    c.loose += ((up ? 0 : tr.rough(c.s, c.side)) - c.loose) * damp(7, dt); const soft = c.loose;
    const top = sp.top * (c.boosting ? 1.2 : 1) * (1 - 0.13 * soft);

    // Longitudinal
    if (input.throttle > 0) {
      const push = sp.accel * (c.boosting ? 1.9 : 1) * input.throttle * (1 - 0.2 * soft);
      if (vf < top) vf += push * (1 - (Math.max(vf, 0) / top) ** 2) * dt;
      else vf -= (vf - top) * damp(1.2, dt);
    } else vf -= vf * damp(0.28, dt);
    c.braking = input.brake > 0.1;
    if (c.braking) {
      if (vf > 0.5) vf = Math.max(0, vf - sp.brake * this.airGrip * (c.drifting ? 0.3 : 1) * (1 - 0.35 * soft) * input.brake * dt);
      else if (!input.throttle) vf = Math.max(-11, vf - 12 * dt); // reverse
    }
    if (!up) vf -= (c.grade + c.tilt * 0.6) * 7 * dt;
    if (c.offroad && vf > 22) vf -= (vf - 22) * damp(0.9, dt);

    // Steering: stays sharp at speed, so corners can be taken without letting go of the gas
    const bite = Math.min(1, v / 11) * (1 - 0.2 * Math.min(1, v / 72));
    const yaw = c.steer * sp.handling * 1.32 * bite * (c.drifting ? 1.42 : 1) * Math.sign(vf || 1);
    c.h = wrapAngle(c.h - yaw * (1 - 0.1 * soft) * dt - (soft > 0.05 ? Math.sin(c.s * 0.31) * Math.sin(c.s * 0.13 + 2) * soft * Math.min(1, v / 25) * 0.09 * dt : 0)); // ruts tug at the wheel
    vf -= vf * Math.abs(c.steer) * 0.1 * dt;

    // Rebuild velocity: forward part follows the nose, the sideways part bleeds off with grip.
    let side = c.vx * -cos + c.vz * sin;
    c.vx = sin * vf - cos * side; c.vz = cos * vf + sin * side;
    sin = Math.sin(c.h); cos = Math.cos(c.h);
    let f2 = c.vx * sin + c.vz * cos;
    side = c.vx * -cos + c.vz * sin;
    const before = Math.hypot(f2, side);
    side *= Math.exp(-(up ? 0.4 : c.drifting ? 2.1 : c.offroad ? 5 : (9.5 - 5.2 * soft) * this.airGrip) * dt);
    f2 += Math.sign(f2 || 1) * (before - Math.hypot(f2, side)) * 0.8;
    c.vx = sin * f2 - cos * side; c.vz = cos * f2 + sin * side;
    c.speed = f2;
    c.slip = v > 3 ? Math.atan2(side, Math.abs(f2)) : 0;

    if (c.drifting) {
      const gain = Math.min(0.7, Math.abs(c.slip)) * Math.abs(f2) * dt;
      c.driftRun += gain * 22 * sp.drift;
      c.boost = Math.min(1, c.boost + gain * 0.021 * sp.drift);
    }

    if (up) { // in the air the car is eased round with the road, so a jump on a bend does not end in the wall
      const r = tr.at(c.s, this._j || (this._j = {})), off = wrapAngle(Math.atan2(c.vx, c.vz) - r.h), a = -(r.curv * Math.abs(f2) + clamp(off * 1.6 - c.lat * 0.05, -0.5, 0.5)) * dt, k = Math.cos(a), q = Math.sin(a);
      if (Math.abs(off) < 0.8) { const vx = c.vx * k + c.vz * q; c.vz = c.vz * k - c.vx * q; c.vx = vx; c.h = wrapAngle(c.h + a); }
    }
    c.x += c.vx * dt; c.z += c.vz * dt;
    const px = c.s, pr = tr.project(c.x, c.z, c.idx);
    c.idx = pr.i; c.s = pr.s; c.lat = pr.lat;
    let ds = pr.s - px;
    if (ds > tr.length / 2) ds -= tr.length;
    if (ds < -tr.length / 2) ds += tr.length;
    c.progress += ds;
    const lane = tr.lanes(c.s, c.lat); c.side = lane.side; c.mid = lane.mid;
    c.offroad = !up && !lane.open && Math.abs(c.lat - c.mid) > lane.half + 0.6;
    if (lane.f && c.hop < 1) this.roadblock(c, lane.f, px, ds);
    if (fly(c, this.ramps, ds, dt, (t, d) => this.air(t, d)) === 'hit') this.rampSide(c);

    const road = tr.route(c.s, c.side, this._t || (this._t = {}));
    // Barrier
    const sgn = c.lat > (lane.lo + lane.hi) / 2 ? 1 : -1, over = sgn > 0 ? c.lat - (lane.hi - HALF_WID) : lane.lo + HALF_WID - c.lat;
    if (over > 0) {
      const nx = -road.tz * sgn, nz = road.tx * sgn; // outward normal
      c.x -= nx * over; c.z -= nz * over; c.lat -= sgn * over;
      const vn = c.vx * nx + c.vz * nz;
      if (vn > 0) {
        c.vx -= nx * vn * 1.25; c.vz -= nz * vn * 1.25;
        const keep = 1 - Math.min(0.45, vn * 0.022) * (this.safe(c) ? 0.35 : 1);
        c.vx *= keep; c.vz *= keep;
        // Turn the nose back along the road so a hit never leaves you pinned.
        const along = Math.cos(wrapAngle(c.h - road.h)) >= 0 ? road.h : road.h + Math.PI;
        c.h += wrapAngle(along - c.h) * Math.min(0.6, 0.12 + vn * 0.03);
        if (vn > 3) { dent(this, c, -sgn, Math.sign(c.speed) * 0.7, vn); this.emit('wall', { car: c, force: vn, side: sgn }); }
        else if (v > 10) c.scrape = 0.1;
        if (vn > 7 && c.drifting) this.endDrift(c, true);
      }
    }
    c.scrape = Math.max(0, (c.scrape || 0) - dt);
    c.y = road.y + c.hop; c.grade = road.grade * Math.cos(wrapAngle(c.h - road.h));
    c.wrongWay = c.vx * road.tx + c.vz * road.tz < -4 ? c.wrongWay + dt : 0;
  }

  safe(c) { return !!c.isPlayer && !!this.pickups?.has('shield'); } // behind a shield, knocks cost little and leave no mark

  // Ran into a ramp from the side or from behind: slide off its edge, or bounce back
  rampSide(c) {
    const r = c.hit, d = c.lat - r.lat, sg = Math.sign(d) || 1, out = RAMP.half - Math.abs(d) + 0.05, m = this.track.at(c.s), v = Math.abs(c.speed);
    if (out < 1.6 || c.s < r.s1 - 2) { c.x -= m.tz * sg * out; c.z += m.tx * sg * out; c.lat += sg * out; const side = (-c.vx * m.tz + c.vz * m.tx) * sg; if (side < 0) { c.vx += m.tz * sg * side * 1.2; c.vz -= m.tx * sg * side * 1.2; } c.vx *= 0.93; c.vz *= 0.93; }
    else { c.x += m.tx * (r.s1 - c.s + 0.1); c.z += m.tz * (r.s1 - c.s + 0.1); c.vx *= -0.25; c.vz *= -0.25; }
    if (v > 6 && c.isPlayer && c.hitT < 0) { c.hitT = 0.4; this.emit('wall', { car: c, force: Math.min(6, v * 0.12), side: -sg }); }
  }

  air(type, d) {
    const c = d.car; if (type === 'land' && c.isPlayer && d.air > 0.45 && c.finish == null) { c.boost = Math.min(1, c.boost + Math.min(0.25, d.air * 0.15)); c.longest = Math.max(c.longest || 0, d.air); }
    if (c.isPlayer) this.emit(type, d); else if (type === 'land') c.wob = Math.max(c.wob, 0.35);
  }

  // Plastic barriers and cones across the road. Hitting them costs most of your speed, but never stops you.
  roadblock(c, f, from, ds) {
    if (!f.blocked || f.smashed || (f.blocked === 'side') !== c.side || ds <= 0 || from > f.mid || from + ds + HALF_LEN < f.mid) return;
    if ((c.lat - c.mid) * f.gap > GAP + HALF_WID - 0.25) return; // through the gap
    f.smashed = true; const force = Math.abs(c.speed);
    const keep = this.safe(c) ? 0.85 : 0.3; c.vx *= keep; c.vz *= keep; if (c.drifting) this.endDrift(c, true);
    dent(this, c, 0, 1, force * 0.25); this.emit('smash', { f, car: c, force });
  }

  endDrift(c, crashed) {
    c.drifting = false;
    const pts = Math.round(c.driftRun / 10) * 10;
    c.driftRun = 0;
    if (!crashed && pts >= 50 && c.finish == null) {
      c.driftScore += pts;
      if (c.isPlayer) this.emit('drift', { pts });
    }
  }

  // Drop a rival onto the road at a given progress, already rolling.
  place(c, progress) {
    c.parked = progress < this.player.progress;
    c.progress = progress; c.s = this.track.wrap(progress); c.speed = c.cap || 0;
    const r = this.track.at(c.s);
    c.x = r.x - r.tz * c.lat; c.z = r.z + r.tx * c.lat; c.y = r.y; c.h = r.h; c.hop = c.airT = c.tilt = c.vy = 0;
  }

  // Put the player back on the centre line, facing forward.
  reset() {
    const c = this.player, r = this.track.at(c.s);
    Object.assign(c, { x: r.x, z: r.z, h: r.h, lat: 0, vx: r.tx * 8, vz: r.tz * 8, side: false, mid: 0, drifting: false, driftRun: 0, wrongWay: 0, hop: 0, airT: 0, vy: 0, tilt: 0 });
  }

  // ---- AI: runs in track space, so it can never get lost or stuck ----
  driveAI(c, dt) {
    if (c.parked) return this.place(c, this.player.progress - this.track.length / 2); // waiting out of sight, for the lesson
    const tr = this.track, sp = c.spec, skill = c.skill;
    const fork = tr.forkAt(c.s), on = !!fork && !!c.take[fork.k]; c.side = on; c.mid = on ? fork.off(c.s) * fork.side : 0;
    if (c.ghost > 0) c.ghost -= dt;
    const here = tr.route(c.s, on, c._r || (c._r = {}));
    const next = tr.forkAt(tr.wrap(c.s + 14 + c.speed * 0.7)), ahead = tr.route(c.s + 14 + c.speed * 0.7, !!next && !!c.take[next.k], c._a || (c._a = {}));
    const corner = tr.cornerSpeed(c.s, 27 * skill * skill * sp.handling, sp.brake * skill, 110, c.take); if (c.cop) { const [v, lane] = this.police.plan(c, corner, dt); return this.follow(c, v, lane, on, here, dt); }
    c.pushing = false; let want = Math.min(sp.top * (0.9 + skill * 0.09), corner); if (this.traffic) want *= 1 - Math.min(0.08, this.traffic.list.length * 0.0055); // nobody drives flat out through traffic
    // Gentle elastic so races stay close.
    if (this.player.finish == null) {
      const gap = c.progress - this.player.progress;
      const e = this.ease;
      want *= gap > 0 ? 1 - Math.min(0.1 + 0.08 * e, Math.max(0, gap - 15) * (0.0011 + 0.0012 * e)) : 1 + (1 - e) * Math.min(0.05, Math.max(0, -gap - 30) * 0.0006);
    }
    if (c.finish != null) want *= 0.7;
    c.loose = tr.rough(c.s, on); want *= 1 - 0.15 * c.loose; if (c.cap) want = Math.min(want, c.cap);

    // Line: clip the inside of corners, spread out a little by personality.
    let lane = clamp(ahead.curv * 420, -5, 5) + (c.seed - 0.5) * 4 + Math.sin(this.time * 0.35 + c.seed * 20) * 0.8;
    for (const o of this.cars) {
      if (o === c || o.parked) continue;
      const gap = o.progress - c.progress;
      if (gap > 0 && gap < 6 + Math.max(4, (c.speed - o.speed) * 1.6 + 8) && Math.abs(o.lat - c.lat) < 2.8) {
        lane = o.lat - c.mid + (o.lat - c.mid > 0 ? -3.6 : 3.6);
        if (gap < 6 && c.speed > o.speed) want = Math.min(want, o.speed + 1);
      }
    }
    // Forgiving rivals move over and ease off when the player is right behind them
    const p = this.player, close = c.progress - p.progress;
    if (this.ease && p.finish == null && close > 0 && close < 24 && p.speed > 12) {
      if (Math.abs(p.lat - c.lat) < 3.4) lane = p.lat - c.mid > 0 ? p.lat - c.mid - 4.6 : p.lat - c.mid + 4.6;
      want *= 1 - 0.12 * this.ease;
    }
    // Ramps: some rivals like them, some go round
    if (!on) for (const r of this.ramps) { const d = tr.wrap(r.s1 - c.s); if (d < 90 && d > 0) { const like = (c.seed * 5 + c.lap * 0.37 + r.k * 0.29) % 1 > 0.5; lane = like ? r.lat : r.lat > 0 ? Math.min(lane, r.lat - 4.9) : Math.max(lane, r.lat + 4.9); } }
    if (on && fork.half < ROAD_HALF) lane = clamp(lane, 1.2 - fork.half, fork.half - 1.2);
    this.follow(c, want, lane, on, here, dt);
  }

  // Drive a computer car toward a speed and a place across the road
  follow(c, want, lane, on, here, dt) {
    const tr = this.track, sp = c.spec, skill = c.skill, way = this.police?.blocks.line(c); if (way && way[1] < 110) { lane = way[0]; if (c.cop && !c.wait) c.pushing = false; }
    if (this.traffic && !c.pushing && !(c.ghost > 0)) { c.held = c.speed < 5 && !c.parked && this.state === 'racing' ? (c.held || 0) + dt : 0; if (c.held > 2.2) { c.held = 0; c.ghost = 2.5; } // boxed in by a queue: squeeze through it
      const w = this.traffic.weave(c, lane, want); lane = w[0]; want = w[1]; c.pushing = w[2]; } lane = clamp(lane, -7.4, 7.4); if (c.airT) { lane = c.lat - c.mid; want = c.speed; }
    c.braking = want < c.speed - 2;
    if (c.speed < want) c.speed += sp.accel * (0.72 + 0.28 * skill) * (1 - (c.speed / (sp.top * 1.08)) ** 2) * dt;
    else c.speed -= Math.min(c.speed - want, sp.brake * dt);
    c.speed = Math.max(0, c.speed);

    let rel = c.lat - c.mid; const quick = c.pushing ? 10 : 7, desired = clamp((lane - rel) * (c.pushing ? 3 : 1.3), -quick, quick) * Math.min(1, c.speed / 14);
    c.latV += (desired - c.latV) * damp(4, dt);
    rel += c.latV * dt;
    const f = on && tr.forkAt(c.s), room = WALL - 1.2 - (f ? f.inset(f.off(c.s)) : 0); if (Math.abs(rel) > room) { rel = Math.sign(rel) * room; c.latV *= -0.3; }
    const was = c.s; this.advance(c, rel, on, here, dt); if (this.ramps.length) { fly(c, this.ramps, tr.wrap(c.s - was), dt, (t, d) => this.air(t, d)) === 'hit' && (c.lat = c.hit.lat + (Math.sign(c.lat - c.hit.lat) || 1) * (RAMP.half + 0.05)); }
    const r = tr.route(c.s, c.side, c._r); c.grade = r.grade;
    const yaw = -Math.atan2(c.latV, Math.max(8, c.speed));
    const slide = clamp(r.curv * c.speed * 0.16, -0.22, 0.22); // a bit of attitude in corners
    c.h = r.h + yaw - slide;
    c.steer = clamp(r.curv * 25 + c.latV * 0.1, -1, 1);
    c.slip = slide;
    c.vx = Math.sin(r.h) * c.speed; c.vz = Math.cos(r.h) * c.speed;
  }

  // Move a rival along its road, `rel` metres right of that road's centre.
  advance(c, rel, on, here, dt) {
    const tr = this.track, ds = (c.speed * dt) / clamp((here.len || 1) - rel * here.curv, 0.4, 1.6);
    c.progress += ds; c.s = tr.wrap(c.s + ds);
    const f = on && tr.forkAt(c.s); c.side = !!f; c.mid = f ? f.off(c.s) * f.side : 0; c.lat = c.mid + rel;
    const m = tr.at(c.s, this._m || (this._m = {})); c.x = m.x - m.tz * c.lat; c.z = m.z + m.tx * c.lat; c.y = m.y + (f ? f.lift(c.s) : 0) + c.hop;
  }

  // ---- a rival knocked over: rolls away from the hit, lands on its roof, then is put back on its wheels ----
  tip(c, dir, force, blast = false) {
    wreck(this, c);
    c.hop = c.airT = c.tilt = c.vy = c.shaken = 0; c.flip = { t: 0, dir, turn: Math.PI * (c.speed > 34 ? 3 : 1), v: 4 + Math.min(5, force * 0.35) }; c.braking = false; c.drifting = false;
    this.emit('flip', { car: c, dir, force, blast });
  }

  tumble(c, dt) {
    const F = c.flip, tr = this.track, r = tr.route(c.s, c.side, c._r || (c._r = {})), t = (F.t += dt), k = Math.min(1, t / ROLL);
    c.speed = Math.max(0, c.speed - (k < 1 ? 13 : 20) * dt); F.v *= Math.exp(-1.5 * dt);
    this.advance(c, clamp(c.lat - c.mid + F.dir * F.v * dt * (c.speed > 1 ? 1 : 0), 1.6 - WALL, WALL - 1.6), c.side, r, dt);
    c.roll = F.dir * F.turn * (1 - (1 - k) ** 1.7); c.air = 0.85 * Math.abs(Math.sin(k * Math.PI * 2)) * (1 - k); // two shrinking hops
    c.h = r.h - F.dir * 0.7 * k; c.slip = 0; c.latV = 0; c.vx = Math.sin(r.h) * c.speed; c.vz = Math.cos(r.h) * c.speed; c.grade = r.grade;
    if (t > WRECKED) { c.flip = null; c.roll = c.air = 0; c.speed = 7; c.ghost = 2; c.h = r.h; this.emit('righted', { car: c }); }
  }

  collide() {
    const cars = this.cars, tr = this.track, L = tr.length;
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      if (a.parked || b.parked || Math.abs(a.hop - b.hop) > 1.3) continue; // out of play, or one is flying over the other
      if (a.flip || b.flip || a.ghost > 0 || b.ghost > 0) continue; // nobody gets caught up in someone else's crash
      let ds = b.s - a.s;
      if (ds > L / 2) ds -= L; else if (ds < -L / 2) ds += L;
      const dl = b.lat - a.lat;
      const ps = HALF_LEN * 2 - Math.abs(ds), pl = HALF_WID * 2 - Math.abs(dl);
      if (ps <= 0 || pl <= 0) continue;
      const player = a.isPlayer || b.isPlayer;
      if (player && !this.opts.lesson && this.state === 'racing' && this.time > 5) { // hard hits rock a rival; it only goes over if hit again before it settles (not in the crush off the line)
        const p = a.isPlayer ? a : b, c = a.isPlayer ? b : a, dir = Math.sign(c.lat - p.lat) || 1, r = tr.route(p.s, p.side, this._t || (this._t = {}));
        const swipe = (p.vx * -r.tz + p.vz * r.tx) * dir, ram = p.progress < c.progress ? p.speed - c.speed : 0;
        const blow = (Math.max((swipe - 6.5) / 13, (ram - 14) / 22) * (p.boosting ? 1.25 : 1)) / ((c.cop ? 0.85 : c.spec.weight || 1));
        if (p.speed > 20 && blow > 0 && c.hitT <= 0) {
          c.hitT = 0.7; c.shaken = Math.min(1.1, c.shaken + clamp(blow, 0.3, 0.6)); c.wob = 0.9; // even a perfect hit is never enough alone
          dent(this, c, swipe > ram - 8 ? dir : 0, swipe > ram - 8 ? 0 : -1, 12 + blow * 8); dent(this, p, swipe > ram - 8 ? -dir : 0, swipe > ram - 8 ? 0.2 : 1, 8 + blow * 5);
          if (c.shaken >= 1 && this.time > this.nextTip) { this.nextTip = this.time + AGAIN; if (c.cop) { this.police.tips++; this.police.scare(); } this.tip(c, dir, Math.max(swipe, ram)); this.shove(p, 0, 0, -p.speed * 0.08, -dir * 2); p.boost = Math.min(1, p.boost + 0.25); continue; }
          this.emit('rock', { car: c, k: c.shaken });
        }
      }
      if (pl / HALF_WID < ps / HALF_LEN) {
        const sg = Math.sign(dl) || 1;
        this.shove(a, 0, -sg * pl * 0.5, 0, -sg * (b.pushing ? 5 : 3));
        this.shove(b, 0, sg * pl * 0.5, 0, sg * (a.pushing ? 5 : 3));
        if (player) this.emit('bump', { force: 4 });
      } else {
        const sg = Math.sign(ds) || 1, rear = sg > 0 ? a : b, front = sg > 0 ? b : a;
        const dv = rear.speed - front.speed;
        // A tap from behind costs the player less than it costs a rival, so contact doesn't end a pass
        this.shove(rear, -ps * 0.5, 0, dv > 0 ? -dv * (rear.isPlayer ? 0.4 : 0.65) : 0, 0);
        this.shove(front, ps * 0.5, 0, dv > 0 ? dv * (rear.isPlayer ? 0.25 : 0.45) : 0, 0);
        if (player && dv > 0.5) { if (dv > 6) { dent(this, rear, 0, 1, dv * 0.8); dent(this, front, 0, -1, dv * 0.8); } this.emit('bump', { force: dv }); }
      }
    }
  }

  shove(c, ds, dl, dv, dlv) {
    if (c.isPlayer) {
      const r = this.track.route(c.s, c.side, this._t || (this._t = {}));
      c.x += r.tx * ds - r.tz * dl; c.z += r.tz * ds + r.tx * dl;
      c.lat += dl; // s and progress catch up on the next projection
      c.vx += r.tx * dv - r.tz * dlv; c.vz += r.tz * dv + r.tx * dlv;
    } else {
      c.s = this.track.wrap(c.s + ds); c.progress += ds; c.lat += dl;
      c.speed = Math.max(0, c.speed + dv); c.latV += dlv;
    }
  }

  lapCheck(c) {
    if (c.finish != null) return;
    const lap = Math.floor(Math.max(0, c.progress) / this.track.length) + 1;
    if (lap > c.lap) {
      const t = this.time - c.lapStart;
      if (c.bestLap == null || t < c.bestLap) c.bestLap = t;
      c.lapStart = this.time;
      c.lap = lap;
      if (lap > this.laps) {
        if (c.drifting) this.endDrift(c);
        c.finish = this.time; c.lap = this.laps;
        if (c.isPlayer) { this.state = 'finished'; this.emit('finish', {}); }
      } else if (c.isPlayer) this.emit('lap', { lap, final: lap === this.laps, time: t });
    }
  }

  rank() {
    this.order = this.cars.filter((c) => !c.cop).sort((a, b) => {
      if (a.finish != null || b.finish != null) return (a.finish ?? 1e9) - (b.finish ?? 1e9);
      return b.progress - a.progress;
    });
    this.order.forEach((c, i) => { c.place = i + 1; });
  }

  // Final table. Cars still on the road get an estimated time.
  results() {
    const p = this.player, need = this.need;
    const rows = this.order.map((c) => ({
      name: c.name, car: c.spec.name, paint: c.paint, isPlayer: c.isPlayer,
      time: c.finish ?? this.time + (this.total - c.progress) / (c.spec.top * 0.72),
    }));
    rows.sort((a, b) => a.time - b.time);
    if (this.busted) { const me = rows.findIndex((r) => r.isPlayer); rows.push(...rows.splice(me, 1)); }
    const place = rows.findIndex((r) => r.isPlayer) + 1, checks = [];
    if (this.police) checks.push([need.place ? 'Don’t get caught' : 'Get away from the police', !this.busted]);
    if (need.place) checks.push([need.place === 1 ? 'Win the race' : `Finish top ${need.place}`, place <= need.place]);
    if (need.tips) checks.push([`Tip over ${need.tips} police ${need.tips > 1 ? 'cars' : 'car'}`, this.police.tips >= need.tips]);
    if (need.drift) checks.push([`${need.drift.toLocaleString('en')} drift points`, p.driftScore >= need.drift]);
    if (need.smash) checks.push([`${need.smash.toLocaleString('en')} points of damage`, p.smashed >= need.smash]);
    if (need.hits) checks.push([`${need.hits} pulse hits`, this.run.hits >= need.hits]);
    if (need.air) checks.push([`${need.air.toFixed(1)} s in the air`, (p.longest || 0) >= need.air]);
    if (need.speed) checks.push([`Reach ${Math.round(need.speed * 3.6)} km/h`, this.run.top >= need.speed]);
    if (need.knocks != null) checks.push([need.knocks ? `No more than ${need.knocks} ${need.knocks > 1 ? 'crashes' : 'crash'}` : 'No crashes', this.run.knocks <= need.knocks]);
    if (need.time) checks.push([`Under ${formatTime(need.time, 0)}`, p.finish <= need.time]);
    return { rows, place, checks, won: checks.every((c) => c[1]), time: p.finish, bestLap: p.bestLap, driftScore: p.driftScore, smashed: p.smashed, smashPay: Math.round(p.smashed * CREDITS), coins: this.pickups?.coins || 0, coinPay: this.pickups?.earned || 0, busted: this.busted, chase: !need.place && !!this.police, solo: !need.place && !this.police, longest: p.longest || 0 };
  }
}

// Simple driver used for the cool-down lap and the automated balance tests.
export function autopilot(c, track, skill) {
  const s = track.wrap(c.s + 9 + c.speed * 0.42), f = track.forkAt(s), look = track.route(s, !!f && !!c.take?.[f.k]);
  let lane = clamp(look.curv * 300, -4, 4), busy = 1e9, sharp = 0, grip = 1;
  if (c.traffic) { // among other vehicles: hold an exact line, putting right any drift, with a little grip to spare. `plain` leaves that out, for test drivers with slow reactions, who would only sway about
    const w = c.traffic.weave(c, lane, 1e9); lane = w[0]; busy = w[1];
    if (c.aim != null && !c.plain) { const off = lane - (c.lat - c.mid); c.lean = clamp((c.lean || 0) + clamp(off, -2, 2) * 0.03, -3.5, 3.5); sharp = clamp(off * 0.07, -0.3, 0.3); lane += c.lean; grip = 0.94; } else c.lean = (c.lean || 0) * 0.95;
  }
  const way = c.wall?.line(c); if (way) { lane = way[0]; grip = 0.94; if (way[1] < 70) { const off = lane - c.lat; sharp = clamp(off * 0.05, -0.25, 0.25); } } // a roadblock: make for the gap
  const dx = look.x - look.tz * lane - c.x, dz = look.z + look.tx * lane - c.z;
  const err = wrapAngle(Math.atan2(dx, dz) - sharp - c.h);
  const vmax = Math.min(busy, track.cornerSpeed(c.s, 30 * skill * grip * c.spec.handling, c.spec.brake * skill, 110, c.take));
  if (c.traffic && c.speed < 3 && c.progress > 20) c.stood = (c.stood || 0) + 1; else if (c.speed > 6) c.stood = 0; if (c.stood > 50) { if (c.stood > 130) c.stood = 0; return { steer: clamp(err * 3, -1, 1), throttle: 0, brake: 1, boost: false }; } // stuck: back up and try again
  return {
    steer: clamp(-err * 3.2, -1, 1),
    throttle: c.speed < vmax ? 1 : 0,
    brake: c.speed > vmax + 3 ? 1 : 0,
    boost: skill > 0.85 && c.boost > 0.3 && vmax > c.spec.top * 1.1 && Math.abs(err) < 0.1,
  };
}

export function formatTime(t, digits = 2) {
  if (t == null || !isFinite(t)) return '–';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(digits).padStart(digits ? 3 + digits : 2, '0')}`;
}
