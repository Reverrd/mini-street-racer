// Builds streets of buildings: every one a different size, material and set of lit windows.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { light } from './kit.js';
import { canvasTexture } from './util.js';
import { WALL } from '../game/track.js';

const FONT = '"Anybody Variable", system-ui, sans-serif';

// A block with fronts measured in tiles of 12 m, so windows always keep their real size
function block(w, h, d, y, seed, tile = 12, th = 12) {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.translate(0, y + h / 2, 0);
  const uv = g.attributes.uv, n = g.attributes.normal, p = g.attributes.position, s = new Float32Array(uv.count).fill(seed);
  for (let i = 0; i < uv.count; i++) {
    const up = Math.abs(n.getY(i)) > 0.5;
    if (up) uv.setXY(i, p.getX(i) / 6, p.getZ(i) / 6);
    else { const side = Math.abs(n.getX(i)) > 0.5, along = side ? d : w, bays = Math.max(1, Math.round(along / 3)) * 3; uv.setXY(i, (uv.getX(i) * bays) / tile, (p.getY(i) - y) / th); }
  }
  g.setAttribute('seed', new THREE.BufferAttribute(s, 1));
  return g;
}
const split = (g, roof) => { // separate walls from flat tops so roofs do not get windows
  const n = g.attributes.normal, keep = []; for (let i = 0; i < n.count; i += 3) if ((Math.abs(n.getY(i)) > 0.5) === roof && (!roof || n.getY(i) > 0)) keep.push(i, i + 1, i + 2);
  const o = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) { const arr = new Float32Array(keep.length * a.itemSize); keep.forEach((v, j) => { for (let c = 0; c < a.itemSize; c++) arr[j * a.itemSize + c] = a.array[v * a.itemSize + c]; }); o.setAttribute(k, new THREE.BufferAttribute(arr, a.itemSize)); }
  return o;
};

export function buildCity(world, A, q) {
  const T = world.track, r = world.rand, lots = [], walls = {}, roofs = {}, shops = {}, kit = [], signs = [], CH = 170;
  const free = (x, z, rad, slack = 0) => { if (world.roadInfo(x, z).d < rad * 0.72 + WALL + 3.2 - slack) return false; return lots.every((l) => (l.x - x) ** 2 + (l.z - z) ** 2 > ((l.r + rad) * 0.74) ** 2); };
  const put = (bag, key, x, z, g) => { const k = `${key}|${Math.round(x / CH)}|${Math.round(z / CH)}`; (bag[k] ||= []).push(g); };
  const kinds = ['glass', 'concrete', 'brick', 'render'].filter((k) => A.facade[k]);
  const place = (x, z, ry, w, d, floors, kind, front) => {
    const seed = r() * 100, at = (g) => g.applyMatrix4(new THREE.Matrix4().makeRotationY(ry).setPosition(x, world.groundY(x, z), z)), base = front ? 4.2 : 0;
    lots.push({ x, z, r: Math.hypot(w, d) / 2 });
    if (front) { const s = block(w + 0.5, 4, d + 0.5, 0, seed, 16, 4); put(shops, 'shop', x, z, at(split(s, false))); put(roofs, 'roof', x, z, at(split(s, true))); }
    let y = base, W = w, D = d, left = floors, step = 0;
    while (left > 0) { // towers step back as they rise
      const f = floors > 9 && step < 2 && r() < 0.75 ? Math.ceil(left * (0.45 + r() * 0.3)) : left, g = block(W, f * 3, D, y, seed + step);
      put(walls, kind, x, z, at(split(g, false)));
      const cap = block(W + 0.3, 0.9, D + 0.3, y + f * 3, seed); put(roofs, 'roof', x, z, at(cap));
      y += f * 3 + 0.9; left -= f; step++; W *= 0.72 + r() * 0.16; D *= 0.72 + r() * 0.16;
    }
    const gy = world.groundY(x, z) + y - 0.1; W = Math.min(w, W / 0.75);
    for (let i = 0; i < 2 + r() * 2; i++) { const a = (r() - 0.5) * W * 0.6, b = (r() - 0.5) * D * 0.6; kit.push({ x: x + Math.cos(ry) * a + Math.sin(ry) * b, y: gy, z: z - Math.sin(ry) * a + Math.cos(ry) * b, ry: ry + Math.floor(r() * 4) * 1.571, s: 1.2 + r() * 0.6, k: Math.floor(r() * 4) }); }
    if (floors > 14) world.beacons.push([x, gy + 5, z]);
    if (front && r() < 0.62) signs.push({ x, z, ry, w, d, y: world.groundY(x, z), h: Math.min(floors * 3, 22), n: Math.floor(r() * 12), blade: r() < 0.6, side: r() < 0.5 ? -1 : 1 });
  };
  // A continuous street front on both sides, then taller blocks behind it
  for (const [f, side, from, to] of [[null, -1, 6, T.length], [null, 1, 6, T.length], ...T.forks.map((f) => [f, f.side, f.s0 + 10, f.s1 - 10])]) for (let s = from; s < to;) {
    const w = 12 + Math.floor(r() * 5) * 3, d = 12 + Math.floor(r() * 2) * 3, c = T.route(s + w / 2, !!f), slack = f ? 8 - f.half : 0, off = WALL + 6.2 - slack * 1.6 + d / 2 + (r() < 0.2 ? 3 : 0), x = c.x - c.tz * off * side, z = c.z + c.tx * off * side;
    if (free(x, z, Math.hypot(w, d) / 2, slack * 1.8)) place(x, z, c.h + (side > 0 ? Math.PI / 2 : -Math.PI / 2), w, d, 3 + Math.floor(r() ** 1.8 * 13), kinds[Math.floor(r() * kinds.length)], true);
    s += w + (r() < 0.16 ? 9 : 0.6);
  }
  const wide = Math.round(150 * q.crowd);
  for (let i = 0, t = 0; i < wide && t < wide * 6; t++) {
    const c = T.at(r() * T.length), side = r() < 0.5 ? -1 : 1, off = 38 + r() * 130, x = c.x - c.tz * off * side, z = c.z + c.tx * off * side, w = 18 + Math.floor(r() * 4) * 3, d = 18 + Math.floor(r() * 3) * 3;
    if (!free(x, z, Math.hypot(w, d) / 2)) continue;
    place(x, z, c.h + Math.PI / 2, w, d, 10 + Math.floor(r() ** 1.5 * 30), r() < 0.55 ? 'glass' : 'concrete', false); i++;
  }
  const lit = `{ vec2 cell = floor( vMapUv * CELLS + .001 ); float h = kh( cell + floor( vSeed * 7.3 ) + 11. ), on = step( LITMIN, h ); totalEmissiveRadiance += texture2D( emissiveMap, vEmissiveMapUv ).rgb * on * mix( .5, 2.1, kh( cell * 1.7 + vSeed ) ) * mix( vec3( 1.1, .92, .74 ), vec3( .75, .92, 1.15 ), step( .8, kh( cell + 5.5 ) ) ) * GAIN; }`;
  const face = (set, cells, min, gain, extra = {}) => { const m = new THREE.MeshStandardMaterial({ map: set.color, normalMap: q.normals ? set.normal : null, roughnessMap: set.orm, metalnessMap: set.orm, emissive: '#000', emissiveMap: set.light, envMapIntensity: 1.1, ...extra }); m.roughness = 1; m.metalness = 1; m.emissive.set('#fff'); m.emissiveIntensity = 0;
    return light(m, { vert: 'attribute float seed; varying float vSeed;', vertMain: 'vSeed = seed;', frag: 'varying float vSeed;',
      color: 'diffuseColor.rgb *= mix( vec3( .72, .74, .8 ), vec3( 1.12, 1.02, .92 ), kh( vec2( floor( vSeed ), 3. ) ) );',
      glow: `${lit.replace('CELLS', cells).replace('LITMIN', min).replace('GAIN', gain)} totalEmissiveRadiance += diffuseColor.rgb * uLampCol * .022 * exp( -max( 0., vWorld.y - uSunHazeY ) * .16 );` }); };
  const add = (bag, mat, cast) => { for (const [k, list] of Object.entries(bag)) { const m = new THREE.Mesh(mergeGeometries(list), mat(k.split('|')[0])); m.castShadow = false; m.receiveShadow = false; world.scene.add(m); list.forEach((g) => g.dispose()); } };
  const mats = Object.fromEntries(kinds.map((k) => [k, face(A.facade[k], 'vec2( 4. )', k === 'glass' ? '.52' : '.6', k === 'glass' ? '1.1' : '1.3')]));
  const shop = A.facade.shop && face(A.facade.shop, 'vec2( 4., 1. )', '.12', '1.9');
  const c = A.surface.concrete, roof = light(new THREE.MeshStandardMaterial({ map: c.color, normalMap: q.normals ? c.normal : null, color: '#6a6d76', roughness: 0.9 }));
  add(walls, (k) => mats[k]); if (shop) add(shops, () => shop); add(roofs, () => roof);
  neon(world, signs);
  return kit;
}

const NAMES = [['Noodle bar', '#ff5a3c', '#2a0a06'], ['Hotel Miro', '#ff3f8f', '#1c0412'], ['Night Oil', '#ffb02e', '#241503'], ['24 hours', '#3fe0ff', '#03161c'], ['Kerb Cola', '#ff4040', '#fff4e8'], ['Pharmacy', '#3dff8a', '#04190c'], ['Karaoke', '#c05cff', '#12041e'], ['Late film', '#ffe45c', '#1d1804'], ['Pip', '#ffc21a', '#1a1400'], ['Marlo’s', '#2fe0c0', '#041a16'], ['Laundry', '#6aa8ff', '#050f22'], ['Arcade', '#ff6ad5', '#1f0518']];
function neon(world, signs) {
  const tex = canvasTexture(1024, 1024, (g, w, h) => NAMES.forEach(([t, c, bg], i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 170; g.fillStyle = bg; g.fillRect(x, y, 512, 170); g.strokeStyle = c; g.lineWidth = 7; g.strokeRect(x + 14, y + 14, 484, 142);
    g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = 100; do { g.font = `700 ${s}px ${FONT}`; s -= 4; } while (g.measureText(t).width > 440); g.fillText(t, x + 256, y + 90);
  }), { aniso: 8 });
  const list = [], back = [];
  for (const s of signs) {
    const u0 = (s.n % 2) / 2, v0 = 1 - (Math.floor(s.n / 2) + 1) * (170 / 1024), quad = (w, h) => { const g = new THREE.PlaneGeometry(w, h); const uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, u0 + uv.getX(i) * 0.5, v0 + uv.getY(i) * (170 / 1024)); return g; };
    const M = new THREE.Matrix4().makeRotationY(s.ry).setPosition(s.x, s.y, s.z), add = (g, m) => list.push(g.applyMatrix4(m).applyMatrix4(M));
    if (s.blade) { // vertical sign sticking out over the pavement, read from both directions
      const h = Math.min(9, s.h * 0.6), wd = h / 3.01, x = s.side * (s.w / 2 - 1.2), y = 5 + h / 2 + 1, z = s.d / 2 + 0.6 + wd / 2, m = (f) => new THREE.Matrix4().makeRotationY((f * Math.PI) / 2).multiply(new THREE.Matrix4().makeRotationZ(-Math.PI / 2)).setPosition(x + f * 0.16, y, z);
      add(quad(h, wd), m(1)); add(quad(h, wd), m(-1)); back.push(new THREE.BoxGeometry(0.28, h + 0.2, wd + 0.2).translate(x, y, z).applyMatrix4(M));
    } else { const w = Math.min(s.w * 0.6, 7.5); add(quad(w, w / 3.01), new THREE.Matrix4().makeTranslation(0, 5.4 + w / 6, s.d / 2 + 0.36)); back.push(new THREE.BoxGeometry(w + 0.2, w / 3.01 + 0.2, 0.3).translate(0, 5.4 + w / 6, s.d / 2 + 0.18).applyMatrix4(M)); }
  }
  if (!list.length) return;
  world.scene.add(new THREE.Mesh(mergeGeometries(list), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(2.6, 2.6, 2.6) })));
  world.scene.add(new THREE.Mesh(mergeGeometries(back), light(new THREE.MeshStandardMaterial({ color: '#15171c', roughness: 0.5, metalness: 0.6 }))));
}
