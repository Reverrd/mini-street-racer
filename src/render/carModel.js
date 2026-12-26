// Procedural low-poly cars, lofted from the cross-sections in data/cars.js.
import * as THREE from 'three';
import { part, box, cyl, merge, glowTexture } from './util.js';

const DARK = '#17162b';

// Join rings of points (same count each) into a closed, flat-shaded hull.
function loft(rings) {
  const pos = [], n = rings[0].length;
  const tri = (a, b, c) => pos.push(...a, ...b, ...c);
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) {
    const a = rings[r][i], b = rings[r][(i + 1) % n], c = rings[r + 1][(i + 1) % n], d = rings[r + 1][i];
    tri(a, b, c); tri(a, c, d);
  }
  const cap = (ring, flip) => { for (let i = 1; i < n - 1; i++) flip ? tri(ring[0], ring[i + 1], ring[i]) : tri(ring[0], ring[i], ring[i + 1]); };
  cap(rings[0], true); cap(rings[rings.length - 1], false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

// Counter-clockwise seen from the front (+z) so faces point outwards.
const bodyRing = ([z, b, m, t, wb, wm, wt]) => {
  const c = m - (m - b) * 0.45;
  return [[wb, b, z], [wm, c, z], [wm, m, z], [wt, t, z], [-wt, t, z], [-wm, m, z], [-wm, c, z], [-wb, b, z]];
};
const cabinRing = ([z, b, t, wb, wt]) => [[wb, b, z], [wt, t, z], [-wt, t, z], [-wb, b, z]];
const slabRing = ([z, , t, , wt], over = 0) => [[wt + over, t - 0.02, z], [wt - 0.04, t + 0.055, z], [-wt + 0.04, t + 0.055, z], [-wt - over, t - 0.02, z]];

function wheelGeometry(r, rim) {
  const parts = [part(cyl(r, r, 0.3, 16), DARK, 0, 0, 0, 0, 0, Math.PI / 2)];
  for (const sx of [-1, 1]) {
    parts.push(part(cyl(r * 0.66, r * 0.66, 0.02, 14), '#3a3856', sx * 0.15, 0, 0, 0, 0, Math.PI / 2));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      parts.push(part(box(0.03, r * 0.62, r * 0.2), rim, sx * 0.165, Math.cos(a) * r * 0.32, Math.sin(a) * r * 0.32, a, 0, 0));
    }
  }
  return merge(parts);
}

const shared = (g) => { g.userData.shared = true; return g; };
const cache = new Map();

function buildGeometry(spec) {
  if (cache.has(spec.id)) return cache.get(spec.id);
  const s = spec.shape, B = s.body, C = s.cabin;
  const tail = B[0], nose = B[B.length - 1], nose2 = B[B.length - 2], tail2 = B[1];
  const paint = [loft(B.map(bodyRing)), loft([slabRing(C[1], 0.02), slabRing(C[2], 0.02)])];
  const trim = [], front = [], rear = [], stripe = [];
  const plain = (g, ...p) => { const q = part(g, '#fff', ...p); q.deleteAttribute('color'); return q; };

  // Wheel arches: dark well plus a painted lip
  for (const wz of s.wheelZ) for (const sx of [-1, 1]) {
    const x = widthAt(B, wz);
    trim.push(part(cyl(s.wheelR + 0.09, s.wheelR + 0.09, 0.42, 16), DARK, sx * (x - 0.2), s.wheelR, wz, 0, 0, Math.PI / 2));
    paint.push(plain(new THREE.TorusGeometry(s.wheelR + 0.1, 0.055, 4, 12, Math.PI), sx * (x + 0.005), s.wheelR, wz, 0, Math.PI / 2, 0));
  }
  // Sills, splitter, diffuser, grille
  trim.push(part(box(1.9, 0.09, s.wheelZ[0] - s.wheelZ[1] - s.wheelR * 2 - 0.1), DARK, 0, 0.21, (s.wheelZ[0] + s.wheelZ[1]) / 2));
  trim.push(part(box(nose[4] * 2.1, 0.05, 0.34), DARK, 0, nose[1] - 0.08, nose[0] - 0.08));
  trim.push(part(box(tail[4] * 1.7, 0.16, 0.2), DARK, 0, tail[1] - 0.03, tail[0] + 0.1));
  trim.push(part(box(nose[5] * 1.05, (nose[2] - nose[1]) * 0.6, 0.04), DARK, 0, nose[1] + (nose[2] - nose[1]) * 0.4, nose[0] + 0.005));
  for (const sx of [-1, 1]) {
    trim.push(part(cyl(0.065, 0.065, 0.16, 8), '#b9b6c8', sx * tail[4] * 0.55, tail[1] + 0.02, tail[0] - 0.03, Math.PI / 2, 0, 0));
    const cab = C[C.length - 1];
    paint.push(plain(box(0.2, 0.12, 0.13), sx * (cab[3] + 0.2), cab[1] + 0.13, cab[0] - 0.32));
    // Lights sit on the front and rear faces
    front.push(plain(box(0.36, 0.1, 0.06), sx * (nose[5] - 0.22), nose[2] - 0.03, nose[0] + 0.0, 0, sx * 0.12, 0));
    rear.push(plain(box(0.46, 0.11, 0.05), sx * (tail[5] - 0.26), tail[2] + 0.02, tail[0] - 0.005));
  }
  if (s.wing === 'split' || s.wing === 'duck') rear.push(plain(box(tail[5] * 1.2, 0.045, 0.04), 0, tail[2] + 0.04, tail[0] - 0.005));

  // Wings
  const wy = tail2[3], wz = tail2[0];
  if (s.wing === 'lip') paint.push(plain(box(C[1][4] * 2.1, 0.05, 0.3), 0, spec.id === 'pip' ? C[1][2] + 0.05 : wy + 0.08, spec.id === 'pip' ? C[1][0] - 0.12 : wz - 0.1, 0.12, 0, 0));
  if (s.wing === 'duck') paint.push(plain(box(tail[5] * 1.8, 0.07, 0.34), 0, wy + 0.07, wz - 0.08, 0.3, 0, 0));
  if (s.wing === 'gt') {
    paint.push(plain(box(1.9, 0.05, 0.38), 0, wy + 0.42, wz - 0.08, 0.1, 0, 0));
    for (const sx of [-1, 1]) {
      trim.push(part(box(0.05, 0.42, 0.2), DARK, sx * 0.55, wy + 0.2, wz - 0.02));
      paint.push(plain(box(0.04, 0.22, 0.46), sx * 0.95, wy + 0.4, wz - 0.08));
    }
  }
  if (s.wing === 'split') for (const sx of [-1, 1]) {
    paint.push(plain(box(0.62, 0.05, 0.36), sx * 0.62, wy + 0.24, wz - 0.12, 0.12, 0, sx * -0.1));
    trim.push(part(box(0.05, 0.24, 0.24), DARK, sx * 0.62, wy + 0.1, wz - 0.06));
  }
  if (s.scoop) trim.push(part(box(0.46, 0.1, 0.5), DARK, 0, (nose2[3] + B[B.length - 3][3]) / 2 + 0.04, (nose2[0] + B[B.length - 3][0]) / 2, 0.05, 0, 0));

  // Twin racing stripes: thin strips that follow the bonnet, roof and tail
  const strip = (za, ya, zb, yb) => {
    for (const sx of [-1, 1]) {
      const x0 = sx * 0.2 - 0.1, x1 = sx * 0.2 + 0.1, e = 0.012;
      stripe.push(...[[x0, ya + e, za], [x1, yb + e, zb], [x1, ya + e, za], [x0, ya + e, za], [x0, yb + e, zb], [x1, yb + e, zb]].flat());
    }
  };
  for (let i = 0; i < B.length - 1; i++) strip(B[i][0], B[i][3], B[i + 1][0], B[i + 1][3]);
  strip(C[1][0], C[1][2] + 0.055, C[2][0], C[2][2] + 0.055);
  const stripeGeo = new THREE.BufferGeometry();
  stripeGeo.setAttribute('position', new THREE.Float32BufferAttribute(stripe, 3));
  stripeGeo.computeVertexNormals();

  const strip2 = (g) => { for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); return g.index ? g.toNonIndexed() : g; };
  const out = {
    paint: shared(merge(paint.map(strip2))), trim: shared(merge(trim)), glass: shared(loft(C.map(cabinRing))),
    front: shared(merge(front)), rear: shared(merge(rear)), stripe: shared(stripeGeo),
    wheel: shared(wheelGeometry(s.wheelR, '#e9e6f2')),
  };
  cache.set(spec.id, out);
  return out;
}

function widthAt(B, z) {
  for (let i = 0; i < B.length - 1; i++) if (z >= B[i][0] && z <= B[i + 1][0]) {
    const f = (z - B[i][0]) / (B[i + 1][0] - B[i][0]);
    return B[i][5] + (B[i + 1][5] - B[i][5]) * f;
  }
  return 0.95;
}

const shadowGeo = shared(new THREE.PlaneGeometry(3.3, 6.2));
let shadowMat;
const sharedMat = (m) => { m.userData.shared = true; return m; };
const trimMat = sharedMat(new THREE.MeshLambertMaterial({ vertexColors: true }));
const frontMat = sharedMat(new THREE.MeshBasicMaterial({ color: '#fff6d8' }));

export class CarModel {
  constructor(spec, paint, env, { stripe = spec.stripe, shadow = true } = {}) {
    this.spec = spec;
    const g = buildGeometry(spec);
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.paintMat = new THREE.MeshPhongMaterial({ color: paint, envMap: env, reflectivity: 0.2, combine: THREE.MixOperation, shininess: 70, specular: '#555', flatShading: true });
    this.glassMat = new THREE.MeshPhongMaterial({ color: '#141a36', envMap: env, reflectivity: 0.42, combine: THREE.MixOperation, shininess: 90, specular: '#888', flatShading: true });
    this.rearMat = new THREE.MeshBasicMaterial({ color: '#b3122a' });
    this.stripeMat = new THREE.MeshPhongMaterial({ color: stripe, shininess: 50, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 });
    for (const [geo, mat] of [[g.paint, this.paintMat], [g.trim, trimMat], [g.glass, this.glassMat], [g.front, frontMat], [g.rear, this.rearMat], [g.stripe, this.stripeMat]]) this.body.add(new THREE.Mesh(geo, mat));
    this.wheels = [];
    for (const [i, wz] of spec.shape.wheelZ.entries()) for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(g.wheel, trimMat);
      const hub = new THREE.Group();
      hub.position.set(sx * (widthAt(spec.shape.body, wz) - 0.1), spec.shape.wheelR, wz);
      hub.add(w); this.root.add(hub);
      this.wheels.push({ hub, w, front: i === 0 });
    }
    if (shadow) {
      const m = new THREE.Mesh(shadowGeo, (shadowMat ||= sharedMat(new THREE.MeshBasicMaterial({ map: glowTexture(), color: '#000', transparent: true, opacity: 0.85, depthWrite: false }))));
      m.rotation.x = -Math.PI / 2; m.position.y = 0.05; m.renderOrder = 1;
      this.root.add(m);
    }
    this.spin = 0; this.roll = 0; this.dive = 0;
  }

  // Animate suspension, wheels and brake lights from a race car's state.
  update(c, dt) {
    this.spin += (c.speed / this.spec.shape.wheelR) * dt;
    for (const { hub, w, front } of this.wheels) {
      w.rotation.x = this.spin;
      if (front) hub.rotation.y = -c.steer * 0.42 + (c.drifting ? c.slip * 0.8 : 0);
    }
    const k = 1 - Math.exp(-9 * dt);
    const f = Math.min(1, Math.abs(c.speed) / 40);
    this.roll += ((c.steer * 0.07 * f + (c.drifting ? c.slip * 0.1 : 0)) - this.roll) * k;
    this.dive += ((c.braking ? 0.035 : c.boosting ? -0.035 : c.throttle ? -0.012 : 0) - this.dive) * k;
    this.body.rotation.z = this.roll;
    this.body.rotation.x = this.dive;
    this.body.position.y = c.offroad && Math.abs(c.speed) > 6 ? Math.random() * 0.05 : 0;
    this.rearMat.color.set(c.braking ? '#ff5a4a' : '#cf1f3c');
  }

  setPaint(color, stripe) { this.paintMat.color.set(color); if (stripe) this.stripeMat.color.set(stripe); }

  dispose() {
    for (const m of [this.paintMat, this.glassMat, this.rearMat, this.stripeMat]) m.dispose();
    this.root.removeFromParent();
  }
}
