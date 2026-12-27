// Things that float in the world to help the player: arrows over the road before each turn, a marker over things worth
// breaking, the ring round the pulse's target, checkpoint gates, and the pulse shots themselves.
// Arrows hang above the driver's line of sight and fade out as you reach them, so they never cover the road.
import * as THREE from 'three';
import { keepMask, shared } from './kit.js';
import { glowTexture } from './util.js';
import { Route } from '../game/route.js';
import { PULSE } from '../game/pulse.js';
import { KINDS } from '../game/smash.js';
import { GATES } from '../game/run.js';

const COL = { go: new THREE.Color('#0cb4ff'), bend: new THREE.Color('#ff9d00'), brake: new THREE.Color('#ff1c08'), finish: new THREE.Color('#5dffb0'), want: new THREE.Color('#ff8a2a'), mark: new THREE.Color('#ffd98a') };
const ease = (r, dt) => 1 - Math.exp(-r * dt), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;

// Lit like enamelled glass: a bright rim that catches the eye, a darker face, and light running through it towards the point
const glass = () => keepMask(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { col: { value: new THREE.Color() }, show: { value: 0 }, time: shared.uTime, flow: { value: 0 } },
  vertexShader: 'varying vec3 vN, vV, vP; void main(){ vP = position; vN = normalize( mat3( modelMatrix ) * normal ); vec4 w = modelMatrix * vec4( position, 1. ); vV = normalize( cameraPosition - w.xyz ); gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `uniform vec3 col; uniform float show, time, flow; varying vec3 vN, vV, vP; void main(){ vec3 n = normalize( vN ); float f = abs( dot( n, vV ) ), rim = pow( 1. - f, 2.2 ), top = .5 + .5 * n.y, run = pow( .5 + .5 * sin( ( vP.x * flow + vP.y ) * 2.4 - time * 5.5 ), 6. );
    vec3 c = col * ( .5 + .45 * top + rim * .9 + run * .5 ) + vec3( 1. ) * pow( max( dot( reflect( -vV, n ), normalize( vec3( .3, .85, .2 ) ) ), 0. ), 24. ) * .45; gl_FragColor = vec4( c, show * ( .8 + rim * .2 ) );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }` }));

const solid = (pts, depth, bevel) => { const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 12 }); g.translate(0, 0, -depth / 2); g.computeVertexNormals(); return g; };
// An arrow that sets off upwards and bends to the right by `turn` radians
function bent(turn) {
  const R = 0.62, w = 0.27, L = [], Q = [], n = 12, cx = R; for (let i = 0; i <= n; i++) { const a = Math.PI - (turn * i) / n; L.push([cx + Math.cos(a) * (R + w), Math.sin(a) * (R + w)]); Q.push([cx + Math.cos(a) * (R - w), Math.sin(a) * (R - w)]); }
  const a = Math.PI - turn, d = [Math.sin(a), -Math.cos(a)], o = [Math.cos(a), Math.sin(a)], c = [cx + o[0] * R, o[1] * R], ln = 0.32, end = [c[0] + d[0] * ln, c[1] + d[1] * ln], P = (along, out) => [end[0] + d[0] * along + o[0] * out, end[1] + d[1] * along + o[1] * out];
  const pts = [[-w, -0.85], ...L, P(0, w), P(-0.06, 0.66), P(0.78, 0), P(-0.06, -0.66), P(0, -w), ...Q.reverse(), [w, -0.85]]; const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), mx = (Math.max(...xs) + Math.min(...xs)) / 2, my = (Math.max(...ys) + Math.min(...ys)) / 2; return solid(pts.map(([x, y]) => [x - mx, y - my]), 0.16, 0.05);
}

export class Guide {
  constructor(view) {
    const { race, world } = view; this.view = view; this.race = race; this.route = new Route(race); this.group = new THREE.Group(); world.scene.add(this.group); this.geos = []; this.mats = []; const geo = (g) => { this.geos.push(g); return g; }, mat = (m) => { this.mats.push(m); return m; }, night = world.look.lampPow > 0 || world.look.head > 1;
    this.bright = night ? 1.25 : 1.7; // against a bright sky the same colour looks dull
    const shapes = [geo(bent(0.75)), geo(bent(1.25)), geo(bent(1.6))], up = geo(solid([[-0.27, -1], [-0.27, 0.15], [-0.72, 0.15], [0, 1.05], [0.72, 0.15], [0.27, 0.15], [0.27, -1]], 0.16, 0.05)), chevron = geo(solid([[-0.75, -0.42], [0, 0.28], [0.75, -0.42], [0.75, 0], [0, 0.72], [-0.75, 0]], 0.1, 0.035));
    this.shapes = { bend: shapes, up }; this.big = new THREE.Mesh(up, mat(glass())); this.halo = new THREE.Sprite(mat(keepMask(new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 })))); this.big.add(this.halo); this.halo.scale.setScalar(4.6); this.halo.position.z = -0.12;
    // Small arrows that follow the bend itself, lying along the way through
    this.trail = Array.from({ length: 5 }, () => { const m = new THREE.Mesh(chevron, mat(glass())); this.group.add(m); return m; }); this.group.add(this.big); this.key = ''; this.show = 0; this.born = 0; this.t = 0;
    // Markers, the ring and the shots
    const gem = geo(new THREE.OctahedronGeometry(0.3).scale(0.75, 1.15, 0.75)); this.gems = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(gem, mat(glass())); m.visible = false; this.group.add(m); return m; });
    const arc = (a, r, w) => { const s = new THREE.RingGeometry(r, r + w, 14, 1, a, 0.95); return s; }, ring = new THREE.BufferGeometry(), parts = [0, 1, 2, 3].map((i) => arc((i * Math.PI) / 2 + 0.31, 0.9, 0.13)); { const pos = [], idx = []; for (const p of parts) { const o = pos.length / 3; pos.push(...p.attributes.position.array); idx.push(...[...p.index.array].map((i) => i + o)); p.dispose(); } ring.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ring.setIndex(idx); } geo(ring);
    this.ring = new THREE.Mesh(ring, mat(keepMask(new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })))); this.ring.renderOrder = 8; this.ring.visible = false; this.group.add(this.ring); this.lockAt = 0;
    this.bolts = Array.from({ length: PULSE.shots + 1 }, () => { const g = new THREE.Group(), core = new THREE.Mesh(this.boltGeo ||= geo(new THREE.CapsuleGeometry(0.11, 1.5, 4, 8).rotateX(Math.PI / 2)), this.boltMat ||= mat(new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 9, 12) }))), h = new THREE.Sprite(this.boltGlow ||= mat(keepMask(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(0.5, 2.4, 3.6), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })))); h.scale.setScalar(2.6); g.add(core, h); g.visible = false; this.group.add(g); return g; });
    this.wave = new THREE.Mesh(geo(new THREE.RingGeometry(0.82, 1, 40)), mat(keepMask(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 2.6, 3.6), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })))); this.wave.visible = false; this.group.add(this.wave); this.waveT = 9;
    if (!race.opts.lesson) this.gates(geo, mat);
  }

  // Checkpoints: a slim bar of light on each side of the road and one high across it, brightest for the next
  gates(geo, mat) {
    const T = this.race.track, G = T.length / GATES, bar = geo(new THREE.BoxGeometry(1, 1, 1)); this.posts = []; for (let i = 1; i < GATES; i++) { const s = i * G, f = T.forkAt(s), arms = f ? [false, true] : [false]; for (const side of arms) { const c = T.route(s, side), g = new THREE.Group(), m = mat(keepMask(new THREE.MeshBasicMaterial({ color: COL.go, transparent: true, opacity: 0.3, depthWrite: false }))); for (const [x, y, w, h] of [[-9.6, 2.6, 0.12, 5.2], [9.6, 2.6, 0.12, 5.2], [0, 5.25, 19.3, 0.1]]) { const b = new THREE.Mesh(bar, m); b.position.set(x, y, 0); b.scale.set(w, h, 0.12); g.add(b); } g.position.set(c.x, c.y, c.z); g.rotation.y = c.h; this.group.add(g); this.posts.push({ i, m, g, flash: 0 }); } }
  }
  gate(i, clean) { for (const p of this.posts || []) if (p.i === i + 1) { p.flash = 1; p.clean = clean; } }

  // Muzzle flash and the ring of light where a shot lands
  hit(x, y, z) { this.wave.position.set(x, y, z); this.wave.quaternion.copy(this.view.camera.quaternion); this.waveT = 0; }

  update(dt) {
    const { race, view } = this, p = race.player, racing = race.state === 'racing', off = !racing || !!view.shot || view.still; this.t += dt; this.group.visible = !view.still; const n = (this.now = this.route.next());
    this.arrows(n, dt, off); this.marks(dt, off); this.fly();
    if (this.posts) { const next = (race.run.gate % GATES) + 1; for (const g of this.posts) { g.flash = Math.max(0, g.flash - dt * 1.4); const d = Math.hypot(g.g.position.x - p.x, g.g.position.z - p.z); g.g.visible = d < 260; if (!g.g.visible) continue; g.m.color.copy(g.flash > 0 ? (g.clean ? COL.finish : COL.bend) : COL.go).multiplyScalar(this.bright * (1 + g.flash * 2)); g.m.opacity = clamp((g.i === next ? 0.5 : 0.14) * clamp((260 - d) / 80, 0, 1) + g.flash * 0.5, 0, 1); } }
    if (this.waveT < 0.5) { this.waveT += dt; const k = this.waveT / 0.5; this.wave.visible = k < 1; this.wave.scale.setScalar(0.4 + (1 - (1 - k) ** 3) * 5.5); this.wave.material.opacity = (1 - k) ** 1.5; } else this.wave.visible = false;
  }

  arrows(n, dt, off) {
    const { race } = this, T = race.track, p = race.player, v = Math.max(0, p.speed), key = n.kind === 'ahead' ? 'ahead' : `${n.kind}${Math.round(n.s)}`; if (key !== this.key) { this.swap = (this.swap ?? 1) - dt * 7; if (this.swap <= 0 || this.show < 0.03) { this.key = key; this.born = 0; this.swap = 1; this.seen = 0; } } else this.swap = 1; this.born += dt;
    // Where it hangs: over the start of the turn, but never so far off that it is a speck, nor so near that it is overhead
    const turn = n.kind === 'bend' || n.kind === 'split', near = 12 + v * 0.16, away = clamp(n.dist, near, 88); let want = 0;
    if (turn && n.dist < 95 + v * 3) want = n.now ? 0 : clamp((n.dist - 6) / (10 + v * 0.18), 0, 1); else if (n.kind === 'finish') want = clamp((n.dist - 8) / 20, 0, 1); else if (n.kind === 'ahead' || turn) want = this.born < 2.6 ? 0.55 : 0; // a clear road: point ahead for a moment, then get out of the way
    if (off || race.opts.lesson || p.wrongWay > 1.2 || key !== this.key) want = 0; this.show = lerp(this.show, want, ease(want > this.show ? 6 : 9, dt));
    const M = this.big, U = M.material.uniforms, ahead = !turn, d = ahead ? Math.min(62, Math.max(26, n.dist)) : away, side = n.side || (p.side && !!T.forkAt(p.s + d)), c = T.route(p.s + d, side, this._c || (this._c = {})), size = clamp(0.85 + d * 0.031, 1.15, 3.3) * (ahead ? 0.75 : 1), pop = 1 + Math.max(0, 0.35 - this.born) * 1.2;
    M.geometry = ahead ? this.shapes.up : this.shapes.bend[n.kind === 'split' ? 0 : n.hard]; M.visible = this.show > 0.01; const dir = n.dir || 1, flip = turn && dir < 0;
    if (M.visible) { const y = c.y + 4.9 + d * 0.048 + Math.sin(this.t * 2.2) * 0.12; M.position.set(c.x, y, c.z); const cam = this.view.camera.position; M.rotation.set(ahead ? -0.35 : -0.06, Math.atan2(cam.x - c.x, cam.z - c.z), 0, 'YXZ'); M.scale.set(size * pop * (flip ? -1 : 1), size * pop, size * pop); }
    const hue = n.kind === 'finish' ? COL.finish : n.fast ? COL.brake : turn ? COL.bend : COL.go, beat = n.fast ? 1 + Math.sin(this.t * 14) * 0.25 : 1; (this.hue ||= hue.clone()).lerp(hue, ease(9, dt)); U.col.value.copy(this.hue).multiplyScalar(this.bright * beat); U.show.value = this.show * 0.94; this.halo.material.color.copy(this.hue); this.halo.material.opacity = this.show * 0.16 * beat;
    // The trail through the bend: lights up one after another, in the direction of travel
    const on = n.kind === 'bend' && n.dist < 40 + v * 1.7 && !off && !race.opts.lesson ? 1 : 0; this.trailOn = lerp(this.trailOn || 0, on, ease(5, dt)); const len = Math.max(20, (n.s1 || 0) - (n.s || 0));
    this.trail.forEach((m, i) => { const s = n.s + ((i + 0.4) / 5) * Math.min(len, 90), gap = T.wrap(s - p.s), ok = gap < 200 && gap > 5; m.visible = this.trailOn > 0.02 && ok && n.kind === 'bend'; if (!m.visible) return; const q = T.route(s, n.side, this._q || (this._q = {})), run = ((this.t * 1.5 - i * 0.2) % 1 + 1) % 1, k = 0.35 + 0.65 * Math.max(0, 1 - Math.abs(run - 0.3) * 3.2), out = -n.dir * 7.6; m.position.set(q.x - q.tz * out, q.y + 1.75, q.z + q.tx * out); m.rotation.set(0, q.h + Math.PI, -n.dir * Math.PI / 2, 'YXZ'); m.scale.setScalar(0.85); const W = m.material.uniforms; W.col.value.copy(this.hue).multiplyScalar(this.bright * 0.95); W.show.value = this.trailOn * k * clamp((gap - 5) / 14, 0, 1) * 0.8; });
  }

  // What can be broken: a small floating gem, faint and only close by, or bright if an objective asks for it
  marks(dt, off) {
    const { race } = this, T = race.track, p = race.player, P = race.pulse, lock = P?.lock; let k = 0;
    if (!off && P) { const list = []; for (const t of race.things) { if (t.broken) continue; const d = T.wrap(t.s - p.s); if (d < (t.wanted ? 170 : 75) && d > 4) list.push([d, t]); } list.sort((a, b) => a[0] - b[0]); for (const [d, t] of list) { if (k >= this.gems.length) break; const m = this.gems[k++], c = T.at(t.s, this._g || (this._g = {})), size = t.wanted ? 1.15 : 0.7; m.visible = true; m.position.set(c.x - c.tz * t.lat, c.y + KINDS[t.kind].high + 1.05 + Math.sin(this.t * 2.6 + t.k) * 0.12, c.z + c.tx * t.lat); m.rotation.y = this.t * 1.7 + t.k; m.scale.setScalar(size * (1 + d * 0.006)); const U = m.material.uniforms; U.col.value.copy(t.wanted ? COL.want : COL.mark).multiplyScalar(this.bright); U.show.value = clamp(d / 14, 0, 1) * (t.wanted ? clamp((170 - d) / 40, 0, 0.95) : clamp((75 - d) / 25, 0, 0.5)); } }
    for (; k < this.gems.length; k++) this.gems[k].visible = false;
    const R = this.ring; if (off || !lock) { R.visible = false; this.lockRef = null; return; } if (this.lockRef !== lock.ref) { this.lockRef = lock.ref; this.lockAt = 0; } this.lockAt += dt;
    R.visible = true; const snap = 1 + Math.max(0, 1 - this.lockAt * 6) * 1.6, size = (lock.type === 'thing' ? 0.55 + KINDS[lock.ref.kind].half * 0.42 : 1.2) * snap * (0.8 + lock.d * 0.0085); R.position.set(lock.x, lock.y + 0.3, lock.z); R.quaternion.copy(this.view.camera.quaternion); R.rotateZ(this.t * 0.9 + snap); R.scale.setScalar(size); R.material.color.copy(P.charge >= 1 ? COL.go : COL.brake); R.material.opacity = clamp(this.lockAt * 5, 0, 0.9);
  }

  fly() { const S = this.race.pulse?.shots || []; this.bolts.forEach((b, i) => { const s = S[i]; b.visible = !!s; if (!s) return; b.position.set(s.x, s.y, s.z); b.rotation.set(-Math.atan2(s.vy, Math.hypot(s.vx, s.vz)), Math.atan2(s.vx, s.vz), 0, 'YXZ'); if (this.view.q.particles > 0.6) this.view.fx.trace(s.x, s.y, s.z); }); }

  dispose() { this.group.removeFromParent(); for (const g of this.geos) g.dispose(); for (const m of this.mats) m.dispose(); }
}
