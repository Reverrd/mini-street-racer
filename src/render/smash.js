// Draws the breakable things beside the road and the bits that fly off them and off cars.
// Everything is boxes, picture panels and drums, so the whole lot takes three draw calls however much is broken.
import * as THREE from 'three';
import { light } from './kit.js';
import { box, canvasTexture } from './util.js';

const BITS = 36, STAY = 7; // spare boxes for bits of car, and seconds wreckage lies about
// Pictures, on one sheet: [left, top, width, height] in 1024ths
const ADS = [[0, 0, 512, 256], [512, 0, 512, 256], [0, 256, 512, 256], [512, 256, 512, 256]], SIGNS = [[0, 512, 256, 256], [256, 512, 256, 256], [512, 512, 256, 256], [768, 512, 256, 256]], FUEL = [0, 768, 512, 128], PUMP = [512, 768, 128, 256], POSTER = [640, 768, 192, 256];

const sheet = () => canvasTexture(1024, 1024, (g) => {
  const text = (t, x, y, size, col, w = 480) => { g.fillStyle = col; g.font = `900 ${size}px Anybody Variable, Arial Black, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y, w); };
  const ad = ([x, y, w, h], a, b, draw) => { const s = g.createLinearGradient(x, y, x + w, y + h); s.addColorStop(0, a); s.addColorStop(1, b); g.fillStyle = s; g.fillRect(x, y, w, h); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); draw(); g.restore(); };
  ad(ADS[0], '#c3182a', '#6b0716', () => { g.fillStyle = '#fff2'; for (let i = 0; i < 26; i++) { g.beginPath(); g.arc((i * 97) % 512, (i * 61) % 256, 5 + ((i * 7) % 16), 0, 7); g.fill(); } text('Nova Cola', 256, 108, 82, '#fff'); text('Colder than the harbour', 256, 190, 30, '#ffd9c9'); });
  ad(ADS[1], '#102a5c', '#0a1024', () => { g.strokeStyle = '#33d0e8'; g.lineWidth = 9; for (let r = 40; r < 330; r += 44) { g.beginPath(); g.arc(70, 210, r, -1.4, -0.1); g.stroke(); } text('98.4', 330, 100, 118, '#fff', 320); text('Tideline Radio', 330, 192, 38, '#8fe9f7', 320); });
  ad(ADS[2], '#f2b81e', '#d98a0c', () => { g.fillStyle = '#17181c'; g.beginPath(); g.arc(98, 128, 92, 0, 7); g.fill(); g.fillStyle = '#e4a714'; g.beginPath(); g.arc(98, 128, 44, 0, 7); g.fill(); text('Kestrel', 340, 104, 74, '#17181c', 300); text('Tyres that hold on', 340, 180, 32, '#17181c', 300); });
  ad(ADS[3], '#0f7a5a', '#073d33', () => { g.strokeStyle = '#ffe9b0'; g.lineWidth = 7; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(24 + i * 20, 250); g.bezierCurveTo(80 + i * 8, 170, -10 + i * 26, 110, 40 + i * 14, 20); g.stroke(); } text('Rumble', 340, 92, 80, '#ffe9b0', 310); text('Noodles all night', 340, 176, 36, '#fff', 310); });
  const sign = ([x, y], bg, rim, draw) => { g.fillStyle = rim; g.fillRect(x, y, 256, 256); g.fillStyle = bg; g.fillRect(x + 14, y + 14, 228, 228); g.save(); g.translate(x, y); draw(); g.restore(); };
  sign(SIGNS[0], '#f4f2ec', '#c22018', () => text('80', 128, 136, 150, '#15161a', 200));
  sign(SIGNS[1], '#1d56b0', '#eef2f8', () => { g.strokeStyle = '#fff'; g.lineWidth = 30; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(128, 206); g.lineTo(128, 56); g.moveTo(72, 110); g.lineTo(128, 54); g.lineTo(184, 110); g.stroke(); });
  sign(SIGNS[2], '#e9b50f', '#17181c', () => { g.strokeStyle = '#17181c'; g.lineWidth = 28; g.lineCap = 'round'; g.beginPath(); g.moveTo(96, 208); g.bezierCurveTo(96, 130, 170, 150, 160, 52); g.stroke(); });
  sign(SIGNS[3], '#126b3a', '#eef2f8', () => { text('City', 128, 92, 72, '#fff', 200); text('2 km', 128, 172, 56, '#fff', 200); });
  g.fillStyle = '#d8342a'; g.fillRect(...FUEL); g.fillStyle = '#fff'; g.fillRect(0, 768 + 104, 512, 24); text('Harrow Fuel', 256, 768 + 54, 74, '#fff');
  g.fillStyle = '#e8e8e4'; g.fillRect(...PUMP); g.fillStyle = '#d8342a'; g.fillRect(512, 768, 128, 50); g.fillStyle = '#10151a'; g.fillRect(528, 834, 96, 62); g.fillStyle = '#7dffb0'; g.font = '700 30px monospace'; g.textAlign = 'center'; g.fillText('42.10', 576, 866); g.fillStyle = '#2a2d33'; for (const x of [532, 566, 600]) g.fillRect(x, 920, 22, 70);
  ad(POSTER, '#4b1c6e', '#120a24', () => { text('The', 96, 60, 40, '#fff', 170); text('Long', 96, 116, 64, '#ffc21a', 170); text('Lap', 96, 178, 64, '#ffc21a', 170); });
}, { aniso: 8 });

// Pieces: [shape, x, y, z, width, height, depth, colour or picture]. x: to the right of the road, z: towards oncoming cars.
// Pictures wider than one panel are cut into columns and rows, so they come apart.
const cut = (pic, x, y, z, w, h, cols, rows) => { const out = [], [l, t, W, H] = pic; for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) out.push(['pic', x + ((i + 0.5) / cols - 0.5) * w, y + (0.5 - (j + 0.5) / rows) * h, z, w / cols, h / rows, 0.06, [l + (W * i) / cols, t + (H * j) / rows, W / cols, H / rows], cols > 1]); return out; };
const STEEL = '#565c66', PALE = '#d9dbdc';
const BUILD = {
  billboard: (n) => [['box', -1.25, 1.3, -0.12, 0.13, 2.7, 0.13, STEEL], ['box', 1.25, 1.3, -0.12, 0.13, 2.7, 0.13, STEEL], ...cut(ADS[n], 0, 2.1, 0, 3.4, 1.8, 4, 2), ['box', 0, 3.04, -0.04, 3.5, 0.09, 0.14, STEEL], ['box', 0, 1.16, -0.04, 3.5, 0.09, 0.14, STEEL]],
  station: () => [['box', 1.25, 1.75, 1.9, 0.18, 3.5, 0.18, PALE], ['box', 1.25, 1.75, -1.9, 0.18, 3.5, 0.18, PALE], ...[-1.8, 0, 1.8].flatMap((z) => [['box', -0.75, 3.6, z, 1.5, 0.26, 1.78, PALE], ['box', 0.75, 3.6, z, 1.5, 0.26, 1.78, PALE]]), ...cut(FUEL, 0, 3.62, 2.74, 3.1, 0.62, 3, 1), ['box', -1.55, 3.62, 0, 0.07, 0.5, 5.4, '#d8342a'],
    ...[1.1, -1.1].flatMap((z) => [['box', 0.55, 0.82, z, 0.72, 1.45, 0.44, '#c9cbcc'], ['pic', 0.55, 0.86, z + 0.24, 0.64, 1.3, 0.04, PUMP], ['box', 0.55, 1.62, z, 0.8, 0.16, 0.5, '#d8342a']]), ['box', 0.55, 0.06, 0, 1.2, 0.12, 3.6, '#8f9296']],
  shelter: () => [...[-1.5, 1.5].flatMap((z) => [['box', 1.1, 1.15, z, 0.09, 2.3, 0.09, STEEL], ['box', -0.8, 1.15, z, 0.09, 2.3, 0.09, STEEL]]), ['box', 0.1, 2.36, -0.8, 2.3, 0.1, 1.7, STEEL], ['box', 0.1, 2.36, 0.85, 2.3, 0.1, 1.6, STEEL], ...[-1, 0, 1].map((z) => ['box', 1.12, 1.25, z, 0.04, 1.7, 0.92, '#a9c2cf']), ['pic', 0.15, 1.2, 1.55, 1.15, 1.6, 0.07, POSTER], ['box', 0.75, 0.5, -0.1, 0.4, 0.07, 2, '#8a5a34'], ['box', 0.75, 0.25, -0.8, 0.3, 0.45, 0.08, STEEL], ['box', 0.75, 0.25, 0.6, 0.3, 0.45, 0.08, STEEL]],
  sign: (n) => [['box', 0, 1.15, -0.06, 0.08, 2.3, 0.08, STEEL], ['pic', 0, 2.1, 0, 0.82, 0.82, 0.04, SIGNS[n]]],
  crates: (n) => [['box', -0.5, 0.45, 0.1, 0.9, 0.9, 0.9, '#a3743f'], ['box', 0.5, 0.42, -0.2, 0.84, 0.84, 0.84, '#8f6233'], ['box', 0.02, 1.26, 0, 0.76, 0.72, 0.76, '#b98a52'], ...[-0.5, 0.5].map((x, i) => ['box', x, i ? 0.42 : 0.45, i ? 0.24 : 0.57, i ? 0.86 : 0.92, 0.1, 0.05, '#5f4021']), ['box', 0.02, 1.26, 0.4, 0.78, 0.09, 0.05, '#5f4021'], ['box', 0.86, 0.16, 0.55, 0.5, 0.32, 0.4, n % 2 ? '#2f6f62' : '#a87a45']],
  barrier: (n) => [-1.05, -0.35, 0.35, 1.05].flatMap((x, i) => [['box', x, 0.42, 0, 0.68, 0.62, 0.34, (i + n) % 2 ? '#e8e6e0' : '#d8371f'], ['box', x, 0.83, 0, 0.66, 0.2, 0.2, (i + n) % 2 ? '#d8371f' : '#e8e6e0'], ['box', x, 0.07, 0, 0.69, 0.14, 0.52, '#3b3e44']]).concat([['box', -1.05, 1.02, 0, 0.14, 0.18, 0.14, '#ffb21a'], ['box', 1.05, 1.02, 0, 0.14, 0.18, 0.14, '#ffb21a']]),
  fence: () => [...[-1.55, -0.52, 0.52, 1.55].map((x) => ['box', x, 0.6, 0, 0.12, 1.2, 0.12, '#6e4e2e']), ...[0.38, 0.72, 1.04].flatMap((y) => [-1.03, 0, 1.03].map((x) => ['box', x, y, 0.08, 1.02, 0.15, 0.045, y > 0.7 ? '#8c673d' : '#7c5a35']))],
  drums: (n) => [['drum', -0.5, 0.45, 0, 0.6, 0.9, 0.6, '#c4551b'], ['drum', 0.2, 0.45, 0.3, 0.6, 0.9, 0.6, n % 2 ? '#1f5d9e' : '#c4551b'], ['drum', 0.1, 0.45, -0.5, 0.6, 0.9, 0.6, '#1f5d9e'], ['box', 0.78, 0.3, 0.05, 0.6, 0.6, 0.6, '#a87a45'], ['box', 0.76, 0.85, 0, 0.5, 0.5, 0.5, '#b98a52']],
};

export class Smashables {
  constructor(world, things) {
    this.track = world.track; this.o = new THREE.Object3D(); this.o.rotation.order = 'YXZ'; this.col = new THREE.Color(); const n = { box: BITS, pic: 0, drum: 0 };
    this.list = things.map((p) => { const c = this.track.at(p.s), at = { x: c.x - c.tz * p.lat, y: c.y, z: c.z + c.tx * p.lat, ry: c.h + Math.PI }, flip = p.lat < 0 ? -1 : 1; // the open side always faces the road
      return { p, ver: p.ver, live: 0, at, bits: BUILD[p.kind](p.look).map(([type, x, y, z, w, h, d, skin, whole]) => ({ type, i: n[type]++, home: [whole ? x : x * flip, y, z], size: [w, h, d], skin })) }; });
    const q = world.q, make = (geo, mat, count) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, count)); m.frustumCulled = false; m.castShadow = q.shadow > 0; m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); world.scene.add(m); return m; };
    const plain = () => light(new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.15 })), tex = sheet(), pics = box(1, 1, 1), rect = new Float32Array(Math.max(1, n.pic) * 4); pics.setAttribute('rect', new THREE.InstancedBufferAttribute(rect, 4));
    const night = world.look.lampPow > 0 || world.look.head > 1;
    this.mesh = { box: make(box(1, 1, 1), plain(), n.box), drum: make(new THREE.CylinderGeometry(0.5, 0.5, 1, 14), plain(), n.drum),
      pic: make(pics, light(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }), { vert: 'attribute vec4 rect; varying vec2 vPic;', vertMain: 'vPic = rect.xy + uv * rect.zw;', frag: 'varying vec2 vPic;', color: 'diffuseColor.rgb = diffuse * texture2D( map, vPic ).rgb;', glow: `totalEmissiveRadiance += diffuseColor.rgb * ${night ? '.55' : '.05'};` }), n.pic) };
    this.mesh.drum.visible = n.drum > 0; this.mesh.pic.visible = n.pic > 0;
    for (const t of ['box', 'drum']) this.mesh[t].setColorAt(0, this.col.set('#fff'));
    for (const l of this.list) { for (const b of l.bits) if (b.type === 'pic') { const [x, y, w, h] = b.skin; rect.set([x / 1024, 1 - (y + h) / 1024, w / 1024, h / 1024], b.i * 4); } else this.mesh[b.type].setColorAt(b.i, this.col.set(b.skin)); this.lay(l); }
    this.spare = Array.from({ length: BITS }, (_, i) => ({ type: 'box', i, size: [1, 1, 1], life: 0, v: null })); this.next = 0; for (const b of this.spare) this.put(b, true);
  }

  put(b, hide) { const o = this.o, k = b.fade ?? 1; if (hide) { o.position.set(0, -500, 0); o.rotation.set(0, 0, 0); } else { o.position.set(b.x, b.y, b.z); o.rotation.set(b.rx, b.ry, b.rz); } o.scale.set(b.size[0] * k, b.size[1] * k, b.size[2] * k); o.updateMatrix(); const m = this.mesh[b.type]; m.setMatrixAt(b.i, o.matrix); m.instanceMatrix.needsUpdate = true; }
  // Stand it up again, whole
  lay(l) { const { at } = l, c = Math.cos(at.ry), s = Math.sin(at.ry); l.live = 0; l.ver = l.p.ver; for (const b of l.bits) { const [x, y, z] = b.home; Object.assign(b, { x: at.x + x * c + z * s, y: at.y + y, z: at.z - x * s + z * c, rx: 0, ry: at.ry, rz: 0, v: null, fade: 1, floor: at.y }); this.put(b); } }

  // A car went through it at `force` metres a second
  smash(p, car) {
    const l = this.list[p.k], v = Math.min(60, Math.abs(car.speed)), r = () => Math.random() - 0.5, cos = Math.cos(car.h), sin = Math.sin(car.h); l.live = STAY; const roof = p.kind === 'station';
    for (const b of l.bits) { const above = roof && b.home[1] > 3, go = v * (above ? 0.12 + Math.random() * 0.2 : 0.45 + Math.random() * 0.5), out = r() * (4 + v * 0.16), spin = above ? 2.5 : 6 + v * 0.16; b.v = [sin * go + cos * out, above ? 0.5 + Math.random() * 2 : 2 + Math.random() * (2 + v * 0.13), cos * go - sin * out, r() * spin, r() * spin, r() * spin]; }
  }
  // Bits of bodywork and trim off a car
  shed(car, x, y, z, n, paint) {
    for (let k = 0; k < n; k++) { const b = this.spare[this.next], r = () => Math.random() - 0.5; this.next = (this.next + 1) % BITS; const trim = Math.random() < 0.45;
      Object.assign(b, { x: x + r() * 0.5, y: y + 0.3 + Math.random() * 0.5, z: z + r() * 0.5, rx: r() * 3, ry: r() * 6, rz: r() * 3, fade: 1, life: 3.5 + Math.random() * 2, floor: y, size: [0.12 + Math.random() * 0.42, 0.025, 0.08 + Math.random() * 0.22], v: [car.vx * 0.6 + r() * 7, 1.5 + Math.random() * 3.5, car.vz * 0.6 + r() * 7, r() * 16, r() * 16, r() * 16] });
      this.mesh.box.setColorAt(b.i, this.col.set(trim ? '#1b1d21' : paint)); this.mesh.box.instanceColor.needsUpdate = true; }
  }

  move(b, dt) {
    const v = b.v; if (!v) return; v[1] -= 13 * dt; b.x += v[0] * dt; b.y += v[1] * dt; b.z += v[2] * dt; b.rx += v[3] * dt; b.ry += v[4] * dt; b.rz += v[5] * dt; const thin = Math.min(...b.size) / 2 + 0.02;
    if (b.y < b.floor + thin) { b.y = b.floor + thin; v[1] = Math.abs(v[1]) * 0.3; for (const i of [0, 2, 3, 4, 5]) v[i] *= 0.6; if (Math.hypot(v[0], v[2]) < 0.7) { const flat = b.size[1] > b.size[2] * 1.5 && b.type !== 'drum'; b.rx = flat ? Math.PI / 2 : b.type === 'drum' ? Math.PI / 2 : 0; b.rz = 0; b.v = null; if (b.type === 'drum') b.y = b.floor + b.size[0] / 2; } }
    this.put(b);
  }
  update(dt) {
    for (const l of this.list) {
      if (l.ver !== l.p.ver) this.lay(l); if (!l.live) continue;
      l.live = Math.max(0, l.live - dt); const f = Math.min(1, l.live / 0.6); for (const b of l.bits) { this.move(b, dt); if (f < 1) { b.fade = f; this.put(b, !f); } }
    }
    for (const b of this.spare) if (b.life > 0) { b.life -= dt; this.move(b, dt); if (b.life < 0.4) { b.fade = Math.max(0, b.life / 0.4); this.put(b, b.life <= 0); } }
  }
}
