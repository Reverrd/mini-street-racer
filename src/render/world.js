// Builds the 3D world for a track: sky, terrain, road, barriers, lighting and scenery.
import * as THREE from 'three';
import { ROAD_HALF, WALL, ISLAND } from '../game/track.js';
import { rng, part, box, merge, canvasTexture, glowTexture, disposeTree } from './util.js';
import { light, shared, keepMask } from './kit.js';
import { lookOf } from './looks.js';
import { Crowd } from './crowd.js';
import { buildCity } from './city.js';
import { signTexture } from './props.js';
import { Structures, planWorks } from './structures.js';
import { Forks } from './forks.js';

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
const fbm = (x, y, n = 4) => { let s = 0, a = 0.5; for (let i = 0; i < n; i++) { s += a * noise(x, y); x = x * 2.03 + 17; y = y * 2.03 + 9; a /= 2; } return s; };
const FAR = [0, -9999, 0];
const behind = (m) => { m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.z = gl_Position.w * .99999;'); }; }; // drawn behind everything

export class World {
  constructor(track, assets, q) {
    this.track = track; this.q = q; this.A = assets;
    this.t = track.def.theme; this.kind = this.t.kind; const L = (this.look = lookOf(track.def));
    this.scene = new THREE.Scene();
    this.rand = rng(track.def.id.length * 977 + track.n);
    this.crowds = []; this.beacons = []; this.spinners = [];
    this.scene.fog = new THREE.Fog(L.fog, L.near, L.far);
    shared.uSunDir.value.set(...L.sun).normalize(); shared.uSunHaze.value.set(L.haze).multiplyScalar(L.hazePow); shared.uSunHazeY.value = track.def.baseY;
    shared.uLampCol.value.set(L.lamp).multiplyScalar(L.lampPow); shared.uHeadCol.value.set('#fff3df').multiplyScalar(L.head); shared.uWet.value = L.wet;
    const key = (this.sun = new THREE.DirectionalLight(L.sunCol, L.sunPow));
    if (q.shadow) {
      const R = q.shadow > 2000 ? 62 : 46; key.castShadow = true; key.shadow.mapSize.setScalar(q.shadow); Object.assign(key.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 320 });
      key.shadow.normalBias = 0.06; key.shadow.bias = -0.0004; key.shadow.radius = 2.2; this.shadowR = R;
    }
    this.scene.add(key, key.target);
    if (q.lite) this.softLight();
    this.paths();
    this.zones = planWorks(this); this.bounds(); this.sky(); this.backdrop(); this.lampList();
    this.terrain(); this.road(); this.rough(); this.barriers(); this.startLine(); this.cornerSigns(); this.lamps(); this.scenery(); this.works = new Structures(this); this.forks = new Forks(this);
    if (this.t.rain) this.makeRain();
  }

  // Low graphics: one soft light from above and below stands in for the light of the whole sky
  softLight() {
    const L = this.look, img = this.A.sky.image, sky = new THREE.Color(L.fog), low = new THREE.Color(L.fog), n = [16, 8];
    try {
      const c = document.createElement('canvas'); [c.width, c.height] = n; const g = c.getContext('2d'); g.drawImage(img, 0, 0, img.width, img.height / 2, 0, 0, ...n); const d = g.getImageData(0, 0, ...n).data, px = new THREE.Color(), sum = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) { px.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace); sum[0] += px.r; sum[1] += px.g; sum[2] += px.b; }
      const k = n[0] * n[1]; sky.setRGB(...sum.map((v) => v / k)); const l = sky.r * 0.21 + sky.g * 0.72 + sky.b * 0.07; sky.lerp(px.setRGB(l, l, l), 1 - L.skySat).multiply(px.set(L.skyTint)).multiplyScalar(L.skyGain * 1.25);
    } catch { /* keep the haze colour */ }
    if (L.glow) sky.add(new THREE.Color(L.glow[0]).multiplyScalar(L.glow[1] * 0.4));
    this.scene.add(new THREE.HemisphereLight(sky, low.multiplyScalar(0.7), Math.PI * L.env));
  }

  // Every point of every road, and for each stretch of main road how far away a side road is.
  paths() {
    const T = this.track; this.points = T.samples.filter((_, i) => i % 2 === 0); this.split = Array(T.n + 1).fill(null);
    for (const f of T.forks) f.pts.forEach((p, i) => { if (i % 2 === 0 && Math.abs(p.off) > 4) this.points.push(p); this.split[f.i0 + i] = [f, Math.abs(p.off), f.edge(Math.abs(p.off))]; });
  }
  // Is there room `off` metres from a road's centre, or is the other road there? `f` is the side road, or null on the main one.
  room(s, side, off, f) { const g = f || this.track.forkAt(s); if (!g || side !== (f ? -g.side : g.side)) return true; const o = g.off(s); return o > 0 && g.edge(o) > off + 0.35; }
  // Is this spot free of tunnels and bridges? wide: also keep clear just in front of them
  clear(s, off, bare) { const T = this.track; return !this.zones.some((z) => T.wrap(s - z.s0 + 9) < z.s1 - z.s0 + 18 && off > WALL + 0.8 && off < z.keep && (bare || z.kind !== 'cable' || off > WALL + 1.6)); }
  within(s, kind) { const T = this.track; return this.zones.find((z) => (kind ? z.kind === kind : z.kind === 'tunnel' || z.kind === 'underpass') && T.wrap(s - z.s0) < z.s1 - z.s0); }
  // Narrow branches: everything beside them stands that much closer
  near(off, s, f) { return f ? off - f.inset(f.off(s)) : off; }

  bounds() {
    const b = new THREE.Box2();
    for (const p of this.points) b.expandByPoint(new THREE.Vector2(p.x, p.z));
    this.box = b; this.mid = b.getCenter(new THREE.Vector2());
  }

  mat(set, o = {}, kit) { return light(new THREE.MeshStandardMaterial({ map: set.color, normalMap: this.q.normals ? set.normal : null, roughnessMap: set.orm, ...o }), kit); }

  // ---- sky, and the light it gives ----
  sky() {
    const L = this.look, d = new THREE.Vector3(...L.sun).normalize();
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { map: { value: this.A.sky }, off: { value: THREE.MathUtils.degToRad(L.skyAz) - Math.atan2(d.z, d.x) }, tint: { value: new THREE.Color(L.skyTint).multiplyScalar(L.skyGain) }, sat: { value: L.skySat }, fog: { value: new THREE.Color(L.fog) },
        sunDir: shared.uSunDir, haze: shared.uSunHaze, city: { value: new THREE.Color(L.glow?.[0] || '#000').multiplyScalar(L.glow?.[1] || 0) }, plain: { value: 0 } },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); gl_Position.z = gl_Position.w; }',
      fragmentShader: `varying vec3 d; uniform sampler2D map; uniform float off, sat, plain; uniform vec3 tint, fog, sunDir, haze, city;
        void main(){ vec3 n = normalize( d ); vec2 uv = vec2( ( atan( n.z, n.x ) + off ) / 6.2831853 + .5, asin( clamp( n.y, .002, 1. ) ) / 3.1415927 + .5 );
          vec3 c = texture2D( map, uv ).rgb; float l = dot( c, vec3( .2126, .7152, .0722 ) ); c = max( vec3( 0. ), mix( vec3( l ), c, sat ) ) * tint; c *= 1. + 3.5 * smoothstep( .45, 1., l );
          c += city * exp( -max( n.y, 0. ) * 5. );
          vec3 h = fog + haze * pow( max( dot( n, sunDir ), 0. ), 6. ); c = mix( h, c, smoothstep( -.01, .11, n.y ) );
          gl_FragColor = vec4( c, 1. );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), this.skyMat);
    this.dome.renderOrder = 50; // after the world, so only the sky you can see is worked out
    this.dome.frustumCulled = false; this.scene.add(this.dome);
  }

  // Hills or a skyline too far away to drive to. Moves with the camera, like the sky.
  backdrop() {
    const L = this.look;
    if (this.kind === 'city') {
      const r = rng(5);
      for (const [R, H, k] of [[860, 210, 0.55], [820, 130, 0.9]]) {
        const tex = canvasTexture(2048, 256, (g, w, h) => {
          g.clearRect(0, 0, w, h);
          for (let x = -10; x < w;) { const bw = 14 + r() * 40, bh = h * (0.25 + r() ** 2 * 0.72); g.fillStyle = `rgb(${10 + r() * 8},${12 + r() * 8},${24 + r() * 14})`; g.fillRect(x, h - bh, bw, bh);
            for (let y = h - bh + 4; y < h; y += 5) for (let q = x + 3; q < x + bw - 3; q += 4) if (r() < 0.24) { g.fillStyle = r() < 0.7 ? `rgba(255,${190 + r() * 40},${120 + r() * 60},${0.35 + r() * 0.6})` : 'rgba(170,210,255,.7)'; g.fillRect(q, y, 2, 2.4); } x += bw + (r() < 0.2 ? 14 : 1); }
        }, { repeat: true });
        tex.repeat.x = 3; const m = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 48, 1, true).translate(0, H / 2 - 24, 0), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(k, k, k), side: THREE.BackSide, alphaTest: 0.5, depthWrite: false, fog: false })); behind(m.material);
        m.renderOrder = 51 + k; m.frustumCulled = false; this.dome.add(m);
      }
      return;
    }
    for (const [k, R] of [[0, 880], [1, 850], [2, 820]]) {
      const n = 360, pos = [], col = [], idx = [], fog = new THREE.Color(L.fog), a = new THREE.Color(L.back.a).lerp(fog, 0.62 - k * 0.24), H = L.back.h * (1.25 - k * 0.3);
      for (let i = 0; i <= n; i++) { const w = (i / n) * Math.PI * 2, cx = Math.cos(w), cz = Math.sin(w), rid = 1 - Math.abs(fbm(cx * 3.1 + k * 7 + 20, cz * 3.1 + 40, 5) * 2 - 1), h = -14 + H * rid ** 1.6 * (0.55 + 0.6 * fbm(cx * 1.2 + 9, cz * 1.2 + k * 3, 2));
        pos.push(cx * R, -60, cz * R, cx * R, h, cz * R); col.push(...fog.toArray(), ...a.toArray()); if (i < n) { const v = i * 2; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, depthWrite: false })); behind(m.material); m.renderOrder = 51 + k * 0.1; m.frustumCulled = false; this.dome.add(m);
    }
  }

  // Reflections and soft light are captured from the finished world, so paint mirrors real buildings and sky.
  async capture(renderer, camera, post) {
    const pm = new THREE.PMREMGenerator(renderer), T = this.track, n = this.q.probes, tone = renderer.toneMapping; this.envs = []; renderer.toneMapping = THREE.NoToneMapping;
    this.dome.position.set(this.mid.x, this.track.def.baseY + 3, this.mid.y);
    const hidden = this.scene.children.filter((o) => o !== this.dome && o.visible); hidden.forEach((o) => { o.visible = false; });
    this.dome.updateMatrixWorld(true);
    const skyRT = pm.fromScene(this.scene, 0.02, 1, 2000, { size: 128, position: this.dome.position }); this.envs.push(skyRT);
    hidden.forEach((o) => { o.visible = true; });
    this.scene.environment = skyRT.texture; this.scene.environmentIntensity = this.look.env;
    // Build all graphics programs side by side now, or the first pictures below would build them one at a time
    renderer.toneMapping = tone; renderer.setRenderTarget(post ? skyRT : null);
    await renderer.compileAsync(this.scene, camera).catch(() => {});
    renderer.setRenderTarget(null); renderer.toneMapping = THREE.NoToneMapping;
    this.probes = n ? [] : [{ s: 20, env: skyRT.texture }];
    for (let i = 0; i < n; i++) {
      const s = (i / n) * T.length + 20, c = T.at(s), p = new THREE.Vector3(c.x, c.y + 1.4, c.z); this.dome.position.copy(p);
      for (const d of [0, 1]) for (const w of this.crowds) w.update(p, { x: 0, z: 0 });
      const rt = pm.fromScene(this.scene, 0, 0.5, 2000, { size: 256, position: p }); this.envs.push(rt); this.probes.push({ s, env: rt.texture });
    }
    pm.dispose(); renderer.toneMapping = tone;
  }
  probeAt(s) { const n = this.probes.length; return this.probes[Math.round((this.track.wrap(s - 20) / this.track.length) * n) % n].env; }

  // ---- ground ----
  roadInfo(x, z) {
    let d2 = 1e9, w = 0, y = 0, at = 0;
    const S = this.points;
    for (let i = 0; i < S.length; i++) {
      const q = (S[i].x - x) ** 2 + (S[i].z - z) ** 2;
      if (q < d2) { d2 = q; at = S[i].at; }
      const k = 1 / (q * q + 1); w += k; y += S[i].y * k;
    }
    return { d: Math.sqrt(d2), y: y / w, at };
  }

  groundY(x, z) {
    const { d, y, at } = this.roadInfo(x, z), n = fbm(x * 0.012 + 50, z * 0.012 + 50) * 2 - 1, m = fbm(x * 0.05 + 9, z * 0.05 + 3, 3) * 2 - 1;
    switch (this.kind) {
      case 'harbour': return y - 0.9 + ((d > 48 ? -7 : y - 0.9) - y + 0.9) * smooth(48, 62, d);
      case 'coast': { const z = this.zones.find((q) => q.kind === 'cable' && at > q.s0 && at < q.s1); if (z) return y - 0.9 - (y + 6) * smooth(0, 16, Math.min(at - z.s0, z.s1 - at)); } return y - 0.9 + m * 0.8 * smooth(18, 34, d) + (-9 - y) * smooth(26, 78, d + n * 16);
      case 'pass': return y - 0.9 + smooth(17, 130, d) * (34 + n * 62) + m * 5 * smooth(16, 44, d);
      case 'desert': return y - 0.9 + smooth(20, 130, d) * (n * 20 + 3) + m * 1.6 * smooth(16, 40, d);
      default: return y - 0.72;
    }
  }

  terrain() {
    const S = this.A.surface, pad = 330, b = this.box, w = b.max.x - b.min.x + pad * 2, h = b.max.y - b.min.y + pad * 2, cell = this.q.cell;
    const g = new THREE.PlaneGeometry(w, h, Math.ceil(w / cell), Math.ceil(h / cell)); g.rotateX(-Math.PI / 2); g.translate(this.mid.x, 0, this.mid.y);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, this.groundY(x, z)); uv.setXY(i, x / 5, z / 5); }
    g.computeVertexNormals();
    // Two surfaces per place, mixed by slope and by large soft patches so the tiling never shows
    const [a, c, ta, tb] = { harbour: ['concrete', 'gravel', '#8d8a86', '#8a8078'], city: ['concrete', 'asphalt', '#5d6068', '#6a6c74'], pass: ['forest', 'rock', '#616b50', '#6d727a'], desert: ['sand', 'rock', '#e0a27c', '#cf8a68'], coast: ['grass', 'sand', '#a8b478', '#e2cfa6'] }[this.kind];
    const A = S[a], B = S[c];
    const m = this.mat(A, { roughness: 1 }, { uniforms: { mapB: { value: B.color }, tA: { value: new THREE.Color(ta) }, tB: { value: new THREE.Color(tb) } }, frag: 'uniform sampler2D mapB; uniform vec3 tA, tB;', vert: 'varying vec3 vUp;', vertMain: 'vUp = normal;',
      color: `{ vec2 p = vWorld.xz; float big = kn( p * .021 ) * .6 + kn( p * .083 ) * .4, slope = 1. - normalize( vUp2 ).y, sand = ${this.kind === 'coast' ? 'smoothstep( 1.8, .2, vWorld.y + big * 1.4 - .6 )' : '0.'}, k = clamp( smoothstep( .10, .30, slope + ( big - .5 ) * .16 ) + sand + smoothstep( .66, .78, big ) * .55, 0., 1. );
        vec3 A2 = mix( diffuseColor.rgb, texture2D( map, vMapUv * .27 + .3 ).rgb, .45 ) * tA, B2 = mix( texture2D( mapB, p * .11 ).rgb, texture2D( mapB, vec2( p.x + p.y, vWorld.y * 1.6 ) * .07 ).rgb, smoothstep( .2, .45, slope ) ) * tB;
        diffuseColor.rgb = mix( A2, B2, k ) * mix( .72, 1.18, kn( p * .009 + 4. ) * .5 + big * .5 ) * 1.25; }` });
    const before = m.onBeforeCompile; m.onBeforeCompile = (s) => { before(s); s.fragmentShader = s.fragmentShader.replace('uniform sampler2D mapB;', 'varying vec3 vUp; uniform sampler2D mapB;').replace('vUp2', 'vUp'); };
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; this.scene.add(mesh);
    if (this.t.water) this.sea();
  }

  sea() {
    const m = light(new THREE.MeshStandardMaterial({ color: this.kind === 'coast' ? '#0d3a44' : '#171d2a', roughness: 0.16, metalness: 0.1, envMapIntensity: 1.35 }), { head: false, full: true,
      normal: `{ vec2 p = vWorld.xz; float d = length( cameraPosition - vWorld ); vec2 g = vec2( 0. ); float a = 1.; vec2 f = vec2( .16, .11 ); for ( int i = 0; i < ${this.q.lite ? 2 : 4}; i ++ ) { vec2 q = p * f + uTime * vec2( .35, .22 ) * ( 1. + float( i ) * .4 ); float e = .25, h = kn( q ); g += vec2( kn( q + vec2( e, 0. ) ) - h, kn( q + vec2( 0., e ) ) - h ) * a * ( 1. - smoothstep( 40. * a + 30., 400. * a + 80., d ) ); f = vec2( f.y, -f.x ) * 2.1; a *= .72; }
        normal = normalize( ( viewMatrix * vec4( normalize( vec3( -g.x * .75, 1., -g.y * .75 ) ), 0. ) ).xyz ); }`,
      surface: 'roughnessFactor = mix( .10, .34, smoothstep( 60., 700., length( cameraPosition - vWorld ) ) );' });
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(4200, 4200).rotateX(-Math.PI / 2), m); this.water.position.set(this.mid.x, -1.6, this.mid.y); this.scene.add(this.water);
  }

  // ---- everything that follows the road ----
  // Street lamps are spaced evenly so the light pattern closes neatly at the start line
  lampList() {
    const L = this.look, T = this.track, n = Math.round(T.length / L.gap); this.lampsAt = []; if (L.lampPow) for (const z of this.zones) if (this.within(z.s0 + 1) === z) for (let s = z.s0 + 5; s < z.s1; s += 13) { const c = T.at(s); this.lampsAt.push({ inside: true, x: c.x, y: c.y, z: c.z, head: [c.x, c.y + 6.3, c.z] }); }
    for (let i = 0; i < n; i++) {
      const s = ((i + 0.5) / n) * T.length; if (!this.clear(s, WALL + 1.1)) continue; if (L.few && s > 170 && s < T.length - 130) continue;
      this.lampAt(s, i % 2 ? 1 : -1, null);
    }
    if (!L.few) for (const f of T.forks) if (!f.rough) for (let s = f.s0 + L.gap * 0.7, i = 0; s < f.s1 - L.gap * 0.5; s += L.gap, i++) this.lampAt(s, i % 2 ? 1 : -1, f);
  }
  lampAt(s, side, f) {
    const wide = WALL + 1.1, off = this.near(wide, s, f), inn = off - 2.75, c = this.track.route(s, !!f); if (!this.room(s, side, wide, f)) { if (!f) return; side = -side; }
    this.lampsAt.push({ x: c.x - c.tz * off * side, y: c.y, z: c.z + c.tx * off * side, ry: c.h + (side > 0 ? Math.PI / 2 : -Math.PI / 2), head: [c.x - c.tz * inn * side, c.y + 7.75, c.z + c.tx * inn * side] });
  }
  // The k closest lamps to a point
  lampsNear(p, k = 3) {
    if (!this.look.lampPow) return Array(k).fill(FAR);
    const near = this.lampsAt.map((l) => [Math.hypot(l.x - p.x, l.z - p.z), l]).filter((l) => l[0] < 70).sort((a, b) => a[0] - b[0]).slice(0, k).map((l) => l[1].head);
    while (near.length < k) near.push(FAR); return near;
  }

  // Strip along the track. `cross` lists [lat, height] from left to right (or up the inside of a wall);
  // `hard` keeps corners crisp; `use(i)` can skip stretches; uv is in metres / tile.
  // `fork` follows that side road instead. Where two roads run close, strips are trimmed to meet halfway.
  strip(cross, { tile = 4, hard = false, use, u, fork = null, slope = false } = {}) {
    const T = this.track, S = fork ? fork.pts : T.samples, n = fork ? S.length - 1 : T.n, first = fork ? fork.i0 : 0, least = Math.min(...cross.map((c) => Math.abs(c[0]))), surface = least < ROAD_HALF - 1, pos = [], uv = [], lat = [], idx = [], la = [], lb = [], lc = [];
    const segs = hard ? cross.slice(1).map((c, i) => [cross[i], c]) : [cross]; let run = 0;
    const cache = (this._near ||= new Map()); if (!cache.has(fork)) cache.set(fork, Array.from({ length: n + 1 }, (_, i) => this.lampsNear(S[i % S.length]))); const lampsBy = cache.get(fork);
    const flat = [...cross].sort((a, b) => Math.abs(a[0]) - Math.abs(b[0])), height = (l) => { const m = Math.abs(l); for (let i = 1; i < flat.length; i++) { const a = Math.abs(flat[i - 1][0]), b = Math.abs(flat[i][0]); if (m <= b) return flat[i - 1][1] + ((flat[i][1] - flat[i - 1][1]) * (m - a)) / (b - a || 1); } return flat.at(-1)[1]; };
    // Trims [lat, height] for sample i, and says whether this stretch is there at all
    const toward = Math.sign(cross[cross.length >> 1][0]), trim = (i, l, y) => { const w = this.split[first + i]; const p = fork && S[i], n = fork ? fork.inset(Math.abs(p.off)) : 0; if (fork && surface && !w?.[1]) return [ROAD_HALF * fork.side, cross[0][1], l]; if (!w || !w[1]) return [l, y, l]; const [f, o, e] = w;
      if (surface) { const x = l * (1 - n / ROAD_HALF); return fork && x * f.side < ROAD_HALF - o ? [(ROAD_HALF - o) * f.side, cross[0][1], l] : [x, y, l]; } // the two surfaces meet at the same height
      const put = (m, h) => [m - Math.sign(m) * n, h, m]; if (l * (fork ? -f.side : f.side) <= 0 || Math.abs(l) <= e) return put(l, y); const m = Math.sign(l) * Math.max(least, e); return put(m, slope ? height(m) : y); };
    const there = (i) => { const w = this.split[first + i]; return surface || !w || toward !== (fork ? -w[0].side : w[0].side) || (!fork && !w[1]) || w[2] > least + 0.7; };
    for (const seg of segs) {
      const start = pos.length / 3, m = seg.length, us = [run]; for (let k = 1; k < m; k++) us.push((run += Math.hypot(seg[k][0] - seg[k - 1][0], seg[k][1] - seg[k - 1][1])));
      for (let i = 0; i <= n; i++) {
        const p = S[fork ? i : i % n], near = lampsBy[i], m0 = fork ? T.samples[(first + i) % T.n] : p, v = (first + i) * T.step;
        seg.forEach(([l0, y0], k) => { const [l, dy, wide] = trim(i, l0, y0), at = fork ? l + p.off : l; pos.push(m0.x - m0.tz * at, p.y + dy, m0.z + m0.tx * at); uv.push((u === 'lat' ? l : us[k]) / tile, v / tile); lat.push(wide, v); la.push(...near[0]); lb.push(...near[1]); lc.push(...near[2]); });
        if (i < n && there(i) && there(i + 1) && (!use || use(p))) for (let k = 0; k < m - 1; k++) { const a = start + i * m + k, b = a + 1, c = a + m, d = c + 1; idx.push(a, b, c, b, d, c); }
      }
    }
    const g = new THREE.BufferGeometry(), f = (k, a, s) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, s));
    f('position', pos, 3); f('uv', uv, 2); f('road', lat, 2); f('lampA', la, 3); f('lampB', lb, 3); f('lampC', lc, 3); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  sides(profile, mat, o) { // the same wall on both sides; the left one is mirrored. `on` lists other branches to put it on: rough ones have their own edges
    for (const fork of o?.on || [null, ...this.track.forks.filter((f) => !f.rough)]) for (const s of [1, -1]) { const m = new THREE.Mesh(this.strip(s > 0 ? profile : profile.map(([l, y]) => [-l, y]).reverse(), { ...o, fork }), mat); m.receiveShadow = true; m.castShadow = !!o?.cast && this.q.shadow > 0; this.scene.add(m); }
  }
  roadKit(o = {}) { return { lamps: 'road', lampCount: this.q.lamps, vert: `attribute vec2 road; varying vec2 vRoad; ${o.vert || ''}`, vertMain: 'vRoad = road;', ...o, frag: `varying vec2 vRoad; ${o.frag || ''}` }; }

  road() {
    const L = this.look, W = ROAD_HALF, S = this.A.surface, q = this.q, city = this.kind === 'city';
    const m = this.mat(S.asphalt, { roughness: 1, color: '#b9b9bd', normalScale: new THREE.Vector2(0.8, 0.8) }, this.roadKit({
      uniforms: { uLine: { value: new THREE.Color(L.line) } }, frag: 'uniform vec3 uLine; float wetness, painted, worn = 0.;',
      color: q.lite ? `{ vec2 r = vRoad; float ax = abs( r.x ), e = fwidth( r.x ) + .004, es = fwidth( r.y ) + .01, c = fract( r.y / 12. ) * 12.; diffuseColor.rgb *= mix( .74, 1.14, kn( r * vec2( .3, .05 ) ) );
        float edge = smoothstep( .085 + e, .085, abs( ax - 7.45 ) ), mid = smoothstep( .075 + e, .075, abs( ax - .17 ) ), dash = smoothstep( .07 + e, .07, abs( ax - 4. ) ) * smoothstep( 0., es, c ) * smoothstep( 3.6 + es, 3.6, c );
        diffuseColor.rgb = mix( diffuseColor.rgb, mix( uLine, ${city || this.kind === 'pass' ? 'vec3( .85, .55, .07 )' : 'uLine'}, mid ) * .8, max( edge, max( mid, dash ) ) * .85 ); wetness = uWet * .5; painted = 0.; diffuseColor.rgb *= mix( 1., .6, wetness ); }` : `{ float x = vRoad.x, s = vRoad.y, e = fwidth( x ) + .004, es = fwidth( s ) + .01; vec2 r = vRoad;
        float tone = mix( .74, 1.14, kn( r * vec2( .22, .045 ) ) * .6 + kn( r * vec2( .9, .35 ) ) * .4 );
        diffuseColor.rgb = mix( diffuseColor.rgb, texture2D( map, vMapUv.yx * .31 + .17 ).rgb * diffuse, .4 ) * tone;
        // repairs, sealed cracks, and the darker lines tyres leave
        vec2 cell = floor( r / vec2( 4., 11. ) ), f = fract( r / vec2( 4., 11. ) ); float patchy = step( .90, kh( cell + 2. ) ) * step( .08, f.x ) * step( f.x, .92 ) * step( .1, f.y ) * step( f.y, .3 + kh( cell ) * .6 ); diffuseColor.rgb *= 1. - .34 * patchy;
        float crack = abs( kn( r * vec2( .55, .16 ) + 7. ) - .5 ) + kn( r * 3. ) * .012; diffuseColor.rgb *= mix( 1., .42, ( 1. - smoothstep( .002, .006 + e * .1, crack ) ) * .7 * smoothstep( .60, .72, kn( r * vec2( .07, .03 ) + 3. ) ) );
        float lane = abs( abs( mod( x + 8., 4. ) - 2. ) - .82 ); worn = exp( -lane * lane * 9. ) * smoothstep( .25, .6, kn( r * vec2( .5, .02 ) ) ); diffuseColor.rgb *= 1. - .2 * worn;
        // painted lines, worn unevenly
        float ax = abs( x ), edge = smoothstep( .085 + e, .085, abs( ax - 7.45 ) ), mid = smoothstep( .075 + e, .075, abs( ax - .17 ) ), dash = smoothstep( .07 + e, .07, abs( ax - 4. ) ) * smoothstep( 0., es, fract( s / 12. ) * 12. ) * smoothstep( 3.6 + es, 3.6, fract( s / 12. ) * 12. );
        painted = max( edge, max( mid, dash ) ) * smoothstep( .08, .5, kn( r * vec2( 7., 2.2 ) ) + .32 ); vec3 ink = mix( uLine, ${city || this.kind === 'pass' ? 'vec3( .85, .55, .07 )' : 'uLine'}, mid );
        diffuseColor.rgb = mix( diffuseColor.rgb, ink * ( .62 + .3 * texture2D( map, vMapUv ).g ), painted * .9 );
        float puddle = kn( r * vec2( .26, .085 ) + 31. ) * .65 + kn( r * vec2( .9, .3 ) ) * .35; wetness = uWet * smoothstep( .36, .62, puddle + smoothstep( 6.4, 7.9, ax ) * .16 - patchy * .1 ); wetness = max( wetness, uWet * .42 );
        diffuseColor.rgb *= mix( 1., .42, wetness ); }`,
      surface: 'roughnessFactor = mix( clamp( roughnessFactor * 1.02, .55, 1. ), .5, painted * .6 ); roughnessFactor = mix( roughnessFactor, .07, wetness ); roughnessFactor *= 1. - .3 * worn * ( 1. - wetness );', // where tyres run, the stone is polished and catches the light
      ...(!q.lite && L.head >= 1.5 && { glow: `{ vec2 k = vec2( min( abs( abs( vRoad.x ) - 4. ), abs( vRoad.x ) ) , ( fract( ( vRoad.y - 1.8 ) / 12. ) - .5 ) * 12. ); float d = length( cameraPosition - vWorld ), eye = smoothstep( .075, .045, abs( k.x ) ) * smoothstep( .09, .05, abs( k.y ) ) * smoothstep( 95., 20., d ); totalEmissiveRadiance += ( abs( vRoad.x ) < 1. ? vec3( 1., .72, .3 ) : vec3( .9, .95, 1. ) ) * eye * 2.6; }` }), // cat’s eyes between the dashes
      normal: 'normal = normalize( mix( normal, normalize( vNormal ), smoothstep( .2, .95, wetness ) ) );',
      end: q.ssr && L.wet > 0.3 ? 'gl_FragColor.a = 1. - clamp( wetness, 0., 1. );' : '' }));
    for (const fork of [null, ...this.track.forks.filter((f) => !f.rough)]) { const surf = new THREE.Mesh(this.strip([[-W, -0.02], [-W / 2, 0.02], [0, 0.04], [W / 2, 0.02], [W, -0.02]], { u: 'lat', fork }), m); surf.receiveShadow = true; this.scene.add(surf); }
    // Verge between road and barrier
    const vergeSet = { harbour: 'concrete', city: 'concrete', pass: 'gravel', desert: 'gravel', coast: 'concrete' }[this.kind], tint = { harbour: '#8f8c88', city: '#70737c', pass: '#77766e', desert: '#c79a78', coast: '#c9bfae' }[this.kind];
    const v = this.mat(S[vergeSet], { color: tint, roughness: 1 }, this.roadKit({ color: 'diffuseColor.rgb *= mix( .7, 1.1, kn( vRoad * vec2( .8, .14 ) ) ) * ( 1. - .35 * smoothstep( 8.35, 8., abs( vRoad.x ) ) );', surface: city ? 'roughnessFactor = mix( roughnessFactor, .25, uWet * .6 * kn( vRoad * .4 ) );' : '' }));
    this.sides([[W, -0.03], [WALL + 0.2, -0.05], [WALL + 2, city ? -0.05 : -0.3], [18, -3]], v, { u: 'lat', tile: 3, slope: true, use: (p) => !this.zones.some((z) => z.kind === 'cable' && p.at >= z.s0 && p.at < z.s1) });
    // Raised kerbs on the bends
    const bend = (p) => Math.abs(p.curv) > 0.0065, kerb = this.mat(S.concrete, { roughness: 0.8 }, this.roadKit({ color: `{ float k = step( .5, fract( vRoad.y / 2.4 ) ), wear = kn( vRoad * vec2( 5., 1.4 ) ); diffuseColor.rgb *= mix( vec3( .95, .94, .9 ), ${this.kind === 'pass' ? 'vec3( .95, .55, .05 )' : 'vec3( .75, .05, .035 )'}, k ) * mix( .5, 1.15, wear ); }` }));
    this.sides([[W - 0.12, -0.02], [W + 0.02, 0.055], [W + 0.7, 0.075], [W + 0.85, -0.05]], kerb, { u: 'lat', tile: 2, use: bend });
  }

  // Branches that are not tarmac: earth, gravel or sand with wheel ruts, and natural banks instead of crash barriers
  rough() {
    const F = this.track.forks.filter((f) => f.rough), S = this.A.surface, W = ROAD_HALF, q = this.q; if (!F.length) return;
    const GROUND = { dirt: ['gravel', '#8a6446', '#5c4230'], forest: ['forest', '#8d7356', '#54422f'], gravel: ['gravel', '#a59c8e', '#7c7163'], sand: ['sand', '#e2ab80', '#b98055'], works: ['gravel', '#c9ab84', '#8f7552'] };
    for (const f of F) {
      const [set, tint, dark] = GROUND[f.kind], tex = S[set] || S.gravel || S.concrete, grow = { pass: '#5c6a42', coast: '#8f9c5c', desert: '#c98f68', harbour: '#6d6256', city: '#6b6459' }[this.kind];
      const m = this.mat(tex, { roughness: 1, normalScale: new THREE.Vector2(1.6, 1.6) }, this.roadKit({ uniforms: { uTint: { value: new THREE.Color(tint) }, uDark: { value: new THREE.Color(dark) }, uGrow: { value: new THREE.Color(grow) } }, frag: 'uniform vec3 uTint, uDark, uGrow;',
        color: `{ vec2 r = vRoad; float x = r.x * ${(f.half / W).toFixed(3)}, wob = ( kn( vec2( r.y * .045, 3. ) ) - .5 ) * 1.4, rut = min( abs( abs( x - wob ) - .95 ), abs( abs( x + wob * .6 + .5 ) - 1.05 ) + .25 ), g = dot( diffuseColor.rgb, vec3( .333 ) ) * 2.;
          float big = kn( r * vec2( .16, .05 ) ), fine = kn( r * vec2( 1.7, .9 ) ); vec3 c = mix( uTint, uDark, smoothstep( .55, .05, rut ) * .8 + smoothstep( .55, .8, big ) * .45 ) * mix( .55, 1.35, g * .6 + fine * .4 );
          c = mix( c, uGrow * mix( .6, 1.2, fine ), ( smoothstep( .3, .0, abs( x - wob ) ) * .55 + smoothstep( ${(f.half - 1.7).toFixed(1)}, ${f.half.toFixed(1)}, abs( x ) ) * .8 ) * smoothstep( .3, .6, fine ) ); diffuseColor.rgb = c;
          float wet = ${this.look.wet > 0.3 ? 'smoothstep( .6, .8, big )' : '0.'}; diffuseColor.rgb *= 1. - .5 * wet; }`, surface: this.look.wet > 0.3 ? 'roughnessFactor = mix( 1., .16, smoothstep( .62, .8, kn( vRoad * vec2( .16, .05 ) ) ) );' : 'roughnessFactor = 1.;' }));
      const surf = new THREE.Mesh(this.strip([[-W, 0.02], [-W * 0.6, 0.05], [-W * 0.2, -0.02], [0, 0.07], [W * 0.2, -0.02], [W * 0.6, 0.05], [W, 0.02]], { u: 'lat', tile: 3, fork: f }), m); surf.receiveShadow = true; this.scene.add(surf);
      // The bank: scruffy ground rising from the track's edge, then falling away
      const bank = this.mat(S[{ pass: 'forest', coast: 'grass', desert: 'sand' }[this.kind]] || S.gravel, { roughness: 1, color: { pass: '#66704f', coast: '#a3ae72', desert: '#d39a72' }[this.kind] || tint }, this.roadKit({ color: 'diffuseColor.rgb *= mix( .55, 1.2, kn( vRoad * vec2( 1.3, .4 ) ) );' }));
      const high = f.kind === 'works' ? 0.35 : 1.05; this.sides([[W - 0.1, 0.0], [W + 1.2, 0.05], [WALL - 0.1, 0.18], [WALL + 0.9, high], [WALL + 2.2, high * 0.9], [WALL + 5, -0.5], [WALL + 9, -3.4]], bank, { u: 'lat', tile: 3, slope: true, on: [f] });
    }
    this.trackside(F);
  }

  // What stands along a rough branch: fences, stones and undergrowth, or a building site
  trackside(F) {
    const r = rng(41), put = {}, add = (name, f, s, side, off, ry = r() * 6.28, k = 1, y = 0) => { if (!this.room(s, side, off, f)) return; const c = this.track.route(s, true), a = this.near(off, s, f); (put[name] ||= []).push({ x: c.x - c.tz * a * side, y: c.y + y, z: c.z + c.tx * a * side, ry: ry == null ? c.h + (side > 0 ? Math.PI / 2 : -Math.PI / 2) : ry, s: k }); };
    const posts = [], rails = []; const has = (n) => !!this.A.prop[n], pick = (l) => { const h = l.filter(has); return h[Math.floor(r() * h.length)]; };
    for (const f of F) for (const side of [-1, 1]) {
      if (f.kind === 'works') { for (let s = f.s0 + 16; s < f.s1 - 16; s += 4.6) add('barrier', f, s, side, WALL + 0.3, null, 0.86); for (let s = f.s0 + 30; s < f.s1 - 30; s += 13) { const n = pick(['traffic-cone', 'tyre-stack', 'boulder', 'traffic-cone']); if (n) add(n, f, s + r() * 6, side, WALL + 1.6 + r() * 1.6, undefined, n === 'boulder' ? 0.4 : 1); } continue; }
      for (let s = f.s0 + 22; s < f.s1 - 22; s += 3.2 + r() * 3) { const n = r() < 0.24 ? 'boulder' : 'shrub'; add(n, f, s, side, WALL + 0.9 + r() * 3, undefined, n === 'boulder' ? 0.25 + r() * 0.35 : 0.6 + r() * 0.8, 0.6); }
      if (this.kind === 'pass') for (let s = f.s0 + 30; s < f.s1 - 30; s += 7 + r() * 5) add(r() < 0.5 ? 'pine' : 'pine-b', f, s, side, WALL + 3.4 + r() * 3, undefined, 0.7 + r() * 0.5, -0.4);
      for (let s = f.s0 + 24; s < f.s1 - 24; s += 3) if (this.room(s, side, WALL + 0.2, f) && noise(s * 0.06 + side * 50, 3) > 0.35) { const at = (q) => { const c = this.track.route(q, true), a = this.near(WALL + 0.25, q, f) * side; return [c.x - c.tz * a, c.y + 0.25, c.z + c.tx * a]; }, a = at(s), b = at(s + 3), len = Math.hypot(b[0] - a[0], b[2] - a[2]), h = Math.atan2(b[0] - a[0], b[2] - a[2]); posts.push([...a, h]); for (const y of [0.42, 0.78]) rails.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + y, (a[2] + b[2]) / 2, h, Math.atan2(b[1] - a[1], len), len]); }
    }
    for (const [n, l] of Object.entries(put)) this.crowd(n, l, n === 'shrub' ? { shadow: false, near: 0.7, far: 0.5 } : {});
    if (!posts.length) return; const wood = light(new THREE.MeshStandardMaterial({ color: '#6a5540', roughness: 0.95 }), { color: 'diffuseColor.rgb *= mix( .5, 1.25, kn( vWorld.xz * 3. + vWorld.y * 9. ) );' }), o = new THREE.Object3D();
    const P = new THREE.InstancedMesh(box(0.13, 1.15, 0.13), wood, posts.length), R = new THREE.InstancedMesh(box(0.05, 0.13, 1), wood, rails.length);
    posts.forEach(([x, y, z, h], i) => { o.position.set(x, y + 0.45, z); o.rotation.set(Math.sin(i * 7) * 0.05, h, Math.cos(i * 5) * 0.06, 'YXZ'); o.scale.set(1, 1, 1); o.updateMatrix(); P.setMatrixAt(i, o.matrix); }); rails.forEach(([x, y, z, h, t, l], i) => { o.position.set(x, y, z); o.rotation.set(-t, h, 0, 'YXZ'); o.scale.set(1, 1, l); o.updateMatrix(); R.setMatrixAt(i, o.matrix); });
    for (const m of [P, R]) { m.castShadow = this.q.shadow > 0; m.receiveShadow = true; m.frustumCulled = false; this.scene.add(m); }
  }

  barriers() {
    const S = this.A.surface, k = this.kind, steel = (c) => light(new THREE.MeshStandardMaterial({ color: c, metalness: 0.85, roughness: 0.42, envMapIntensity: 1 }), this.roadKit({ color: 'diffuseColor.rgb *= mix( .55, 1.05, kn( vRoad * vec2( 3., .7 ) ) ) * ( .85 + .15 * step( .02, fract( vRoad.y / 4. ) ) );', surface: 'roughnessFactor = mix( .3, .62, kn( vRoad.yx * .8 ) );' }));
    const conc = (c, extra = '') => this.mat(S.concrete, { color: c, roughness: 0.95 }, this.roadKit({ color: `{ float g = dot( diffuseColor.rgb, vec3( .3, .6, .1 ) ) / max( .001, dot( diffuse, vec3( .3, .6, .1 ) ) ); diffuseColor.rgb = diffuse * mix( .34, g, .42 ); float j = fract( vRoad.y / 4. ) * 4.; diffuseColor.rgb *= mix( .62, 1.12, kn( vec2( vRoad.y * .35, vWorld.y * 1.4 ) ) ) * mix( .28, 1., smoothstep( .012, .035, min( j, 4. - j ) ) ); ${extra} }` }));
    const jersey = [[WALL - 0.02, -0.06], [WALL, 0.1], [WALL + 0.16, 0.34], [WALL + 0.24, 0.92], [WALL + 0.27, 0.95], [WALL + 0.42, 0.95], [WALL + 0.45, 0.92], [WALL + 0.66, -0.3]];
    if (k === 'harbour') this.sides(jersey, conc('#c3bfb8', 'float a = step( .75, fract( vRoad.y / 16. ) ); diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 1., .28, .10 ), a * step( .25, kn( vRoad * vec2( 9., 1.6 ) ) ) );'), { hard: true, cast: true });
    else if (k === 'city') {
      this.sides([[WALL, -0.06], [WALL + 0.03, 0.42], [WALL + 0.32, 0.42], [WALL + 0.34, 0.1], [WALL + 6.6, 0.12], [WALL + 6.7, -0.7]], conc('#8b8e96', 'if ( abs( vRoad.x ) > 11. ) { vec2 g = abs( fract( vRoad / 1.2 ) - .5 ); diffuseColor.rgb *= mix( .62, 1., smoothstep( .5, .475, max( g.x, g.y ) ) ) * mix( .8, 1.1, kh( floor( vRoad / 1.2 ) ) ); }'), { hard: true });
      for (const y of [0.66, 0.92]) this.sides([[WALL + 0.12, y], [WALL + 0.09, y + 0.035], [WALL + 0.12, y + 0.07], [WALL + 0.17, y + 0.07], [WALL + 0.2, y]], steel('#9aa0ab'), {});
      this.posts(4, WALL + 0.15, [0.07, 0.62, 0.07], 0.7, '#6d727c');
    } else if (k === 'coast') {
      this.sides([[WALL, -0.06], [WALL + 0.02, 0.62], [WALL - 0.03, 0.64], [WALL - 0.03, 0.74], [WALL + 0.42, 0.74], [WALL + 0.42, 0.6], [WALL + 0.38, -0.9]], conc('#efe9dd'), { hard: true, cast: true });
    } else {
      this.sides([[WALL + 0.02, 0.40], [WALL - 0.05, 0.45], [WALL - 0.05, 0.50], [WALL + 0.04, 0.56], [WALL - 0.05, 0.62], [WALL - 0.05, 0.67], [WALL + 0.02, 0.72], [WALL + 0.06, 0.72], [WALL + 0.06, 0.40]], steel('#b4b8be'), { cast: true });
      this.posts(4, WALL + 0.16, [0.12, 1.1, 0.14], 0.2, '#8b8f95');
    }
  }
  posts(gap, off, size, y, color) { if (this.q.lite) gap *= 2;
    const list = this.along(gap, off), m = new THREE.InstancedMesh(box(...size), light(new THREE.MeshStandardMaterial({ color, metalness: 0.7, roughness: 0.5 })), list.length), o = new THREE.Object3D();
    list.forEach((p, i) => { o.position.set(p.x, p.y + y, p.z); o.rotation.y = p.ry; o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.frustumCulled = false; this.scene.add(m);
  }

  // Evenly spaced placements on both sides of the road.
  along(gap, off, filter) {
    const out = [], T = this.track, put = (c, side, s, f) => { if (this.room(s, side, off, f) && (f || this.clear(s, off)) && (!filter || filter(c, side, s))) { const a = this.near(off, s, f); out.push({ x: c.x - c.tz * a * side, y: c.y, z: c.z + c.tx * a * side, ry: c.h + (side > 0 ? Math.PI / 2 : -Math.PI / 2), s: 1 }); } };
    for (let s = 0; s < T.length - gap / 2; s += gap) for (const side of [-1, 1]) {
      put(T.at(s), side, s, null);
    }
    for (const f of T.forks) if (!f.rough) for (let s = Math.ceil(f.s0 / gap) * gap; s < f.s1; s += gap) for (const side of [-1, 1]) put(T.route(s, true), side, s, f);
    return out;
  }

  crowd(name, list, opts) { const m = this.A.prop[name]; if (m && list.length) this.crowds.push(new Crowd(this.scene, m, list, this.q, opts)); }

  startLine() {
    const T = this.track, c = T.at(0), dark = light(new THREE.MeshStandardMaterial({ color: '#17191f', roughness: 0.45, metalness: 0.7 }));
    const chk = canvasTexture(256, 64, (g) => { for (let x = 0; x < 32; x++) for (let y = 0; y < 8; y++) { const v = 200 + Math.random() * 30; g.fillStyle = (x + y) % 2 ? `rgb(${v},${v},${v})` : '#1b1b1e'; g.fillRect(x * 8, y * 8, 8, 8); } }, { aniso: 8 });
    const line = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2 - 1, 2), new THREE.MeshStandardMaterial({ map: chk, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }));
    line.rotation.set(-Math.PI / 2, 0, 0); const lg = new THREE.Group(); lg.add(line); lg.position.set(c.x, c.y + 0.055, c.z); lg.rotation.y = c.h; line.receiveShadow = true;
    const g = new THREE.Group(); g.position.set(c.x, c.y, c.z); g.rotation.y = c.h;
    // Truss gantry with a screen
    const p = [], bar = (w, h, d, x, y, z) => p.push(part(box(w, h, d), '#fff', x, y, z)), X = WALL + 0.9;
    for (const s of [-1, 1]) { for (const [dx, dz] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) bar(0.09, 8.6, 0.09, s * X + dx, 4.3, dz); for (let y = 0.6; y < 8.6; y += 0.8) { bar(0.6, 0.05, 0.05, s * X, y, -0.3); bar(0.6, 0.05, 0.05, s * X, y, 0.3); bar(0.05, 0.05, 0.6, s * X - 0.3, y, 0); bar(0.05, 0.05, 0.6, s * X + 0.3, y, 0); } bar(1.3, 0.3, 1.3, s * X, 0.1, 0); }
    for (const [y, z] of [[7.3, -0.3], [8.5, -0.3], [7.3, 0.3], [8.5, 0.3]]) bar(X * 2, 0.09, 0.09, 0, y, z);
    for (let x = -X; x < X; x += 1) { bar(0.05, 1.2, 0.05, x, 7.9, -0.3); bar(0.05, 0.05, 0.6, x, 8.5, 0); }
    const truss = new THREE.Mesh(merge(p), dark); truss.castShadow = this.q.shadow > 0; g.add(truss);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.9), new THREE.MeshBasicMaterial({ map: signTexture(T.def.name, '#0c0e13', '#ffc21a'), color: new THREE.Color(1.5, 1.5, 1.5) })); sign.position.set(0, 7.9, -0.4); sign.rotation.y = Math.PI; g.add(sign);
    this.startLights = []; for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.CircleGeometry(0.26, 20), new THREE.MeshBasicMaterial({ color: '#220404' })); l.position.set(s * (5 + i * 0.75), 7.9, -0.41); l.rotation.y = Math.PI; g.add(l); (this.startLights[i] ||= []).push(l); }
    const hood = []; for (const s of [-1, 1]) hood.push(part(box(2.5, 0.9, 0.1), '#fff', s * 5.75, 7.9, -0.34)); g.add(new THREE.Mesh(merge(hood), dark));
    // Painted grid boxes
    const boxes = []; for (let i = 0; i < 6; i++) { const d = T.at(-10 - i * 8 + 2.7), lat = i % 2 ? 3.4 : -3.4, m = new THREE.Matrix4().makeRotationY(d.h).setPosition(d.x - d.tz * lat, d.y + 0.05, d.z + d.tx * lat); for (const [w, h, x, z] of [[2.6, 0.14, 0, 0], [0.14, 1.6, -1.23, -0.8], [0.14, 1.6, 1.23, -0.8]]) boxes.push(part(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), '#fff', x, 0, z).applyMatrix4(m)); }
    const grid = new THREE.Mesh(merge(boxes), new THREE.MeshStandardMaterial({ color: '#cfcdc6', roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 })); grid.receiveShadow = true;
    this.scene.add(lg, g, grid);
  }
  setStart(n) { // three red lights, then green
    this.startLights.forEach((pair, i) => pair.forEach((l) => l.material.color.set(n === 'go' ? '#1eff6a' : i < n ? '#ff1c10' : '#220404').multiplyScalar(n === 'go' || i < n ? 6 : 1)));
  }

  cornerSigns() {
    const T = this.track, tex = canvasTexture(256, 128, (g) => {
      g.fillStyle = '#d9a514'; g.fillRect(0, 0, 256, 128); g.strokeStyle = '#15151a'; g.lineWidth = 6; g.strokeRect(5, 5, 246, 118); g.lineWidth = 26;
      for (const x of [40, 110, 180]) { g.beginPath(); g.moveTo(x, 16); g.lineTo(x + 40, 64); g.lineTo(x, 112); g.stroke(); }
    }, { aniso: 8 }), mats = [], legs = [];
    const spots = []; for (let s = 0; s < T.length; s += 14) spots.push([s, null]); for (const f of T.forks) for (let s = f.s0; s < f.s1; s += 14) spots.push([s, f]);
    for (const [s, f] of spots) {
      const c = T.route(s, !!f); if (Math.abs(c.curv) < 0.0095) continue;
      const side = -Math.sign(c.curv), wide = WALL + 1.2, off = this.near(wide, s, f); if (!this.room(s, side, wide, f) || (!f && !this.clear(s, wide))) continue; mats.push({ x: c.x - c.tz * off * side, y: c.y, z: c.z + c.tx * off * side, ry: c.h + Math.PI, f: Math.sign(c.curv) });
    }
    if (!mats.length) return;
    const g = [], b = []; for (const p of mats) { const M = new THREE.Matrix4().makeRotationY(p.ry).setPosition(p.x, p.y, p.z), q = new THREE.PlaneGeometry(2.2, 1.1), uv = q.attributes.uv; if (p.f < 0) for (let i = 0; i < 4; i++) uv.setX(i, 1 - uv.getX(i)); q.translate(0, 1.75, 0.03); g.push(q.applyMatrix4(M)); b.push(part(box(2.24, 1.14, 0.03), '#fff', 0, 1.75, 0).applyMatrix4(M), part(box(0.08, 2, 0.08), '#fff', -0.7, 0.8, -0.05).applyMatrix4(M), part(box(0.08, 2, 0.08), '#fff', 0.7, 0.8, -0.05).applyMatrix4(M)); }
    const strip = (l) => l.map((x) => { const y = x.index ? x.toNonIndexed() : x; for (const k of Object.keys(y.attributes)) if (!['position', 'normal', 'uv'].includes(k)) y.deleteAttribute(k); return y; });
    this.scene.add(new THREE.Mesh(merge(strip(g)), light(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: this.kind === 'coast' ? 0 : 0.10 }))));
    this.scene.add(new THREE.Mesh(merge(strip(b)), light(new THREE.MeshStandardMaterial({ color: '#6c7077', metalness: 0.7, roughness: 0.5 }))));
  }

  lamps() {
    const L = this.look;
    this.crowd('streetlight', this.lampsAt.filter((l) => !l.inside).map((l) => ({ ...l, s: 1 })), { glow: L.lampPow ? 9 : 0, shadow: false, near: 1.6 });
    if (L.lampPow) this.glows(this.lampsAt.filter((l) => !l.inside).map((l) => l.head), L.lamp, this.kind === 'harbour' ? 1 : 1.5, 0.5);
    if (L.few) this.glows(this.along(26, WALL - 0.06).map((p) => [p.x, p.y + 0.82, p.z]), '#ff8a3a', 0.5, 0.8); // reflectors on the guard rail
  }

  glows(points, color, size, opacity = 0.7) {
    if (!points.length) return null;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
    const m = new THREE.Points(g, new THREE.PointsMaterial({ map: glowTexture(), color, size, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); keepMask(m.material); this.scene.add(m); return m;
  }

  // Random placements that never touch the road. fn may return overrides, or null to skip.
  // `cluster` groups them, the way trees and rocks really grow, instead of an even spread.
  scatter(count, min, max, fn = () => ({}), cluster = 0, apart = 0) {
    const out = [], T = this.track, r = this.rand;
    for (let i = 0, tries = 0; i < count && tries < count * 6; tries++) {
      const at = r() * T.length, c = T.at(at), side = r() < 0.5 ? -1 : 1, off = min + (max - min) * r() ** 1.5, x = c.x - c.tz * off * side, z = c.z + c.tx * off * side;
      if (!this.clear(at, off)) continue;
      if (apart && out.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < apart * apart)) continue;
      if (cluster && fbm(x * cluster, z * cluster, 2) < 0.34 + r() * 0.1) continue;
      if (this.roadInfo(x, z).d < min - 1) continue;
      const y = this.groundY(x, z), extra = fn(r, y, c, side); if (!extra) continue;
      out.push({ x, y: y - 0.1, z, ry: r() * 6.28, s: 0.8 + r() * 0.5, ...extra }); i++;
    }
    return out;
  }

  scenery() {
    const k = this.kind, n = (v) => Math.round(v * this.q.crowd), r = this.rand;
    const face = (c, side) => c.h + (side > 0 ? Math.PI / 2 : -Math.PI / 2); // front turned to the road
    if (k === 'harbour') {
      const cols = ['#a8431f', '#1d5f63', '#b8862a', '#8e2320', '#2f4574', '#b9b5a8', '#5d3a2c', '#44574a'], all = [];
      // Straight stacks in rows, as a real yard is laid out
      const T = this.track; for (let s = 20; s < T.length; s += 26) for (const side of [-1, 1]) { if (r() < 0.22 || !this.clear(s, 20)) continue; const c = T.at(s), rows = 1 + Math.floor(r() * 3), long = r() < 0.7; for (let j = 0; j < rows; j++) for (let e = 0; e < (long ? 3 : 2); e++) {
        const off = 15.5 + j * 2.75 + (long ? 0 : 3), al = (e - 1) * 6.4, x = c.x + c.tx * al - c.tz * off * side, z = c.z + c.tz * al + c.tx * off * side; if (this.roadInfo(x, z).d < 14) continue; const h = 1 + Math.floor(r() * (1.6 + j)), y = this.groundY(x, z);
        for (let q = 0; q < h; q++) all.push({ x: x + (r() - 0.5) * 0.12, y: y + q * 2.6, z: z + (r() - 0.5) * 0.12, ry: c.h + Math.PI / 2 + (r() < 0.5 ? Math.PI : 0), s: 1, color: cols[Math.floor(r() * cols.length)] }); } }
      this.crowd('container', all, { tinted: true });
      this.crowd('gantry-crane', this.scatter(7, 38, 46, (r, y, c, side) => ({ ry: face(c, -side), s: 1 }), 0, 70), { far: 3, near: 2 });
      this.crowd('warehouse', this.scatter(n(12), 34, 42, (r, y, c, side) => ({ ry: face(c, side), s: 1 }), 0, 48), { near: 1.6, far: 2, glow: 2.5 });
      this.crowd('boat', this.scatter(9, 100, 260, () => ({ y: -1.8, s: 1 })), { far: 3, near: 2, glow: 3 });
      this.crowd('power-pole', this.along(46, 24, (c, s2) => s2 > 0), {});
    } else if (k === 'city') {
      const kit = buildCity(this, this.A, this.q), m = this.A.prop['rooftop-kit'];
      if (m) ['ac', 'vent', 'tank', 'antenna'].forEach((name, i) => { const node = m.getObjectByName(name); if (!node) return; const wrap = new THREE.Group(), c = node.clone(); c.position.set(0, 0, 0); c.name = 'lod0'; wrap.add(c); wrap.updateMatrixWorld(true); const l = kit.filter((p) => p.k === i); if (l.length) this.crowds.push(new Crowd(this.scene, wrap, l, this.q, { shadow: false, far: 0.6 })); });
      this.crowd('broadleaf', this.along(18, WALL + 3.6, () => r() < 0.42).map((p) => ({ ...p, y: p.y + 0.05, ry: r() * 6, s: 0.7 + r() * 0.35 })), { sway: 0.004 });
      this.crowd('bus-shelter', this.along(210, WALL + 3.4, (c, s2) => r() < 0.6), { glow: 4 });
      if (this.beacons.length) this.beacon = this.glows(this.beacons, '#ff2a1a', 7, 1);
    } else if (k === 'pass') {
      const tree = () => ({ s: 0.75 + r() * 0.75 });
      this.crowd('pine', this.scatter(n(1500), 15, 230, tree, 0.02), { sway: 0.003, farTint: '#6f7f78' }); this.crowd('pine-b', this.scatter(n(1100), 15, 200, tree, 0.025), { sway: 0.004, farTint: '#6f7f78' });
      this.crowd('boulder', this.scatter(n(150), 14, 90, () => ({ s: 0.5 + r() ** 2 * 2.6 }), 0.05), {}); this.crowd('shrub', this.scatter(n(320), 13, 40, () => ({ s: 0.7 + r() * 0.9 })), { shadow: false, near: 0.6, far: 0.4 });
      this.crowd('power-pole', this.along(52, 15.5, (c, s2) => s2 > 0), {});
    } else if (k === 'desert') {
      this.crowd('saguaro', this.scatter(n(170), 15, 130, () => ({ s: 0.7 + r() * 0.8 }), 0.03), {}); this.crowd('shrub', this.scatter(n(620), 12.5, 90, () => ({ s: 0.5 + r() * 0.8 })), { shadow: false, near: 0.6, far: 0.45, tint: '#d8c49a' });
      this.crowd('boulder', this.scatter(n(230), 14, 120, () => ({ s: 0.35 + r() ** 2 * 2.4 }), 0.045), { tint: '#e0a080' });
      const tw = this.scatter(14, 70, 190, () => ({ ry: 0.5, s: 1.1 })); this.crowd('turbine-tower', tw, { far: 3, near: 2 }); this.rotors(tw);
      this.crowd('roadhouse', this.scatter(3, 26, 30, (r, y, c, side) => ({ ry: face(c, side), s: 1 }), 0, 150), { near: 2, far: 2, glow: 7 }); this.crowd('power-pole', this.along(48, 16, (c, s2) => s2 > 0), {});
      this.mesas();
    } else {
      this.crowd('palm', this.along(17, WALL + 2.4, () => r() < 0.7).map((p) => ({ ...p, y: p.y - 0.4, ry: r() * 6, s: 0.8 + r() * 0.4 })), { sway: 0.008 });
      const land = (o) => (q, y, c, side) => (y > 0.3 ? o(q, y, c, side) : null);
      this.crowd('palm', this.scatter(n(90), 18, 60, land(() => ({ s: 0.7 + r() * 0.5 })), 0.03), { sway: 0.008 }); this.crowd('shrub', this.scatter(n(420), 13.5, 48, land(() => ({ s: 0.7 + r() * 1.2 })), 0.05), { shadow: false, near: 0.7, far: 0.5, tint: '#b8cc8a' });
      for (const v of ['villa-a', 'villa-b']) this.crowd(v, this.scatter(n(18), 25, 42, land((q, y, c, side) => ({ ry: face(c, side), s: 1 })), 0, 34), { near: 1.4, far: 2 });
      this.crowd('lighthouse', this.scatter(2, 36, 60, () => ({ s: 1.25 }), 0, 200), { near: 3, far: 3, glow: 6 }); this.crowd('boulder', this.scatter(60, 50, 110, (q, y) => (y < 1 ? { y: Math.max(y, -2.6), s: 1.4 + r() * 3.4 } : null)), { far: 1.5 }); this.crowd('boat', this.scatter(6, 170, 380, () => ({ y: -1.8, s: 1 })), { far: 3, near: 2 });
    }
    this.crowd('tyre-stack', this.along(9, WALL + 0.95, (c, side) => Math.abs(c.curv) > 0.012 && side === -Math.sign(c.curv) && k !== 'city'), { far: 0.5, shadow: false });
    // Billboards with home-grown sponsors
    const ads = [['Marlo’s Motors', '#0f5b52', '#f7f3e8', 'Fixed by morning'], ['Pip', '#f0b414', '#1a1a22', 'Small car. Big ideas.'], ['Night Oil', '#b8321c', '#f7f3e8', 'Runs till sunrise'], ['Kerb Cola', '#f1ece0', '#c4261d', 'Take the inside line']], legs = [], T = this.track;
    if (k !== 'city') ads.forEach((a, i) => {
      const c = T.at(T.length * (0.14 + i * 0.235)), side = i % 2 ? 1 : -1, off = WALL + 6.5, p = { x: c.x - c.tz * off * side, y: c.y - 0.8, z: c.z + c.tx * off * side, ry: c.h + Math.PI + side * 0.42 };
      if (this.roadInfo(p.x, p.z).d < WALL + 5) return;
      const M = new THREE.Matrix4().makeRotationY(p.ry).setPosition(p.x, p.y, p.z), t = signTexture(...a), m = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 3.6).translate(0, 6.2, 0.2).applyMatrix4(M), light(new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, emissive: '#fff', emissiveMap: t, emissiveIntensity: k === 'coast' ? 0 : 0.55 }))); this.scene.add(m);
      for (const q of [part(box(10, 4, 0.3), '#fff', 0, 6.2, 0), part(box(0.4, 5.4, 0.4), '#fff', -3.4, 2.2, -0.1), part(box(0.4, 5.4, 0.4), '#fff', 3.4, 2.2, -0.1), part(box(10, 0.1, 0.9), '#fff', 0, 4.1, 0.5)]) legs.push(q.applyMatrix4(M));
    });
    if (legs.length) { const m = new THREE.Mesh(merge(legs), light(new THREE.MeshStandardMaterial({ color: '#3c4048', metalness: 0.7, roughness: 0.55 }))); m.castShadow = this.q.shadow > 0; this.scene.add(m); }
  }

  rotors(list) {
    const model = this.A.prop['turbine-rotor']; if (!model) return;
    for (const p of list) { const g = new THREE.Group(), c = (model.getObjectByName('lod0') || model).clone(); c.position.set(0, 0, 0); g.add(c); g.position.set(p.x + Math.sin(p.ry) * 3.3 * p.s, p.y + 45 * p.s, p.z + Math.cos(p.ry) * 3.3 * p.s); g.rotation.y = p.ry; g.scale.setScalar(p.s); c.rotation.z = this.rand() * 6; this.spinners.push(c); this.scene.add(g); }
  }

  mesas() {
    const mat = this.mat(this.A.surface.rock, { color: '#a8674c', roughness: 1 }, { color: 'diffuseColor.rgb *= mix( .7, 1.15, kn( vec2( vWorld.y * .35, 2. ) ) ) * mix( .85, 1.1, kn( vWorld.xz * .05 ) );' });
    for (const p of this.scatter(16, 170, 380, () => ({ s: 1 }))) {
      const H = 26 + this.rand() * 46, R = 26 + this.rand() * 46, N = 56, M = 12, pos = [], uv = [], idx = [], o = this.rand() * 50;
      for (let j = 0; j <= M + 1; j++) for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2, v = Math.min(1, j / M), c = Math.cos(a), s = Math.sin(a), rag = fbm(c * 3 + o, s * 3 + v * 1.4, 4), talus = v < 0.4 ? 1.75 - v * 1.7 : 1.06 - (v - 0.4) * 0.12, rr = j > M ? 0 : R * talus * (0.72 + rag * 0.62); pos.push(c * rr, H * v - 4 + (j > M ? 1.5 : 0), s * rr * 0.8); uv.push((i / N) * 16, v * (H / 9)); if (j <= M && i < N) { const b = j * (N + 1) + i; idx.push(b, b + N + 1, b + 1, b + 1, b + N + 1, b + N + 2); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat); m.position.set(p.x, p.y, p.z); this.scene.add(m);
    }
  }

  makeRain() {
    const n = this.q.rain, pos = new Float32Array(n * 6);
    this.rainSeed = Array.from({ length: n }, () => [Math.random() * 44 - 22, Math.random() * 18, Math.random() * 44 - 22]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#aebcd8', transparent: true, opacity: 0.2, fog: false, depthWrite: false })); keepMask(this.rain.material); this.rain.frustumCulled = false; this.scene.add(this.rain);
  }

  update(dt, camera, vel) {
    this.time = (this.time || 0) + dt; shared.uTime.value = this.time;
    const P = camera.position; this.dome.position.copy(P);
    const f = camera.getWorldDirection((this._d ||= new THREE.Vector3()));
    if (!this.last || this.last.distanceToSquared(P) > 36 || this.lastDir.dot(f) < 0.985) { (this.last ||= new THREE.Vector3()).copy(P); (this.lastDir ||= new THREE.Vector3()).copy(f); for (const c of this.crowds) c.update(P, f); }
    if (this.q.shadow) { // the shadow window travels ahead of the camera, in whole texels so edges do not shimmer
      const R = this.shadowR, k = (2 * R) / this.q.shadow, x = P.x + f.x * R * 0.72, z = P.z + f.z * R * 0.72, d = shared.uSunDir.value; this.sun.target.position.set(Math.round(x / k) * k, P.y - 2, Math.round(z / k) * k); this.sun.position.copy(this.sun.target.position).addScaledVector(d, 150); this.sun.target.updateMatrixWorld();
    } else { this.sun.position.copy(shared.uSunDir.value).multiplyScalar(100); }
    this.forks.update(dt); this.works.update(P); if (this.rain) this.rain.visible = !this.indoors;
    for (const s of this.spinners) s.rotation.z += dt * 0.9;
    if (this.beacon) this.beacon.material.opacity = Math.max(0, Math.sin(this.time * 2.4)) ** 3;
    if (this.rain) {
      const a = this.rain.geometry.attributes.position, w = (v, c) => c + ((((v - c + 22) % 44) + 44) % 44) - 22;
      this.rainSeed.forEach((s, i) => {
        s[1] -= dt * 30; if (s[1] < -6) s[1] += 18;
        const x = w(s[0], P.x), z = w(s[2], P.z), y = P.y + s[1] - 5;
        a.setXYZ(i * 2, x, y, z); a.setXYZ(i * 2 + 1, x - vel.x * 0.01, y + 0.6, z - vel.z * 0.01);
      });
      a.needsUpdate = true;
    }
  }

  dispose() { disposeTree(this.scene); this.envs?.forEach((e) => e.dispose()); this.sun.shadow.map?.dispose(); }
}
