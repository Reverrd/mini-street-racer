// The person at the wheel of the player's car. They wear the same body as in the story scenes, but here the pose is worked out
// afresh every frame: hips in the seat, both hands on the rim wherever the wheel has turned to, feet on the pedals, and a back,
// neck and head that lean, brace and look into corners as the car is thrown about.
import * as THREE from 'three';
import { acting, loadActor, Actor } from './human.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (r, dt) => 1 - Math.exp(-r * dt);
const TILT = 0.4, RIM = 0.178, TURN = 1.5, SIZE = 0.93; // how far the wheel leans, its size, how far it turns at full lock, and the driver's height in the car
// Bones (see PARENT in human.js): [collar, upper arm, forearm, hand, first finger bone], left then right; [thigh, shin, foot, toes]
const ARMS = [[6, 7, 8, 9, 22, 1], [14, 15, 16, 17, 32, -1]], LEGS = [[10, 11, 12, 13, 1], [18, 19, 20, 21, -1]];
const CAST = { driverA: 'm027', driverB: 'f019' };

export async function loadDriver(hero, plain) {
  const [P, file] = await Promise.all([acting(), loadActor(CAST[hero] || CAST.driverA, plain)]); if (!P || !file) return null;
  const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight', 'eye']) g.setAttribute(k, file.g.attributes[k]); g.setIndex(file.g.index); for (const q of file.g.groups) g.addGroup(q.start, q.count, q.materialIndex); // the same body without its expressions, which nobody could see
  return { P, file: { ...file, g } };
}

export class Driver {
  constructor({ P, file }, car, look, plain) {
    this.plain = plain;
    this.car = car; const S = car.spec.shape, [wx, wy, wz] = S.wheel, night = look.head > 1, key = { uKeyDir: { value: new THREE.Vector3(0.3, 0.7, 0.5).normalize() }, uKeyCol: { value: new THREE.Color(night ? '#cfd8ff' : '#fff0dc').multiplyScalar(night ? 0.2 : 0.12) } };
    const A = (this.actor = new Actor(P, file, { key })); this.key = key; this.root = A.root; this.root.scale.setScalar(SIZE); this.rest = P.rest[file.rig].map((r) => V().fromArray(r)); this.n = P.bones; A.phone.visible = false; for (const m of A.mesh.material) m.color.setScalar(plain ? 0.55 : 0.85); // it is shady under a roof
    this.group = new THREE.Group(); this.group.add(this.root); car.body.add(this.group);
    // The seat is where the head just clears the roof and the arms reach the rim with a bend in them
    const roof = car.roof ?? 1.2, R = this.rest, low = clamp((1.4 - roof) / 0.3, 0, 1), back = (this.back = 0.26 + 0.32 * low), torso = (R[4].y - R[0].y) * SIZE, head = (R[5].y - R[4].y + 0.215) * SIZE; this.hipY = Math.min(0.5, roof - 0.035 - head - torso * Math.cos(back)); const reach = (R[7].y - R[0].y) * SIZE; this.wheel = V().set(wx, wy, wz);
    this.root.position.set(wx, 0, wz - 0.4 + reach * Math.sin(back)); this.hip = V().set(0, this.hipY / SIZE, 0); // everything below is in the driver's own space
    this.q = Array.from({ length: this.n }, Q); this.j = Array.from({ length: this.n }, V); this.eye = V(); this.turn = 0; this.lx = this.lz = this.vx = this.vz = 0; this.gaze = this.nod = 0; this.t = 0; this.hit = 0; this.throttle = 0; this.brake = 0;
    // How the hands lie in the resting body: along the fingers, across the knuckles, and out of the palm
    this.hands = ARMS.map(([, , , h, f, sg]) => { const d = V().copy(R[f + 4]).sub(R[h]).normalize(), w = V().copy(R[f + 8]).sub(R[f + 2]).normalize(); w.addScaledVector(d, -w.dot(d)).normalize(); const n = V().crossVectors(d, w); if (n.x * -sg + n.y * -1 < 0) n.negate(); return { d, w, n, inv: new THREE.Matrix4().makeBasis(d, w, n).invert(), flip: V().crossVectors(d, w).dot(n) < 0 ? -1 : 1 }; });
    this.update(0.016, { steer: 0, throttle: 0, braking: false }, true);
  }

  // Joint b hangs from bone p. Sets where it is and which way it points
  hang(b, p, q) { const M = this._m ||= V(); M.copy(this.rest[b]).sub(this.rest[p]).applyQuaternion(this.q[p]).add(this.j[p]); this.j[b].copy(M); this.q[b].copy(q); }

  // Two bones from joint a to a point: works out the elbow or knee, which bends towards `pole`
  reach(a, b, c, to, pole) {
    const A = this.j[a], l1 = this.rest[b].distanceTo(this.rest[a]), l2 = this.rest[c].distanceTo(this.rest[b]), d = this._d ||= V(), e = this._e ||= V(), p = this._p ||= V(), r = this._r ||= V(); d.copy(to).sub(A); const L = clamp(d.length(), Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.995); d.normalize();
    const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); p.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); e.copy(A).addScaledVector(d, x).addScaledVector(p, h);
    this.q[a].setFromUnitVectors(r.copy(this.rest[b]).sub(this.rest[a]).normalize(), p.copy(e).sub(A).normalize()); this.j[b].copy(e); const end = p.copy(A).addScaledVector(d, L); this.q[b].setFromUnitVectors(r.copy(this.rest[c]).sub(this.rest[b]).normalize(), d.copy(end).sub(e).normalize()); this.j[c].copy(end);
  }

  // c: the car's state from the race
  update(dt, c, now) {
    const m = this.car, q = this.q, a = this._q ||= Q(), b = this._q2 ||= Q(), T = this._t ||= V(), W = this._w ||= V(); this.t += dt;
    // The wheel turns with the front tyres, and back the other way to catch a slide
    const want = clamp((c.steer || 0) - (c.drifting ? (c.slip || 0) * 1.5 : 0), -1, 1) * TURN + (c.loose > 0.1 ? Math.sin(this.t * 19) * Math.sin(this.t * 7.3) * 0.12 * c.loose * Math.min(1, Math.abs(c.speed || 0) / 20) : 0); this.turn += (want - this.turn) * (now ? 1 : ease(16, dt));
    // The body is a weight on a spring: thrown back by the engine, forward by the brakes, outwards in corners, and about by knocks
    const px = clamp((m.ay || 0) * 0.0052, -0.17, 0.17), pz = clamp(-(m.ax || 0) * 0.0055, -0.1, 0.2), step = Math.min(dt, 0.033); this.vx += ((px - this.lx) * 95 - this.vx * 11) * step; this.vz += ((pz - this.lz) * 95 - this.vz * 11) * step; this.lx += this.vx * step; this.lz += this.vz * step;
    this.lx = clamp(this.lx, -0.3, 0.3); this.lz = clamp(this.lz, -0.14, 0.42); this.throttle += ((c.throttle > 0.1 ? 1 : 0) - this.throttle) * ease(12, dt); this.brake += ((c.braking ? 1 : 0) - this.brake) * ease(14, dt);
    const bump = Math.sin(this.t * 27) * Math.min(1, Math.abs(c.speed || 0) / 40) * (0.004 + 0.02 * (c.loose || 0)), breath = Math.sin(this.t * 1.7) * 0.006, lean = -this.back;
    this.j[0].copy(this.hip); this.j[0].y += bump * 0.4; const tilt = (k, f) => a.setFromAxisAngle(X, lean * k + this.lz * f + breath * f).multiply(b.setFromAxisAngle(Z, this.lx * f));
    q[0].copy(tilt(1.25, 0.05)); this.hang(1, 0, tilt(1.15, 0.3)); this.hang(2, 1, tilt(1, 0.7)); this.hang(3, 2, tilt(0.8, 1));
    // Eyes on the road: the head stays nearly upright, turns into the corner, and drops back or nods with a knock
    this.gaze += (-clamp((c.steer || 0) * 0.42 + (c.slip || 0) * 0.5, -0.6, 0.6) - this.gaze) * ease(5, dt); this.nod += (this.vz * 0.05 - this.nod) * ease(16, dt); const face = (k) => a.setFromAxisAngle(Y, this.gaze * k).multiply(b.setFromAxisAngle(X, lean * 0.3 * (1 - k) + 0.05 + this.nod * k + this.lz * 0.3 + bump)).multiply(b.setFromAxisAngle(Z, -this.lx * 0.5 * k));
    this.hang(4, 3, face(0.4)); this.hang(5, 4, face(1));
    // Hands hold the rim at a quarter to three and go round with it
    const s = 1 / SIZE, wx = (this.wheel.x - this.root.position.x) * s, wy = this.wheel.y * s, wz = (this.wheel.z - this.root.position.z) * s, plane = this._pl ||= Q(); plane.setFromAxisAngle(X, TILT);
    ARMS.forEach(([collar, up, fore, hand, f0, sg], i) => {
      const H = this.hands[i], ang = this.turn + (sg > 0 ? 0.12 : Math.PI - 0.12), rim = T.set(Math.cos(ang) * RIM, Math.sin(ang) * RIM, 0), out = W.set(Math.cos(ang), Math.sin(ang), 0).applyQuaternion(plane), n = (this._n ||= V()).set(0, 0, 1).applyQuaternion(plane), tan = (this._tan ||= V()).crossVectors(n, out).multiplyScalar(-sg); // tan: along the rim, from forefinger to little finger
      rim.applyQuaternion(plane).multiplyScalar(s); rim.x += wx; rim.y += wy; rim.z += wz; const d = (this._hd ||= V()).copy(n).multiplyScalar(0.86).addScaledVector(out, -0.38).normalize(), palm = (this._hp ||= V()).crossVectors(d, tan).multiplyScalar(H.flip); const to = (this._to ||= V()).copy(rim).addScaledVector(d, -0.088).addScaledVector(palm, -0.03);
      this.hang(collar, 3, a.copy(q[3]).multiply(b.setFromAxisAngle(Y, sg * -0.22))); this.hang(up, collar, q[collar]); this.reach(up, fore, hand, to, (this._pole ||= V()).set(sg * 0.62, -1, -0.12));
      const B = (this._b ||= new THREE.Matrix4()).makeBasis(d, tan, palm).multiply(H.inv); q[hand].setFromRotationMatrix(B);
      // Half of the wrist's twist is taken up by the forearm, as real ones do
      const axis = (this._ax ||= V()).copy(this.rest[hand]).sub(this.rest[fore]).normalize(); a.copy(q[fore]).invert().multiply(q[hand]); const tw = 2 * Math.atan2(a.x * axis.x + a.y * axis.y + a.z * axis.z, a.w); q[fore].multiply(b.setFromAxisAngle(axis, Math.atan2(Math.sin(tw), Math.cos(tw)) * 0.5));
      for (let f = 0; f < 5; f++) { const u = f0 + f * 2, bend = f ? 1.05 : 0.35; this.hang(u, hand, a.copy(q[hand]).multiply(b.setFromAxisAngle(H.w, -bend * H.flip * (f ? 1 : -0.4)))); this.hang(u + 1, u, a.copy(q[u]).multiply(b.setFromAxisAngle(H.w, -(f ? 1.0 : 0.3) * H.flip * (f ? 1 : -0.4)))); }
    });
    // Feet: right on the gas or the brake, left on its rest
    LEGS.forEach(([thigh, shin, foot, toes, sg]) => { const press = sg < 0 ? Math.max(this.throttle, this.brake) * 0.035 : 0, side = sg < 0 ? -0.07 + this.brake * 0.09 : 0.13; this.hang(thigh, 0, q[0]); this.reach(thigh, shin, foot, T.set(side, 0.24, wz + 0.42 + press), W.set(sg * 0.25, 1, 0.1)); this.q[foot].setFromAxisAngle(X, -0.55 + press * 6); this.hang(toes, foot, this.q[foot]); });
    const out = this.actor.sk.boneMatrices, M = this._M ||= new THREE.Matrix4(), one = this._1 ||= new THREE.Vector3(1, 1, 1); for (let k = 0; k < this.n; k++) { T.copy(this.rest[k]).applyQuaternion(q[k]); W.copy(this.j[k]).sub(T); M.compose(W, q[k], one).toArray(out, k * 16); }
    this.eye.copy(this.rest[5]); this.eye.y += 0.09; this.eye.z += 0.1; this.eye.sub(this.rest[5]).applyQuaternion(q[5]).add(this.j[5]).multiplyScalar(SIZE).add(this.root.position); // in the car's space
    this.actor.sk.update(); if (m.wheelSpin) m.wheelSpin.rotation.z = this.turn;
  }

  // A knock: the body is thrown the other way. x: from the side, z: from the front, in metres per second
  jolt(x, z) { this.vx += clamp(x, -12, 12) * 0.11; this.vz += clamp(z, -14, 14) * 0.13; }
  seat(on) { const M = this.actor.mesh.material; M[1].visible = !on; if (M[2]) M[2].visible = !on && !this.plain; } // from the driver's own eyes there is no head to see
  show(on) { this.group.visible = on; }
  dispose() { this.group.removeFromParent(); this.actor.dispose(); }
}
