// Police: they join part-way through and chase the player only. Alone, one kind comes up alongside and swings in and the other
// gets in front and slows down. Three or more work together: one in front, one each side, one behind (see `team`). One may take
// the other arm of a split to meet you where it joins, and some wait ahead at the kerb instead of coming from behind.
// They also set roadblocks (roadblock.js). Come nearly to a stop with one beside you and the Busted meter fills. Full means caught.
import { Roadblocks } from './roadblock.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const NEAR = 15;
const cost = (c, [z, x], p) => Math.abs(c.progress - p.progress - z) + Math.abs(c.lat - p.lat - x) * 1.4;

export class Police {
  // opts: { cars, from (metres driven before they join), heat 0..1 (how quick and how rough) }
  constructor(race, opts) { this.race = race; this.opts = opts; this.heat = opts.heat ?? 0.5; this.base = this.heat; this.slow = 7 + 6 * this.heat; this.eased = -99; this.hung = -9; this.think = 0; this.box = 0; this.said = -99; this.on = false; this.bust = 0; this.gap = 999; this.tips = 0; }

  // Once the race has its cars: the ones for roadblocks
  ready() { this.blocks = new Roadblocks(this.race, this, this.opts.blocks || 0); }
  anger(k) { this.heat = Math.min(1, this.base + 0.3, this.heat + k); }
  // One message at a time over the radio
  radio(kind, hold = 9) { if (this.race.time - this.said < hold) return; this.said = this.race.time; this.race.emit('radio', { kind }); }

  get cars() { return this.race.cars.filter((c) => c.cop); }

  update(dt) {
    const R = this.race, p = R.player; if (p.finish != null) return;
    if (!this.on) { if (p.progress < this.opts.from) return; this.on = true; this.cars.forEach((c, i) => { c.lead = i % 2 === 1; this.join(c, 60 + i * 26); }); R.emit('police', { n: this.cars.length }); }
    if (R.traffic && R.traffic.crashed > this.hung) { this.hung = R.traffic.crashed; for (const c of this.cars) c.rest = Math.max(c.rest || 0, 4.2 - 2.8 * this.heat); } // after a knock with a civilian they hang back for a moment, longer in the early races
    this.blocks.update(dt); if ((this.think -= dt) <= 0) { this.think = 0.35; this.team(); }
    let near = false; this.gap = 999;
    for (const c of this.cars) {
      const gap = p.progress - c.progress, d = Math.abs(gap); if (!c.flip) this.gap = Math.min(this.gap, d);
      if (d < (Math.abs(p.speed) < 3 ? NEAR + 9 : NEAR) && !c.flip && !this.apart(c)) near = true;
      // Left behind, stuck in front, or on the other arm of a split: after a moment another car takes up the chase from behind
      if (c.wait) { if (gap > -Math.max(50, p.speed * 2.3)) { c.wait = false; c.speed = 6; } else if (gap < -420) c.wait = false; c.away = 0; }
      c.away = c.wait ? 0 : gap > 130 || gap < -70 || (this.apart(c) && gap < 25 && Math.abs(p.speed) < 8) ? c.away + dt : 0; if (c.away > 4 - 2 * this.heat && !c.flip) this.join(c, 70 + 20 * c.seed);
      if (c.rest > 0) c.rest -= dt; if (c.stun > 0) c.stun -= dt;
    }
    // just after running into a civilian there is a moment to get going again
    const held = near && Math.abs(p.speed) < this.slow && !p.airT;
    this.bust = clamp(this.bust + (held ? (dt / (5.2 - 2.8 * this.heat)) * ((R.traffic && R.time - R.traffic.crashed < Math.max(4, 6 - 3 * this.heat)) || R.time - this.eased < 5 ? Math.min(0.25, 0.05 + 0.4 * this.heat) : 1) : -dt * 0.4), 0, 1);
    if (this.bust >= 1) { p.finish = R.time; R.busted = true; R.state = 'finished'; R.emit('busted', {}); }
  }

  // Who does what, thought over a few times a second. Slots are [metres ahead of the player, metres to the right]
  team() {
    const p = this.race.player, T = this.race.track, fit = this.cars.filter((c) => !c.parked && !c.flip && !c.wait && !(c.rest > 0) && !(c.stun > 0)), by = fit.filter((c) => Math.abs(p.progress - c.progress) < 55 && !this.apart(c));
    for (const c of this.cars) c.slot = null; const front = by.filter((c) => c.progress > p.progress + 3).sort((a, b) => a.progress - b.progress)[0]; for (const c of this.cars) c.first = c === front;
    if (this.box > 3) { this.box = 0; this.rest = this.race.time + 8 - 3 * this.heat; } // nobody can hold it for long: they fall back, then try again
    if (this.race.time > (this.rest || 0) && this.race.time - this.eased > 5 && by.length >= 3 && this.heat >= 0.4 && p.speed > 14 && !p.side) { // enough of them, on a wide road: box the player in, pushing from the side away from the wall first
      const out = p.lat > 0 ? -1 : 1, slots = [[9, 0], [0.5, out * 3.2], [0.5, -out * 3.2], [-8.5, 0]], free = [...by];
      for (const s of slots) { if (!free.length) break; free.sort((a, b) => cost(a, s, p) - cost(b, s, p)); free.shift().slot = s; }
      const set = by.filter((c) => c.slot && cost(c, c.slot, p) < 3.4).length; this.box = set >= 3 ? this.box + 0.35 : 0; if (set >= 3) this.radio('box', 14);
    } else this.box = 0;
    // At a split: everyone follows the player, except one who goes round to be there first
    const f = T.forks.find((f) => { const d = T.wrap(f.s0 - p.s); return d < 150 || T.forkAt(p.s) === f; }); if (!f) { this.cut = null; return; }
    if (this.cut?.f !== f) { const pick = this.heat >= 0.5 && !f.blocked && fit.length > 1 && !this.blocks.now ? fit.reduce((a, b) => (b.seed > a.seed ? b : a)) : null; this.cut = { f, c: pick }; if (pick) this.radio('cut', 12); }
    const arm = T.forkAt(p.s) === f && T.wrap(p.s - f.s0) > 40 ? p.side : p.take[f.k]; for (const c of this.cars) if (T.forkAt(c.s) !== f || T.wrap(c.s - f.s0) < 25) c.take[f.k] = c === this.cut.c && p.speed > 12 ? !arm : arm;
  }

  // On the other arm of a split. Where the arms are still one wide road, side by side is together.
  apart(c) { const p = this.race.player; return c.side !== p.side && Math.abs(c.lat - p.lat) > 15; }

  // Put a police car on the road behind the player, already moving
  join(c, back) {
    const p = this.race.player, T = this.race.track; c.away = 0; c.wait = false; c.slot = null;
    // Now and then one is already ahead, parked at the kerb with its lights on, and pulls out as the player comes by
    if (c.lead && this.heat >= 0.45 && p.speed > 25 && this.race.total - p.progress > 500 && !this.blocks?.now) { const at = T.wrap(p.s + 260), clear = !T.forks.some((f) => at > f.s0 - 70 && at < f.s1 + 20) && !this.race.ramps.some((r) => T.wrap(at - r.s0 + 50) < 110) && Math.abs(T.at(at).curv) < 0.012;
      if (clear) { c.ghost = 0; c.lat = c.seed > 0.5 ? 8.6 : -8.6; c.latV = 0; this.race.place(c, p.progress + 260); c.parked = false; c.speed = 0; c.wait = true; this.radio('ahead'); return; } } c.ghost = 0.6; c.take = [...p.take]; c.near = [...p.near]; const f = this.race.track.forkAt(p.s); if (f && Math.abs(p.speed) < 8) c.take[f.k] = p.side; // the arm the player stopped on, whichever they meant to take
    c.lat = c.seed > 0.5 ? 3 : -3; c.latV = 0; this.race.place(c, p.progress - back); c.parked = false; c.speed = Math.max(16, p.speed + 4);
  }

  // One of theirs went over: the others hang back for a while
  scare() { this.anger(0.06); for (const c of this.cars) c.rest = 7 - 3 * this.heat; }

  // What a police car wants: [speed, metres right of its road's centre]. `corner`: a racing driver's speed here.
  plan(c, corner, dt) {
    const p = this.race.player, gap = p.progress - c.progress, v = Math.max(0, p.speed), h = this.heat, ahead = c.lead ? 9 : 0; c.pushing = false; // ahead: where it wants to be, in metres past the player
    if (p.finish != null) return [Math.max(0, v - 1), clamp(p.lat - c.mid + (c.seed > 0.5 ? 3 : -3), -6, 6)];
    if (c.wait) return [0, c.lat - c.mid];
    if (c.stun > 0) return [v * 0.5, c.seed > 0.5 ? 4 : -4]; // hit by the pulse: the engine cuts out
    if (c.rest > 0) return [Math.min(corner, gap > 35 ? v + 2 : v - 6), c.seed > 0.5 ? 4 : -4];
    // At walking pace only one of them blocks the way: the rest pull wide and drop back, so there is always a side to get out of
    if (v < 20 && gap < -3 && !c.first) return [Math.max(0, v - 7), clamp(p.lat - c.mid + (c.lat - p.lat < 0 ? -5.5 : 5.5), -7.4, 7.4)];
    if (c.slot) { // in formation: hold the place, then close in once everyone is there
      const [z, x] = c.slot, off = gap + z, tight = Math.min(1, this.box / 1.4); let want = v + clamp(off * 0.55, -15, 9 + 9 * h), rel = p.lat - c.mid + x * (1 - 0.32 * tight); if (z > 5 && this.box > 0.6) want = Math.min(want, v * (0.98 - 0.07 * h));
      if (Math.abs(gap) < 5 && Math.abs(c.lat - p.lat) < 2.6 && z < 5 && z > -5) rel = p.lat - c.mid + Math.sign(c.lat - p.lat || x) * 3; else if (Math.abs(off) > 7 && gap > 2) rel = p.lat - c.mid + (x || (c.seed > 0.5 ? 1 : -1)) * (x ? 1.05 : 3.4); // go round, not through
      c.pushing = tight >= 1 && z === 0.5 && Math.abs(gap) < 4; return [Math.min(want, c.spec.top * (1.06 + 0.14 * h), corner * (1.12 + 0.12 * h) + 1), clamp(rel, -7.4, 7.4)];
    }
    const off = gap + ahead; let want = off > 0 ? v + clamp(off * 0.3 - 0.5, 0, 10 + 9 * h) : v - clamp(-off * 0.4, 0, 14);
    want = Math.min(want, c.spec.top * (1.06 + 0.14 * h), corner * (1.12 + 0.12 * h) + 1);
    let rel = p.lat - c.mid; const side = c.lat - p.lat < 0 ? -1 : 1;
    if (gap < -4.5) { if (c.lead) want = Math.min(want, v * (gap < -14 ? 0.8 : 0.94 - 0.14 * h)); else rel += side * 3; } // in front: sit in the way and slow down
    else if (gap > 14) rel += c.seed > 0.5 ? 2.6 : -2.6; // come up on both sides
    else if (c.lead) rel += side * 3.4; // slip past
    else { // alongside: hold there, then swing in
      c.swing = (c.swing ?? 1 + c.seed) - dt; if (c.swing < -0.55) c.swing = 3.4 - 1.8 * h + c.seed * 1.2;
      c.pushing = Math.abs(gap) < 6 && c.swing <= 0; if (!c.pushing) rel += side * 3;
    }
    return [want, clamp(rel, -7.4, 7.4)];
  }
}
