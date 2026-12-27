// Loads pictures and models once, shares them, and carries on with a plain stand-in when a file is missing.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SURFACE, FACADE, PROP, NEEDS, SKY, VEHICLE, CIVILIAN } from '../data/visualAssets.js';

const base = `${import.meta.env.BASE_URL}assets/`, texLoader = new THREE.TextureLoader(), gltf = new GLTFLoader();
const texs = new Map(), models = new Map(), warned = new Set();
const warn = (p) => { if (!warned.has(p)) { warned.add(p); console.warn(`Missing or unreadable file: public/assets/${p}. Using a plain stand-in.`); } };

function solid(r, g, b, srgb) {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.userData.shared = true; t.needsUpdate = true; return t;
}
const PLAIN = { color: [128, 124, 120, true], normal: [128, 128, 255], orm: [255, 200, 0], light: [0, 0, 0, true] };

export function texture(path, { srgb = false, repeat = true, aniso = 4, kind = 'color', flip = true } = {}) {
  if (!texs.has(path)) texs.set(path, new Promise((done) => texLoader.load(base + path, (t) => {
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.flipY = flip; t.userData.shared = true; done(t);
  }, undefined, () => { warn(path); done(solid(...PLAIN[kind])); })));
  return texs.get(path).then((t) => { if (t.anisotropy !== aniso) { t.anisotropy = aniso; t.needsUpdate = !!t.image; } return t; });
}

async function set(path, aniso, extra = [], lite = false) {
  const kinds = lite ? ['color', ...extra] : ['color', 'normal', 'orm', ...extra]; // Low graphics never uses the other two
  return Object.fromEntries(await Promise.all(kinds.map(async (k) => [k, await texture(`${path}-${k}.webp`, { srgb: k === 'color' || k === 'light', aniso, kind: k })])));
}

export function model(path) {
  if (!models.has(path)) models.set(path, new Promise((done) => gltf.load(base + path, (g) => {
    g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => {
      if (o.geometry) { // files may store compact whole numbers; the game moves and merges shapes, which needs real ones
        const A = o.geometry.attributes, wide = new Map();
        for (const k of Object.keys(A)) if (!(A[k].array instanceof Float32Array) || A[k].isInterleavedBufferAttribute) {
          const a = A[k], n = a.itemSize, f = new Float32Array(a.count * n); if (!wide.has(a)) { for (let i = 0; i < a.count; i++) for (let c = 0; c < n; c++) f[i * n + c] = a.getComponent(i, c); wide.set(a, new THREE.BufferAttribute(f, n)); }
          o.geometry.setAttribute(k, wide.get(a));
        }
        o.geometry.userData.shared = true;
      }
      for (const m of [].concat(o.material || [])) m.userData.shared = true; });
    done(g.scene);
  }, undefined, () => { warn(path); done(null); })));
  return models.get(path);
}

// A plain data file, or null if it cannot be read
const files = new Map();
export const binary = (path) => { if (!files.has(path)) files.set(path, fetch(base + path).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject())).catch(() => { warn(path); files.delete(path); return null; })); return files.get(path); };

// Forget pictures and models the next place does not use, so a long session does not fill the device's memory
export function release(kind) {
  const need = NEEDS[kind], keep = new Set([SKY[kind], `${SURFACE.concrete}-color.webp`, `${SURFACE.concrete}-normal.webp`, `${SURFACE.concrete}-orm.webp`]);
  for (const [list, from] of [[need.surface, SURFACE], [need.facade, FACADE]]) for (const n of list) for (const k of ['color', 'normal', 'orm', 'light']) keep.add(`${from[n]}-${k}.webp`);
  for (const [path, p] of texs) if (path.startsWith('textures/') && !keep.has(path)) { texs.delete(path); p.then((t) => t.dispose()); }
  const props = new Set(need.prop.map((n) => PROP[n]));
  for (const [path, p] of models) if (!path.startsWith('models/vehicles/') && !path.startsWith('models/traffic/') && !props.has(path)) { models.delete(path); p.then((g) => g?.traverse((o) => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) { for (const v of Object.values(m)) if (v?.isTexture) v.dispose(); m.dispose(); } })); }
}

export const vehicle = async (id) => (await model(VEHICLE(id))) || (id === 'pip' ? null : model(VEHICLE('pip')));

export const civilian = (id) => model(CIVILIAN(id));

export async function trackAssets(kind, q, onStep = () => {}) {
  const need = NEEDS[kind], out = { surface: {}, facade: {}, prop: {} }, jobs = [];
  jobs.push(texture(SKY[kind], { srgb: true, aniso: 1 }).then((t) => { t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; out.sky = t; }));
  for (const n of need.surface) jobs.push(set(SURFACE[n], q.aniso, [], q.lite).then((s) => { out.surface[n] = s; }));
  for (const n of need.facade) jobs.push(set(FACADE[n], q.aniso, ['light'], q.lite).then((s) => { out.facade[n] = s; }));
  for (const n of need.prop) jobs.push(model(PROP[n]).then((m) => { out.prop[n] = m; }));
  let n = 0; for (const j of jobs) j.then(() => onStep(++n / jobs.length));
  await Promise.all(jobs);
  return out;
}
