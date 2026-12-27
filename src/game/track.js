// Track geometry: pure maths, no rendering, so it also runs in the headless tests.
// Convention: heading h points along (sin h, cos h) in (x, z). "lat" is metres right of centre.
// curv > 0 bends right.
export const ROAD_HALF = 8;
export const WALL = 10.6;
// What a branch can be made of. rough: 0 = as good as the main road, 1 = barely a track. half: half its width in metres.
export const GROUND = {
  road: { rough: 0, half: 8 }, alley: { rough: 0, half: 4.6 }, works: { rough: 0.55, half: 5.4 }, gravel: { rough: 0.6, half: 5.6 }, dirt: { rough: 0.85, half: 5.2 }, forest: { rough: 0.9, half: 5 }, sand: { rough: 1, half: 6 },
};
export const ISLAND = WALL + 0.7; // half the distance between two roads once a wall fits on both
const STEP = 4;
const soft = (t) => t * t * t * (t * (t * 6 - 15) + 10);

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * p1 - p0 - 3 * p2 + p3) * t3);
}

function resample(pts, step) {
  const n = pts.length, cum = [0];
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const len = cum[n], count = Math.round(len / step), out = [];
  let j = 0;
  for (let i = 0; i < count; i++) {
    const d = (i / count) * len;
    while (cum[j + 1] < d) j++;
    const f = (d - cum[j]) / (cum[j + 1] - cum[j]), a = pts[j], b = pts[(j + 1) % n];
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  return { out, len };
}

export class Track {
  constructor(def) {
    this.def = def;
    const src = def.points.map(([x, z]) => [x * def.scale, z * def.scale]);
    let pts = [];
    const m = src.length;
    for (let i = 0; i < m; i++) {
      const g = (k) => src[(i + k + m) % m];
      for (let j = 0; j < 24; j++) {
        const t = j / 24;
        pts.push([0, 1].map((a) => catmull(g(-1)[a], g(0)[a], g(1)[a], g(2)[a], t)));
      }
    }
    pts = resample(pts, STEP).out;
    // Relax the line so that no corner is tighter than the cars can take.
    for (let pass = 0; pass < 60; pass++) {
      pts = pts.map((p, i) => {
        const a = pts[(i - 1 + pts.length) % pts.length], b = pts[(i + 1) % pts.length];
        return [p[0] * 0.5 + (a[0] + b[0]) * 0.25, p[1] * 0.5 + (a[1] + b[1]) * 0.25];
      });
    }
    const r = resample(pts, STEP);
    this.length = r.len;
    const n = (this.n = r.out.length);
    this.step = this.length / n;
    this.samples = r.out.map(([x, z], i) => {
      const u = (i / n) * Math.PI * 2;
      const y = def.baseY + def.hills.reduce((s, [a, f, p]) => s + a * Math.sin(u * f + p), 0);
      return { x, z, y, tx: 0, tz: 0, curv: 0, h: 0 };
    });
    const S = this.samples;
    for (let i = 0; i < n; i++) {
      const a = S[(i - 1 + n) % n], b = S[(i + 1) % n], d = Math.hypot(b.x - a.x, b.z - a.z);
      S[i].tx = (b.x - a.x) / d;
      S[i].tz = (b.z - a.z) / d;
      S[i].h = Math.atan2(S[i].tx, S[i].tz);
      S[i].grade = (b.y - a.y) / d;
    }
    for (let i = 0; i < n; i++) {
      let c = 0;
      for (let k = -1; k <= 1; k++) {
        const a = S[(i + k - 1 + n) % n], b = S[(i + k + 1 + n) % n];
        c -= wrapAngle(b.h - a.h) / (2 * this.step) / 3;
      }
      S[i].curv = c;
    }
    this.forks = (def.forks || []).map((f, k) => this.fork(f, k));
  }

  // A second road that leaves the main one, runs beside it and joins again. It shares the main road's
  // distances: at distance s its centre sits `off(s)` metres to the side. Laps and places just work.
  fork({ at, len, side, wide = 30, ease = 130, kind = 'road', name = null, rise = 0 }, k) {
    const G = GROUND[kind];
    const n = this.n, a = Math.round((at * this.length) / this.step), count = Math.round(len / this.step), f = { k, side, wide, i0: a, s0: a * this.step, s1: (a + count) * this.step, pts: [], blocked: null, gap: 1, smashed: false, ver: 0, kind, name, rough: G.rough, half: G.half, rise };
    f.off = (s) => { const d = Math.min(s - f.s0, f.s1 - s); return d <= 0 ? 0 : wide * soft(Math.min(1, d / ease)); };
    f.mid = (f.s0 + f.s1) / 2;
    // A narrow branch still starts as wide as the main road, so `inset` (metres narrower on each side) grows as it pulls away
    f.inset = (o) => (ROAD_HALF - f.half) * Math.min(1, o / 14);
    f.edge = (o) => (o + f.inset(o)) / 2; // metres from the main road's centre to the line between the two
    f.lift = (s) => { const d = Math.min(s - f.s0, f.s1 - s), a = ease * 0.45, b = Math.max(a + 40, len / 2); return d <= a ? 0 : rise * soft(Math.min(1, (d - a) / (b - a))); };
    const P = f.pts; for (let i = 0; i <= count; i++) { const m = this.samples[(a + i) % n], o = f.off((a + i) * this.step) * side; P.push({ off: o, x: m.x - m.tz * o, z: m.z + m.tx * o, y: m.y + f.lift((a + i) * this.step) }); }
    P.forEach((p, i) => { const u = P[Math.max(0, i - 1)], v = P[Math.min(count, i + 1)], d = Math.hypot(v.x - u.x, v.z - u.z); p.tx = (v.x - u.x) / d; p.tz = (v.z - u.z) / d; p.h = Math.atan2(p.tx, p.tz); p.grade = (v.y - u.y) / d; p.len = d / ((Math.min(count, i + 1) - Math.max(0, i - 1)) * this.step); });
    P.forEach((p, i) => { let c = 0, w = 0; for (let j = -1; j <= 1; j++) { const u = P[i + j - 1], v = P[i + j + 1]; if (u && v) { c -= wrapAngle(v.h - u.h) / (Math.hypot(P[i + j].x - u.x, P[i + j].z - u.z) + Math.hypot(v.x - P[i + j].x, v.z - P[i + j].z)); w++; } } p.curv = w ? c / w : 0; });
    f.shorter = P.reduce((q, p) => q + p.len, 0) < P.length - 1; P[0].curv = this.samples[a % n].curv; P[count].curv = this.samples[(a + count) % n].curv;
    return f;
  }

  forkAt(s) { for (const f of this.forks) if (s > f.s0 && s < f.s1) return f; return null; }

  // Centre of the road at s for somebody on that arm, metres right of the main road's centre
  mid(s, side) { if (!side) return 0; const f = this.forkAt(this.wrap(s)); return f ? f.off(this.wrap(s)) * f.side : 0; }

  // Like at(), but along the side road when `side` is true and there is one here.
  route(s, side, out = {}) {
    s = this.wrap(s); const f = side && this.forkAt(s); if (!f) return this.at(s, out);
    const g = (s - f.s0) / this.step, i = Math.min(f.pts.length - 2, Math.floor(g)), t = g - i, a = f.pts[i], b = f.pts[i + 1];
    for (const k of ['x', 'z', 'y', 'tx', 'tz', 'curv', 'grade', 'len']) out[k] = a[k] + (b[k] - a[k]) * t;
    out.h = Math.atan2(out.tx, out.tz); return out;
  }

  // What is under a car: which road it is on, that road's centre, and the walls either side.
  // The roads share one wide opening until there is room for an island between them.
  lanes(s, lat) {
    const f = this.forkAt(s); if (!f) return { f: null, side: false, mid: 0, lo: -WALL, hi: WALL, open: false };
    const o = f.off(s), n = f.inset(o), e = f.edge(o), w = WALL - n, m = lat * f.side, side = m > e, split = e > ISLAND, lo = split && side ? o - w : -WALL, hi = split && !side ? WALL : o + w;
    return { f, side, mid: side ? o * f.side : 0, lo: f.side > 0 ? lo : -hi, hi: f.side > 0 ? hi : -lo, open: !split && m > 0 && m < o + ROAD_HALF - n, split, half: side ? ROAD_HALF - n : ROAD_HALF, rough: side && f.rough ? f.rough * Math.min(1, Math.max(0, m - ROAD_HALF) / 5) : 0 };
  }

  wrap(s) { return ((s % this.length) + this.length) % this.length; }

  // Interpolated centre-line data at distance s.
  at(s, out = {}) {
    const f = this.wrap(s) / this.step, i = Math.floor(f) % this.n, t = f - Math.floor(f);
    const a = this.samples[i], b = this.samples[(i + 1) % this.n];
    out.x = a.x + (b.x - a.x) * t;
    out.z = a.z + (b.z - a.z) * t;
    out.y = a.y + (b.y - a.y) * t;
    out.tx = a.tx + (b.tx - a.tx) * t;
    out.tz = a.tz + (b.tz - a.tz) * t;
    out.curv = a.curv + (b.curv - a.curv) * t;
    out.grade = a.grade + (b.grade - a.grade) * t;
    out.h = Math.atan2(out.tx, out.tz);
    return out;
  }

  // Project a world point, searching near sample `hint`. Returns {i, s, lat}.
  project(x, z, hint) {
    let best = 1e9, bi = 0;
    const from = hint == null ? 0 : hint - 8, to = hint == null ? this.n : hint + 9;
    for (let k = from; k < to; k++) {
      const i = ((k % this.n) + this.n) % this.n, p = this.samples[i];
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < best) { best = d; bi = i; }
    }
    const p = this.samples[bi];
    const along = (x - p.x) * p.tx + (z - p.z) * p.tz;
    const s = this.wrap(bi * this.step + along);
    const c = this.at(s);
    return { i: bi, s, lat: (x - c.x) * -c.tz + (z - c.z) * c.tx };
  }

  // How loose the ground is at s for somebody on that arm, 0 to 1
  rough(s, side) { const f = side && this.forkAt(this.wrap(s)); return f && f.rough ? f.rough * Math.min(1, f.off(this.wrap(s)) / 14) : 0; }

  // Highest speed that still makes every corner in the next stretch.
  cornerSpeed(s, grip, brake, reach = 110, take = null) {
    let v = 200;
    for (let d = 0; d < reach; d += 6) {
      const q = this.wrap(s + d), f = take && this.forkAt(q), k = Math.abs(f && take[f.k] ? f.pts[Math.floor((q - f.s0) / this.step)].curv : this.samples[Math.floor(q / this.step) % this.n].curv);
      if (k > 0.002) v = Math.min(v, Math.sqrt((grip * (f && take[f.k] && f.rough ? 1 - 0.3 * f.rough : 1)) / k + 2 * brake * 0.6 * d));
    }
    return v;
  }
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
