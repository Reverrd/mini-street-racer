// Real-looking people: shapes, clothes and recorded movement from public/assets/models/people (made by tools/people.js).
// Every body bone at every moment is stored once. The crowd reads people.bin on the graphics chip. Story actors have their own
// recordings, one for each mood (acting.bin), and faces with 28 shapes that src/data/acting.js mixes into expressions.
import * as THREE from 'three';
import { binary, texture } from './assets.js';
import { light, mode, keepMask } from './kit.js';

import { MOODS } from '../data/acting.js';

const K = 2.5 / 32767, HEAD = 5;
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

const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), t = new THREE.Vector3(), t2 = new THREE.Vector3(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), M = new THREE.Matrix4(), A = new THREE.Matrix4(), B = new THREE.Matrix4();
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

// ---- story people ----
let acts;
export const acting = () => (acts ||= binary('models/people/acting.bin').then((buf) => { if (!buf) { acts = null; return null; } const { head: h, take } = open(buf); return { ...h, rows: take(Int16Array, h.frames * h.bones * 7) }; }));

// Somebody with a part to play. A soft key light travels with them, so faces read at night without adding a lamp to the world.
export async function loadActor(id, plain) {
  const none = id === 'm022' || id === 'm027', pic = (k, o) => texture(`models/people/${id}-${k}.webp`, { repeat: false, flip: false, aniso: 4, ...o });
  const [buf, body, head, extra, skin] = await Promise.all([binary(`models/people/${id}.bin`), pic('body', { srgb: true }), pic('head', { srgb: true }), none ? null : pic('extra', { srgb: true }), plain ? null : pic('skin', { kind: 'normal' })]);
  if (!buf) return null; const { head: h, take } = open(buf), total = h.parts.reduce((a, p) => a + p[1], 0), g = new THREE.BufferGeometry(), at = (k, a, size, norm) => g.setAttribute(k, new THREE.BufferAttribute(a, size, norm));
  const idx = take(Uint16Array, total), pos = Float32Array.from(take(Int16Array, h.n * 3), (v) => v * K); at('position', pos, 3); at('uv', take(Uint16Array, h.n * 2), 2, true); const moved = take(Uint16Array, h.moved); at('normal', Float32Array.from(take(Int8Array, h.n * 3), (v) => v / 127), 3);
  at('skinIndex', take(Uint8Array, h.n * 4), 4); at('skinWeight', Float32Array.from(take(Uint8Array, h.n * 4), (v) => v / 255), 4); at('eye', Float32Array.from(take(Uint8Array, h.n)), 1); g.setIndex(new THREE.BufferAttribute(idx, 1));
  // How each shape bends the light as well as the skin: a brow that rises has to crease
  const D = take(Int8Array, h.moved * 3 * h.shapes.length), slot = new Int32Array(h.n).fill(-1), weld = new Map(), same = new Int32Array(h.n), faces = []; for (let i = 0; i < h.n; i++) { const k = `${pos[i * 3].toFixed(4)},${pos[i * 3 + 1].toFixed(4)},${pos[i * 3 + 2].toFixed(4)}`; if (!weld.has(k)) weld.set(k, i); same[i] = weld.get(k); } moved.forEach((v, i) => { slot[v] = i; });
  for (let t = 0; t < idx.length; t += 3) if (slot[idx[t]] >= 0 || slot[idx[t + 1]] >= 0 || slot[idx[t + 2]] >= 0) faces.push(idx[t], idx[t + 1], idx[t + 2]);
  const shape = (s) => { const d = new Float32Array(h.n * 3), k = s < 0 ? 0 : h.size[s] / 127; if (s >= 0) moved.forEach((v, i) => { for (let c = 0; c < 3; c++) d[v * 3 + c] = D[(s * h.moved + i) * 3 + c] * k; }); return d; };
  const bend = (d) => { const n = new Float32Array(h.n * 3), p = (i, c) => pos[i * 3 + c] + d[i * 3 + c]; for (let t = 0; t < faces.length; t += 3) { const [a, b, c] = [faces[t], faces[t + 1], faces[t + 2]], ux = p(b, 0) - p(a, 0), uy = p(b, 1) - p(a, 1), uz = p(b, 2) - p(a, 2), vx = p(c, 0) - p(a, 0), vy = p(c, 1) - p(a, 1), vz = p(c, 2) - p(a, 2), x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const i of [a, b, c]) { const o = same[i] * 3; n[o] += x; n[o + 1] += y; n[o + 2] += z; } } for (const i of moved) { const o = same[i] * 3; if (same[i] !== i && slot[same[i]] >= 0) continue; const l = Math.hypot(n[o], n[o + 1], n[o + 2]) || 1; n[o] /= l; n[o + 1] /= l; n[o + 2] /= l; } return n; };
  const still = bend(shape(-1)); g.morphTargetsRelative = true; g.morphAttributes.position = []; g.morphAttributes.normal = [];
  h.shapes.forEach((_, s) => { const d = shape(s), n = bend(d), out = new Float32Array(h.n * 3); for (const v of moved) { const o = same[v] * 3; for (let c = 0; c < 3; c++) out[v * 3 + c] = n[o + c] - still[o + c]; } g.morphAttributes.position.push(new THREE.BufferAttribute(d, 3)); g.morphAttributes.normal.push(new THREE.BufferAttribute(out, 3)); });
  let o = 0; h.parts.forEach(([, n], k) => { if (n) g.addGroup(o, n, k); o += n; }); return { id, rig: h.rig, g, shapes: h.shapes, maps: [body, head, extra], skin };
}

// What the body does in each mood: [while speaking, while listening]
const GESTURE = { calm: ['relaxed', 'listen'], warm: ['relaxed', 'listen'], tender: ['sad', 'hearSad'], amused: ['relaxed', 'nod'], happy: ['excited', 'laugh'], excited: ['excited', 'hearExcited'], proud: ['assured', 'listen'], confident: ['assured', 'listen'], wry: ['talk2', 'listen'], contempt: ['assured', 'listen'], cold: ['talk', 'idle'], angry: ['angry', 'hearAngry'], furious: ['angry2', 'hearAngry'],
  determined: ['assured', 'nod'], tense: ['nervous', 'hearNervous'], worried: ['nervous', 'hearNervous'], afraid: ['nervous', 'hearNervous'], sad: ['sad', 'hearSad'], tired: ['sad', 'hearSad'], surprised: ['excited', 'hearExcited'], curious: ['talk', 'listen'], doubt: ['shrug', 'think'], awkward: ['nervous', 'hearNervous'] };
const ONCE = { nod: 'listen', shrug: 'talk2', think: 'listen', refuse: 'listen' }, LIPS = ['aa', 'ee', 'oh', 'oo', 'pp', 'ff', 'ss'], UPPER = [1, 2, 3, 4, 5, 6, 7, 8, 9, 14, 15, 16, 17, ...Array.from({ length: 20 }, (_, i) => 22 + i)], CHEST = UPPER.slice(2), NECK = [4, 5],
  // Which bone each hangs from: hips, back, neck, head, then each arm and leg, then two bones per finger
  PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 0, 10, 11, 12, 3, 14, 15, 16, 0, 18, 19, 20, ...[9, 17].flatMap((hand, s) => [0, 1, 2, 3, 4].flatMap((f) => [hand, 22 + s * 10 + f * 2]))];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), ease = (r, dt) => 1 - Math.exp(-r * dt), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), pull = (a, b, k) => a + (b - a) * k, wave = (t) => Math.sin(t) * 0.6 + Math.sin(t * 2.31 + 1.7) * 0.4, E = new THREE.Euler();
export class Actor {
  constructor(P, file, { shadow = false, key } = {}) {
    this.P = P; this.rig = file.rig; const cop = file.id === 'm172'; this.shapes = file.shapes;
    const mats = file.maps.map((map, k) => (k === 2 && !cop ? keepMask : (m) => m)(light(new THREE.MeshStandardMaterial({ map, normalMap: k === 1 ? file.skin : null, normalScale: new THREE.Vector2(0.85, 0.85), roughness: k === 1 ? 0.5 : 0.85, transparent: k === 2 && !cop, alphaTest: k === 2 && !cop ? 0.12 : 0, side: k === 2 && !cop ? THREE.DoubleSide : THREE.FrontSide }), {
      uniforms: key, vert: k === 1 ? 'attribute float eye; varying float vEye;' : '', vertMain: k === 1 ? 'vEye = eye;' : '', frag: 'uniform vec3 uKeyDir, uKeyCol;' + (k === 1 ? 'varying float vEye;' : ''),
      surface: k === 1 ? 'roughnessFactor = mix( roughnessFactor, .08, smoothstep( .6, 1., vEye ) );' : '', // eyes are wet: the light in them is what makes a face look back at you
      glow: `{ vec3 kn3 = normalize( ( viewMatrix * vec4( uKeyDir, 0. ) ).xyz ); float kd = dot( normal, kn3 ); vec3 kc = uKeyCol * ( smoothstep( -.25, 1., kd ) + .12 );
        ${k === 1 ? 'float sk = 1. - vEye; kc += uKeyCol * vec3( .30, .07, .03 ) * sk * smoothstep( -.45, .1, kd ) * smoothstep( .5, .0, kd ); vec3 hv = normalize( kn3 + normalize( vViewPosition ) ); totalEmissiveRadiance += uKeyCol * ( vEye * pow( max( dot( normal, hv ), 0. ), 220. ) * 2.2 + sk * pow( max( dot( normal, hv ), 0. ), 22. ) * .045 );' : ''} totalEmissiveRadiance += diffuseColor.rgb * kc; }` })));
    this.loose = mats[2]; this.wisps(!mode.lite || cop);
    const bones = Array.from({ length: P.bones }, () => new THREE.Bone()), sk = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())); sk.update = () => { if (sk.boneTexture) sk.boneTexture.needsUpdate = true; };
    this.joints = new Float32Array(P.bones * 3); this.sk = sk; this.mesh = new THREE.SkinnedMesh(file.g, mats); this.mesh.bindMode = 'detached'; this.mesh.bind(sk, new THREE.Matrix4()); this.mesh.frustumCulled = false; this.mesh.castShadow = shadow; this.mesh.receiveShadow = shadow;
    this.root = new THREE.Group(); this.root.add(this.mesh); this.hat = new THREE.Group(); this.hat.matrixAutoUpdate = false; this.root.add(this.hat); this.phone = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.15, 0.009), new THREE.MeshStandardMaterial({ color: '#0b0c10', roughness: 0.25, metalness: 0.4 })); this.phone.matrixAutoUpdate = false; this.phone.visible = false; this.root.add(this.phone);
    this.clip = this.old = 'idle'; this.t = Math.random() * 3; this.oldT = 0; this.fade = 1; this.id = Math.random() * 50; this.F = Object.fromEntries(this.shapes.map((n) => [n, 0])); this.B = { lean: 0, slump: 0, chin: 0, tilt: 0, arms: 0.5, pace: 1 };
    this.yaw = this.pitch = this.blink = this.eyeX = this.eyeY = this.beat = 0; this.nextBlink = 1; this.look = { t: 2, x: 0, y: 0, away: false }; this.talking = false; this.say = 0; this.goal = null; this.eye = new THREE.Vector3(); this.feel('calm'); this.pose();
  }

  // Loose strands of hair are a layer over the solid hair. Low graphics does without them.
  wisps(on) { this.loose.visible = on; }

  // A mood takes over the face at once and the body a little later, as it does in life. gesture: also move like it, speaking or listening.
  feel(mood, gesture) { this.mood = mood; const m = MOODS[mood] || MOODS.calm; this.M = m; this.look.t = Math.min(this.look.t, m.eyes.hold * 0.6); if (gesture) this.play((GESTURE[mood] || GESTURE.calm)[gesture === 'speak' ? 0 : 1]); }

  play(clip, now) { if (!this.P.clips[clip]) clip = 'idle'; if (clip === this.clip) return; this.old = this.clip; this.oldT = this.t; this.fade = now ? 1 : 0; this.clip = clip; this.t = 0; }

  update(dt) {
    const m = this.M, F = this.F, B = this.B, speed = B.pace; this.t += dt * speed; this.oldT += dt * speed; this.say += dt; this.id += dt; const c = this.P.clips[this.clip][this.rig]; if (!c[3] && this.t * c[2] > c[1] - 5) this.play(ONCE[this.clip] || 'idle'); this.fade = Math.min(1, this.fade + dt / 0.5);
    for (const k in B) B[k] = pull(B[k], m.body[k], ease(2.6, dt));
    // Voice: how loud, and which sound. Stressed words lift the brows and nudge the head.
    const s = this.say, loud = this.voice ? this.voice() : this.talking ? Math.max(0, Math.sin(s * 17) * 0.5 + Math.sin(s * 11.3 + 1) * 0.45 + Math.sin(s * 5.1) * 0.35) : 0, at = this.clock ? this.clock() : -1, lip = this.lips?.find((l) => at + 0.05 >= l[0] && at + 0.05 < l[1])?.[2];
    this.beat = pull(this.beat, loud > 0.62 ? 1 : 0, ease(loud > 0.62 ? 14 : 4, dt));
    // Eyes: hold the other person's gaze, glance away and come back. Shy or frightened moods do it more.
    const g = this.look; if ((g.t -= dt) < 0) { g.away = !g.away; if (g.away) { g.x = (Math.random() < 0.5 ? -1 : 1) * m.eyes.dart * (0.5 + Math.random() * 0.5); g.y = -m.eyes.down * 0.35 + (Math.random() - 0.4) * 0.12; g.t = 0.25 + Math.random() * (0.35 + m.eyes.down * 0.8); if (m.eyes.dart > 0.3 && Math.random() < 0.5) this.nextBlink = Math.min(this.nextBlink, 0); } else { g.x = g.y = 0; g.t = m.eyes.hold * (0.6 + Math.random() * 0.8); } }
    let yaw = 0, pitch = 0; if (this.goal) { const w = this.goal, r = this.root, dx = w.x - r.position.x, dz = w.z - r.position.z; yaw = wrap(Math.atan2(dx, dz) - r.rotation.y); yaw = Math.abs(yaw) > 1.9 ? 0 : clamp(yaw, -1, 1); pitch = clamp(-Math.atan2(w.y - r.position.y - 1.62, Math.hypot(dx, dz)), -0.4, 0.4); }
    const turn = yaw + (g.away ? g.x * 0.3 : 0), dip = pitch - B.chin * 0.13 + (g.away ? -g.y * 0.4 : 0) + this.beat * 0.045 * (0.5 + B.arms) + wave(this.id * 0.7) * 0.012; this.yaw = pull(this.yaw, turn * 0.86, ease(4.2, dt)); this.pitch = pull(this.pitch, dip, ease(7, dt));
    const quick = ease(34, dt); this.eyeX = pull(this.eyeX, clamp(yaw + (g.away ? g.x : 0) + wave(this.id * 1.9) * 0.012 - this.yaw, -0.5, 0.5), quick); this.eyeY = pull(this.eyeY, clamp((g.away ? g.y : 0) - (pitch - this.pitch) * -0.6 + wave(this.id * 1.3 + 9) * 0.01, -0.4, 0.3), quick);
    this.nextBlink -= dt; if (this.nextBlink < -0.17) this.nextBlink = (1.5 + Math.random() * 3.4) / m.eyes.blink; const nb = -this.nextBlink; this.blink = nb > 0 ? (nb < 0.06 ? nb / 0.06 : Math.max(0, 1 - (nb - 0.06) / 0.11)) : 0;
    // The expression, breathing a little so it is never a mask
    const f = m.face, live = 1 + wave(this.id * 1.1) * 0.09, want = (v) => (f[v] || 0) * live, set = (k, v, r) => { F[k] = pull(F[k], clamp(v, 0, 1.15), ease(r, dt)); }, talk = clamp(loud * 1.3, 0, 1), up = this.beat * 0.22, still = 1 - talk * 0.45;
    set('browDown', want('browDown') + (want('browDown') > 0.3 ? up * 0.6 : 0), 9); set('browIn', want('browIn') + up * 0.5, 9); set('browL', want('browOut') + up, 9); set('browR', want('browOut') + want('browUp1') + up, 9);
    set('smileL', (want('smile') + want('smirk') * 0.12) * (0.65 + still * 0.35), 7); set('smileR', (want('smile') * 0.94 + want('smirk')) * (0.65 + still * 0.35), 7); set('cheek', want('cheek') + want('smirk') * 0.2, 7); for (const k of ['frown', 'stretch', 'press', 'upper', 'lower']) set(k, want(k) * still, 8); set('sneer', want('sneer'), 8); set('squint', want('squint'), 8); set('wide', want('wide') * (1 - this.blink), 11);
    const vis = lip && talk > 0.06 ? lip : null; for (const k of LIPS) { const hit = vis ? k === vis : !this.lips && k === 'aa'; set(k, hit ? (k === 'pp' ? 0.95 : k === 'ff' ? 0.85 : k === 'ss' ? 0.55 : 0.24 + loud * 0.42) : 0, k === 'pp' || k === 'ff' ? 40 : 24); }
    set('jaw', (f.drop || 0) * (1 - talk) + (vis === 'pp' || vis === 'ff' ? 0 : talk * 0.1 * (0.7 + B.arms * 0.6)), 24); F.blink = clamp((f.lids || 0) + this.blink + Math.max(0, -this.eyeY) * 0.7, 0, 1);
    F.lookL = clamp(this.eyeX / 0.5, 0, 1); F.lookR = clamp(-this.eyeX / 0.5, 0, 1); F.lookU = clamp(this.eyeY / 0.4, 0, 1); F.lookD = clamp(-this.eyeY / 0.4, 0, 1); this.pose();
  }

  // Rotate a joint, taking everything that hangs from it along
  bend(b, kids, x, y, z) { const o = this.sk.boneMatrices, p = this.P.rest[this.rig][b]; A.fromArray(o, b * 16); M.copy(A).invert(); B.makeRotationFromEuler(E.set(x, y, z, 'YXZ')); A.multiply(T1.makeTranslation(p[0], p[1], p[2])).multiply(B).multiply(T1.makeTranslation(-p[0], -p[1], -p[2])).multiply(M); for (const k of kids) M.fromArray(o, k * 16).premultiply(A).toArray(o, k * 16); }

  pose() {
    const P = this.P, out = this.sk.boneMatrices, rest = P.rest[this.rig], at = (clip, t) => { const [s, n, fps, loop] = P.clips[clip][this.rig]; return s + (loop ? (t * fps) % n : Math.min(n, t * fps)); }, f = at(this.clip, this.t), f2 = at(this.old, this.oldT), w = this.fade * this.fade * (3 - 2 * this.fade), b0 = this.B;
    const own = P.clips.idle[this.rig], calm = this.talking && this.clip !== 'idle' ? clamp(0.62 - b0.arms * 0.75, 0, 0.6) : 0, f3 = own[0] + ((this.id * own[2]) % own[1]); // quiet moods keep the hands lower
    for (let b = 0; b < P.bones; b++) { read(P, b, f, q, t); if (w < 1) { read(P, b, f2, q2, t2); q2.slerp(q, w); q.copy(q2); t2.lerp(t, w); t.copy(t2); } if (calm) { read(P, b, f3, q2, t2); q.slerp(q2, calm); t.lerp(t2, calm); }
      // Only the turn of each bone is taken from the recordings. Its place follows from the bone it hangs from, so nothing stretches between two poses
      const o = PARENT[b], r = rest[b], j = this.joints; if (o < 0) v.fromArray(r).applyQuaternion(q).add(t); else v.set(r[0], r[1], r[2]).applyMatrix4(M.fromArray(out, o * 16)); v.toArray(j, b * 3); t.fromArray(r).applyQuaternion(q); t.set(j[b * 3] - t.x, j[b * 3 + 1] - t.y, j[b * 3 + 2] - t.z); M.compose(t, q, one).toArray(out, b * 16); }
    if (!this.clip.startsWith('walk')) { const br = Math.sin(this.id * 1.5 * b0.pace) * 0.008; this.bend(1, UPPER, b0.lean * 0.075, 0, 0); this.bend(3, CHEST, b0.slump * 0.13 + br, 0, 0); }
    this.bend(4, NECK, this.pitch * 0.35 + b0.slump * 0.06, this.yaw * 0.35, b0.tilt * 0.035); this.bend(5, [5], this.pitch * 0.65, this.yaw * 0.65, b0.tilt * 0.085); A.fromArray(out, HEAD * 16);
    this.hat.matrix.copy(A); this.hat.matrixWorldNeedsUpdate = true; const h = rest[HEAD]; this.eye.set(h[0], h[1] + 0.09, h[2] + 0.06).applyMatrix4(A);
    // The phone lies against the ear, held by whichever hand is nearer to it
    if ((this.phone.visible = this.clip.startsWith('phone') && this.fade > 0.4)) { const J = this.joints, far = (b) => Math.hypot(J[b * 3] - this.eye.x, J[b * 3 + 1] - this.eye.y, J[b * 3 + 2] - this.eye.z), s = far(17) < far(9) ? -1 : 1; this.phone.matrix.copy(A).multiply(M.makeTranslation(h[0] + s * 0.092, h[1] + 0.035, h[2] + 0.035)).multiply(B.makeRotationFromEuler(E.set(0.55, s * 1.45, 0, 'YXZ'))); this.phone.matrixWorldNeedsUpdate = true; }
    const inf = this.mesh.morphTargetInfluences; if (inf) this.shapes.forEach((n, i) => { const v = this.F[n]; inf[i] = v < 0.004 ? 0 : v; });
  }

  // Where the face is in the world
  face(v = new THREE.Vector3()) { this.root.updateMatrixWorld(); return v.copy(this.eye).applyMatrix4(this.root.matrixWorld); }
  dispose() { this.root.removeFromParent(); this.sk.dispose(); this.phone.geometry.dispose(); this.phone.material.dispose(); for (const m of this.mesh.material) m.dispose(); }
}
const T1 = new THREE.Matrix4();
function read(P, b, f, Q, T) {
  const i = Math.floor(f), k = f - i, R = P.rows, w = P.bones * 7, o = i * w + b * 7, p = Math.min(P.frames - 1, i + 1) * w + b * 7, sg = R[o] * R[p] + R[o + 1] * R[p + 1] + R[o + 2] * R[p + 2] + R[o + 3] * R[p + 3] < 0 ? -1 : 1, m = (j, s) => R[o + j] + (R[p + j] * s - R[o + j]) * k;
  Q.set(m(0, sg), m(1, sg), m(2, sg), m(3, sg)).normalize(); T.set(m(4, 1) * K, m(5, 1) * K, m(6, 1) * K);
}
