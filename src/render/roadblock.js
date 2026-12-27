// The look of a roadblock: burning flares on the road that lead towards the way past, and the crash camera when one is hit.
import * as THREE from 'three';
import { glowTexture } from './util.js';

const N = 14, soft = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };

export class RoadblockView {
  constructor(view) {
    this.view = view; this.B = view.race.police.blocks; this.group = new THREE.Group(); view.scene.add(this.group); this.group.visible = false; this.shown = null;
    const stick = new THREE.CylinderGeometry(0.03, 0.03, 0.34, 6), body = new THREE.MeshBasicMaterial({ color: '#ff5a3c' }); this.trash = [stick, body];
    this.flares = Array.from({ length: N }, () => { const g = new THREE.Group(), m = new THREE.Mesh(stick, body), mat = new THREE.SpriteMaterial({ map: glowTexture(), color: '#ff2a12', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), s = new THREE.Sprite(mat), pool = new THREE.Sprite(mat); m.rotation.z = Math.PI / 2; m.position.y = 0.05; s.position.y = 0.18; s.scale.setScalar(1.7); pool.position.y = 0.1; pool.scale.set(4.6, 0.9, 1); g.add(m, s, pool); this.group.add(g); this.trash.push(mat); return { g, s, mat }; });
  }

  // A slanting line of flares from the shut side to the gap, or an arrowhead when there is a way past on both sides
  lay(now) {
    const T = this.view.race.track; let i = 0; for (const row of now.rows) for (let k = 0; k < N / now.rows.length; k++) {
      const F = this.flares[i++]; if (!F) return; const n = N / now.rows.length - 1, u = k / n, to = row.gap == null ? 0 : Math.sign(row.gap), lat = row.gap == null ? (u * 2 - 1) * 5 : -to * 9 + u * (9 + Math.abs(row.gap) - 3.4) * to, back = row.gap == null ? 22 - Math.abs(u * 2 - 1) * 14 : 30 - u * 22;
      const a = T.at(T.wrap(row.s - back)); F.g.position.set(a.x - a.tz * lat, a.y, a.z + a.tx * lat); F.g.rotation.y = k * 1.7; F.gone = false; F.seed = k * 2.3; }
  }

  update() {
    const now = this.B.now, t = this.view.t, p = this.view.race.player, fx = this.view.fx; if (now !== this.shown) { this.shown = now; this.group.visible = !!now; if (now) this.lay(now); } if (!now) return;
    for (const F of this.flares) { const d = Math.hypot(F.g.position.x - p.x, F.g.position.z - p.z); if (d < 1.4 && !F.gone && p.hop < 0.5) { F.gone = true; fx.sparks(F.g.position.x, F.g.position.y + 0.1, F.g.position.z, p.vx, p.vz, 5); } F.g.visible = !F.gone; F.mat.opacity = 0.7 + 0.3 * Math.sin(t * 23 + F.seed) * Math.sin(t * 13 + F.seed * 3); if (!F.gone && d < 70 && Math.random() < 0.02) fx.smoke(F.g.position.x, F.g.position.y + 0.2, F.g.position.z, 0.4, 0, 0.35); }
  }

  dispose() { this.group.removeFromParent(); for (const x of this.trash) x.dispose(); }
}

// Three ways to see it, by how it was hit. They hang on the crash, not the car, so the car is seen to come through.
//   front: low down past the roadblock, looking back at the car coming through (square on and hard)
//   side:  from beside the road at bumper height (a corner or a glancing blow)
//   above: a crane shot, turning, for the hardest hits, when police cars go over
export const SHOTS = {
  front: { len: 2.3, at: (S, u) => [9.5 - u * 2.5, S.out * (3.6 + u * 1.4), 0.7 + u * 0.35], look: 0.45, fov: 44 },
  side: { len: 1.9, at: (S, u) => [2.5 + u * 4.5, S.out * (6.6 - u * 0.8), 0.95 + u * 0.3], look: 0.6, fov: 48 },
  above: { len: 2.6, at: (S, u) => [5.5 + Math.cos(u * 1.5) * 4, S.out * (4.4 - u * 5), 3.1 + u * 1.5], look: 0.35, fov: 52 },
};
export const shotFor = (e) => (e.force > 32 && e.square > 0.45 ? 'above' : e.square > 0.6 && Math.abs(e.end) < 0.75 ? 'front' : 'side');
// How fast time runs, t seconds in: nearly still at the blow, then easing back
export const ramPace = (t, len) => (t < 0.16 ? 1 - t * 4.9 : t < len * 0.55 ? 0.215 : 0.215 + 0.785 * soft((t - len * 0.55) / (len * 0.45)));
export const ramBlend = (t, len) => soft(t / 0.22) * (1 - soft((t - (len - 0.65)) / 0.65));
