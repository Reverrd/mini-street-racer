// Police: they join part-way through and chase the player only. One kind comes up alongside and swings in,
// the other gets in front and slows down. Come nearly to a stop with one beside you and the Busted meter
// fills. Full means caught.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const NEAR = 15;

export class Police {
  // opts: { cars, from (metres driven before they join), heat 0..1 (how quick and how rough) }
  constructor(race, opts) { this.race = race; this.opts = opts; this.heat = opts.heat ?? 0.5; this.slow = 10 + 3 * this.heat; this.on = false; this.bust = 0; this.gap = 999; this.tips = 0; }

  get cars() { return this.race.cars.filter((c) => c.cop); }

  update(dt) {
    const R = this.race, p = R.player; if (p.finish != null) return;
    if (!this.on) { if (p.progress < this.opts.from) return; this.on = true; this.cars.forEach((c, i) => { c.lead = i % 2 === 1; this.join(c, 60 + i * 26); }); R.emit('police', { n: this.cars.length }); }
    let near = false; this.gap = 999;
    for (const c of this.cars) {
      const gap = p.progress - c.progress, d = Math.abs(gap); if (!c.flip) this.gap = Math.min(this.gap, d);
      if (d < (Math.abs(p.speed) < 3 ? NEAR + 9 : NEAR) && !c.flip && !this.apart(c)) near = true;
      // Left behind, stuck in front, or on the other arm of a split: after a moment another car takes up the chase from behind
      c.away = gap > 130 || gap < -70 || (this.apart(c) && gap < 25 && Math.abs(p.speed) < 8) ? c.away + dt : 0; if (c.away > 4 - 2 * this.heat && !c.flip) this.join(c, 70 + 20 * c.seed);
      if (c.rest > 0) c.rest -= dt; if (c.stun > 0) c.stun -= dt;
    }
    const held = near && Math.abs(p.speed) < this.slow && !p.airT;
    this.bust = clamp(this.bust + (held ? dt / (3.6 - 1.2 * this.heat) : -dt * 0.4), 0, 1);
    if (this.bust >= 1) { p.finish = R.time; R.busted = true; R.state = 'finished'; R.emit('busted', {}); }
  }

  // On the other arm of a split. Where the arms are still one wide road, side by side is together.
  apart(c) { const p = this.race.player; return c.side !== p.side && Math.abs(c.lat - p.lat) > 15; }

  // Put a police car on the road behind the player, already moving
  join(c, back) {
    const p = this.race.player; c.away = 0; c.ghost = 0.6; c.take = [...p.take]; c.near = [...p.near]; const f = this.race.track.forkAt(p.s); if (f && Math.abs(p.speed) < 8) c.take[f.k] = p.side; // the arm the player stopped on, whichever they meant to take
    c.lat = c.seed > 0.5 ? 3 : -3; c.latV = 0; this.race.place(c, p.progress - back); c.parked = false; c.speed = Math.max(16, p.speed + 4);
  }

  // One of theirs went over: the others hang back for a while
  scare() { for (const c of this.cars) c.rest = 7 - 3 * this.heat; }

  // What a police car wants: [speed, metres right of its road's centre]. `corner`: a racing driver's speed here.
  plan(c, corner, dt) {
    const p = this.race.player, gap = p.progress - c.progress, v = Math.max(0, p.speed), h = this.heat, ahead = c.lead ? 9 : 0; c.pushing = false; // ahead: where it wants to be, in metres past the player
    if (p.finish != null) return [Math.max(0, v - 1), clamp(p.lat - c.mid + (c.seed > 0.5 ? 3 : -3), -6, 6)];
    if (c.stun > 0) return [v * 0.5, c.seed > 0.5 ? 4 : -4]; // hit by the pulse: the engine cuts out
    if (c.rest > 0) return [Math.min(corner, gap > 35 ? v + 2 : v - 6), c.seed > 0.5 ? 4 : -4];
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
