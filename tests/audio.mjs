// Sound: every file is there, the gearbox behaves, and nothing the files do can break the game.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { AUDIO_ASSETS } from '../src/data/audioAssets.js';
import { TRACKS } from '../src/data/tracks.js';
import { CARS } from '../src/data/cars.js';
import { HEROES, PEOPLE } from '../src/data/story.js';
import { allLines } from '../src/data/voices.js';
import { Gearbox } from '../src/core/gearbox.js';
import { GameAudio, MENU_MUSIC, mp3Marks, loopPoints } from '../src/core/audio.js';

let bad = 0;
const ok = (yes, what) => { if (!yes) { bad++; console.log('FAIL', what); } };
const wait = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const DIR = new URL('../public/assets/audio/', import.meta.url), S = AUDIO_ASSETS.sounds;

// ---- files ----
const paths = [...Object.values(S).map((s) => s.file), ...Object.values(AUDIO_ASSETS.raceMusicByTrack)];
for (const p of paths) { const u = new URL(p, DIR); ok(existsSync(u) && statSync(u).size > 500, `missing or empty file: ${p}`); }
for (const [n, s] of Object.entries(S)) ok(['music', 'engine', 'environment', 'effects'].includes(s.bus) && s.volume > 0 && typeof s.loop === 'boolean', `bad settings for ${n}`);
for (const n of ['engineIdle', 'engineAccel', 'engineRev', 'engineBraking']) ok(S[n].rpm > 0, `${n} needs an rpm`);
for (const t of TRACKS) ok(AUDIO_ASSETS.ambience[t.theme.kind]?.every((n) => S[n]), `no surroundings for ${t.id}`);
for (const id of Object.keys(AUDIO_ASSETS.raceMusicByTrack)) ok(TRACKS.some((t) => t.id === id), `music set for unknown track ${id}`);
for (const c of CARS) ok(AUDIO_ASSETS.enginePitch[c.kind] > 0, `no engine pitch for ${c.kind}`);
for (const p of paths.filter((p) => S.raceMusic.file === p || p.includes('engine'))) {
  const b = readFileSync(new URL(p, DIR)), m = mp3Marks(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  ok(m && m.length > m.rate, `loop marks not found in ${p}`);
}

// ---- voices: every line of the story is recorded, for both drivers, and nothing is left over ----
const spoken = allLines(HEROES), have = readdirSync(new URL('voices/', DIR)).filter((f) => f.endsWith('.mp3'));
for (const l of spoken) { const u = new URL(l.file, DIR); ok(PEOPLE[l.who], `nobody is called ${l.who}`); ok(existsSync(u) && statSync(u).size > 1500, `not recorded, run tools/make_voices.py: ${l.who}, "${l.text}"`); }
for (const f of have) ok(spoken.some((l) => l.file === `voices/${f}`), `recording no longer used: ${f}`);

// ---- gearbox ----
const dt = 1 / 60, spec = { top: 60 };
{
  const g = new Gearbox(); let s, shifts = 0, last = 0, low = 1e9, high = 0;
  for (let i = 0; i < 60; i++) s = g.update({ speed: 0, throttle: 0, spec }, dt);
  ok(s.gear === 'N' && s.rpm === 900, 'standing still is N at idle');
  let top = 0; for (let i = 0; i < 120; i++) { s = g.update({ speed: 0, throttle: 1, spec }, dt); top = Math.max(top, s.rpm); }
  ok(s.gear === 'N' && top > 4000, 'holding the gas on the line revs the engine');
  for (let v = 0; v <= 60; v += 0.08) {
    const before = s.rpm; s = g.update({ speed: v, throttle: 1, spec }, dt);
    if (typeof s.gear === 'number') { ok(s.gear >= last, `gear fell from ${last} to ${s.gear} while speeding up`); last = s.gear; }
    if (s.shift) shifts++; low = Math.min(low, s.rpm); high = Math.max(high, s.rpm);
    ok(Math.abs(s.rpm - before) < 2000, 'revs jumped');
  }
  ok(last === 6 && shifts === 5, `five upshifts to 6th (got ${shifts}, gear ${last})`);
  for (let i = 0; i < 200; i++) { s = g.update({ speed: 72, throttle: 1, boosting: true, spec }, dt); high = Math.max(high, s.rpm); }
  ok(low >= 900 && high <= 7800, `revs in range (${low | 0} to ${high | 0})`);
  for (let v = 60; v >= 0; v -= 0.5) { s = g.update({ speed: v, throttle: 0, braking: true, spec }, dt); if (typeof s.gear === 'number') { ok(s.gear <= last, 'gear rose while braking'); last = s.gear; } }
  ok(s.gear === 'N', 'N after stopping');
  for (let i = 0; i < 30; i++) s = g.update({ speed: -6, throttle: 0, spec }, dt);
  ok(s.gear === 'R', 'R when reversing');
  for (let i = 0; i < 30; i++) s = g.update({ speed: 0, throttle: 0, spec }, dt);
  ok(s.gear === 'N', 'N at rest');
  // Hovering around every possible shift speed, on and off the gas
  for (let v = 5; v < 60; v += 0.25) {
    const h = new Gearbox(); let n = 0;
    for (let i = 0; i < 300; i++) h.update({ speed: v, throttle: 1, spec }, dt);
    for (let i = 0; i < 600; i++) if (h.update({ speed: v + Math.sin(i / 9) * 0.8, throttle: i % 40 < 20 ? 1 : 0, spec }, dt).shift) n++;
    ok(n <= 1, `hunting: ${n} shifts around ${v} m/s`);
  }
  s = g.update({ speed: NaN, spec }, NaN); ok(Number.isFinite(s.rpm), 'survives bad numbers');
}

// ---- a pretend browser ----
let live = [], reply, decodeOk = true, fetched = [];
const param = () => ({ value: 1, setValueAtTime(v) { this.value = v; }, linearRampToValueAtTime(v) { this.value = v; }, setTargetAtTime(v) { this.value = v; }, cancelScheduledValues() {} });
const node = (x = {}) => ({ connect(n) { return n; }, disconnect() { this.off = true; }, ...x });
class FakeContext {
  constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = node(); this.sampleRate = 44100; }
  resume() { this.state = 'running'; return Promise.resolve(); }
  suspend() { this.state = 'suspended'; return Promise.resolve(); }
  createGain() { return node({ gain: param() }); }
  createBiquadFilter() { return node({ frequency: param(), Q: param() }); }
  createDynamicsCompressor() { return node({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }); }
  createBufferSource() { return node({ playbackRate: param(), start() { this.playing = true; live.push(this); }, stop() { this.playing = false; this.onended?.(); } }); }
  decodeAudioData(b) { return decodeOk ? Promise.resolve({ length: 4410, sampleRate: 44100, numberOfChannels: 1, from: new TextDecoder().decode(b), getChannelData: () => new Float32Array(4410).fill(0.1) }) : Promise.reject(new Error('bad sound')); }
}
globalThis.AudioContext = FakeContext;
const answer = (url, { status = 200, type = 'audio/mpeg' } = {}) => ({ ok: status === 200, headers: { get: () => type }, arrayBuffer: async () => new TextEncoder().encode(url).buffer });
globalThis.fetch = async (url) => { fetched.push(url); return reply(url); };
let warnings = []; console.warn = (...a) => warnings.push(a.join(' '));
process.on('unhandledRejection', (e) => ok(false, `unhandled: ${e?.stack || e}`));
const fresh = (r, d = true) => { live = []; fetched = []; warnings = []; reply = r; decodeOk = d; return new GameAudio(); };
const playing = (name) => live.filter((s) => s.playing && s.buffer.from.includes(name)).length;
const car = { speed: 30, throttle: 1, braking: false, boosting: true, slip: 0.4, offroad: false, scrape: 0.1, spec };
const everything = (a) => {
  a.setVolumes({ music: 0.5, sfx: 0.5 }); a.playMusic(MENU_MUSIC); a.ambience('city'); a.startEngine(1, 'Muscle');
  for (const f of ['click', 'back', 'deny', 'transition', 'count', 'go', 'lap', 'coin', 'unlockCar', 'win', 'lose', 'drift', 'hit']) a[f]();
  for (let i = 0; i < 5; i++) { a.engine(car); a.engine(car, { gear: i, rpm: 3000 }); } a.ambience(null); a.stopEngine(); a.mute(true); a.mute(false);
};

everything(fresh((u) => answer(u)));                                         // before any touch: silent, no errors
for (const [name, r, d] of [['missing', (u) => answer(u, { status: 404 })], ['html reply', (u) => answer(u, { type: 'text/html' })], ['broken file', (u) => answer(u), false], ['offline', () => { throw new Error('no network'); }]]) {
  const a = fresh(r, d);
  try { a.unlock(); everything(a); await a.preload('race'); a.hit(9); a.hit(9); await wait(); } catch (e) { ok(false, `${name}: threw ${e.stack}`); }
  const n = warnings.filter((w) => w.includes('effects/collision.mp3')).length;
  ok(live.length === 0, `${name}: nothing should play`); ok(n === 1, `${name}: one warning naming the file (got ${n})`);
}
{
  const a = fresh((u) => (u.endsWith('.ogg') ? answer(u) : answer(u, { type: 'text/html' })));
  a.unlock(); a.playMusic('menu'); await wait(); ok(playing('menu-music.ogg') === 1 && !warnings.length, 'another format with the same name is found');
}
{
  const a = fresh((u) => answer(u));
  a.playMusic('menu'); a.ambience('coast'); a.unlock(); a.unlock(); await wait();
  ok(playing('menu-music') === 1 && playing('sea') === 1 && playing('wind') === 1, 'calls made before the first touch are remembered');
  a.playMusic('menu'); a.playMusic(MENU_MUSIC); await wait(); ok(playing('menu-music') === 1, 'the same music is never doubled');
  a.playMusic({ bpm: 124, root: 41 }); a.playMusic('race'); a.playMusic({ id: 'race', track: 'city' }); await wait();
  ok(playing('race-music') === 1 && playing('menu-music') === 0, 'race music replaces menu music, once');
  a.playMusic('menu'); a.playMusic('race'); a.playMusic('menu'); await wait(); ok(playing('menu-music') === 1 && playing('race-music') === 0, 'quick changes leave one piece playing');
  a.playMusic('victory'); await wait(); const v = live.at(-1); ok(!v.loop && playing('victory-music') === 1, 'victory music plays once');
  v.playing = false; v.onended(); a.playMusic('victory'); await wait(); ok(playing('victory-music') === 1, 'and can be played again');
  a.playMusic(null); a.ambience(null); await wait(); ok(!live.some((s) => s.playing), 'null stops everything');
  AUDIO_ASSETS.raceMusicByTrack.city = 'music/city.mp3'; a.playMusic({ id: 'race', track: 'city' }); await wait(); ok(playing('music/city.mp3') === 1, 'a track can have its own music');
  delete AUDIO_ASSETS.raceMusicByTrack.city;
  const before = live.length; for (let i = 0; i < 20; i++) a.hit(9); await wait(); ok(live.length === before + 1, 'hits closer than the gap are merged');
  for (let i = 0; i < 6; i++) { await wait(70); a.hit(9); } await wait(); ok(playing('collision') === 3, 'no more than three crashes at once');
  a.startEngine(1); a.startEngine(1); await wait(); ok(playing('engine-idle') === 1, 'one engine'); a.engine(car); a.engine({ ...car, throttle: 0 }, { gear: 3, rpm: 5000 }); a.stopEngine(); ok(playing('engine-') === 0, 'engine stops');
  a.setVolumes({ music: 1, engine: 0.2, environment: 0.3, effects: 0.4, muted: true }); ok(a.bus.engine.gain.value === 0.2 && a.master.gain.value === 0, 'four sliders and mute');
  a.setVolumes({ music: 0.6, sfx: 0.7, muted: false }); ok(a.bus.engine.gain.value === 0.7 && a.bus.effects.gain.value === 0.7 && a.master.gain.value === 1, 'old settings still work');
  a.mute(true); a.unlock(); ok(a.ctx.state === 'suspended', 'a touch does not wake a paused game'); a.mute(false); ok(a.ctx.state === 'running', 'unpausing does');
  a.ctx.state = 'interrupted'; a.unlock(); ok(a.ctx.state === 'running', 'wakes after a phone call');
}
{
  const a = fresh(() => new Promise(() => {})); a.unlock(); const t = performance.now(); await a.preload('race'); const ms = performance.now() - t; ok(ms > 3500 && ms < 5500, `preload gives up after about 4 s (${ms | 0} ms)`);
}
{
  // Loop ends: padding cut by its own marks, and by listening for silence when there are none
  const buf = (n, f) => { const d = Float32Array.from({ length: n }, (_, i) => f(i)); return { length: n, sampleRate: 44100, numberOfChannels: 1, getChannelData: () => d }; };
  const marks = { rate: 44100, delay: 576, pad: 1000, length: 44100 }, near = (a, b) => Math.abs(a * 44100 - b) < 1.5;
  let p = loopPoints(buf(44100, () => 0.5), marks); ok(near(p.start, 0) && near(p.end, 44100), 'already cut by the browser');
  p = loopPoints(buf(45676, () => 0.5), marks); ok(near(p.start, 1105) && near(p.end, 45205), 'padding left in by the browser');
  p = loopPoints(buf(45000, (i) => (i < 700 || i >= 44500 ? 0 : 0.5)), null); ok(near(p.start, 700) && near(p.end, 44500), 'silence cut without marks');
}
{
  const a = fresh((u) => answer(u)), heard = [], say = (n) => a.speak(`voices/${n}.mp3`, (x) => heard.push([n, x]));
  say('early'); a.unlock(); await a.voices(['voices/one.mp3', 'voices/two.mp3']); say('one'); await wait(); ok(playing('voices/one') === 1 && heard.length === 1 && heard[0][1].loud() > 0.5, 'a line is heard and moves the mouth');
  say('two'); await wait(); ok(playing('voices/one') === 0 && playing('voices/two') === 1, 'one voice at a time');
  say('one'); a.hush(); await wait(); ok(playing('voices/') === 0, 'skipping stops the voice'); const n = heard.length;
  a.setVolumes({ voices: 0 }); say('one'); await wait(); ok(heard.length === n && playing('voices/') === 0, 'voices switched off'); a.setVolumes({ voices: 1, music: 0.5 }); a.scene(true); ok(Math.abs(a.bus.music.gain.value - 0.2) < 1e-6, 'music steps back'); a.scene(false); ok(a.bus.music.gain.value === 0.5, 'and returns');
}
console.log(bad ? `${bad} audio checks failed` : `Audio is fine (${paths.length} files, ${spoken.length} spoken lines)`); process.exit(bad ? 1 : 0);
