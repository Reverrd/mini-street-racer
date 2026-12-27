// Big things built over and beside the road: tunnels, bridges, overhead signs, small road signs, and the grass at the edge.
// What each place has is listed in src/data/tracks.js under `works`: at and len are metres from the start line.
import * as THREE from 'three';
import { ROAD_HALF, WALL } from '../game/track.js';
import { light } from './kit.js';
import { rng, box, canvasTexture } from './util.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (...a) => new THREE.Vector3(...a), UP = V(0, 1, 0), KEEP = { tunnel: 20, underpass: 27, flyover: 90, railway: 90, cable: 19 };
const mirror = (half) => [...half, ...half.filter(([l]) => l).reverse().map(([l, y]) => [-l, y])];

// Worked out first, so that lamps, trees, houses and people leave room
export function planWorks(world) {
  const T = world.track; T.samples.forEach((p, i) => { p.at = i * T.step; });
  return (T.def.works || []).filter((w) => w.kind !== 'sign').map((w) => { const len = w.len || 16; return { ...w, s0: w.at - (w.len ? 0 : len / 2), s1: w.at + (w.len ? len : len / 2), keep: KEEP[w.kind] }; });
}

export class Structures {
  constructor(world) {
    this.w = world; this.T = world.track; this.q = world.q; this.solid = []; this.sway = [];
    const S = world.A.surface; this.stone = world.mat(S.concrete, { roughness: 0.95, vertexColors: true }, { color: '{ float g = dot( diffuseColor.rgb, vec3( .333 ) ) / max( .001, dot( vColor.rgb, vec3( .333 ) ) ); diffuseColor.rgb = vColor.rgb * mix( .74, 1., clamp( g * 1.5, 0., 1. ) ) * mix( .8, 1.05, kn( vec2( ( vWorld.x + vWorld.z ) * 1.3, vWorld.y * .12 ) ) ); }' }); this.steel = light(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.5 }), { color: 'diffuseColor.rgb *= mix( .6, 1.1, kn( vWorld.xz * 1.3 + vWorld.y * 2. ) );' });
    this.parts = { stone: [], steel: [] };
    for (const z of world.zones) this[z.kind]?.(z);
    for (const w of this.T.def.works || []) if (w.kind === 'sign') this.sign(w);
    for (const k of ['stone', 'steel']) if (this.parts[k].length) { const m = new THREE.Mesh(mergeGeometries(this.parts[k]), this[k]); m.castShadow = this.q.shadow > 0; m.receiveShadow = true; world.scene.add(m); } else this[k].dispose();
    this.plates(); if (!this.q.lite) this.grass();
  }

  // A frame on the road: x to the right, y up, z along it, with a turn if wanted
  frame(s, turn = 0) { const c = this.T.at(this.T.wrap(s)); return new THREE.Matrix4().makeRotationY(c.h + turn).setPosition(c.x, c.y, c.z); }
  // A box in a frame. The frame's own +x is the road's left, so lat is turned round here
  add(kind, M, size, at, color, rot) {
    const g = box(...size), n = g.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3), uv = g.attributes.uv, N = g.attributes.normal; for (let i = 0; i < n; i++) { c.toArray(a, i * 3); const x = Math.abs(N.getX(i)) > 0.5, y = Math.abs(N.getY(i)) > 0.5; uv.setXY(i, (uv.getX(i) * (x ? size[2] : size[0])) / 4, (uv.getY(i) * (y ? size[2] : size[1])) / 4); }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); const L = new THREE.Matrix4(); if (rot) L.makeRotationFromEuler(new THREE.Euler(...rot)); L.setPosition(-at[0], at[1], at[2]); this.parts[kind].push(g.applyMatrix4(L).applyMatrix4(M)); }
  // A straight bar between two points in the world
  bar(kind, a, b, w, h, color) { const d = b.clone().sub(a), l = d.length(); this.add(kind, new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d.normalize()), V(1, 1, 1)), [w, h, l], [0, 0, 0], color); }
  point(M, lat, y, z) { return V(-lat, y, z).applyMatrix4(M); }
  shell(cross, mat, z, o = {}) { const m = new THREE.Mesh(this.w.strip(cross, { u: 'lat', use: (p) => p.at >= z.s0 - 0.5 && p.at < z.s1 - 0.5, ...o }), mat); m.receiveShadow = true; m.castShadow = !!o.cast && this.q.shadow > 0; this.w.scene.add(m); return m; }
  face(z, outer, hole, mat, deep = 1.2) { // the wall round each mouth
    for (const [s, back] of [[z.s0, -1], [z.s1, 0]]) { const sh = new THREE.Shape(outer.map(([x, y]) => new THREE.Vector2(x, y))); sh.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y)))); const g = new THREE.ExtrudeGeometry(sh, { depth: deep, bevelEnabled: false, curveSegments: 1 }), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / 4, u.getY(i) / 4); g.translate(0, 0, back * deep).applyMatrix4(this.frame(s)); const m = new THREE.Mesh(g, mat); m.castShadow = this.q.shadow > 0; m.receiveShadow = true; this.w.scene.add(m); }
  }
  inner(glow) { // tiles up to head height, sooty concrete above, a line of lamps along each side
    return this.w.mat(this.w.A.surface.concrete, { roughness: 0.9, color: '#a9a69e' }, this.w.roadKit({ vert: 'attribute vec2 road; varying vec2 vRoad; attribute float up; varying float vUpH;', vertMain: 'vRoad = road; vUpH = up;', frag: 'varying float vUpH;', color: `{ float h = vUpH, s = vRoad.y; vec2 t = abs( fract( vec2( s, h ) / vec2( .6, .3 ) ) - .5 ); float tile = step( h, 3.05 ), grout = smoothstep( .5, .47, max( t.x, t.y ) ), dirt = kn( vec2( s * .3, h * .9 ) ); vec3 wall = mix( vec3( .62, .60, .54 ), vec3( .34, .33, .30 ), smoothstep( 1.4, .1, h ) * .8 + dirt * .35 ) * mix( .5, 1., grout ); wall = mix( wall, vec3( .62, .22, .05 ), step( 2.72, h ) * step( h, 2.95 ) );
      diffuseColor.rgb = mix( diffuseColor.rgb * mix( .22, .5, dirt ) * mix( .5, 1., smoothstep( .1, .35, abs( fract( s / 9. ) - .5 ) * 9. ) ), wall, tile ); }`,
      surface: 'roughnessFactor = mix( roughnessFactor, .28, step( vUpH, 3.05 ) );', glow: `{ float on = step( ${glow[0].toFixed(2)}, vUpH ) * step( vUpH, ${glow[1].toFixed(2)} ) * step( fract( vRoad.y / 9. ), .42 ) * step( abs( vRoad.x ), 11.8 ); totalEmissiveRadiance += vec3( 3.4, 2.5, 1.45 ) * on; }` })); }
  heights(m, cross) { const n = m.geometry.attributes.position.count, k = cross.length, a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = cross[i % k][1]; m.geometry.setAttribute('up', new THREE.BufferAttribute(a, 1)); return m; }

  tunnel(z) { // through a hillside
    const A = this.w.A.surface, arch = [[11.6, -0.4], [11.7, 2.6], [11.3, 4.4], [10.6, 5.5], [10.2, 5.9], [8.4, 7.2], [5, 8.3], [0, 8.8]], cross = mirror(arch); this.heights(this.shell(cross, this.inner([5.45, 5.95]), z), cross);
    const hill = mirror([[-44, -4], [-33, 5], [-23, 9.4], [-12, 12], [0, 12.8]]), green = this.w.mat(A.forest || A.grass || A.concrete, { roughness: 1, color: '#616b50' }, this.w.roadKit({ color: 'diffuseColor.rgb *= mix( .7, 1.5, kn( vWorld.xz * .11 ) );' })); this.shell(hill, green, z, { cast: true, tile: 5 });
    const glow = this.w.look.lampPow ? 'totalEmissiveRadiance += diffuseColor.rgb * uLampCol * .05;' : '', rock = this.w.mat(A.rock || A.concrete, { roughness: 1, color: '#8b8f96' }, { color: `{ vec2 b = vec2( vWorld.x + vWorld.z, vWorld.y ) / vec2( 1.5, .62 ); b.x += .5 * mod( floor( b.y ), 2. ); vec2 f = abs( fract( b ) - .5 ); diffuseColor.rgb *= mix( .35, 1., smoothstep( .5, .455, max( f.x, f.y ) ) ) * mix( .75, 1.2, kh( floor( b ) ) ); }`, glow });
    this.face(z, [[-24, -2], [24, -2], [24, 7.4], [16, 12.4], [6, 14], [-6, 14], [-16, 12.4], [-24, 7.4]], arch.concat(mirror(arch).slice(arch.length)), rock); const r = rng(z.at), trees = { pine: [], 'pine-b': [], shrub: [] };
    for (let i = 0; i < 90; i++) { const s = z.s0 + 3 + r() * (z.s1 - z.s0 - 6), l = (r() - 0.5) * 50, c = this.T.at(s), a = Math.abs(l), y = a < 12 ? 12.8 - a * 0.07 : a < 23 ? 12 - (a - 12) * 0.236 : 9.4 - (a - 23) * 0.44; trees[r() < 0.4 ? 'shrub' : r() < 0.6 ? 'pine' : 'pine-b'].push({ x: c.x - c.tz * l, y: c.y + y - 0.4, z: c.z + c.tx * l, ry: r() * 6.28, s: 0.5 + r() * 0.5 }); }
    for (const [n, l] of Object.entries(trees)) this.w.crowd(n, l, n === 'shrub' ? { shadow: false } : { sway: 0.003 }); this.board(z.s0 - 1.35, z.name, 9.6);
  }
  underpass(z) { // under a city square
    const side = [[11.75, -0.3], [11.75, 6.1], [11.2, 6.45], [10.1, 6.52], [0, 6.7]], cross = mirror(side); this.heights(this.shell(cross, this.inner([6.15, 6.5]), z, { hard: false }), cross);
    const glow = this.w.look.lampPow ? 'totalEmissiveRadiance += diffuseColor.rgb * uLampCol * .03;' : '', A = this.w.A.surface, conc = this.w.mat(A.concrete, { roughness: 0.95, color: '#7d8189' }, { color: 'diffuseColor.rgb *= mix( .5, 1.1, kn( vec2( vWorld.x + vWorld.z, vWorld.y * .4 ) ) );', glow }); this.shell(mirror([[-19, -1], [-19, 8.1], [0, 8.2]]), conc, z, { hard: true, cast: true }); this.face(z, [[-19, -1], [19, -1], [19, 9.2], [-19, 9.2]], [...side, ...cross.slice(side.length)], conc, 0.9);
    const r = rng(z.at), trees = []; for (let i = 0; i < 16; i++) { const s = z.s0 + 6 + r() * (z.s1 - z.s0 - 12), l = (r() - 0.5) * 32, c = this.T.at(s); trees.push({ x: c.x - c.tz * l, y: c.y + 8.1, z: c.z + c.tx * l, ry: r() * 6, s: 0.55 + r() * 0.3 }); } this.w.crowd('broadleaf', trees, { sway: 0.004 }); this.board(z.s0 - 1.05, z.name, 7.9);
  }
  // Supports stand clear of every road
  legs(M, along, y, size, color, kind = 'stone') { for (const l of along) { const p = this.point(M, l, 0, 0); if (this.w.roadInfo(p.x, p.z).d < WALL + 2.2) continue; const g = this.w.groundY(p.x, p.z), base = this.T.at(this.T.wrap(0)) && g - 1.5, h = p.y + y - base; this.add(kind, M, [size[0], h, size[1]], [l, y - h / 2, 0], color); } }
  flyover(z) { // a motorway crossing overhead
    const M = this.frame(z.at, z.turn || 0.3), L = 170, y = 8.6; this.add('stone', M, [L, 0.5, 13], [0, y, 0], '#b4b0a8'); for (const d of [-4.4, 0, 4.4]) this.add('stone', M, [L, 1.3, 1], [0, y - 0.8, d], '#9b978f'); for (const d of [-6.5, 6.5]) { this.add('stone', M, [L, 0.95, 0.3], [0, y + 0.6, d], '#c6c1b7'); this.add('steel', M, [L, 0.08, 0.08], [0, y + 1.35, d], '#8d939b'); }
    this.legs(M, [-72, -48, -17, 17, 48, 72], y - 1.4, [1.6, 7], '#a9a59c'); for (const l of [-60, -20, 20, 60]) { this.add('steel', M, [0.16, 7, 0.16], [l, y + 4, 6.4], '#767c85'); this.add('steel', M, [0.16, 0.12, 2.4], [l, y + 7.4, 5.3], '#767c85'); } this.hang(M, z.name, y - 0.1, -6.85); if (this.w.look.lampPow) this.w.glows([-60, -20, 20, 60].map((l) => this.point(M, l, y + 7.3, 4.2).toArray()), this.w.look.lamp, 1.6, 0.7);
  }
  railway(z) { // an iron bridge with a goods train on it
    const M = this.frame(z.at, z.turn || -0.25), L = 200, y = 8.4, iron = '#6a3a2c', H = 3.4; this.add('stone', M, [L, 0.4, 6.4], [0, y, 0], '#6e6259'); for (const d of [-3.2, 3.2]) { this.add('steel', M, [L, 0.55, 0.3], [0, y, d], iron); this.add('steel', M, [L, 0.3, 0.26], [0, y + H, d], iron); for (let l = -L / 2; l < L / 2 - 1; l += 5) { this.add('steel', M, [0.2, H, 0.2], [l, y + H / 2, d], iron); this.bar('steel', this.point(M, l, y + (Math.round(l / 5) & 1 ? 0.2 : H), d), this.point(M, l + 5, y + (Math.round(l / 5) & 1 ? H : 0.2), d), 0.16, 0.16, iron); } }
    for (const d of [-0.75, 0.75]) this.add('steel', M, [L, 0.16, 0.1], [0, y + 0.28, d], '#8b8580'); this.legs(M, [-84, -56, -17.5, 17.5, 56, 84], y - 0.3, [2, 5], '#8c6f60'); const c = this.T.at(z.at), h = c.h + (z.turn || -0.25), r = rng(7), cols = ['#a8431f', '#2f4574', '#b8862a', '#44574a', '#8e2320'], cars = [];
    for (let l = -72; l < 40; l += 13.4) { this.add('steel', M, [12.8, 0.35, 2.4], [l + 3.2, y + 0.75, 0], '#2b2d31'); for (const e of [0, 6.4]) { const p = this.point(M, l + e, y + 0.95, 0); cars.push({ x: p.x, y: p.y, z: p.z, ry: h, s: 1, color: cols[Math.floor(r() * cols.length)] }); } } this.w.crowd('container', cars, { tinted: true });
  }
  cable(z) { // a white bridge over the water, hung from two towers
    const mid = (z.s0 + z.s1) / 2, H = 27, white = '#e9e6de', T = this.T, at = (s, l, y) => { const c = T.at(T.wrap(s)); return V(c.x - c.tz * l, c.y + y, c.z + c.tx * l); }, X = WALL + 1.25;
    for (const s of [z.s0 + 26, z.s1 - 26]) { const M = this.frame(s); for (const d of [-1, 1]) { this.add('stone', M, [1.5, H + 9, 2.3], [d * (X + 0.4), H / 2 - 4.5, 0], white); } this.add('stone', M, [X * 2 + 2, 1.6, 1.6], [0, 11, 0], white); this.add('stone', M, [X * 2 + 2, 1.2, 1.4], [0, H - 3, 0], white);
      for (const d of [-1, 1]) for (let k = 1; k <= 6; k++) for (const e of [-1, 1]) this.bar('steel', at(s, d * (X + 0.4), H - 0.6 - k * 0.85), at(s + e * k * (e * (s - mid) > 0 ? 4.1 : ((z.s1 - z.s0) / 2 - 27) / 6), d * (X + 0.2), 0.4), 0.09, 0.09, '#f2f0ea');
      if (this.w.look.head > 1) this.w.glows([-1, 1].map((d) => at(s, d * (X + 0.4), H + 0.6).toArray()), '#ff2a1a', 4, 0.9); }
    for (const sg of [1, -1]) { const side = [[WALL + 0.3, -0.05], [WALL + 2.1, -0.05], [WALL + 2.1, -1.7], [WALL - 1, -2.4]]; this.shell(sg > 0 ? side : side.map(([l, y]) => [-l, y]).reverse(), this.deck ||= this.w.mat(this.w.A.surface.concrete, { color: '#d8d3c8', roughness: 0.9 }, this.w.roadKit()), z, { hard: true }); }
    for (let s = z.s0 + 2; s < z.s1; s += 24) for (const d of [-7, 7]) this.add('stone', this.frame(s), [2.2, 14, 1.8], [d, -9.2, 0], '#c4beb2'); // what it stands on
  }

  // Lettering
  text(lines, bg, w = 512, h = 128, arrows) { return canvasTexture(w, h, (g) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = '#f4f2ea'; g.lineWidth = 5; g.strokeRect(7, 7, w - 14, h - 14); g.fillStyle = '#f4f2ea'; g.textBaseline = 'middle'; const n = lines.length; lines.forEach((t, i) => { const [a, b] = [].concat(t), y = ((i + 0.5) / n) * (h - 24) + 14; g.font = `700 ${Math.min(58, ((h - 30) / n) * 0.72)}px Archivo, Arial, sans-serif`; if (b) { g.textAlign = 'left'; g.fillText(a, 34, y, w - 200); g.textAlign = 'right'; g.fillText(b, w - 34, y); } else { g.textAlign = 'center'; g.fillText(a, w / 2, y, w - 50); } }); arrows?.(g); }, { aniso: 8 }); }
  plate(M, tex, w, h, at, glow) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateY(Math.PI).translate(-at[0], at[1], at[2]).applyMatrix4(M), light(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, emissive: '#fff', emissiveMap: tex, emissiveIntensity: glow ?? (this.w.look.head > 1 ? 0.32 : 0.02) }))); this.w.scene.add(m); }
  board(s, name, y) { if (name) this.plate(this.frame(s), this.text([name], '#173a2c'), 9, 1.5, [0, y, 0]); }
  hang(M, name, y, z) { if (name) this.plate(M, this.text([name], '#1b3f7a'), 9, 1.7, [0, y, z]); }
  sign(w) { // a frame over the road that names what lies ahead
    const M = this.frame(w.at), y = 7.1, X = WALL + 1.3, grey = '#878d95'; for (const d of [-1, 1]) this.add('steel', M, [0.34, y + 2.4, 0.34], [d * X, (y + 1.4) / 2 - 0.5, 0], grey); for (const [h, d] of [[y, -0.35], [y, 0.35], [y + 0.95, 0]]) this.add('steel', M, [X * 2, 0.12, 0.12], [0, h, d], grey); for (let l = -X + 0.6, i = 0; l < X - 0.6; l += 1.2, i++) this.bar('steel', this.point(M, l, i & 1 ? y : y + 0.95, i & 1 ? -0.35 : 0), this.point(M, l + 1.2, i & 1 ? y + 0.95 : y, i & 1 ? 0 : -0.35), 0.07, 0.07, grey);
    this.plate(M, this.text(w.left, w.color || '#14532f', 512, 200), 7.4, 2.9, [-4.6, y + 0.6, -0.62]); if (w.right) this.plate(M, this.text(w.right, w.color2 || '#1b3f7a', 512, 200), 7.4, 2.9, [4.6, y + 0.6, -0.62]); for (const l of [-4.6, 4.6]) if (l < 0 || w.right) this.add('steel', M, [7.5, 3, 0.08], [l, y + 0.6, -0.55], '#5d636b');
  }
  // Speed limits, warnings of bends, and marker posts
  plates() {
    const T = this.T, tex = canvasTexture(512, 256, (g) => {
      g.fillStyle = '#777'; g.fillRect(0, 0, 512, 256); const tri = (x, d) => { g.fillStyle = '#f4f2ea'; g.fillRect(x, 0, 256, 256); g.beginPath(); g.moveTo(x + 128, 14); g.lineTo(x + 246, 226); g.lineTo(x + 10, 226); g.closePath(); g.fillStyle = '#c4201b'; g.fill(); g.beginPath(); g.moveTo(x + 128, 58); g.lineTo(x + 208, 204); g.lineTo(x + 48, 204); g.closePath(); g.fillStyle = '#f7f5ee'; g.fill(); g.strokeStyle = '#17181b'; g.lineWidth = 15; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x + 128, 194); g.lineTo(x + 128, 150); g.lineTo(x + 128 + d * 26, 112); g.stroke(); }; tri(0, 1);
      g.fillStyle = '#c4201b'; g.fillRect(256, 0, 256, 256); g.fillStyle = '#f7f5ee'; g.beginPath(); g.arc(384, 128, 92, 0, 7); g.fill(); g.fillStyle = '#17181b'; g.font = '800 112px Archivo, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(this.w.kind === 'desert' ? '110' : this.w.kind === 'city' ? '50' : '80', 384, 136, 150);
    }, { aniso: 8 }), faces = [], M = new THREE.Matrix4(); let last = -99;
    const put = (s, side, kind, flip) => { const off = WALL + 1.1; if (!this.w.room(s, side, off, null) || !this.w.clear(s, off)) return; const c = T.at(T.wrap(s)); M.copy(this.frame(s)).setPosition(c.x - c.tz * off * side, c.y, c.z + c.tx * off * side); const round = kind === 1, g = round ? new THREE.CircleGeometry(0.44, 24) : new THREE.BufferGeometry(); if (!round) { g.setAttribute('position', new THREE.Float32BufferAttribute([-0.55, -0.42, 0, 0.55, -0.42, 0, 0, 0.56, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0.04, 0.115, 0.96, 0.115, 0.5, 0.945], 2)); g.setIndex([0, 1, 2]); }
      const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, (flip ? 1 - u.getX(i) : u.getX(i)) / 2 + (round ? 0.5 : 0)); faces.push(g.rotateY(Math.PI).translate(0, 2.45, -0.06).applyMatrix4(M)); this.add('steel2', M, [0.07, 2.9, 0.07], [0, 1.3, 0], '#8d939b'); };
    this.parts.steel2 = []; for (let s = 40; s < T.length - 30; s += 6) { const k = T.at(T.wrap(s + 62)).curv; if (Math.abs(k) > 0.011 && s - last > 130) { put(s, -Math.sign(k) || 1, 0, k < 0); last = s; } } for (let s = 95, i = 0; s < T.length - 60; s += 290, i++) put(s, i & 1 ? -1 : 1, 1);
    const post = (list, mat) => { if (list.length) { const m = new THREE.Mesh(mergeGeometries(list), mat); this.w.scene.add(m); } }; post(faces, light(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, emissive: '#fff', emissiveMap: tex, emissiveIntensity: this.w.look.head > 1 ? 0.12 : 0, side: THREE.DoubleSide }))); post(this.parts.steel2, light(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.5 })));
  }

  // Tufts of grass beyond the barrier, in short stretches so only the nearest are drawn
  grass() {
    const look = { pass: ['#5d6b3c', '#8a8a55', 1.0], coast: ['#8ea04c', '#c2b569', 0.95], desert: ['#a98a56', '#c9a56c', 0.6] }[this.w.kind]; this.fields = []; if (!look) return; const T = this.T, r = rng(911), each = Math.round(this.q.crowd > 0.9 ? 420 : 260), len = 90, o = new THREE.Object3D(), col = new THREE.Color(), a = new THREE.Color(look[0]), b = new THREE.Color(look[1]);
    const tex = canvasTexture(128, 128, (g) => { for (let i = 0; i < 46; i++) { const x = 14 + r() * 100, h = 50 + r() * 74, l = (r() - 0.5) * 46, w = 2.4 + r() * 3; g.fillStyle = `rgb(${170 + r() * 85},${170 + r() * 85},${150 + r() * 80})`; g.beginPath(); g.moveTo(x - w, 128); g.quadraticCurveTo(x + l * 0.2, 128 - h * 0.6, x + l, 128 - h); g.quadraticCurveTo(x + l * 0.4 + w, 128 - h * 0.5, x + w, 128); g.fill(); } }), tuft = mergeGeometries([0, 1.05, 2.1].map((t) => new THREE.PlaneGeometry(1.15, 0.75, 1, 2).translate(0, 0.33, 0).rotateY(t))), N = tuft.attributes.normal; for (let i = 0; i < N.count; i++) N.setXYZ(i, 0, 1, 0);
    const mat = light(new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.8 }), { vertMain: '{ float k = max( 0., position.y ); vec2 o = instanceMatrix[3].xz; transformed.xz += k * k * .28 * vec2( sin( uTime * 1.9 + o.x * .35 ), cos( uTime * 1.5 + o.y * .4 ) ); }', color: 'diffuseColor.rgb *= mix( .45, 1.15, vMapUv.y );', normal: 'normal = normalize( ( viewMatrix * vec4( 0., 1., 0., 0. ) ).xyz );' });
    for (let s0 = 0; s0 < T.length; s0 += len) { const im = new THREE.InstancedMesh(tuft, mat, each); let n = 0; for (let i = 0; i < each; i++) { const s = T.wrap(s0 + r() * len), side = r() < 0.5 ? -1 : 1, off = WALL + 1.1 + r() ** 1.6 * 9; if (!this.w.room(s, side, off + 0.5, null) || !this.w.clear(s, off, true)) continue; const c = T.at(s), x = c.x - c.tz * off * side, z = c.z + c.tx * off * side, y = Math.max(this.w.groundY(x, z), c.y + (off < WALL + 2 ? -0.18 : -0.3 - ((off - WALL - 2) / 5.4) * 2.7)); if (this.w.kind === 'coast' && y < 0) continue; o.position.set(x, y - 0.04, z); o.rotation.y = r() * 6.28; const k = look[2] * (0.6 + r() * 0.8); o.scale.set(k, k * (0.7 + r() * 0.7), k); o.updateMatrix(); im.setMatrixAt(n, o.matrix); im.setColorAt(n++, col.copy(a).lerp(b, r())); }
      if (!n) continue; im.count = n; im.computeBoundingSphere(); im.receiveShadow = false; this.w.scene.add(im); this.fields.push(im); }
  }
  update(P) { for (const f of this.fields || []) f.visible = f.boundingSphere.center.distanceTo(P) < 135; }
}
