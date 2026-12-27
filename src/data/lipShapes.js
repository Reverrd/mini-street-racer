// Turns the words of a line into mouth shapes, so lips close on m, b and p and round on o and w.
// The time of each word comes from src/data/lipTimes.js (made by tools/lip_times.mjs from the recordings).
import { LIP_TIMES } from './lipTimes.js';
// Longest match first. A shape and how long it is held next to the others.
const RULES = [['tion', 'ss', 1, 'pp0', 0.5], ['igh', 'aa', 1.3, 'ee', 0.6], ['ough', 'oh', 1.4], ['sh', 'oo', 1], ['ch', 'ss', 1], ['th', 'ss', 0.8], ['ph', 'ff', 1], ['wh', 'oo', 0.7], ['oo', 'oo', 1.6], ['ou', 'aa', 1, 'oo', 0.8], ['ow', 'oh', 1, 'oo', 0.7], ['oa', 'oh', 1.5], ['ee', 'ee', 1.6], ['ea', 'ee', 1.5], ['ai', 'ee', 1.5], ['ay', 'ee', 1.6], ['ew', 'oo', 1.4], ['au', 'oh', 1.4], ['ar', 'aa', 1.6], ['or', 'oh', 1.5], ['er', 'oh', 0.9], ['ck', 'rest', 0.6], ['ng', 'rest', 0.8],
  ['a', 'aa', 1.2], ['e', 'ee', 0.9], ['i', 'ee', 1], ['o', 'oh', 1.2], ['u', 'aa', 0.9], ['y', 'ee', 1], ['w', 'oo', 0.8], ['r', 'oo', 0.6], ['m', 'pp', 1.1], ['b', 'pp', 0.8], ['p', 'pp', 0.8], ['f', 'ff', 1], ['v', 'ff', 0.8], ['s', 'ss', 1], ['z', 'ss', 0.9], ['x', 'ss', 1], ['c', 'ss', 0.6], ['j', 'ss', 0.8], ['l', 'rest', 0.6], ['n', 'rest', 0.6], ['t', 'ss', 0.5], ['d', 'ss', 0.5], ['k', 'rest', 0.5], ['g', 'rest', 0.5], ['h', 'rest', 0.4], ['q', 'oo', 0.7]];
function wordShapes(w) {
  const out = []; w = w.toLowerCase().replace(/[^a-z]/g, ''); if (w.length > 3 && /[^aeiou]e$/.test(w)) w = w.slice(0, -1);
  for (let i = 0; i < w.length;) { const r = RULES.find((x) => w.startsWith(x[0], i)) || [w[i], 'rest', 0.5]; for (let k = 1; k < r.length; k += 2) { const s = r[k].replace('0', ''), last = out[out.length - 1]; if (last && last[0] === s) last[1] += r[k + 1] * 0.5; else out.push([s, r[k + 1]]); } i += r[0].length; }
  return out.length ? out : [['ss', 0.6], ['ee', 1], ['ss', 1], ['aa', 1.4], ['ss', 0.7]]; // a number: near enough to “four thousand”
}
// [[start, end, shape], ...] for a recorded line, or null when nobody has timed it
export function lipTrack(file, text) {
  const id = file?.replace(/^voices\/|\.mp3$/g, ''), T = id && LIP_TIMES[id]; if (!T) return null; const words = text.split(/\s+/).filter((w) => /[a-z0-9]/i.test(w)), out = [];
  words.forEach((w, i) => { const a = T[i * 2] / 100, b = T[i * 2 + 1] / 100; if (!(b > a)) return; const s = wordShapes(w), all = s.reduce((x, y) => x + y[1], 0); let t = a; for (const [k, d] of s) { const e = t + ((b - a) * d) / all; out.push([t, e, k]); t = e; } }); return out;
}
// When each sentence of the line begins, in seconds
export function sentenceStarts(file, parts) { const id = file?.replace(/^voices\/|\.mp3$/g, ''), T = id && LIP_TIMES[id]; if (!T) return null; let n = 0; return parts.map((p) => { const t = (T[n * 2] ?? 0) / 100; n += p.split(/\s+/).filter((w) => /[a-z0-9]/i.test(w)).length; return t; }); }
