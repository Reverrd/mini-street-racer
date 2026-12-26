// Browser helper for checking races by eye and by number. In the dev game's console:
//   const d = await import('/tests/drive.js'); await d.race('city', 'yokai', 10); d.cost()
const M = () => window.__msr;
export const errors = (window.__errors ||= []);
if (!window.__driving) {
  window.__driving = true;
  const was = console.error; console.error = (...a) => { errors.push(a.map((x) => x?.stack || String(x)).join(' ').slice(0, 900)); was(...a); };
  Object.defineProperty(document, 'hidden', { get: () => false, configurable: true });
}
// Stop the game's own clock, so only go() moves time and a screenshot catches the exact moment
export function freeze() { window.requestAnimationFrame = () => 0; }
export function go(sec) {
  document.querySelector('#overlay')?.remove();
  const n = Math.round(sec * 40); for (let i = 0; i < n && M().race; i++) M().tick(0.025, 16, i > n - 4); // only the last few frames are drawn
  const p = M().race?.player; return { state: M().race?.state, screen: M().screen, kmh: p && Math.round(p.speed * 3.6), place: p?.place, lap: p?.lap, errors: errors.length };
}
export async function race(track, car = 'pip', sec = 6, laps = 2) {
  Object.assign(M().save.quick, { track, car, laps }); M().bot = 1;
  const t = performance.now(); await M().startRace(M().quickSetup());
  return { loadMs: Math.round(performance.now() - t), ...go(sec) };
}
// Average time to draw one finished frame, GPU included
export function cost(n = 40) {
  const r = M().renderer, gl = r.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  sync(); let t = performance.now(); for (let i = 0; i < n; i++) M().tick(0.001); const cpu = (performance.now() - t) / n; sync(); const all = (performance.now() - t) / n;
  r.info.autoReset = false; r.info.reset(); M().tick(0.001); const i = { ...r.info.render }; r.info.autoReset = true;
  return { ms: +all.toFixed(1), cpuMs: +cpu.toFixed(1), calls: i.calls, triangles: i.triangles, size: [r.domElement.width, r.domElement.height], level: M().level, geometries: r.info.memory.geometries, textures: r.info.memory.textures };
}
// A still of the player's car on the track, without the race display. Used for images/backgrounds.
export function photo({ back = 7.4, side = 3.2, up = 1.15, look = 14, lookUp = 2.4, fov = 46 } = {}) {
  const v = M().view, p = v.race.player, c = v.camera, s = Math.sin(p.h), o = Math.cos(p.h);
  c.position.set(p.x - s * back - o * side, p.y + up - p.grade * back, p.z - o * back + s * side); c.up.set(0, 1, 0);
  c.lookAt(p.x + s * look, p.y + lookUp + p.grade * look, p.z + o * look); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld();
  const near = v.models.filter((m, i) => v.race.cars[i] !== p && Math.hypot(v.race.cars[i].x - p.x, v.race.cars[i].z - p.z) < 26).map((m) => m.group || m.root); for (const g of near) g.visible = false; // nobody parked in front of the camera
  v.world.last = null; v.world.update(0, c, { x: 0, z: 0 }); M().post.cut(); M().post.render(M().renderer, v.scene, c, { wet: v.look.wet > 0.3 ? 1 : 0, blur: 0 });
  for (const g of near) g.visible = true;
  return new Promise((done) => M().renderer.domElement.toBlob(done, 'image/webp', 0.82));
}
// Drive to `ahead` metres past the start of fork k, on the closed road if `closed`
export function toFork(k = 0, ahead = 45, closed = false) {
  const R = M().race, p = R.player, f = R.track.forks[k]; let r;
  for (let n = 0; n < 900; n++) { const g = R.track.wrap(f.s0 + ahead - p.s); if (g < 6 || g > R.track.length - 40) break; if (closed && f.blocked && R.track.wrap(f.s0 - p.s) < 160) p.take[k] = f.blocked === 'side'; r = go(g > 200 ? 1 : 0.075); }
  return { ...r, blocked: f.blocked, side: p.side, smashed: f.smashed };
}
// Put a rival beside the player and swing into it, then advance `sec` of real time (slow motion included)
export function tip(sec = 0.6) {
  const R = M().race, p = R.player, c = R.cars.find((x) => !x.isPlayer && !x.flip), r = R.track.route(p.s, p.side), L = p.lat - p.mid, d = L > 0 ? -1 : 1, m = R.track.at(p.s);
  R.time = Math.max(R.time, 6); c.ghost = 0; c.take = [...p.take]; Object.assign(c, { side: p.side, mid: p.mid, s: p.s, progress: p.progress, lat: p.lat + d * 2.1, speed: p.speed, x: m.x - m.tz * (p.lat + d * 2.1), z: m.z + m.tx * (p.lat + d * 2.1), h: r.h });
  p.vx += -r.tz * 10 * d; p.vz += r.tx * 10 * d; return { name: c.name, ...go(sec), roll: +c.roll.toFixed(2), flip: !!c.flip };
}
// Put the player on the road at distance s, `lat` metres right of the middle, already moving
export function put(s, lat = 0, v = 45) {
  const R = M().race, p = R.player, r = R.track.at(s); Object.assign(p, { x: r.x - r.tz * lat, z: r.z + r.tx * lat, h: r.h, vx: r.tx * v, vz: r.tz * v, speed: v, idx: null, s: R.track.wrap(s), lat, hop: 0, airT: 0, tilt: 0, side: false, mid: 0 }); p.progress = s + (p.lap - 1) * R.track.length; M().view.camH = r.h; M().view.cut = true;
}
