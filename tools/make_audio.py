#!/usr/bin/env python3
"""Makes every sound file in public/assets/audio from scratch (needs python3, numpy and ffmpeg).

    python3 tools/make_audio.py                 make everything
    python3 tools/make_audio.py --only collision,wind   make only those
    python3 tools/make_audio.py --check         measure the finished files

It OVERWRITES files of the same name, so do not run it over sounds you replaced by hand
(or name only the ones you want). Set FFMPEG=/path/to/ffmpeg to use another ffmpeg.

Loops are built "in a circle": notes that run past the end wrap to the start, and every filter and
reverb is a circular convolution, so the end flows into the beginning with nothing to hide.
"""
import os, signal, subprocess, sys, time, wave
from functools import lru_cache
import numpy as np

SR = 44100
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'assets', 'audio')
TMP = os.environ.get('AUDIO_TMP', '/private/tmp/claude-501/s/122389799607/scratchpad/audio')
FFMPEG = os.environ.get('FFMPEG', 'ffmpeg')
TAU = 2 * np.pi

# ------------------------------------------------------------------ filters (all circular)
@lru_cache(4)
def freqs(n): return np.maximum(np.fft.rfftfreq(n, 1 / SR), 1e-3)
def lp(f, fc, q=0.707): r = f / fc; return 1 / (1 - r * r + 1j * r / q)
def hp(f, fc, q=0.707): r = f / fc; return -r * r / (1 - r * r + 1j * r / q)
def bp(f, fc, q=1.0): r = f / fc; return (1j * r / q) / (1 - r * r + 1j * r / q)
def peak(f, fc, q, gain): return 1 + (gain - 1) * bp(f, fc, q)
def shelf(f, fc, gain): return 1 + (gain - 1) * (1j * f / fc) / (1 + 1j * f / fc)   # high shelf
def low(f, fc, gain): return 1 + (gain - 1) / (1 + 1j * f / fc)                      # low shelf
def delay(f, sec): return np.exp(-1j * TAU * f * sec)

def filt(x, h):
    n = x.shape[-1]
    X = np.fft.rfft(x); X *= h(freqs(n)).astype(X.dtype); return np.fft.irfft(X, n)
def LP(x, fc, q=0.707): return filt(x, lambda f: lp(f, fc, q))
def HP(x, fc, q=0.707): return filt(x, lambda f: hp(f, fc, q))
def BP(x, fc, q=1.0): return filt(x, lambda f: bp(f, fc, q))

def conv(x, ir):
    """Circular convolution; pad x first for a one-shot."""
    n = x.shape[-1]
    k = np.zeros(ir.shape[:-1] + (n,), x.dtype); m = min(n, ir.shape[-1]); k[..., :m] = ir[..., :m]
    return np.fft.irfft(np.fft.rfft(x) * np.fft.rfft(k), n)

def sweep(x, fc, q=0.707, kind=lp, steps=8):
    """Moving filter: blends a ladder of fixed ones, following the cutoff curve fc (Hz, per sample)."""
    lo, hi = np.log(fc.min()), np.log(fc.max() + 1e-6)
    if hi - lo < 0.02: return filt(x, lambda f: kind(f, float(fc[0]), q))
    X, f, n = np.fft.rfft(x), freqs(x.shape[-1]), x.shape[-1]
    pos = (np.log(fc) - lo) / (hi - lo) * (steps - 1)
    out = np.zeros_like(x)
    for k in range(steps):
        w = np.maximum(0, 1 - np.abs(pos - k)).astype(x.dtype)
        out += w * np.fft.irfft(X * kind(f, np.exp(lo + (hi - lo) * k / (steps - 1)), q).astype(X.dtype), n)
    return out

def drift(rng, n, rate):
    """Smooth random curve around 0 (about +-1) that joins up with itself; rate = wobbles per second."""
    f = np.fft.rfftfreq(n, 1 / SR); m = f <= rate; m[0] = False
    if m.sum() < 1: m[1] = True
    X = np.zeros(len(f), complex); k = int(m.sum())
    X[m] = rng.normal(size=k) + 1j * rng.normal(size=k)
    y = np.fft.irfft(X, n); return y / (np.std(y) * 1.6 + 1e-12)

def noise(rng, n, ch=None): return rng.normal(size=n if ch is None else (ch, n))
def pink(rng, n, ch=None): return norm(filt(noise(rng, n, ch), lambda f: 1 / np.sqrt(np.maximum(f, 25) / 25)))
def norm(x): return x / (np.sqrt(np.mean(x * x)) + 1e-12)
def secs(s): return good(int(round(s * SR)))
@lru_cache(None)
def good(n):
    """Nearest length built from 2, 3, 5 and 7: FFTs of those are many times faster."""
    def smooth(k):
        for p in (2, 3, 5, 7):
            while k % p == 0: k //= p
        return k == 1
    if n < 8: return n
    return next(n + s * d for d in range(n) for s in (1, -1) if smooth(n + s * d))
def tline(n): return np.arange(n) / SR
def db(x): return 10 ** (x / 20)

# ------------------------------------------------------------------ level, limiter, files
def loudness(x):
    """Close to LUFS: K-weighted, gated 400 ms blocks. Short sounds use their loudest block."""
    x = np.atleast_2d(x); w = max(1, secs(0.4)); m = x.shape[-1]; pad = np.pad(x, ((0, 0), (0, good(m + w + w // 2) - m)))
    y = filt(pad, lambda f: hp(f, 38, 0.5) * shelf(f, 1500, db(4)))
    p = np.cumsum((y * y).sum(0)); hop = secs(0.1)
    e = p[w::hop] - p[:-w:hop]; e = np.maximum(e / w, 1e-12)
    if x.shape[-1] < secs(3): return -0.691 + 10 * np.log10(e.max())
    e = e[e > 10 ** ((-70 + 0.691) / 10)]; g = e[e > e.mean() * 0.1]
    return -0.691 + 10 * np.log10(g.mean())

def limit(x, ceil=0.8, circular=True):
    """Look-ahead limiter: finds peaks, turns down smoothly around them."""
    x = np.atleast_2d(x); n = x.shape[-1]; B = 64; m = -(-n // B)
    a = np.zeros(m * B); a[:n] = np.abs(x).max(0); p = a.reshape(m, B).max(1)
    g = np.minimum(1, ceil / np.maximum(p, 1e-9))
    g = np.min([np.roll(g, k) for k in range(-8, 9)], 0)
    w = np.hanning(15)[1:-1]; w /= w.sum(); g = sum(np.roll(g, k - 6) * w[k] for k in range(13))
    t = (np.arange(m) + 0.5) * B
    y = x * np.interp(np.arange(n), t, g, period=m * B if circular else None)
    return np.clip(y, -ceil, ceil)

def master(x, target, ceil=0.8, circular=True):
    x = np.atleast_2d(x); x = filt(x, lambda f: hp(f, 22, 0.6)) if circular else x - x.mean(-1, keepdims=True)
    for _ in range(3): x = limit(x * db(target - loudness(x)), ceil, circular)
    return x

def fade(x, a=0.001, b=0.02):
    x = np.atleast_2d(x).copy(); na, nb = max(1, secs(a)), max(1, secs(b))
    x[:, :na] *= np.linspace(0, 1, na); x[:, -nb:] *= np.linspace(1, 0, nb) ** 2; return x

def save(name, x, rate):
    x = np.atleast_2d(x); os.makedirs(os.path.dirname(os.path.join(OUT, name)), exist_ok=True); os.makedirs(TMP, exist_ok=True)
    wav = os.path.join(TMP, os.path.basename(name) + '.wav')
    with wave.open(wav, 'wb') as w:
        w.setnchannels(x.shape[0]); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((np.clip(x.T, -1, 1) * 32767).round().astype('<i2').tobytes())
    subprocess.run([FFMPEG, '-y', '-v', 'error', '-i', wav, '-c:a', 'libmp3lame', '-b:a', f'{rate}k', '-map_metadata', '-1', os.path.join(OUT, name + '.mp3')], check=True, timeout=60)

def room(rng, rt=1.6, pre=0.015, bright=0.5, n=None):
    """Made-up stereo room: decaying noise whose treble dies first, plus a few early echoes."""
    n = n or secs(rt * 1.25); t = tline(n); ir = np.zeros((2, n)); w = noise(rng, n, 2)
    for lo, hi, k in ((90, 350, 1.0), (350, 1400, 0.95), (1400, 5000, 0.35 + 0.5 * bright), (5000, 12000, 0.15 + 0.35 * bright)):
        ir += filt(w, lambda f: hp(f, lo) * lp(f, hi)) * 10 ** (-3 * t / (rt * k))
    ir *= 1 - np.exp(-t / 0.012)
    for _ in range(9): ir[rng.integers(2), secs(rng.uniform(0.004, 0.06))] += rng.uniform(2, 6) * rng.choice([-1, 1])
    ir = np.concatenate([np.zeros((2, secs(pre))), ir], 1); return ir / np.sqrt((ir ** 2).sum(-1, keepdims=True))

# ------------------------------------------------------------------ oscillators and drums
def hz(m): return 440 * 2 ** ((np.asarray(m, float) - 69) / 12)

def saw(ph, dt):
    """Band-limited sawtooth (polyBLEP) from phase in cycles."""
    p = ph % 1; y = 2 * p - 1
    a = p < dt; u = p[a] / (dt[a] if np.ndim(dt) else dt); y[a] -= 2 * u - u * u - 1
    b = p > 1 - dt; u = (p[b] - 1) / (dt[b] if np.ndim(dt) else dt); y[b] -= u * u + 2 * u + 1
    return y

def saws(rng, m, n, cents=12, voices=7, spread=0.8):
    """Stereo stack of slightly out-of-tune saws."""
    t = np.arange(n); out = np.zeros((2, n))
    for c, pan in zip(np.linspace(-1, 1, voices), rng.permutation(np.linspace(-spread, spread, voices))):
        dt = hz(m + c * cents / 100) / SR; s = saw(rng.random() + t * dt, dt)
        out += np.outer([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)], s)
    return out / np.sqrt(voices)

def adsr(n, a, d, s, r):
    t = tline(n); e = np.minimum(1, t / max(a, 1e-4)) * (s + (1 - s) * np.exp(-np.maximum(0, t - a) / d))
    k = min(n, max(1, secs(r))); e[-k:] *= np.cos(np.linspace(0, np.pi / 2, k)) ** 2; return e

def put(buf, x, at, g=1.0, pan=None):
    """Add a sound at a sample position; anything past the end wraps to the start."""
    n = buf.shape[-1]; at = int(at) % n
    if pan is not None: x = np.outer([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)], x)
    k = 0
    while k < x.shape[-1]:
        m = min(n - at, x.shape[-1] - k); buf[..., at:at + m] += g * x[..., k:k + m]; k += m; at = 0

def kick(rng, soft=False):
    n = secs(0.38); t = tline(n); f = 47 + 120 * np.exp(-t / 0.028) + (0 if soft else 260) * np.exp(-t / 0.006)
    y = np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t / 0.13) * np.minimum(1, (n - 1 - np.arange(n)) / secs(0.06))
    y += 0.25 * HP(noise(rng, n) * np.exp(-t / 0.004), 1800) * (0.35 if soft else 1)
    return np.tanh(y * (1.2 if soft else 2.2)) * 0.9

def snare(rng, soft=False):
    n = secs(0.42); t = tline(n); w = noise(rng, n, 2)
    body = np.sin(TAU * np.cumsum(178 + 90 * np.exp(-t / 0.012)) / SR) * np.exp(-t / 0.07)
    rattle = filt(w, lambda f: hp(f, 1300) * peak(f, 4200, 0.8, 1.8) * lp(f, 11000)) * (0.75 * np.exp(-t / 0.075) + 0.2 * np.exp(-t / 0.18))
    clap = sum(np.exp(-np.maximum(0, t - d) / 0.012) * (t >= d) for d in (0, 0.011, 0.021)) + 0.8 * np.exp(-np.maximum(0, t - 0.03) / 0.07) * (t >= 0.03)
    y = body * 0.8 + rattle * 0.42 + filt(noise(rng, n, 2), lambda f: bp(f, 1500, 1.1)) * clap * (0.25 if soft else 0.55)
    return np.tanh(y * 1.4) * 0.7 * np.minimum(1, (n - 1 - np.arange(n)) / secs(0.05))

def hat(rng, decay=0.035, n=None):
    n = n or secs(min(0.5, decay * 7)); t = tline(n)
    metal = sum(np.sign(np.sin(TAU * f * t + rng.random() * 6)) for f in (3240, 4160, 5434, 5866, 6810, 7920)) / 6
    y = filt(np.stack([metal + 0.8 * noise(rng, n), metal + 0.8 * noise(rng, n)]), lambda f: hp(f, 7000, 0.9) * lp(f, 14000))
    return y * np.exp(-t / decay) * np.minimum(1, (n - 1 - np.arange(n)) / 200)

def crash(rng, dur=2.6):
    n = secs(dur); t = tline(n); y = noise(rng, n, 2)
    y = filt(y, lambda f: hp(f, 2500) * lp(f, 12500)) * np.exp(-t / 0.55)
    for _ in range(26): y += np.outer(rng.uniform(0.3, 1, 2), np.sin(TAU * rng.uniform(2200, 9000) * t + rng.random() * 6)) * 0.05 * np.exp(-t / rng.uniform(0.2, 0.9))
    return y * 0.5 * np.minimum(1, t / 0.002) * np.minimum(1, (n - 1 - np.arange(n)) / secs(0.3))

def tom(rng, f0):
    n = secs(0.4); t = tline(n)
    return np.tanh(1.6 * (np.sin(TAU * np.cumsum(f0 * (1 + 0.7 * np.exp(-t / 0.03))) / SR) * np.exp(-t / 0.12) + 0.2 * LP(noise(rng, n), 3000) * np.exp(-t / 0.02))) * 0.7 * np.minimum(1, (n - 1 - np.arange(n)) / 1500)

def bell(f, dur, ratio=3.5, idx=2.0, dec=0.35, trem=0):
    """Two-operator FM: electric piano, bells, soft beeps."""
    n = secs(dur); t = tline(n); m = np.sin(TAU * f * ratio * t) * idx * np.exp(-t / (dec * 0.35))
    return np.sin(TAU * f * t + m) * np.exp(-t / dec) * np.minimum(1, t / 0.002) * (1 + trem * np.sin(TAU * 4.6 * t)) * np.minimum(1, (n - 1 - np.arange(n)) / secs(min(0.05, dur / 4)))

def echo(x, step, fb=0.45, taps=6, tone=3500):
    """Ping-pong delay, darker with each repeat, wrapping round the loop."""
    n = x.shape[-1]; X = np.fft.rfft(x); f = freqs(n); one = (lp(f, tone) * delay(f, int(step) / SR) * fb).astype(X.dtype)
    Y = np.zeros_like(X); cur = X
    for _ in range(taps): cur = cur[::-1] * one; Y += cur
    return np.fft.irfft(Y, n)

def add(a, b, g):
    a = a.copy(); m = min(len(a), len(b)); a[:m] += g * b[:m]; return a

class Song:
    def __init__(s, seed, step, bars, tail=0):
        s.rng = np.random.default_rng(seed); s.step = step; s.bars = bars; s.n = step * 16 * bars if not tail else good(step * 16 * bars + secs(tail)); s.kicks = []
    def bus(s): return np.zeros((2, s.n), np.float32)      # single precision: half the memory, twice as fast
    def at(s, bar, step=0): return (bar * 16 + step) * s.step
    def pump(s, depth=0.7, rel=0.3):
        """Sidechain: a volume curve that ducks on each kick."""
        g = np.ones(s.n); n = secs(rel); x = np.linspace(0, 1, n); dip = 1 - depth * (1 - x * x * (3 - 2 * x))
        for k in s.kicks:
            i = np.arange(k, k + n) % s.n; g[i] = np.minimum(g[i], dip)
        return LP(g, 180).astype(np.float32)
    def curve(s, pts):
        """Automation from (bar, value) points, log-interpolated."""
        b, v = zip(*pts); return np.exp(np.interp(np.arange(s.n) / (16 * s.step), b, np.log(v))).astype(np.float32)
    def riser(s, bar, bars, g):
        n = int(bars * 16 * s.step); x = np.linspace(0, 1, n); y = noise(s.rng, n, 2) * x ** 2
        return sweep(y, 400 * 25 ** x, 1.6, bp) * g, s.at(bar)

# ------------------------------------------------------------------ music
def race_music():
    s = Song(11, 5292, 48); r, st = s.rng, s.step                       # 5292 samples per 16th = 125 bpm
    Fm, Db, Ab, Eb, C, Bbm = (29, (53, 56, 60, 63)), (25, (53, 56, 60, 61)), (32, (51, 56, 60, 63)), (27, (51, 55, 58, 65)), (24, (52, 55, 58, 60)), (34, (53, 58, 61, 65))
    chords = [Fm, Fm, Db, Eb] * 4 + [Fm, Ab, Eb, Db] * 2 + [Db, Eb, Fm, Fm, Db, Eb, Ab, C] + [Bbm, Bbm, C, C] + [Fm, Ab, Eb, Db] * 2 + [Fm, Fm, Db, Eb]
    part = lambda b: 'intro' if b < 8 else 'groove' if b < 16 else 'hook' if b < 24 else 'break' if b < 32 else 'build' if b < 36 else 'drop' if b < 44 else 'outro'
    K, S, H, O, CR = kick(r), snare(r), [hat(r, 0.022) for _ in range(5)], hat(r, 0.13), crash(r)
    drums, tops, verb = s.bus(), s.bus(), s.bus()
    for b in range(48):
        p = part(b); last = b % 8 == 7
        kicks = {'break': [0] if b % 2 == 0 else [], 'build': [0, 4, 8, 12]}.get(p, [0, 4, 8, 12] + ([14] if b % 4 == 3 else []) + ([7] if p in ('hook', 'drop') and b % 2 else []))
        if b == 35: kicks = [0, 4]
        for i in kicks: put(drums, np.stack([K, K]), s.at(b, i), 1.0); s.kicks.append(s.at(b, i))
        if p == 'build':
            for i in range(0, 16, 4 if b < 33 else 2 if b < 34 else 1): put(drums, S, s.at(b, i), 0.25 + 0.4 * ((b - 32) * 16 + i) / 64)
        elif p != 'break' and not (p == 'intro' and b < 4):
            for i in (4, 12): put(drums, S, s.at(b, i), 0.8); put(verb, S, s.at(b, i), 0.35)
            for i in ((7, 15) if b % 2 else (10,)): put(drums, S, s.at(b, i), 0.12)
        elif p == 'break' and b >= 28: put(drums, S, s.at(b, 8), 0.5); put(verb, S, s.at(b, 8), 0.7)
        if last and p != 'break':
            for i, f in ((10, 175), (11, 175), (12, 130), (13, 130), (14, 95), (15, 95)): put(drums, tom(r, f), s.at(b, i), 0.55, (175 - f) / 90 - 0.4)
        if p not in ('break',) or b >= 28:
            for i in range(16):
                v = (0.9, 0.35, 0.62, 0.42)[i % 4] * r.uniform(0.8, 1.1) * (0.55 if p in ('intro', 'break', 'build') else 0.85)
                put(tops, H[r.integers(5)], s.at(b, i) + (st * 0.06 if i % 2 else 0), v * 0.5)
            if p in ('groove', 'hook', 'drop', 'outro'):
                for i in (2, 6, 10, 14): put(tops, O, s.at(b, i), 0.5)
        if b in (0, 8, 16, 20, 24, 36, 40, 44): put(tops, CR, s.at(b), 0.75); put(verb, CR, s.at(b), 0.2)
    for bar, bars, g in ((14, 2, 0.35), (32, 4, 0.6), (46, 2, 0.35)): y, a = s.riser(bar, bars, g); put(tops, y, a)
    n = secs(1.6); t = tline(n); boom = np.sin(TAU * np.cumsum(38 + 50 * np.exp(-t / 0.12)) / SR) * np.exp(-t / 0.45) * np.linspace(1, 0, n)
    for b in (16, 24, 36): put(drums, np.stack([boom, boom]), s.at(b), 0.5)

    # Bass: rolling 16ths between the kicks, growling saws over a clean sub
    bass, sub, env = s.bus(), np.zeros(s.n, np.float32), np.zeros(s.n, np.float32)
    roll = {'intro': '..x...x...x...xx', 'groove': '.xxx.xxo.xxx.xox', 'hook': '.xxx.xxo.xxx.oxx', 'drop': '.xox.xxo.xxo.xox', 'break': '', 'build': 'x.x.x.x.x.x.x.x.', 'outro': '.xxx.xxo.xxx.xox'}
    for b in range(48):
        root = chords[b][0]
        for i, ch in enumerate(roll[part(b)]):
            if ch == '.': continue
            m = root + (12 if ch == 'o' else 0) + (12 if root < 27 else 0); n = int(st * 0.92); e = adsr(n, 0.003, 0.12, 0.6, 0.012)
            f = hz(m) / SR; tt = np.arange(n)
            put(bass, saws(r, m + 12, n, 9, 3, 0.5) * e + 0.6 * saw(tt * f, f) * e, s.at(b, i), 0.5)
            put(sub, np.sin(TAU * f * tt) * adsr(n, 0.006, 0.3, 0.9, 0.02), s.at(b, i), 0.8)
            put(env, np.exp(-tt / SR / 0.07) * r.uniform(0.75, 1.1), s.at(b, i))
        if part(b) == 'break':
            n = 16 * st; put(sub, np.sin(TAU * hz(root + 12) * tline(n)) * adsr(n, 0.05, 1.5, 0.7, 0.2), s.at(b), 0.5)
    base = s.curve([(0, 240), (8, 420), (16, 520), (24, 420), (32, 300), (35.9, 1500), (36, 650), (44, 520), (48, 240)])
    bass = np.tanh(sweep(bass, base * (1 + 4.5 * np.clip(env, 0, 1.2)), 1.3) * 1.5) * 0.7
    bass = filt(bass, lambda f: hp(f, 95) * peak(f, 900, 1, 1.5))

    # Pads: wide chords that open and close through the song
    pad = s.bus()
    for b in range(48):
        p = part(b); g = {'intro': 0.5, 'groove': 0.55, 'hook': 0.8, 'break': 1.0, 'build': 0.8, 'drop': 0.95, 'outro': 0.55}[p]
        n = 16 * st + secs(0.12); e = adsr(n, 0.05, 2.5, 0.85, 0.16)
        for m in chords[b][1]: put(pad, saws(r, m, n, 14, 7, 1.0) * e, s.at(b), 0.17 * g)
        if p in ('hook', 'drop'):
            for m in chords[b][1][1:]: put(pad, saws(r, m + 12, n, 16, 5, 1.0) * e, s.at(b), 0.09 * g)
    pad = sweep(pad, s.curve([(0, 500), (8, 900), (15, 1700), (16, 3800), (24, 3000), (25, 900), (31, 2600), (32, 1200), (35.9, 7000), (36, 5000), (44, 3000), (45, 1000), (48, 500)]), 0.8)
    pad = HP(pad, 190)

    # Arpeggio: glassy plucks bouncing left and right
    arp = s.bus()
    for b in range(48):
        p = part(b); g = {'intro': 0.75, 'groove': 0.6, 'hook': 0.45, 'break': 0.9, 'build': 0.8, 'drop': 0.5, 'outro': 0.7}[p]
        tones = [m + o for o in (12, 24) for m in chords[b][1][:3]]
        for i in range(16):
            if p == 'break' and b < 28 and i % 2: continue
            m = tones[(0, 2, 4, 1, 3, 5, 2, 4)[(i + b * 2) % 8]]; n = secs(0.3); f = hz(m) / SR; tt = np.arange(n)
            y = (saw(tt * f, f) * 0.6 + saw(tt * f * 1.004 + 0.3, f) * 0.6) * np.exp(-tt / SR / 0.075) * np.linspace(1, 0, n)
            put(arp, y, s.at(b, i), g * (0.36 if i % 4 == 0 else 0.26) * r.uniform(0.85, 1.1), 0.55 * np.sin(i * 1.9))
    arp = sweep(HP(arp, 300), s.curve([(0, 1300), (7.9, 3200), (8, 2000), (16, 4500), (24, 1500), (35.9, 7500), (36, 4500), (47, 1800), (48, 1300)]), 1.4)
    arp += 0.6 * echo(arp, st * 3, 0.5, 5, 4200)

    # Lead: one singing line in the hook, doubled an octave up in the drop
    hook = [(0, 3, 72), (3, 3, 72), (6, 2, 75), (8, 4, 72), (12, 2, 68), (14, 2, 70), (16, 6, 72), (22, 2, 68), (24, 4, 63), (28, 2, 68), (30, 2, 70),
            (32, 3, 70), (35, 3, 70), (38, 2, 72), (40, 4, 70), (44, 4, 67), (48, 6, 68), (54, 2, 65), (56, 4, 68), (60, 2, 70), (62, 2, 72)]
    alt = hook[:16] + [(48, 6, 77), (54, 2, 75), (56, 4, 73), (60, 4, 72)]
    tease = [(0, 3, 72), (3, 3, 72), (6, 8, 75), (32, 3, 70), (35, 3, 72), (38, 8, 68)]
    slow = [(0, 12, 77), (12, 4, 75), (16, 16, 75), (32, 12, 72), (44, 4, 68), (48, 14, 72)]
    lead = s.bus()
    for b0, notes, g, oc in ((12, tease, 0.5, 0), (16, hook, 0.8, 0), (20, alt, 0.8, 0), (24, slow, 0.45, 0), (28, slow, 0.55, 0), (36, hook, 0.8, 1), (40, alt, 0.85, 1)):
        prev = None
        for a, d, m in notes:
            n = int(d * st * 0.96) + secs(0.05); t = tline(n)
            glide = (prev - m if prev else 0) * np.exp(-t / 0.018); vib = 0.16 * np.sin(TAU * 5.4 * t) * np.clip((t - 0.18) / 0.2, 0, 1)
            for o, og in ((0, 1.0),) + (((12, 0.4), (-5 if m % 12 in (0, 7) else -4, 0.0)) if oc else ()):
                if not og: continue
                for det, pan in ((-9, -0.5), (0, 0), (8, 0.5)):
                    f = hz(m + o + glide + vib + det / 100) / SR
                    put(lead, saw(r.random() + np.cumsum(f), f) * adsr(n, 0.008, 0.4, 0.75, 0.05), s.at(b0, a), 0.2 * g * og, pan)
            prev = m
    lead = np.tanh(filt(lead, lambda f: hp(f, 280) * lp(f, 4800, 0.9) * peak(f, 1700, 0.8, 1.4)) * 2) * 0.5
    lead += 0.5 * echo(lead, st * 3, 0.45, 5, 3000)

    wet = conv(verb + 0.35 * pad + 0.45 * arp + 0.5 * lead + 0.05 * tops, room(r, 2.2, 0.025, 0.5)); wet = HP(wet, 260)
    P, P2 = s.pump(0.75, 0.33), s.pump(0.45, 0.25)
    mix = drums * 0.92 + tops * 0.3 + (sub * 0.42 + bass * 0.5) * P + pad * 0.62 * P + arp * 0.34 * P2 + lead * 0.42 * P2 + wet * 0.3 * P2
    mix = filt(mix, lambda f: hp(f, 32) * low(f, 170, 0.42) * shelf(f, 5000, 1.5) * peak(f, 320, 0.8, 0.88))
    save('music/race-music', master(np.tanh(mix * 0.9), -15), 160)

def menu_music():
    s = Song(23, 7200, 24); r, st = s.rng, s.step                       # 92 bpm
    Dm, Bb, F, C, Gm, Am = (38, (57, 60, 64, 65)), (34, (57, 58, 62, 65)), (41, (55, 57, 60, 64)), (36, (55, 57, 62, 64)), (43, (57, 58, 62, 65)), (45, (55, 57, 60, 64))
    chords = [Dm, Bb, F, C] * 4 + [Gm, Am, Bb, C, Gm, Am, Bb, C]
    K, S, H, O = kick(r, True), snare(r, True), [hat(r, 0.02) for _ in range(4)], hat(r, 0.09)
    drums, tops, verb = s.bus(), s.bus(), s.bus()
    for b in range(24):
        if b >= 4:
            for i in (0, 7, 10) if b % 2 else (0, 10): put(drums, np.stack([K, K]), s.at(b, i), 0.9 if i == 0 else 0.6); s.kicks.append(s.at(b, i))
            put(drums, S, s.at(b, 8), 0.6); put(verb, S, s.at(b, 8), 0.45)
        if b >= 2:
            for i in range(0, 16, 1 if b >= 8 else 2): put(tops, H[r.integers(4)], s.at(b, i) + (st * 0.16 if i % 2 else 0), (0.5, 0.18, 0.34, 0.2)[i % 4] * r.uniform(0.75, 1.1))
            if b >= 8: put(tops, O, s.at(b, 14), 0.4)
    pad, ep, sub, pl, ld = s.bus(), s.bus(), np.zeros(s.n, np.float32), s.bus(), s.bus()
    for b in range(24):
        root, ch = chords[b]; n = 16 * st + secs(0.5)
        for m in ch: put(pad, saws(r, m, n, 11, 7, 1.0) * adsr(n, 0.35, 3, 0.85, 0.5), s.at(b), 0.16)
        for a, g in ((0, 1), (6, 0.55), (11, 0.4)) if b % 2 == 0 else ((0, 1), (10, 0.5)):
            for k, m in enumerate(ch): put(ep, add(bell(hz(m), 2.6, 1.0, 1.5 * g, 1.0, 0.12), bell(hz(m), 0.6, 14, 0.8, 0.09), 0.12), s.at(b, a) + k * secs(0.008), 0.22 * g, -0.45 + 0.3 * k)
        lo = root - (12 if root > 40 else 0)
        for a, d, o in ((0, 6, 0), (7, 3, 0), (10, 4, 0), (14, 2, 7)):
            k = int(d * st * 0.95); t = tline(k); f = hz(lo + o); put(sub, (np.sin(TAU * f * t) + 0.35 * np.sin(TAU * 2 * f * t) * np.exp(-t / 0.2) + 0.15 * np.sin(TAU * 3 * f * t) * np.exp(-t / 0.1)) * adsr(k, 0.01, 0.6, 0.7, 0.05), s.at(b, a), 0.5)
        if b >= 8:
            for i in range(0, 16, 2):
                if (i * 5 + b * 3) % 7 < 4: put(pl, bell(hz(ch[(i // 2 + b) % 4] + 12), 0.7, 2, 1.1, 0.16), s.at(b, i), 0.2, 0.6 * np.sin(i + b))
    for b0, notes in ((16, [(0, 10, 69), (10, 6, 70), (16, 12, 72), (28, 4, 69), (32, 10, 74), (42, 6, 72), (48, 14, 67)]), (20, [(0, 10, 69), (10, 6, 70), (16, 10, 76), (26, 6, 72), (32, 12, 74), (44, 4, 72), (48, 14, 72)])):
        for a, d, m in notes:
            n = int(d * st) + secs(0.1); t = tline(n); f = hz(m + 0.13 * np.sin(TAU * 5 * t) * np.clip((t - 0.3) / 0.4, 0, 1)) / SR
            put(ld, (saw(np.cumsum(f), f) + saw(np.cumsum(f * 1.005), f)) * adsr(n, 0.05, 0.8, 0.8, 0.14), s.at(b0, a), 0.16)
    pad = HP(sweep(pad, s.curve([(0, 600), (8, 1200), (16, 2000), (21, 2300), (24, 600)]), 0.8), 170)
    ld = LP(ld, 2100, 0.9); pl += 0.7 * echo(pl, st * 3, 0.55, 6, 2800); ld += 0.4 * echo(ld, st * 4, 0.4, 4, 2200)
    wet = HP(conv(verb + 0.5 * pad + 0.6 * ep + 0.7 * pl + 0.6 * ld, room(r, 3.0, 0.03, 0.35)), 220); P = s.pump(0.4, 0.4)
    mix = drums * 0.62 + tops * 0.18 + sub * 0.5 * P + pad * 0.62 * P + LP(ep, 4500) * 0.62 + pl * 0.34 + ld * 0.42 + wet * 0.36
    mix = filt(mix, lambda f: hp(f, 32) * low(f, 170, 0.45) * shelf(f, 4000, 1.7) * peak(f, 260, 0.8, 0.85))
    save('music/menu-music', master(np.tanh(mix * 0.9), -17), 144)

def victory_music():
    s = Song(31, 5184, 6, 3.2); r, st = s.rng, s.step                   # 128 bpm, ends on a held chord
    chords = [(37, (56, 61, 65, 68)), (39, (55, 58, 63, 67)), (41, (56, 60, 65, 68)), (44, (56, 60, 63, 68)), (37, (56, 61, 65, 68)), (39, (55, 58, 63, 67)), (32, (56, 60, 63, 68, 72))]
    K, S, H, CR = kick(r), snare(r), hat(r, 0.03), crash(r, 3.0)
    drums, tops, pad, ld, sub, verb = s.bus(), s.bus(), s.bus(), s.bus(), np.zeros(s.n, np.float32), s.bus()
    for b in range(6):
        for i in (0, 4, 8, 12): put(drums, np.stack([K, K]), s.at(b, i)); s.kicks.append(s.at(b, i))
        for i in (4, 12) if b < 5 else (4, 8, 10, 12, 13, 14, 15): put(drums, S, s.at(b, i), 0.8); put(verb, S, s.at(b, i), 0.3)
        for i in range(16): put(tops, H, s.at(b, i), (0.8, 0.3, 0.6, 0.4)[i % 4] * 0.5)
    for b in (0, 4, 6): put(tops, CR, s.at(b), 0.8)
    put(drums, np.stack([K, K]), s.at(6)); s.kicks.append(s.at(6))
    for b, (root, ch) in enumerate(chords):
        n = 16 * st if b < 6 else s.n - s.at(6); e = adsr(n, 0.01, 2, 0.8, 0.05 if b < 6 else 2.6)
        for m in ch: put(pad, saws(r, m, n, 13, 7, 1) * e, s.at(b), 0.17)
        for a, d in ((2, 1.6), (6, 1.6), (10, 1.6), (14, 1.6)) if b < 6 else ((0, 24),):
            k = int(d * st); t = tline(k); f = hz(root) ; put(sub, np.tanh(1.5 * np.sin(TAU * f * t) + 0.4 * np.sin(TAU * 2 * f * t)) * adsr(k, 0.004, 1, 0.8, 0.02 if b < 6 else 1.5), s.at(b, a), 0.6)
    mel = [(0, 3, 68), (3, 3, 68), (6, 2, 70), (8, 6, 72), (14, 2, 73), (16, 6, 75), (22, 2, 73), (24, 6, 70), (32, 3, 72), (35, 3, 72), (38, 2, 73), (40, 6, 75), (46, 2, 77), (48, 14, 80),
           (64, 3, 77), (67, 3, 77), (70, 2, 75), (72, 6, 73), (78, 2, 72), (80, 4, 70), (84, 4, 72), (88, 4, 75), (92, 4, 79), (96, 22, 80)]
    for a, d, m in mel:
        n = int(d * st * 0.97); t = tline(n); vib = 0.14 * np.sin(TAU * 5.3 * t) * np.clip((t - 0.2) / 0.2, 0, 1)
        for o, g in ((0, 1), (-12, 0.6)):
            for det, pan in ((-9, -0.6), (0, 0), (9, 0.6)): f = hz(m + o + vib + det / 100) / SR; put(ld, saw(r.random() + np.cumsum(f), f) * adsr(n, 0.012, 0.5, 0.8, 0.04 if a < 96 else 1.2), s.at(0, a), 0.2 * g, pan)
    ld = np.tanh(filt(ld, lambda f: hp(f, 200) * lp(f, 4200, 0.8)) * 1.8) * 0.5; ld += 0.35 * echo(ld, st * 3, 0.4, 3, 3000)
    pad = filt(pad, lambda f: hp(f, 180) * lp(f, 5000)); P = s.pump(0.65, 0.3)
    wet = HP(conv(verb + 0.4 * pad + 0.5 * ld + 0.08 * tops, room(r, 2.2, 0.02, 0.6)), 250)
    mix = drums * 0.85 + tops * 0.28 + sub * 0.42 * P + pad * 0.6 * P + ld * 0.45 + wet * 0.32
    mix = filt(mix, lambda f: hp(f, 32) * low(f, 170, 0.42) * shelf(f, 5000, 1.4))
    save('music/victory-music', fade(master(np.tanh(mix * 0.9), -15, circular=False), 0.002, 1.2), 144)

def defeat_music():
    s = Song(37, 8232, 5, 1.0); r, st = s.rng, s.step                   # 80 bpm, slow and falling
    chords = [(41, (56, 60, 63, 67)), (37, (56, 60, 61, 65)), (34, (56, 58, 61, 65)), (36, (55, 58, 60, 64)), (29, (56, 60, 65, 67))]
    pad, ep, sub, dr, bar = s.bus(), s.bus(), np.zeros(s.n, np.float32), s.bus(), 12 * st
    K = kick(r, True)
    for b, (root, ch) in enumerate(chords):
        at = b * bar; n = bar + secs(0.6) if b < 4 else s.n - at
        for m in ch: put(pad, saws(r, m, n, 10, 7, 1) * adsr(n, 0.25, 3, 0.8, 0.6 if b < 4 else 3), at, 0.17)
        for i, k in enumerate((0, 1, 2, 3, 2, 1) if b < 4 else (0, 1, 2, 3)): put(ep, bell(hz(ch[k] + 12), 2.4, 1, 1.2, 0.9), at + i * 2 * st, 0.3 if i == 0 else 0.2, -0.4 + 0.25 * k)
        t = tline(n); f = hz(root); put(sub, (np.sin(TAU * f * t) + 0.3 * np.sin(TAU * 2 * f * t)) * adsr(n, 0.02, 1.8, 0.5, 0.5), at, 0.5)
        put(dr, np.stack([K, K]), at, 0.7)
    mel = [(0, 5, 72), (5, 1, 70), (6, 6, 68), (12, 5, 68), (17, 1, 67), (18, 6, 65), (24, 5, 65), (29, 1, 63), (30, 6, 61), (36, 6, 64), (42, 6, 67), (48, 12, 65)]
    for a, d, m in mel: put(ep, bell(hz(m), d * st / SR + 0.9, 1, 1.8, 1.3, 0.08), a * st, 0.42, 0.05)
    pad = filt(pad, lambda f: hp(f, 150) * lp(f, 1300)); wet = HP(conv(0.5 * pad + 0.8 * ep, room(r, 3.4, 0.03, 0.3)), 200)
    mix = pad * 0.6 + LP(ep, 4200) * 0.7 + sub * 0.5 + dr * 0.5 + wet * 0.45
    mix = filt(mix, lambda f: hp(f, 32) * low(f, 170, 0.6) * shelf(f, 3000, 1.6))
    save('music/defeat-music', fade(master(np.tanh(mix * 0.9), -17, circular=False), 0.002, 1.5), 144)

# ------------------------------------------------------------------ vehicles
def engine(rng, rpm, dur, load, jitter, rough=0.06, pops=0.0, drive=1.6):
    """Straight six at a steady speed. Each firing is its own pressure pulse; the exhaust then rings it."""
    cyc = SR * 120 / rpm; nc = int(round(dur * rpm / 120)); n = good(int(round(nc * cyc))); cyc = n / nc; f = freqs(n)
    cyl = np.array([1.0, 0.86, 0.97, 1.05, 0.9, 0.95]); order = np.arange(nc * 6)
    amp = cyl[order % 6] * (1 + rough * rng.normal(size=len(order))) * (1 + 0.05 * drift(rng, n, 2)[(order * cyc / 6).astype(int)])
    pos = (order + jitter * rng.normal(size=len(order))) * cyc / 6 + drift(rng, n, 1.5)[(order * cyc / 6).astype(int)] * cyc * 0.03
    def train(idx, late=0.0):
        y = np.zeros(n); p = (pos[idx] + late * SR) % n; i = p.astype(int); w = p - i
        np.add.at(y, i % n, amp[idx] * (1 - w)); np.add.at(y, (i + 1) % n, amp[idx] * w); return y
    tau = (0.0011 if load else 0.0019) * (2200 / (rpm + 1300)) ** 0.35; t = tline(secs(0.05))
    shape = t / tau * np.exp(1 - t / tau) - 0.42 * t / (tau * 2.6) * np.exp(1 - t / (tau * 2.6))
    # two banks of three with slightly different pipe lengths
    a, b = conv(train(order % 6 < 3), shape), conv(train(order % 6 >= 3, 0.0007), shape); x = a + b
    puff = conv(train(order >= 0), np.exp(-t / (0.0032 if load else 0.005)) * np.minimum(1, t / 0.0004))
    hiss = noise(rng, n) * puff
    x = norm(x) + (0.42 if load else 0.28) * norm(filt(hiss, lambda f: hp(f, 250) * lp(f, 3800 if load else 1500)))
    pipe = lambda f, sec, g, tone: 1 / (1 + g * lp(f, tone, 0.6) * delay(f, sec))
    x = filt(x, lambda f: hp(f, 32) * pipe(f, 0.0118, 0.46, 1500) * pipe(f, 0.0043, 0.34, 2600))
    x = norm(np.tanh(norm(x) * drive * 0.6))
    if load: box = lambda f: lp(f, 1500 + rpm * 0.42, 0.75) * peak(f, 118, 1.4, 1.6) * peak(f, 290, 1.6, 1.7) * peak(f, 640, 1.8, 1.7) * peak(f, 1350, 2, 1.6)
    else: box = lambda f: lp(f, 700 + rpm * 0.12, 0.8) * peak(f, 105, 1.3, 1.8) * peak(f, 230, 2.2, 1.9) * peak(f, 510, 2.5, 1.5)
    x = norm(filt(x, box))
    x = x + (0.34 if load else 0.2) * norm(filt(np.tanh(x * 1.5), lambda f: hp(f, 800) * lp(f, 3400)))   # bark
    if rpm < 1500: x = norm(filt(x, lambda f: low(f, 150, 0.3)))                                        # small speakers cannot play the lowest rumble
    # intake roar, valve gear and chain
    intake = norm(filt(noise(rng, n) * (0.35 + puff / puff.max()), lambda f: bp(f, 420 + rpm * 0.05, 1.3) + 0.6 * bp(f, 1150, 2)))
    ticks = np.zeros(n); k = (np.arange(nc * 12) + 0.08 * rng.normal(size=nc * 12)) * cyc / 12; np.add.at(ticks, k.astype(int) % n, rng.uniform(0.4, 1, nc * 12))
    mech = norm(conv(ticks, np.sin(TAU * 3700 * t) * np.exp(-t / 0.0011) + 0.7 * np.sin(TAU * 5600 * t) * np.exp(-t / 0.0007)))
    whine = sum(g * np.sin(TAU * nc * o * np.arange(n) / n + 0.6 * drift(rng, n, 3)) for o, g in ((17, 1), (34, 0.4), (38, 0.5)))
    y = x + (0.24 if load else 0.05) * intake + (0.035 if load else 0.07) * mech + (0.03 + rpm / 200000) * whine
    if pops:                                                              # burble: late, lazy bangs in the pipe
        im = np.zeros(n); k = int(dur * pops)
        for c in rng.random(max(1, k // 4)):
            for j in range(rng.integers(2, 7)): im[int((c * n + j * cyc / 6 * rng.integers(1, 3)) % n)] += rng.lognormal(0, 0.5)
        bang = conv(im, noise(rng, len(t)) * np.exp(-t / 0.006) + 3 * np.sin(TAU * 135 * t) * np.exp(-t / 0.014))
        bang = filt(bang, lambda f: hp(f, 60) * lp(f, 2600) * peak(f, 420, 1.5, 2)); y = y + 0.95 * bang / (np.abs(bang).max() + 1e-9) * 3
    return y

def eng(name, seed, *a, **k):
    y = engine(np.random.default_rng(seed), *a, **k); save('vehicles/' + name, master(y, -18, 0.75), 112)
def engine_idle(): eng('engine-idle', 41, 900, 5.0, False, 0.022, 0.11, drive=1.3)
def engine_acceleration(): eng('engine-acceleration', 42, 3500, 4.0, True, 0.012, 0.07, drive=2.0)
def engine_revving(): eng('engine-revving', 43, 6500, 4.0, True, 0.009, 0.06, drive=2.3)
def engine_braking(): eng('engine-braking', 44, 3500, 5.0, False, 0.016, 0.1, pops=9, drive=1.5)

def engine_skid():
    r = np.random.default_rng(45); n = good(secs(5)); t = np.arange(n) / n; out = np.zeros((2, n))
    for f0, g, pan in ((780, 1.0, -0.35), (1040, 0.75, 0.4), (1510, 0.4, 0.0)):    # each tyre sticks and slips at its own wandering pitch
        f = f0 * np.exp(0.07 * drift(r, n, 3) + 0.02 * drift(r, n, 28)); f *= round(f.sum() / SR) / (f.sum() / SR); ph = np.cumsum(f) / SR
        a = np.clip(0.55 + 0.5 * drift(r, n, 4), 0.05, 1.4) * (1 + 0.45 * drift(r, n, 60))
        y = sum(np.sin(TAU * k * ph + 0.5 * k * drift(r, n, 90)) * w for k, w in ((1, 1), (2, 0.5), (3, 0.33), (4, 0.16), (5, 0.1)))
        put(out, y * a, 0, g * 0.42, pan)
    band = noise(r, n, 2); rough = np.clip(1 + 0.5 * drift(r, n, 45), 0.1, 3)
    out += norm(filt(band, lambda f: bp(f, 1150, 2.2) + 0.45 * bp(f, 2700, 1.4) + 0.12 * hp(f, 4500))) * 0.62 * rough
    out += norm(filt(noise(r, n, 2), lambda f: bp(f, 260, 0.9))) * 0.2 * rough
    save('vehicles/engine-skid', master(np.tanh(out * 0.8), -18, 0.75), 112)

def engine_boost():
    r = np.random.default_rng(46); n = good(secs(4)); f = freqs(n); w = noise(r, n, 2)
    y = norm(filt(w, lambda f: bp(f, 480, 0.8) + 0.7 * bp(f, 1400, 1.2) + 0.13 * hp(f, 4200) * lp(f, 9000))) * (1 + 0.22 * drift(r, n, 14))
    y += 0.55 * norm(LP(noise(r, n, 2), 120)) * (1 + 0.3 * drift(r, n, 22))
    fw = 2350 * np.exp(0.012 * drift(r, n, 5)); fw *= round(fw.sum() / SR) / (fw.sum() / SR); ph = np.cumsum(fw) / SR
    y += 0.13 * np.sin(TAU * ph) + 0.06 * np.sin(TAU * 2 * ph)
    save('vehicles/engine-boost', master(np.tanh(y * 0.6), -18, 0.75), 112)

def shot(name, y, target, rate=96, ceil=0.8, a=0.0005, b=0.03): save(name, fade(limit(master(y, target, ceil, False), ceil, False), a, b), rate)

def gear_shift():
    r = np.random.default_rng(47); n = secs(0.36); t = tline(n); y = np.zeros(n)
    for at, g in ((0.012, 0.7), (0.085, 1.0)):                             # lever leaves one gate, lands in the next
        u = t - at; on = u >= 0; u = np.maximum(u, 0)
        for f, d, w in ((180, 0.022, 1.2), (410, 0.014, 0.8), (1240, 0.009, 0.5), (2650, 0.006, 0.4), (4100, 0.004, 0.25)): y += on * g * w * np.sin(TAU * f * u) * np.exp(-u / d)
        y += on * g * 0.8 * LP(noise(r, n), 5000) * np.exp(-u / 0.005)
    y += 0.35 * BP(noise(r, n), 1900, 0.9) * np.exp(-((t - 0.19) / 0.05) ** 2)   # puff from the turbo
    shot('vehicles/gear-shift', y, -20)

# ------------------------------------------------------------------ surroundings
def env(name, y, rate=112): save('environment/' + name, master(y, -23, 0.7), rate)

def wind():
    r = np.random.default_rng(51); n = good(secs(14)); y = []
    gust = drift(r, n, 0.35)
    for c in range(2):
        g = 0.75 * gust + 0.4 * drift(r, n, 0.6); w = pink(r, n)
        y.append(0.9 * norm(LP(w, 260)) * np.exp(0.3 * g) + 0.75 * norm(sweep(w, 520 * np.exp(0.45 * g), 1.1, bp)) * np.exp(0.6 * g)
                 + 0.2 * norm(sweep(noise(r, n), 1250 * np.exp(0.3 * g), 5, bp)) * np.exp(0.9 * g) + 0.1 * norm(HP(noise(r, n), 3500)) * np.exp(0.7 * g))
    env('wind', np.stack(y))

def rain():
    r = np.random.default_rng(52); n = good(secs(12)); t = tline(secs(0.05)); y = []
    shared = norm(filt(noise(r, n), lambda f: hp(f, 500) * lp(f, 7500)))
    for c in range(2):
        x = 0.35 * shared + 0.55 * norm(filt(noise(r, n), lambda f: hp(f, 900, 0.5) * lp(f, 9000, 0.6)))
        for k in range(10):                                                # thousands of drops on road, leaves and metal
            fr = 700 * 1.28 ** k; m = int(n / SR * (150 + 45 * k)); im = np.zeros(n); np.add.at(im, r.integers(0, n, m), r.pareto(2.6, m) + 0.15)
            x += 0.16 * norm(conv(im, np.sin(TAU * fr * t * (1 + 1.5 * t)) * np.exp(-t / (2.2 / fr + 0.0012)) + 0.3 * noise(r, len(t)) * np.exp(-t / 0.0009)))
        x += 0.35 * norm(filt(noise(r, n), lambda f: bp(f, 240, 0.7))) * (1 + 0.15 * drift(r, n, 1))
        y.append(x * (1 + 0.05 * drift(r, n, 0.4)))
    env('rain', np.stack(y))

def traffic():
    r = np.random.default_rng(53); n = good(secs(15)); out = 0.8 * norm(filt(pink(r, n, 2), lambda f: hp(f, 40) * lp(f, 210))) * (1 + 0.15 * drift(r, n, 0.5))
    out += 0.3 * norm(filt(pink(r, n, 2), lambda f: bp(f, 650, 0.6)))
    for i in range(7):                                                     # cars going by a street or two away
        d = r.uniform(3.5, 6); k = secs(d); x = np.linspace(-1, 1, k); near = 1 / (1 + (x * 4.2) ** 2) - 1 / (1 + 4.2 ** 2)
        tyre = sweep(noise(r, k), 380 + 900 * near, 0.7, bp); f0 = r.uniform(62, 105) * (1 - 0.05 * np.tanh(x * 5)); ph = np.cumsum(f0) / SR
        hum = sum(np.sin(TAU * j * ph + r.random() * 6) / j for j in range(1, 7)); y = (norm(tyre) + 0.35 * norm(hum)) * near
        p = np.tanh(x * 2.5) * r.choice([-1, 1]) * 0.8; put(out, np.stack([np.cos((p + 1) * np.pi / 4), np.sin((p + 1) * np.pi / 4)]) * y, (i + r.uniform(-0.25, 0.25)) * n / 7, r.uniform(0.7, 1.4))
    out = out + 0.3 * HP(conv(out, room(r, 1.4, 0.04, 0.2)), 120); env('traffic', LP(out, 3800))

def night():
    r = np.random.default_rng(54); n = good(secs(15)); out = np.zeros((2, n))
    for f0, per, pulses, rate, g, pan in ((4180, 30, 3, 31, 1.0, -0.6), (4460, 26, 3, 34, 0.55, 0.65), (3890, 36, 4, 29, 0.35, 0.1), (4900, 20, 5, 42, 0.18, 0.85), (4300, 24, 3, 30, 0.22, -0.95)):
        for c in range(per):                                               # each cricket keeps its own rhythm; per = chirps in the loop
            if r.random() < 0.07: continue
            d = pulses / rate; k = secs(d); t = tline(k); e = np.clip(np.sin(np.pi * ((t * rate) % 1)), 0, 1) ** 1.6 * (0.5 + 0.5 * np.minimum(1, t * rate / 2))
            put(out, np.sin(TAU * f0 * (t - 0.12 * t * t) + r.random() * 6) * e, (c + r.normal() * 0.03) * n / per, g * r.uniform(0.75, 1.1), pan)
    hush = np.exp(0.35 * drift(r, n, 0.3)); trill = np.sin(TAU * 5600 * np.arange(n) / SR) * (0.6 + 0.4 * np.sin(TAU * 56 * np.arange(n) / SR)) * (0.6 + 0.3 * drift(r, n, 0.4))
    out = out * 0.5 + 0.018 * np.stack([trill, 0.6 * trill]); out += 0.35 * HP(conv(out, room(r, 1.1, 0.03, 0.8)), 1500)
    out += 0.05 * norm(filt(pink(r, n, 2), lambda f: hp(f, 70) * lp(f, 420))) * hush + 0.02 * norm(filt(noise(r, n, 2), lambda f: bp(f, 1900, 0.6))) * hush
    save('environment/night', master(out, -25, 0.7), 112)

def sea():
    r = np.random.default_rng(55); n = good(secs(15)); T = tline(n) * 15 / (n / SR); out = 0.4 * norm(filt(pink(r, n, 2), lambda f: hp(f, 45) * lp(f, 330)))
    for at, size, pan in ((1.0, 1.0, -0.3), (5.6, 0.75, 0.35), (10.3, 0.9, 0.0), (13.2, 0.4, 0.5)):
        t = (T - at) % 15; swell = np.exp(-((t - 2.2) / 0.95) ** 2); brk = np.where(t > 2.3, 1 - np.exp(-(t - 2.3) / 0.25), 0) * np.exp(-np.maximum(0, t - 2.3) / 1.35); foam = np.where(t > 2.8, 1 - np.exp(-(t - 2.8) / 0.6), 0) * np.exp(-np.maximum(0, t - 2.8) / 2.0)
        w = np.stack([noise(r, n) * np.cos((pan + 1) * np.pi / 4), noise(r, n) * np.sin((pan + 1) * np.pi / 4)]) * 1.4
        join = np.clip((15 - t) / 0.5, 0, 1)
        out += size * join * (0.9 * norm(LP(w, 420)) * swell + 0.95 * norm(filt(w, lambda f: hp(f, 250) * lp(f, 2600))) * brk + 0.38 * norm(HP(w, 2600)) * foam * (1 + 0.3 * drift(r, n, 30)))
    env('sea', out)

# ------------------------------------------------------------------ effects
def modes(rng, n, at, count, lo, hi, dmin, dmax):
    """Struck metal: many unrelated ringing pitches starting together."""
    u = tline(n) - at; on = u >= 0; u = np.maximum(u, 0); y = np.zeros(n)
    for f in np.exp(rng.uniform(np.log(lo), np.log(hi), count)): y += np.sin(TAU * f * u + rng.random() * 6) * np.exp(-u / (rng.uniform(dmin, dmax) * (900 / (f + 500)) ** 0.5)) * rng.uniform(0.3, 1)
    return y * on * np.minimum(1, u / 0.0004) / np.sqrt(count)

def collision():
    r = np.random.default_rng(61); n = secs(1.5); t = tline(n); mono = np.zeros(n)
    mono += 1.6 * np.sin(TAU * np.cumsum(44 + 85 * np.exp(-t / 0.035)) / SR) * np.exp(-t / 0.12) + 1.1 * norm(LP(noise(r, n), 380)) * np.exp(-t / 0.05)
    out = np.stack([mono, mono]); at = 0.0
    for k in range(34):                                                    # panels folding: crowded at first, then sparse
        g = 1.35 * np.exp(-at / 0.2); y = modes(r, secs(0.4), 0, 9, 260, 4800, 0.02, 0.11) * 1.5 + 0.9 * norm(BP(noise(r, secs(0.4)), r.uniform(700, 3200), 0.9)) * np.exp(-tline(secs(0.4)) / r.uniform(0.006, 0.03))
        put(out, y * np.linspace(1, 0, len(y)), secs(at), g, r.uniform(-0.7, 0.7)); at += r.exponential(0.006 + at * 0.16)
        if at > 0.8: break
    for _ in range(46):                                                    # glass and bits landing
        a = 0.06 + r.exponential(0.26)
        if a < 1.15: put(out, modes(r, secs(0.16), 0, 4, 2600, 9500, 0.012, 0.05) * np.linspace(1, 0, secs(0.16)), secs(a), 0.5 * np.exp(-a / 0.4) * r.uniform(0.3, 1), r.uniform(-0.9, 0.9))
    out = np.tanh(out * 0.75); out += 0.3 * HP(conv(np.pad(out, ((0, 0), (0, n))), room(r, 0.7, 0.008, 0.5))[:, :n], 150)
    shot('effects/collision', out, -14, 112, b=0.25)

def scrape():
    r = np.random.default_rng(62); n = good(secs(4)); w = noise(r, n, 2); grit = np.clip(1 + 0.7 * drift(r, n, 38) + 0.35 * drift(r, n, 9), 0.05, 3)
    y = norm(filt(w, lambda f: bp(f, 880, 5) + 0.9 * bp(f, 1730, 7) + 0.8 * bp(f, 2890, 9) + 0.35 * bp(f, 4600, 8) + 0.09 * hp(f, 3000) * lp(f, 9000) + 0.35 * bp(f, 240, 1))) * grit
    im = np.zeros((2, n)); im[0, r.integers(0, n, 160)] = r.lognormal(0, 0.6, 160); im[1, r.integers(0, n, 160)] = r.lognormal(0, 0.6, 160)
    k = modes(r, secs(0.15), 0, 12, 500, 6000, 0.01, 0.05); y += 0.5 * norm(conv(im, np.stack([k, k])))
    save('effects/scrape', master(np.tanh(y * 0.7), -18, 0.75), 112)

def siren():
    """Police siren: a two-second rise and fall, repeated seamlessly. Written as a small .wav, no ffmpeg needed."""
    sr, dur = 22050, 2.4; t = np.arange(int(sr * dur)) / sr; f = 760 + 330 * -np.cos(TAU * t / dur)
    ph = TAU * np.cumsum(f) / sr; ph *= round(ph[-1] / TAU) * TAU / ph[-1]                     # whole cycles, so it joins up
    y = np.tanh(1.6 * (np.sin(ph) + 0.45 * np.sin(2 * ph) + 0.28 * np.sin(3 * ph))) * (0.82 + 0.18 * np.cos(TAU * 6 * t / dur))
    y = np.fft.irfft(np.fft.rfft(y) * (lambda q: hp(q, 420) * lp(q, 3200))(np.maximum(np.fft.rfftfreq(len(y), 1 / sr), 1e-3)), len(y))
    with wave.open(os.path.join(OUT, 'effects', 'siren.wav'), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((y / np.abs(y).max() * 0.7 * 32767).astype('<i2').tobytes())

def plain(name, y, sr=22050, peak=0.8):
    with wave.open(os.path.join(OUT, 'effects', name + '.wav'), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((y / np.abs(y).max() * peak * 32767).astype('<i2').tobytes())
def pings(r, t, count, spread, low, high, ring):
    y = np.zeros(len(t))
    for _ in range(count):
        at = r.exponential(spread); f = low * (high / low) ** r.random(); u = t - at; on = u > 0; d = ring * (0.4 + r.random()); y[on] += (0.3 + r.random()) * np.exp(-at / (spread * 2.5)) * np.sin(TAU * f * u[on] + 6 * r.random()) * np.exp(-u[on] / d)
    return y
def glass():
    """A car window breaking: a sharp crack, then splinters. No ffmpeg needed."""
    sr = 22050; r = np.random.default_rng(81); t = np.arange(int(sr * 0.95)) / sr; n = r.standard_normal(len(t)); hiss = np.diff(n, prepend=0)
    plain('glass', 1.1 * hiss * np.exp(-t / 0.018) + 0.35 * hiss * np.exp(-t / 0.13) + 0.5 * pings(r, t, 90, 0.12, 2300, 9000, 0.03) + 0.7 * np.sin(TAU * 190 * t) * np.exp(-t / 0.02))
def wreckage():
    """Driving through a hoarding: a thump, splitting boards and rattling metal. No ffmpeg needed."""
    sr = 22050; r = np.random.default_rng(82); t = np.arange(int(sr * 1.15)) / sr; n = r.standard_normal(len(t)); k = np.ones(9) / 9; dull = np.convolve(n, k, 'same')
    cracks = sum((0.4 + 0.6 * r.random()) * np.where(t > a, np.exp(-np.maximum(t - a, 0) / 0.014), 0) for a in r.exponential(0.12, 16)) * n
    plain('wreckage', 1.6 * np.sin(TAU * np.cumsum(48 + 90 * np.exp(-t / 0.03)) / sr) * np.exp(-t / 0.12) + 1.5 * dull * np.exp(-t / 0.11) + 0.5 * cracks + 0.4 * pings(r, t, 34, 0.2, 320, 2400, 0.07))
def explosion():
    """A fuel stop going up. No ffmpeg needed."""
    sr = 22050; r = np.random.default_rng(83); t = np.arange(int(sr * 2.1)) / sr; n = r.standard_normal(len(t)); low = np.convolve(n, np.hanning(140) / 70, 'same'); mid = np.convolve(n, np.hanning(24) / 12, 'same')
    plain('explosion', np.tanh(1.7 * (2.2 * low * np.exp(-t / 0.55) + 0.9 * mid * np.exp(-t / 0.2) + 1.3 * np.sin(TAU * np.cumsum(32 + 60 * np.exp(-t / 0.07)) / sr) * np.exp(-t / 0.32))) * np.minimum(1, t / 0.003) * np.minimum(1, (2.1 - t) / 0.3))

def ring(t, at, f, d, g=1.0): u = np.maximum(t - at, 0); return (t >= at) * g * np.minimum(1, u / 0.004) * (np.sin(TAU * f * u) + 0.4 * np.sin(TAU * 2.0 * f * u) * np.exp(-u / (d * 0.5)) + 0.16 * np.sin(TAU * 3.01 * f * u) * np.exp(-u / (d * 0.3))) * np.exp(-u / d)
def air(y, sr, sec=0.11, g=0.28, n=4):                                                          # a few soft echoes, so it does not sound pasted on
    out = y.copy()
    for i in range(1, n): k = int(sr * sec * i); out[k:] += y[:-k] * g ** i
    return out * np.minimum(1, np.linspace(len(y) / sr / 0.06, 0, len(y)))
def pulse_fire():
    """The pulse leaving the car: a falling chirp with a thump under it. These six need no ffmpeg."""
    sr = 22050; r = np.random.default_rng(91); t = np.arange(int(sr * 0.5)) / sr; ph = np.cumsum(180 + 1900 * np.exp(-t / 0.045)) / sr
    plain('pulse-fire', air(np.tanh(1.5 * (np.sin(TAU * ph) + 0.5 * np.sin(TAU * ph * 2.01))) * np.exp(-t / 0.09) + 1.3 * np.sin(TAU * np.cumsum(52 + 90 * np.exp(-t / 0.03)) / sr) * np.exp(-t / 0.1) + 0.25 * np.diff(r.standard_normal(len(t)), prepend=0) * np.exp(-t / 0.05), sr, 0.07))
def pulse_hit():
    sr = 22050; r = np.random.default_rng(92); t = np.arange(int(sr * 0.8)) / sr; n = r.standard_normal(len(t)); k = np.convolve(n, np.hanning(18) / 9, 'same')
    plain('pulse-hit', air(np.tanh(1.8 * k) * np.exp(-t / 0.07) + 1.4 * np.sin(TAU * np.cumsum(44 + 150 * np.exp(-t / 0.025)) / sr) * np.exp(-t / 0.14) + 0.45 * pings(r, t, 26, 0.09, 900, 5200, 0.05) + 0.3 * np.sin(TAU * np.cumsum(2600 * np.exp(-t / 0.12)) / sr) * np.exp(-t / 0.13), sr, 0.09))
def lock(): sr = 22050; t = np.arange(int(sr * 0.16)) / sr; plain('lock', ring(t, 0, 1760, 0.02) + ring(t, 0.05, 2349, 0.03), sr)
def checkpoint(): sr = 22050; t = np.arange(int(sr * 0.75)) / sr; plain('checkpoint', air(ring(t, 0, hz(76), 0.09) + ring(t, 0.075, hz(83), 0.16), sr))
def objective(): sr = 22050; t = np.arange(int(sr * 1.3)) / sr; plain('objective', air(sum(ring(t, i * 0.07, hz(m), 0.2 + 0.05 * i) for i, m in enumerate((69, 73, 76, 81))), sr))
def coin_pick(): sr = 22050; t = np.arange(int(sr * 0.3)) / sr; plain('coin-pick', ring(t, 0, hz(88), 0.035) + ring(t, 0.045, hz(95), 0.075), sr)
def power_up():
    sr = 22050; t = np.arange(int(sr * 0.95)) / sr; sweep_ = np.sin(TAU * np.cumsum(260 * 5 ** np.minimum(1, t / 0.32)) / sr) * np.exp(-((t - 0.2) / 0.13) ** 2)
    plain('power-up', air(0.6 * sweep_ + sum(ring(t, 0.08 + i * 0.055, hz(m), 0.12 + 0.03 * i, 0.7) for i, m in enumerate((64, 71, 76, 80, 83))), sr, 0.1))
def milestone():
    sr = 22050; r = np.random.default_rng(96); t = np.arange(int(sr * 2.3)) / sr; swell = np.convolve(r.standard_normal(len(t)), np.hanning(10) / 5, 'same') * np.exp(-((t - 0.3) / 0.13) ** 2)
    hit = sum(ring(t, 0.34, hz(m), 0.55, 0.7) for m in (57, 64, 69, 73, 76, 81)) + 1.5 * np.sin(TAU * np.cumsum(50 + 90 * np.exp(-np.maximum(t - 0.34, 0) / 0.03)) / sr) * (t > 0.34) * np.exp(-np.maximum(t - 0.34, 0) / 0.2)
    plain('milestone', air(0.35 * swell + sum(ring(t, i * 0.085, hz(m), 0.12, 0.6) for i, m in enumerate((69, 73, 76, 81))) + hit, sr, 0.13, 0.35))

def wetshot(r, y, dur, amount=0.25, rt=0.9):
    n = secs(dur); x = np.zeros((2, n * 2)); y = np.atleast_2d(y); m = min(n, y.shape[-1]); x[:, :m] += y[:, :m]
    return (x + amount * HP(conv(x, room(r, rt, 0.01, 0.5)), 250))[:, :n]

def tone(f, dur, dec): n = secs(dur); t = tline(n); return (np.sin(TAU * f * t) + 0.35 * np.sin(TAU * 2 * f * t) + 0.18 * np.sin(TAU * 3 * f * t) + 0.08 * np.sin(TAU * 4.98 * f * t)) * np.minimum(1, t / 0.003) * np.exp(-np.maximum(0, t - dec) / 0.045)
def countdown():
    r = np.random.default_rng(63); y = tone(523.25, 0.5, 0.17); t = tline(len(y)); y += 0.8 * np.sin(TAU * np.cumsum(60 + 90 * np.exp(-t / 0.02)) / SR) * np.exp(-t / 0.08)
    shot('effects/countdown', wetshot(r, y, 0.7, 0.3), -18, b=0.1)
def countdown_go():
    r = np.random.default_rng(64); y = tone(1046.5, 1.0, 0.5) + 0.6 * tone(1568, 1.0, 0.45) + 0.4 * tone(523.25, 1.0, 0.5); t = tline(len(y)); y += 1.5 * np.sin(TAU * np.cumsum(48 + 130 * np.exp(-t / 0.03)) / SR) * np.exp(-t / 0.16)
    y = np.stack([y, y]); y += 0.5 * crash(r, 1.0); shot('effects/countdown-go', wetshot(r, y, 1.3, 0.35, 1.1), -16, b=0.3)
def tick(r, f, dur=0.09, g=0.5): n = secs(dur); t = tline(n); return np.sin(TAU * f * t * (1 - 0.6 * t)) * np.exp(-t / 0.016) + 0.4 * np.sin(TAU * f * 2.7 * t) * np.exp(-t / 0.006) + g * HP(noise(r, n), 2500) * np.exp(-t / 0.0018)
def button_click(): r = np.random.default_rng(65); y = np.zeros(secs(0.12)); put(y, tick(r, 1150), 0); shot('effects/button-click', y, -24)
def menu_back():
    r = np.random.default_rng(66); y = np.zeros(secs(0.2)); put(y, tick(r, 900), 0); put(y, tick(r, 600), secs(0.055), 0.9); shot('effects/menu-back', y, -24)
def menu_transition():
    r = np.random.default_rng(67); n = secs(0.75); x = np.linspace(0, 1, n); e = np.sin(np.pi * x ** 0.65) ** 2.2
    y = np.stack([norm(sweep(noise(r, n), 350 * 14 ** np.sin(np.pi * np.clip(x + o, 0, 1) ** 0.75), 1.1, bp)) for o in (0, 0.04)]) * e
    p = np.linspace(-0.8, 0.8, n); y *= np.stack([np.cos((p + 1) * np.pi / 4), np.sin((p + 1) * np.pi / 4)]) * 1.4
    y += 0.8 * np.sin(TAU * np.cumsum(70 + 60 * x) / SR) * e; shot('effects/menu-transition', y, -22, a=0.01, b=0.08)
def denied():
    n = secs(0.34); t = tline(n); y = np.zeros(n)
    for at, f in ((0, 185), (0.13, 147)): u = np.maximum(0, t - at); y += (t >= at) * sum(np.sin(TAU * f * k * u) / k for k in (1, 2, 3, 5)) * np.exp(-u / 0.055) * np.minimum(1, u / 0.003)
    shot('effects/denied', LP(np.tanh(y * 1.3), 1800), -21)
def chime(name, seed, notes, gap, dur, target=-20, ratio=3.0, idx=1.0, dec=0.35):
    r = np.random.default_rng(seed); y = np.zeros((2, secs(dur)))
    for i, m in enumerate(notes): put(y, add(bell(hz(m), min(1.6, dur - i * gap), ratio, idx, dec), bell(hz(m + 12), min(0.8, dur - i * gap), 2, 0.6, dec * 0.5), 0.35), secs(i * gap), 1, (i % 3 - 1) * 0.35)
    shot('effects/' + name, wetshot(r, y, dur, 0.35, 1.2), target, b=0.15)
def lap(): chime('lap', 68, (76, 83), 0.1, 1.0)
def coin(): chime('coin', 69, (88, 93), 0.07, 0.8, -21, 2.0, 0.7, 0.2)
def drift_bonus():
    r = np.random.default_rng(70); n = secs(0.7); y = np.zeros((2, n)); x = np.linspace(0, 1, secs(0.25))
    put(y, norm(sweep(noise(r, len(x)), 800 * 8 ** x, 2, bp)) * np.sin(np.pi * x) ** 2 * 0.35, 0, 1, -0.2)
    for i, m in enumerate((74, 79, 86)): put(y, bell(hz(m), 0.45, 2, 0.9, 0.16), secs(0.05 + i * 0.05), 0.8, -0.3 + 0.3 * i)
    shot('effects/drift-bonus', wetshot(r, y, 0.8, 0.3), -21, b=0.12)
def stab(r, y, ms, at, dur, g=1.0, rel=0.3, tone_=4500):
    n = secs(dur)
    for m in ms: put(y, LP(saws(r, m, n, 12, 7, 1), tone_) * adsr(n, 0.008, 0.5, 0.6, rel), secs(at), 0.2 * g)
def unlock():
    r = np.random.default_rng(71); y = np.zeros((2, secs(2.4))); stab(r, y, (57, 61, 64), 0.0, 0.2, 0.8, 0.1); stab(r, y, (59, 62, 66), 0.2, 0.2, 0.9, 0.1); stab(r, y, (57, 61, 64, 69, 73), 0.4, 1.5, 1.2, 1.0)
    for i, m in enumerate((81, 85, 88, 93, 97)): put(y, bell(hz(m), 0.9, 3, 1, 0.3), secs(0.4 + 0.07 * i), 0.3, 0.5 * (-1) ** i)
    put(y, np.stack([kick(r)] * 2), secs(0.4), 0.8); put(y, crash(r, 1.9), secs(0.4), 0.4); shot('effects/unlock', wetshot(r, y, 2.4, 0.3, 1.4), -17, 112, b=0.5)
def victory():
    r = np.random.default_rng(72); y = np.zeros((2, secs(3.0)))
    for at, ms, d in ((0, (56, 60, 63), 0.13), (0.15, (56, 60, 63), 0.13), (0.3, (56, 60, 63), 0.13), (0.45, (58, 62, 65), 0.28), (0.75, (56, 60, 63, 68, 72, 75), 1.9)): stab(r, y, ms, at, d, 1.1, min(1.4, d * 0.6)); put(y, np.stack([kick(r)] * 2), secs(at), 0.6)
    put(y, crash(r, 2.2), secs(0.75), 0.5); shot('effects/victory', wetshot(r, y, 3.0, 0.35, 1.6), -16, 112, b=0.7)
def defeat():
    r = np.random.default_rng(73); y = np.zeros((2, secs(2.6)))
    for at, ms, d in ((0, (56, 60, 63), 0.34), (0.38, (55, 58, 62), 0.34), (0.76, (53, 56, 60), 1.6)): stab(r, y, ms, at, d, 1, d * 0.6, 1500); put(y, bell(hz(ms[2] + 12), 1.0, 1, 1.4, 0.5), secs(at), 0.35, 0)
    put(y, np.stack([kick(r, True)] * 2), secs(0.76), 0.6); shot('effects/defeat', wetshot(r, y, 2.6, 0.35, 1.8), -18, 112, b=0.7)

# ------------------------------------------------------------------ traffic, police and loose ground. None of these need ffmpeg
def soft(x, k): return np.convolve(x, np.hanning(k + 2)[1:-1] * 2 / (k + 1), 'same')
def hoot(name, notes, dur, dark):
    """A car horn: two notes held together, with the buzz of a metal plate."""
    sr = 22050; r = np.random.default_rng(101); t = np.arange(int(sr * (dur + 0.35))) / sr; y = np.zeros(len(t))
    for f in notes:
        p = TAU * f * t * (1 + 0.0009 * np.sin(TAU * 5.3 * t)); y += sum(np.sin(k * p + k * k) * np.exp(-((k * f - 1500 * dark) / (1300 * dark)) ** 2) * (0.7 + 0.6 * r.random()) for k in range(1, int(9000 / f)))
    y = np.tanh(1.3 * y / np.abs(y).max()) * np.minimum(1, t / 0.012) * np.where(t < dur, 1, np.exp(-np.maximum(t - dur, 0) / 0.028))
    plain(name, air(y, sr, 0.085, 0.2), sr)
def horn(): hoot('horn', (415, 523), 0.42, 1)
def horn_big(): hoot('horn-big', (185, 233, 277), 0.75, 0.55)
def pass_by():
    """A car going the other way: a rush of air and tyres that swells, drops in pitch and is gone."""
    sr = 22050; r = np.random.default_rng(103); t = np.arange(int(sr * 0.95)) / sr; n = r.standard_normal(len(t)); u = t - 0.3; k = 1 / (1 + np.exp(u / 0.045))
    swell = 1 / (1 + (u / np.where(u < 0, 0.085, 0.15)) ** 2); y = (1.4 * (soft(n, 7) * k + soft(n, 15) * 1.3 * (1 - k)) + 2.2 * soft(n, 60)) * swell
    y += 0.5 * np.sign(np.sin(TAU * np.cumsum(92 + 46 * k) / sr)) * swell ** 1.4 * 0.4; plain('pass-by', soft(y, 3) * np.minimum(1, t / 0.05) * np.minimum(1, (t[-1] - t) / 0.15), sr)
def crash_big():
    """Into a police car at speed: the blow, the metal folding, then parts and glass coming down."""
    sr = 22050; r = np.random.default_rng(104); t = np.arange(int(sr * 2.3)) / sr; n = r.standard_normal(len(t)); y = np.zeros(len(t))
    y += 2.6 * np.sin(TAU * np.cumsum(36 + 95 * np.exp(-t / 0.035)) / sr) * np.exp(-t / 0.2) + 2 * soft(n, 26) * np.exp(-t / 0.13) + 1.2 * n * np.exp(-t / 0.012)
    for a in np.cumsum(r.exponential(0.035, 18)): u = np.maximum(t - a, 0); y += (t >= a) * (1.1 * np.exp(-a / 0.35)) * soft(n, 5) * np.exp(-u / r.uniform(0.012, 0.05)) * (0.5 + 0.5 * np.sign(np.sin(TAU * r.uniform(60, 170) * u)))
    y = np.tanh(1.3 * y) + 0.75 * pings(r, t, 44, 0.24, 240, 1900, 0.1) + 0.5 * pings(r, t, 90, 0.5, 2400, 8500, 0.035); plain('crash-big', y * np.minimum(1, (t[-1] - t) / 0.3), sr, 0.88)
def police_radio():
    """Radio chatter: a click, a clipped voice through a tiny speaker, a click. It says no real words."""
    sr = 22050; r = np.random.default_rng(105); t = np.arange(int(sr * 1.75)) / sr; n = r.standard_normal(len(t)); y = np.zeros(len(t)); at = 0.2
    while at < 1.38:                                                                             # one syllable at a time
        d = r.uniform(0.07, 0.15); i = (t >= at) & (t < at + d); u = (t[i] - at) / d; f0 = 118 * r.uniform(0.88, 1.18) * (1.06 - 0.14 * u) * (1 - 0.1 * at); p = TAU * np.cumsum(f0) / sr; a, b = r.uniform(420, 780), r.uniform(1050, 2150)
        y[i] += sum(np.sin(k * p) / k ** 0.4 * (np.exp(-((k * 118 - a) / 170) ** 2) + 0.75 * np.exp(-((k * 118 - b) / 230) ** 2)) for k in range(2, 24)) * np.sin(np.pi * u) ** 0.6
        if r.random() < 0.45: j = (t >= at - 0.03) & (t < at + 0.012); y[j] += 1.1 * n[j]                                                                                                            # a consonant
        at += d + r.choice([0.012, 0.03, 0.11], p=[0.5, 0.35, 0.15])
    on = (t > 0.1) & (t < 1.5); y = np.tanh(2.6 * y / np.abs(y).max()) * on + 0.13 * n * on + 0.9 * n * (np.abs(t - 0.1) < 0.012) + 1.1 * n * np.where(t > 1.5, np.exp(-np.maximum(t - 1.5, 0) / 0.05), 0) + 0.45 * np.sin(TAU * 1320 * t) * (np.abs(t - 0.055) < 0.035)
    plain('police-radio', np.fft.irfft(np.fft.rfft(y) * (lambda q: hp(q, 520) * lp(q, 2700))(np.maximum(np.fft.rfftfreq(len(y), 1 / sr), 1e-3)), len(y)), sr, 0.7)
def roadblock():
    """Cars taking up places across the road: two tyre squeals, a barrier dropped, and a yelp of the siren."""
    sr = 22050; r = np.random.default_rng(106); t = np.arange(int(sr * 2.0)) / sr; n = r.standard_normal(len(t)); y = np.zeros(len(t))
    for a, d, f in ((0, 0.62, 1050), (0.38, 0.7, 860)):
        u = np.clip((t - a) / d, 0, 1); p = TAU * np.cumsum(f * (1.08 - 0.3 * u) * (1 + 0.012 * soft(n, 200) * 6)) / sr; y += (np.sin(p) + 0.5 * np.sin(2.02 * p) + 0.3 * np.sin(3.01 * p) + 0.6 * soft(n, 4)) * np.sin(np.pi * u) ** 0.7 * 0.55
    for a in (0.95, 1.12): u = np.maximum(t - a, 0); y += (t >= a) * (1.5 * np.sin(TAU * 74 * u) * np.exp(-u / 0.07) + 1.1 * soft(n, 5) * np.exp(-u / 0.025) + 0.5 * np.sin(TAU * 612 * u) * np.exp(-u / 0.09))
    u = np.clip((t - 1.2) / 0.62, 0, 1); p = TAU * np.cumsum(640 + 760 * np.abs(np.sin(TAU * 1.6 * u))) / sr; y += 0.55 * np.tanh(1.6 * np.sin(p) + 0.7 * np.sin(2 * p)) * np.sin(np.pi * u) ** 0.4; plain('roadblock', air(y, sr, 0.13, 0.25), sr)
def gravel():
    """Tyres on dirt and stones, as a loop: a low rumble with thousands of small stones in it."""
    sr = 22050; r = np.random.default_rng(107); m = sr * 3; t = np.arange(m) / sr; q = np.maximum(np.fft.rfftfreq(m, 1 / sr), 1e-3); go = lambda x, h: np.fft.irfft(np.fft.rfft(x) * h(q), m); n = r.standard_normal(m)
    stones = np.zeros(m); i = r.integers(0, m, 2600); stones[i] = r.lognormal(0, 0.8, 2600) * r.choice([-1, 1], 2600); big = np.zeros(m); i = r.integers(0, m, 90); big[i] = r.lognormal(0, 0.5, 90)
    grain = norm(go(stones, lambda f: bp(f, 2300, 0.8) + 0.7 * bp(f, 4200, 1.5) + 0.6 * bp(f, 1100, 1.2))); wob = 1 + 0.22 * np.sin(TAU * 3 * t / 3 + 1) + 0.14 * np.sin(TAU * 7 * t / 3)
    y = grain * wob + 0.8 * norm(go(n, lambda f: bp(f, 150, 0.7))) + 0.45 * norm(go(n, lambda f: bp(f, 900, 0.6))) + 0.5 * norm(go(big, lambda f: bp(f, 420, 3))); plain('gravel', np.tanh(0.5 * y), sr, 0.75)

JOBS = {f.__name__.replace('_', '-'): f for f in (race_music, menu_music, victory_music, defeat_music, engine_idle, engine_acceleration, engine_revving, engine_braking, engine_skid, engine_boost,
        gear_shift, wind, rain, traffic, night, sea, collision, siren, glass, wreckage, explosion, horn, horn_big, pass_by, crash_big, police_radio, roadblock, gravel, pulse_fire, pulse_hit, lock, checkpoint, objective, milestone, coin_pick, power_up, scrape, countdown, countdown_go, button_click, menu_back, menu_transition, denied, lap, drift_bonus, coin, unlock, victory, defeat)}
LOOPS = {'race-music', 'menu-music', 'engine-idle', 'engine-acceleration', 'engine-revving', 'engine-braking', 'engine-skid', 'engine-boost', 'wind', 'rain', 'traffic', 'night', 'sea', 'scrape', 'gravel', 'siren'}

def run(name): t = time.time(); JOBS[name](); return name, time.time() - t

def check():
    total = 0; bad = 0
    print(f"{'file':32}{'KB':>6}{'sec':>7}{'peak':>7}{'RMS dB':>8}{'~LUFS':>7}{'DC':>9}{'centroid':>9}{'<150Hz':>8}{'seam':>6}")
    for d, _, fs in sorted(os.walk(OUT)):
        for f in sorted(fs):
            if f.startswith('.'): continue
            p = os.path.join(d, f); name = os.path.splitext(f)[0]; size = os.path.getsize(p); total += size
            raw = subprocess.run([FFMPEG, '-v', 'error', '-i', p, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
            x = np.frombuffer(raw, '<f4').reshape(-1, 2).T.astype(float); X = np.abs(np.fft.rfft(x)) ** 2; X = X.sum(0); fr = freqs(x.shape[-1])
            # seam: jump from the last sample to the first, against the normal (99.9th percentile) step between samples
            seam = np.abs(x[:, 0] - x[:, -1]).max() / np.percentile(np.abs(np.diff(x)), 99.9) if name in LOOPS else None
            pk, dc = np.abs(x).max(), np.abs(x.mean(-1)).max(); wrong = pk >= 0.99 or dc > 0.003 or (seam or 0) > 1.5; bad += wrong
            print(f"{os.path.relpath(p, OUT):32}{size / 1024:6.0f}{x.shape[-1] / SR:7.2f}{pk:7.2f}{20 * np.log10(np.sqrt((x * x).mean())):8.1f}{loudness(x):7.1f}{dc:9.5f}{(X * fr).sum() / X.sum():9.0f}{X[fr < 150].sum() / X.sum():8.0%}{'' if seam is None else f'{seam:6.2f}'}{'  <-- look' if wrong else ''}")
    print(f'total {total / 1048576:.2f} MB, {bad} to look at')

if __name__ == '__main__':
    args = sys.argv[1:]
    if '--check' in args: check(); sys.exit()
    names = [n for a in args if a != '--only' for n in a.split(',') if n]
    unknown = [n for n in names if n not in JOBS]
    if unknown: sys.exit(f"unknown: {', '.join(unknown)}\nchoose from: {', '.join(JOBS)}")
    # One process on purpose: nothing can be left running if this is stopped halfway
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
    t0 = time.time()
    for name in names or JOBS: print('%-22s%6.1f s' % run(name), flush=True)
    print(f'done in {time.time() - t0:.0f} s')
