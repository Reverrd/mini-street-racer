// Records the story's spoken lines with feeling, on this computer, into public/assets/audio/voices/.
// The voice model is Chatterbox (MIT, by Resemble AI): it copies a voice from ten seconds of sound and has a dial for how
// strongly it acts. Each sentence is spoken in the mood src/data/scenes.js gives it, then joined with the pauses a person
// would leave. Whisper listens to every take, and the take with the right words wins.
//   node tools/record_acting.mjs --models DIR --modules DIR --refs DIR --ffmpeg PATH [--out DIR] [--only marlo] [--match words] [--redo] [--list] [--threads 3] [--seed 1 for different takes]
//   --models   a folder holding onnx-community/chatterbox-multilingual-ONNX and onnx-community/whisper-base_timestamped
//   --modules  a package.json next to a node_modules with onnxruntime-node and @huggingface/transformers (not game dependencies)
//   --refs     one <character>.wav each: ten seconds of the voice to copy (made with Kokoro, see make_voices.py)
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { allLines } from '../src/data/voices.js'; import { HEROES } from '../src/data/story.js'; import { sentences, moodsOf } from '../src/data/acting.js';
const arg = (k) => { const i = process.argv.indexOf('--' + k); return i < 0 ? null : process.argv[i + 1]?.startsWith('--') ? true : process.argv[i + 1] ?? true; };
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), OUT = arg('out') || path.join(ROOT, 'public/assets/audio'), MODELS = arg('models'), FF = arg('ffmpeg') || 'ffmpeg', RATE = 24000;

// mood: [strength of the acting, looseness, speed, loudness dB, pitch in semitones, pause after the sentence]
const SOUND = {
  calm: [0.45, 0.65, 1, 0, 0, 0.34], warm: [0.55, 0.7, 0.98, -0.5, 0.2, 0.36], tender: [0.42, 0.65, 0.92, -3, -0.2, 0.55], amused: [0.72, 0.8, 1.02, 0, 0.5, 0.34], happy: [0.9, 0.8, 1.05, 1.5, 0.8, 0.28],
  excited: [1.0, 0.8, 1.08, 2, 0.8, 0.2], proud: [0.65, 0.7, 0.96, 1, -0.2, 0.42], confident: [0.55, 0.65, 0.98, 0.5, -0.3, 0.38], wry: [0.6, 0.75, 0.96, -0.5, 0, 0.45], contempt: [0.7, 0.7, 0.93, 0, -0.5, 0.5],
  cold: [0.35, 0.55, 0.92, -1, -0.7, 0.55], angry: [1.0, 0.75, 1.05, 3, 0.2, 0.26], furious: [1.3, 0.8, 1.08, 4.5, 0.6, 0.24], determined: [0.7, 0.65, 1, 1.5, -0.3, 0.32], tense: [0.6, 0.7, 1.05, -1, 0.1, 0.26],
  worried: [0.7, 0.75, 1.03, -0.5, 0.4, 0.34], afraid: [0.95, 0.85, 1.12, 0.5, 1, 0.22], sad: [0.55, 0.7, 0.87, -3.5, -0.6, 0.7], tired: [0.35, 0.65, 0.86, -3, -0.6, 0.75], surprised: [0.95, 0.8, 1.05, 2, 1, 0.34],
  curious: [0.6, 0.75, 1, 0, 0.4, 0.3], doubt: [0.65, 0.75, 0.95, -0.5, 0, 0.42], awkward: [0.6, 0.85, 0.96, -2, 0.3, 0.6],
};
// Everyone feels things in their own size: [strength, speed]
const OWN = { driverA: [1, 1], driverB: [1, 1], marlo: [1.1, 1.02], dock: [1.1, 1], static: [1.15, 1.04], sister: [0.75, 0.96], dust: [0.95, 0.97], rourke: [0.9, 0.95], vesper: [0.75, 0.96], vesperFace: [0.95, 0.95] };

let lines = allLines(HEROES); if (arg('only')) lines = lines.filter((l) => l.who === arg('only')); if (arg('match')) lines = lines.filter((l) => arg('match').split('|').some((m) => l.text.includes(m)));
const voicesDir = path.join(OUT, 'voices'); fs.mkdirSync(voicesDir, { recursive: true }); const logFile = path.join(OUT, 'takes.json'), log = fs.existsSync(logFile) ? JSON.parse(fs.readFileSync(logFile)) : {};
if (arg('list')) { for (const l of lines) console.log(l.who, '|', l.mood, '|', l.text); process.exit(); }

const req = createRequire(path.resolve(arg('modules'))), ort = req('onnxruntime-node'), hf = req('@huggingface/transformers'); hf.env.allowRemoteModels = false; hf.env.localModelPath = path.resolve(MODELS);
const DIR = 'onnx-community/chatterbox-multilingual-ONNX', open = (n, o = {}) => ort.InferenceSession.create(path.join(MODELS, DIR, 'onnx', n + '.onnx'), { graphOptimizationLevel: 'all', logSeverityLevel: 3, intraOpNumThreads: +arg('threads') || 3, ...o });
const [encoder, embed, lm, decoder, tok, hear] = await Promise.all([open('speech_encoder'), open('embed_tokens'), open('language_model_q4.compat'), open('conditional_decoder', { executionMode: 'parallel', interOpNumThreads: 1 }), hf.AutoTokenizer.from_pretrained(DIR), hf.pipeline('automatic-speech-recognition', 'onnx-community/whisper-base_timestamped', { dtype: 'q8' }).catch(() => hf.pipeline('automatic-speech-recognition', 'onnx-community/whisper-base_timestamped'))]);
const f32 = (v, d) => new ort.Tensor('float32', v, d), i64 = (v, d) => new ort.Tensor('int64', BigInt64Array.from(v, BigInt), d), START = 6561, STOP = 6562;
const pcm = (file, rate = RATE) => { const b = execFileSync(FF, ['-loglevel', 'error', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', String(rate), '-'], { maxBuffer: 1 << 28 }); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const wav = (file, x) => { execFileSync(FF, ['-y', '-loglevel', 'error', '-f', 'f32le', '-ac', '1', '-ar', String(RATE), '-i', '-', file], { input: Buffer.from(x.buffer, x.byteOffset, x.byteLength) }); };

const prints = {};
async function voice(who) {
  who = who === 'vesperFace' ? 'vesper' : who; if (prints[who]) return prints[who]; const x = pcm(path.join(arg('refs'), who + '.wav')), r = await encoder.run({ [encoder.inputNames[0]]: f32(x, [1, x.length]) }), [cond, tokens, embedding, features] = encoder.outputNames.map((n) => r[n]);
  return (prints[who] = { cond, tokens: Array.from(tokens.data), embedding, features });
}
let seed = 1; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
function pick(logits, seen, temp) {
  const x = Float32Array.from(logits); for (let i = START; i < x.length; i++) if (i !== STOP) x[i] = -Infinity; /* past the last real sound there is only “stop” */ for (const t of seen) x[t] = x[t] < 0 ? x[t] * 1.2 : x[t] / 1.2; let max = -Infinity, sum = 0; for (const v of x) if (v > max) max = v;
  for (let i = 0; i < x.length; i++) { const p = Math.exp((x[i] - max) / temp); x[i] = p < 0.05 ? 0 : p; sum += x[i]; } let r = rnd() * sum; for (let i = 0; i < x.length; i++) { r -= x[i]; if (r <= 0 && x[i] > 0) return i; } return STOP;
}
async function speak(text, v, strength, temp) {
  const words = text.normalize('NFKD').toLowerCase().split(/\s+/).filter(Boolean), enc = words.map((w, i) => tok.encode(i ? w : '[en]' + w, { add_special_tokens: false })), ids = [6563, 255, ...enc.flatMap((e, i) => (i ? [2, ...e] : e)), 0, START, START], ex = f32(Float32Array.of(strength), [1]);
  const run = async (t, p) => (await embed.run({ input_ids: i64(t, [1, t.length]), position_ids: i64(p, [1, p.length]), exaggeration: ex }))[embed.outputNames[0]], first = await run(ids, ids.map((t, i) => (t >= START ? 0 : i - 1))), w = first.dims[2];
  const all = new Float32Array(v.cond.data.length + first.data.length); all.set(v.cond.data); all.set(first.data, v.cond.data.length); let emb = f32(all, [1, all.length / w, w]), past = {}, n = emb.dims[1]; for (let l = 0; l < 30; l++) for (const k of ['key', 'value']) past[`past_key_values.${l}.${k}`] = f32(new Float32Array(0), [1, 16, 0, 64]);
  const out = [], seen = new Set([START]), limit = Math.round((text.length / 9) * 25) + 45;
  for (let i = 0; i < limit; i++) { const r = await lm.run({ inputs_embeds: emb, attention_mask: i64(new Array(n).fill(1), [1, n]), ...past }), lg = r[lm.outputNames[0]], t = pick(lg.data.slice(-lg.dims[2]), seen, temp); past = {}; for (const k of lm.outputNames.slice(1)) past[k.replace('present', 'past_key_values')] = r[k]; if (t === STOP) break; out.push(t); seen.add(t); emb = await run([t], [i + 1]); n++; }
  if (out.length < 4) return new Float32Array(0); const r = await decoder.run({ speech_tokens: i64([...v.tokens, ...out], [1, v.tokens.length + out.length]), speaker_embeddings: v.embedding, speaker_features: v.features }); return r[decoder.outputNames[0]].data;
}
const trim = (x, keep = 0.04, lv = 0.012) => { let a = 0, b = x.length - 1; while (a < b && Math.abs(x[a]) < lv) a++; while (b > a && Math.abs(x[b]) < lv) b--; const p = Math.round(RATE * keep); return x.slice(Math.max(0, a - p), Math.min(x.length, b + p * 2)); };
const NUM = { 6000: 'six thousand', 4000: 'four thousand' }, forSpeech = (t) => t.replace(/’/g, "'").replace(/(\d),(\d{3})/g, '$1$2').replace(/\d{4}/g, (n) => NUM[n] || n).replace(/^…/, '').replace(/…/g, '...').trim();
const plain = (t) => forSpeech(t).toLowerCase().replace(/ok(ay)?/g, 'ok').replace(/colour/g, 'color').replace(/harbour/g, 'harbor').replace(/[^a-z' ]/g, ' ').replace(/'/g, '').split(/\s+/).filter(Boolean);
const miss = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length] / Math.max(1, a.length); };
// Letters, not words: Whisper spells names its own way, and that is not a mistake in the take
const heard = async (x) => { const n = Math.floor((x.length * 16000) / RATE), y = new Float32Array(n + 8000); for (let i = 0; i < n; i++) { const f = (i * RATE) / 16000, k = Math.floor(f); y[i + 4000] = x[k] + ((x[k + 1] ?? 0) - x[k]) * (f - k); } const r = await hear(y, { language: 'en', task: 'transcribe' }).catch(() => hear(y)); return r.text; };
const level = (x) => { let s = 0, n = 0; for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > 0.01) { s += x[i] * x[i]; n++; } return Math.sqrt(s / Math.max(1, n)); };

let made = 0; const t0 = Date.now(), tmp = fs.mkdtempSync(path.join(OUT, '.take-'));
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true })); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(1));
for (const l of lines) {
  if (log[l.file] && !arg('redo')) continue; const v = await voice(l.who), own = OWN[l.who], parts = sentences(l.text), moods = moodsOf(l.text, l.mood);
  // Neighbours in the same mood are said in one breath, and so is anything too short to act alone
  const runs = []; parts.forEach((p, i) => { const say = forSpeech(p), last = runs[runs.length - 1]; if (last && (last.mood === moods[i] || last.say.length < 22 || say.length < 22) && last.say.length + say.length < 120) { last.say += ' ' + say; if (say.length > 14) last.mood = moods[i]; } else runs.push({ say, mood: moods[i], lead: /^…/.test(p) ? 0.5 : 0 }); });
  const out = []; let worst = 0;
  for (const r of runs) {
    const [strength, temp, speed, gain, pitch, rest] = SOUND[r.mood], want = plain(r.say).join(''); let best = null, tm = Date.now();
    for (let take = 0; take < 4; take++) {
      seed = (+arg('seed') || 0) * 104729 + (take + 1) * 7919 + r.say.length * 31 + l.who.length; const x = trim(await speak(r.say, v, Math.min(1.4, strength * own[0]) * (take > 1 ? 0.75 : 1), temp * (take > 1 ? 0.85 : 1))); if (x.length < RATE * 0.2) continue;
      const got = plain(await heard(x)).join(''), wer = miss([...want], [...got]), secs = x.length / RATE, slow = Math.max(0, secs / (0.5 + r.say.length * 0.075) - 1.25), score = wer + slow; if (arg('verbose')) console.log('  take', take, r.mood, score.toFixed(2), secs.toFixed(1) + 's of sound', ((Date.now() - tm) / 1000).toFixed(0) + 's so far', got); if (!best || score < best.score) best = { x, score, wer, got }; if (score < 0.16) break;
    }
    if (!best) { worst = 9; break; } worst = Math.max(worst, best.score);
    const f = path.join(tmp, 'a.wav'), g = path.join(tmp, 'b.wav'), semi = 2 ** (pitch / 12); wav(f, best.x); execFileSync(FF, ['-y', '-loglevel', 'error', '-i', f, '-af', `asetrate=${Math.round(RATE * semi)},aresample=${RATE},atempo=${((speed * own[1]) / semi).toFixed(4)}`, g]); let y = pcm(g); const k = (0.1 / level(y)) * 10 ** (gain / 20); y = y.map((s) => Math.tanh(s * k)); const e = Math.round(RATE * 0.012); for (let i = 0; i < e; i++) { y[i] *= i / e; y[y.length - 1 - i] *= i / e; }
    out.push(new Float32Array(Math.round(RATE * (r.lead || 0))), y, new Float32Array(Math.round(RATE * (r === runs[runs.length - 1] ? 0.08 : rest))));
  }
  if (worst > 0.45) { log[l.file] = { who: l.who, text: l.text, score: worst, kept: 'old recording' }; fs.writeFileSync(logFile, JSON.stringify(log, null, 1)); console.log('KEPT OLD', l.who, l.text, worst.toFixed(2)); continue; }
  const all = new Float32Array(out.reduce((a, b) => a + b.length, 0)); let at = 0; for (const o of out) { all.set(o, at); at += o.length; } const f = path.join(tmp, 'line.wav'); wav(f, all);
  // A phone or police radio, a voice inside a helmet, or as recorded. Loudness is levelled for the whole line, then the last mood's strength is given back.
  const tone = l.how === 'phone' ? 'highpass=f=380,highpass=f=380,lowpass=f=3100,lowpass=f=3100,acompressor=threshold=-22dB:ratio=6:makeup=2' : l.who === 'vesper' ? 'lowpass=f=2600,equalizer=f=420:t=q:w=1.2:g=4,aecho=0.8:0.5:11:0.2' : 'highpass=f=70', loud = moods.reduce((a, m) => a + SOUND[m][3], 0) / moods.length;
  execFileSync(FF, ['-y', '-loglevel', 'error', '-i', f, '-af', `${tone},loudnorm=I=${(-17 + loud * 0.45).toFixed(1)}:TP=-1.5:LRA=14`, '-ac', '1', '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', '48k', '-map_metadata', '-1', path.join(OUT, l.file)]);
  log[l.file] = { who: l.who, text: l.text, score: +worst.toFixed(3), mood: l.mood }; fs.writeFileSync(logFile, JSON.stringify(log, null, 1)); made++; console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', made, l.who, l.mood, worst.toFixed(2), (all.length / RATE).toFixed(1) + 's', l.text.slice(0, 50));
}
console.log('done', made); process.exit(0);
