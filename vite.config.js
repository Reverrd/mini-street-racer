import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve, join, relative, sep } from 'node:path';

// Desktop apps older than this skip the update (see desktop/updater.cjs)
const SHELL = 1;

// Writes dist/update.json, which the desktop apps read to update themselves, and dist/sw.js with the list of every built file and a version made from their contents.
function offlineCopy() {
  let out;
  return {
    name: 'offline-copy', apply: 'build',
    configResolved(c) { out = resolve(c.root, c.build.outDir); },
    closeBundle() {
      const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.name !== 'sw.js' && f.name !== 'update.json' && !f.name.startsWith('.'))
        .map((f) => relative(out, join(f.parentPath, f.name)).split(sep).join('/')).sort();
      const code = readFileSync('src/sw.js', 'utf8'), hash = createHash('sha256').update(code);
      const list = {}, full = {};
      for (const f of files) {
        const data = readFileSync(join(out, f)), whole = createHash('sha256').update(data).digest('hex'), print = whole.slice(0, 12);
        full[f] = [whole, data.length];
        hash.update(f).update(print); list[f === 'index.html' ? './' : './' + f] = print;
      }
      const version = hash.digest('hex').slice(0, 12);
      writeFileSync(join(out, 'update.json'), JSON.stringify({ version, time: Date.now(), shell: SHELL, files: full }));
      writeFileSync(join(out, 'sw.js'), code.replace('__VERSION__', version).replace('__FILES__', JSON.stringify(list)));
    },
  };
}

// Relative base so the build can be dropped into any folder or static host.
export default defineConfig({
  base: './',
  build: { target: 'es2020', chunkSizeWarningLimit: 700 },
  plugins: [offlineCopy()],
});
