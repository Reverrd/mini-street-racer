// Pooled particles, tyre marks and lamp flares. Everything is preallocated: no garbage while racing.
import * as THREE from 'three';
import { glowTexture, canvasTexture } from './util.js';
import { keepMask } from './kit.js';

const SKIDS = 420;

// Two soft shapes side by side: a lumpy puff for smoke, dust and spray, and a round spark
const sprites = () => canvasTexture(256, 128, (g) => {
  const blob = (x, y, r, a) => { const s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, `rgba(255,255,255,${a})`); s.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2); };
  for (let i = 0; i < 46; i++) { const a = i * 2.4, d = Math.sqrt(i / 46) * 30; blob(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 17 + ((i * 7) % 12), 0.09); }
  blob(192, 64, 60, 1); blob(192, 64, 22, 1);
});

export class Effects {
  constructor(scene, q, look) {
    const N = (this.N = Math.round(260 * q.particles)); this.next = 0;
    const lit = new THREE.Color(look.sunCol).lerp(new THREE.Color(look.fog), 0.55).multiplyScalar(0.5 + Math.min(1.1, look.sunPow * 0.28)); this.air = lit.toArray();
    this.earth = new THREE.Color({ '#a4b7c4': '#cbb893', '#8d7280': '#c08a66' }[look.fog] || '#6d675f').multiply(lit).multiplyScalar(1.3).toArray();
    this.p = Array.from({ length: N }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 1, grow: 0, max: 1, r: 1, g: 1, b: 1, a: 1, grav: 0, drag: 0, spark: 0, spin: 0 }));
    const g = (this.geo = new THREE.BufferGeometry());
    for (const [n, k] of [['position', 3], ['tint', 4], ['size', 3]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(N * k), k).setUsage(THREE.DynamicDrawUsage));
    this.map = sprites();
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { map: { value: this.map }, scale: { value: 600 } },
      vertexShader: 'attribute vec4 tint; attribute vec3 size; varying vec4 c; varying vec2 k; uniform float scale; void main(){ c = tint; k = size.yz; vec4 m = modelViewMatrix * vec4( position, 1. ); gl_PointSize = min( 420., size.x * scale / max( .6, -m.z ) ); gl_Position = projectionMatrix * m; }',
      fragmentShader: `uniform sampler2D map; varying vec4 c; varying vec2 k; void main(){ vec2 p = gl_PointCoord - .5; float s = sin( k.y ), o = cos( k.y ); p = clamp( vec2( p.x * o - p.y * s, p.x * s + p.y * o ) + .5, .01, .99 );
        float a = texture2D( map, vec2( ( p.x + k.x ) * .5, p.y ) ).a * c.a; if ( a < .008 ) discard; gl_FragColor = vec4( c.rgb, a );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    keepMask(this.mat); this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 5; scene.add(this.points);

    const sg = (this.skidGeo = new THREE.BufferGeometry());
    sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SKIDS * 18), 3).setUsage(THREE.DynamicDrawUsage));
    const uv = new Float32Array(SKIDS * 12); for (let i = 0; i < SKIDS; i++) uv.set([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], i * 12); sg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.rubber = canvasTexture(64, 32, (c) => { const s = c.createLinearGradient(0, 0, 64, 0); for (const [p, a] of [[0, 0], [0.18, 0.9], [0.35, 0.55], [0.5, 0.75], [0.65, 0.5], [0.82, 0.9], [1, 0]]) s.addColorStop(p, `rgba(255,255,255,${a})`); c.fillStyle = s; c.fillRect(0, 0, 64, 32); });
    this.skids = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ map: this.rubber, color: '#050506', transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 }));
    keepMask(this.skids.material); this.skids.frustumCulled = false; this.skids.renderOrder = 1; scene.add(this.skids);
    this.skidI = 0; this.last = new Map();

    // Flares on head and tail lamps, brightest when the lamp faces the camera
    const L = 96, lg = (this.flareGeo = new THREE.BufferGeometry()); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(L * 3), 3).setUsage(THREE.DynamicDrawUsage)); lg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(L * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.flares = new THREE.Points(lg, new THREE.PointsMaterial({ map: glowTexture(), size: 1.5, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); keepMask(this.flares.material); this.flares.frustumCulled = false; this.flares.renderOrder = 6; scene.add(this.flares);
    this.flareK = look.head > 0.5 ? 1 : 0.35;
  }

  lights(cars, cam, models, traffic) {
    const P = this.flareGeo.attributes.position, C = this.flareGeo.attributes.color; let n = 0;
    cars.forEach((c, i) => {
      if (n > 28 || c.roll || c.parked) return;
      const s = Math.sin(c.h), o = Math.cos(c.h), dx = cam.position.x - c.x, dz = cam.position.z - c.z, d = Math.hypot(dx, dz) || 1, f = (dx * s + dz * o) / d, S = c.spec.shape, rear = f < 0, z = rear ? S.wheelZ[1] - 0.86 : S.wheelZ[0] + 0.72, y = c.y + (rear ? 0.8 : 0.66);
      const k = Math.max(0, Math.abs(f) - 0.25) ** 2 * this.flareK * (rear ? 0.16 + models[i].brake * 0.75 : 1.5) * Math.min(1, d / 9);
      for (const sx of [-0.62, 0.62]) { if (c.dmg?.zones[(rear ? 2 : 0) + (sx > 0 ? 0 : 1)] > 0.5) continue; P.setXYZ(n, c.x + s * z + o * sx, y, c.z + o * z - s * sx); rear ? C.setXYZ(n, k, k * 0.05, k * 0.03) : C.setXYZ(n, k, k * 0.95, k * 0.86); n++; }
    });
    traffic?.glows((x, y, z, k, front, braking, amber) => { if (n > 94) return; k *= this.flareK * (front ? 1.2 : 0.15 + (braking ? 0.7 : 0)); P.setXYZ(n, x, y, z); amber ? C.setXYZ(n, 0.8 * this.flareK, 0.34 * this.flareK, 0.03) : front ? C.setXYZ(n, k, k * 0.95, k * 0.86) : C.setXYZ(n, k, k * 0.05, k * 0.03); n++; });
    for (; n < 96; n++) C.setXYZ(n, 0, 0, 0);
    P.needsUpdate = C.needsUpdate = true;
  }

  spawn(o) {
    const p = this.p[this.next]; this.next = (this.next + 1) % this.N;
    p.grav = p.grow = p.drag = p.spark = 0; p.a = 1; p.spin = Math.random() * 6.28; Object.assign(p, o); p.max = p.life;
  }
  puff(x, y, z, vx, vz, rgb, a, size, grow, life, keep = 0.12) {
    const r = () => Math.random() - 0.5;
    this.spawn({ x: x + r() * 0.3, y: y + 0.12, z: z + r() * 0.3, vx: vx * keep + r() * 1.4, vy: 0.5 + Math.random() * 0.9, vz: vz * keep + r() * 1.4, drag: 1.4, life: life * (0.7 + Math.random() * 0.6), size, grow, r: rgb[0], g: rgb[1], b: rgb[2], a });
  }
  smoke(x, y, z, vx = 0, vz = 0, k = 1) { this.puff(x, y, z, vx, vz, this.air, 0.42 * k, 0.7, 3.4, 1.15); }
  dust(x, y, z, vx = 0, vz = 0) { this.puff(x, y, z, vx, vz, this.earth, 0.4, 0.7, 3.8, 1.0, 0.2); }
  // Small stones thrown up behind the wheels
  grit(x, y, z, vx, vz) { const r = () => Math.random() - 0.5, e = this.earth; this.spawn({ x, y: y + 0.1, z, vx: vx * 0.45 + r() * 3, vy: 2 + Math.random() * 3.2, vz: vz * 0.45 + r() * 3, grav: 9.8, life: 0.55, size: 0.1, r: e[0] * 0.5, g: e[1] * 0.5, b: e[2] * 0.5, a: 0.95 }); }
  spray(x, y, z, vx, vz, v) { this.puff(x, y, z, vx, vz, this.air, Math.min(0.3, v * 0.005), 0.35, 2.6, 0.5, 0.5); }

  sparks(x, y, z, vx, vz, n) {
    for (let i = 0; i < n; i++) this.spawn({ x, y: y + 0.4, z, vx: vx * 0.6 + (Math.random() - 0.5) * 8, vy: 1 + Math.random() * 4.5, vz: vz * 0.6 + (Math.random() - 0.5) * 8, grav: 14, life: 0.25 + Math.random() * 0.45, size: 0.035 + Math.random() * 0.035, spark: 1, r: 14, g: 6, b: 1.4 });
  }

  // Broken glass: a burst of bright splinters that fall
  glass(x, y, z, vx, vz, n) {
    for (let i = 0; i < n; i++) { const r = () => Math.random() - 0.5, b = 0.5 + Math.random() * 0.9; this.spawn({ x: x + r() * 0.7, y: y + r() * 0.3, z: z + r() * 0.7, vx: vx * 0.75 + r() * 6, vy: 0.6 + Math.random() * 3, vz: vz * 0.75 + r() * 6, grav: 11, life: 0.45 + Math.random() * 0.5, size: 0.025 + Math.random() * 0.05, spark: 1, r: b * this.air[0] + 0.25, g: b * this.air[1] + 0.3, b: b * this.air[2] + 0.34, a: 0.9 }); }
  }
  // Fuel going up: a rolling fireball, then dark smoke
  blast(x, y, z) {
    for (let i = 0; i < 26; i++) { const r = () => Math.random() - 0.5, h = Math.random(); this.spawn({ x: x + r() * 3, y: y + 0.4 + h * 2.4, z: z + r() * 3, vx: r() * 7, vy: 2 + h * 5, vz: r() * 7, drag: 1.6, life: 0.45 + Math.random() * 0.6, size: 1 + Math.random() * 1.6, grow: 3, spark: i % 3 ? 0 : 1, r: 4.5, g: 1.5 + h, b: 0.25, a: 0.55 }); }
    for (let i = 0; i < 12; i++) this.puff(x + (Math.random() - 0.5) * 3, y + 1.5 + Math.random() * 2, z + (Math.random() - 0.5) * 3, 0, 0, [0.03, 0.03, 0.035], 0.6, 1.6, 3, 2.2);
  }

  flame(x, y, z, vx, vz) { this.spawn({ x, y, z, vx: vx * 0.86, vy: 0, vz: vz * 0.86, life: 0.05 + Math.random() * 0.06, size: 0.17 + Math.random() * 0.1, grow: -1.4, spark: 1, r: 0.5, g: 1.1, b: 3.4, a: 0.8 }); }

  // The pulse: a thread of light behind each shot, and a burst of blue sparks where one lands
  trace(x, y, z) { this.spawn({ x, y, z, vx: 0, vy: 0, vz: 0, life: 0.16, size: 0.3, grow: -1.4, spark: 1, r: 0.6, g: 3, b: 4.6, a: 0.8 }); }
  zap(x, y, z, vx, vz, k = 1) { const r = () => Math.random() - 0.5; for (let i = 0; i < 22 * k; i++) this.spawn({ x, y, z, vx: vx * 0.25 + r() * 17, vy: 1 + Math.random() * 7, vz: vz * 0.25 + r() * 17, grav: 13, drag: 1.2, life: 0.3 + Math.random() * 0.4, size: 0.05 + Math.random() * 0.06, spark: 1, r: 2, g: 9, b: 14 }); this.spawn({ x, y, z, life: 0.16, size: 3.4 * k * k, grow: 12 * k * k, spark: 1, r: 1.2, g: 4, b: 6, a: 0.7 * k, vx: 0, vy: 0, vz: 0 }); }

  // Something collected
  glint(x, y, z, [r, g, b], n) { const k = () => Math.random() - 0.5; for (let i = 0; i < n; i++) this.spawn({ x: x + k() * 0.6, y: y + k() * 0.6, z: z + k() * 0.6, vx: k() * 9, vy: 1 + Math.random() * 4, vz: k() * 9, grav: 5, drag: 1.5, life: 0.25 + Math.random() * 0.35, size: 0.06 + Math.random() * 0.07, spark: 1, r, g, b }); }

  // Extend the tyre mark for wheel `key`, or lift it when `on` is false.
  skid(key, on, x, y, z, rx, rz) {
    const prev = this.last.get(key);
    if (!on) { if (prev) this.last.delete(key); return; }
    if (prev && (prev[0] - x) ** 2 + (prev[2] - z) ** 2 < 0.35) return;
    if (prev) {
      const a = this.skidGeo.attributes.position, i = this.skidI * 6, w = 0.13, e = 0.05, [px, py, pz, prx, prz] = prev;
      this.skidI = (this.skidI + 1) % SKIDS;
      const A = [px - prx * w, py + e, pz - prz * w], B = [px + prx * w, py + e, pz + prz * w], C = [x + rx * w, y + e, z + rz * w], D = [x - rx * w, y + e, z - rz * w];
      [A, B, C, A, C, D].forEach((v, k) => a.setXYZ(i + k, ...v)); a.needsUpdate = true;
    }
    this.last.set(key, [x, y, z, rx, rz]);
  }

  update(dt) {
    const P = this.geo.attributes.position, T = this.geo.attributes.tint, S = this.geo.attributes.size;
    for (let i = 0; i < this.N; i++) {
      const p = this.p[i];
      if (p.life <= 0) { S.array[i * 3] = 0; T.array[i * 4 + 3] = 0; continue; }
      const d = Math.exp(-p.drag * dt); p.life -= dt; p.vy -= p.grav * dt; p.vx *= d; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.size = Math.max(0.03, p.size + p.grow * dt);
      const t = Math.max(0, p.life / p.max), fade = p.spark ? t : t * t * Math.min(1, (1 - t) * 9);
      P.setXYZ(i, p.x, p.y, p.z); S.setXYZ(i, p.size, p.spark, p.spin); T.setXYZW(i, p.r, p.g, p.b, p.a * fade);
    }
    P.needsUpdate = T.needsUpdate = S.needsUpdate = true;
  }

  dispose() { for (const x of [this.geo, this.skidGeo, this.flareGeo, this.mat, this.map, this.rubber]) x.dispose(); }
}
