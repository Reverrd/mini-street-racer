// People along the road: a crowd behind the barriers that waves and jumps, and a few on the road itself
// who always get out of the way in time. Only the nearest are drawn, with less detail the farther they stand.
import * as THREE from 'three';
import { keepMask } from './kit.js';
import { people, crowdShape, crowdMaterial } from './human.js';
import { WALL } from '../game/track.js';
import { fresh } from './crowd.js';
import { glowTexture, rng } from './util.js';

const RUN = 7.5, OFFICER = 3; // metres per second when a car is coming; which of the people wears the uniform

export class People {
  // Loads what the crowd needs; without it the race simply has no crowd
  static async load(q) { const P = await people(); return P && { P, mat: await crowdMaterial(P, q.lite) }; }

  constructor(world, ramps, files, police) {
    const q = world.q, T = world.track, r = rng(T.n * 31 + 5); this.world = world; this.track = T; this.max = q.people; this.spots = []; this.runners = [];
    const put = (s, side, off) => {
      if (!world.room(s, side, off + 0.6, null) || !world.clear(s, off, true)) return; const c = T.at(s), x = c.x - c.tz * off * side, z = c.z + c.tx * off * side; if (world.roadInfo(x, z).d < off - 1.5) return;
      this.spots.push({ x, y: world.kind === 'city' ? c.y + 0.12 : world.groundY(x, z), z, ry: c.h + (side > 0 ? Math.PI / 2 : -Math.PI / 2) + (r() - 0.5) * 0.9, ...this.look(r, police), act: ['cheer', 'clap', 'wave', 'idle'][Math.floor(r() * 4)] });
    };
    const group = (s, side, len, n) => { for (let i = 0; i < n; i++) put(s + r() * len, side, WALL + 1.9 + r() * 1.7); };
    group(-34, 1, 70, 22); group(-34, -1, 70, 22); for (const p of ramps) { group(p.s1 + 8, Math.sign(p.lat), 60, 24); group(p.s1 + 20, -Math.sign(p.lat), 40, 12); }
    for (let s = 150, last = -999; s < T.length - 60; s += 12) { const c = T.at(s); if (Math.abs(c.curv) > 0.012 && s - last > 190) { last = s; group(s, Math.sign(-c.curv), 34, 14); } }
    // Three little groups on the tarmac, on open stretches clear of ramps, splits and the start
    const clear = (s) => ramps.every((p) => s < p.s0 - 70 || s > p.s1 + 120) && T.forks.every((f) => s < f.s0 - 30 || s > f.s1 + 40) && Math.abs(T.at(s).curv) < 0.008;
    for (let s = 220, last = -999; s < T.length - 90 && this.runners.length < 9; s += 10) if (s - last > 420 && clear(s)) { last = s; const side = r() < 0.5 ? -1 : 1; for (let i = 0; i < 3; i++) this.runners.push({ s: s + i * 2.2, side, home: i ? 8.9 + r() * 0.4 : 4.5, off: 0, run: 0, ...this.look(r) }); }
    for (const p of this.runners) p.off = p.home;
    const { P, mat } = files, n = this.runners.length + Math.min(this.max, this.spots.length), o = q.lite ? 1 : 0; this.P = P; this.near = q.lite ? 16 : 11 + q.people * 0.08;
    // sets[who][0 near, 1 far]
    this.sets = P.people.map((_, i) => [o, o + 1].map((lod) => {
      const g = crowdShape(P, i, lod), m = new THREE.InstancedMesh(g, mat, n), at = (k, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
      m.act = at('act', 4); m.tone = at('tone', 2); m.frustumCulled = false; m.count = 0; m.visible = false; world.scene.add(m); return m;
    }));
    // A soft dark patch keeps their feet on the ground
    this.feet = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), keepMask(new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0, transparent: true, opacity: 0.6, depthWrite: false })), n); this.feet.frustumCulled = false; this.feet.count = 0; world.scene.add(this.feet);
    this.o = new THREE.Object3D(); this.beat = 9; this.seen = [];
  }

  look(r, police) { let who = ((this.last ?? 0) + 1 + Math.floor(r() * 5)) % 8; if (who === OFFICER && !(police && r() < 0.6)) who = (OFFICER + 1 + Math.floor(r() * 7)) % 8; this.last = who; return { who, hue: who === OFFICER || r() < 0.3 ? 0 : r() * 6.28, lum: 0.8 + r() * 0.5, phase: r(), s: 0.95 + r() * 0.1 }; }

  set(p, act, near) {
    const m = this.sets[p.who][near ? 0 : 1], i = m.count++, o = this.o, [s, n, fps] = this.P.clips[p.who === OFFICER && act !== 'run' ? 'idle' : act]; o.position.set(p.x, p.y, p.z); o.rotation.y = p.ry; o.scale.setScalar(p.s); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    m.act.setXYZW(i, s, n, fps, p.phase); m.tone.setXY(i, p.hue, p.lum); o.position.y += 0.03; o.updateMatrix(); this.feet.setMatrixAt(this.feet.count++, o.matrix);
  }

  // Someone on the road leaves as soon as a car could reach them within three seconds, and vaults the barrier
  move(p, cars, dt) {
    const T = this.track, out = WALL + 1.4; let soon = 9, near = 1e9;
    for (const c of cars) { if (c.parked) continue; let d = T.wrap(p.s - c.s); if (d > T.length / 2) d -= T.length; near = Math.min(near, Math.abs(d)); if (d > -6) soon = Math.min(soon, d / Math.max(9, Math.abs(c.speed))); }
    if (soon < 3) p.run = 1; if (p.run && near > 170) { p.run = 0; p.off = p.home; } // comes back once everyone has gone
    if (p.run) p.off = Math.min(out, p.off + RUN * dt);
    const c = T.at(p.s, this._c || (this._c = {})), over = Math.max(0, 1 - Math.abs(p.off - WALL) / 1.1), going = p.run && p.off < out; p.x = c.x - c.tz * p.off * p.side; p.z = c.z + c.tx * p.off * p.side;
    p.y = c.y + Math.sin((over * Math.PI) / 2) * 0.95 - (p.off > WALL + 0.8 ? 0.5 : 0); p.ry = c.h + (p.side > 0 ? -Math.PI / 2 : Math.PI / 2) + (p.run && !going ? Math.PI : 0); return going ? 'run' : p.run ? 'wave' : 'idle';
  }

  update(dt, camera, cars) {
    const P = camera.position, close = this.near ** 2, all = this.sets.flat(); for (const m of all) m.count = 0; this.feet.count = 0;
    if ((this.beat += dt) > 0.3) { // who is close enough to draw changes slowly
      this.beat = 0; const f = camera.getWorldDirection((this._d ||= new THREE.Vector3())), far = (this.max < 40 ? 95 : 150) ** 2; this.seen.length = 0;
      for (const p of this.spots) { if (this.seen.length >= this.max) break; const x = p.x - P.x, z = p.z - P.z, d = x * x + z * z; if (d < far && x * f.x + z * f.z > -12) this.seen.push(p); }
    }
    const near = (p) => (p.x - P.x) ** 2 + (p.z - P.z) ** 2 < close;
    for (const p of this.runners) { const act = this.move(p, cars, dt); if ((p.x - P.x) ** 2 + (p.z - P.z) ** 2 < 32400) this.set(p, act, near(p)); } for (const p of this.seen) this.set(p, p.act, near(p));
    for (const m of all) { m.visible = m.count > 0; if (m.count) for (const a of [m.instanceMatrix, m.act, m.tone]) fresh(a, m.count); } fresh(this.feet.instanceMatrix, this.feet.count);
  }
}
