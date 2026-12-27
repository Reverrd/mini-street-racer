// Keeps count of what the player does in one race, runs the checkpoints, and decides when objectives are met.
// Objectives come from src/data/goals.js. Everything here only watches: it never changes how the race goes.
import { damage } from './smash.js';
export const GATES = 4; // checkpoints in a lap; the last is the finish line

// What each kind of objective measures. end: can only be judged at the finish, and until then shows whether it still holds
export const MEASURE = {
  speed: (r) => r.top, passes: (r) => r.passes, smash: (r) => r.broke, stations: (r) => r.kinds.station || 0, billboards: (r) => r.kinds.billboard || 0, hits: (r) => r.hits, points: (r) => r.race.player.smashed || 0,
  air: (r) => r.air, slide: (r) => Math.max(r.slide, r.race.player.driftRun || 0), drift: (r) => (r.race.player.driftScore || 0) + (r.race.player.drifting ? Math.round(r.race.player.driftRun / 10) * 10 : 0), lead: (r) => r.lead, tips: (r) => r.race.police?.tips || 0, gates: (r) => r.streakBest, escape: (r) => r.lost, nitro: (r) => r.boostBest, faster: (r) => r.faster, coins: (r) => r.race.pickups?.coins || 0, powers: (r) => r.race.pickups?.taken || 0,
};
export const ENDS = { flawless: (r, n) => r.knocks <= n, tidy: (r, n) => damage(r.race.player) * 100 <= n, quick: (r, n) => (r.race.player.finish ?? r.race.time) <= n };

export class Run {
  constructor(race, goals = []) {
    Object.assign(this, { race, top: 0, passes: 0, broke: 0, kinds: {}, hits: 0, air: 0, slide: 0, lead: 0, knocks: 0, lost: 0, boostBest: 0, faster: 0, gate: 0, streak: 0, streakBest: 0, cleanGates: 0, sinceKnock: 0, metres: 0 });
    this.splits = []; this.last = 0; this.seen = 0; this.dirty = false; this.boost = 0; this.away = 0; this.behind = new Map(); this.passed = new Set();
    // Two objectives to begin with; the third is given when one is done
    this.goals = goals.map((g, i) => ({ ...g, value: 0, done: false, failed: false, shown: i < 2 })); this.want();
  }

  // Things the player has been asked to break are marked in the world
  want() { const g = this.goals.filter((x) => x.shown && !x.done && !x.failed), all = g.some((x) => ['smash', 'hits', 'points'].includes(x.kind)) || this.race.need.smash || this.race.need.hits, st = g.some((x) => x.kind === 'stations'), bb = g.some((x) => x.kind === 'billboards'); for (const t of this.race.things) t.wanted = !!(all || (st && t.kind === 'station') || (bb && t.kind === 'billboard')); }

  // Reads what happened in this step. `from`: where in race.events it began
  update(dt, from) {
    const R = this.race, p = R.player; if (p.finish != null && this.over) return;
    for (let i = from; i < R.events.length; i++) this.note(R.events[i]);
    if (p.finish == null) {
      const v = Math.abs(p.speed); this.top = Math.max(this.top, v); this.metres += v * dt; this.sinceKnock += dt; if (p.place === 1 && R.order.length > 1 && R.time > 3) this.lead += dt;
      this.boost = p.boosting ? this.boost + dt : 0; this.boostBest = Math.max(this.boostBest, this.boost);
      if (R.police?.on) { const far = R.police.gap > 60; this.away = far ? this.away + dt : 0; if (far && !this.gone && this.away > 1.5) { this.gone = true; this.lost++; } else if (R.police.gap < 30) this.gone = false; }
      // A pass counts once for each rival in a lap, and only once it has stuck
      for (const c of R.cars) { if (c.isPlayer || c.cop || c.parked) continue; const back = c.progress < p.progress - 2; if (!this.behind.has(c)) { this.behind.set(c, back ? 9 : 0); continue; } const t = this.behind.get(c); if (!back) { this.behind.set(c, 0); continue; } if (t < 0.8 && t + dt >= 0.8 && R.time > 1.5) { const key = `${c.name}${p.lap}`; if (!this.passed.has(key)) { this.passed.add(key); this.passes++; R.emit('pass', { car: c, n: this.passes }); } } this.behind.set(c, t + dt); }
      this.gates();
    }
    this.judge();
  }

  note(e) {
    const mine = e.car?.isPlayer;
    if ((e.type === 'wall' && mine && e.force > 6) || (e.type === 'smash' && mine && !e.pulse) || (e.type === 'bump' && e.force > 9)) this.knock();
    else if (e.type === 'break' && mine) { this.broke++; this.kinds[e.p.kind] = (this.kinds[e.p.kind] || 0) + 1; }
    else if (e.type === 'zap') this.hits++;
    else if (e.type === 'land' && mine) this.air = Math.max(this.air, e.air);
    else if (e.type === 'drift') this.slide = Math.max(this.slide, e.pts);
  }
  knock() { if (this.race.safe(this.race.player)) return; if (this.sinceKnock < 0.8) return; this.sinceKnock = 0; this.knocks++; this.dirty = true; this.streak = 0; }

  gates() {
    const R = this.race, p = R.player, G = R.track.length / GATES, n = Math.floor(Math.max(0, p.progress) / G); if (n <= this.gate || R.opts.lesson) return;
    this.gate = n; const i = (n - 1) % GATES, split = R.time - this.last, best = this.splits[i], clean = !this.dirty; this.last = R.time; this.dirty = false;
    if (clean) { this.streak++; this.cleanGates++; this.streakBest = Math.max(this.streakBest, this.streak); } if (best && split < best - 0.05) this.faster++;
    R.emit('gate', { n, i, of: R.laps * GATES, split, delta: best ? split - best : null, clean, streak: this.streak }); this.splits[i] = Math.min(best ?? 1e9, split);
  }

  judge() {
    const R = this.race, over = R.player.finish != null; let change = false;
    for (const g of this.goals) {
      if (g.done || g.failed || !g.shown) continue;
      if (ENDS[g.kind]) { const ok = ENDS[g.kind](this, g.n); g.value = ok ? 1 : 0; if (over) { g[ok && !R.busted ? 'done' : 'failed'] = true; if (g.done) R.emit('goal', { goal: g }); } else if (!ok) { g.failed = true; change = true; R.emit('goalLost', { goal: g }); } }
      else { g.value = MEASURE[g.kind](this); if (g.value >= g.n) { g.done = change = true; R.emit('goal', { goal: g }); } else if (over) g.failed = true; }
    }
    if (change && !over) { const more = this.goals.find((g) => !g.shown); if (more) { more.shown = true; R.emit('newGoal', { goal: more }); } this.want(); }
    if (over) this.over = true;
  }

  // The counts that go into the player's career
  totals() { const p = this.race.player; return { metres: Math.round(this.metres), broke: this.broke, stations: this.kinds.station || 0, hits: this.hits, passes: this.passes, tips: this.race.police?.tips || 0, drift: p.driftScore || 0, cleanGates: this.cleanGates, escapes: this.lost, goals: this.goals.filter((g) => g.done).length, air: p.longest || 0, top: this.top, coins: this.race.pickups?.coins || 0 }; }
}
