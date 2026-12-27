// Draws a running Race: world, cars, camera and effects.
import * as THREE from 'three';
import { World } from './world.js';
import { CarModel } from './carModel.js';
import { Effects } from './effects.js';
import { trackAssets, vehicle } from './assets.js';
import { shared, mode } from './kit.js';
import { People } from './people.js';
import { buildRamps } from './ramps.js';
import { Smashables } from './smash.js';
import { box, glowTexture } from './util.js';
import { Guide } from './guide.js';
import { PickupView } from './pickups.js';
import { TrafficView, loadTraffic } from './traffic.js';
import { Driver, loadDriver } from './driver.js';
import { RoadblockView, SHOTS, shotFor, ramBlend } from './roadblock.js';

const lerp = (a, b, t) => a + (b - a) * t, ease = (rate, dt) => 1 - Math.exp(-rate * dt);
export const CAMERAS = [['chase', 'Chase'], ['close', 'Close'], ['cockpit', 'Cockpit'], ['bonnet', 'Bonnet']];
// distance behind, height, how far ahead it looks, look height, field of view, follow stiffness
const RIG = { chase: [6.3, 2.05, 7, 0.95, 56, 7.5], close: [4.6, 1.5, 9, 0.9, 60, 10], bonnet: [0, 0, 20, 0, 66, 40], cockpit: [0, 0, 20, 0, 68, 40] };
const inCar = (m) => m === 'bonnet' || m === 'cockpit';

export async function loadRace(race, q, onStep, hero) {
  const ids = [...new Set(race.cars.map((c) => c.spec.body || c.spec.id))], kind = race.track.def.theme.kind, part = [0, 0], step = () => onStep?.(part[0] * 0.7 + part[1] * 0.3);
  const civil = loadTraffic(race.traffic), who = loadDriver(hero, !!q.lite), crowd = race.opts.lesson ? null : People.load(q);
  const [assets, ...cars] = await Promise.all([trackAssets(kind, q, (n) => { part[0] = n; step(); }), ...ids.map((id) => vehicle(id).then((m) => { part[1] += 1 / ids.length; step(); return m; }))]);
  return { assets, people: await crowd, driver: await who, traffic: await civil, cars: Object.fromEntries(ids.map((id, i) => [id, cars[i]])) };
}

export class RaceView {
  constructor(race, files, renderer, { q, shake, camera = 'chase' }) {
    this.race = race; this.q = q; this.renderer = renderer;
    mode.lite = !!q.lite; this.world = new World(race.track, files.assets, q); buildRamps(this.world, race.ramps); this.things = race.opts.lesson ? null : new Smashables(this.world, race.things); this.people = race.opts.lesson || !files.people ? null : new People(this.world, race.ramps, files.people, !!race.opts.police); mode.lite = false; this.look = this.world.look;
    this.scene = this.world.scene;
    this.camera = new THREE.PerspectiveCamera(56, 1, 0.2, 2400);
    this.fx = new Effects(this.scene, q, this.look);
    this.shakeOn = shake; this.shake = 0; this.t = 0; this.camH = null; this.mode = camera; this.jolt = new THREE.Vector3(); this.lean = 0; this.surge = 0; this.bob = 0;
    const night = this.look.lampPow > 0 || this.look.head > 1;
    this.all = race.cars.concat(race.police?.blocks.cars || []); // the ones for roadblocks come last
    this.models = this.all.map((c) => {
      const m = new CarModel(files.cars[c.spec.body || c.spec.id], c.spec, c.paint, q, { lamps: this.look.lampPow > 0, player: c.isPlayer, stripe: c.cop ? '#eef2f8' : null });
      m.root.rotation.order = 'YXZ'; m.headOn = night ? 1.1 : 0.7; if (c.cop) this.lightBar(m); m.root.visible = !c.parked; this.scene.add(m.root); return m;
    });
    this.mine = this.models[race.cars.indexOf(race.player)]; this.driver = files.driver && this.mine.wheelSpin ? new Driver(files.driver, this.mine, this.look, !!q.lite) : null;
    this.blocks = race.police?.blocks.cars.length ? new RoadblockView(this) : null;
    this.aim = new THREE.Vector3(); this.quat = new THREE.Quaternion(); this.guide = new Guide(this); this.pickups = race.pickups ? new PickupView(this) : null; this.traffic = race.traffic && files.traffic ? new TrafficView(this, files.traffic) : null;
  }

  // Red and blue lamps across a police car's roof
  lightBar(m) {
    const top = new THREE.Box3().setFromObject(m.near).max.y, g = new THREE.Group(); g.position.set(0, top + 0.05, -0.2); m.siren = [];
    for (const [x, c] of [[-0.3, '#ff2010'], [0.3, '#2050ff']]) {
      const lamp = new THREE.Mesh(box(0.56, 0.13, 0.26), new THREE.MeshBasicMaterial({ color: c })); lamp.position.x = x; lamp.userData.siren = true;
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); halo.position.set(x, 0.12, 0); halo.scale.setScalar(2.6);
      g.add(lamp, halo); m.siren.push([lamp.material, halo, new THREE.Color(c)]);
    }
    m.body.add(g);
  }

  flash(m, off) { m.siren.forEach(([lamp, halo, col], k) => { const on = Math.floor(this.t * 9) % 4 < 2 === !k && !off; lamp.color.copy(col).multiplyScalar(on ? 5 : 0.25); halo.visible = on; }); }

  async prepare() { await this.world.capture(this.renderer, this.camera, this.q.post); await this.warm(); }

  // Hand every picture and shape to the graphics chip while the loading screen is up. Otherwise each
  // one is sent the first time it comes into view, and the race stutters.
  async warm() {
    const r = this.renderer, seen = new Set(), rest = () => new Promise((ok) => setTimeout(ok, 0)); let n = 0;
    this.scene.traverse((o) => { for (const m of [].concat(o.material || [])) for (const v of Object.values(m)) if (v?.isTexture && v.image && !v.isRenderTargetTexture) seen.add(v); });
    for (const t of seen) { r.initTexture(t); if (++n % 3 === 0) await rest(); }
    const back = []; this.scene.traverse((o) => { back.push([o, o.visible, o.frustumCulled, o.count]); o.visible = true; o.frustumCulled = false; if (o.isInstancedMesh && !o.count) o.count = 1; });
    const target = this.q.post ? new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType }) : null;
    r.setRenderTarget(target); r.render(this.scene, this.camera); r.setRenderTarget(null); target?.dispose();
    for (const [o, v, f, c] of back) { o.visible = v; o.frustumCulled = f; if (o.isInstancedMesh) o.count = c; }
  }

  // Called when frames run long even at a softer picture: draw less, starting with what is far away
  trim(k) { for (const c of this.world.crowds) { c.near0 ??= c.near; c.far0 ??= c.far; c.near = c.near0 * [1, 0.5, 0.25][k]; c.far = c.far0 * [1, 0.75, 0.55][k]; } this.world.last = null; this.close = k ? 6 / k : null; }

  resize(w, h, pr) {
    this.camera.aspect = w / h; this.portrait = h > w;
    this.fx.mat.uniforms.scale.value = h * 0.8 * (pr || 1);
    this.camera.updateProjectionMatrix();
  }

  setCamera(mode) { this.mode = mode; this.cut = true; this.distS = null; }
  punch(k) { if (this.shakeOn) { this.zoom = 3.2 * k; this.flare = k; } } // a small push in and out on a milestone
  kick(f) { if (this.shakeOn) this.shake = Math.min(1, this.shake + f); }

  update(dt) {
    this.t += dt;
    const { cars, player } = this.race, P = this.camera.position;
    this.all.forEach((c, i) => {
      const m = this.models[i]; if (c.parked && !m.root.visible && m.lampS != null) return;
      this.pose(m, c);
      m.hazard = this.race.state === 'finished' && c.finish != null; m.update(c, dt);
      if (!c.isPlayer) m.detail(this.close && this.q.carNear > this.close ? Math.hypot(c.x - P.x, c.z - P.z) + this.q.carNear - this.close : Math.hypot(c.x - P.x, c.z - P.z));
      if ((this.tick = (this.tick || 0) + 1) % 5 === 0 || m.lampS == null) { m.lampS = c.s; const n = this.world.lampsNear(c, 2); m.lampPos[0].set(...n[0]); m.lampPos[1].set(...n[1]); m.setEnv(this.world.probeAt(c.s), this.look.env); }
      if (m.siren) this.flash(m, c.flip || (c.roll && c.still));
      this.carEffects(c, i);
    });
    this.driver?.update(dt, player); const k = player.spec.shape, sin = Math.sin(player.h), cos = Math.cos(player.h);
    shared.uHead.value.set(player.x + sin * (k.wheelZ[0] + 0.75), player.y + 0.68, player.z + cos * (k.wheelZ[0] + 0.75));
    shared.uHeadDir.value.set(sin, player.grade - 0.035 + this.models[cars.indexOf(player)].pitch * 1.5, cos).normalize();
    this.chase(player, dt); if (this.shot) this.shot.jump ? this.fly(dt) : this.shot.ram ? this.ram(dt) : this.film(dt);
    this.guide.update(dt); this.pickups?.update(dt); this.things?.update(dt); this.fx.update(dt); this.traffic?.update(dt); this.blocks?.update(); this.fx.lights(this.all, this.camera, this.models, this.traffic);
    this.people?.update(dt, this.camera, cars);
    this.world.indoors = !player.air && !player.side && this.world.within(player.s);
    this.world.update(dt, this.camera, { x: player.vx, z: player.vz });
  }

  // Upright, or rolling over: the body turns about its middle and is lifted so its lowest corner touches the road
  pose(m, c) {
    const r = c.roll || 0, half = 0.62, wide = 0.94, g = m.root, rock = c.wob > 0 && !r ? Math.sin(this.t * 21) * Math.min(1, c.wob * 1.6) * 0.11 * (0.4 + c.shaken) : 0; g.rotation.set(-Math.atan(c.grade + c.tilt), c.h, r + rock + (this.shot?.jump && this.shot.car === c ? this.shot.side * (this.shot.roll || 0) * 0.17 : 0));
    if (m.blob) { m.blob.visible = !r; m.blob.position.y = 0.035 - (c.airT ? c.hop : 0); } g.visible = !c.parked && !(c.ghost > 0 && Math.sin(this.t * 34) > 0.35); // blinks when it is put back on its wheels
    if (!r) return g.position.set(c.x, c.y, c.z);
    const lift = c.air + wide * Math.abs(Math.sin(r)) + half * Math.abs(Math.cos(r)); // the middle of the car above the road
    g.position.set(c.x + Math.sin(r) * half * Math.cos(c.h), c.y + lift - Math.cos(r) * half, c.z - Math.sin(r) * half * Math.sin(c.h));
  }

  // Slow-motion shot of a rival going over, from low down on the far side, moving along with it
  tipShot(car, dir) { this.shot = { car, dir, t: 0 }; this.cut = true; }
  // Off a ramp: from behind the car, round to its side low over the road, and back behind it before it lands. No cuts,
  // except from the driver's seat, where there is no way round
  jumpShot(car, time) { this.shot = { car, time, t: 0, jump: true, side: car.lat - car.mid < 0 ? 1 : -1, fov: this.camera.fov, seat: inCar(this.lastMode) }; if (this.shot.seat) this.cut = true; }
  fly(dt) {
    const S = this.shot, c = S.car, cam = this.camera, u = Math.min(1, c.airT ? c.airT / S.time : 1), soft = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }; S.t += dt; S.roll = Math.sin(Math.PI * u);
    if (S.seat && u > 0.84) { if (!S.back) { S.back = this.cut = true; cam.fov = S.fov; cam.updateProjectionMatrix(); } return; } // in the seat again in time to see the landing
    const w = S.seat ? 1 : soft(u / 0.38) * (1 - soft((u - 0.58) / 0.4)), ang = this.camH + S.side * (S.seat ? 1.2 + u * 0.9 : 2.05 * w), road = c.y - c.hop;
    const far = lerp(Math.hypot(cam.position.x - c.x, cam.position.z - c.z), this.portrait ? 8.8 : 5.6, w), y = lerp(cam.position.y, road + 0.8 + c.hop * 0.3, w), from = this.quat.copy(cam.quaternion);
    cam.position.set(c.x - Math.sin(ang) * far, y, c.z - Math.cos(ang) * far); cam.up.set(0, 1, 0); cam.lookAt(c.x, c.y + 0.55, c.z); cam.quaternion.copy(from.slerp(cam.quaternion, 1 - (1 - w) ** 3)); // it turns to the car sooner than it moves, so the car stays in the picture
    cam.fov = lerp(S.fov, this.portrait ? 62 : 48, w); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  // Into a roadblock: the camera sweeps out to see it and sweeps back behind the car, without a cut either way
  ramShot(e) { const T = this.race.track, name = shotFor(e), a = T.at(e.hit.s), out = Math.sign(e.hit.lat - e.car.lat) || 1; this.shot = { ram: true, car: e.car, hit: e.hit, name, len: SHOTS[name].len, out: Math.abs(e.car.lat - out * 6) < 10 ? -out : out, s: e.car.s, lat: e.car.lat, x: e.hit.x, y: a.y, z: e.hit.z, t: 0, fov: this.camera.fov }; if (inCar(this.lastMode)) this.shot.seat = this.cut = true; return this.shot.len; }
  ram(dt) {
    const S = this.shot, K = SHOTS[S.name], cam = this.camera, T = this.race.track, c = S.car; S.t += dt; const u = Math.min(1, S.t / S.len), w = S.seat ? (S.t < S.len - 0.3 ? 1 : 0) : ramBlend(S.t, S.len); if (S.seat && !w && !S.back) S.back = this.cut = true; if (w <= 0) return;
    const [ahead, side, up] = K.at(S, u), s = T.wrap(S.s + ahead + (this.portrait ? 3 : 0)), a = T.at(s), lat = Math.max(-9.2, Math.min(9.2, S.lat + side)), at = a, from = this.quat.copy(cam.quaternion), P0 = cam.position, px = P0.x, py = P0.y, pz = P0.z;
    const lx = c.x + (S.hit.x - c.x) * K.look, ly = c.y + 0.6 + (S.hit.air || 0) * 0.4, lz = c.z + (S.hit.z - c.z) * K.look; cam.position.set(at.x - at.tz * lat, at.y + up, at.z + at.tx * lat); cam.up.set(0, 1, 0); cam.lookAt(lx, ly, lz);
    cam.position.set(lerp(px, cam.position.x, w), lerp(py, cam.position.y, w) + Math.sin(w * Math.PI) * (S.seat ? 0 : 0.9), lerp(pz, cam.position.z, w)); cam.lookAt(lx, ly, lz); cam.quaternion.copy(from.slerp(cam.quaternion, Math.min(1, w * 1.6)));
    if (this.shakeOn && S.t < 0.5) { const k = (0.5 - S.t) * 0.05; cam.rotateZ(Math.sin(this.t * 60) * k); cam.rotateX(Math.sin(this.t * 47) * k * 0.7); }
    cam.fov = lerp(S.fov, K.fov + (this.portrait ? 14 : 0), w); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  // What flies off when a police car is hit: sparks, glass, dust and pieces of both cars, more of it the harder the blow
  rammed(e) {
    const { car: c, hit: h, k } = e, x = (c.x + h.x) / 2, z = (c.z + h.z) / 2, y = c.y, P = this.q.particles, vx = (c.vx + h.vx) / 2, vz = (c.vz + h.vz) / 2;
    this.fx.sparks(x, y + 0.35, z, vx, vz, Math.round(12 + k * 40)); if (e.force > 9) { this.fx.glass(x, y + 1, z, vx, vz, Math.round((12 + k * 34) * P)); this.bits(c, 3 + k * 6); this.bits(h, 3 + k * 6, Math.sign(e.end) || 1); }
    for (let i = 0; i < 4 + k * 9; i++) { this.fx.smoke(x, y, z, vx, vz, 0.7); this.fx.dust(x + (Math.random() - 0.5) * 3, y, z + (Math.random() - 0.5) * 3, vx * 0.6, vz * 0.6); }
    this.driver?.jolt(e.side * e.force * (1 - e.square) * 0.4, e.force * 0.4); this.kick(0.25 + k * 0.75); if (this.shakeOn) this.jolt.x += e.side * k * 0.4;
  }
  // A police car coming down, or into the wall
  thud(e) { const c = e.car; this.fx.sparks(c.x, c.y + 0.2, c.z, c.vx, c.vz, Math.round(6 + e.force)); for (let i = 0; i < 5; i++) this.fx.dust(c.x, c.y, c.z, c.vx, c.vz); }
  endShot() { if (!this.shot) return; if (this.shot.ram) { this.shot = null; this.distS = null; return; } if (this.shot.jump && (!this.shot.seat || this.shot.back)) { this.shot = null; return; } this.shot = null; this.cut = true; this.distS = null; this.camera.fov = RIG[this.mode][4]; this.camera.updateProjectionMatrix(); }
  film(dt) {
    const S = this.shot, c = S.car, T = this.race.track, cam = this.camera; S.t += dt; const k = Math.min(1, S.t / 1.2), r = T.route(c.s, c.side), rel = c.lat - c.mid;
    const ahead = 9.5 - k * 3, room = 9.4, away = Math.max(-room, Math.min(room, rel + S.dir * (5.2 - k)));
    const to = Math.abs(away - rel) < 3 ? Math.max(-room, Math.min(room, rel - S.dir * 5)) : away; S.at = S.at == null ? to : lerp(S.at, to, ease(3, dt)); // against the wall there is only room on the other side
    const p = T.route(c.s + ahead, c.side); cam.position.set(p.x - p.tz * S.at, p.y + 0.85 + k * 0.5, p.z + p.tx * S.at); cam.up.set(0, 1, 0); cam.lookAt(c.x, c.y + 0.9 + c.air * 0.5, c.z);
    const fov = (this.portrait ? 62 : 46) - k * 5; cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    if (Math.random() < 0.5) this.fx.sparks(c.x, c.y - 0.2, c.z, c.vx, c.vz, 2); if (Math.random() < 0.35) this.fx.smoke(c.x, c.y, c.z, c.vx, c.vz, 0.5);
  }
  // A window goes. pane: windscreen, rear, left, right
  glass(c, pane, gone) {
    const [x, z] = [[0, 0.7], [0, -1], [0.8, -0.1], [-0.8, -0.1]][pane], s = Math.sin(c.h), o = Math.cos(c.h); if (Math.hypot(c.x - this.camera.position.x, c.z - this.camera.position.z) < 90) this.fx.glass(c.x + s * z + o * x, c.y + 1.05, c.z + o * z - s * x, c.vx, c.vz, Math.round((gone ? 26 : 7) * this.q.particles));
  }
  // Bodywork flying off. side: -1 or 1 across the road, 0 the front
  bits(c, n, side = 0) { if (n < 1 || !this.things) return; const s = Math.sin(c.h), o = Math.cos(c.h), z = side ? 0.9 : 1.9, x = -side * 0.9; this.things.shed(c, c.x + s * z + o * x, c.y, c.z + o * z - s * x, Math.min(9, Math.round(n)), c.paint); }
  // Straight through something beside the road
  wreckage(p, car, force, pulse) {
    const big = p.kind === 'station'; this.things.smash(p, pulse ? { ...car, speed: 26 } : car); const at = this.things.list[p.k].at; for (let i = 0; i < 6; i++) this.fx.dust(at.x, at.y, at.z, car.vx, car.vz); if (pulse) { this.fx.sparks(at.x, at.y + 0.6, at.z, 0, 0, big ? 30 : 14); if (big && car.isPlayer) this.kick(Math.max(0, 0.7 - Math.hypot(at.x - car.x, at.z - car.z) / 140)); } else this.fx.sparks(car.x, car.y, car.z, car.vx, car.vz, big ? 24 : 8); if (p.kind === 'shelter') this.fx.glass(at.x, at.y + 1.2, at.z, car.vx, car.vz, 34); if (big) this.fx.blast(at.x, at.y, at.z);
    if (car.isPlayer && !pulse) this.kick(big ? 0.9 : p.kind === 'sign' || p.kind === 'drums' ? 0.15 : 0.4);
  }
  // The pulse: it leaves the nose with a jolt, and lands with a burst
  fired(shot) { this.fx.zap(shot.x, shot.y, shot.z, this.race.player.vx * 3.6, this.race.player.vz * 3.6, 0.35); this.kick(0.16); }
  zapped(e) { this.fx.zap(e.x, e.y, e.z, 0, 0); this.guide.hit(e.x, e.y, e.z); }
  smash(f, car, force, pulse) {
    this.world.forks.smash(f, car, force); if (pulse) return; this.fx.sparks(car.x, car.y, car.z, car.vx, car.vz, 14); for (let i = 0; i < 8; i++) this.fx.dust(car.x, car.y, car.z, car.vx * 2, car.vz * 2);
    this.kick(Math.min(0.9, force * 0.022));
  }

  // Coins, arrows and markers belong to the race, not to story scenes
  props(on) { if (this.blocks) this.blocks.group.visible = on && !!this.blocks.shown; if (this.traffic) this.traffic.group.visible = on; this.guide.group.visible = on; if (this.pickups) { this.pickups.group.visible = on; this.pickups.bubble.visible = false; } }

  // What the effects pass needs to know this frame
  frameInfo() {
    const v = Math.abs(this.race.player.speed), cut = this.cut; this.cut = false;
    const p = this.race.player, rush = this.still || this.shot || !this.shakeOn || p.finish != null ? 0 : (p.boosting ? 0.75 : 0) + Math.max(0, v - 62) / 60; this.rush = (this.rush || 0) + (Math.min(1, rush) - (this.rush || 0)) * 0.08; this.flare = Math.max(0, (this.flare || 0) - 0.035);
    return { grade: this.look.grade, boost: this.rush, flash: this.flare, wet: this.look.wet > 0.3 ? 1 : 0, blur: this.still ? 0 : this.shot ? 0.12 : this.race.state === 'racing' ? Math.min(0.42, v / 125) : 0.15, keep: inCar(this.mode) ? 5 : 9.5, cut };
  }

  carEffects(c, i) {
    const dx = c.x - this.camera.position.x, dz = c.z - this.camera.position.z;
    if (dx * dx + dz * dz > 6400) return;
    if (c.parked) return; const Z = c.dmg.zones, bad = (Z[0] + Z[1]) / 2; if (bad > 0.6 && Math.random() < bad * 0.35 * this.q.particles) { const f = c.spec.shape.wheelZ[0] * 0.8; this.fx.puff(c.x + Math.sin(c.h) * f, c.y + 0.75, c.z + Math.cos(c.h) * f, c.vx, c.vz, bad > 0.9 ? [0.06, 0.06, 0.065] : this.fx.air, 0.3, 0.35, 1.8, 0.9, 0.75); } // steam, then smoke, from under the bonnet
    if (c.roll || c.airT) return;
    const S = c.spec.shape, sin = Math.sin(c.h), cos = Math.cos(c.h), rz = S.wheelZ[1], hx = S.hubX[1], v = Math.abs(c.speed);
    const slide = c.isPlayer && v > 9 && (Math.abs(c.slip) > 0.17 || (c.braking && v > 20)), launch = this.race.state === 'racing' && this.race.time < 0.9 && c.throttle !== 0 && v < 14;
    for (const sx of [-1, 1]) {
      const x = c.x + sin * rz + cos * sx * hx, z = c.z + cos * rz - sin * sx * hx;
      if (c.isPlayer) this.fx.skid(sx, (slide || launch) && !c.offroad && !(c.loose > 0.2), x, c.y, z, cos, -sin);
      if ((slide || launch) && Math.random() < 0.6 * this.q.particles) this.fx.smoke(x, c.y, z, c.vx, c.vz, slide ? Math.min(1, Math.abs(c.slip) * 2.2 + 0.25) : 0.5);
      else if (c.loose > 0.1 && v > 6 && Math.random() < (0.35 + v * 0.012) * c.loose * this.q.particles * 1.3) { this.fx.dust(x, c.y, z, c.vx, c.vz); if (v > 16 && Math.random() < 0.35) this.fx.grit(x, c.y, z, c.vx, c.vz); }
      else if (Math.abs(c.lat - c.mid) > 7.8 && (!c.isPlayer || c.offroad) && v > 14 && Math.random() < 0.45 * this.q.particles) this.fx.dust(x, c.y, z, c.vx, c.vz);
      else if (this.look.wet > 0.3 && v > 18 && Math.random() < 0.5 * this.q.particles) this.fx.spray(x, c.y, z, c.vx, c.vz, v);
      if (c.boosting && Math.random() < 0.9) this.fx.flame(c.x + sin * (rz - 0.88) + cos * sx * 0.45, c.y + 0.32, c.z + cos * (rz - 0.88) - sin * sx * 0.45, c.vx, c.vz);
    }
    if (c.scrape > 0) this.fx.sparks(c.x + cos * -Math.sign(c.lat - c.mid) * 0.9, c.y, c.z - sin * -Math.sign(c.lat - c.mid) * 0.9, c.vx, c.vz, 2);
  }

  // Off the end of a ramp: the body lifts on its springs and leaves dust behind
  launch(c) { const m = this.models[this.race.cars.indexOf(c)]; m.vh += 0.8; for (let i = 0; i < 6; i++) this.fx.dust(c.x, c.y - 0.2, c.z, c.vx * 0.4, c.vz * 0.4); }
  // Back on the ground after a jump: the car sinks on its springs and kicks up dust
  land(c, force) {
    const m = this.models[this.race.cars.indexOf(c)]; m.vh -= Math.min(1.6, force * 0.16); m.vp += force * 0.05; if (c.isPlayer) this.driver?.jolt(0, force * 0.6);
    for (let i = 0; i < Math.min(8, force); i++) this.fx.dust(c.x, c.y, c.z, c.vx, c.vz); if (force > 7) this.fx.sparks(c.x, c.y, c.z, c.vx, c.vz, 10); this.kick(Math.min(0.55, force * 0.05));
  }

  // Into a civilian: dents, glass, sparks and scattered pieces, at the point where they met
  crash(e) {
    const { v, car: c, force } = e, mx = (c.x + v.x) / 2, mz = (c.z + v.z) / 2, k = Math.min(1, force / 35); if (Math.hypot(mx - this.camera.position.x, mz - this.camera.position.z) > 130) return; const s = Math.sin(v.h), o = Math.cos(v.h), front = (c.x - v.x) * s + (c.z - v.z) * o > 0;
    this.traffic?.dent(v, front, e.front == null ? k * 0.4 : 0.25 + k); this.fx.sparks(mx, c.y + 0.2, mz, c.vx, c.vz, Math.round(8 + k * 26)); if (force > 10) { this.fx.glass(mx, c.y + 1, mz, (c.vx + v.speed * s) / 2, (c.vz + v.speed * o) / 2, Math.round((10 + k * 26) * this.q.particles)); this.bits(c, 3 + k * 6, e.front == null ? e.side : 0); for (let i = 0; i < 5; i++) this.fx.smoke(mx, c.y, mz, c.vx, c.vz, 0.6); }
    if (c.isPlayer) { this.driver?.jolt((e.side || 0) * force * 0.3, e.front == null ? 0 : force * 0.4); this.kick(0.12 + k * 0.7); if (this.shakeOn) this.jolt.x += (e.side || 1) * k * 0.3; }
  }

  wallHit(c, force) {
    if (c.isPlayer) this.driver?.jolt(-Math.sign(c.lat - c.mid) * force, force * 0.3);
    this.fx.sparks(c.x + Math.cos(c.h) * -Math.sign(c.lat - c.mid) * 0.9, c.y, c.z - Math.sin(c.h) * -Math.sign(c.lat - c.mid) * 0.9, c.vx, c.vz, Math.min(34, 6 + force * 2.2));
    if (force > 7) this.bits(c, (force - 5) * 0.45, Math.sign(c.lat - c.mid)); this.kick(force * 0.05); if (this.shakeOn) this.jolt.x += Math.sign(c.lat - c.mid) * Math.min(0.35, force * 0.02);
  }

  chase(p, dt) {
    const cam = this.camera, race = this.race, m = this.models[race.cars.indexOf(p)]; let mode = this.mode; if (race.state !== 'racing' && inCar(mode)) mode = 'close'; if (mode === 'cockpit' && !this.driver) mode = 'bonnet';
    if (mode !== this.lastMode) { if (this.lastMode) this.cut = true; this.lastMode = mode; }
    const [back, up, ahead0, lookY, fov0, stiff] = RIG[mode];
    if (this.camH == null) this.camH = p.h;
    this.hopS = lerp(this.hopS || 0, p.hop, ease(5, dt)); const py = p.y - p.hop + this.hopS; // over a jump the car rises first and the camera follows
    // Follow the direction of travel more than the nose, so drifts read on screen
    const v = Math.hypot(p.vx, p.vz), travel = v > 5 && p.speed > 0 ? Math.atan2(p.vx, p.vz) : p.h, inside = inCar(mode), seated = mode === 'cockpit';
    this.camH += wrap(p.h + wrap(travel - p.h) * (inside ? 0 : 0.55) - this.camH) * ease(stiff, dt);
    // The camera has weight too: it falls back under power, closes in under braking, and leans a touch in bends
    this.surge = lerp(this.surge, Math.max(-14, Math.min(14, m.ax)) * 0.045, ease(3.2, dt)); this.lean = lerp(this.lean, m.ay * 0.0011, ease(4, dt));
    let ang = this.camH, dist = back + Math.min(1.1, v * 0.016) + this.surge + (p.boosting ? 0.55 : 0), high = up, far = ahead0, ly = lookY;
    this.distS = lerp(this.distS ?? dist, dist, ease(5, dt)); dist = this.distS;
    if (race.state === 'countdown') {
      const k = Math.min(1, Math.max(0, (race.time + 3.6) / 2.9)), e = 1 - (1 - k) ** 3;
      ang += (1 - e) * 2.6; high = lerp(0.75, high, e); dist = lerp(7.2, dist, e); far = lerp(0.2, 2.5, e); ly = lerp(0.6, ly, e);
    } else if (race.state === 'finished') { this.fin = (this.fin || 0) + dt; ang += Math.min(this.fin, 3) * 0.85; high = lerp(high, 1.2, Math.min(1, this.fin)); far = 0.4; ly = 0.6; }
    const sin = Math.sin(ang), cos = Math.cos(ang);
    const own = seated && !this.shot; if (this.sat !== own) { this.sat = own; this.driver?.seat(own); cam.near = own ? 0.06 : 0.2; cam.updateProjectionMatrix(); if (this.mine.lining) this.mine.lining.visible = own; this.mine.near.traverse((o) => { if (o.isMesh && o.material === this.mine.glassMat) o.visible = !own; }); }
    if (seated) { // through the driver's eyes: the head moves with the body, and looks a little into the corner
      const m = this.mine, D = this.driver, e = (this._eye ||= new THREE.Vector3()).copy(D.eye), f = (this._fwd ||= new THREE.Vector3()).set(Math.sin(D.gaze * 0.35) * 20, -1.5 + m.pitch * -6, Math.cos(D.gaze * 0.35) * 20).add(e); this.pose(m, p); m.root.updateMatrixWorld(true); m.body.localToWorld(e); m.body.localToWorld(f); cam.position.copy(e); this.aim.copy(f);
    } else if (inside) {
      const [f, y] = p.spec.shape.eye;
      cam.position.set(p.x + Math.sin(p.h) * f, p.y + y + m.heave * 0.5 + p.grade * f, p.z + Math.cos(p.h) * f);
      this.aim.set(p.x + Math.sin(p.h) * 20, p.y + y - 0.75 + (p.grade + p.tilt * 0.6) * 20 + m.pitch * -14, p.z + Math.cos(p.h) * 20);
    } else {
      cam.position.set(p.x - sin * dist, py + high - p.grade * dist * Math.cos(ang - p.h), p.z - cos * dist);
      const h = race.state === 'racing' ? this.camH : ang; this.aim.set(p.x + Math.sin(h) * far, (py + p.y) / 2 + ly + p.grade * far, p.z + Math.cos(h) * far);
    }
    // Knocks push the camera once and spring back; the road adds only a fine tremble
    this.shake = Math.max(0, this.shake - dt * 3.2); this.jolt.multiplyScalar(Math.exp(-7 * dt)); const right = [-Math.cos(ang), Math.sin(ang)];
    const w = this.t * 31, amp = this.shakeOn ? this.shake ** 2 * 0.22 + (p.boosting ? 0.007 : 0) + (p.offroad && v > 8 ? 0.016 : 0) + Math.min(1, v / 30) * p.loose * 0.013 + Math.min(0.004, v * 0.00005) : 0;
    const sx = amp * Math.sin(w * 1.13) + this.jolt.x, sy = amp * Math.sin(w * 1.71 + 1);
    cam.position.x += right[0] * sx; cam.position.z += right[1] * sx; cam.position.y += sy;
    cam.up.set(0, 1, 0); cam.lookAt(this.aim); cam.rotateZ(-this.lean * (inside ? 0.6 : 1));
    const fov = fov0 + (this.portrait ? 18 : 0) + Math.min(11, v * 0.15) + (p.boosting ? 6 : 0) - (this.zoom = (this.zoom || 0) * Math.exp(-3.2 * dt));
    if (Math.abs(fov - cam.fov) > 0.02) { cam.fov = lerp(cam.fov, fov, ease(4, dt)); cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }

  dispose() { this.driver?.dispose(); this.blocks?.dispose(); this.guide.dispose(); this.pickups?.dispose(); this.traffic?.dispose(); for (const m of this.models) { m.siren?.forEach(([lamp, halo]) => { lamp.dispose(); halo.material.dispose(); }); m.body.traverse((o) => { if (o.userData.siren) o.geometry.dispose(); }); m.dispose(); } this.fx.dispose(); this.world.dispose(); }
}

function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
