// Roadblocks: police cars set across the road some way ahead during a chase. There is always a way past: a gap beside them,
// or the other arm of a split. Hitting one throws the police car about, costs speed and dents, and makes them angrier.
// The cars here are not racers. They stand still until something hits them, then slide, spin and roll to a stop.
import { ROAD_HALF, WALL } from './track.js';
import { dent } from './smash.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const LEN = 2.25, WID = 0.95, EDGE = WALL - 0.3, POOL = 4, ROWS = 64; // ROWS: metres between the two rows of a chicane, enough to swing across at speed
// How they like to park, by kind of place. line: right across with a gap at one end. vee: in the middle, past on either side.
// chicane: two short rows, first one side and then the other
const STYLE = { city: ['line', 'vee'], harbour: ['line', 'chicane'], pass: ['chicane', 'line'], desert: ['vee', 'chicane', 'line'], coast: ['line', 'chicane', 'vee'] };

export class Roadblocks {
  constructor(race, police, n) {
    this.race = race; this.police = police; this.left = n; this.now = null; this.wait = 9; this.count = 0;
    this.cars = Array.from({ length: n ? POOL : 0 }, (_, i) => { const c = race.makeCar('brute', '#10141d', 'Police', 20 + i, 1); return Object.assign(c, { cop: true, parked: true, still: true, idx: null, spin: 0, rv: 0, flip: null }); });
  }

  update(dt) {
    const p = this.race.player;
    if (this.now) {
      const past = p.progress - this.now.end; if (past > 90 || past < -520 || p.finish != null && past > 40) this.clear(); else { for (const c of this.cars) if (!c.parked) this.move(c, dt); this.touch(); }
    } else if (this.left > 0 && this.police.on && p.finish == null && this.race.state === 'racing' && p.speed > 22) {
      // Sooner when the player is getting away or has been knocking police cars over
      this.wait -= dt * (1 + 0.8 * this.police.heat + (this.police.gap > 45 ? 0.7 : 0)); if (this.wait <= 0) { if (this.set()) { this.left--; this.count++; this.wait = 17; } else this.wait = 0.4; }
    }
  }

  clear() { this.now = null; if (this.race.traffic) this.race.traffic.block = null; for (const c of this.cars) c.parked = true; }

  // Look for a good place: far enough ahead to be seen, straight enough, clear of jumps and the finish line
  set() {
    const R = this.race, T = R.track, p = R.player, heat = this.police.heat, near = clamp(p.speed * 5, 210, 330), styles = STYLE[R.opts.track.theme.kind] || STYLE.city, fits = (x) => x !== 'chicane' || best.long;
    if (R.total - p.progress < near + 220 || p.side) return false; let best = null;
    // With an open split coming up it is worth waiting for: shut the main road there and leave the other way open
    const soon = T.forks.find((f) => { const d = T.wrap(f.s0 - p.s); return !f.blocked && d > 172 && d < 620; }); if (soon && T.wrap(soon.s0 - p.s) > near - 60) return false;
    for (let d = near; d < near + 130; d += 10) {
      const s = T.wrap(p.s + d); if (R.ramps.some((r) => { const k = T.wrap(s - r.s0 + 60); return k < 150; })) continue; if (T.wrap(s + 30) < 60) continue;
      const f = T.forks.find((f) => s > f.s0 - 45 && s < f.s1 + 30), across = f && f.off(s) > 21 && !f.blocked && !p.near[f.k]; if (f && !across) continue; if (!across && T.forks.some((q) => !q.blocked && T.wrap(s - q.s1) < 120)) continue; // not straight after a side route comes back
      let bend = 0, wide = 0; for (let k = 20; k <= ROWS + 10; k += 13) wide = Math.max(wide, Math.abs(T.at(T.wrap(s + k)).curv)); if (!across && wide > 0.0115) continue; if (R.ramps.some((q) => T.wrap(q.s0 - s) < ROWS + 20) || T.forks.some((q) => T.wrap(q.s0 - s) < ROWS + 30)) wide = 1; for (let k = -110; k <= 20; k += 13) bend = Math.max(bend, Math.abs(T.at(T.wrap(s + k)).curv)); if (bend > (across ? 0.045 : 0.0125)) continue;
      const score = bend * (across ? 0 : 60) + (across ? -1.5 : 0) + (d - near) / 300; if (!best || score < best.score) best = { score, d, s, long: wide < 0.014, f: across ? f : null };
    }
    if (!best) return false;
    const pick = styles.filter(fits);
    // On a bend the gap is on the outside, where a fast car ends up anyway
    const r = R.rand.bind(R), turn = T.at(best.s).curv, sg = Math.abs(turn) > 0.0055 ? -Math.sign(turn) : r() < 0.5 ? -1 : 1, gap = best.f ? 3.9 : 5.8 - 1.5 * heat, style = best.f ? 'line' : pick[Math.floor(r() * pick.length)], rows = [], full = EDGE * 2;
    if (style === 'line') { const n = heat > 0.72 ? 4 : 3, room = full - gap; rows.push({ s: best.s, gap: sg * (EDGE - gap / 2), cars: Array.from({ length: n }, (_, i) => [-sg * (EDGE - (room * (i + 0.5)) / n), Math.PI / 2 + (r() - 0.5) * (n > 3 ? 0.9 : 0.35)]) }); } else if (style === 'vee') rows.push({ s: best.s, gap: null, cars: [[-3.6, Math.PI / 2 - 0.5], [0, Math.PI / 2], [3.6, Math.PI / 2 + 0.5]] }); else [sg, -sg].forEach((k, i) => rows.push({ s: T.wrap(best.s + i * ROWS), gap: k * 5.2, cars: [[-k * 8.0, Math.PI / 2 + 0.2], [-k * 3.3, Math.PI / 2 - 0.25]] }));
    let i = 0; for (const row of rows) for (const [lat, turn] of row.cars) {
      const c = this.cars[i++]; if (!c) break; const a = T.route(row.s, false, c._r || (c._r = {})); Object.assign(c, { parked: false, still: true, hitT: 0, s: row.s, lat, side: false, mid: 0, x: a.x - a.tz * lat, z: a.z + a.tx * lat, y: a.y, h: a.h + turn * (r() < 0.5 ? 1 : -1), grade: 0, vx: 0, vz: 0, spin: 0, roll: 0, rv: 0, air: 0, vy: 0, speed: 0, braking: true, idx: null, dmg: { zones: [0, 0, 0, 0, 0, 0], glass: [0, 0, 0, 0], ver: (c.dmg?.ver || 0) + 1 } });
    }
    this.now = { rows, style, turn, fork: best.f, side: sg, s: best.s, at: p.progress + best.d, end: p.progress + best.d + (rows.length - 1) * ROWS, hit: 0 };
    if (R.traffic) R.traffic.block = { s: best.s, gap: rows[0].gap }; R.emit('roadblock', { style, side: sg, fork: best.f, d: best.d }); return true;
  }

  // Where to go for a driver who has seen it: [metres right of the road's centre, metres to it], or null
  line(c) {
    if (!this.now || c.side || (this.now.fork && c.take?.[this.now.fork.k])) return null; const T = this.race.track, L = T.length;
    for (const row of this.now.rows) { let d = T.wrap(row.s - c.s); if (d > L / 2) d -= L; if (d < -3 || d > 150) continue; return [row.gap ?? (Math.abs(this.now.turn) > 0.004 ? -Math.sign(this.now.turn) : c.lat < 0 ? -1 : 1) * 8, d]; } return null;
  }

  // Slide, spin and roll until the tyres stop it
  move(c, dt) {
    if (c.still) return; const T = this.race.track, v = Math.hypot(c.vx, c.vz), up = c.air > 0 || c.vy > 0;
    if (up) { c.vy -= 13 * dt; c.air = Math.max(0, c.air + c.vy * dt); if (!c.air) { if (c.vy < -3.5) { c.vy *= -0.28; this.race.emit('thud', { car: c, force: 9 }); } else c.vy = 0; } }
    const rest = Math.round(c.roll / Math.PI) * Math.PI; if (up || Math.abs(c.rv) > 1.5) { c.roll += c.rv * dt; if (!up) c.rv *= Math.exp(-3.2 * dt); } else { c.roll += (rest - c.roll) * Math.min(1, dt * 7); c.rv = 0; }
    const drag = (up ? 0.5 : Math.cos(c.roll) < 0 ? 7 : 11) * dt, k = v > drag ? (v - drag) / v : 0; c.vx *= k; c.vz *= k; c.spin *= Math.exp(-(up ? 0.3 : 1.7) * dt); c.h += c.spin * dt; c.x += c.vx * dt; c.z += c.vz * dt;
    const q = T.project(c.x, c.z, c.idx ?? null); c.idx = q.idx ?? c.idx; if (q.lat != null) { c.lat = q.lat; if (q.s != null) c.s = q.s; }
    const a = T.route(c.s, false, c._r || (c._r = {})), over = Math.abs(c.lat) - (WALL - 1.1); if (over > 0 && !T.forkAt(c.s)) { const sg = Math.sign(c.lat), nx = -a.tz * sg, nz = a.tx * sg, out = c.vx * nx + c.vz * nz; c.x -= nx * over; c.z -= nz * over; if (out > 0) { c.vx -= nx * out * 1.35; c.vz -= nz * out * 1.35; c.spin *= -0.6; if (out > 5) this.race.emit('thud', { car: c, force: out }); } }
    c.y = a.y; c.speed = 0; if (!k && !up && Math.abs(c.spin) < 0.05 && Math.abs(c.roll - rest) < 0.02) { c.still = true; c.roll = rest; }
    for (const o of this.cars) if (o !== c && !o.parked) { const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz) || 1; if (d < 2.9) { const push = 2.9 - d, nx = dx / d, nz = dz / d, rel = Math.max(0, (c.vx - o.vx) * nx + (c.vz - o.vz) * nz); o.x += nx * push; o.z += nz * push; if (rel > 1.5) { o.vx += nx * rel * 0.55; o.vz += nz * rel * 0.55; c.vx -= nx * rel * 0.55; c.vz -= nz * rel * 0.55; o.spin += (Math.sin(o.h) * nz - Math.cos(o.h) * nx) * rel * 0.1; o.still = false; dent(this.race, o, 1, 0, rel); } } }
  }

  // The player against each car: three round points down the car's length against the police car's box
  touch() {
    const R = this.race, p = R.player; if (p.hop > 1.3 || p.side) return; const sn = Math.sin(p.h), cs = Math.cos(p.h);
    for (const c of this.cars) {
      if (c.parked || c.air > 1.1) continue; const dx0 = p.x - c.x, dz0 = p.z - c.z; if (dx0 * dx0 + dz0 * dz0 > 26) continue; const s = Math.sin(c.h), o = Math.cos(c.h); let deep = 0, hit = null;
      for (const f of [1.35, 0, -1.35]) { const x = dx0 + sn * f, z = dz0 + cs * f, along = x * s + z * o, wide = x * o - z * s, ax = clamp(along, -LEN, LEN), wx = clamp(wide, -WID, WID); let ex = along - ax, ey = wide - wx, d = Math.hypot(ex, ey); if (!d) { ey = Math.sign(wide) || 1; d = 1e-3 - (WID - Math.abs(wide)); } else { ex /= d; ey /= d; } if (0.95 - d > deep) { deep = 0.95 - d; hit = { f, along: ax, nx: ex * s + ey * o, nz: ex * o - ey * s }; } }
      if (!hit) continue; const { nx, nz } = hit, vin = -((p.vx - c.vx) * nx + (p.vz - c.vz) * nz); // n points from the police car to the player
      p.x += nx * deep * 0.5; p.z += nz * deep * 0.5; c.x -= nx * deep * 0.5; c.z -= nz * deep * 0.5; c.still = false; if (vin <= 0) continue;
      const k = clamp(vin / 45, 0, 1), end = clamp(hit.along / LEN, -1, 1), heavy = Math.sqrt(p.spec.weight || 1), lose = (0.5 - 0.24 * Math.abs(end)) / heavy, fresh = !(c.hitT > R.time - 0.6); c.hitT = R.time;
      c.vx -= nx * vin * 0.78 - p.vx * 0.08; c.vz -= nz * vin * 0.78 - p.vz * 0.08; c.spin += end * vin * 0.13 * (nx * o - nz * s > 0 ? -1 : 1); p.vx += nx * vin * lose; p.vz += nz * vin * lose; p.vx -= -nz * end * vin * 0.08; p.vz -= nx * end * vin * 0.08;
      if (R.pickups?.on?.shield > 0) { p.vx -= nx * vin * lose * 0.6; p.vz -= nz * vin * lose * 0.6; }
      if (!fresh || vin < 5) continue; const side = (dx0 * cs - dz0 * sn) > 0 ? 1 : -1, square = Math.abs(nx * sn + nz * cs); // side: which way the police car is from the player, + is right
      if (vin > 17) { c.vy = 1.6 + k * 3.6; c.rv = (nx * o - nz * s > 0 ? 1 : -1) * (vin > 30 ? 3.6 + k * 2.6 : 0.8); if (vin > 30) { c.dmg.ver++; this.police.tips++; } }
      dent(R, c, Math.sign(nx * o - nz * s) || 1, end, vin * 1.1); dent(R, p, square > 0.6 ? side * 0.3 : side, square > 0.6 ? 1 : 0.2, vin * 0.75); this.now.hit++; this.police.anger(0.05 + 0.05 * k); this.police.eased = R.time;
      R.emit('ram', { car: p, hit: c, force: vin, k, side, square, end, first: this.now.hit === 1 });
    }
  }
}
