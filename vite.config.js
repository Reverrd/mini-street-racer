import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve, join, relative, sep } from 'node:path';

// Writes dist/sw.js with the list of every built file and a version made from their contents.
function offlineCopy() {
  let out;
  return {
    name: 'offline-copy', apply: 'build',
    configResolved(c) { out = resolve(c.root, c.build.outDir); },
    closeBundle() {
      const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.name !== 'sw.js' && !f.name.startsWith('.'))
        .map((f) => relative(out, join(f.parentPath, f.name)).split(sep).join('/')).sort();
      const code = readFileSync('src/sw.js', 'utf8'), hash = createHash('sha256').update(code);
      const list = {};
      for (const f of files) {
        const print = createHash('sha256').update(readFileSync(join(out, f))).digest('hex').slice(0, 12);
        hash.update(f).update(print); list[f === 'index.html' ? './' : './' + f] = print;
      }
      writeFileSync(join(out, 'sw.js'), code.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(list)));
    },
  };
}

// Relative base so the build can be dropped into any folder or static host.
export default defineConfig({
  base: './',
  build: { target: 'es2020', chunkSizeWarningLimit: 700 },
  plugins: [offlineCopy()],
});
