// The desktop app's updates: a good one is used, and a broken, tampered, half-finished or old one never is.
import assert from 'node:assert';
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
const { Updater } = createRequire(import.meta.url)('../desktop/updater.cjs');
const root = mkdtempSync(join(tmpdir(), 'msr-')), sha = (b) => createHash('sha256').update(b).digest('hex');
const make = (time, files, extra = {}) => { const l = { version: sha(JSON.stringify(files)).slice(0, 12), time, shell: 1, files: Object.fromEntries(Object.entries(files).map(([f, t]) => [f, [sha(t), Buffer.byteLength(t)]])), ...extra }; return { list: l, files: { ...files, 'update.json': JSON.stringify(l) } }; };
const put = (dir, s) => { for (const [f, t] of Object.entries(s.files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), t); } };
const A = make(100, { 'index.html': 'one', 'assets/car.glb': 'car', 'assets/old.js': 'old' }), B = make(200, { 'index.html': 'two', 'assets/car.glb': 'car', 'assets/new.js': 'new' });
const built = join(root, 'built'), store = join(root, 'store'); put(built, A);
let site = B, got = [], offline = false;
const get = async (u) => { if (offline) throw new Error('no internet'); const f = new URL(u).pathname.slice(1); got.push(f); if (!(f in site.files)) throw new Error('answer 404'); return Buffer.from(site.files[f]); };
const start = () => { const u = new Updater({ built, store, url: 'https://x.test/', get }); u.start(); return u; };
const page = (u) => readFileSync(join(u.now, 'index.html'), 'utf8');

try {
  offline = true; let u = start(); assert.equal(page(u), 'one'); assert.equal(await u.check(), null); offline = false;
  // changed contents, a missing file and odd names are all refused
  site = { ...B, files: { ...B.files, 'assets/new.js': 'bad' } }; assert.equal(await u.check(), null);
  site = { ...B, files: { ...B.files } }; delete site.files['assets/new.js']; assert.equal(await u.check(), null);
  for (const name of ['../evil.js', '/etc/x', 'a/../../b', 'C:\\x', '..']) { site = make(300, { 'index.html': 'x', [name]: 'x' }); assert.equal(await u.check(), null, name); }
  site = make(300, { 'index.html': 'needs newer app' }, { shell: 2 }); assert.equal(await u.check(), null);
  site = make(50, { 'index.html': 'older' }); assert.equal(await u.check(), null);
  assert(!existsSync(join(root, 'evil.js'))); assert.equal(page(start()), 'one', 'a failed update is never opened');
  // a good one: only changed files are fetched, and it is used at the next page load
  site = B; got = []; u = start(); assert(await u.check()); assert.deepEqual(got.sort(), ['assets/new.js', 'index.html', 'update.json']);
  assert.equal(page(u), 'one', 'not swapped mid-game'); u.use(); assert.equal(page(u), 'two'); u.worked(); assert.equal(await u.check(), null);
  offline = true; u = start(); assert.equal(page(u), 'two', 'kept without internet'); u.worked(); offline = false;
  // one that never reaches its menu is dropped after two tries, and not fetched again
  const C = make(300, { 'index.html': 'broken' }); site = C; u = start(); u.worked(); assert(await u.check());
  assert.equal(page(start()), 'broken'); assert.equal(page(start()), 'broken'); u = start(); assert.equal(page(u), 'one'); assert.equal(await u.check(), null);
  site = make(400, { 'index.html': 'fixed' }); assert(await u.check()); u = start(); assert.equal(page(u), 'fixed'); u.worked();
  assert.equal(readdirSync(store).filter((d) => d !== 'state.json').length, 1, 'old copies are cleared away');
  // a newer installer beats an older download
  put(built, make(500, { 'index.html': 'reinstalled' })); assert.equal(page(start()), 'reinstalled');
  writeFileSync(join(store, 'state.json'), 'junk'); assert.equal(page(start()), 'reinstalled');
  console.log('Desktop updates are safe');
} finally { rmSync(root, { recursive: true, force: true }); }
