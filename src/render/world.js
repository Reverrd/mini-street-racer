// Builds the 3D world for a track: sky, terrain, road, barriers and scenery.
import * as THREE from 'three';
import { ROAD_HALF, WALL } from '../game/track.js';
import { rng, part, box, merge, canvasTexture, glowTexture, envTexture, disposeTree } from './util.js';
import { props, tower, windowTextures, signTexture } from './props.js';

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class World {
  constructor(track, { low = false } = {}) {
    this.track = track;
    this.low = low;
    this.t = track.def.theme;
    this.scene = new THREE.Scene();
    this.rand = rng(track.def.id.length * 977 + track.n);
    const t = this.t;
    this.scene.fog = new THREE.Fog(t.fog, t.fogNear, t.fogFar);
    this.scene.background = new THREE.Color(t.fog);
    this.env = envTexture(t.skyTop, t.skyMid, t.skyLow, t.road);
    this.scene.add(new THREE.HemisphereLight(t.hemi[0], t.hemi[1], t.hemi[2]));
    const key = new THREE.DirectionalLight(t.key[0], t.key[1]);
    key.position.set(...(t.sun ? t.sun.dir : [0.4, 0.8, -0.4])).multiplyScalar(100);
    if (t.sun) key.position.y = Math.max(key.position.y, 38);
    this.scene.add(key);
    this.lambert = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.bounds();
    this.sky();
    this.terrain();
    this.road();
    this.barriers();
    this.startLine();
    this.cornerSigns();
    this.lamps();
    this.scenery();
    if (t.rain && !low) this.makeRain();
  }

  bounds() {
    const b = new THREE.Box2();
    for (const p of this.track.samples) b.expandByPoint(new THREE.Vector2(p.x, p.z));
    this.box = b;
    this.mid = b.getCenter(new THREE.Vector2());
  }

  // ---- sky ----
  sky() {
    const t = this.t, sun = t.sun;
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      uniforms: {
        top: { value: new THREE.Color(t.skyTop) }, mid: { value: new THREE.Color(t.skyMid) }, low: { value: new THREE.Color(t.skyLow) }, haze: { value: new THREE.Color(t.fog) },
        sunDir: { value: new THREE.Vector3(...(sun ? sun.dir : [0, -1, 0])).normalize() },
        sunCol: { value: new THREE.Color(sun ? sun.color : '#000') }, sunSize: { value: sun ? sun.size : 0 },
      },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 top,mid,low,haze,sunDir,sunCol; uniform float sunSize;
        void main(){ vec3 n = normalize(d); float h = n.y;
          vec3 c = mix(low, mid, smoothstep(.02,.24,h)); c = mix(c, top, smoothstep(.2,.7,h));
          c = mix(haze, c, smoothstep(-.03,.07,h));
          float a = distance(n, sunDir);
          c += sunCol * exp(-a*4.5) * .35 * step(.001,sunSize);
          c = mix(c, sunCol, 1. - smoothstep(sunSize, sunSize*1.08+.0001, a));
          gl_FragColor = vec4(c,1.);
          #include <colorspace_fragment>
        }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 16), mat);
    this.dome.renderOrder = -10; this.dome.frustumCulled = false;
    this.scene.add(this.dome);
    if (t.stars) {
      const pos = [];
      for (let i = 0; i < t.stars; i++) {
        const a = this.rand() * 6.283, e = 0.18 + this.rand() * 1.2;
        pos.push(Math.cos(a) * Math.cos(e) * 800, Math.sin(e) * 800, Math.sin(a) * Math.cos(e) * 800);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const stars = new THREE.Points(g, new THREE.PointsMaterial({ color: '#fff', size: 2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8, depthWrite: false }));
      stars.renderOrder = -9;
      this.dome.add(stars);
    }
    if (t.hillsFar) {
      // Distant ridge, kept with the camera like the sky
      const pos = [], n = 72;
      const hgt = (i) => 26 + 34 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.61)) + 20 * Math.abs(Math.sin(i * 0.37));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, h1 = hgt(i), h2 = hgt((i + 1) % n), R = 780;
        const A = [Math.cos(a) * R, Math.sin(a) * R], B = [Math.cos(b) * R, Math.sin(b) * R];
        pos.push(A[0], -60, A[1], A[0], h1, A[1], B[0], h2, B[1], A[0], -60, A[1], B[0], h2, B[1], B[0], -60, B[1]);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const c = new THREE.Color(t.hillsFar).lerp(new THREE.Color(t.fog), 0.35);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c, fog: false, side: THREE.DoubleSide, depthWrite: false, depthTest: false }));
      m.renderOrder = -8; m.frustumCulled = false;
      this.dome.add(m);
    }
  }

  // ---- ground ----
  roadInfo(x, z) {
    let d2 = 1e9, w = 0, y = 0;
    const S = this.track.samples;
    for (let i = 0; i < S.length; i += 2) {
      const q = (S[i].x - x) ** 2 + (S[i].z - z) ** 2;
      if (q < d2) d2 = q;
      const k = 1 / (q * q + 1);
      w += k; y += S[i].y * k;
    }
    return { d: Math.sqrt(d2), y: y / w };
  }

  groundY(x, z) {
    const { d, y } = this.roadInfo(x, z);
    const n = Math.sin(x * 0.021 + 1) * Math.cos(z * 0.018) + 0.5 * Math.sin(x * 0.05 + z * 0.043);
    let far;
    switch (this.t.kind) {
      case 'harbour': far = d > 48 ? -7 : y - 0.9; return y - 0.9 + (far - y + 0.9) * smooth(48, 62, d);
      case 'coast': return y - 0.9 + (-8 - y) * smooth(26, 74, d + n * 8);
      case 'pass': return y - 0.9 + smooth(20, 120, d) * (26 + n * 22);
      case 'desert': return y - 0.9 + smooth(22, 120, d) * (n * 5 + 1.5);
      default: return y - 0.9;
    }
  }

  terrain() {
    const pad = 260, b = this.box, w = b.max.x - b.min.x + pad * 2, h = b.max.y - b.min.y + pad * 2;
    const cell = this.low ? 13 : 10, nx = Math.ceil(w / cell), nz = Math.ceil(h / cell);
    let g = new THREE.PlaneGeometry(w, h, nx, nz);
    g.rotateX(-Math.PI / 2);
    g.translate(this.mid.x, 0, this.mid.y);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, this.groundY(p.getX(i), p.getZ(i)));
    g = g.toNonIndexed(); g.deleteAttribute('uv'); g.computeVertexNormals();
    const col = new Float32Array(g.attributes.position.count * 3), a = new THREE.Color(this.t.ground[0]), c2 = new THREE.Color(this.t.ground[1]), c = new THREE.Color();
    for (let i = 0; i < col.length / 3; i += 3) {
      c.copy(a).lerp(c2, this.rand());
      for (let k = 0; k < 3; k++) c.toArray(col, (i + k) * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.scene.add(new THREE.Mesh(g, this.lambert));
    if (this.t.water) {
      const tex = canvasTexture(256, 256, (x) => {
        x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 256);
        const r = rng(3);
        for (let i = 0; i < 90; i++) { x.fillStyle = r() < 0.5 ? 'rgba(20,20,90,.10)' : 'rgba(255,230,190,.8)'; x.fillRect(r() * 256, r() * 256, 12 + r() * 40, 2); }
      }, { repeat: true, aniso: 4 });
      tex.repeat.set(60, 60);
      this.water = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600), new THREE.MeshLambertMaterial({ color: this.t.water, map: tex }));
      this.water.rotation.x = -Math.PI / 2;
      this.water.position.set(this.mid.x, -1.6, this.mid.y);
      this.scene.add(this.water);
    }
  }

  // Strip following the track. `cross` lists [lat, dy, u]; `use(i)` can skip segments.
  ribbon(cross, vScale, use) {
    const T = this.track, S = T.samples, n = T.n, m = cross.length, pos = [], uv = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const p = S[i % n];
      for (const [lat, dy, u] of cross) {
        pos.push(p.x - p.tz * lat, p.y + dy, p.z + p.tx * lat);
        uv.push(u, (i * T.step) / vScale);
      }
      if (i < n && (!use || use(i))) for (let k = 0; k < m - 1; k++) {
        const a = i * m + k, b = a + 1, c = a + m, d = c + 1;
        idx.push(a, b, c, b, d, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }

  road() {
    const t = this.t, r = rng(11);
    const tex = canvasTexture(256, 512, (g, w, h) => {
      g.fillStyle = t.road; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.05)'; g.fillRect(r() * w, r() * h, 2, 3); }
      g.fillStyle = 'rgba(0,0,0,.07)'; // worn tyre lines
      for (const x of [0.2, 0.38, 0.62, 0.8]) g.fillRect(x * w - 9, 0, 18, h);
      g.fillStyle = t.line;
      g.fillRect(9, 0, 5, h); g.fillRect(w - 14, 0, 5, h);
      g.fillRect(w / 2 - 2.5, 0, 5, h * 0.5);
    }, { repeat: true, aniso: 8 });
    const W = ROAD_HALF;
    this.scene.add(new THREE.Mesh(this.ribbon([[-W, 0, 0], [0, 0.04, 0.5], [W, 0, 1]], 16), new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide })));
    const shoulder = new THREE.MeshLambertMaterial({ color: t.shoulder, side: THREE.DoubleSide });
    this.scene.add(new THREE.Mesh(this.ribbon([[-18, -3, 0], [-WALL - 0.6, -0.06, 0.3], [-W, -0.03, 1]], 10), shoulder));
    this.scene.add(new THREE.Mesh(this.ribbon([[W, -0.03, 0], [WALL + 0.6, -0.06, 0.7], [18, -3, 1]], 10), shoulder));
    // Painted kerbs where the road bends
    const kerb = canvasTexture(8, 64, (g) => { g.fillStyle = t.barrier[0]; g.fillRect(0, 0, 8, 64); g.fillStyle = t.kind === 'pass' ? '#e8a23c' : t.barrier[1]; g.fillRect(0, 0, 8, 32); }, { repeat: true });
    const S = this.track.samples, bend = (i) => Math.abs(S[i].curv) > 0.0065;
    const km = new THREE.MeshLambertMaterial({ map: kerb, side: THREE.DoubleSide });
    for (const s of [-1, 1]) this.scene.add(new THREE.Mesh(this.ribbon([[s * (W - 0.1), 0.03, 0], [s * (W + 0.9), 0.09, 1]], 4, bend), km));
  }

  barriers() {
    const t = this.t, rail = t.kind === 'pass' || t.kind === 'desert';
    const tex = canvasTexture(256, 32, (g, w, h) => {
      g.fillStyle = t.barrier[0]; g.fillRect(0, 0, w, h);
      g.fillStyle = t.barrier[1]; g.fillRect(0, 0, w / 2, h);
      g.fillStyle = 'rgba(20,16,60,.22)'; g.fillRect(0, h * 0.72, w, h);
      if (rail) { g.fillStyle = 'rgba(20,16,60,.3)'; g.fillRect(0, h * 0.4, w, 4); }
    }, { repeat: true, aniso: 4 });
    tex.rotation = Math.PI / 2;
    const m = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide });
    const lo = rail ? 0.35 : -0.1, hi = rail ? 0.85 : 0.95;
    for (const s of [-1, 1]) {
      this.scene.add(new THREE.Mesh(this.ribbon([[s * WALL, lo, 1], [s * WALL, hi, 0], [s * (WALL + 0.35), hi, 0]], 8), m));
    }
    if (rail) this.instances(merge([part(box(0.16, 1, 0.16), '#8a8798', 0, 0.35, 0)]), this.lambert, this.along(8, (WALL + 0.12)));
  }

  // Evenly spaced placements on both sides of the road.
  along(gap, off, filter) {
    const out = [], T = this.track;
    for (let s = 0; s < T.length - gap / 2; s += gap) for (const side of [-1, 1]) {
      const c = T.at(s);
      if (filter && !filter(c, side, s)) continue;
      out.push({ x: c.x - c.tz * off * side, y: c.y, z: c.z + c.tx * off * side, ry: c.h + (side > 0 ? Math.PI / 2 : -Math.PI / 2), s: 1 });
    }
    return out;
  }

  instances(geo, mat, list) {
    if (!list.length) return null;
    const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(), c = new THREE.Color();
    list.forEach((p, i) => {
      o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.ry || 0, 0);
      o.scale.set(p.sx || p.s || 1, p.sy || p.s || 1, p.s || 1);
      o.updateMatrix(); m.setMatrixAt(i, o.matrix);
      if (p.color) m.setColorAt(i, c.set(p.color));
    });
    m.computeBoundingSphere();
    this.scene.add(m);
    return m;
  }

  startLine() {
    const T = this.track, c = T.at(0), t = this.t;
    const chk = canvasTexture(128, 32, (g) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#fff' : '#1c1b3a'; g.fillRect(x * 8, y * 8, 8, 8); } });
    const line = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, 3), new THREE.MeshLambertMaterial({ map: chk, polygonOffset: true, polygonOffsetFactor: -2 }));
    line.rotation.set(-Math.PI / 2, 0, c.h, 'YXZ'); line.rotation.set(-Math.PI / 2, c.h, 0, 'YXZ');
    line.position.set(c.x, c.y + 0.07, c.z);
    const g = new THREE.Group();
    g.position.set(c.x, c.y, c.z); g.rotation.y = c.h;
    g.add(new THREE.Mesh(merge([part(box(0.7, 8, 0.7), '#ffc21a', WALL + 0.8, 4, 0), part(box(0.7, 8, 0.7), '#ffc21a', -WALL - 0.8, 4, 0), part(box(WALL * 2 + 2.4, 2.6, 0.5), '#1c1b3a', 0, 7.4, 0)]), this.lambert));
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(7, 2.4), new THREE.MeshBasicMaterial({ map: signTexture(T.def.name, '#1c1b3a', '#ffc21a') }));
    sign.position.set(0, 7.4, -0.27); sign.rotation.y = Math.PI;
    g.add(sign);
    for (const s of [-1, 1]) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 2), new THREE.MeshBasicMaterial({ map: chk }));
      f.position.set(s * 7.4, 7.4, -0.27); f.rotation.y = Math.PI; g.add(f);
    }
    this.scene.add(line, g);
  }

  cornerSigns() {
    const T = this.track, tex = canvasTexture(128, 64, (g) => {
      g.fillStyle = '#ffc21a'; g.fillRect(0, 0, 128, 64);
      g.strokeStyle = '#1c1b3a'; g.lineWidth = 15;
      for (const x of [18, 56, 94]) { g.beginPath(); g.moveTo(x, 6); g.lineTo(x + 22, 32); g.lineTo(x, 58); g.stroke(); }
    }, { aniso: 4 });
    const list = [];
    for (let s = 0; s < T.length; s += 13) {
      const c = T.at(s);
      if (Math.abs(c.curv) < 0.0095) continue;
      const side = -Math.sign(c.curv), off = WALL + 1.3;
      list.push({ x: c.x - c.tz * off * side, y: c.y + 1.7, z: c.z + c.tx * off * side, ry: c.h + Math.PI, s: 1, sx: Math.sign(c.curv) });
    }
    this.instances(new THREE.PlaneGeometry(3, 1.5), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }), list);
  }

  lamps() {
    const t = this.t;
    if (t.kind === 'desert' || t.kind === 'pass') {
      // Reflector posts only, plus lamps near the start
      const posts = this.along(26, WALL + 0.5);
      this.glows(posts.map((p) => [p.x, p.y + 1.15, p.z]), t.kind === 'pass' ? '#ff9a4a' : '#ffd9a0', 0.9);
    }
    const near = t.kind === 'desert' || t.kind === 'pass';
    let k = 0;
    const list = this.along(t.kind === 'city' ? 30 : 38, WALL + 0.7, (c, side, s) => (k++, side === (Math.floor(s / 38) % 2 ? 1 : -1)) && (!near || s < 160 || s > this.track.length - 120));
    this.instances(props.lamp(), this.lambert, list);
    const heads = list.map((l) => [l.x + Math.sin(l.ry) * 2.8, l.y + 7.2, l.z + Math.cos(l.ry) * 2.8]);
    this.glows(heads, t.lamp, t.kind === 'coast' ? 2 : 5);
    if (t.kind === 'coast') return;
    // Pools of light on the road; long streaks downtown so the road reads as wet
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
    const city = t.kind === 'city', neon = ['#7fe8ff', '#ff4f9a', '#ffd27a', '#9a7bff'];
    const m = new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: city ? 0.85 : 0.4, fog: false });
    const pools = list.map((l, i) => ({ x: l.x + Math.sin(l.ry) * 6, y: l.y + 0.1, z: l.z + Math.cos(l.ry) * 6, ry: l.ry, s: city ? 13 : 15, sx: city ? 24 : 15, sy: 1, color: city ? neon[i % 4] : t.lamp }));
    this.instances(g, m, pools);
  }

  glows(points, color, size) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
    this.scene.add(new THREE.Points(g, new THREE.PointsMaterial({ map: glowTexture(), color, size, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  }

  // Random placements that never touch the road. fn may return overrides, or null to skip.
  scatter(count, min, max, fn = () => ({})) {
    const out = [], T = this.track, r = this.rand;
    for (let i = 0, tries = 0; i < count && tries < count * 4; tries++) {
      const c = T.at(r() * T.length), side = r() < 0.5 ? -1 : 1, off = min + (max - min) * r() ** 1.5;
      const x = c.x - c.tz * off * side, z = c.z + c.tx * off * side;
      if (this.roadInfo(x, z).d < min - 1) continue;
      const y = this.groundY(x, z), extra = fn(r, y, c, side);
      if (!extra) continue;
      out.push({ x, y: y - 0.1, z, ry: r() * 6.28, s: 0.8 + r() * 0.5, ...extra });
      i++;
    }
    return out;
  }

  scenery() {
    const t = this.t, q = this.low ? 0.55 : 1, L = this.lambert, n = (v) => Math.round(v * q);
    const face = (c, side) => c.h + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
    if (t.kind === 'harbour') {
      const cols = ['#ff7a3c', '#15a88f', '#ffc21a', '#e8362e', '#5a6fd0', '#f7f3e8', '#c05a9a'];
      const base = this.scatter(n(170), 16, 44, (r, y, c) => ({ ry: c.h + (r() < 0.75 ? Math.PI / 2 : 0), s: 1, color: cols[Math.floor(r() * 7)] }));
      const all = [];
      for (const b of base) { const h = 1 + Math.floor(this.rand() * 3.4); for (let k = 0; k < h; k++) all.push({ ...b, y: b.y + 0.1 + k * 2.62, color: cols[Math.floor(this.rand() * 7)] }); }
      this.instances(props.container(), L, all);
      this.instances(props.crane(), L, this.scatter(9, 34, 46, (r, y, c, side) => ({ ry: face(c, -side), s: 1 })));
      this.instances(props.warehouse(), L, this.scatter(n(12), 32, 42, (r, y, c, side) => ({ ry: face(c, side), s: 1 })));
      this.instances(props.boat(), L, this.scatter(12, 74, 170, () => ({ y: -1.6, s: 1.6 })));
    } else if (t.kind === 'city') {
      const m = new THREE.MeshLambertMaterial({ ...windowTextures(), emissive: '#ffffff', emissiveIntensity: 0.85 });
      const tint = ['#ffffff', '#c9b8ff', '#a8d8ff', '#ffc4e0'];
      [[13, 7, 13], [13, 13, 13], [14, 21, 14], [15, 32, 15]].forEach(([w, f, d], i) =>
        this.instances(tower(w, f, d), m, this.scatter(n([80, 80, 60, 34][i]), [21, 22, 28, 44][i], [50, 70, 110, 170][i], (r, y, c, side) => ({ ry: face(c, side), s: 1, color: tint[Math.floor(r() * 4)] }))));
      // Neon strips along the pavements
      const neon = new THREE.MeshBasicMaterial({ color: '#fff' });
      this.instances(box(0.35, 6, 0.35), neon, this.along(24, WALL + 2.4, () => this.rand() < 0.45).map((p) => ({ ...p, y: p.y + 3.4, color: ['#ff4f9a', '#33d0e8', '#ffc21a', '#9a7bff'][Math.floor(this.rand() * 4)] })));
    } else if (t.kind === 'pass') {
      const shade = ['#ffffff', '#d8f0e4', '#b8dcd8'];
      this.instances(props.pine(), L, this.scatter(n(620), 16, 130, (r) => ({ s: 0.9 + r() * 1.1, color: shade[Math.floor(r() * 3)] })));
      this.instances(props.rock(), L, this.scatter(n(110), 14, 60, (r) => ({ s: 0.7 + r() * 1.8, color: '#6f8a92' })));
    } else if (t.kind === 'desert') {
      this.instances(props.cactus(), L, this.scatter(n(170), 15, 110, (r) => ({ s: 0.8 + r() * 0.8 })));
      this.instances(props.rock(), L, this.scatter(n(190), 14, 120, (r) => ({ s: 0.5 + r() * 2.2, color: r() < 0.5 ? '#c9775a' : '#a85c4c' })));
      this.instances(props.mesa(), L, this.scatter(n(26), 90, 240, (r) => ({ s: 0.8 + r() * 1.1 })));
      this.instances(props.turbine(), L, this.scatter(16, 40, 100, () => ({ ry: 0.4, s: 1 })));
    } else if (t.kind === 'coast') {
      const land = (o) => (r, y) => (y > -0.8 ? { ...o(r) } : null);
      this.instances(props.palm(), L, this.along(19, WALL + 2.6, () => this.rand() < 0.7).map((p) => ({ ...p, y: p.y - 0.5, ry: this.rand() * 6, s: 0.85 + this.rand() * 0.4 })));
      this.instances(props.bush(), L, this.scatter(n(220), 14, 40, land((r) => ({ s: 0.7 + r() * 1.1, color: ['#5fa85c', '#88b85a', '#ff8fa0'][Math.floor(r() * 3)] }))));
      this.instances(props.villa(), L, this.scatter(n(46), 24, 42, (r, y, c, side) => (y > 0 ? { ry: face(c, side), s: 1 } : null)));
      this.instances(props.lighthouse(), L, this.scatter(3, 34, 60, () => ({ s: 1.4 })));
      this.instances(props.rock(), L, this.scatter(40, 60, 170, (r) => ({ y: -1.9, s: 1.5 + r() * 3, color: '#c9a08c' })));
      this.instances(props.boat(), L, this.scatter(9, 110, 220, () => ({ y: -1.6, s: 1 })));
    }
    // Billboards with home-grown sponsors
    const ads = [['Marlo’s Motors', '#15a88f', '#f7f3e8', 'Fixed by morning'], ['Pip', '#ffc21a', '#1c1b3a', 'Small car. Big ideas.'], ['Night Oil', '#ff5533', '#f7f3e8', 'Runs till sunrise'], ['Kerb Cola', '#f7f3e8', '#e8362e', 'Take the inside line']];
    const legs = [], T = this.track;
    ads.forEach((a, i) => {
      const s = T.length * (0.14 + i * 0.235), c = T.at(s), side = i % 2 ? 1 : -1, off = WALL + 6.5;
      const p = { x: c.x - c.tz * off * side, y: c.y - 0.8, z: c.z + c.tx * off * side, ry: c.h + Math.PI + side * 0.42, s: 1 };
      if (this.roadInfo(p.x, p.z).d < WALL + 5) return;
      legs.push(p);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 3.6), new THREE.MeshBasicMaterial({ map: signTexture(...a) }));
      m.position.set(p.x + Math.sin(p.ry) * 0.2, p.y + 6.2, p.z + Math.cos(p.ry) * 0.2); m.rotation.y = p.ry;
      this.scene.add(m);
    });
    this.instances(merge([part(box(10, 4, 0.3), '#33305c', 0, 6.2, 0), part(box(0.4, 5, 0.4), '#33305c', -3.4, 2.2, 0), part(box(0.4, 5, 0.4), '#33305c', 3.4, 2.2, 0)]), L, legs);
  }

  makeRain() {
    const n = 420, pos = new Float32Array(n * 6);
    this.rainSeed = Array.from({ length: n }, () => [Math.random() * 44 - 22, Math.random() * 18, Math.random() * 44 - 22]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#b8c8ff', transparent: true, opacity: 0.26, fog: false, depthWrite: false }));
    this.rain.frustumCulled = false;
    this.scene.add(this.rain);
  }

  update(dt, camera, vel) {
    this.dome.position.copy(camera.position);
    if (this.water) { this.water.material.map.offset.x += dt * 0.012; this.water.material.map.offset.y += dt * 0.02; }
    if (this.rain) {
      const a = this.rain.geometry.attributes.position, P = camera.position, w = (v, c) => c + ((((v - c + 22) % 44) + 44) % 44) - 22;
      this.rainSeed.forEach((s, i) => {
        s[1] -= dt * 34; if (s[1] < -6) s[1] += 18;
        const x = w(s[0], P.x), z = w(s[2], P.z), y = P.y + s[1] - 5;
        a.setXYZ(i * 2, x, y, z); a.setXYZ(i * 2 + 1, x - vel.x * 0.012, y + 0.9, z - vel.z * 0.012);
      });
      a.needsUpdate = true;
    }
  }

  dispose() { disposeTree(this.scene); this.env.dispose(); }
}
