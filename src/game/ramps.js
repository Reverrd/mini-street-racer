// Ramps: a wedge on one side of the road, so taking it is a choice. Cars that drive up it fly.
// A track lists `ramps: [{ at, lat }]`: how far round the lap (0 to 1), and metres right of the centre line.
export const RAMP = { len: 16, high: 2, half: 3.1 };
const GRAVITY = 16, CURVE = 1.6, KICK = 8.5; // curve: how the slope steepens. kick: fastest it can throw a car upward

export const rampsFor = (track, def) => (def.ramps || []).map((r, k) => { const s0 = Math.round((r.at * track.length) / track.step) * track.step; return { k, s0, s1: s0 + RAMP.len, lat: r.lat }; });
export const rampHeight = (t) => RAMP.high * t ** CURVE;

// Seconds from leaving the end of a ramp to touching the road again
export const flightTime = (c) => (c.vy + Math.sqrt(c.vy * c.vy + 2 * GRAVITY * Math.max(0, c.hop))) / GRAVITY;

// Moves a car up a ramp, through the air and back down. ds: metres moved this step. Returns 'hit' if it ran into the side or the back.
export function fly(c, ramps, ds, dt, emit) {
  let r = null; if (!c.side) for (const q of ramps) if (c.s >= q.s0 && c.s < q.s1 && Math.abs(c.lat - q.lat) < RAMP.half) r = q;
  const v = Math.abs(c.speed), t = r ? (c.s - r.s0) / RAMP.len : 0, ground = r ? rampHeight(t) : 0;
  if (r && c.hop < ground - 0.55) { c.hit = r; return 'hit'; }
  if (!c.airT) {
    if (r) { c.hop = ground; c.rise = (CURVE * RAMP.high * t ** (CURVE - 1)) / RAMP.len; c.tilt = c.rise; return null; }
    if (c.hop < 0.25) { c.hop = 0; c.tilt *= Math.exp(-14 * dt); return null; }
    c.vy = ds > 0 ? Math.min(KICK, v * c.rise) : 0; c.airT = dt; if (c.vy > 3) emit('launch', { car: c }); // off the end
  }
  c.airT += dt; c.vy -= GRAVITY * dt; c.hop += c.vy * dt; c.tilt += ((c.vy / Math.max(18, v)) * 0.7 - c.tilt) * Math.min(1, 5 * dt);
  if (c.hop <= ground) { const air = c.airT, force = -c.vy; c.hop = ground; c.vy = 0; c.airT = 0; emit('land', { car: c, air, force }); }
  return null;
}
