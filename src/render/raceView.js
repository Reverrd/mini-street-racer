// Draws a running Race: world, cars, camera and effects.
import * as THREE from 'three';
import { World } from './world.js';
import { CarModel } from './carModel.js';
import { Effects } from './effects.js';

const lerp = (a, b, t) => a + (b - a) * t;

export class RaceView {
  constructor(race, { low, shake }) {
    this.race = race;
    this.world = new World(race.track, { low });
    this.scene = this.world.scene;
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.3, 1000);
    this.fx = new Effects(this.scene);
    this.shakeOn = shake; this.shake = 0; this.t = 0; this.camH = null;
    this.models = race.cars.map((c) => {
      const m = new CarModel(c.spec, c.paint, this.world.env);
      m.root.rotation.order = 'YXZ';
      this.scene.add(m.root);
      return m;
    });
    this.look = new THREE.Vector3();
  }

  resize(w, h) {
    this.camera.aspect = w / h;
    this.portrait = h > w;
    this.fx.mat.uniforms.scale.value = h * 0.8;
    this.camera.updateProjectionMatrix();
  }

  kick(f) { if (this.shakeOn) this.shake = Math.min(1, this.shake + f); }

  update(dt) {
    this.t += dt;
    const { cars, player } = this.race;
    cars.forEach((c, i) => {
      const m = this.models[i];
      m.root.position.set(c.x, c.y, c.z);
      m.root.rotation.set(-Math.atan(c.grade), c.h, 0);
      m.update(c, dt);
      this.carEffects(c, i);
    });
    this.fx.update(dt);
    this.chase(player, dt);
    this.world.update(dt, this.camera, { x: player.vx, z: player.vz });
  }

  carEffects(c, i) {
    const dx = c.x - this.camera.position.x, dz = c.z - this.camera.position.z;
    if (dx * dx + dz * dz > 6400) return;
    const sin = Math.sin(c.h), cos = Math.cos(c.h), rz = c.spec.shape.wheelZ[1], v = Math.abs(c.speed);
    const slide = c.isPlayer && v > 9 && (Math.abs(c.slip) > 0.17 || (c.braking && v > 20));
    for (const sx of [-1, 1]) {
      const x = c.x + sin * rz + cos * sx * 0.85, z = c.z + cos * rz - sin * sx * 0.85;
      if (c.isPlayer) this.fx.skid(sx, slide && !c.offroad, x, c.y, z, cos, -sin);
      if (slide && Math.random() < 0.55) this.fx.smoke(x, c.y, z);
      else if (Math.abs(c.lat) > 7.6 && v > 14 && Math.random() < 0.4) this.fx.smoke(x, c.y, z, this.dust(), 0.4);
      if (c.boosting && Math.random() < 0.9) this.fx.flame(c.x + sin * (rz - 0.95) + cos * sx * 0.45, c.y + 0.4, c.z + cos * (rz - 0.95) - sin * sx * 0.45, c.vx, c.vz);
    }
    if (c.scrape > 0) this.fx.sparks(c.x + cos * -Math.sign(c.lat) * 0.9, c.y, c.z - sin * -Math.sign(c.lat) * 0.9, c.vx, c.vz, 1);
  }

  dust() { return (this._dust ||= new THREE.Color(this.race.track.def.theme.shoulder).lerp(new THREE.Color('#fff'), 0.3).toArray()); }

  wallHit(c, force) {
    this.fx.sparks(c.x, c.y, c.z, c.vx, c.vz, Math.min(22, 4 + force * 1.6));
    this.kick(force * 0.06);
  }

  chase(p, dt) {
    const cam = this.camera, race = this.race;
    if (this.camH == null) this.camH = p.h;
    // Follow the direction of travel more than the nose, so drifts read on screen
    const v = Math.hypot(p.vx, p.vz), travel = v > 5 && p.speed > 0 ? Math.atan2(p.vx, p.vz) : p.h;
    let d = p.h + wrap(travel - p.h) * 0.55 - this.camH;
    this.camH += wrap(d) * (1 - Math.exp(-7.5 * dt));
    let ang = this.camH, dist = 6.9 + Math.min(1.5, v * 0.022) + (p.boosting ? 0.8 : 0), high = 2.75, side = 0;
    this.distS = lerp(this.distS ?? dist, dist, 1 - Math.exp(-4 * dt)); dist = this.distS;
    if (race.state === 'countdown') {
      const k = Math.min(1, Math.max(0, (race.time + 3.6) / 2.9)), e = 1 - (1 - k) ** 3;
      ang += (1 - e) * 2.5; high = lerp(1.1, high, e); dist = lerp(9.5, dist, e);
    } else if (race.state === 'finished') {
      this.fin = (this.fin || 0) + dt;
      ang += Math.min(this.fin, 3) * 0.85; high = 2.1; dist += 0.6;
    }
    const x = p.x - Math.sin(ang) * dist, z = p.z - Math.cos(ang) * dist;
    const y = p.y + high - p.grade * dist * Math.cos(ang - p.h);
    cam.position.set(x, y, z);
    this.shake = Math.max(0, this.shake - dt * 2.8);
    const s = this.shake ** 2 * 0.5 + (this.shakeOn && p.boosting ? 0.018 : 0) + (this.shakeOn && p.offroad && v > 8 ? 0.03 : 0);
    if (s) { cam.position.x += (Math.random() - 0.5) * s; cam.position.y += (Math.random() - 0.5) * s; }
    const ahead = race.state === 'racing' ? 6 : 1.2;
    this.look.set(p.x + Math.sin(this.camH) * ahead, p.y + 1.15 + p.grade * ahead, p.z + Math.cos(this.camH) * ahead);
    cam.lookAt(this.look);
    const fov = (this.portrait ? 78 : 60) + Math.min(13, v * 0.18) + (p.boosting ? 9 : 0);
    if (Math.abs(fov - cam.fov) > 0.02) { cam.fov = lerp(cam.fov, fov, 1 - Math.exp(-5 * dt)); cam.updateProjectionMatrix(); }
  }

  dispose() { for (const m of this.models) m.dispose(); this.world.dispose(); this.fx.geo.dispose(); this.fx.skidGeo.dispose(); }
}

function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
