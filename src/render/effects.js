// Pooled particles and skid marks. Everything is preallocated: no garbage while racing.
import * as THREE from 'three';
import { glowTexture } from './util.js';

const MAX = 180, SKIDS = 360;

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.next = 0;
    this.p = Array.from({ length: MAX }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 1, grow: 0, max: 1, r: 1, g: 1, b: 1, a: 1, grav: 0 }));
    const g = (this.geo = new THREE.BufferGeometry());
    for (const [n, k] of [['position', 3], ['tint', 4], ['size', 1]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(MAX * k), k).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { map: { value: glowTexture() }, scale: { value: 600 } },
      vertexShader: 'attribute vec4 tint; attribute float size; varying vec4 c; uniform float scale; void main(){ c = tint; vec4 m = modelViewMatrix * vec4(position,1.); gl_PointSize = size * scale / max(1., -m.z); gl_Position = projectionMatrix * m; }',
      fragmentShader: 'uniform sampler2D map; varying vec4 c; void main(){ float a = texture2D(map, gl_PointCoord).r * c.a; if (a < .01) discard; gl_FragColor = vec4(c.rgb, a);\n#include <colorspace_fragment>\n}',
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false; this.points.renderOrder = 5;
    scene.add(this.points);

    const sg = (this.skidGeo = new THREE.BufferGeometry());
    sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SKIDS * 18), 3).setUsage(THREE.DynamicDrawUsage));
    this.skids = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: '#0c0a20', transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 }));
    this.skids.frustumCulled = false; this.skids.renderOrder = 1;
    scene.add(this.skids);
    this.skidI = 0; this.last = new Map();
  }

  spawn(o) {
    const p = this.p[this.next];
    this.next = (this.next + 1) % MAX;
    Object.assign(p, { grav: 0, grow: 0, a: 1 }, o);
    p.max = p.life;
  }

  smoke(x, y, z, rgb = [0.93, 0.9, 1], a = 0.34) {
    this.spawn({ x: x + (Math.random() - 0.5) * 0.4, y: y + 0.2, z: z + (Math.random() - 0.5) * 0.4, vx: Math.random() - 0.5, vy: 0.8 + Math.random(), vz: Math.random() - 0.5, life: 0.55 + Math.random() * 0.35, size: 1.1, grow: 4.5, r: rgb[0], g: rgb[1], b: rgb[2], a });
  }

  sparks(x, y, z, vx, vz, n) {
    for (let i = 0; i < n; i++) this.spawn({ x, y: y + 0.4, z, vx: vx * 0.5 + (Math.random() - 0.5) * 9, vy: 2 + Math.random() * 5, vz: vz * 0.5 + (Math.random() - 0.5) * 9, grav: 16, life: 0.25 + Math.random() * 0.35, size: 0.32, r: 1, g: 0.65, b: 0.2 });
  }

  flame(x, y, z, vx, vz) {
    this.spawn({ x, y, z, vx: vx * 0.8, vy: 0, vz: vz * 0.8, life: 0.13, size: 0.75, grow: -2, r: 0.35, g: 0.75, b: 1, a: 0.9 });
  }

  // Extend the tyre mark for wheel `key`, or lift it when `on` is false.
  skid(key, on, x, y, z, rx, rz) {
    const prev = this.last.get(key);
    if (!on) { if (prev) this.last.delete(key); return; }
    if (prev && (prev[0] - x) ** 2 + (prev[2] - z) ** 2 < 0.5) return;
    if (prev) {
      const a = this.skidGeo.attributes.position, i = this.skidI * 6, w = 0.15;
      this.skidI = (this.skidI + 1) % SKIDS;
      const [px, py, pz, prx, prz] = prev, e = 0.06;
      const A = [px - prx * w, py + e, pz - prz * w], B = [px + prx * w, py + e, pz + prz * w], C = [x + rx * w, y + e, z + rz * w], D = [x - rx * w, y + e, z - rz * w];
      [A, B, C, A, C, D].forEach((v, k) => a.setXYZ(i + k, ...v));
      a.needsUpdate = true;
    }
    this.last.set(key, [x, y, z, rx, rz]);
  }

  update(dt) {
    const P = this.geo.attributes.position, T = this.geo.attributes.tint, S = this.geo.attributes.size;
    for (let i = 0; i < MAX; i++) {
      const p = this.p[i];
      if (p.life <= 0) { S.array[i] = 0; T.array[i * 4 + 3] = 0; continue; }
      p.life -= dt; p.vy -= p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.size = Math.max(0.05, p.size + p.grow * dt);
      P.setXYZ(i, p.x, p.y, p.z); S.array[i] = p.size;
      T.setXYZW(i, p.r, p.g, p.b, p.a * Math.max(0, p.life / p.max));
    }
    P.needsUpdate = T.needsUpdate = S.needsUpdate = true;
  }
}
