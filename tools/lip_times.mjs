// Finds when each word of every spoken line starts and ends, and writes src/data/lipTimes.js, which the lips follow.
// Whisper listens to the recordings; its words are then matched to the words of the script. Run it after changing a recording.
//   node tools/lip_times.mjs --models DIR --modules DIR --ffmpeg PATH [--only marlo]     (the folders: see record_acting.mjs)
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { allLines } from '../src/data/voices.js'; import { HEROES } from '../src/data/story.js'; import { LIP_TIMES } from '../src/data/lipTimes.js';
const arg = (k) => { const i = process.argv.indexOf('--' + k); return i < 0 ? null : process.argv[i + 1]; }, ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), AUDIO = path.join(ROOT, 'public/assets/audio'), FF = arg('ffmpeg') || 'ffmpeg';
const hf = createRequire(path.resolve(arg('modules')))('@huggingface/transformers'); hf.env.allowRemoteModels = false; hf.env.localModelPath = path.resolve(arg('models'));
const hear = await hf.pipeline('automatic-speech-recognition', 'onnx-community/whisper-base_timestamped', { dtype: 'q8' }).catch(() => hf.pipeline('automatic-speech-recognition', 'onnx-community/whisper-base_timestamped'));
const pcm = (f) => { const b = execFileSync(FF, ['-loglevel', 'error', '-i', f, '-f', 'f32le', '-ac', '1', '-ar', '16000', '-'], { maxBuffer: 1 << 27 }); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const letters = (w) => w.toLowerCase().replace(/[^a-z0-9]/g, ''), words = (t) => t.split(/[\s—–]+/).filter((w) => /[a-z0-9]/i.test(w));
const apart = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1])); return d[a.length][b.length] / Math.max(a.length, b.length, 1); };

// Pair the script's words with the ones heard, in order, then share the time in any gap between words nobody heard
function pair(said, got, len) {
  const n = said.length, m = got.length, C = Array.from({ length: n + 1 }, () => new Float64Array(m + 1)), from = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1)); for (let i = 1; i <= n; i++) { C[i][0] = i * 0.7; from[i][0] = 1; } for (let j = 1; j <= m; j++) { C[0][j] = j * 0.7; from[0][j] = 2; }
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) { const o = [C[i - 1][j - 1] + apart(letters(said[i - 1]), letters(got[j - 1].text)) * 1.2, C[i - 1][j] + 0.7, C[i][j - 1] + 0.7], k = o.indexOf(Math.min(...o)); C[i][j] = o[k]; from[i][j] = k; }
  const at = new Array(n).fill(null); for (let i = n, j = m; i > 0 || j > 0;) { const k = from[i][j]; if (k === 0) { at[i - 1] = [...got[j - 1].timestamp]; i--; j--; } else if (k === 1) i--; else j--; }
  for (let i = 0; i < n; i++) if (at[i]) { at[i][1] ??= len; if (at[i][1] <= at[i][0]) at[i][1] = at[i][0] + 0.08; }
  for (let i = 0; i < n; i++) { if (at[i]) continue; let j = i; while (j < n && !at[j]) j++; const a = i ? at[i - 1][1] : 0.03, b = j < n ? at[j][0] : len - 0.05, size = said.slice(i, j).map((w) => w.length + 1), all = size.reduce((x, y) => x + y, 0); let t = Math.min(a, b); const room = Math.max(0.1 * (j - i), b - t); for (let k = i; k < j; k++) { const e = t + (room * size[k - i]) / all; at[k] = [t, e]; t = e; } i = j - 1; }
  let last = 0; return at.flatMap(([a, b]) => { a = Math.max(last, a); b = Math.max(a + 0.05, b); last = a + 0.03; return [Math.round(a * 100), Math.round(Math.min(len, b) * 100)]; });
}

const out = { ...LIP_TIMES }, lines = allLines(HEROES).filter((l) => !arg('only') || l.who === arg('only')); let rough = 0;
for (const l of lines) {
  const x = pcm(path.join(AUDIO, l.file)), y = new Float32Array(x.length + 8000); y.set(x, 4000); const r = await hear(y, { return_timestamps: 'word', language: 'en', task: 'transcribe' }).catch(() => hear(y, { return_timestamps: 'word' })), len = x.length / 16000;
  const got = (r.chunks || []).filter((c) => letters(c.text)).map((c) => ({ text: c.text, timestamp: c.timestamp.map((t) => (t == null ? null : Math.max(0, Math.min(len, t - 0.25)))) })), said = words(l.text); out[path.basename(l.file, '.mp3')] = pair(said, got, len); if (Math.abs(got.length - said.length) > 2) { rough++; console.log('heard', got.length, 'of', said.length, 'words:', l.who, l.text); }
}
const now = new Set(allLines(HEROES).map((l) => path.basename(l.file, '.mp3')));
fs.writeFileSync(path.join(ROOT, 'src/data/lipTimes.js'), `// Made by tools/lip_times.mjs. For each recording: start and end of every word, in hundredths of a second.\nexport const LIP_TIMES = {\n${Object.keys(out).filter((k) => now.has(k)).sort().map((k) => `  '${k}': [${out[k].join(',')}],`).join('\n')}\n};\n`);
console.log(lines.length, 'lines timed,', rough, 'of them roughly');
