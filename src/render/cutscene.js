// Plays a story scene from src/data/scenes.js on the race's own road, with the race's own cars.
// Nothing is loaded twice, so a scene costs only the few people in it.
import * as THREE from 'three';
import { people, loadActor, Actor } from './human.js';
import { keepMask, mode, shared } from './kit.js';
import { PEOPLE } from '../data/story.js';
import { glowTexture } from './util.js';

const lerp = (a, b, t) => a + (b - a) * t, soft = (t) => t * t * (3 - 2 * t), D = Math.PI / 180, V = () => new THREE.Vector3();
export const readTime = (text) => Math.max(2.3, 1.3 + text.length * 0.058);
const castId = (who, hero) => PEOPLE[who === 'you' ? hero : who].cast;

export async function loadCast(scenes, hero) {
  const P = await people(); if (!P) return null;
  const ids = [...new Set(scenes.flatMap((s) => Object.keys(s.cast).map((w) => castId(w, hero))))], files = await Promise.all(ids.map(loadActor));
  return files.every(Boolean) ? { P, hero, files: Object.fromEntries(ids.map((id, i) => [id, files[i]])) } : null;
}

// A straight, empty piece of road near `want`, clear of ramps and splits
export function stage(track, ramps, want) {
  const ok = (s) => { for (let d = -30; d <= 30; d += 6) if (Math.abs(track.at(s + d).curv) > 0.006) return false; return ramps.every((p) => s < p.s0 - 34 || s > p.s1 + 34) && track.forks.every((f) => s < f.s0 - 40 || s > f.s1 + 40); };
  for (let d = 0; d < 700; d += 5) for (const s of [want + d, want - d]) if (s > 45 && s < track.length - 45 && ok(s)) return s; return want;
}

// A full-face racing helmet: one egg shape, pulled in at the neck and out at the chin. Visor, seals and stripe are painted on.
function helmet() {
  const r = 0.15, g = new THREE.SphereGeometry(r, 64, 48), p = g.attributes.position, raw = p.clone();
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / r, z = p.getZ(i) / r, y = Math.max(-0.72, p.getY(i) / r), low = Math.max(0, -y); raw.setXYZ(i, x, y, z); p.setXYZ(i, x * (0.83 - low * 0.1) * r, y * r * 0.98, (z * (1.02 - low * 0.05) + (z > 0 ? low * 0.42 : 0)) * r); }
  g.computeVertexNormals(); g.setAttribute('raw', raw); const m = new THREE.MeshPhysicalMaterial({ color: '#1c1b3a', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 raw; varying vec3 vRaw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRaw = raw;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRaw;\nfloat band( float v, float a, float b ) { float w = fwidth( v ); return smoothstep( a - w, a + w, v ) * ( 1. - smoothstep( b - w, b + w, v ) ); }')
      .replace('#include <color_fragment>', `float front = smoothstep( -.12, -.08, vRaw.z ), visor = front * band( vRaw.y, -.14, .36 ), seal = max( front * max( band( vRaw.y, .345, .4 ), band( vRaw.y, -.18, -.13 ) ), 1. - smoothstep( -.64, -.62, vRaw.y ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 1., .54, .01 ), band( vRaw.x, -.14, .14 ) * step( .3, vRaw.y ) ); diffuseColor.rgb = mix( mix( diffuseColor.rgb, vec3( .012, .006, .006 ), visor ), vec3( .003 ), seal );`)
      .replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>\nroughnessFactor = mix( roughnessFactor, .7, seal );');
  };
  const out = new THREE.Group(); out.add(new THREE.Mesh(g, m)); return out;
}

export class CutScene {
  constructor(view, script, cast, { say, siren, calm }) {
    const { race, world, scene } = view, T = race.track; this.view = view; this.script = script; this.say = say; this.siren = siren; this.calm = calm; this.done = false; this.i = -1; this.t = 0; this.now = null; this.phone = false;
    this.s0 = stage(T, race.ramps, script.at ?? Math.max(60, Math.min(T.length - 60, race.player.s))); this.T = T; this.base = T.at(this.s0).h;
    this.key = { uKeyDir: { value: new THREE.Vector3(0.4, 0.5, 0.6) }, uKeyCol: { value: new THREE.Color('#ffe2c2').multiplyScalar((view.look.head >= 2 ? 1.15 : 0.65) / Math.max(0.5, view.look.exposure)) } };
    // Cars, looked up by who drives them; the rest wait out of sight
    this.cars = {}; const cops = race.cars.filter((c) => c.cop); this.all = race.cars.map((c, i) => ({ c, m: view.models[i], on: false }));
    for (const [name, [l, z, turn]] of Object.entries(script.cars)) {
      const c = name === 'you' ? race.player : name === 'cop' ? cops[0] : name === 'cop2' ? cops[1] : race.cars.find((x) => x.name === name), e = this.all.find((x) => x.c === c); if (!e) continue;
      e.on = true; e.f = { ...c, roll: 0, wob: 0, airT: 0, hop: 0, air: 0, tilt: 0, grade: 0, ghost: 0, parked: false, speed: 0, vx: 0, vz: 0, steer: 0, throttle: 0, slip: 0, boosting: false, braking: false, brake: 0, finish: null, flip: null }; this.cars[name] = e; this.park(e, l, z, turn * D);
    }
    mode.lite = !!view.q.lite; this.cast = {}; this.group = new THREE.Group(); scene.add(this.group);
    for (const [who, [l, z]] of Object.entries(script.cast)) {
      const a = new Actor(cast.P, cast.files[castId(who, cast.hero)], { shadow: view.q.shadow > 0, key: this.key }), blob = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2).rotateX(-Math.PI / 2), keepMask(new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0, transparent: true, opacity: 0.55, depthWrite: false }))); blob.position.y = 0.03; a.root.add(blob);
      this.put(l, z, a.root.position); a.at = [l, z]; a.who = who; this.group.add(a.root); this.cast[who] = a; if (who === 'vesper' && script.helmet) { const h = helmet(), r = cast.P.rest[a.rig][5]; h.scale.setScalar(0.94); h.position.set(r[0], r[1] + 0.075, r[2] + 0.02); a.hat.add(h); a.wisps(false); }
    }
    mode.lite = false; if (this.cast.vesper) this.cast.vesperFace = this.cast.vesper;
    for (const [who, [, , to]] of Object.entries(script.cast)) { const a = this.cast[who], b = this.cast[to]; a.to = b || null; a.root.rotation.y = b ? this.toward(a, b) : this.base; a.goal = b ? b.face() : null; a.update(0.5); }
    this.next();
  }

  // Road position to world position
  put(l, z, v = V()) { const c = this.T.at(this.s0 + z); return v.set(c.x - c.tz * l, c.y, c.z + c.tx * l); }
  spot([l, z, y]) { const v = this.put(l, z); v.y += y; return v; }
  park(e, l, z, turn) { const c = this.T.at(this.s0 + z), p = this.put(l, z), f = e.f; Object.assign(f, { x: p.x, y: p.y, z: p.z, h: c.h - turn, s: this.s0 + z, lat: l, mid: 0, grade: (c.grade || 0) * Math.cos(turn) }); e.turn = turn; }
  toward(a, b) { return Math.atan2(b.root.position.x - a.root.position.x, b.root.position.z - a.root.position.z); }

  next() {
    if (this.done) return; const b = this.script.beats[++this.i]; if (this.now?.drive) for (const [n, p] of Object.entries(this.now.drive)) { const e = this.cars[n]; if (e) { this.park(e, ...p.at(-1), e.turn); e.f.speed = e.f.vx = e.f.vz = 0; } }
    if (this.now?.walk) for (const [n, p] of Object.entries(this.now.walk)) { const a = this.cast[n]; a.at = p; this.put(...p, a.root.position); a.play('idle'); a.root.rotation.y = a.to ? this.toward(a, a.to) : a.root.rotation.y; }
    if (!b) { this.done = true; this.say(null); this.siren(0); return; }
    this.t = 0; this.view.cut = true; for (const n of Object.keys(b.drive || {})) if (this.cars[n]) this.cars[n].m.rolling = false; const line = Array.isArray(b), hidden = line ? [] : b.hide || []; for (const [n, a] of Object.entries(this.cast)) if (n !== 'vesperFace') { a.root.visible = !hidden.includes(n); a.talking = false; a.voice = null; if (a.clip !== 'walk' && a.clip !== 'walk2') a.play('idle'); }
    if (line) {
      const [who, text, how = 'close'] = b, a = this.cast[who]; this.phone = how === 'phone'; this.now = { line: true, who, how, t: readTime(text) }; const mine = this.now;
      this.say(who, text, this.phone, ({ length, loud }) => { if (this.now !== mine) return; mine.t = Math.max(1.6, this.t + length + 0.45); if (a && !this.phone) a.voice = loud; }); // heard: the shot lasts as long as the line
      if (a && !this.phone) { a.talking = text.length > 2; a.say = 0; a.play('talk'); for (const o of Object.values(this.cast)) if (o !== a) { o.goal = a.face(); if (o === a.to) o.play('listen'); } } else this.cast.you?.play('listen'); // on the phone: the player stands and listens
    } else {
      this.phone = false; this.now = b; this.say(null, b.text); if (b.bare) { this.cast.vesper.hat.visible = false; this.cast.vesper.wisps(!this.view.q.lite); } for (const [n, c] of Object.entries(b.act || {})) this.cast[n]?.play(c);
      for (const [n, p] of Object.entries(b.walk || {})) { const a = this.cast[n]; a.from = [...a.at]; a.play('walk', true); a.root.rotation.y = Math.atan2(this.put(...p).x - a.root.position.x, this.put(...p).z - a.root.position.z); }
    }
    this.siren(line ? (Object.keys(this.cars).some((n) => n.startsWith('cop')) ? 0.12 : 0) : b.siren || 0);
  }

  update(dt) {
    if (this.done) return; const n = this.now, view = this.view; this.t += dt; if (this.t >= n.t) { this.next(); if (this.done) return; return this.update(0); }
    const k = Math.min(1, this.t / n.t);
    for (const [name, [a, b]] of Object.entries(n.drive || {})) { // rolls in and brakes to a stop
      const e = this.cars[name]; if (!e) continue; const u = Math.min(1, this.t / (n.t * 0.86)), p = 1 - (1 - u) ** 2, z = lerp(a[1], b[1], p), v = ((b[1] - a[1]) * 2 * (1 - u)) / (n.t * 0.86); this.park(e, lerp(a[0], b[0], soft(p)), z, e.turn);
      const c = Math.cos(e.turn), f = e.f; f.speed = v * c; f.vx = Math.sin(f.h) * f.speed; f.vz = Math.cos(f.h) * f.speed; f.braking = u > 0.3 && u < 1; if (!e.m.rolling) { e.m.rolling = true; e.m.lastV = f.speed; } // already moving when the shot begins
    }
    for (const [name, p] of Object.entries(n.walk || {})) { const a = this.cast[name], d = Math.hypot(p[0] - a.from[0], p[1] - a.from[1]), u = Math.min(1, (this.t * 1.35) / d); a.at = [lerp(a.from[0], p[0], u), lerp(a.from[1], p[1], u)]; this.put(...a.at, a.root.position); if (u === 1) a.play('idle'); }
    for (const [name, a] of Object.entries(this.cast)) if (name !== 'vesperFace' && a.root.visible) a.update(dt);
    // Cars: the same drawing as in the race
    for (const e of this.all) { if (!e.on) { e.m.root.visible = false; continue; } view.pose(e.m, e.f); e.m.update(e.f, dt); if (!e.f.isPlayer) e.m.detail(Math.hypot(e.f.x - view.camera.position.x, e.f.z - view.camera.position.z)); if (!e.lit) { e.lit = true; const L = view.world.lampsNear(e.f, 2); e.m.lampPos[0].set(...L[0]); e.m.lampPos[1].set(...L[1]); e.m.setEnv(view.world.probeAt(e.f.s), view.look.env); } if (e.m.siren) view.flash(e.m); }
    const y = this.cars.you?.f; if (y) { const s = Math.sin(y.h), c = Math.cos(y.h), w = y.spec.shape.wheelZ[0] + 0.75; shared.uHead.value.set(y.x + s * w, y.y + 0.68, y.z + c * w); shared.uHeadDir.value.set(s, -0.035, c).normalize(); }
    this.film(k); view.t += dt; view.fx.update(dt); view.fx.lights(this.all.filter((e) => e.on).map((e) => e.f), view.camera, this.all.filter((e) => e.on).map((e) => e.m)); view.people?.update(dt, view.camera, this.all.filter((e) => e.on).map((e) => e.f)); view.world.update(dt, view.camera, { x: 0, z: 0 });
  }

  // Where the camera stands. Lines frame themselves from where people are; other shots are written in the script.
  film(k) {
    const cam = this.view.camera, n = this.now, tall = this.view.portrait, move = this.calm ? 0 : soft(k), up = V().set(0, 1, 0); let pos, look, fov;
    if (n.line) {
      const a = (this.lead = (this.phone ? this.cast.you : this.cast[n.who]) || this.cast.you), b = a.to || Object.values(this.cast).find((x) => x !== a) || a, A = a.face(), B = b.face(), d = B.clone().sub(A).setY(0), far = d.length(), side = V().crossVectors(d.normalize(), up); if (side.dot(this.put(-9, 0).sub(this.put(0, 0))) < 0) side.negate(); // always the same side of the two, so nobody swaps places
      if (n.how === 'two') { const m = A.clone().lerp(B, 0.5); pos = m.clone().addScaledVector(side, 2.5 + far * 0.55 - move * 0.35).addScaledVector(d, -0.5); pos.y -= 0.12; look = m; look.y -= 0.18; fov = 34; }
      else if (n.how === 'over' && far < 5) { pos = B.clone().addScaledVector(d, 0.75 - move * 0.08).addScaledVector(side, 0.52); pos.y += 0.08; look = A.clone(); look.y -= 0.07; fov = 30; }
      else { pos = A.clone().addScaledVector(d, Math.min(1.5, Math.max(0.9, far * 0.75)) - move * 0.12).addScaledVector(side, 0.72); pos.y -= 0.03; look = A.clone().addScaledVector(d, 0.05); look.y -= 0.08; fov = 28; }
      this.key.uKeyDir.value.copy(pos).sub(A).setY(0).normalize().addScaledVector(side, 0.55).setY(0.5).normalize();
    } else {
      const f = ([l, z, y]) => this.spot([l, z, y]); pos = f(n.cam); if (n.to) pos.lerp(f(n.to), move); look = f(n.look); fov = n.fov || 42; const c = n.drive && Object.keys(n.drive)[0], e = c && this.cars[c]; if (e && this.calm !== true) look.lerp(V().set(e.f.x, e.f.y + 0.9, e.f.z), 0.75);
      this.key.uKeyDir.value.copy(pos).sub(look).setY(0).normalize().setY(0.6).normalize();
    }
    if (n.line) for (const o of new Set(Object.values(this.cast))) { // nobody stands in front of the camera
      const x = o.root.position.x - pos.x, z = o.root.position.z - pos.z, dx = look.x - pos.x, dz = look.z - pos.z, L = Math.hypot(dx, dz), along = (x * dx + z * dz) / L, off = Math.abs(x * dz - z * dx) / L; o.root.visible = o === this.lead || o === this.lead?.to || !(along > -0.5 && along < L - 0.2 && off < 0.32 + along * 0.22);
    }
    cam.position.copy(pos); if (!this.calm) { const t = this.view.t; cam.position.y += Math.sin(t * 1.1) * 0.006; cam.position.x += Math.sin(t * 0.8) * 0.006; }
    cam.up.set(0, 1, 0); cam.lookAt(look); cam.fov = tall ? Math.min(75, fov * 1.55) : fov; cam.near = 0.1; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }

  // Put the road back the way the race left it
  dispose() { this.group.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh) { o.geometry.dispose(); [].concat(o.material).forEach((m) => m.dispose()); } }); for (const a of new Set(Object.values(this.cast))) a?.dispose(); this.group.removeFromParent(); const v = this.view; v.camera.near = 0.2; v.camera.fov = 56; v.camera.updateProjectionMatrix(); v.cut = true; v.camH = null; v.distS = null; for (const m of v.models) m.lampS = null; this.say(null); this.siren(0); }
}
