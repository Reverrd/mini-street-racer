// Draws civilian traffic. Every sedan is one drawing with many places, every van another, so a full road costs little more than an
// empty one. Each vehicle still has its own colour, its own brake lights and indicators, and its own dents.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { VEHICLES, WHEELS } from '../data/traffic.js';
import { civilian } from './assets.js';
import { parts } from './carModel.js';
import { fresh } from './crowd.js';
import { light, keepMask } from './kit.js';
import { glowTexture } from './util.js';

export const modelsFor = (traffic) => [...new Set(traffic.mix.map(([k]) => VEHICLES[k].model))];
export const loadTraffic = async (traffic) => (traffic ? Object.fromEntries(await Promise.all(modelsFor(traffic).map(async (m) => [m, await civilian(m)]))) : null);

// front and rear: how far each end is pushed in, 0 to 1
const VERT = 'attribute vec2 iHurt; attribute vec4 iLamp; varying vec4 vI; varying float vHurt;', MAIN = `vI = iLamp; {
  float L = iLamp.w, f = smoothstep( L - 1.1, L, position.z ) * iHurt.x, r = smoothstep( L - 1.1, L, -position.z ) * iHurt.y, n = .5 + .5 * sin( position.x * 6.7 + position.y * 5.1 + 1.3 ) * sin( position.z * 5.3 + position.y * 8.7 );
  transformed.z += r * ( .06 + .3 * n ) - f * ( .06 + .3 * n ); transformed.y += ( f + r ) * .09 * sin( position.z * 9.1 + position.x * 4.3 ); vHurt = max( f, r ); }`;
const o = new THREE.Object3D(), M = new THREE.Matrix4(), W = new THREE.Matrix4(), W2 = new THREE.Matrix4(), col = new THREE.Color(), v3 = new THREE.Vector3();

export class TrafficView {
  constructor(view, files) {
    const { q, look } = view; this.view = view; this.list = view.race.traffic.list; this.q = q; this.sets = {}; this.mats = []; this.group = new THREE.Group(); view.scene.add(this.group); const n = this.list.length, kit = { ao: true, vert: VERT, vertMain: MAIN };
    const mat = (m) => { this.mats.push(m); return m; }, street = look.lampPow > 0 ? 'totalEmissiveRadiance += diffuseColor.rgb * uLampCol * .012;' : '';
    this.paint = mat(light(q.coat ? new THREE.MeshPhysicalMaterial({ roughness: 0.4, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.06 }) : new THREE.MeshStandardMaterial({ roughness: 0.26, metalness: 0.3 }), { ...kit, frag: 'varying float vHurt;', color: 'diffuseColor.rgb *= 1. - .35 * vHurt;', normal: 'if ( vHurt > .05 ) normal = normalize( mix( normal, normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) ), min( .8, vHurt * 1.4 ) ) );', glow: street }));
    this.detail = mat(light(new THREE.MeshStandardMaterial({ vertexColors: true }), { ...kit, vert: `${VERT} attribute vec2 rm; varying vec2 vRm;`, vertMain: `vRm = rm; ${MAIN}`, frag: 'varying vec2 vRm;', surface: 'roughnessFactor = vRm.x; metalnessFactor = vRm.y;', glow: street }));
    this.wheel = mat(light(new THREE.MeshStandardMaterial({ vertexColors: true }), { ao: true, vert: 'attribute vec2 rm; varying vec2 vRm;', vertMain: 'vRm = rm;', frag: 'varying vec2 vRm;', surface: 'roughnessFactor = vRm.x; metalnessFactor = vRm.y;' }));
    this.glass = mat(light(new THREE.MeshStandardMaterial({ color: '#0b0f13', roughness: 0.05, transparent: true, opacity: 0.78, depthWrite: false, envMapIntensity: 1.2 }), { ...kit, vert: `${VERT} attribute float clear; varying float vClear;`, vertMain: `vClear = clear; ${MAIN}`, frag: 'varying float vClear;', color: 'diffuseColor.a = mix( diffuseColor.a, .1, vClear );' }));
    // iLamp: brakes, left indicator, right indicator, half the length. The model's own left is +x
    this.lamp = mat(light(new THREE.MeshStandardMaterial({ color: '#221d1d', roughness: 0.3 }), { ...kit, head: false, vert: `${VERT} attribute float lamp; varying float vLamp, vSide;`, vertMain: `vLamp = lamp; vSide = position.x; ${MAIN}`, frag: 'varying vec4 vI; varying float vLamp, vSide, vHurt;',
      glow: `totalEmissiveRadiance += step( vHurt, .55 ) * ( vLamp < .5 ? vec3( 4.6, 4.7, 4.9 ) * ${look.head > 1 || look.lampPow > 0 ? '1.' : '.4'} : vLamp < 1.5 ? vec3( 4.6, .1, .06 ) * ( .22 + vI.x * 1.4 ) : vec3( 5., 1.7, .1 ) * ( vSide > 0. ? vI.y : vI.z ) );` }));
    const inst = (geo, m, count, cast) => { const g = geo.clone(); g.userData = {}; const im = new THREE.InstancedMesh(g, m, count); im.frustumCulled = false; im.castShadow = !!cast && q.shadow > 0; im.count = 0; this.group.add(im); return im; };
    for (const [id, scene] of Object.entries(files)) {
      if (!scene) continue; const p = parts(scene), body = p.body && p.seats?.detail && p.body.detail ? { ...p.body, detail: mergeGeometries([p.body.detail, p.seats.detail]) } : p.body, hurt = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2), lamps = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), hurtF = hurt.clone(), lampF = lamps.clone();
      const make = (part, cast, h, l) => [['paint', this.paint, 1], ['detail', this.detail, 1], ['lamps', this.lamp, 0], ['glass', this.glass, 0]].filter(([k]) => part?.[k]).map(([k, m, c]) => { const im = inst(part[k], m, n, cast && c); im.geometry.setAttribute('iHurt', h); im.geometry.setAttribute('iLamp', l); if (k === 'glass') im.renderOrder = 2; else im.receiveShadow = true; if (k === 'paint') im.setColorAt(0, col); return im; });
      const wheel = p.wheel?.detail && p.brake?.detail ? mergeGeometries([p.wheel.detail, p.brake.detail]) : p.wheel?.detail; // brakes turn with the wheel: too small to notice here
      this.sets[id] = { near: make(body, false, hurt, lamps), far: make(p.far || p.body, true, hurtF, lampF), hurt, lamps, hurtF, lampF, wheelNear: wheel && inst(wheel, this.wheel, n * 4), wheelFar: p.wheelFar?.detail && inst(p.wheelFar.detail, this.wheel, n * 4), n: 0, f: 0, wn: 0, wf: 0 };
    }
    // Shadows on the ground, and the lit sign on a taxi's roof
    this.blob = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat(keepMask(new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }))), n); this.blob.renderOrder = 1; this.blob.frustumCulled = false; this.group.add(this.blob);
    this.sign = new THREE.InstancedMesh(new THREE.BoxGeometry(0.62, 0.15, 0.2), mat(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.05, 0.35) })), n); this.sign.frustumCulled = false; this.group.add(this.sign); this.state = this.list.map(() => ({ spin: 0, pitch: 0, vp: 0, steer: 0, lastV: 0, front: 0, rear: 0, ver: -1 })); this.near = Math.max(16, q.carNear * 1.2);
  }

  // Lamps seen from far off, for the glow round them. Handed to the effects with the racers'
  glows(add) { const cam = this.view.camera.position, blink = Math.sin(this.view.t * 10.5) > 0; for (const v of this.list) { if (!v.on) continue; const dx = cam.x - v.x, dz = cam.z - v.z, d = Math.hypot(dx, dz) || 1; if (d > 260) continue; const s = Math.sin(v.h), c = Math.cos(v.h), f = (dx * s + dz * c) / d, front = f > 0, z = front ? v.hl : -v.hl; for (const sx of [-0.75, 0.75]) { const amber = blink && (v.hazard || v.blink * sx < 0); add(v.x + s * z + c * sx * v.hw, v.y + (v.mass > 2 ? 0.9 : 0.72), v.z + c * z - s * sx * v.hw, Math.max(0, Math.abs(f) - 0.25) ** 2 * Math.min(1, d / 9), front, v.braking, amber); } } }

  update(dt) {
    const cam = this.view.camera, P = cam.position, dir = cam.getWorldDirection(v3), S = Object.values(this.sets), env = this.view.world.probeAt(this.view.race.player.s); if (env !== this.env) { this.env = env; for (const m of this.mats.slice(0, 4)) { m.envMap = env; m.envMapIntensity = this.view.look.env * (m === this.glass ? 1.2 : 1); } }
    for (const s of S) s.n = s.f = s.wn = s.wf = 0; let b = 0, t = 0; const blink = Math.sin(this.view.t * 10.5) > 0 ? 1 : 0;
    this.list.forEach((v, i) => {
      const A = this.state[i]; if (!v.on) return; const set = this.sets[v.K.model]; if (!set) return; const dx = v.x - P.x, dz = v.z - P.z, d = Math.hypot(dx, dz), [R, wz, hub] = WHEELS[v.K.model];
      if (A.ver !== v.ver) Object.assign(A, { ver: v.ver, front: 0, rear: 0, pitch: 0, vp: 0, lastV: v.speed }); A.spin += (v.speed / R) * dt; const acc = (v.speed - A.lastV) / Math.max(dt, 1e-3); A.lastV = v.speed; A.vp += (81 * (-Math.max(-10, Math.min(5, acc)) * 0.0042 - A.pitch) - 8 * A.vp) * Math.min(dt, 0.03); A.pitch += A.vp * Math.min(dt, 0.03); A.steer += (Math.max(-0.5, Math.min(0.5, (v.curv * v.dir * 5 + (v.latV * v.dir) / Math.max(5, v.speed)) * (v.out ? 0 : 1))) - A.steer) * Math.min(1, dt * 6);
      if (d > 30 && dx * dir.x + dz * dir.z < -v.hl - 6) return; const near = d < this.near, k = near ? set.n++ : set.f++;
      o.position.set(v.x, v.y, v.z); o.rotation.set(-Math.atan(v.grade || 0), v.h, 0, 'YXZ'); o.updateMatrix(); W.copy(o.matrix); o.position.set(0, 0, 0); o.rotation.set(A.pitch, 0, v.roll + Math.sin(this.view.t * 9 + i * 2) * Math.min(1, v.speed / 20) * 0.0025); o.updateMatrix(); M.multiplyMatrices(W, o.matrix);
      const list = near ? set.near : set.far; for (const im of list) im.setMatrixAt(k, M); if (list[0].instanceColor) list[0].setColorAt(k, col.set(v.paint));
      (near ? set.hurt : set.hurtF).setXY(k, A.front, A.rear); (near ? set.lamps : set.lampF).setXYZW(k, v.braking ? 1 : 0, blink * (v.hazard || v.blink < 0 ? 1 : 0), blink * (v.hazard || v.blink > 0 ? 1 : 0), v.hl);
      const w = near ? set.wheelNear : set.wheelFar || set.wheelNear; if (w && d < 130) for (let a = 0; a < 2; a++) for (const sx of [-1, 1]) { o.position.set(sx * hub[a], R, wz[a]); o.rotation.set(0, (sx < 0 ? Math.PI : 0) - (a ? 0 : A.steer), 0); o.updateMatrix(); W2.multiplyMatrices(W, o.matrix); M.makeRotationX(sx * A.spin); W2.multiply(M); w.setMatrixAt(near ? set.wn++ : set.wf++, W2); }
      if (d < 160) { o.position.set(0, 0.04, 0); o.rotation.set(0, 0, 0); o.scale.set(v.hw * 3.1, 1, v.hl * 2.55); o.updateMatrix(); o.scale.setScalar(1); this.blob.setMatrixAt(b++, M.multiplyMatrices(W, o.matrix)); }
      if (v.K.sign) { o.position.set(0, 1.52, -0.1); o.rotation.set(0, 0, 0); o.updateMatrix(); this.sign.setMatrixAt(t++, M.multiplyMatrices(W, o.matrix)); }
    });
    const send = (im, n) => { if (!im || (!n && !im.count)) return; im.count = n; im.visible = n > 0; fresh(im.instanceMatrix, n); if (im.instanceColor) fresh(im.instanceColor, n); };
    for (const s of S) { for (const im of s.near) send(im, s.n); for (const im of s.far) send(im, s.f); if (s.wheelFar) { send(s.wheelNear, s.wn); send(s.wheelFar, s.wf); } else send(s.wheelNear, s.wn + s.wf); fresh(s.hurt, s.n); fresh(s.lamps, s.n); fresh(s.hurtF, s.f); fresh(s.lampF, s.f); } send(this.blob, b); send(this.sign, t);
  }

  dent(v, front, k) { const A = this.state[v.k]; if (front) A.front = Math.min(1, A.front + k); else A.rear = Math.min(1, A.rear + k); }
  dispose() { this.group.removeFromParent(); this.group.traverse((x) => { if (x.isInstancedMesh) { x.geometry.dispose(); x.dispose(); } }); for (const m of this.mats) m.dispose(); }
}
