// The pulse: a short burst fired ahead from the car's nose. It breaks marked things from a distance, knocks a gap in a
// roadblock and makes a police car drop back for a few seconds. It never touches race rivals: those you have to outdrive.
// Three shots, which come back one at a time. Sliding brings them back sooner.
import { breakThing, KINDS } from './smash.js';
import { wrapAngle } from './track.js';
export const PULSE = { shots: 3, back: 6.5, reach: 135, cone: 0.3, speed: 190, gap: 0.35 };

export class Pulse {
  constructor(race) { this.race = race; this.charge = PULSE.shots; this.wait = 0; this.lock = null; this.held = null; this.shots = []; this.n = 0; this.list = []; }

  // Everything ahead that can be hit, best first: in line with the nose and close
  aim() {
    const R = this.race, T = R.track, p = R.player, out = []; if (p.finish != null || R.state !== 'racing') return (this.list = out);
    const see = (type, ref, x, z, y, bonus) => { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), a = wrapAngle(Math.atan2(dx, dz) - p.h); if (d < 7 || d > PULSE.reach || Math.abs(a) > PULSE.cone + 1.6 / d) return; out.push({ type, ref, x, y, z, d, score: Math.abs(a) * 210 + d * 0.55 - bonus }); };
    for (const t of R.things) { if (t.broken || t.claimed) continue; const ahead = T.wrap(t.s - p.s); if (ahead > PULSE.reach + 20) continue; const m = T.at(t.s, this._m || (this._m = {})); see('thing', t, m.x - m.tz * t.lat, m.z + m.tx * t.lat, m.y + 1, KINDS[t.kind].pts * 0.03 + (t.wanted ? 40 : 0)); }
    for (const c of R.cars) if (c.cop && !c.parked && !c.flip && !(c.stun > 0)) see('cop', c, c.x, c.z, c.y + 0.7, 30);
    const f = T.forkAt(p.s); if (f && f.blocked && !f.smashed && (f.blocked === 'side') === p.side && f.mid > p.s) { const m = T.route(f.mid, p.side, this._f || (this._f = {})); see('block', f, m.x, m.z, m.y + 0.7, 60); }
    return (this.list = out.sort((a, b) => a.score - b.score));
  }

  next() { const L = this.aim(); if (L.length < 2) return; const i = L.findIndex((t) => t.ref === this.lock?.ref); this.held = L[(i + 1) % L.length].ref; this.holdT = 3; }

  fire() {
    const R = this.race, p = R.player; if (p.finish != null || R.state !== 'racing' || this.wait > 0) return false;
    if (this.charge < 1) { R.emit('dry', {}); this.wait = 0.4; return false; }
    this.charge -= 1; this.wait = PULSE.gap; const t = this.lock, s = Math.sin(p.h), c = Math.cos(p.h), v = PULSE.speed + Math.max(0, p.speed), shot = { id: ++this.n, x: p.x + s * 2.2, y: p.y + 0.65, z: p.z + c * 2.2, vx: s * v, vy: 0, vz: c * v, v, t: 0, target: t && { ...t } };
    if (t?.type === 'thing') t.ref.claimed = true; this.shots.push(shot); R.emit('fire', { shot, locked: !!t }); return true;
  }

  update(dt) {
    const R = this.race, p = R.player; this.wait = Math.max(0, this.wait - dt); if (this.charge < PULSE.shots) this.charge = Math.min(PULSE.shots, this.charge + (dt / PULSE.back) * (p.drifting ? 2.2 : 1));
    const L = this.aim(), was = this.lock?.ref; if (this.held && ((this.holdT -= dt) < 0 || !L.some((t) => t.ref === this.held))) this.held = null;
    // Stay on a target once chosen, unless something is clearly better
    const keep = L.find((t) => t.ref === (this.held || was)); this.lock = keep && (this.held || keep.score < (L[0].score + 14)) ? keep : L[0] || null; if (this.lock && this.lock.ref !== was) R.emit('lock', { target: this.lock });
    for (const s of this.shots) {
      s.t += dt; const g = s.target; if (g) { if (g.type === 'cop') { g.x = g.ref.x; g.y = g.ref.y + 0.7; g.z = g.ref.z; } const dx = g.x - s.x, dy = g.y - s.y, dz = g.z - s.z, d = Math.hypot(dx, dy, dz) || 1; if (d < s.v * dt + 1.2) { s.dead = true; s.x = g.x; s.y = g.y; s.z = g.z; this.land(s); continue; } s.vx = (dx / d) * s.v; s.vy = (dy / d) * s.v; s.vz = (dz / d) * s.v; }
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; if (s.t > 0.85) { s.dead = true; if (g?.type === 'thing') g.ref.claimed = false; R.emit('fizzle', { shot: s }); }
    }
    this.shots = this.shots.filter((s) => !s.dead);
  }

  land(shot) {
    const R = this.race, p = R.player, { type, ref } = shot.target; R.emit('zap', { shot, kind: type, x: shot.x, y: shot.y, z: shot.z, ref });
    if (type === 'thing') { ref.claimed = false; if (!ref.broken) breakThing(R, p, ref, 26, true); }
    else if (type === 'cop') { if (!ref.flip) { ref.stun = 3; ref.rest = Math.max(ref.rest || 0, 5); ref.speed *= 0.72; ref.wob = 0.9; } }
    else if (!ref.smashed) { ref.smashed = true; R.emit('smash', { f: ref, car: p, force: 30, pulse: true }); }
  }
}
