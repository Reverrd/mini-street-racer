// Plays the files listed in src/data/audioAssets.js. Nothing here may ever stop the game:
// a missing or broken file is reported once in the console and then stays silent.
import { AUDIO_ASSETS } from '../data/audioAssets.js';
import { Gearbox } from './gearbox.js';

const { sounds: SOUNDS, folder: FOLDER } = AUDIO_ASSETS;
const BASE = import.meta.env?.BASE_URL ?? './';
const FORMATS = ['mp3', 'ogg', 'wav', 'm4a'];
const BUSES = ['music', 'engine', 'environment', 'effects', 'voices'];
const MUSIC = { menu: 'menuMusic', race: 'raceMusic', victory: 'victoryMusic', defeat: 'defeatMusic' };
const MUSIC_FADE = 0.8, WAIT = 4000, RETRY = 15000, KEEP_MUSIC = 2;
const GROUPS = {
  menu: ['click', 'back', 'denied', 'transition', 'menuMusic', 'coin', 'unlockCar'],
  race: ['engineIdle', 'engineAccel', 'engineRev', 'engineBraking', 'countdown', 'go', 'collision', 'glass', 'wreckage', 'explosion', 'gearShift', 'skid', 'boost', 'wind', 'scrape', 'lap', 'siren', 'driftBonus', 'denied', 'coin', 'victory', 'defeat', 'pulseFire', 'pulseHit', 'lock', 'milestone', 'objective', 'checkpoint', 'coinPick', 'powerUp', 'horn', 'hornBig', 'passBy', 'gravel', 'crashBig', 'policeRadio', 'roadblock'],
};
const ENGINE_LOOPS = ['engineIdle', 'engineAccel', 'engineRev', 'engineBraking', 'skid', 'boost', 'wind', 'scrape', 'gravel'];

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };
const now = () => performance.now();

const OPEN = 18000; // a filter this high changes nothing
// How far music steps back, and how muffled it gets, behind each mood in a story scene
const FEEL = { angry: [0.3, 1100], furious: [0.3, 1100], tense: [0.28, 850], cold: [0.26, 700], contempt: [0.3, 1000], worried: [0.27, 800], afraid: [0.24, 620], sad: [0.25, 520], tired: [0.26, 650], tender: [0.3, 1500], warm: [0.42, 3200], amused: [0.44, 4500], proud: [0.44, 4500], happy: [0.46, 6000], excited: [0.46, 6000] };

export const MENU_MUSIC = 'menu';

export class GameAudio {
  constructor() {
    this.ctx = null; this.vol = { music: 0.6, engine: 0.8, environment: 0.8, effects: 0.8, voices: 1, muted: false }; this.duck = 1;
    this.files = new Map();     // path -> { bytes, sound, failed }
    this.shots = new Map();     // one-shot name -> { live, last }
    this.warned = new Set();
    this.recent = [];           // music files kept decoded, newest last
    this.tune = null; this.leaving = []; this.want = null; this.wantKind = null; this.amb = null; this.eng = null;
    this.gearbox = new Gearbox();
  }

  // ---- starting up ----
  // Must be called from a user gesture, and may be called on every one.
  unlock() {
    // iOS reports "interrupted" as well as "suspended" after calls or app switches
    if (this.ctx) { if (this.ctx.state !== 'running' && !this.paused) this.resume(); return; }
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    // iOS 17+: play like a game or video would, even with the ring/silent switch on silent
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* unsupported */ }
    try {
      const c = new AC(), lim = c.createDynamicsCompressor(), post = c.createGain();
      lim.threshold.value = -9; lim.knee.value = 8; lim.ratio.value = 10; lim.attack.value = 0.003; lim.release.value = 0.18;
      this.master = c.createGain(); this.master.connect(lim); lim.connect(post); post.connect(c.destination);
      post.gain.value = 0.85;
      this.bus = {};
      for (const b of BUSES) { this.bus[b] = c.createGain(); if (b !== 'music') this.bus[b].connect(this.master); }
      this.veil = c.createBiquadFilter(); this.veil.type = 'lowpass'; this.veil.frequency.value = OPEN; this.veil.Q.value = 0.4; this.bus.music.connect(this.veil); this.veil.connect(this.master); // music can sound as if from the next room
      this.ctx = c;
      this.setVolumes(this.vol, true);
      if (!this.paused) this.resume();
      for (const n of GROUPS.menu) if (n !== 'menuMusic') this.load(SOUNDS[n].file);
      this.startTune();
      this.startAmbience();
      if (this.wantEngine) this.startEngine(...this.wantEngine);
    } catch (e) { this.ctx = null; console.warn('Sound is off: the browser refused to start it.', e); }
  }

  resume() { try { this.ctx.resume()?.catch?.(() => {}); } catch { /* try again on the next touch */ } }

  // Pause everything (game paused or page hidden). Separate from the player's own mute setting.
  mute(on) {
    this.paused = !!on;
    if (!this.ctx) return;
    if (!on) this.resume(); else try { this.ctx.suspend()?.catch?.(() => {}); } catch { /* nothing to pause */ }
  }

  // { music, engine, environment, effects, muted }, each 0..1. The older { music, sfx } also works.
  setVolumes(v = {}, at_once = false) {
    const pick = (b) => { const x = v[b] ?? (b === 'music' ? undefined : v.sfx) ?? this.vol[b]; return Number.isFinite(+x) ? clamp(+x) : this.vol[b]; };
    this.vol = { music: pick('music'), engine: pick('engine'), environment: pick('environment'), effects: pick('effects'), voices: clamp(Number.isFinite(+v.voices) ? +v.voices : this.vol.voices), muted: !!(v.muted ?? this.vol.muted) };
    if (!this.ctx) return;
    const t = this.ctx.currentTime, set = (p, x) => (at_once ? p.setValueAtTime(x, t) : p.setTargetAtTime(x, t, 0.05));
    for (const b of BUSES) set(this.bus[b].gain, this.vol[b] * (b === 'music' ? this.duck : b === 'environment' && this.duck < 1 ? 0.45 : 1));
    set(this.master.gain, this.vol.muted ? 0 : 1);
  }

  // ---- files ----
  // Decoded sound for a path, or null if there is none. Never rejects.
  load(path) {
    let f = this.files.get(path);
    if (f?.failed && now() - f.failed > RETRY) f = null;
    if (!f) this.files.set(path, (f = {}));
    if (!this.ctx) return (f.bytes ||= this.fetchBytes(path)).then(() => null);
    return (f.sound ||= this.decode(path, f));
  }

  async decode(path, f) {
    let got = await (f.bytes ||= this.fetchBytes(path)), why = got?.why;
    while (got?.data) {
      try {
        // decodeAudioData empties the bytes it is given, so read the loop marks first
        const marks = mp3Marks(got.data), buffer = await this.ctx.decodeAudioData(got.data);
        if (buffer?.length) { f.bytes = null; return { buffer, ...loopPoints(buffer, marks) }; }
      } catch { /* not a sound this browser can play */ }
      why = `${got.url} is not a sound file this browser can play`;
      got = await this.fetchBytes(path, got.next);
    }
    f.failed = now(); f.bytes = null;
    this.warn(path, why);
    return null;
  }

  // First usable reply among the configured name and the same name in other formats.
  async fetchBytes(path, from = 0) {
    const stem = path.replace(/\.[^./]+$/, ''), names = [path, ...FORMATS.map((x) => `${stem}.${x}`).filter((p) => p !== path)];
    let why = 'the file is missing';
    for (let i = from; i < names.length; i++) {
      const url = BASE + FOLDER + names[i];
      try {
        const r = await fetch(url, { cache: 'no-cache' });   // always notice a swapped file
        // Vite answers a missing file with the game's own web page, so a page means "not there"
        if (!r.ok || (r.headers.get('content-type') || '').includes('text/html')) continue;
        const data = await r.arrayBuffer();
        if (data.byteLength) return { data, url: names[i], next: i + 1 };
        why = `${names[i]} is empty`;
      } catch { why = 'it could not be downloaded'; }
    }
    return { data: null, why };
  }

  warn(path, why = 'the file is missing') {
    if (this.warned.has(path)) return;
    this.warned.add(path);
    console.warn(`Sound skipped: public/${FOLDER}${path} (${why}). The game carries on without it.`);
  }

  // audio.preload('race', { track: 'city', kind: 'city' }): resolves when ready, or after 4 s at most. Never rejects.
  preload(group = 'race', { track, kind } = {}) {
    const list = (GROUPS[group] || []).map((n) => SOUNDS[n].file);
    if (group === 'race') {
      list.unshift(AUDIO_ASSETS.raceMusicByTrack[track] || SOUNDS.raceMusic.file);
      const kinds = AUDIO_ASSETS.ambience[kind] ? [kind] : Object.keys(AUDIO_ASSETS.ambience);
      for (const k of kinds) for (const n of AUDIO_ASSETS.ambience[k]) if (SOUNDS[n]) list.push(SOUNDS[n].file);
    }
    const all = Promise.all([...new Set(list)].map((p) => this.load(p))).catch(() => {});
    let timer;
    return Promise.race([all, new Promise((ok) => { timer = setTimeout(ok, WAIT); })]).then(() => clearTimeout(timer));
  }

  // ---- one-shots ----
  play(name, volume = 1, rate = 1) {
    const s = SOUNDS[name];
    if (!this.ctx || this.paused || !s) return;
    let v = this.shots.get(name);
    if (!v) this.shots.set(name, (v = { live: 0, last: -1 }));
    const asked = now();
    if (v.live >= (s.max ?? 4) || (v.last >= 0 && asked - v.last < (s.gap ?? 0.03) * 1000)) return;
    v.last = asked; v.live++;
    this.load(s.file).then((snd) => {
      if (!snd || this.paused || now() - asked > 250) { v.live--; return; }     // too late to make sense
      const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
      src.buffer = snd.buffer; src.playbackRate.value = rate; g.gain.value = s.volume * volume;
      src.connect(g); g.connect(this.bus[s.bus]);
      src.onended = () => { v.live--; g.disconnect(); };
      src.start(0, snd.shot);
    }).catch(() => { v.live = Math.max(0, v.live - 1); });
  }

  click() { this.play('click'); }
  back() { this.play('back'); }
  deny() { this.play('denied'); }
  transition() { this.play('transition'); }
  count() { this.play('countdown'); }
  go() { this.play('go'); }
  lap() { this.play('lap'); }
  coin() { this.play('coin'); }
  unlockCar() { this.play('unlockCar'); }
  horn(near = 1, big = false) { this.play(big ? 'hornBig' : 'horn', clamp(near) ** 1.5, 0.94 + Math.random() * 0.14); }
  whoosh(near = 1, big = false) { this.play('passBy', clamp(near), (big ? 0.72 : 1) * (0.93 + Math.random() * 0.14)); }
  win() { this.play('victory'); }
  lose() { this.play('defeat'); }
  drift() { this.play('driftBonus'); }
  fire() { this.play('pulseFire', 1, 0.95 + Math.random() * 0.1); }
  zap(near = 1) { this.play('pulseHit', near, 0.92 + Math.random() * 0.16); }
  lock() { this.play('lock'); }
  coinUp(streak = 1) { this.play('coinPick', 1, 2 ** (Math.min(11, streak - 1) / 12)); } // a run of coins climbs the scale
  power() { this.play('powerUp'); }
  milestone() { this.play('milestone'); }
  objective(done = true) { this.play('objective', done ? 1 : 0.6, done ? 1 : 0.84); }
  checkpoint(clean = true) { this.play('checkpoint', clean ? 1 : 0.7, clean ? 1 : 0.84); }
  gear(up = true) { this.play('gearShift', up ? 1 : 0.7, (up ? 1 : 0.9) * (0.96 + Math.random() * 0.08)); }
  hit(force = 5) { this.play('collision', clamp(0.18 + force * 0.055), 1.12 - clamp(force / 40, 0, 0.25) + (Math.random() - 0.5) * 0.12); }

  // ---- voices in story scenes ----
  // Says one recorded line, stopping the last. `started` gets { length, loud(t) }: seconds, and how open the mouth is, 0 to 1.
  // It is never called when there is nothing to hear, and the scene then keeps to reading time.
  speak(file, started) {
    this.hush(); if (!file || !this.ctx || this.paused || this.vol.muted || !this.vol.voices) return false;
    const me = (this.voice = { src: null }), asked = now();
    this.load(file).then((snd) => {
      if (!snd || this.voice !== me || this.paused || now() - asked > 900) return; // moved on, or too late to match the picture
      const src = (me.src = this.ctx.createBufferSource()), t0 = this.ctx.currentTime, open = (snd.open ||= mouth(snd.buffer)); src.buffer = snd.buffer; src.connect(this.bus.voices); src.start();
      started?.({ length: snd.buffer.duration, at: () => this.ctx.currentTime - t0, loud: () => open[Math.floor((this.ctx.currentTime - t0) * 30)] || 0 });
    }).catch(() => {}); return true;
  }
  hush() { const v = this.voice; this.voice = null; try { v?.src?.stop(); } catch { /* already over */ } }
  // Music steps back while people talk
  scene(on) { this.duck = on ? 0.4 : 1; if (this.ctx) { const t = this.ctx.currentTime; this.bus.music.gain.setTargetAtTime(this.vol.music * this.duck, t, 0.3); this.bus.environment.gain.setTargetAtTime(this.vol.environment * (on ? 0.45 : 1), t, 0.4); } this.muffle(on ? 2600 : 0, 0.5); if (!on) this.hush(); }
  // ...and follows the mood of the line being spoken
  feel(mood) { const [duck, tone] = FEEL[mood] || [0.38, 2600]; this.duck = duck; if (this.ctx) this.bus.music.gain.setTargetAtTime(this.vol.music * duck, this.ctx.currentTime, 0.7); this.muffle(tone, 0.8); }
  // Close the music in to `tone` hertz, or open it up again. Used before the start, in slow motion and in scenes
  muffle(tone = 0, k = 0.12) { if (this.ctx) this.veil.frequency.setTargetAtTime(tone || OPEN, this.ctx.currentTime, k); }
  // Fetch lines before they are needed, and let go of all others
  voices(files) { for (const p of this.files.keys()) if (p.startsWith('voices/') && !files.includes(p)) this.files.delete(p); return Promise.all(files.map((p) => this.load(p))).catch(() => {}); }

  // ---- loops ----
  // A repeating sound with its own volume. It starts by itself once its file has arrived.
  loop(s, out, { volume = 0, fade = 0.05, offset = 0, file = s.file, loops = true, spare = null, onEnd = null } = {}) {
    const c = this.ctx, gain = c.createGain(), v = { gain, src: null, rate: 1, level: volume, dead: false };
    gain.gain.value = 0; gain.connect(out);
    this.load(file).then((snd) => snd || (spare && spare !== file ? this.load(spare) : null)).then((snd) => {
      if (!snd || v.dead) return;
      const src = c.createBufferSource(), t = c.currentTime;
      src.buffer = snd.buffer; src.loop = loops; src.loopStart = snd.start; src.loopEnd = snd.end; src.playbackRate.value = v.rate;
      src.connect(gain); src.onended = () => { gain.disconnect(); if (!v.dead) onEnd?.(); };
      src.start(0, snd.start + offset * (snd.end - snd.start));
      gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(v.level, t + fade);
      v.src = src; v.from = t + fade;
    }).catch(() => {});
    return v;
  }

  level(v, x, k = 0.05) {
    if (Math.abs(x - v.level) < 0.002 && (x || !v.level)) return;
    v.level = x;
    // Until the file has arrived, or while it fades in, only remember the number
    if (!v.src) return;
    const g = v.gain.gain, t = this.ctx.currentTime;
    if (t < v.from) { const at = g.value; g.cancelScheduledValues(t); g.setValueAtTime(at, t); v.from = 0; }
    g.setTargetAtTime(x, t, k);
  }

  speed(v, x) {
    if (Math.abs(x - v.rate) < 0.001) return;
    v.rate = x;
    v.src?.playbackRate.setTargetAtTime(x, this.ctx.currentTime, 0.025);
  }

  fadeOut(v, sec) {
    if (v.dead) return;
    v.dead = true;
    if (!v.src) { v.gain.disconnect(); return; }
    const g = v.gain.gain, t = this.ctx.currentTime, at = g.value;
    g.cancelScheduledValues(t); g.setValueAtTime(at, t); g.linearRampToValueAtTime(0, t + sec);
    try { v.src.stop(t + sec + 0.03); } catch { /* already over */ }
  }

  // ---- music ----
  // null, 'menu', 'race', 'victory', 'defeat', or { id: 'race', track: 'city' }
  playMusic(x) {
    let id = typeof x === 'string' ? x : x?.id;
    if (x && typeof x === 'object' && 'bpm' in x) id = 'race';
    const s = SOUNDS[MUSIC[id]];
    this.want = s ? { s, file: (id === 'race' && AUDIO_ASSETS.raceMusicByTrack[x?.track]) || s.file } : null;
    if (this.ctx) this.startTune(); else if (this.want) this.load(this.want.file);
  }

  startTune() {
    const w = this.want, old = this.tune;
    if (old && w && old.file === w.file && !old.over) return;
    if (old) { this.fadeOut(old.voice, MUSIC_FADE); this.tune = null; }
    // Asked for again while its last copy is still fading: cut that copy, so there are never two
    if (old && !old.over) this.leaving = [...this.leaving.slice(-3), old];
    if (w) for (const x of this.leaving) if (x.file === w.file) x.voice.gain.disconnect();
    if (!w) return;
    const tune = (this.tune = { file: w.file, over: false });
    tune.voice = this.loop(w.s, this.bus.music, { file: w.file, spare: w.s.file, volume: w.s.volume, fade: old ? MUSIC_FADE : 0.3, loops: w.s.loop, onEnd: () => { tune.over = true; } });
    // Decoded music is big (tens of MB), so phones only keep the last few pieces
    this.recent = this.recent.filter((f) => f !== w.file); this.recent.push(w.file);
    while (this.recent.length > KEEP_MUSIC) this.files.delete(this.recent.shift());
  }

  // ---- surroundings ----
  ambience(kind = null) {
    this.wantKind = AUDIO_ASSETS.ambience[kind] ? kind : null;
    if (this.ctx) this.startAmbience();
  }

  startAmbience() {
    const kind = this.wantKind;
    if ((this.amb?.kind ?? null) === kind) return;
    if (this.amb) for (const v of this.amb.voices) this.fadeOut(v, 0.8);
    this.amb = kind && { kind, voices: AUDIO_ASSETS.ambience[kind].filter((n) => SOUNDS[n]).map((n) => this.loop(SOUNDS[n], this.bus.environment, { volume: SOUNDS[n].volume, fade: 1.2, offset: 0.4 })) };
  }

  // ---- engine, tyres, rushing air: loops steered every frame ----
  // kind is the car's type as written in cars.js ("Muscle"), and is optional.
  startEngine(pitch = 1, kind) {
    this.wantEngine = [pitch, kind];
    if (!this.ctx || this.eng) return;
    const c = this.ctx, tone = c.createBiquadFilter(), v = {};
    tone.type = 'lowpass'; tone.frequency.value = 2500; tone.Q.value = 0.5; tone.connect(this.bus.engine);
    for (const n of ENGINE_LOOPS) v[n] = this.loop(SOUNDS[n], n.startsWith('engine') ? tone : this.bus[SOUNDS[n].bus]);
    this.gearbox.reset();
    this.eng = { v, tone, bright: 2500, pitch: pitch * (AUDIO_ASSETS.enginePitch[kind] ?? 1), load: 0, gear: 0, cut: 0, last: c.currentTime };
  }

  // car: the player's car. box: { gear, rpm } from a Gearbox; without it the manager keeps its own.
  engine(car, box) {
    const e = this.eng;
    if (!e || !car) return;
    const t = this.ctx.currentTime, dt = clamp(t - e.last, 0, 0.1), v = e.v;
    e.last = t;
    const b = Number.isFinite(box?.rpm) ? box : this.gearbox.update(car, dt), rpm = b.rpm, g = typeof b.gear === 'number' ? b.gear : 0;
    if (g !== e.gear) { if (g && e.gear) { this.gear(g > e.gear); if (g > e.gear) e.cut = 0.11; } e.gear = g; }
    e.cut = Math.max(0, e.cut - dt);
    const gas = e.cut ? 0 : clamp(+car.throttle || 0);
    e.load += (gas - e.load) * (1 - Math.exp(-dt * (gas > e.load ? 18 : 11)));

    // Idle melts into the pulling loops (middle, then high revs) or, off the gas, into the braking one
    const run = smooth((rpm - 1000) / 1500), high = smooth((rpm - 3900) / 2200) * Math.PI / 2, pull = Math.sqrt(0.06 + 0.94 * e.load) * run;
    this.engineLoop('engineIdle', Math.sqrt(1 - run * 0.98), rpm);
    this.engineLoop('engineAccel', pull * Math.cos(high), rpm);
    this.engineLoop('engineRev', pull * Math.sin(high), rpm);
    this.engineLoop('engineBraking', Math.sqrt(1 - e.load) * run, rpm);
    const bright = 1700 + rpm * 0.35 + e.load * 9000 + (car.boosting ? 3000 : 0);
    if (Math.abs(bright - e.bright) > 40) { e.bright = bright; e.tone.frequency.setTargetAtTime(bright, t, 0.05); }

    const speed = Math.abs(car.speed) || 0, x = Math.min(1.25, speed / (car.spec?.top || 60));
    // Tyres complain in a slide, and mutter when a grippy car is turned hard
    const turn = dt > 0 && e.h != null ? Math.abs(Math.atan2(Math.sin(car.h - e.h), Math.cos(car.h - e.h))) / dt * speed : 0; e.h = car.h; e.side = (e.side || 0) + (turn - (e.side || 0)) * Math.min(1, dt * 9);
    const slide = car.airT ? 0 : Math.max(clamp((Math.abs(car.slip || 0) - 0.1) * 2.6) * clamp(speed / 16), clamp((e.side - 19) / 26) * 0.42, car.braking && speed > 22 ? 0.3 : 0) * (car.offroad ? 0.35 : 1 - 0.8 * clamp(+car.loose || 0));
    this.level(v.skid, slide * SOUNDS.skid.volume, slide ? 0.05 : 0.09);
    this.speed(v.skid, 0.86 + 0.22 * x + 0.1 * slide);
    this.level(v.wind, x * x * 0.75 * SOUNDS.wind.volume, 0.15);
    this.speed(v.wind, 0.9 + 0.5 * x);
    const dirt = car.airT ? 0 : Math.max(clamp(+car.loose || 0), car.offroad ? 0.6 : 0) * clamp(speed / 26);   // stones under the tyres, more so in a slide
    this.level(v.gravel, dirt * (0.75 + 0.5 * clamp(Math.abs(car.slip || 0) * 2)) * SOUNDS.gravel.volume, 0.07);
    this.speed(v.gravel, 0.75 + 0.4 * x);
    this.level(v.boost, car.boosting ? SOUNDS.boost.volume : 0, car.boosting ? 0.05 : 0.14);
    this.speed(v.boost, 0.92 + 0.16 * x);
    this.level(v.scrape, car.scrape > 0 ? SOUNDS.scrape.volume * clamp(0.4 + speed / 50) : 0, 0.04);
  }

  engineLoop(name, amount, rpm) {
    const s = SOUNDS[name], v = this.eng.v[name];
    this.level(v, (amount < 0.01 ? 0 : amount) * s.volume, 0.035);
    this.speed(v, clamp(rpm / (s.rpm || 3500) * this.eng.pitch, 0.2, 4));
  }

  // In a tunnel the car's own noise comes back off the walls: two short echoes, side by side
  tunnel(on) {
    if (!this.ctx || !!on === !!this.inTunnel) return; this.inTunnel = !!on;
    if (!this.echo) { const c = this.ctx, g = (this.echo = c.createGain()); g.gain.value = 0; g.connect(this.master); for (const [sec, back] of [[0.061, 0.45], [0.097, 0.38]]) { const d = c.createDelay(0.2), f = c.createGain(); d.delayTime.value = sec; f.gain.value = back; this.bus.engine.connect(d); d.connect(f); f.connect(d); d.connect(g); } }
    this.echo.gain.setTargetAtTime(on ? 0.34 : 0, this.ctx.currentTime, on ? 0.06 : 0.2);
  }

  // Police siren: loud when they are close. 0 switches it off
  siren(near) {
    if (!this.ctx) return;
    if (!near) { if (this.sir) { this.fadeOut(this.sir, 0.5); this.sir = null; } return; }
    this.sir ||= this.loop(SOUNDS.siren, this.bus[SOUNDS.siren.bus], { volume: 0 });
    this.level(this.sir, near * SOUNDS.siren.volume, 0.2);
  }
  glass(near = 1) { this.play('glass', near, 0.92 + Math.random() * 0.16); }
  wreckage(kind) { if (kind === 'station') this.play('explosion'); this.play('wreckage', { sign: 0.5, drums: 0.6 }[kind] || 1, { sign: 1.35, drums: 1.15 }[kind] || 0.95 + Math.random() * 0.1); }
  // Into a roadblock: metal, glass and weight, by how hard. radio: a burst of police chatter. roadblock: air horn and tyres as they take up places
  crash(k = 0.5) { this.play('crashBig', 0.45 + 0.55 * k, 1.12 - 0.22 * k); if (k > 0.35) this.glass(0.6 + 0.4 * k); this.hit(8 + k * 22); }
  radio() { this.play('policeRadio', 1, 0.94 + Math.random() * 0.12); }
  roadblock() { this.play('roadblock', 1); this.radio(); }
  land(force = 6) { this.play('collision', clamp(0.1 + force * 0.04), 0.62 + Math.random() * 0.08); }

  stopEngine() {
    this.siren(0); this.tunnel(false);
    this.wantEngine = null;
    const e = this.eng;
    if (!e) return;
    this.eng = null;
    for (const n of ENGINE_LOOPS) this.fadeOut(e.v[n], 0.25);
  }
}

// How loud a voice is, thirty times a second, evened out to 0..1
function mouth(buffer) {
  const d = buffer.getChannelData(0), n = Math.round(buffer.sampleRate / 30), out = []; let top = 0.01;
  for (let i = 0; i < d.length; i += n) { let e = 0, k = 0; for (let j = i; j < Math.min(d.length, i + n); j += 4) { e += d[j] * d[j]; k++; } out.push(Math.sqrt(e / k)); top = Math.max(top, out.at(-1)); }
  return out.map((x) => clamp((x / top - 0.08) * 1.5));
}

// ---- finding the true ends of a loop ----
// MP3 adds a sliver of silence at both ends. Most encoders note its exact size in the first frame;
// some browsers cut it off themselves and some do not, so compare lengths to find out which happened.
export function mp3Marks(data) {
  const b = new Uint8Array(data);
  let p = 0;
  if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) p = 10 + ((b[6] & 127) << 21 | (b[7] & 127) << 14 | (b[8] & 127) << 7 | (b[9] & 127));
  if (b[p] !== 0xff || (b[p + 1] & 0xfe) !== 0xfa) return null;               // MPEG-1 layer III only
  const rate = [44100, 48000, 32000][(b[p + 2] >> 2) & 3], word = (i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
  let i = p + 4 + ((b[p + 3] >> 6) === 3 ? 17 : 32);
  const id = String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
  if ((id !== 'Info' && id !== 'Xing') || !rate) return null;
  const flags = word(i + 4);
  if (!(flags & 1)) return null;
  const total = word(i + 8) * 1152;
  i += 8 + 4 + (flags & 2 ? 4 : 0) + (flags & 4 ? 100 : 0) + (flags & 8 ? 4 : 0);
  if (b[i] !== 0x4c) return null;                                             // "LAME" or "Lavc": the ones that note it
  const delay = (b[i + 21] << 4) | (b[i + 22] >> 4), pad = ((b[i + 22] & 15) << 8) | b[i + 23], length = total - delay - pad;
  return length > 0 && delay + pad > 0 ? { rate, delay, pad, length } : null;
}

export function loopPoints(buffer, marks) {
  const n = buffer.length, sr = buffer.sampleRate, ch = [];
  for (let c = 0; c < buffer.numberOfChannels; c++) ch.push(buffer.getChannelData(c));
  let a = 0, z = n;
  const silent = (i) => ch.every((d) => Math.abs(d[i]) < 0.0015), most = Math.min(n >> 2, Math.round(sr * 0.15));
  while (a < most && silent(a)) a++;
  while (n - z < most && silent(z - 1)) z--;
  if (a >= most) a = 0;                                                       // quiet on purpose, not padding
  if (n - z >= most) z = n;
  const shot = a / sr;
  if (marks) {
    const extra = n * marks.rate / sr - marks.length, lead = marks.delay + 529;
    // [spare samples left in, where the sound starts]
    const cases = [[0, 0], [marks.pad - 529, 0], [marks.delay + marks.pad, lead], [marks.delay + marks.pad + 1152, lead + 1152]];
    const best = cases.reduce((p, q) => (Math.abs(q[0] - extra) < Math.abs(p[0] - extra) ? q : p));
    if (Math.abs(best[0] - extra) < 40) { a = Math.round(best[1] * sr / marks.rate); z = Math.min(n, a + Math.round(marks.length * sr / marks.rate)); }
  }
  // Ease away any small step between the last and first sample, which would click on every repeat
  const k = Math.min(Math.round(sr * 0.002), (z - a) >> 2);
  for (const d of ch) {
    const step = (d[z - 1] - d[a]) / 2;
    if (Math.abs(step) > 0.001) for (let i = 0; i < k; i++) { const w = step * (1 - i / k) ** 2; d[a + i] += w; d[z - 1 - i] -= w; }
  }
  return { start: a / sr, end: z / sr, shot };
}

export const audio = new GameAudio();
