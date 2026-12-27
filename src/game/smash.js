// Things beside the road that break when a car drives through them, and the dents cars collect. Draws nothing.
import { WALL } from './track.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// half: half its width. slow: share of your speed it costs. high: a car flying higher than this misses it
export const KINDS = {
  billboard: { name: 'Billboard', pts: 500, half: 1.7, slow: 0.05, high: 3 },
  station: { name: 'Fuel stop', pts: 1000, half: 1.6, slow: 0.1, high: 3.6 },
  shelter: { name: 'Bus shelter', pts: 400, half: 1.4, slow: 0.07, high: 2.4 },
  sign: { name: 'Sign', pts: 100, half: 0.45, slow: 0.01, high: 2 },
  drums: { name: 'Drums', pts: 50, half: 0.95, slow: 0.02, high: 1 },
  crates: { name: 'Crates', pts: 80, half: 1.1, slow: 0.02, high: 1.7 },
  barrier: { name: 'Barrier', pts: 120, half: 1.5, slow: 0.05, high: 1.1 },
  fence: { name: 'Fence', pts: 60, half: 1.7, slow: 0.02, high: 1.3 },
};
const BETWEEN = ['crates', 'fence', 'barrier', 'crates', 'barrier', 'fence']; // smaller things fill the longer gaps
const ROUND = ['sign', 'billboard', 'drums', 'sign', 'station', 'drums', 'billboard', 'sign', 'shelter', 'drums'];
export const CREDITS = 0.1; // credits earned for each point
const BLAST = 55; // metres behind a wrecked fuel stop in which police are caught by it

// The same places every time, so they can be learned. All stand on the edge of the road, clear of the racing line, the start, ramps and splits.
export function smashablesFor(track, def, ramps) {
  const out = [], city = def.theme.kind === 'city'; let k = 0, r = [...def.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0;
  const rand = () => { r = (Math.imul(r, 1664525) + 1013904223) >>> 0; return r / 4294967296; };
  for (let s = 185; s < track.length - 70; s += 46 + rand() * 22) {
    if (track.forks.some((f) => s > f.s0 - 45 && s < f.s1 + 25) || ramps.some((p) => s > p.s0 - 22 && s < p.s1 + 12)) continue;
    let kind = ROUND[k++ % ROUND.length]; if (kind === 'shelter' && !city) kind = 'billboard'; const K = KINDS[kind], side = rand() < 0.5 ? -1 : 1;
    out.push({ k: out.length, kind, s, lat: side * (WALL - 0.15 - K.half), broken: false, ver: 0, look: Math.floor(rand() * 4) });
  }
  out.slice(0, -1).forEach((a, i) => {
    const b = out[i + 1], s = (a.s + b.s) / 2; if (b.s - a.s < 48 || track.forks.some((f) => s > f.s0 - 45 && s < f.s1 + 25) || ramps.some((p) => s > p.s0 - 22 && s < p.s1 + 12)) return;
    const kind = BETWEEN[i % BETWEEN.length], side = rand() < 0.5 ? -1 : 1; out.push({ k: out.length, kind, s, lat: side * (WALL - 0.15 - KINDS[kind].half), broken: false, ver: 0, look: Math.floor(rand() * 4) });
  });
  return out;
}

// One thing breaks: driven through, or hit by the pulse (which pays less, because it is easier)
export const PULSE_PAY = 0.6;
export function breakThing(race, c, p, force, pulse) {
  const K = KINDS[p.kind], paid = c.isPlayer && c.finish == null, pts = paid ? Math.round((K.pts * (pulse ? PULSE_PAY : 1)) / 10) * 10 : 0;
  p.broken = true; race.emit('break', { p, car: c, force, pts, name: K.name, pulse: !!pulse }); if (!paid) return;
  c.smashed = (c.smashed || 0) + pts; c.boost = Math.min(1, c.boost + pts / 5000);
  if (p.kind === 'station') for (const o of race.cars) if (o.cop && !o.parked && !o.flip && !o.side) { let d = o.s - p.s; const L = race.track.length; if (d > L / 2) d -= L; else if (d < -L / 2) d += L; if (pulse ? Math.abs(d) < 26 : c.progress - o.progress > 1 && c.progress - o.progress < BLAST) race.tip(o, Math.sign(o.lat - p.lat) || 1, 9, true); }
}

// Breaks whatever this car is driving through. The player's are put back once they are well past, for the next lap.
export function smashInto(race, c) {
  const T = race.track, v = Math.abs(c.speed);
  for (const p of race.things) {
    let d = c.s - p.s; if (d > T.length / 2) d -= T.length; else if (d < -T.length / 2) d += T.length;
    if (p.broken) { if (c.isPlayer && d > 260 && d < 500) { p.broken = false; p.ver++; } continue; }
    const K = KINDS[p.kind], x = c.lat - p.lat; if (Math.abs(d) > 2.5 || Math.abs(x) > K.half + 0.75 || c.side || c.hop > K.high || v < 2) continue;
    breakThing(race, c, p, v); if (!c.isPlayer) continue;
    c.vx *= 1 - K.slow; c.vz *= 1 - K.slow; if (K.pts >= 400) dent(race, c, clamp(x, -1, 1), 1, 8);
  }
}

// Damage is looks only: the car drives as well as ever.
// zones: how crushed each part is, 0 to 1: front left, front right, rear left, rear right, left side, right side.
// glass: windscreen, rear window, left, right. 0 whole, 0.5 cracked, 1 gone.
export const fresh = () => ({ zones: [0, 0, 0, 0, 0, 0], glass: [0, 0, 0, 0], ver: 0 });

// x: 1 left to -1 right, z: 1 front to -1 back, seen from the driver's seat. force: speed of the knock in m/s
export function dent(race, c, x, z, force) {
  const k = clamp((force - 4) * 0.026, 0, 0.42), D = c.dmg, Z = D.zones; if (!k || race.safe?.(c)) return;
  const add = (i, n) => { Z[i] = Math.min(1, Z[i] + k * n); }, L = 0.5 + x / 2;
  if (z > 0.4) { add(0, L); add(1, 1 - L); } if (z < -0.4) { add(2, L); add(3, 1 - L); }
  if (Math.abs(x) > 0.5) add(x > 0 ? 4 : 5, Math.abs(z) > 0.4 ? 0.6 : 1);
  panes(race, c, [(Z[0] + Z[1]) / 2 + force * 0.004, (Z[2] + Z[3]) / 2 + force * 0.004, Z[4], Z[5]]);
}
export function wreck(race, c) { const Z = c.dmg.zones; for (let i = 0; i < 6; i++) Z[i] = Math.min(1, Z[i] + 0.35 + 0.25 * ((c.seed * 7 + i * 0.37) % 1)); panes(race, c, [1, 1, 1, 1]); }
function panes(race, c, hurt) {
  const G = c.dmg.glass; c.dmg.ver++; hurt.forEach((h, i) => { const to = h > 0.62 ? 1 : h > 0.3 ? 0.5 : 0; if (to > G[i]) { G[i] = to; race.emit('glass', { car: c, pane: i, gone: to === 1 }); } });
}
// How battered a car is, 0 to 1
export const damage = (c) => Math.min(1, c.dmg.zones.reduce((a, z) => a + z, 0) / 6 * 0.8 + c.dmg.glass.reduce((a, g) => a + g, 0) / 4 * 0.2);
