// Which recording belongs to which spoken line. The name comes from the words, so a line you rewrite falls silent
// (subtitles only) until it is recorded again with tools/make_voices.py, instead of saying the old words.
import { before, after, caught } from './scenes.js';

export function voiceFile(who, text) {
  if (!/[a-z]/i.test(text)) return null; // "…" is a silence
  let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return `voices/${who === 'vesperFace' ? 'vesper' : who}-${(h >>> 0).toString(16).padStart(8, '0')}.mp3`;
}
// Every line in some scenes, as spoken by the chosen driver
export const linesOf = (scripts, hero) => scripts.flatMap((s) => s.beats.filter(Array.isArray).map(([who, text, how, mood]) => ({ who: who === 'you' ? hero : who, text, how, mood, file: voiceFile(who === 'you' ? hero : who, text) }))).filter((l) => l.file);
export const allLines = (heroes) => [...new Map(heroes.flatMap((h) => linesOf([...before, ...after, caught], h)).map((l) => [l.file, l])).values()];
