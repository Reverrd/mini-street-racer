// Merged, vertex-coloured scenery pieces. Each returns one geometry, drawn with instancing.
import * as THREE from 'three';
import { part, box, cyl, cone, merge, canvasTexture, rng } from './util.js';

export const props = {
  container: () => {
    const p = [part(box(6, 2.6, 2.5), '#ffffff', 0, 1.3, 0)];
    for (let i = -5; i <= 5; i++) p.push(part(box(0.18, 2.3, 2.62), '#d8d4e4', i * 0.53, 1.3, 0));
    p.push(part(box(6.1, 0.14, 2.64), '#b9b2cc', 0, 2.58, 0), part(box(6.1, 0.14, 2.64), '#b9b2cc', 0, 0.07, 0));
    return merge(p);
  },
  crane: () => {
    const c = '#ff5533', d = '#3b2f5c', p = [];
    for (const x of [-7, 7]) for (const z of [-5, 5]) p.push(part(box(1.1, 26, 1.1), c, x, 13, z));
    for (const z of [-5, 5]) p.push(part(box(15, 1.2, 1), c, 0, 14, z), part(box(15, 1.4, 1.2), c, 0, 26, z));
    p.push(part(box(2.2, 1.6, 46), c, 0, 27.6, 9), part(box(1, 12, 1), c, 0, 33, -4));
    p.push(part(box(0.35, 0.35, 28), d, 0, 34, 10, 0.36, 0, 0), part(box(5, 4, 6), '#f7f3e8', 0, 24, -3));
    p.push(part(box(0.15, 12, 0.15), d, 0, 21, 22), part(box(6, 2.6, 2.5), '#15a88f', 0, 14, 22));
    return merge(p);
  },
  warehouse: () => {
    const p = [part(box(26, 8, 14), '#6d5688', 0, 4, 0), part(cyl(7.4, 7.4, 26, 3), '#8c6a9c', 0, 7.6, 0, 0, Math.PI / 2, Math.PI / 2)];
    for (let i = -2; i <= 2; i++) p.push(part(box(3.4, 4.6, 0.2), i % 2 ? '#ffc86a' : '#4c3a6a', i * 5, 2.3, 7.05), part(box(3.4, 4.6, 0.2), i % 2 ? '#4c3a6a' : '#ffc86a', i * 5, 2.3, -7.05));
    return merge(p);
  },
  boat: () => merge([part(box(5, 2.2, 16), '#4d3a6e', 0, 0.6, 0), part(cone(2.9, 5, 4), '#4d3a6e', 0, 0.6, 10, Math.PI / 2, 0, 0), part(box(4, 3, 5), '#f7f3e8', 0, 3, -4), part(box(4.1, 0.8, 4), '#ffc86a', 0, 3.4, -3.4), part(cyl(0.6, 0.7, 3, 8), '#ff5533', 0, 5.6, -5)]),
  pine: () => merge([part(cyl(0.25, 0.4, 2, 5), '#4a3a3a', 0, 1, 0), part(cone(2.5, 4, 7), '#23594f', 0, 3.6, 0), part(cone(2, 3.4, 7), '#2c6d5e', 0, 5.6, 0, 0, 0.4, 0), part(cone(1.3, 2.9, 7), '#3a8470', 0, 7.5, 0)]),
  rock: () => merge([part(new THREE.DodecahedronGeometry(1.5, 0), '#ffffff', 0, 0.7, 0, 0.4, 0.2, 0), part(new THREE.DodecahedronGeometry(0.9, 0), '#e2dcdc', 1.5, 0.3, 0.6, 1, 0.5, 0)]),
  cactus: () => merge([part(cyl(0.38, 0.45, 4.4, 7), '#3f8f72', 0, 2.2, 0), part(cyl(0.26, 0.26, 1.3, 6), '#3f8f72', 0.85, 2, 0, 0, 0, Math.PI / 2), part(cyl(0.26, 0.28, 1.7, 6), '#4ba382', 1.4, 2.75, 0), part(cyl(0.24, 0.24, 1, 6), '#3f8f72', -0.75, 2.7, 0, 0, 0, Math.PI / 2), part(cyl(0.24, 0.26, 1.3, 6), '#4ba382', -1.15, 3.25, 0)]),
  mesa: () => merge([part(cyl(20, 27, 12, 9), '#b0604f', 0, 6, 0), part(cyl(17, 20, 12, 9), '#c9775a', 0, 18, 0, 0, 0.2, 0), part(cyl(15.5, 16.5, 5, 9), '#e09a72', 0, 26.5, 0, 0, 0.35, 0)]),
  turbine: () => {
    const p = [part(cyl(0.35, 0.8, 30, 8), '#f7f3e8', 0, 15, 0), part(box(1.2, 1.2, 2.6), '#e6dfe2', 0, 30, 0.3)];
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.4; p.push(part(box(0.7, 12, 0.18), '#ffffff', Math.sin(a) * -6.4, 30 + Math.cos(a) * 6.4, 1.7, 0, 0, a)); }
    return merge(p);
  },
  palm: () => {
    const p = [];
    for (let i = 0; i < 5; i++) p.push(part(cyl(0.2, 0.27, 1.7, 6), i % 2 ? '#9a7458' : '#85624c', i * i * 0.07, 0.8 + i * 1.55, 0, 0, 0, -0.05 * i));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, c = i % 2 ? '#3f9a62' : '#56b36c', ox = 1.2;
      p.push(part(box(2.2, 0.08, 0.75), c, ox + Math.cos(a) * 1.1, 8, -Math.sin(a) * 1.1, 0, a, 0));
      const q = part(box(2, 0.07, 0.55), c, 1, 0, 0, 0, 0, -0.65); q.rotateY(a); q.translate(ox + Math.cos(a) * 1.9, 7.7, -Math.sin(a) * 1.9); q.computeVertexNormals();
      p.push(q);
    }
    return merge(p);
  },
  villa: () => merge([part(box(9, 5, 7), '#fff6ea', 0, 2.5, 0), part(box(5, 3.4, 5), '#ffe6d2', 1.5, 6.7, 0), part(box(9.6, 0.4, 7.6), '#ff7a5c', 0, 5.1, 0), part(box(5.5, 0.4, 5.5), '#ff7a5c', 1.5, 8.5, 0), part(box(1.4, 1.6, 7.1), '#3f86a8', -2.8, 3, 0), part(box(1.4, 1.6, 7.1), '#3f86a8', 0.2, 3, 0), part(box(1.4, 1.6, 7.1), '#3f86a8', 3, 3, 0)]),
  lighthouse: () => merge([part(cyl(2.4, 3.4, 8, 10), '#ffffff', 0, 4, 0), part(cyl(2, 2.4, 5, 10), '#ff5533', 0, 10.5, 0), part(cyl(1.7, 2, 5, 10), '#ffffff', 0, 15.5, 0), part(cyl(2.5, 2.5, 0.5, 10), '#33305c', 0, 18.2, 0), part(cyl(1.3, 1.3, 2, 8), '#ffe98a', 0, 19.4, 0), part(cone(1.9, 1.6, 8), '#ff5533', 0, 21.2, 0)]),
  bush: () => merge([part(new THREE.IcosahedronGeometry(1.1, 0), '#ffffff', 0, 0.6, 0), part(new THREE.IcosahedronGeometry(0.8, 0), '#e6e6e6', 1, 0.4, 0.3)]),
  lamp: () => merge([part(cyl(0.09, 0.15, 7.4, 6), '#55527c', 0, 3.7, 0), part(box(0.13, 0.13, 3), '#55527c', 0, 7.4, 1.4)]),
  tyres: () => merge([0, 1, 2].map((i) => part(cyl(0.55, 0.55, 0.36, 10), i % 2 ? '#f7f3e8' : '#26233f', 0, 0.2 + i * 0.38, 0))),
};

// Office tower with lit windows. `floors` picks the height; UVs repeat so windows keep their size.
export function tower(w, floors, d) {
  const h = floors * 3, g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  g.translate(0, h / 2, 0);
  const uv = g.attributes.uv, nor = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    if (Math.abs(nor.getY(i)) > 0.5) uv.setXY(i, 0.001, 0.001);
    else uv.setXY(i, uv.getX(i) * Math.round(w / 12) || 0, (uv.getY(i) * floors) / 16);
  }
  return g;
}

export function windowTextures() {
  const r = rng(7), cells = [];
  for (let i = 0; i < 8 * 16; i++) cells.push(r() < 0.46 ? ['#ffd98a', '#fff0c8', '#8fe4ff', '#ffb0d0'][Math.floor(r() ** 2 * 4)] : null);
  const paint = (bg, off) => (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    cells.forEach((c, i) => { g.fillStyle = c || off; g.fillRect((i % 8) * 16 + 3, Math.floor(i / 8) * 16 + 4, 10, 9); });
    g.fillStyle = bg; g.fillRect(0, h - 3, 3, 3);
  };
  return {
    map: canvasTexture(128, 256, paint('#6a6cb0', '#4c4e90'), { repeat: true, aniso: 4 }),
    emissiveMap: canvasTexture(128, 256, paint('#000', '#07071a'), { repeat: true, aniso: 4 }),
  };
}

const FONT = '"Anybody Variable", system-ui, sans-serif';
export function signTexture(text, bg, fg, sub) {
  return canvasTexture(512, 192, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = 92;
    do { g.font = `900 ${size}px ${FONT}`; size -= 4; } while (g.measureText(text).width > w - 50 && size > 20);
    g.fillText(text, w / 2, sub ? h * 0.42 : h / 2 + 4);
    if (sub) { g.font = `600 30px ${FONT}`; g.fillText(sub, w / 2, h * 0.78); }
  }, { aniso: 4 });
}
