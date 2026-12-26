// The underground car park behind every menu: painted walls, one car, slow camera.
import * as THREE from 'three';
import { CarModel } from './carModel.js';
import { part, box, merge, canvasTexture, envTexture } from './util.js';

const IDLE = { speed: 0, steer: 0, slip: 0 };

export class Studio {
  constructor() {
    const s = (this.scene = new THREE.Scene());
    s.background = new THREE.Color('#2a2670');
    s.fog = new THREE.Fog('#2a2670', 16, 46);
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 80);
    this.env = envTexture('#2a2670', '#5b55c0', '#ffb0a0', '#1c1b3a', true);
    s.add(new THREE.HemisphereLight('#ffffff', '#5b4fc0', 2.3));
    const k = new THREE.DirectionalLight('#fff0d8', 2.4); k.position.set(4, 9, 7); s.add(k);

    const wall = canvasTexture(2048, 512, (g, w, h) => {
      g.fillStyle = '#34308a'; g.fillRect(0, 0, w, h);
      // Supergraphic: three painted bands sweeping up from the floor
      g.lineWidth = 62;
      ['#ff5533', '#ffc21a', '#15a88f'].forEach((c, i) => {
        g.strokeStyle = c; g.beginPath();
        const y = h - 70 - i * 64;
        g.moveTo(0, y); g.lineTo(980, y); g.arcTo(1240, y, 1240 + 1, y - 400, 250 - i * 62); g.lineTo(1300 - i * 0, -80); g.stroke();
      });
      g.fillStyle = '#f7f3e8'; g.font = '900 330px "Anybody Variable", sans-serif'; g.textBaseline = 'middle';
      g.fillText('P1', 1440, h * 0.52);
    }, { aniso: 8 });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(40, 10), new THREE.MeshLambertMaterial({ map: wall }));
    back.position.set(1, 4.98, -8);
    s.add(back);

    const floor = canvasTexture(1024, 1024, (g, w) => {
      g.fillStyle = '#4a4692'; g.fillRect(0, 0, w, w);
      for (let i = 0; i < 5000; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.03)' : 'rgba(0,0,30,.05)'; g.fillRect(Math.random() * w, Math.random() * w, 3, 3); }
      g.fillStyle = '#f7f3e8';
      for (let i = 0; i < 7; i++) g.fillRect(40 + i * 156, 300, 7, 380);
      g.fillStyle = '#ffc21a'; g.fillRect(0, 760, w, 9);
    }, { aniso: 8 });
    // Slightly see-through floor over a mirrored car reads as polished paint
    const f = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshLambertMaterial({ map: floor, transparent: true, opacity: 0.86 }));
    f.rotation.x = -Math.PI / 2; f.position.set(0.05, 0, 0); s.add(f);

    const p = [];
    for (const x of [-17, 7.5, 15]) { p.push(part(box(1, 7, 1), '#f7f3e8', x, 3.5, -5.6), part(box(1.04, 1.3, 1.04), '#ff5533', x, 0.65, -5.6)); }
    for (let i = -2; i <= 3; i++) p.push(part(box(0.3, 0.12, 9), '#ffffff', i * 5, 6.6, -2));
    p.push(part(box(40, 0.6, 1), '#5b55c0', 0, 6.9, -5.6));
    s.add(new THREE.Mesh(merge(p), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#3a3570' })));

    this.t = 0; this.drop = 0; this.shift = [0, 0]; this.shiftTo = [0, 0]; this.dist = 9.4; this.distTo = 9.4;
    this.holder = new THREE.Group(); s.add(this.holder);
  }

  setCar(spec) {
    if (this.car?.spec === spec) return;
    this.car?.dispose(); this.mirror?.dispose();
    this.car = new CarModel(spec, spec.color, this.env);
    this.mirror = new CarModel(spec, spec.color, this.env, { shadow: false });
    this.mirror.root.scale.y = -1;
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
    this.drop = Math.max(0, this.drop - dt * 2.6);
    const d = this.drop, y = d * d * 1.1, squash = d === 0 ? 0 : Math.sin(d * 9) * d * 0.08;
    this.holder.rotation.y = 0.62 + Math.sin(this.t * 0.22) * 0.55 + d * d * 0.9;
    if (this.car) {
      this.car.root.position.y = y; this.mirror.root.position.y = -y;
      this.car.update(IDLE, dt); this.mirror.update(IDLE, dt);
      this.car.body.position.y = squash;
    }
    const c = this.camera;
    c.position.set(0, 1.75, this.dist); c.lookAt(0, 0.72, 0);
    if (this.w) c.setViewOffset(this.w, this.h, -this.shift[0] * this.w, -this.shift[1] * this.h, this.w, this.h);
  }
}
