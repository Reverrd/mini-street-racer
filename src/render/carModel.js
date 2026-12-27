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

// A plain figure for every car but the player's: just enough of a person to see through tinted glass
function figure(seats, glass) {
  seats.computeBoundingBox(); glass.computeBoundingBox(); const wz = seats.boundingBox.max.z - 0.5, x = 0.36, y = Math.min(1.2, glass.boundingBox.max.y - 0.2) - 0.02, z = wz - 0.44, by = y - 0.28, V = (...a) => new THREE.Vector3(...a);
  const limb = (a, b, r) => { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r * 0.8, r, d.length(), 7, 1); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); const m = a.clone().add(b).multiplyScalar(0.5); return g.translate(m.x, m.y, m.z); };
  const skin = '#8a5f49', cloth = '#1d2027', hair = '#15110f', list = [[new THREE.SphereGeometry(0.098, 12, 10).scale(0.86, 1.22, 1).translate(x, y, z), skin], [new THREE.SphereGeometry(0.106, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(0.9, 1.2, 1.02).rotateX(-0.35).translate(x, y + 0.012, z - 0.012), hair], [new THREE.CylinderGeometry(0.05, 0.06, 0.14, 8).translate(x, y - 0.15, z - 0.02), skin],
    [new THREE.CapsuleGeometry(0.13, 0.3, 4, 12).scale(1.45, 1, 0.85).rotateX(0.2).translate(x, by - 0.16, z - 0.08), cloth]];
  for (const s of [-1, 1]) { const a = V(x + s * 0.18, by - 0.02, z - 0.05), e = V(x + s * 0.25, by - 0.27, z + 0.13), h = V(x + s * 0.17, by - 0.12, wz - 0.04); list.push([limb(a, e, 0.055), cloth], [limb(e, h, 0.045), cloth], [new THREE.SphereGeometry(0.045, 7, 6).translate(h.x, h.y, h.z), skin]); }
  const out = mergeGeometries(list.map(([g, c]) => { const n = g.attributes.position.count, k = new THREE.Color(c); g.deleteAttribute('uv'); g.setAttribute('ao', attr(n, 1, (a, i) => { a[i] = 0.8; })); g.setAttribute('color', attr(n, 3, (a, i) => k.toArray(a, i))); g.setAttribute('rm', attr(n, 2, (a, i) => { a[i] = 0.8; a[i + 1] = 0; })); return g; }));
  if (seats.index && !(seats.index.array instanceof Uint16Array)) out.setIndex(new THREE.BufferAttribute(Uint32Array.from(out.index.array), 1));
  return mergeGeometries([seats, out]);
}
// The shade baked into the bodywork is measured corner by corner and comes out blotchy. Average it with its neighbours.
function smooth(g) {
  const P = g.attributes.position.array, a = g.attributes.ao.array, n = a.length, I = g.index.array, ids = new Map(), at = new Int32Array(n); let m = 0;
  for (let i = 0; i < n; i++) { const k = `${Math.round(P[i * 3] * 2e3)},${Math.round(P[i * 3 + 1] * 2e3)},${Math.round(P[i * 3 + 2] * 2e3)}`; let j = ids.get(k); if (j === undefined) ids.set(k, (j = m++)); at[i] = j; }
  let v = new Float32Array(m), c = new Float32Array(m); for (let i = 0; i < n; i++) { v[at[i]] += a[i]; c[at[i]]++; } for (let j = 0; j < m; j++) v[j] /= c[j];
  for (let go = 0; go < 4; go++) { const s = v.slice(); c.fill(1); for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { const p = at[I[t + e]], q = at[I[t + ((e + 1) % 3)]]; s[p] += v[q]; s[q] += v[p]; c[p]++; c[q]++; } for (let j = 0; j < m; j++) s[j] /= c[j]; v = s; }
  for (let i = 0; i < n; i++) a[i] = v[at[i]];
}

export function parts(scene) {
  if (cache.has(scene)) return cache.get(scene);
  const find = (n) => scene.getObjectByName(n), body = find('body');
  const p = { body: sortPart(body || scene, scene), far: sortPart(find('body_lod1'), scene), wheel: sortPart(find('wheel'), scene), wheelFar: sortPart(find('wheel_lod1'), scene), brake: sortPart(find('brake'), scene), seats: sortPart(find('seats'), scene), inside: sortPart(find('inside'), scene), steer: sortPart(find('steer'), scene) };
  if (p.body?.paint) smooth(p.body.paint);
  if (p.seats?.detail && p.body?.glass) { p.seats.detail = figure(p.seats.detail, p.body.glass); p.seats.detail.userData.shared = true; }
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

// Dents are made in the shader from six numbers (see src/game/smash.js), so every car shares one shape and damage costs next to nothing.
const CRUSH = { vert: 'uniform float uDmg[ 6 ]; uniform vec2 uEnds; varying float vDent;', main: `{
  vec3 p = position; float left = smoothstep( -.55, .55, p.x ), f = smoothstep( uEnds.x - 1.25, uEnds.x, p.z ) * mix( uDmg[ 1 ], uDmg[ 0 ], left ), r = ( 1. - smoothstep( uEnds.y, uEnds.y + 1.25, p.z ) ) * mix( uDmg[ 3 ], uDmg[ 2 ], left );
  float mid = 1. - smoothstep( .5, 2., abs( p.z ) ), low = 1. - .75 * smoothstep( .75, 1.15, p.y ), a = smoothstep( .5, .95, p.x ) * uDmg[ 4 ] * mix( .12, 1., mid ) * low, b = smoothstep( .5, .95, -p.x ) * uDmg[ 5 ] * mix( .12, 1., mid ) * low;
  float n = .5 + .5 * sin( p.x * 6.7 + p.y * 5.1 + 1.3 ) * sin( p.z * 5.3 + p.y * 8.7 ), n2 = sin( p.z * 9.1 + p.x * 4.3 ) * sin( p.x * 7.9 + 2. ), n3 = .5 + .5 * sin( p.z * 4.1 + p.y * 9.3 + .7 );
  transformed.z += r * ( .08 + .34 * n ) - f * ( .08 + .36 * n ); transformed.x += b * ( .03 + .19 * n3 ) - a * ( .03 + .19 * n3 );
  transformed.y += ( f + r ) * ( .085 * n2 * smoothstep( .5, .8, p.y ) - .09 * n * ( 1. - smoothstep( .3, .55, p.y ) ) ); vDent = max( max( f, r ), max( a, b ) ); }` };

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
    // Damage: how crushed each part is, and the state of each window
    const hurt = { uDmg: { value: [0, 0, 0, 0, 0, 0] }, uGlass: { value: new THREE.Vector4(0, 0, 0, 0) }, uEnds: { value: new THREE.Vector2(S.wheelZ[0] + 0.85, S.wheelZ[1] - 0.85) } }; this.hurt = hurt; this.hurtVer = 0;

    const P = { color: paint, metalness: 0.45, roughness: 0.38, envMapIntensity: 1 };
    this.paintMat = light(q.coat ? new THREE.MeshPhysicalMaterial({ ...P, clearcoat: 1, clearcoatRoughness: 0.035 }) : new THREE.MeshStandardMaterial({ ...P, roughness: 0.22, metalness: 0.35 }), { ...kit,
      uniforms: { ...carLamp, ...hurt, uStripe: this.stripe, uStriped: this.striped }, vert: `${CRUSH.vert} varying vec3 vObj, vObjN;`, vertMain: `vObj = position; vObjN = normal; ${CRUSH.main}`,
      frag: 'varying float vDent; varying vec3 vObj, vObjN; uniform vec3 uStripe; uniform float uStriped;',
      color: `{ float e = fwidth( vObj.x ) + .001, x = abs( vObj.x ); float s = smoothstep( .085 - e, .085 + e, x ) * ( 1. - smoothstep( .29 - e, .29 + e, x ) ) * smoothstep( .1, .35, vObjN.y + step( 1.3, abs( vObj.z ) ) * .3 ) * step( .5, vObj.y ); diffuseColor.rgb = mix( diffuseColor.rgb, uStripe, s * uStriped );
        if ( vDent > .02 ) { float where = smoothstep( .35, .75, kn( vObj.zy * vec2( 1.7, 2.6 ) + 9. ) * .7 + vDent * .45 ), line = kn( vObj.zy * vec2( 3.2, 120. ) + vObj.x * 11. ), fine = kn( vObj.zy * vec2( 9., 230. ) + 40. ); float s = where * max( smoothstep( .66, .74, line ), .6 * smoothstep( .70, .78, fine ) ) * min( 1., vDent * 2.2 ); diffuseColor.rgb = mix( diffuseColor.rgb, mix( vec3( .05 ), vec3( .42, .43, .45 ), fine ), s ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .035, .033, .03 ), where * vDent * .38 ); diffuseColor.rgb *= 1. - vDent * .28; } }`, // scraped to bare metal, and grubby
      normal: `if ( vDent > .03 ) normal = normalize( mix( normal, normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) ), min( .85, vDent * 1.6 ) ) );` + (q.normals ? `{ float d = length( vViewPosition ), k = .055 * ( 1. - smoothstep( ${studio ? '6., 14.' : '3., 9.'}, d ) ); vec2 c = floor( vObj.xz * 420. ) + floor( vObj.y * 420. ); normal = normalize( normal + ( vec3( kh( c ), kh( c + 3.7 ), kh( c + 8.1 ) ) - .5 ) * k ); }` : ''),
      glow: '{ float fl = 1. - abs( dot( normal, normalize( vViewPosition ) ) ); diffuseColor.rgb *= mix( vec3( 1.14 ), vec3( .6, .56, .66 ), fl * fl ); }' }); // metallic paint: bright where it faces you, deep where it turns away
    this.glassMat = light(new THREE.MeshStandardMaterial({ color: '#0a0d10', roughness: 0.04, metalness: 0, transparent: true, opacity: player || studio ? 0.26 : 0.6, depthWrite: false, envMapIntensity: 1.25 }), { ...kit, uniforms: { ...carLamp, ...hurt }, vert: `${CRUSH.vert} attribute float clear; varying float vClear; varying vec3 vObj, vObjN;`, vertMain: `vClear = clear; vObj = position; vObjN = normal; ${CRUSH.main}`,
      // Broken glass: a web of cracks first; then gone, but for splinters left in the frame
      frag: `varying float vClear, vDent; varying vec3 vObj, vObjN; uniform vec4 uGlass; float vCrack = 0.;
        vec3 shards( vec2 p ) { vec2 g = floor( p ), f = fract( p ); float a = 9., b = 9., id = 0.; for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) { vec2 o = vec2( x, y ), q = o + vec2( kh( g + o ), kh( g + o + 17.3 ) ) - f; float d = dot( q, q ); if ( d < a ) { b = a; a = d; id = kh( g + o + 5.1 ); } else b = min( b, d ); } return vec3( sqrt( b ) - sqrt( a ), id, 0. ); }`,
      color: `diffuseColor.a = mix( diffuseColor.a, .10, vClear ); { bool door = abs( vObjN.x ) > .72; float g = door ? ( vObj.x > 0. ? uGlass.z : uGlass.w ) : ( vObjN.z > 0. ? uGlass.x : uGlass.y );
        if ( g > .1 && vClear < .5 ) { vec3 c = shards( ( door ? vObj.zy : vObj.xy ) * ( g > .9 ? 9. : 5.5 ) ); if ( g > .9 && c.y > .13 ) discard; vCrack = 1. - smoothstep( .02, .07, c.x ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .75, .8, .82 ), max( vCrack * .85, g > .9 ? .3 : .06 ) ); diffuseColor.a = max( diffuseColor.a * ( g > .9 ? .6 : 1. ), vCrack * .8 ); } }`,
      end: '{ float f = pow( 1. - abs( dot( normalize( vViewPosition ), normal ) ), 3. ); gl_FragColor.a = mix( gl_FragColor.a, 1., f * .8 ); }' });
    this.detailMat = light(new THREE.MeshStandardMaterial({ vertexColors: true }), { ...kit, uniforms: { ...carLamp, ...hurt }, vert: `${CRUSH.vert} attribute vec2 rm; varying vec2 vRm;`, vertMain: `vRm = rm; ${CRUSH.main}`, frag: 'varying vec2 vRm;', surface: 'roughnessFactor = vRm.x; metalnessFactor = vRm.y;' });
    this.lampMat = light(new THREE.MeshStandardMaterial({ color: '#222', roughness: 0.3 }), { ...kit, lamps: 0, head: false, uniforms: { uLevel: this.level, ...hurt }, vert: `${CRUSH.vert} attribute float lamp; varying float vLamp, vOut;`, vertMain: `vLamp = lamp; ${CRUSH.main} vOut = position.z > 0. ? ( position.x > 0. ? uDmg[ 0 ] : uDmg[ 1 ] ) : ( position.x > 0. ? uDmg[ 2 ] : uDmg[ 3 ] );`, frag: 'varying float vLamp, vOut; uniform vec3 uLevel;',
      glow: 'totalEmissiveRadiance += step( vOut, .5 ) * ( vLamp < .5 ? vec3( 5.5, 5.7, 6. ) * uLevel.x : vLamp < 1.5 ? vec3( 5., .10, .06 ) * uLevel.y : vec3( 5., 1.7, .1 ) * uLevel.z );' });
    this.mats = [this.paintMat, this.glassMat, this.detailMat, this.lampMat];
    // The shadow is cast by the light version of the car: same outline, a sixth of the work
    const proxy = shadow && q.shadow > 0 && !studio && p.far && p.wheelFar; this.castMat = proxy ? new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }) : null; if (proxy) this.mats.push(this.castMat);

    this.near = this.build(p.body, !proxy); this.body.add(this.near); if (proxy) this.body.add(this.caster(p.far));
    // Inside: the player's car has a full cabin and a wheel that turns; the others have seats, seen through darker glass
    const cabin = player || studio ? p.inside : p.seats; this.roof = 1.2; if (cabin) { this.cabin = this.build(cabin, false); this.near.add(this.cabin); const box = new THREE.Box3().setFromObject(this.cabin); this.roof = box.max.y; }
    if (player && p.body.paint) { this.lining = new THREE.Mesh(p.body.paint, light(new THREE.MeshStandardMaterial({ color: '#15161a', roughness: 0.95, side: THREE.BackSide, transparent: true }), { ...kit, vert: 'varying vec3 vObj;', vertMain: 'vObj = position;', frag: 'varying vec3 vObj;', color: `diffuseColor.a = mix( 1., .3, smoothstep( ${(S.wheel[2] - 0.35).toFixed(2)}, ${(S.wheel[2] - 0.05).toFixed(2)}, vObj.z ) );` })); this.lining.renderOrder = 3; this.lining.visible = false; this.mats.push(this.lining.material); this.near.add(this.lining); } // the roof and pillars from the driver's seat
    if ((player || studio) && p.steer && S.wheel) { const lean = new THREE.Group(); this.wheelSpin = new THREE.Group(); lean.position.fromArray(S.wheel); lean.rotation.x = 0.4; this.wheelSpin.add(this.build(p.steer, false)); lean.add(this.wheelSpin); this.near.add(lean); }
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

  // Take on a car's dents, a little at a time so metal is seen to give
  damage(D, dt) { const Z = this.hurt.uDmg.value; let still = true; for (let i = 0; i < 6; i++) { const d = D.zones[i] - Z[i]; if (Math.abs(d) > 0.002) { Z[i] += d * Math.min(1, dt * 22); still = false; } } this.hurt.uGlass.value.fromArray(D.glass); if (still) this.hurtVer = D.ver; }

  update(c, dt) {
    const S = this.spec.shape; if (c.dmg && c.dmg.ver !== this.hurtVer) this.damage(c.dmg, dt);
    this.spin += (c.speed / S.wheelR) * dt;
    // Suspension: weight shifts from the real acceleration, held by a spring and damper on each axis
    const v = c.speed || 0, h = c.h ?? 0, turn = this.lastH == null ? 0 : Math.atan2(Math.sin(h - this.lastH), Math.cos(h - this.lastH)) / Math.max(dt, 0.001);
    const k = 1 - Math.exp(-14 * dt), lim = (x, m) => Math.max(-m, Math.min(m, x));
    this.ax += (lim((v - this.lastV) / Math.max(dt, 0.001), 40) - this.ax) * k; this.ay += (lim(v * turn, 34) - this.ay) * k; this.lastV = v; this.lastH = h;
    const rough = c.offroad && Math.abs(v) > 5 ? 1 : 0.12 + 1.1 * (c.airT ? 0 : c.loose || 0), bump = Math.min(1, Math.abs(v) / 30) * rough * (Math.random() - 0.5);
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
