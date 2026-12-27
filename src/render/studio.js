// The room behind every menu: a dark concrete garage lit by long light panels, one car on polished floor.
import * as THREE from 'three';
import { CarModel } from './carModel.js';
import { vehicle, texture } from './assets.js';
import { SURFACE } from '../data/visualAssets.js';
import { light } from './kit.js';
import { box, part, merge } from './util.js';

const IDLE = { speed: 0, steer: 0, slip: 0, h: 0 };

export class Studio {
  constructor(renderer, q) {
    this.renderer = renderer; this.q = q;
    const s = (this.scene = new THREE.Scene());
    s.background = new THREE.Color('#07080b'); s.fog = new THREE.Fog('#07080b', 14, 34);
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
    // Light panels: seen in the paint as long clean reflections
    const room = new THREE.Scene(), panel = (x, y, z, w, d, rx, rz, k, c = '#ffffff') => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); room.add(m); return m; };
    room.background = new THREE.Color('#0b0d12');
    for (const x of [-3.4, 0, 3.4]) panel(x, 5, 0, 0.7, 11, Math.PI / 2, 0, 15, '#f3f6ff');
    panel(0, 2.2, 9, 12, 1.6, 0, 0, 1.6, '#dfe8ff'); panel(-9, 2, 0, 0.1, 0.1, 0, 0, 1);
    const l = panel(-9, 2.4, 1, 9, 2.6, 0, 0, 3.2, '#ff8a3c'); l.rotation.set(0, Math.PI / 2, 0); const r = panel(9, 2.4, -1, 9, 2.6, 0, 0, 2.2, '#5f8dff'); r.rotation.set(0, Math.PI / 2, 0);
    const fl = panel(0, -0.4, 0, 40, 40, -Math.PI / 2, 0, 0.05); fl.material.color.set('#14161b');
    const pm = new THREE.PMREMGenerator(renderer); this.env = pm.fromScene(room, 0.012).texture; pm.dispose(); room.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    s.environment = this.env; s.environmentIntensity = 0.5;
    const key = new THREE.DirectionalLight('#fff4e4', 2.2); key.position.set(3, 8, 5); key.castShadow = q.shadow > 0;
    key.shadow.mapSize.setScalar(Math.min(2048, q.shadow || 512)); Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 18 }); key.shadow.radius = 6; key.shadow.normalBias = 0.03; s.add(key);
    this.room();
    this.t = 0; this.drop = 0; this.shift = [0, 0]; this.shiftTo = [0, 0]; this.dist = 9.4; this.distTo = 9.4; this.spin = 0;
    this.holder = new THREE.Group(); s.add(this.holder);
  }

  async room() {
    const s = this.scene, load = async (n) => { const o = {}; for (const k of ['color', 'normal', 'orm']) { o[k] = (await texture(`${SURFACE[n]}-${k}.webp`, { srgb: k === 'color', kind: k, aniso: this.q.aniso })); } return o; };
    const conc = await load('concrete');
    const mk = (rep, extra) => { const c = (t) => { const u = t.clone(); u.repeat.set(...rep); u.needsUpdate = true; return u; }; return new THREE.MeshStandardMaterial({ map: c(conc.color), normalMap: c(conc.normal), roughnessMap: c(conc.orm), ...extra }); };
    // Polished floor: slightly see-through over a mirrored car
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), light(mk([14, 14], { color: '#565a62', roughness: 0.5, transparent: true, opacity: 0.9 }), { head: false,
      color: `{ vec2 p = vWorld.xz; float line = 0.; for ( int i = -2; i <= 2; i ++ ) { float x = abs( p.x - float( i ) * 6.2 - 3.1 ); line = max( line, 1. - smoothstep( .05, .065, x ) ); } line *= step( -5.4, p.y ) * step( p.y, 3.2 ) * ( .55 + .45 * kn( p * 9. ) ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .62, .60, .54 ), line ); diffuseColor.a = mix( .84, .97, smoothstep( 2., 9., length( p ) ) ) - kn( p * 1.7 ) * .05; }` }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.renderOrder = -1; s.add(floor);
    // Cast concrete: grey with formwork joints, not stained like the outdoor kind
    const plain = (m) => light(m, { head: false, color: '{ float g = dot( diffuseColor.rgb, vec3( .3, .6, .1 ) ); diffuseColor.rgb = mix( vec3( .16 ), vec3( g ), .45 ); vec2 j = abs( fract( vec2( vWorld.x / 2.4, vWorld.y / 1.5 ) ) - .5 ); diffuseColor.rgb *= 1. - .5 * smoothstep( .4925, .497, max( j.x, j.y ) ); }' });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 9), plain(mk([7, 1.05], { color: '#a3a7b0', envMapIntensity: 0.5, normalScale: new THREE.Vector2(0.45, 0.45) }))); wall.position.set(0, 4.5, -7.5); s.add(wall);
    const cols = plain(mk([0.4, 1.4], { color: '#b4b7bf' }));
    for (const x of [-13, -4.6, 9.4]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.8, 9, 0.8), cols); c.position.set(x, 4.5, -6); s.add(c); const b = new THREE.Mesh(new THREE.BoxGeometry(0.83, 0.9, 0.83), new THREE.MeshStandardMaterial({ color: '#d99a12', roughness: 0.6 })); b.position.set(x, 0.55, -6); s.add(b); }
    // The lamps themselves, high at the back
    const tubes = []; for (const x of [-9, -3, 3, 9]) tubes.push(part(box(0.14, 0.05, 6), '#fff', x, 4.9, -4.2));
    s.add(new THREE.Mesh(merge(tubes), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5.3, 6) })));
    for (const [x, c] of [[-9, '#ffa066'], [9, '#7f9cff']]) { const p = new THREE.PointLight(c, 60, 22, 1.7); p.position.set(x, 2.6, -5); s.add(p); }
  }

  async setCar(spec) {
    if (this.spec === spec) return;
    this.spec = spec;
    const scene = await vehicle(spec.body || spec.id);
    if (this.spec !== spec) return; // someone picked another car while this one loaded
    this.car?.dispose(); this.mirror?.dispose();
    const o = { stripe: null, studio: true };
    this.car = new CarModel(scene, spec, spec.color, { ...this.q, near: 999 }, o); this.mirror = new CarModel(scene, spec, spec.color, { ...this.q, coat: false, normals: false }, { ...o, shadow: false });
    this.mirror.root.scale.y = -1; this.mirror.root.traverse((n) => { n.castShadow = n.receiveShadow = false; });
    for (const c of [this.car, this.mirror]) { c.setEnv(this.env, 1); c.headOn = 0.35; }
    this.holder.add(this.car.root, this.mirror.root);
    this.drop = 1;
  }

  // Where the car sits on screen: x/y shift as a fraction of the viewport, and camera distance.
  frame(x, y, dist) { this.shiftTo = [x, y]; this.distTo = dist; }

  resize(w, h) { this.w = w; this.h = h; this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }

  update(dt) {
    this.t += dt;
    const k = 1 - Math.exp(-5 * dt);
    this.shift = this.shift.map((v, i) => v + (this.shiftTo[i] - v) * k);
    this.dist += (this.distTo - this.dist) * k;
    this.drop = Math.max(0, this.drop - dt * 1.6);
    const e = this.drop ** 3;
    this.holder.rotation.y = 0.66 + Math.sin(this.t * 0.16) * 0.42 + e * 0.8;
    if (this.car) {
      this.car.update(IDLE, dt); this.mirror.update(IDLE, dt);
      for (const c of [this.car, this.mirror]) { c.body.position.y = -Math.sin(this.drop * 9) * this.drop * 0.03; c.headOn = 0.35 + e * 1.2; }
    }
    const c = this.camera;
    c.position.set(0, 1.25, this.dist * 1.13); c.lookAt(0, 0.62, 0);
    if (this.w) c.setViewOffset(this.w, this.h, -this.shift[0] * this.w, -this.shift[1] * this.h, this.w, this.h);
  }
}
