// Turns a vehicle .glb into a car the race can drive: paint, glass, lights that work, wheels and suspension.
// Parts are found by name, so a replacement model only has to follow the names in ASSETS.md.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { light, keepMask } from './kit.js';
import { glowTexture } from './util.js';

const LAMP = { headlight: 0, taillight: 1, indicator: 2 };
const cache = new Map();
const attr = (n, size, fn) => { const a = new Float32Array(n * size); for (let i = 0; i < n; i++) fn(a, i * size); return new THREE.BufferAttribute(a, size); };

// Sort one named part of the model into paint, glass, lamps and "detail" (everything else, drawn in one go)
function sortPart(node, root) {
  const out = { paint: [], glass: [], lamps: [], detail: [], own: [] };
  if (!node) return null;
  const inv = new THREE.Matrix4().copy(node === root ? root.matrixWorld : node.matrixWorld).invert();
  node.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material, name = (m.name || '').toLowerCase().replace(/\.\d+$/, '');
    let g = o.geometry.clone(); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (m.map && !(name in LAMP)) { out.own.push({ g, m }); return; }
    const n = g.attributes.position.count, c = g.attributes.color, clean = new THREE.BufferGeometry();
    clean.setAttribute('position', g.attributes.position); clean.setAttribute('normal', g.attributes.normal); clean.setIndex(g.index || [...Array(n).keys()]);
    clean.setAttribute('ao', attr(n, 1, (a, i) => { a[i] = c ? c.getX(i) : 1; }));
    if (name === 'paint') return out.paint.push(clean);
    if (name === 'glass' || name === 'lens') { clean.setAttribute('clear', attr(n, 1, (a, i) => { a[i] = name === 'lens' ? 1 : 0; })); return out.glass.push(clean); }
    if (name in LAMP) { clean.setAttribute('lamp', attr(n, 1, (a, i) => { a[i] = LAMP[name]; })); return out.lamps.push(clean); }
    clean.setAttribute('color', attr(n, 3, (a, i) => m.color.toArray(a, i)));
    clean.setAttribute('rm', attr(n, 2, (a, i) => { a[i] = m.roughness; a[i + 1] = m.metalness; }));
    out.detail.push(clean);
  });
  for (const k of ['paint', 'glass', 'lamps', 'detail']) {
    const list = out[k];
    out[k] = list.length ? (list.length > 1 ? mergeGeometries(list) : list[0]) : null;
    if (out[k]) out[k].userData.shared = true;
  }
  return out;
}

function parts(scene) {
  if (cache.has(scene)) return cache.get(scene);
  const find = (n) => scene.getObjectByName(n), body = find('body');
  const p = { body: sortPart(body || scene, scene), far: sortPart(find('body_lod1'), scene), wheel: sortPart(find('wheel'), scene), wheelFar: sortPart(find('wheel_lod1'), scene), brake: sortPart(find('brake'), scene) };
  cache.set(scene, p);
  return p;
}

// Used only if every vehicle file is missing, so the race can still be driven
let spare;
function standIn() {
  if (spare) return spare;
  spare = new THREE.Group(); const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.7, 2.6, 6, 14).rotateX(Math.PI / 2).translate(0, 0.75, 0), new THREE.MeshStandardMaterial({ name: 'paint' })); b.name = 'body';
  const w = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 20).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ name: 'rubber', color: '#111' })); w.name = 'wheel';
  spare.add(b, w); spare.updateMatrixWorld(true); return spare;
}

const blobGeo = new THREE.PlaneGeometry(2.9, 5.6).rotateX(-Math.PI / 2); blobGeo.userData.shared = true;

export class CarModel {
  // q: a level from quality.js. opts.lamps: lit by street lamps. opts.studio: extra paint sparkle up close
  constructor(scene, spec, paint, q, { stripe = null, lamps = false, studio = false, shadow = true, player = false } = {}) {
    this.spec = spec; this.q = q; this.player = player;
    const p = (this.parts = parts(scene || standIn())), S = spec.shape;
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    this.lampPos = [new THREE.Vector3(0, -999, 0), new THREE.Vector3(0, -999, 0)];
    const carLamp = { uCarLamp: { value: this.lampPos } }, kit = { lamps: lamps ? 'car' : 0, lampCount: q.lamps > 1 ? 2 : 1, ao: true, head: !player && !studio };
    this.stripe = { value: new THREE.Color(stripe || paint) }; this.striped = { value: stripe ? 1 : 0 };
    this.level = { value: new THREE.Vector3(1, 0.4, 0) };

    const P = { color: paint, metalness: 0.45, roughness: 0.38, envMapIntensity: 1 };
    this.paintMat = light(q.coat ? new THREE.MeshPhysicalMaterial({ ...P, clearcoat: 1, clearcoatRoughness: 0.035 }) : new THREE.MeshStandardMaterial({ ...P, roughness: 0.22, metalness: 0.35 }), { ...kit,
      uniforms: { ...carLamp, uStripe: this.stripe, uStriped: this.striped }, vert: 'varying vec3 vObj, vObjN;', vertMain: 'vObj = position; vObjN = normal;',
      frag: 'varying vec3 vObj, vObjN; uniform vec3 uStripe; uniform float uStriped;',
      color: `{ float e = fwidth( vObj.x ) + .001, x = abs( vObj.x ); float s = smoothstep( .085 - e, .085 + e, x ) * ( 1. - smoothstep( .29 - e, .29 + e, x ) ) * smoothstep( .1, .35, vObjN.y + step( 1.3, abs( vObj.z ) ) * .3 ) * step( .5, vObj.y ); diffuseColor.rgb = mix( diffuseColor.rgb, uStripe, s * uStriped ); }`,
      normal: q.normals ? `{ float d = length( vViewPosition ), k = .055 * ( 1. - smoothstep( ${studio ? '6., 14.' : '3., 9.'}, d ) ); vec2 c = floor( vObj.xz * 420. ) + floor( vObj.y * 420. ); normal = normalize( normal + ( vec3( kh( c ), kh( c + 3.7 ), kh( c + 8.1 ) ) - .5 ) * k ); }` : '' });
    this.glassMat = light(new THREE.MeshStandardMaterial({ color: '#0a0d10', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.72, depthWrite: false, envMapIntensity: 1.25 }), { ...kit, uniforms: carLamp, vert: 'attribute float clear; varying float vClear;', vertMain: 'vClear = clear;', frag: 'varying float vClear;',
      color: 'diffuseColor.a = mix( diffuseColor.a, .10, vClear );', end: '{ float f = pow( 1. - abs( dot( normalize( vViewPosition ), normal ) ), 3. ); gl_FragColor.a = mix( gl_FragColor.a, 1., f * .8 ); }' });
    this.detailMat = light(new THREE.MeshStandardMaterial({ vertexColors: true }), { ...kit, uniforms: carLamp, vert: 'attribute vec2 rm; varying vec2 vRm;', vertMain: 'vRm = rm;', frag: 'varying vec2 vRm;', surface: 'roughnessFactor = vRm.x; metalnessFactor = vRm.y;' });
    this.lampMat = light(new THREE.MeshStandardMaterial({ color: '#222', roughness: 0.3 }), { ...kit, lamps: 0, head: false, uniforms: { uLevel: this.level }, vert: 'attribute float lamp; varying float vLamp;', vertMain: 'vLamp = lamp;', frag: 'varying float vLamp; uniform vec3 uLevel;',
      glow: 'totalEmissiveRadiance += vLamp < .5 ? vec3( 5.5, 5.7, 6. ) * uLevel.x : vLamp < 1.5 ? vec3( 5., .10, .06 ) * uLevel.y : vec3( 5., 1.7, .1 ) * uLevel.z;' });
    this.mats = [this.paintMat, this.glassMat, this.detailMat, this.lampMat];
    // The shadow is cast by the light version of the car: same outline, a sixth of the work
    const proxy = shadow && q.shadow > 0 && !studio && p.far && p.wheelFar; this.castMat = proxy ? new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }) : null; if (proxy) this.mats.push(this.castMat);

    this.near = this.build(p.body, !proxy); this.body.add(this.near); if (proxy) this.body.add(this.caster(p.far));
    this.far = p.far ? this.build(p.far, false) : null;
    if (this.far) { this.far.visible = false; this.body.add(this.far); }
    this.wheels = [];
    S.wheelZ.forEach((wz, i) => { for (const sx of [-1, 1]) {
      const hub = new THREE.Group(), w = new THREE.Group(), side = new THREE.Group();
      hub.position.set(sx * S.hubX[i], S.wheelR, wz); if (sx < 0) side.rotation.y = Math.PI; // the model is a right-hand wheel facing +x
      const near = this.build(p.wheel, !proxy), far = p.wheelFar ? this.build(p.wheelFar, false) : null;
      w.add(near); if (proxy) w.add(this.caster(p.wheelFar)); if (far) { far.visible = false; w.add(far); }
      side.add(w); if (p.brake) side.add(this.build(p.brake, false)); hub.add(side); this.root.add(hub);
      this.wheels.push({ hub, w, near, far, sx, front: i === 0, y: 0 });
    } });
    if (shadow) {
      this.blob = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({ map: glowTexture(), color: '#000', transparent: true, opacity: q.shadow ? 0.72 : 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
      keepMask(this.blob.material); this.blob.position.y = 0.035; this.blob.renderOrder = 1; this.root.add(this.blob); this.mats.push(this.blob.material);
    }
    this.spin = 0; this.roll = 0; this.pitch = 0; this.heave = 0; this.vr = 0; this.vp = 0; this.vh = 0; this.lastV = 0; this.lastH = null; this.ax = 0; this.ay = 0; this.brake = 0;
  }

  build(p, cast) {
    const g = new THREE.Group(); if (!p) return g;
    for (const [geo, mat, shade] of [[p.paint, this.paintMat, 1], [p.detail, this.detailMat, 1], [p.lamps, this.lampMat, 0], [p.glass, this.glassMat, 0]]) if (geo) {
      const m = new THREE.Mesh(geo, mat); m.castShadow = !!(cast && shade); m.receiveShadow = !!shade; if (mat === this.glassMat) m.renderOrder = 2; g.add(m);
    }
    for (const o of p.own) { const m = new THREE.Mesh(o.g, o.m); m.castShadow = cast; m.receiveShadow = true; g.add(m); }
    return g;
  }

  caster(p) { const g = new THREE.Group(); for (const geo of [p.paint, p.detail]) if (geo) { const m = new THREE.Mesh(geo, this.castMat); m.castShadow = true; g.add(m); } return g; }

  setEnv(env, k = 1) { for (const m of [this.paintMat, this.glassMat, this.detailMat]) { m.envMap = env; m.envMapIntensity = k * (m === this.glassMat ? 1.2 : 1); } }

  // Swap to the light version when the car is small on screen
  detail(dist) {
    const far = dist > this.q.carNear && !!this.far;
    if (far === this.isFar) return; this.isFar = far;
    this.near.visible = !far; this.far && (this.far.visible = far);
    for (const w of this.wheels) if (w.far) { w.near.visible = !far; w.far.visible = far; }
  }

  update(c, dt) {
    const S = this.spec.shape;
    this.spin += (c.speed / S.wheelR) * dt;
    // Suspension: weight shifts from the real acceleration, held by a spring and damper on each axis
    const v = c.speed || 0, h = c.h ?? 0, turn = this.lastH == null ? 0 : Math.atan2(Math.sin(h - this.lastH), Math.cos(h - this.lastH)) / Math.max(dt, 0.001);
    const k = 1 - Math.exp(-14 * dt), lim = (x, m) => Math.max(-m, Math.min(m, x));
    this.ax += (lim((v - this.lastV) / Math.max(dt, 0.001), 40) - this.ax) * k; this.ay += (lim(v * turn, 34) - this.ay) * k; this.lastV = v; this.lastH = h;
    const rough = c.offroad && Math.abs(v) > 5 ? 1 : 0.12, bump = Math.min(1, Math.abs(v) / 30) * rough * (Math.random() - 0.5);
    const spring = (x, vel, target, w, z) => vel + (w * w * (target - x) - 2 * z * w * vel) * dt;
    const n = dt > 0.02 ? 2 : 1; dt /= n;
    for (let i = 0; i < n; i++) {
      this.vp = spring(this.pitch, this.vp, -this.ax * 0.00145, 11, 0.42); this.pitch += this.vp * dt;
      this.vr = spring(this.roll, this.vr, this.ay * 0.0022, 10, 0.45); this.roll += this.vr * dt;
      this.vh = spring(this.heave, this.vh, bump * 0.09, 13, 0.4); this.heave += this.vh * dt;
    }
    this.body.rotation.set(this.pitch, 0, this.roll); this.body.position.y = lim(this.heave, 0.05);
    for (const q of this.wheels) {
      q.w.rotation.x = q.sx * this.spin;
      if (q.front) q.hub.rotation.y = -(c.steer || 0) * 0.42 + (c.drifting ? c.slip * 0.8 : 0);
      q.hub.rotation.z = -this.roll * 0.35;
      q.hub.position.y = S.wheelR + lim(this.heave * 0.4 + (rough > 0.5 ? (Math.random() - 0.5) * 0.02 : 0), 0.03);
    }
    this.brake += ((c.braking ? 1 : 0) - this.brake) * (1 - Math.exp(-22 * dt * n));
    this.level.value.set(this.headOn ?? 1, 0.28 + this.brake * 1.5, this.hazard ? (Math.sin(performance.now() * 0.011) > 0 ? 1 : 0) : 0.02);
  }

  setPaint(color, stripe) { this.paintMat.color.set(color); if (stripe) { this.stripe.value.set(stripe); this.striped.value = 1; } }

  dispose() { for (const m of this.mats) m.dispose(); this.root.removeFromParent(); }
}
