// The jumps themselves: painted steel wedges that follow the bend of the road, lit along their edges.
import * as THREE from 'three';
import { light } from './kit.js';
import { canvasTexture } from './util.js';
import { RAMP, rampHeight } from '../game/ramps.js';

export function buildRamps(world, ramps) {
  if (!ramps.length) return;
  const T = world.track, N = 8, H = RAMP.half, top = { p: [], uv: [] }, side = { p: [], uv: [] }, lamps = [];
  const quad = (o, a, b, c, d, u) => { for (const [v, t] of [[a, 0], [b, 1], [c, 2], [b, 1], [d, 3], [c, 2]]) { o.p.push(...v); o.uv.push(...u[t]); } };
  for (const r of ramps) {
    const at = (i, l, y) => { const t = i / N, c = T.at(r.s0 + t * RAMP.len), k = r.lat + l; return [c.x - c.tz * k, c.y + y * rampHeight(t) + (y ? 0.03 : -0.1), c.z + c.tx * k]; };
    for (let i = 0; i < N; i++) {
      const v0 = i / N, v1 = (i + 1) / N; quad(top, at(i, -H, 1), at(i, H, 1), at(i + 1, -H, 1), at(i + 1, H, 1), [[0, v0], [1, v0], [0, v1], [1, v1]]);
      for (const s of [-1, 1]) { const a = at(i, s * H, 0), b = at(i + 1, s * H, 0), c = at(i, s * H, 1), d = at(i + 1, s * H, 1), u = [[v0 * 4, 0], [v1 * 4, 0], [v0 * 4, 1], [v1 * 4, 1]]; s > 0 ? quad(side, a, b, c, d, u) : quad(side, b, a, d, c, [u[1], u[0], u[3], u[2]]); }
      if (i % 2) for (const s of [-1, 1]) { const p = at(i + 1, s * H, 1); p[1] += 0.12; lamps.push(p); }
    }
    quad(side, at(N, H, 0), at(N, -H, 0), at(N, H, 1), at(N, -H, 1), [[0, 0], [2, 0], [0, 1], [2, 1]]);
  }
  const arrows = canvasTexture(256, 512, (g, w, h) => {
    g.fillStyle = '#2b2f37'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffb81c'; g.fillRect(0, 0, 18, h); g.fillRect(w - 18, 0, 18, h); g.fillRect(0, 0, w, 22);
    for (let y = 70; y < h; y += 118) { g.beginPath(); g.moveTo(40, y + 74); g.lineTo(w / 2, y); g.lineTo(w - 40, y + 74); g.lineTo(w - 40, y + 112); g.lineTo(w / 2, y + 38); g.lineTo(40, y + 112); g.fill(); }
  }, { aniso: 8 });
  const stripes = canvasTexture(128, 64, (g) => { g.fillStyle = '#ffb81c'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#17191f'; for (let x = -64; x < 128; x += 64) { g.beginPath(); g.moveTo(x, 64); g.lineTo(x + 32, 64); g.lineTo(x + 96, 0); g.lineTo(x + 64, 0); g.fill(); } }, { repeat: true });
  for (const [o, map, glow] of [[top, arrows, 0.5], [side, stripes, 0.22]]) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, light(new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: new THREE.Color(glow, glow, glow), roughness: 0.6, metalness: 0.2, side: THREE.DoubleSide }))); m.castShadow = world.q.shadow > 0; m.receiveShadow = true; world.scene.add(m);
  }
  world.glows(lamps, '#ffb040', 1.3, 0.9);
}
