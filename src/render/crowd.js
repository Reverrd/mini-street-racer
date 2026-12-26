// Many copies of one model, drawn in a few calls. Copies near the camera use the detailed version,
// distant ones the light version, and anything behind the camera or beyond the limit is skipped.
import * as THREE from 'three';
import { light } from './kit.js';

export function pieces(model, name) {
  const node = model.getObjectByName(name), out = [];
  if (!node) return null;
  const inv = new THREE.Matrix4().copy(node.matrixWorld).invert().premultiply(new THREE.Matrix4().makeScale(...new THREE.Vector3().setFromMatrixScale(node.matrixWorld).toArray()));
  node.traverse((o) => { if (o.isMesh) out.push({ geo: o.geometry, mat: o.material, m: new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld) }); });
  for (const p of out) { p.geo = p.geo.clone(); p.geo.userData = {}; p.geo.applyMatrix4(p.m); }
  return out;
}

export function dress(mat, { sway = 0, glow = 0, wet = 0, tint } = {}) {
  const m = mat.clone(), leaf = /leaf|leaves|frond|needle|foliage/i.test(mat.name) || mat.alphaTest > 0;
  m.userData = {}; if (tint) m.color.multiply(new THREE.Color(tint));
  if (/^light/i.test(mat.name)) { m.emissive = new THREE.Color('#ffe2b8'); m.emissiveIntensity = glow; }
  if (leaf) { m.alphaTest = m.alphaTest || 0.4; m.side = THREE.DoubleSide; m.envMapIntensity = 0.7; }
  const out = light(m, { vertMain: sway && leaf ? `{ float k = max( 0., position.y - 1. ) * ${sway.toFixed(3)}; vec2 o = vec2( 0. );\n#ifdef USE_INSTANCING\no = instanceMatrix[3].xz;\n#endif\ntransformed.xz += k * vec2( sin( uTime * 1.3 + o.x + position.y * .5 ), cos( uTime * 1.1 + o.y + position.x ) ); }` : '',
    // Light shines through leaves a little, so crowns are not black against the sun
    glow: leaf ? 'totalEmissiveRadiance += diffuseColor.rgb * uSunHaze * .10;' : '' });
  // Leaves are lit as part of a round crown, so the back of a leaf card must not flip to the dark side
  if (leaf) { const before = out.onBeforeCompile; out.onBeforeCompile = (q) => { before(q); q.fragmentShader = q.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); }; }
  return out;
}

// Send only the part of the list that is in use to the graphics chip
export function fresh(a, n) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }

export class Crowd {
  constructor(scene, model, list, q, opts = {}) {
    this.list = list; this.near = (opts.near || 1) * q.near; this.far = (opts.far || 1) * q.far; this.sets = [];
    const sets = [[pieces(model, 'lod0'), true], [pieces(model, 'lod1'), false]];
    if (!sets[1][0]) { sets.length = 1; this.near = this.far; }
    for (const [ps, cast] of sets) {
      if (!ps) continue;
      this.sets.push(ps.map((p) => {
        const im = new THREE.InstancedMesh(p.geo, dress(p.mat, cast ? opts : { ...opts, tint: opts.farTint || opts.tint }), list.length);
        im.castShadow = cast && opts.shadow !== false && q.shadow > 0; im.receiveShadow = cast; im.frustumCulled = false; im.count = 0;
        if (opts.tinted && /paint/i.test(p.mat.name)) im.setColorAt(0, new THREE.Color(1, 1, 1));
        scene.add(im); return im;
      }));
    }
    const o = new THREE.Object3D(), c = new THREE.Color();
    this.m = list.map((p) => { o.position.set(p.x, p.y, p.z); o.rotation.set(p.rx || 0, p.ry || 0, 0, 'YXZ'); o.scale.set(p.sx || p.s || 1, p.sy || p.s || 1, p.s || 1); o.updateMatrix(); return o.matrix.clone(); });
    this.c = list.map((p) => (p.color ? c.set(p.color).clone() : null));
  }

  update(cam, dir) {
    const n = [0, 0], N2 = this.near ** 2, F2 = this.far ** 2;
    this.list.forEach((p, i) => {
      const dx = p.x - cam.x, dz = p.z - cam.z, d = dx * dx + dz * dz;
      if (d > F2 || (d > 1600 && dx * dir.x + dz * dir.z < -30)) return;
      const k = d < N2 || this.sets.length < 2 ? 0 : 1;
      for (const im of this.sets[k]) { im.setMatrixAt(n[k], this.m[i]); if (im.instanceColor && this.c[i]) im.setColorAt(n[k], this.c[i]); }
      n[k]++;
    });
    this.sets.forEach((s, k) => { if (n[k] || s[0].count) for (const im of s) { im.count = n[k]; im.visible = n[k] > 0; fresh(im.instanceMatrix, n[k]); if (im.instanceColor) fresh(im.instanceColor, n[k]); } });
  }
}
