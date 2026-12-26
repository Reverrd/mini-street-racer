// Real-looking people: shapes, clothes and recorded movement from public/assets/models/people (made by tools/people.js).
// Every body bone at every moment is stored once. The crowd reads it on the graphics chip; story actors read it here.
import * as THREE from 'three';
import { binary, texture } from './assets.js';
import { light, mode, keepMask } from './kit.js';

const K = 2.5 / 32767, HEAD = 5, JAW = 22, LIDS = [23, 24];
function open(buf) {
  const n = new Uint32Array(buf, 0, 1)[0]; let at = 4 + n; const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  return { head, take: (T, count) => { const a = new T(buf, at, count); at += a.byteLength; return a; } };
}

let store;
export const people = () => (store ||= binary('models/people/people.bin').then((buf) => {
  if (!buf) { store = null; return null; }
  const { head: h, take } = open(buf), out = { ...h };
  out.index = take(Uint16Array, h.index); out.pos = take(Int16Array, h.points * 3); out.uv = take(Uint16Array, h.points * 2);
  out.rows = take(Int16Array, h.frames * h.rest.length * h.bones * 7); out.nor = take(Int8Array, h.points * 3); out.bone = take(Uint8Array, h.points * 2); out.w = take(Uint8Array, h.points);
  return out;
}));

const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), t = new THREE.Vector3(), t2 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), M = new THREE.Matrix4(), A = new THREE.Matrix4(), B = new THREE.Matrix4();
// Where bone b is at picture f (between two pictures if f is not whole)
function sample(P, rig, b, f, Q, T) {
  const i = Math.floor(f), k = f - i, R = P.rows, w = P.rest.length * P.bones * 7, o = i * w + (rig * P.bones + b) * 7, p = Math.min(P.frames - 1, i + 1) * w + (rig * P.bones + b) * 7;
  const sg = R[o] * R[p] + R[o + 1] * R[p + 1] + R[o + 2] * R[p + 2] + R[o + 3] * R[p + 3] < 0 ? -1 : 1, m = (j, s = 1) => R[o + j] + (R[p + j] * s - R[o + j]) * k;
  Q.set(m(0, sg), m(1, sg), m(2, sg), m(3, sg)).normalize(); T.set(m(4) * K, m(5) * K, m(6) * K);
}

// The same movement as a picture the graphics chip can read: one row per moment, three dots per bone
let poses;
export function poseTexture(P) {
  if (poses) return poses; const W = P.rest.length * P.bones * 3, d = new Uint16Array(W * P.frames * 4), h = THREE.DataUtils.toHalfFloat;
  for (let f = 0; f < P.frames; f++) for (let r = 0; r < P.rest.length; r++) for (let b = 0; b < P.bones; b++) {
    sample(P, r, b, f, q, t); const e = M.compose(t, q, one).elements; for (let k = 0; k < 3; k++) for (let c = 0; c < 4; c++) d[(f * W + (r * P.bones + b) * 3 + k) * 4 + c] = h(e[c * 4 + k]);
  }
  poses = new THREE.DataTexture(d, W, P.frames, THREE.RGBAFormat, THREE.HalfFloatType); poses.minFilter = poses.magFilter = THREE.LinearFilter; poses.needsUpdate = true; poses.userData.shared = true; return poses;
}

// One person at one level of detail, for drawing many copies
export function crowdShape(P, i, lod) {
  const p = P.people[i], [v0, nv] = p.v, [i0, n] = p.lods[lod], g = new THREE.BufferGeometry(), at = (k, a, size, norm) => g.setAttribute(k, new THREE.BufferAttribute(a, size, norm));
  at('position', Float32Array.from(P.pos.subarray(v0 * 3, (v0 + nv) * 3), (v) => v * K), 3); at('normal', Float32Array.from(P.nor.subarray(v0 * 3, (v0 + nv) * 3), (v) => v / 127), 3); at('uv', P.uv.subarray(v0 * 2, (v0 + nv) * 2), 2, true);
  const j = new Float32Array(nv * 3); for (let k = 0; k < nv; k++) j.set([P.bone[(v0 + k) * 2] + p.rig * P.bones, P.bone[(v0 + k) * 2 + 1] + p.rig * P.bones, P.w[v0 + k] / 255], k * 3); at('joint', j, 3);
  g.setIndex(new THREE.BufferAttribute(P.index.slice(i0, i0 + n), 1)); return g;
}

export async function crowdMaterial(P, lite) {
  const map = await texture(`models/people/people${lite ? '-low' : ''}.webp`, { srgb: true, repeat: false, flip: false }), W = (P.rest.length * P.bones * 3).toFixed(1), H = P.frames.toFixed(1);
  mode.lite = !!lite; const m = light(new THREE.MeshStandardMaterial({ map, roughness: 0.82, alphaTest: 0.45, side: THREE.DoubleSide }), {
    uniforms: { uPose: { value: poseTexture(P) } },
    vert: `attribute vec3 joint; attribute vec4 act; attribute vec2 tone; varying vec2 vTone; uniform highp sampler2D uPose;
      mat4 poseOf( float b, float y ) { float x = b * 3. + .5; vec4 a = texture2D( uPose, vec2( x / ${W}, y ) ), c = texture2D( uPose, vec2( ( x + 1. ) / ${W}, y ) ), d = texture2D( uPose, vec2( ( x + 2. ) / ${W}, y ) ); return mat4( a.x, c.x, d.x, 0., a.y, c.y, d.y, 0., a.z, c.z, d.z, 0., a.w, c.w, d.w, 1. ); }`,
    vertMain: 'transformed = ( pose * vec4( transformed, 1. ) ).xyz; vTone = tone;',
    // Clothes are marked in the picture, so the same person can turn up in other colours without a green face
    frag: 'varying vec2 vTone;', glow: 'totalEmissiveRadiance += diffuseColor.rgb * uLampCol * .022;', // the street's own light, without a lamp for each of them
    color: `if ( fract( vMapUv.y * 2. ) < .5 ) { float cl = smoothstep( .97, .82, diffuseColor.a ); vec3 c = diffuseColor.rgb, k = vec3( .57735 ); float a = vTone.x; vec3 r = c * cos( a ) + cross( k, c ) * sin( a ) + k * dot( k, c ) * ( 1. - cos( a ) ); diffuseColor = vec4( mix( c, max( r, 0. ) * vTone.y, cl ), 1. ); }`,
  });
  mode.lite = false; const before = m.onBeforeCompile; m.onBeforeCompile = (s) => { before(s); s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `float py = ( act.x + mod( uTime * act.z + act.w * act.y, act.y ) + .5 ) / ${H}; mat4 pose = poseOf( joint.x, py ) * joint.z; if ( joint.z < .99 ) pose += poseOf( joint.y, py ) * ( 1. - joint.z ); vec3 objectNormal = mat3( pose ) * normal;`); };
  const key = m.customProgramCacheKey(); m.customProgramCacheKey = () => key + 'crowd'; return m;
}

// Somebody with a part to play. A soft key light travels with them, so faces read at night without adding a lamp to the world.
export async function loadActor(id) {
  const [buf, body, head, extra] = await Promise.all([binary(`models/people/${id}.bin`), ...['body', 'head', 'extra'].map((k) => (k === 'extra' && (id === 'm022' || id === 'm027') ? null : texture(`models/people/${id}-${k}.webp`, { srgb: true, repeat: false, flip: false, aniso: 4 })))]);
  if (!buf) return null; const { head: h, take } = open(buf), total = h.parts.reduce((a, p) => a + p[1], 0), g = new THREE.BufferGeometry(), at = (k, a, size, norm) => g.setAttribute(k, new THREE.BufferAttribute(a, size, norm));
  const idx = take(Uint16Array, total); at('position', Float32Array.from(take(Int16Array, h.n * 3), (v) => v * K), 3); at('uv', take(Uint16Array, h.n * 2), 2, true); at('normal', Float32Array.from(take(Int8Array, h.n * 3), (v) => v / 127), 3);
  at('skinIndex', take(Uint8Array, h.n * 4), 4); at('skinWeight', Float32Array.from(take(Uint8Array, h.n * 4), (v) => v / 255), 4); g.setIndex(new THREE.BufferAttribute(idx, 1));
  let o = 0; h.parts.forEach(([, n], k) => { if (n) g.addGroup(o, n, k); o += n; }); return { id, rig: h.rig, g, maps: [body, head, extra] };
}

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), ease = (r, dt) => 1 - Math.exp(-r * dt), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export class Actor {
  constructor(P, file, { shadow = false, key } = {}) {
    this.P = P; this.rig = file.rig; const cop = file.id === 'm172';
    const mats = file.maps.map((map, k) => (k === 2 && !cop ? keepMask : (m) => m)(light(new THREE.MeshStandardMaterial({ map, roughness: k === 1 ? 0.55 : 0.85, transparent: k === 2 && !cop, alphaTest: k === 2 && !cop ? 0.12 : 0, side: k === 2 && !cop ? THREE.DoubleSide : THREE.FrontSide }), {
      uniforms: key, frag: 'uniform vec3 uKeyDir, uKeyCol;', glow: '{ float kd = dot( normal, normalize( ( viewMatrix * vec4( uKeyDir, 0. ) ).xyz ) ); totalEmissiveRadiance += diffuseColor.rgb * uKeyCol * ( smoothstep( -.25, 1., kd ) + .12 ); }' })));
    this.loose = mats[2]; this.wisps(!mode.lite || cop);
    const bones = Array.from({ length: P.bones }, () => new THREE.Bone()), sk = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())); sk.update = () => { if (sk.boneTexture) sk.boneTexture.needsUpdate = true; };
    this.sk = sk; this.mesh = new THREE.SkinnedMesh(file.g, mats); this.mesh.bindMode = 'detached'; this.mesh.bind(sk, new THREE.Matrix4()); this.mesh.frustumCulled = false; this.mesh.castShadow = shadow; this.mesh.receiveShadow = shadow;
    this.root = new THREE.Group(); this.root.add(this.mesh); this.hat = new THREE.Group(); this.hat.matrixAutoUpdate = false; this.root.add(this.hat);
    this.clip = this.old = 'idle'; this.t = Math.random() * 3; this.oldT = 0; this.fade = 1; this.yaw = this.pitch = this.jaw = this.blink = 0; this.nextBlink = 1; this.talking = false; this.say = 0; this.goal = null; this.eye = new THREE.Vector3(); this.pose(0);
  }

  // Loose strands of hair are a layer over the solid hair. Low graphics does without them.
  wisps(on) { this.loose.visible = on; }

  play(clip, now) { if (clip === 'talk' && this.rig) clip = 'talk2'; if (clip === 'walk' && this.rig) clip = 'walk2'; if (clip === this.clip) return; this.old = this.clip; this.oldT = this.t; this.fade = now ? 1 : 0; this.clip = clip; this.t = 0; }

  update(dt) {
    this.t += dt; this.oldT += dt; this.fade = Math.min(1, this.fade + dt / 0.35); this.nextBlink -= dt; if (this.nextBlink < -0.16) this.nextBlink = 1.4 + Math.random() * 3.2; this.blink = this.nextBlink < 0 ? Math.sin((-this.nextBlink / 0.16) * Math.PI) : 0;
    this.say += dt; const s = this.say, open = this.voice ? this.voice() : this.talking ? Math.max(0, Math.sin(s * 17) * 0.5 + Math.sin(s * 11.3 + 1) * 0.45 + Math.sin(s * 5.1) * 0.35) : 0; this.jaw += (open - this.jaw) * ease(26, dt);
    let yaw = 0, pitch = 0; if (this.goal) { const g = this.goal, r = this.root, dx = g.x - r.position.x, dz = g.z - r.position.z; yaw = wrap(Math.atan2(dx, dz) - r.rotation.y); yaw = Math.abs(yaw) > 1.9 ? 0 : clamp(yaw, -1, 1); pitch = clamp(-Math.atan2(g.y - r.position.y - 1.62, Math.hypot(dx, dz)), -0.4, 0.4); }
    this.yaw += (yaw - this.yaw) * ease(5, dt); this.pitch += (pitch - this.pitch) * ease(5, dt); this.pose();
  }

  pose() {
    const P = this.P, out = this.sk.boneMatrices, rest = P.rest[this.rig], [s, n, fps] = P.clips[this.clip], f = s + ((this.t * fps) % n), [s2, n2, fps2] = P.clips[this.old], f2 = s2 + ((this.oldT * fps2) % n2), w = this.fade * this.fade * (3 - 2 * this.fade);
    const about = (m, [x, y, z], rx, ry) => m.multiply(B.makeTranslation(x, y, z)).multiply(B.makeRotationY(ry)).multiply(B.makeRotationX(rx)).multiply(B.makeTranslation(-x, -y, -z));
    for (let b = 0; b < P.bones; b++) {
      if (b === JAW || b === LIDS[0] || b === LIDS[1]) continue;
      sample(P, this.rig, b, f, q, t); if (w < 1) { sample(P, this.rig, b, f2, q2, t2); q2.slerp(q, w); q.copy(q2); t2.lerp(t, w); t.copy(t2); }
      M.compose(t, q, one); if (b === HEAD - 1) about(M, rest[HEAD - 1], this.pitch * 0.3, this.yaw * 0.35); if (b === HEAD) { about(M, rest[HEAD], this.pitch * 0.7, this.yaw * 0.65); A.copy(M); }
      M.toArray(out, b * 16);
    }
    about(M.copy(A), rest[JAW], this.jaw * 0.13, 0).toArray(out, JAW * 16); for (const b of LIDS) M.copy(A).multiply(B.makeTranslation(0, -0.0095 * this.blink, 0.001 * this.blink)).toArray(out, b * 16);
    this.hat.matrix.copy(A); this.hat.matrixWorldNeedsUpdate = true; const h = rest[HEAD]; this.eye.set(h[0], h[1] + 0.09, h[2] + 0.06).applyMatrix4(A);
  }

  // Where the face is in the world
  face(v = new THREE.Vector3()) { this.root.updateMatrixWorld(); return v.copy(this.eye).applyMatrix4(this.root.matrixWorld); }
  dispose() { this.root.removeFromParent(); this.sk.dispose(); for (const m of this.mesh.material) m.dispose(); }
}
