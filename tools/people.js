// Turns the Microsoft Rocketbox people (MIT licence) into the small files the game loads:
//   public/assets/models/people/people.bin     shapes at three levels of detail, plus their recorded movement
//   public/assets/models/people/<name>.bin     the same person in more detail, for the story scenes, with <name>-head/-body/-extra/-skin.webp
//   public/assets/models/people/acting.bin     how those people move in the scenes: a recorded performance for each mood
//   public/assets/models/people/people.webp    everyone's skin and clothes in one picture (and people-low.webp)
//   public/assets/images/people/<name>.webp    portraits for the story
// How to run: python3 tools/people_server.py FOLDER, then npm run dev -- --port 5199, then open /tools/people.html?go (everything) or ?cast (only the story people)
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { TGALoader } from 'three/addons/loaders/TGALoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MeshoptSimplifier as MS } from 'three/addons/libs/meshopt_simplifier.module.js';

const SRC = 'http://localhost:5195/', say = (...a) => { document.getElementById('log').textContent += a.join(' ') + '\n'; };
// [file, texture prefix, rig]
export const WHO = [['Male_Adult_04', 'm006', 0], ['Male_Adult_10', 'm024', 0], ['Male_Adult_17', 'm022', 0], ['Police_Male_03', 'm172', 0], ['Female_Adult_01', 'f001', 1], ['Female_Adult_03', 'f003', 1], ['Female_Adult_04', 'f004', 1], ['Female_Adult_09', 'f009', 1], ['Male_Adult_20', 'm027', 0], ['Female_Adult_13', 'f019', 1]];
const CROWD = 8; // the first eight stand by the road; all of them can act in the story
// [name, file, height of its rig's hips, seconds in the loop, pictures a second]
const CLIPS = [['idle', 'f_idle_neutral_09', 92.33, 4, 10], ['cheer', 'm_cheer_03', 89.52, 3.4, 15], ['clap', 'm_claphands_01', 89.52, 2.6, 15], ['wave', 'f_wave_01', 92.33, 3.4, 15], ['run', 'f_run_neutral', 92.33, 0, 30],
  ['talk', 'm_gestic_talk_neutral_01', 89.52, 7, 15], ['talk2', 'f_gestic_talk_neutral_01', 92.33, 7, 15], ['listen', 'f_gestic_listen_neutral_01', 92.33, 5, 10], ['walk', 'm_walk_neutral', 89.52, 0, 30], ['walk2', 'f_walk_neutral', 92.33, 0, 30]];
const side = ['Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Thigh', 'Calf', 'Foot', 'Toe0'], BONES = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...side.map((b) => 'L_' + b), ...side.map((b) => 'R_' + b), 'MJaw', 'LEyeBlinkTop', 'REyeBlinkTop'].map((b) => 'Bip01_' + b);
const LODS = [2400, 750, 240], CELL = [512, 1024], AREA = { body: [0, 0, 512, 512], head: [0, 512, 352, 512], extra: [352, 512, 160, 512] };
const fbx = new FBXLoader(), tga = new TGALoader(), pics = new Map();

async function pic(name) {
  if (!pics.has(name)) pics.set(name, tga.loadAsync(SRC + name + '_color.tga').then((t) => {
    const { data, width: w, height: h } = t.image, c = new OffscreenCanvas(w, h), d = new ImageData(w, h), flip = t.flipY; // canvas rows run from the top
    for (let y = 0; y < h; y++) d.data.set(data.subarray((flip ? y : h - 1 - y) * w * 4, ((flip ? y : h - 1 - y) + 1) * w * 4), y * w * 4);
    c.getContext('2d').putImageData(d, 0, 0); return { c, d };
  }));
  return pics.get(name);
}
const kindOf = (n) => (/pistol/i.test(n) ? null : /body/i.test(n) ? 'body' : /head/i.test(n) ? 'head' : 'extra');
const extraName = (id) => (id === 'm172' ? 'm172_equipment' : id === 'm022' || id === 'm027' ? null : id + '_opacity');

async function person([file, id]) {
  const g = await fbx.loadAsync(SRC + file + '.fbx'); g.updateMatrixWorld(true); let mesh; g.traverse((o) => { if (o.isSkinnedMesh) mesh = o; });
  return { g, mesh, id, file };
}

// Everything within a bone we do not keep (fingers, face) moves with the nearest one we do
function owner(bone) { for (let b = bone; b; b = b.parent) { const i = BONES.indexOf(b.name); if (i >= 0) return i; } return 0; }

function shape(p, { sizes = LODS, extras = [260, 90, 0], area = AREA, unit = 512, infl = 2 } = {}) {
  const { mesh } = p, G = mesh.geometry, A = G.attributes, mats = [].concat(mesh.material), own = mesh.skeleton.bones.map(owner), nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  const seen = new Map(), V = { pos: [], nor: [], uv: [], bone: [], w: [] }, tris = { solid: [], extra: [] }, v = new THREE.Vector3();
  for (const gr of G.groups) {
    const kind = kindOf(mats[gr.materialIndex].name); if (!kind) continue; const [ax, ay, aw, ah] = area[kind], list = kind === 'extra' && p.id !== 'm172' ? tris.extra : tris.solid;
    for (let i = gr.start; i < gr.start + gr.count; i++) {
      v.fromBufferAttribute(A.position, i).applyMatrix4(mesh.matrixWorld).multiplyScalar(0.01); const pos = v.toArray(); v.fromBufferAttribute(A.normal, i).applyMatrix3(nm).normalize(); const nor = v.toArray();
      const u = ax + 1 + Math.min(1, Math.max(0, A.uv.getX(i))) * (aw - 2), t = ay + 1 + (1 - Math.min(1, Math.max(0, A.uv.getY(i)))) * (ah - 2), key = [...pos.map((x) => Math.round(x * 5e3)), Math.round(u * 4), Math.round(t * 4), kind].join();
      let k = seen.get(key);
      if (k === undefined) {
        k = V.pos.length / 3; seen.set(key, k); V.pos.push(...pos); V.nor.push(0, 0, 0); V.uv.push(u, t);
        const sum = {}; for (let c = 0; c < 4; c++) { const w = A.skinWeight.getComponent(i, c); if (w) { const b = own[A.skinIndex.getComponent(i, c)]; sum[b] = (sum[b] || 0) + w; } }
        const top = Object.entries(sum).sort((a, b) => b[1] - a[1]), few = Array.from({ length: infl }, (_, i) => top[i] || [top[0][0], 0]), all = few.reduce((x, y) => x + y[1], 0); for (const [b, w] of few) { V.bone.push(+b); V.w.push(w / all); }
      }
      V.nor[k * 3] += nor[0]; V.nor[k * 3 + 1] += nor[1]; V.nor[k * 3 + 2] += nor[2]; list.push(k);
    }
  }
  for (let i = 0; i < V.nor.length; i += 3) { const l = Math.hypot(V.nor[i], V.nor[i + 1], V.nor[i + 2]) || 1; V.nor[i] /= l; V.nor[i + 1] /= l; V.nor[i + 2] /= l; }
  const P = new Float32Array(V.pos), at = new Float32Array(P.length / 3 * 5); for (let i = 0; i < P.length / 3; i++) at.set([V.uv[i * 2] / unit, V.uv[i * 2 + 1] / unit, V.nor[i * 3], V.nor[i * 3 + 1], V.nor[i * 3 + 2]], i * 5);
  const cut = (list, n) => { if (list.length / 3 <= n) return [...list]; const r = MS.simplifyWithAttributes(new Uint32Array(list), P, 3, at, 5, [0.6, 0.6, 0.12, 0.12, 0.12], null, Math.floor(n) * 3, 1, []); return [...r[0]]; };
  const lods = sizes.map((n, k) => { const ex = extras[k] ? cut(tris.extra, extras[k]) : []; p.solid = cut(tris.solid, n - ex.length / 3); return [...p.solid, ...ex]; });
  const used = new Map(), out = { pos: [], nor: [], uv: [], bone: [], w: [], lods: [] }; // keep only the points something uses
  out.lods = lods.map((l) => l.map((i) => { if (!used.has(i)) { used.set(i, used.size); out.pos.push(...V.pos.slice(i * 3, i * 3 + 3)); out.nor.push(...V.nor.slice(i * 3, i * 3 + 3)); out.uv.push(...V.uv.slice(i * 2, i * 2 + 2)); out.bone.push(...V.bone.slice(i * infl, i * infl + infl)); out.w.push(...V.w.slice(i * infl, i * infl + infl)); } return used.get(i); }));
  return out;
}

// Poses a rig from a recording, leaving out the distance it travels
function poser(rigs, clip, a) {
  const mix = new THREE.AnimationMixer(a), act = mix.clipAction(a.animations[0]); act.play(); const dur = a.animations[0].duration, root = a.getObjectByName('Bip01'), at = (t) => { mix.setTime(Math.min(dur - 1e-4, t)); return root.position; };
  const p0 = at(0).clone(), p1 = at(dur).clone();
  return { dur, set(rig, t) {
    const pos = at(t).clone(), k = t / dur; pos.x -= p0.x + (p1.x - p0.x) * k; pos.z -= p0.z + (p1.z - p0.z) * k; const rr = rigs[rig];
    a.traverse((o) => { const b = o.isBone && rr.bones[o.name]; if (b) b.quaternion.copy(o.quaternion); });
    const s = rr.hip / clip[2]; rr.bones.Bip01.position.set(pos.x * s, pos.y * s, pos.z * s); rr.g.updateMatrixWorld(true);
  } };
}
function rigOf(p) { const bones = {}; p.g.traverse((o) => { if (o.isBone) bones[o.name] = o; }); p.g.updateMatrixWorld(true); return { g: p.g, bones, hip: bones.Bip01.position.y, inv: BONES.map((b) => bones[b].matrixWorld.clone().invert()) }; }

async function moves(rigs) {
  const rows = [], info = {}, m = new THREE.Matrix4(), t = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  for (const c of CLIPS) {
    const P = poser(rigs, c, await fbx.loadAsync(SRC + c[1] + '.max.fbx')), fps = c[4], read = (time) => rigs.map((_, r) => { P.set(r, time); return BONES.flatMap((b, i) => { m.multiplyMatrices(rigs[r].bones[b].matrixWorld, rigs[r].inv[i]).decompose(t, q, s); return [q.x, q.y, q.z, q.w, t.x / 100, t.y / 100, t.z / 100]; }); });
    const all = []; for (let k = 0; k / fps < P.dur; k++) all.push(read(k / fps));
    let n = c[3] ? Math.round(c[3] * fps) : all.length - 1, from = 0;
    const far = (a, b) => a[0].reduce((x, v, i) => (i % 7 < 4 ? x + (v - Math.sign(dot4(a[0], b[0], i)) * b[0][i]) ** 2 : x), 0);
    if (c[3]) { let best = 1e9; for (let len = n - Math.round(fps * 0.6); len <= n + Math.round(fps * 0.8); len++) for (let i = Math.round(fps * 0.3); i + len < all.length; i++) { const d = far(all[i], all[i + len]) + far(all[i + 1], all[Math.min(all.length - 1, i + len + 1)]); if (d < best) { best = d; from = i; n = len; } } say(c[0], 'loop', from, n, 'gap', best.toFixed(3)); }
    const start = rows.length, mixIn = c[3] ? Math.round(fps * 0.4) : 0;
    for (let k = 0; k <= n; k++) { // the last pictures ease into the first, so the loop has no jump
      const a = all[from + k] || all[from], w = k > n - mixIn ? (k - n + mixIn) / mixIn : k === n ? 1 : 0, b = all[Math.max(0, from + k - n)] || all[0];
      rows.push(a.map((A, r) => A.map((v, i) => { if (!w) return v; const B = b[r], sg = i % 7 < 4 ? Math.sign(dot4(A, B, i)) || 1 : 1; return v + (B[i] * sg - v) * w; })));
    }
    info[c[0]] = [start, n, fps];
  }
  return { rows, info };
}
const dot4 = (A, B, i) => { const o = i - (i % 7); return A[o] * B[o] + A[o + 1] * B[o + 1] + A[o + 2] * B[o + 2] + A[o + 3] * B[o + 3]; };

async function atlas() {
  const c = new OffscreenCanvas(2048, 2048), x = c.getContext('2d', { willReadFrequently: true });
  for (const [i, [, id]] of WHO.slice(0, CROWD).entries()) {
    const ox = (i % 4) * CELL[0], oy = (i >> 2) * CELL[1], head = await pic(id + '_head'), body = await pic(id + '_body'), ex = extraName(id) && (await pic(extraName(id)));
    const small = (P, [ax, ay, w, h]) => { const s = new OffscreenCanvas(w, h), y = s.getContext('2d', { willReadFrequently: true }); y.imageSmoothingQuality = 'high'; y.drawImage(P.c, 0, 0, w, h); return y.getImageData(0, 0, w, h); };
    const H = small(head, AREA.head), B = small(body, AREA.body), E = ex && small(ex, AREA.extra);
    // The skin's colour is the middle of the face; anything on the body unlike it is clothing, which the game may recolour
    let R = 0, Gg = 0, Bb = 0; for (let y = 200; y < 300; y++) for (let k = 130; k < 220; k++) { const j = (y * 352 + k) * 4; R += H.data[j]; Gg += H.data[j + 1]; Bb += H.data[j + 2]; }
    const S = R + Gg + Bb, sr = R / S, sg = Gg / S, sl = S / 9000 / 3; let cloth = 0;
    for (let j = 0; j < B.data.length; j += 4) { const a = B.data[j], b = B.data[j + 1], d = B.data[j + 2], t = a + b + d + 1, off = Math.hypot(a / t - sr, b / t - sg) * 9 + Math.max(0, Math.abs(t / 3 - sl) / 90 - 0.45), k = Math.min(1, Math.max(0, (off - 0.35) * 5)); B.data[j + 3] = 255 - 70 * k; cloth += k; }
    for (let j = 3; j < H.data.length; j += 4) H.data[j] = 255; if (E) for (let j = 3; j < E.data.length; j += 4) E.data[j] = id === 'm172' ? 255 : Math.max(20, E.data[j]);
    x.putImageData(B, ox + AREA.body[0], oy + AREA.body[1]); x.putImageData(H, ox + AREA.head[0], oy + AREA.head[1]); if (E) x.putImageData(E, ox + AREA.extra[0], oy + AREA.extra[1]); say(id, 'clothing', ((100 * cloth) / 262144).toFixed(0) + '%');
  }
  return c;
}
const webp = (c, q) => c.convertToBlob({ type: 'image/webp', quality: q });
const save = async (path, data) => { const r = await fetch(SRC + path, { method: 'POST', body: data }); say(r.ok ? 'saved' : 'FAILED', path, ((data.size || data.byteLength) / 1024).toFixed(0) + ' KB'); };

export async function make() {
  await MS.ready; const people = []; for (const w of WHO) people.push(await person(w));
  const rigs = [rigOf(people[0]), rigOf(people[4])], crowd = people.slice(0, CROWD), shapes = crowd.map((p) => shape(p)), { rows, info } = await moves(rigs), head = { bones: BONES.length, frames: rows.length, clips: info, people: [], rest: rigs.map((r) => BONES.map((b) => new THREE.Vector3().setFromMatrixPosition(r.inv[BONES.indexOf(b)].clone().invert()).multiplyScalar(0.01).toArray().map((v) => +v.toFixed(4)))) }; let nv = 0, ni = 0;
  shapes.forEach((s, i) => { const lods = s.lods.map((l) => { const o = [ni, l.length]; ni += l.length; return o; }); head.people.push({ rig: WHO[i][2], cell: i, v: [nv, s.pos.length / 3], lods }); nv += s.pos.length / 3; say(WHO[i][0], s.pos.length / 3, 'points', s.lods.map((l) => l.length / 3).join('/'), 'triangles'); }); head.points = nv; head.index = ni;
  const all = (k) => shapes.flatMap((s) => s[k]), i16 = (a, k) => new Int16Array(a.map((v) => Math.round(Math.max(-1, Math.min(1, v / k)) * 32767))), uv = shapes.flatMap((s, i) => s.uv.map((v, j) => (j % 2 ? ((i >> 2) * CELL[1] + v) / 2048 : ((i % 4) * CELL[0] + v) / 2048)));
  const parts = [new Uint16Array(shapes.flatMap((s) => s.lods.flat())), i16(all('pos'), 2.5), new Uint16Array(uv.map((v) => Math.round(v * 65535))), i16(rows.flatMap((r) => r.flat()), 2.5), new Int8Array(all('nor').map((v) => Math.round(v * 127))), new Uint8Array(all('bone')), new Uint8Array(all('w').filter((_, i) => i % 2 === 0).map((v) => Math.round(v * 255)))];
  let j = JSON.stringify(head); while ((j.length + 4) % 4) j += ' '; const txt = new TextEncoder().encode(j); const blob = new Blob([new Uint32Array([txt.length]), txt, ...parts]); await save('models/people/people.bin', blob);
  for (const [i, p] of people.entries()) if (WHO[i][1] !== 'f001') await pictures(p);
  await cast();
  const a = await atlas(); await save('models/people/people.webp', await webp(a, 0.82)); const lo = new OffscreenCanvas(1024, 1024), y = lo.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(a, 0, 0, 1024, 1024); await save('models/people/people-low.webp', await webp(lo, 0.8));
}

// A story person's own skin, clothes and hair
async function pictures(p) {
  for (const k of ['body', 'head', 'extra']) { const name = k === 'extra' ? extraName(p.id) : p.id + '_' + k; if (!name) continue; const size = k === 'extra' ? 512 : 768, c = new OffscreenCanvas(size, size), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage((await pic(name)).c, 0, 0, size, size); await save(`models/people/${p.id}-${k}.webp`, await webp(c, 0.8)); }
}

// Studio pictures from the full models. look: [person, backdrop, turn of the head, name]
export async function portraits(list, keep = false) {
  const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.setSize(768, 768, false); R.toneMapping = THREE.ACESFilmicToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
  const env = new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(), 0.04).texture, clip = CLIPS[0], idle = await fbx.loadAsync(SRC + clip[1] + '.max.fbx');
  for (const [who, back, turn, name] of list) {
    const w = WHO.find((x) => x[0] === who), p = await person(w), rig = rigOf(p), S = new THREE.Scene(); poser([rig], clip, idle).set(0, 1.2);
    const mats = []; for (const m of [].concat(p.mesh.material)) { const k = kindOf(m.name); if (!k) { mats.push(new THREE.MeshBasicMaterial({ visible: false })); continue; } const nm = k === 'extra' ? extraName(p.id) : p.id + '_' + k, P = await pic(nm), t = new THREE.CanvasTexture(P.c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const hair = k === 'extra' && p.id !== 'm172';
      mats.push(new THREE.MeshPhysicalMaterial({ map: t, roughness: k === 'head' ? 0.52 : 0.8, sheen: k === 'body' ? 0.3 : 0, sheenRoughness: 0.6, transparent: hair, alphaTest: hair ? 0.12 : 0, side: hair ? THREE.DoubleSide : THREE.FrontSide, bumpMap: hair ? null : t, bumpScale: k === 'head' ? 1.1 : 2 })); }
    p.mesh.material = mats; p.mesh.castShadow = p.mesh.receiveShadow = true; p.mesh.frustumCulled = false; S.add(p.g); S.environment = env; S.environmentIntensity = 0.32;
    const col = new THREE.Color(back), bg = new OffscreenCanvas(64, 64), b = bg.getContext('2d'), gr = b.createRadialGradient(40, 24, 4, 32, 32, 48); gr.addColorStop(0, '#' + col.clone().multiplyScalar(0.55).getHexString()); gr.addColorStop(1, '#0c0f16'); b.fillStyle = gr; b.fillRect(0, 0, 64, 64); const bt = new THREE.CanvasTexture(bg); bt.colorSpace = THREE.SRGBColorSpace; S.background = bt;
    const headAt = new THREE.Vector3().setFromMatrixPosition(rig.bones.Bip01_Head.matrixWorld), lamp = (c, i, x, y, z, sh) => { const l = new THREE.SpotLight(c, i, 0, 0.5, 0.9, 0); l.position.set(headAt.x + x, headAt.y + y, headAt.z + z); l.target.position.copy(headAt); if (sh) { l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.camera.near = 40; l.shadow.camera.far = 400; l.shadow.bias = -0.0006; l.shadow.normalBias = 0.4; l.shadow.radius = 4; } S.add(l, l.target); };
    lamp('#ffe3c4', 3.1, -90, 70, 150, true); lamp(back, 5, 120, 50, -110); lamp('#9fc4ff', 2.4, -120, 60, -120); p.g.rotation.y = turn;
    const cam = new THREE.PerspectiveCamera(20, 1, 1, 2000); cam.position.set(headAt.x, headAt.y + 8, headAt.z + 165); cam.lookAt(headAt.x, headAt.y + 1, headAt.z); R.render(S, cam);
    const c = new OffscreenCanvas(384, 384), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(R.domElement, 0, 0, 384, 384); const blob = await webp(c, 0.84); if (keep) await save(`images/people/${name}.webp`, blob);
    const im = new Image(); im.src = URL.createObjectURL(blob); im.width = 220; im.title = who; document.getElementById('out').append(im);
  }
  R.dispose();
}

// ---- The story people ----
// Their faces come from <name>_facial.fbx, which holds the same person making each expression. A shape here is a mix of those.
const pair = (n) => [[n + 'Left', 1], [n + 'Right', 1]];
const SHAPES = { browDown: pair('BrowDown'), browIn: [['BrowInnerUp', 1]], browL: [['BrowOuterUpLeft', 1]], browR: [['BrowOuterUpRight', 1]], smileL: [['MouthSmileLeft', 1]], smileR: [['MouthSmileRight', 1]], frown: pair('MouthFrown'), stretch: pair('MouthStretch'), press: pair('MouthPress'), sneer: pair('NoseSneer'),
  squint: pair('EyeSquint'), wide: pair('EyeWide'), cheek: pair('CheekSquint'), upper: pair('MouthUpperUp'), lower: pair('MouthLowerDown'), jaw: [['JawOpen', 1]], blink: pair('EyeBlink'), lookL: [['EyeLookOutLeft', 1], ['EyeLookInRight', 1]], lookR: [['EyeLookInLeft', 1], ['EyeLookOutRight', 1]], lookU: pair('EyeLookUp'), lookD: pair('EyeLookDown'),
  aa: [['VI_10_aa', 1]], ee: [['VI_11_E', 1]], oh: [['VI_13_O', 1]], oo: [['VI_14_U', 1]], pp: [['VI_01_PP', 1]], ff: [['VI_02_FF', 1]], ss: [['VI_07_SS', 1]] };
const FINGERS = ['L', 'R'].flatMap((s) => [0, 1, 2, 3, 4].flatMap((f) => [`Bip01_${s}_Finger${f}`, `Bip01_${s}_Finger${f}1`])), CAST_BONES = [...BONES.slice(0, 22), ...FINGERS];
// mood: [recording, seconds in the loop (0: once through)]. Each is recorded twice, by a man and by a woman, in <m or f>_<recording>.max.fbx
const ACTS = { idle: ['idle_neutral_09', 5], talk: ['gestic_talk_neutral_01', 6], talk2: ['gestic_talk_neutral_03', 6], angry: ['gestic_talk_angry_01', 6], angry2: ['gestic_talk_angry_02', 6], sad: ['gestic_talk_sad_01', 6], nervous: ['gestic_talk_nervous_01', 6], excited: ['gestic_talk_excited_01', 6], relaxed: ['gestic_talk_relaxed_01', 6], assured: ['gestic_talk_self?assured_01', 6],
  listen: ['gestic_listen_neutral_01', 5], hearAngry: ['gestic_listen_angry_01', 5], hearSad: ['gestic_listen_sad_01', 5], hearNervous: ['gestic_listen_nervous_01', 5], hearExcited: ['gestic_listen_excited_01', 5], nod: ['gestic_listen_accept_01', 0], refuse: ['gestic_listen_deny_01', 0], laugh: ['gestic_laugh_low', 5], shrug: ['gestic_shrug_01', 0], think: ['gestic_thoughtful_01', 0],
  phone: ['cell_phone_talk_01', 6], phoneHear: ['cell_phone_listen_01', 5], walk: ['walk_neutral', -1], wave: ['wave_01', 3.4], cheer: ['cheer_03', 3.4] };

async function performances(rigs) {
  const FPS = 12, rows = [], info = {}, m = new THREE.Matrix4(), t = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), nb = CAST_BONES.length;
  for (const [name, [file, secs]] of Object.entries(ACTS)) { info[name] = []; for (const r of [0, 1]) {
    const sex = 'mf'[r]; let a = null; for (const f of [file, file.replace('?', '-'), file.replace('?', '_')].flatMap((f) => [`${sex}_${f}`, `${'fm'[r]}_${f}`])) { if (f.includes('?')) continue; a = await fbx.loadAsync(SRC + f + '.max.fbx').catch(() => null); if (a) break; } if (!a) { say('MISSING', name, sex); continue; }
    const hip = a.getObjectByName('Bip01').position.y || rigs[r].hip, P = poser(rigs, [0, 0, hip], a), fps = secs < 0 ? 30 : FPS, all = [];
    for (let k = 0; k / fps < P.dur && all.length < 400; k++) { P.set(r, k / fps); all.push(CAST_BONES.flatMap((b, i) => { m.multiplyMatrices(rigs[r].bones[b].matrixWorld, rigs[r].inv[i]).decompose(t, q, s); return [q.x, q.y, q.z, q.w, t.x / 100, t.y / 100, t.z / 100]; })); }
    let n = secs > 0 ? Math.min(all.length - 12, Math.round(secs * fps)) : all.length - 1, from = 0; const gap = (a, b) => a.reduce((x, v, i) => (i % 7 < 4 ? x + (v - (Math.sign(dot4(a, b, i)) || 1) * b[i]) ** 2 : x), 0);
    if (secs > 0) { let best = 1e9; const want = n; for (let len = Math.max(12, want - 12); len <= want + 14; len++) for (let i = 2; i + len < all.length - 1; i++) { const d = gap(all[i], all[i + len]) + gap(all[i + 1], all[i + len + 1]); if (d < best) { best = d; from = i; n = len; } } say(name, sex, n, 'gap', best.toFixed(3)); } else say(name, sex, n, 'once');
    const start = rows.length, mixIn = secs > 0 ? 6 : 0; for (let k = 0; k <= n; k++) { const A = all[from + k] || all[from], w = k > n - mixIn ? (k - n + mixIn) / mixIn : secs < 0 && k === n ? 1 : 0, B = all[Math.max(0, from + k - n)] || all[0]; rows.push(w ? A.map((v, i) => v + (B[i] * (i % 7 < 4 ? Math.sign(dot4(A, B, i)) || 1 : 1) - v) * w) : A); } info[name][r] = [start, n, fps, secs ? 1 : 0];
  } }
  const head = { bones: nb, frames: rows.length, clips: info, rest: rigs.map((r) => r.inv.map((v) => new THREE.Vector3().setFromMatrixPosition(v.clone().invert()).multiplyScalar(0.01).toArray().map((x) => +x.toFixed(4)))) };
  const out = new Int16Array(rows.length * nb * 7); rows.forEach((r, k) => { for (let i = 0; i < r.length; i++) out[k * nb * 7 + i] = Math.round(Math.max(-1, Math.min(1, r[i] / 2.5)) * 32767); });
  let j = JSON.stringify(head); while ((j.length + 4) % 4) j += ' '; const txt = new TextEncoder().encode(j); await save('models/people/acting.bin', new Blob([new Uint32Array([txt.length]), txt, out]));
}

async function castMember([file, id], rig) {
  const g = await fbx.loadAsync(SRC + file + '_facial.fbx'); g.updateMatrixWorld(true); let mesh; g.traverse((o) => { if (o.isSkinnedMesh) mesh = o; });
  const G = mesh.geometry, A = G.attributes, mats = [].concat(mesh.material), names = mesh.skeleton.bones.map((b) => b.name), own = mesh.skeleton.bones.map((b) => { for (; b; b = b.parent) { const i = CAST_BONES.indexOf(b.name); if (i >= 0) return i; } return 0; }), nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld), rot = new THREE.Matrix3().setFromMatrix4(mesh.matrixWorld);
  const D = mesh.morphTargetDictionary, T = Object.entries(SHAPES).map(([n, mix]) => mix.map(([k, w]) => { const e = Object.entries(D).find(([x]) => x.endsWith('_' + k) || x.endsWith(k)); if (!e) say(id, 'has no', k); return [G.morphAttributes.position[e[1]], w]; }));
  const seen = new Map(), V = { pos: [], nor: [], uv: [], bone: [], w: [], eye: [], from: [] }, by = [[], [], []], kinds = ['body', 'head', 'extra'], v = new THREE.Vector3(), eyeBone = names.map((n) => /[LR]Eye$/.test(n));
  for (const gr of G.groups) {
    const kind = kindOf(mats[gr.materialIndex].name); if (!kind) continue; const part = kinds.indexOf(kind);
    for (let i = gr.start; i < gr.start + gr.count; i++) {
      v.fromBufferAttribute(A.position, i).applyMatrix4(mesh.matrixWorld).multiplyScalar(0.01); const pos = v.toArray(), u = A.uv.getX(i), t = 1 - A.uv.getY(i), key = [...pos.map((x) => Math.round(x * 2e4)), Math.round(u * 4096), Math.round(t * 4096), part].join(); let k = seen.get(key); v.fromBufferAttribute(A.normal, i).applyMatrix3(nm).normalize();
      if (k === undefined) { k = V.eye.length; seen.set(key, k); V.pos.push(...pos); V.nor.push(0, 0, 0); V.uv.push(u, t); V.from.push(i); const sum = {}; let e = 0; for (let c = 0; c < 4; c++) { const w = A.skinWeight.getComponent(i, c), b = A.skinIndex.getComponent(i, c); if (w) { sum[own[b]] = (sum[own[b]] || 0) + w; if (eyeBone[b]) e += w; } } V.eye.push(e > 0.9 ? 1 : 0); const top = Object.entries(sum).sort((a, b) => b[1] - a[1]), all = top.reduce((x, y) => x + y[1], 0); for (let c = 0; c < 4; c++) { V.bone.push(+(top[c]?.[0] ?? 0)); V.w.push(top[c] ? Math.round((top[c][1] / all) * 255) : 0); } }
      V.nor[k * 3] += v.x; V.nor[k * 3 + 1] += v.y; V.nor[k * 3 + 2] += v.z; by[part].push(k);
    }
  }
  const n = V.eye.length; for (let i = 0; i < n * 3; i += 3) { const l = Math.hypot(V.nor[i], V.nor[i + 1], V.nor[i + 2]) || 1; for (let c = 0; c < 3; c++) V.nor[i + c] /= l; }
  // Only the points some expression moves are stored for each shape
  const move = T.map((mix) => { const d = new Float32Array(n * 3); for (let k = 0; k < n; k++) { v.set(0, 0, 0); for (const [a, w] of mix) { v.x += a.getX(V.from[k]) * w; v.y += a.getY(V.from[k]) * w; v.z += a.getZ(V.from[k]) * w; } v.applyMatrix3(rot).multiplyScalar(0.01); d.set(v.toArray(), k * 3); } return d; }), moved = []; for (let k = 0; k < n; k++) if (move.some((d) => Math.hypot(d[k * 3], d[k * 3 + 1], d[k * 3 + 2]) > 1.5e-4)) moved.push(k);
  const size = move.map((d) => { let x = 1e-6; for (const k of moved) x = Math.max(x, Math.abs(d[k * 3]), Math.abs(d[k * 3 + 1]), Math.abs(d[k * 3 + 2])); return +x.toFixed(6); }), deltas = new Int8Array(moved.length * 3 * T.length); move.forEach((d, s) => moved.forEach((k, i) => { for (let c = 0; c < 3; c++) deltas[(s * moved.length + i) * 3 + c] = Math.round((d[k * 3 + c] / size[s]) * 127); }));
  const head = { rig, n, parts: by.map((l, k) => [kinds[k], l.length]), shapes: Object.keys(SHAPES), size, moved: moved.length };
  let j = JSON.stringify(head); while ((j.length + 4) % 4) j += ' '; const txt = new TextEncoder().encode(j);
  await save(`models/people/${id}.bin`, new Blob([new Uint32Array([txt.length]), txt, new Uint16Array(by.flat()), new Int16Array(V.pos.map((x) => Math.round((x / 2.5) * 32767))), new Uint16Array(V.uv.map((x) => Math.round(Math.min(1, Math.max(0, x)) * 65535))), new Uint16Array(moved), new Int8Array(V.nor.map((x) => Math.round(x * 127))), new Uint8Array(V.bone), new Uint8Array(V.w), new Uint8Array(V.eye), deltas]));
  say(id, by.map((l) => l.length / 3).join('/'), 'triangles', n, 'points', moved.length, 'move;', V.eye.reduce((a, b) => a + b, 0), 'in the eyes; biggest', size.map((x, i) => Object.keys(SHAPES)[i] + ' ' + (x * 1000).toFixed(1)).join(' '));
  try { const t = await tga.loadAsync(SRC + id + '_head_normal.tga'), { data, width: w, height: h } = t.image, c = new OffscreenCanvas(w, h), d = new ImageData(w, h); for (let y = 0; y < h; y++) d.data.set(data.subarray((t.flipY ? y : h - 1 - y) * w * 4, ((t.flipY ? y : h - 1 - y) + 1) * w * 4), y * w * 4); c.getContext('2d').putImageData(d, 0, 0); const o = new OffscreenCanvas(1024, 1024), x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, 1024, 1024); await save(`models/people/${id}-skin.webp`, await webp(o, 0.82)); } catch (e) { say(id, 'has no skin detail', e.message || ''); }
  return g;
}
export async function cast(only) {
  const list = WHO.filter((w) => w[1] !== 'f001' && (!only || only.includes(w[1]))), rigs = []; for (const w of list) { const g = await castMember(w, w[2]); rigs[w[2]] ||= g; }
  if (!only) { const mk = (g) => { const bones = {}; g.traverse((o) => { if (o.isBone) bones[o.name] = o; }); return { g, bones, hip: bones.Bip01.position.y, inv: CAST_BONES.map((b) => { if (!bones[b]) throw new Error('no bone ' + b); return bones[b].matrixWorld.clone().invert(); }) }; }; await performances(rigs.map(mk)); } say('done');
}
window.tool = { make, cast, portraits, WHO }; if (/go|cast/.test(location.search)) (location.search.includes('go') ? make() : cast()).catch((e) => say('ERROR', e.stack));
