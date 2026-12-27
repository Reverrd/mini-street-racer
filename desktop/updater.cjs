// Keeps the desktop app's copy of the game up to date from the published game.
// Every build has an update.json listing its files and their fingerprints. Only files that changed are downloaded, each
// is checked, and nothing is used until the whole set is complete. Finished files wait in `pieces`, named by fingerprint, so
// closing the app or losing the connection never means starting again. A version that fails to open is dropped.
const fs = require('fs'), path = require('path'), { createHash } = require('crypto');

const SHELL = 1; // raise this, and SHELL in vite.config.js, only when the game needs something a newer desktop app provides
const MAX = 300e6; // bytes
const AT_ONCE = 4; // files fetched side by side
const sha = (b) => createHash('sha256').update(b).digest('hex');
const okName = (f) => /^[\w@.-]+(\/[\w@.-]+)*$/.test(f) && !f.split('/').some((p) => /^\.+$/.test(p));

function readList(raw) {
  const l = JSON.parse(raw);
  if (!/^[a-f0-9]{12}$/.test(l.version) || !(l.time > 0) || !(l.shell > 0) || !l.files?.['index.html']) throw new Error('bad list');
  let total = 0;
  for (const [f, [hash, size]] of Object.entries(l.files)) { if (!okName(f) || !/^[a-f0-9]{64}$/.test(hash) || !(size >= 0)) throw new Error('bad entry ' + f); total += size; }
  if (total > MAX) throw new Error('too big');
  return l;
}

class Updater {
  // built: the game inside the app. store: a folder this app may write to. get: (address, onBytes) -> Promise<Buffer>. progress: (bytes so far, bytes in all)
  constructor({ built, store, url, get, log = () => {}, progress = () => {} }) {
    Object.assign(this, { built, store, url, get, log, progress });
    this.pieces = path.join(store, 'pieces');
    this.stateFile = path.join(store, 'state.json');
    try { this.state = JSON.parse(fs.readFileSync(this.stateFile, 'utf8')); } catch { this.state = {}; }
    this.state.bad = Array.isArray(this.state.bad) ? this.state.bad : [];
  }
  save() { fs.mkdirSync(this.store, { recursive: true }); fs.writeFileSync(this.stateFile + '.new', JSON.stringify(this.state)); fs.renameSync(this.stateFile + '.new', this.stateFile); }
  list(dir) { return readList(fs.readFileSync(path.join(dir, 'update.json'), 'utf8')); }

  // Which copy to open now: the newest complete one that has not failed twice
  start() {
    this.now = this.built; this.current = this.list(this.built);
    const v = this.state.version, dir = v && path.join(this.store, v);
    try {
      if (v && !this.state.bad.includes(v)) {
        const l = this.list(dir);
        if (l.version === v && l.time > this.current.time) {
          if (this.state.tries >= 2) { this.state.bad = [...this.state.bad, v].slice(-10); this.log('dropped ' + v); }
          else { this.state.tries = (this.state.tries || 0) + 1; this.now = dir; this.current = l; }
          this.save();
        }
      }
    } catch (e) { this.log(e.message); }
    try { for (const d of fs.readdirSync(this.store)) if (/^[a-f0-9]{12}(\.part)?$/.test(d) && path.join(this.store, d) !== this.now) fs.rmSync(path.join(this.store, d), { recursive: true, force: true }); } catch { /* nothing stored yet */ }
    return this.now;
  }
  // The game reached its menu, so this version is good
  worked() { if (this.state.tries) { this.state.tries = 0; this.save(); } }

  // A file this copy already has, or one downloaded earlier; only ever with the right contents
  read(file, hash) { try { const b = fs.readFileSync(file); return sha(b) === hash ? b : null; } catch { return null; } }
  have(f, hash) { return this.current.files[f]?.[0] === hash ? this.read(path.join(this.now, f), hash) : null; }
  piece(hash) { return this.read(path.join(this.pieces, hash), hash); }

  // Download whatever is still missing for the list `l`
  async collect(l) {
    fs.mkdirSync(this.pieces, { recursive: true });
    const wanted = new Set(Object.values(l.files).map(([hash]) => hash)), todo = new Map(); let done = 0, total = 0, broken = null;
    for (const d of fs.readdirSync(this.pieces)) if (!wanted.has(d)) fs.rmSync(path.join(this.pieces, d), { recursive: true, force: true }); // left from another version
    for (const [f, [hash, size]] of Object.entries(l.files)) { if (todo.has(hash) || this.have(f, hash)) continue; total += size; if (this.piece(hash)) done += size; else todo.set(hash, [f, size]); }
    const queue = [...todo]; if (queue.length) this.progress(done, total);
    const work = async () => {
      while (queue.length && !broken) {
        const [hash, [f, size]] = queue.shift(); let got = 0;
        try {
          const b = await this.get(`${this.url}${f}?v=${hash.slice(0, 12)}`, (n) => { n = Math.min(n, size - got); got += n; done += n; this.progress(done, total); });
          if (b.length !== size || sha(b) !== hash) throw new Error('wrong contents: ' + f);
          const to = path.join(this.pieces, hash); fs.writeFileSync(to + '.new', b); fs.renameSync(to + '.new', to); done += size - got; this.progress(done, total);
        } catch (e) { done -= got; broken ||= e; }
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, work));
    if (broken) throw broken;
  }

  // Answers the new version's folder, or null when there is nothing to do
  async check() {
    if (this.busy) return null;
    this.busy = true; this.failed = false;
    try {
      const raw = await this.get(`${this.url}update.json?t=${Date.now()}`), l = readList(raw.toString('utf8'));
      if (l.version === this.current.version || l.time <= this.current.time || l.shell > SHELL || this.state.bad.includes(l.version)) return null;
      const dir = path.join(this.store, l.version), part = dir + '.part', all = Object.entries(l.files);
      await this.collect(l);
      fs.rmSync(part, { recursive: true, force: true });
      for (const [f, [hash, size]] of all) {
        let b = this.have(f, hash) || this.piece(hash);
        if (!b || b.length !== size) throw new Error('lost: ' + f);
        const to = path.join(part, f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, b);
      }
      fs.writeFileSync(path.join(part, 'update.json'), raw);
      fs.rmSync(dir, { recursive: true, force: true }); fs.renameSync(part, dir); fs.rmSync(this.pieces, { recursive: true, force: true });
      Object.assign(this.state, { version: l.version, tries: 0 }); this.save();
      this.ready = { dir, list: l }; return dir;
    } catch (e) { this.failed = true; this.log('no update: ' + e.message); return null; } finally { this.busy = false; }
  }
  // Called when the page is about to load, so a finished update is used from here on
  use() { if (this.ready) { this.now = this.ready.dir; this.current = this.ready.list; this.ready = null; this.state.tries = 1; this.save(); } return this.now; }
}
module.exports = { Updater, SHELL };
