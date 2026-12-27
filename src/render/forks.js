// Where the road splits: a sign that shows which way is open, and a roadblock you can smash through.
import * as THREE from 'three';
import { GAP } from '../game/race.js';
import { ISLAND, WALL } from '../game/track.js';
import { pieces, dress } from './crowd.js';
import { light, keepMask } from './kit.js';
import { box, part, merge, canvasTexture, glowTexture } from './util.js';

const panel = (open) => canvasTexture(256, 256, (g) => {
  g.fillStyle = '#0b0d10'; g.fillRect(0, 0, 256, 256); g.strokeStyle = open ? '#37ff7c' : '#ff3324'; g.lineWidth = 34; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath();
  if (open) { g.moveTo(128, 212); g.lineTo(128, 52); g.moveTo(66, 112); g.lineTo(128, 50); g.lineTo(190, 112); } else { g.moveTo(62, 62); g.lineTo(194, 194); g.moveTo(194, 62); g.lineTo(62, 194); }
  g.stroke();
}, { aniso: 8 });

// Barriers stand in a row across the road up to the gap; cones lead up to them and mark its edge
const ROW = [[-7.9, 0], [-4.4, 0], [-0.9, 0], [2.6, 0]];
const CONES = [[4.7, -0.6], [4.4, -4], [3.2, -7.5], [1.4, -11], [-0.8, -14.5], [-3.2, -18], [-5.8, -21.5], [-8, -25]];

export class Forks {
  constructor(world) {
    this.world = world; this.track = world.track; this.list = []; const F = this.track.forks, scene = world.scene, q = world.q; if (!F.length) return;
    this.open = panel(true); this.shut = panel(false);
    const frame = light(new THREE.MeshStandardMaterial({ color: '#3a3e46', metalness: 0.7, roughness: 0.5 })), hazard = canvasTexture(128, 64, (g) => { g.fillStyle = '#e8b210'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#15161a'; for (let x = -64; x < 128; x += 42) { g.beginPath(); g.moveTo(x, 64); g.lineTo(x + 21, 64); g.lineTo(x + 85, 0); g.lineTo(x + 64, 0); g.fill(); } });
    for (const f of F) {
      let s = f.s0; while (f.edge(f.off(s)) < ISLAND + 0.9) s += 1; // the tip of the island
      const c = this.track.at(s), lat = f.side * f.edge(f.off(s)), g = new THREE.Group(); g.position.set(c.x - c.tz * lat, c.y, c.z + c.tx * lat); g.rotation.y = this.track.at(s - 40).h + Math.PI;
      if (f.rough || f.half < 8) { // no signal here, only a board with a name on it
        const board = (div) => canvasTexture(512, 192, (x) => { x.fillStyle = div ? '#e8861a' : f.rough ? '#5b4431' : '#12261f'; x.fillRect(0, 0, 512, 192); if (!div && f.rough) { x.strokeStyle = 'rgba(0,0,0,.28)'; x.lineWidth = 3; for (let y = 14; y < 192; y += 23) { x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(170, y + 7, 330, y - 7, 512, y + 3); x.stroke(); } } x.strokeStyle = x.fillStyle = div ? '#141414' : '#f4ead2'; x.lineWidth = 9; x.strokeRect(10, 10, 492, 172); x.textAlign = 'center'; x.textBaseline = 'middle'; let z = 74; do { x.font = `800 ${z}px "Anybody Variable", sans-serif`; z -= 3; } while (x.measureText(div ? 'Diversion' : f.name).width > 440); x.fillText(div ? 'Diversion' : f.name, 256, 70); const d = f.side; x.lineWidth = 17; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(256 - 80 * d, 138); x.lineTo(256 + 80 * d, 138); x.moveTo(256 + 50 * d, 112); x.lineTo(256 + 82 * d, 138); x.lineTo(256 + 50 * d, 164); x.stroke(); }, { aniso: 8 });
        const maps = [board(false), board(true)], wood = light(new THREE.MeshStandardMaterial({ color: '#4c3a2a', roughness: 0.95 })), post = new THREE.Mesh(merge([part(box(0.2, 3.6, 0.2), '#fff', -2, 1.6, -0.12), part(box(0.2, 3.6, 0.2), '#fff', 2, 1.6, -0.12), part(box(5.1, 2, 0.1), '#fff', 0, 2.6, -0.06)]), wood); post.castShadow = q.shadow > 0; const face = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.88), new THREE.MeshBasicMaterial({ map: maps[0], color: new THREE.Color(1, 1, 1).multiplyScalar(world.look.lampPow > 0 ? 0.8 : 1) })); face.position.set(0, 2.6, 0); g.add(post, face); scene.add(g); this.list.push({ f, faces: [], face, maps, ver: -1, bits: [], loose: false }); continue;
      }
      const legs = new THREE.Mesh(merge([part(box(0.2, 6.6, 0.2), '#fff', -1.9, 3.2, -0.2), part(box(0.2, 6.6, 0.2), '#fff', 1.9, 3.2, -0.2), part(box(6.5, 3.2, 0.24), '#fff', 0, 5.1, -0.15)]), frame); legs.castShadow = q.shadow > 0; g.add(legs);
      const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.05, 18), light(new THREE.MeshStandardMaterial({ map: hazard, roughness: 0.5 }))); nose.position.set(0, 0.45, 1.6); nose.castShadow = q.shadow > 0; g.add(nose);
      const faces = [-1, 1].map((x) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.8), new THREE.MeshBasicMaterial({ map: this.open, color: new THREE.Color(1.9, 1.9, 1.9) })); m.position.set(x * 1.58, 5.1, 0); g.add(m); return m; });
      scene.add(g); this.list.push({ f, faces, ver: -1, bits: [], loose: false });
    }
    // One set of barriers and cones per fork, all drawn together
    const nBar = F.length * ROW.length, nCone = F.length * CONES.length, make = (name, n) => { const ps = world.A.prop[name] && pieces(world.A.prop[name], 'lod0'); return (ps || [{ geo: name === 'barrier' ? box(0.6, 0.8, 4).translate(0, 0.4, 0) : new THREE.ConeGeometry(0.2, 0.7, 10).translate(0, 0.35, 0), mat: new THREE.MeshStandardMaterial({ color: name === 'barrier' ? '#ddd' : '#e8501c' }) }]).map((p) => {
      const m = new THREE.InstancedMesh(p.geo, dress(p.mat), n); m.frustumCulled = false; m.castShadow = q.shadow > 0; m.receiveShadow = true; m.setColorAt(0, new THREE.Color(1, 1, 1)); scene.add(m); return m; }); };
    this.bars = make('barrier', nBar); this.cones = make('traffic-cone', nCone);
    const lg = (this.lampGeo = new THREE.BufferGeometry()); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nBar * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.lamps = new THREE.Points(lg, new THREE.PointsMaterial({ map: glowTexture(), color: '#ff8a1a', size: 1.7, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); keepMask(this.lamps.material); this.lamps.frustumCulled = false; scene.add(this.lamps);
    this.o = new THREE.Object3D(); this.t = 0; this.list.forEach((l) => this.lay(l));
  }

  // Put a fork's signs and barriers where the race says they are
  lay(l) {
    const { f } = l, T = this.track; l.ver = f.ver; l.loose = false; l.dirty = true;
    l.faces.forEach((m, i) => { const side = (i ? 1 : -1) === f.side, shut = f.blocked === (side ? 'side' : 'main'); m.material.map = shut ? this.shut : this.open; });
    if (l.face) l.face.material.map = l.maps[f.blocked ? 1 : 0];
    const on = f.blocked === 'side'; l.bits = [...ROW.map((r) => [r, true]), ...CONES.map((r) => [r, false])].map(([[lat, ahead], bar]) => { const c = T.route(f.mid + ahead, on), x = lat * f.gap; return { bar, x: c.x - c.tz * x, y: c.y, z: c.z + c.tx * x, lat: x, ry: c.h + Math.PI / 2, rx: 0, rz: 0, floor: c.y, v: null, hide: !f.blocked }; });
  }

  smash(f, car, force) {
    const l = this.list[f.k], rel = car.lat - car.mid, k = Math.min(1, force / 45); l.loose = true;
    for (const b of l.bits) { const near = Math.max(0, 1 - Math.abs(b.lat - rel) / (b.bar ? 5.5 : 4)); if (!near) continue; const away = Math.sign(b.lat - rel) || 1, r = () => Math.random() - 0.5, cos = Math.cos(car.h), sin = Math.sin(car.h);
      const go = force * (0.5 + 0.35 * near), out = away * (2 + 5 * (1 - near) + r() * 2) * k; b.v = [sin * go - cos * out, (3 + 5 * near + Math.random() * 2) * k, cos * go + sin * out, r() * 9 * k, r() * 8 * k, r() * 12 * k]; }
  }

  update(dt) {
    if (!this.list.length) return; this.t += dt;
    let any = false;
    for (const l of this.list) {
      if (l.ver !== l.f.ver) this.lay(l);
      if (l.loose) { l.dirty = true; let moving = false; for (const b of l.bits) if (b.v) { const v = b.v; moving = true; v[1] -= 13 * dt; b.x += v[0] * dt; b.y += v[1] * dt; b.z += v[2] * dt; b.rx += v[3] * dt; b.ry += v[4] * dt; b.rz += v[5] * dt;
        const rest = b.floor + (b.bar ? 0.28 : 0.16) * Math.min(1, Math.abs(Math.sin(b.rx)) + Math.abs(Math.sin(b.rz))); if (b.y < rest) { b.y = rest; v[1] = Math.abs(v[1]) * 0.35; for (const i of [0, 2, 3, 4, 5]) v[i] *= 0.62; if (Math.hypot(v[0], v[2]) < 0.6) { b.rx = Math.round(b.rx / (Math.PI / 2)) * (Math.PI / 2); b.rz = Math.round(b.rz / (Math.PI / 2)) * (Math.PI / 2); b.v = null; } } } if (!moving) l.loose = false; }
      any ||= l.dirty;
    }
    this.lamps.material.opacity = Math.sin(this.t * 7) > 0 ? 0.95 : 0.12;
    if (!any) return;
    const o = this.o, P = this.lampGeo.attributes.position, white = (this.c1 ||= new THREE.Color('#f2f0ea')), red = (this.c2 ||= new THREE.Color('#e2431c')); let b0 = 0, c0 = 0;
    for (const l of this.list) { l.dirty = false; for (const b of l.bits) {
      o.position.set(b.x, b.hide ? -500 : b.y, b.z); o.rotation.set(b.rx, b.ry, b.rz, 'YXZ'); o.scale.setScalar(b.bar ? 0.86 : 1.15); o.updateMatrix();
      if (b.bar) { for (const m of this.bars) { m.setMatrixAt(b0, o.matrix); m.setColorAt(b0, b0 % 2 ? white : red); } P.setXYZ(b0, b.x, b.hide || l.f.smashed ? -500 : b.y + 0.95, b.z); b0++; } else { for (const m of this.cones) { m.setMatrixAt(c0, o.matrix); m.setColorAt(c0, white); } c0++; }
    } }
    for (const m of [...this.bars, ...this.cones]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } P.needsUpdate = true;
  }
}
