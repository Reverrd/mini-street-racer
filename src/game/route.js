// Where to go next: the coming bend, road split or finish, for the arrows over the road and the turn call on screen.
// Pure sums, worked out once for each road and then looked up. Knows which arm of a split the player should take.
const BEND = 0.008, LEAST = 0.35; // a bend starts where the road turns tighter than 125 m, and counts once it turns 20 degrees

// Every bend worth calling, in order: { s0, s1, dir: 1 right or -1 left, angle, tight: smallest radius, hard: 0 easy, 1 bend, 2 sharp }
export function bends(track, fork) {
  const P = fork ? fork.pts : track.samples, from = fork ? fork.s0 : 0, n = P.length, out = []; let b = null;
  const end = () => { if (b && b.angle >= LEAST) out.push({ ...b, hard: b.angle > 1.15 || b.tight < 46 ? 2 : b.angle > 0.62 || b.tight < 72 ? 1 : 0 }); b = null; };
  for (let i = 0; i < n; i++) { const c = P[i].curv, dir = Math.sign(c); if (Math.abs(c) < BEND) { end(); continue; } if (b && b.dir !== dir) end(); b ||= { s0: from + i * track.step, dir, angle: 0, tight: 999 }; b.s1 = from + (i + 1) * track.step; b.angle += Math.abs(c) * track.step; b.tight = Math.min(b.tight, 1 / Math.abs(c)); } end();
  return out;
}

export class Route {
  constructor(race) { this.race = race; const T = race.track; this.main = bends(T); this.arms = T.forks.map((f) => bends(T, f)); this.at = {}; }

  // { kind: 'bend' | 'split' | 'finish' | 'ahead', dir, dist (metres), hard, s (where the arrow stands), side (which road), fast: too quick for it, now: already in it }
  next(reach = 330) {
    const R = this.race, T = R.track, p = R.player, o = this.at, on = p.side ? T.forkAt(p.s) : null, v = Math.abs(p.speed); let best = null;
    const see = (kind, dir, s0, s1, extra) => { let d = T.wrap(s0 - p.s); const len = s1 - s0, into = T.wrap(p.s - s0); if (into < len) { if (into > len * 0.55) return; d = 0; } if (d < reach && (!best || d < best.dist)) best = { kind, dir, dist: d, s: s0, s1, now: d === 0, hard: 0, tight: 999, side: false, ...extra }; };
    const arm = (s) => { const f = T.forkAt(T.wrap(s)); return f ? (f === on || (!on && T.wrap(p.s - f.s0) < f.s1 - f.s0) ? p.side : f.blocked ? f.blocked === 'main' : false) && f : null; };
    for (const b of this.main) if (!arm((b.s0 + b.s1) / 2)) see('bend', b.dir, b.s0, b.s1, b);
    T.forks.forEach((f, k) => { const side = arm(f.mid); if (side) for (const b of this.arms[k]) see('bend', b.dir, b.s0, b.s1, { ...b, side: true }); if (f.blocked && !f.smashed && !R.opts.lesson && T.wrap(f.s0 - p.s) < reach) { const s = f.s0 + 26, dir = (f.blocked === 'main') === (f.side > 0) ? 1 : -1; see('split', dir, s, s + 34, { side: false, open: f.blocked === 'main', f }); } });
    const left = R.total - p.progress; if (left < reach && (!best || left < best.dist)) best = { kind: 'finish', dir: 0, dist: Math.max(0, left), s: 0, s1: 0, now: false, hard: 0, tight: 999, side: false };
    best ||= { kind: 'ahead', dir: 0, dist: reach, s: T.wrap(p.s + 90), s1: 0, now: false, hard: 0, tight: 999, side: !!on };
    best.fast = best.kind === 'bend' && v > 24 && v > Math.sqrt(30 * p.spec.handling * best.tight + 2 * p.spec.brake * 0.55 * Math.max(0, best.dist - v * 0.35)) * 1.04;
    return Object.assign(o, best);
  }
}
