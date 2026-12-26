// All sound is synthesised with Web Audio: no files to download.
const NOTE = (n) => 440 * 2 ** ((n - 69) / 12);

class GameAudio {
  constructor() { this.ctx = null; this.vol = { music: 0.6, sfx: 0.8 }; this.track = null; }

  // Must be called from a user gesture.
  unlock() {
    // iOS reports "interrupted" as well as "suspended" after calls or app switches
    if (this.ctx) { if (this.ctx.state !== 'running' && !this.muted) this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    // iOS 17+: play like a game or video would, even with the ring/silent switch on silent
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* unsupported */ }
    try {
      const c = (this.ctx = new AC());
      const comp = c.createDynamicsCompressor();
      comp.connect(c.destination);
      this.music = c.createGain(); this.sfx = c.createGain();
      this.music.connect(comp); this.sfx.connect(comp);
      const len = c.sampleRate, buf = (this.noise = c.createBuffer(1, len, len)), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.setVolumes(this.vol);
      this.ctx.resume().catch(() => {});
      if (this.want) this.playMusic(this.want);
    } catch { this.ctx = null; }
  }

  setVolumes(v) {
    this.vol = { music: v.music, sfx: v.sfx };
    if (!this.ctx) return;
    this.music.gain.setTargetAtTime(v.music * 0.5, this.ctx.currentTime, 0.05);
    this.sfx.gain.setTargetAtTime(v.sfx, this.ctx.currentTime, 0.05);
  }

  tone(freq, dur, { type = 'square', gain = 0.12, to = null, at = 0, out = this.sfx } = {}) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
  }

  burst(dur, { freq = 900, q = 0.8, gain = 0.3, type = 'lowpass', at = 0, out = this.sfx } = {}) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 0.8); s.stop(t + dur + 0.02);
  }

  click() { this.tone(520, 0.07, { type: 'triangle', gain: 0.16, to: 780 }); }
  back() { this.tone(520, 0.08, { type: 'triangle', gain: 0.14, to: 340 }); }
  deny() { this.tone(170, 0.16, { gain: 0.09, to: 120 }); }
  count() { this.tone(440, 0.22, { gain: 0.14 }); }
  go() { this.tone(880, 0.55, { gain: 0.16 }); this.tone(1320, 0.5, { gain: 0.06 }); }
  lap() { [659, 880].forEach((f, i) => this.tone(f, 0.2, { type: 'triangle', gain: 0.2, at: i * 0.09 })); }
  coin() { [988, 1319].forEach((f, i) => this.tone(f, 0.16, { gain: 0.07, at: i * 0.07 })); }
  unlockCar() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.28, { type: 'triangle', gain: 0.2, at: i * 0.09 })); }
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.4, { gain: 0.08, at: i * 0.12 })); }
  lose() { [392, 330, 262].forEach((f, i) => this.tone(f, 0.4, { type: 'triangle', gain: 0.18, at: i * 0.17 })); }
  drift() { this.tone(700, 0.13, { type: 'triangle', gain: 0.12, to: 1200 }); }
  hit(force) {
    const g = Math.min(0.7, 0.12 + force * 0.035);
    this.burst(0.28, { freq: 500 + force * 40, gain: g });
    this.burst(0.09, { freq: 2600, type: 'bandpass', gain: g * 0.6 });
    this.tone(120, 0.2, { type: 'sine', gain: g, to: 45 });
  }

  // ---- engine, tyres, wind: continuous voices steered every frame ----
  startEngine(pitch = 1) {
    if (!this.ctx || this.eng) return;
    const c = this.ctx, out = c.createGain(), lp = c.createBiquadFilter();
    out.gain.value = 0; lp.type = 'lowpass'; lp.Q.value = 2.5;
    const osc = [['sawtooth', 1, 0.5], ['sawtooth', 1.006, 0.35], ['square', 0.5, 0.4], ['sine', 0.25, 0.5]].map(([type, mul, gain]) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; g.gain.value = gain; o.connect(g).connect(lp); o.start();
      return { o, mul };
    });
    lp.connect(out).connect(this.sfx);
    const loop = (type, freq, q) => {
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.noise; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0;
      s.connect(f).connect(g).connect(this.sfx); s.start();
      return { s, f, g };
    };
    this.eng = { out, lp, osc, pitch, gear: 0, tyre: loop('bandpass', 1500, 5), wind: loop('lowpass', 500, 0.5), jet: loop('bandpass', 700, 0.8) };
  }

  engine(c) {
    const e = this.eng;
    if (!e) return;
    const t = this.ctx.currentTime, set = (p, v, k = 0.04) => p.setTargetAtTime(v, t, k);
    const x = Math.min(1.15, Math.abs(c.speed) / c.spec.top), gears = 5;
    // Hysteresis stops the gearbox hunting around a shift point
    const g = Math.min(gears - 1, Math.floor(x * gears + (x * gears < e.gear ? 0.15 : 0)));
    if (g !== e.gear) { if (g > e.gear) this.burst(0.07, { freq: 1200, gain: 0.05 }); e.gear = g; }
    const inGear = Math.max(0, x * gears - g), idleRev = c.speed < 2 && c.throttle ? 0.7 : 0;
    const rpm = 0.3 + Math.min(1, Math.max(inGear, idleRev)) * 0.55 + g * 0.06;
    for (const { o, mul } of e.osc) set(o.frequency, 165 * rpm * mul * e.pitch, 0.035);
    set(e.lp.frequency, 260 + rpm * (c.throttle ? 1500 : 500) + (c.boosting ? 900 : 0));
    set(e.out.gain, 0.055 + (c.throttle ? 0.07 : 0.015) + (c.boosting ? 0.02 : 0));
    const sq = Math.min(1, Math.max(0, Math.abs(c.slip) - 0.1) * 2.4) * Math.min(1, Math.abs(c.speed) / 18);
    set(e.tyre.g.gain, sq * 0.2 + (c.scrape > 0 ? 0.12 : 0));
    set(e.tyre.f.frequency, 1150 + Math.abs(c.speed) * 13);
    set(e.wind.g.gain, x * x * 0.1 + (c.offroad ? Math.min(0.2, Math.abs(c.speed) * 0.01) : 0));
    set(e.jet.g.gain, c.boosting ? 0.32 : 0, 0.07);
  }

  stopEngine() {
    const e = this.eng;
    if (!e) return;
    this.eng = null;
    const t = this.ctx.currentTime;
    for (const g of [e.out, e.tyre.g, e.wind.g, e.jet.g]) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.05); }
    for (const n of [...e.osc.map((x) => x.o), e.tyre.s, e.wind.s, e.jet.s]) n.stop(t + 0.4);
  }

  mute(on) { this.muted = on; if (this.ctx) on ? this.ctx.suspend() : this.ctx.resume().catch(() => {}); }

  // ---- music: a tiny step sequencer ----
  playMusic(def) {
    this.want = def;
    if (!this.ctx || this.playing === def) return;
    clearInterval(this.timer);
    this.playing = def;
    if (!def) return;
    let step = 0, next = this.ctx.currentTime + 0.1;
    const len = 60 / def.bpm / 4;
    this.timer = setInterval(() => {
      if (this.ctx.state !== 'running') return;
      if (next < this.ctx.currentTime - 0.3) next = this.ctx.currentTime + 0.05;
      while (next < this.ctx.currentTime + 0.18) { this.playStep(def, step++, next - this.ctx.currentTime); next += len; }
    }, 60);
  }

  playStep(def, n, at) {
    if (at < 0) at = 0;
    const i = n % 16, bar = Math.floor(n / 16), root = def.root + def.prog[bar % 4], out = this.music, calm = def.calm;
    if (!calm && i % 4 === 0) this.tone(130, 0.2, { type: 'sine', gain: 0.75, to: 40, at, out });
    if (calm && i % 8 === 0) this.tone(110, 0.2, { type: 'sine', gain: 0.4, to: 42, at, out });
    if (i % 8 === 4) this.burst(0.15, { freq: 1700, type: 'bandpass', gain: calm ? 0.16 : 0.36, at, out });
    if (i % 2 === 0) this.burst(i % 4 === 2 ? 0.09 : 0.03, { freq: 7500, type: 'highpass', gain: calm ? 0.07 : 0.13, at, out });
    const bass = calm ? [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0] : [1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 2];
    if (bass[i]) this.tone(NOTE(root + (bass[i] === 2 ? 12 : 0)), 0.17, { type: 'sawtooth', gain: 0.2, at, out });
    const minor = [0, 7, 12, 15, 19, 15, 12, 7];
    if (bar % 8 >= (calm ? 0 : 2) && (calm ? i % 4 === 2 : i % 2 === 1 || i === 0)) this.tone(NOTE(root + 24 + minor[(n * 3) % 8]), 0.16, { type: 'square', gain: 0.045, at, out });
    if (i === 0) for (const k of [12, 15, 19]) this.tone(NOTE(root + k), len16(def) * 14, { type: 'triangle', gain: 0.07, at, out });
  }
}
const len16 = (d) => 60 / d.bpm / 4;

export const MENU_MUSIC = { bpm: 92, root: 38, prog: [0, 3, -4, -2], calm: true };
export const audio = new GameAudio();
