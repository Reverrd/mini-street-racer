// Runs the real service worker (src/sw.js) against a pretend browser cache: what an update downloads,
// what it keeps, and what happens when a download fails.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert';

const src = readFileSync(new URL('../src/sw.js', import.meta.url), 'utf8'), store = new Map(), abs = (r) => new URL(r.url || r, 'https://game.test/').href;
const cacheOf = (fetched, broken) => class {
  constructor() { this.m = new Map(); }
  async match(r) { return this.m.get(abs(r))?.clone(); }
  async put(r, v) { this.m.set(abs(r), v.clone()); }
  async addAll(rs) { const got = rs.map((r) => { fetched.push(r.url.replace('https://game.test/', './')); if (r.url.includes(broken)) throw new TypeError('offline'); return [r.url, new Response('new ' + r.url)]; }); for (const [u, v] of got) this.m.set(u, v); }
};
async function install(version, files, broken = '\0') {
  const fetched = [], on = {}, C = cacheOf(fetched, broken);
  for (const c of store.values()) Object.setPrototypeOf(c, C.prototype);
  const caches = { keys: async () => [...store.keys()], delete: async (k) => store.delete(k), open: async (k) => { if (!store.has(k)) store.set(k, new C()); return store.get(k); } };
  const self = { addEventListener: (k, f) => { on[k] = f; }, skipWaiting: async () => {}, clients: { claim: async () => {} }, registration: { scope: 'https://game.test/' } };
  class Request { constructor(u) { this.url = abs(u); } }
  vm.runInNewContext(src.replace('__VERSION__', version).replace('__FILES__', JSON.stringify(files)), { self, caches, Request, Response, URL, Set, Promise, Object, JSON });
  const run = (k) => { let p; on[k]({ waitUntil: (x) => { p = x; } }); return p; };
  let ok = true; try { await run('install'); } catch { ok = false; }
  if (ok) await run('activate');
  return { ok, fetched };
}
store.set('another-game-1', new (cacheOf([], '\0'))());
store.set('mini-street-racer-old', new (cacheOf([], '\0'))()); // a copy from before fingerprints existed
const v1 = { './': 'a', './car.glb': 'b', './song.mp3': 'c' };
let r = await install('1', v1); assert(r.ok); assert.equal(r.fetched.length, 3, 'the first install downloads everything');
assert(!store.has('mini-street-racer-old'), 'the old copy is cleared'); assert(store.has('another-game-1'), "another game's copy is left alone");
r = await install('2', { ...v1, './song.mp3': 'd', './': 'e' }); assert(r.ok); assert.deepEqual(r.fetched.sort(), ['./', './song.mp3'], 'an update downloads only what changed');
const c = store.get('mini-street-racer-2'); for (const f of Object.keys(v1)) assert(await c.match(f), f + ' is saved');
assert.equal([...store.keys()].filter((k) => k.startsWith('mini')).length, 1);
r = await install('3', { ...v1, './car.glb': 'z' }, 'car.glb'); assert(!r.ok); assert(await store.get('mini-street-racer-2').match('./car.glb'), 'a failed update leaves the working copy');
assert(!(await store.get('mini-street-racer-3').match('./files.json')), 'a failed update is never taken as a complete copy');
r = await install('4', { ...v1, './': 'e', './song.mp3': 'd' }); assert(r.ok); assert.equal(r.fetched.length, 0, 'the good copy is reused after a failure');
console.log('Offline copy is fine');
