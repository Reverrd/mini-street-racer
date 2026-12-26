// Track geometry: pure maths, no rendering, so it also runs in the headless tests.
// Convention: heading h points along (sin h, cos h) in (x, z). "lat" is metres right of centre.
// curv > 0 bends right.
export const ROAD_HALF = 8;
export const WALL = 10.6;
const STEP = 4;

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

  // Highest speed that still makes every corner in the next stretch.
  cornerSpeed(s, grip, brake, reach = 110) {
    let v = 200;
    for (let d = 0; d < reach; d += 6) {
      const k = Math.abs(this.samples[Math.floor(this.wrap(s + d) / this.step) % this.n].curv);
      if (k > 0.002) v = Math.min(v, Math.sqrt(grip / k + 2 * brake * 0.6 * d));
    }
    return v;
  }
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
