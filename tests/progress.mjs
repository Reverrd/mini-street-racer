// Directions, objectives, the pulse, the career, old saves, and the acting notes in the story.
import { existsSync } from 'node:fs';
import { Race, autopilot } from '../src/game/race.js';
import { bends, Route } from '../src/game/route.js';
import { MEASURE, ENDS } from '../src/game/run.js';
import { settle, bank, starsOf, storyStars } from '../src/game/career.js';
import { cleanSave } from '../src/core/save.js';
import { CARS } from '../src/data/cars.js';
import { TRACKS, mirrored, trackById } from '../src/data/tracks.js';
import { LEVELS, levelSetup, HEROES } from '../src/data/story.js';
import { STORY_GOALS, CHALLENGES, BADGES, WORDS, quickGoals, tuned } from '../src/data/goals.js';
import { MOODS, HEARS, sentences, moodsOf, reaction } from '../src/data/acting.js';
import { before, after, caught } from '../src/data/scenes.js';
import { lipTrack } from '../src/data/lipShapes.js';
import { LIP_TIMES } from '../src/data/lipTimes.js';
import { allLines } from '../src/data/voices.js';
let bad = 0; const ok = (yes, what) => { if (!yes && bad++ < 20) console.log('FAIL', what); };

{ // Directions: every track calls bends, mirrored roads call them the other way, and distances count down to each one
  for (const def of TRACKS) {
    const mk = (d) => new Race({ track: d, laps: 1, seed: 3, playerCar: 'pip', rivals: [], need: { place: 1 } }), r = mk(def), a = bends(r.track), b = bends(mk(mirrored(def)).track); ok(a.length >= 3, `${def.name}: only ${a.length} bends`); ok(a.length === b.length && a.reduce((x, y) => x + y.dir, 0) === -b.reduce((x, y) => x + y.dir, 0), `${def.name}: mirrored bends point the wrong way`);
    r.state = 'racing'; const way = new Route(r); let last = null, up = 0, seen = 0; while (r.state !== 'finished' && r.time < 200) { r.step(1 / 60, autopilot(r.player, r.track, 0.85)); r.events.length = 0; const n = way.next(); ok(Number.isFinite(n.dist) && n.dist >= 0, 'distance is a number'); if (n.kind === 'bend') { seen++; if (last && last.s === n.s && n.dist > last.dist + 1) up++; last = { s: n.s, dist: n.dist }; } } ok(seen > 200, `${def.name}: directions hardly shown`); ok(up < 5, `${def.name}: distance went up ${up} times`); ok(r.player.finish != null, `${def.name}: not finished`);
  }
}
{ // Objectives: all are kinds the game can measure and say, and the pulse never touches rivals
  const all = [...STORY_GOALS.flat(), ...CHALLENGES.flatMap((c) => c.goals)]; for (let s = 0; s < 60; s++) for (const d of ['easy', 'medium', 'hard']) { const q = quickGoals(d, s % 2, s); ok(q.length === 3 && new Set(q.map((g) => g.kind)).size === 3, 'quick play draws three different objectives'); all.push(...q); }
  for (const g of all) { ok(MEASURE[g.kind] || ENDS[g.kind], `nothing measures ${g.kind}`); ok(WORDS[g.kind] && !/undefined|NaN/.test(WORDS[g.kind].say(g.n, false)), `no words for ${g.kind}`); } ok(STORY_GOALS.length === LEVELS.length, 'every story race has objectives');
  LEVELS.forEach((L, i) => { if (STORY_GOALS[i].some((g) => ['escape', 'tips'].includes(g.kind))) ok(L.police, `race ${i + 1} asks about police it does not have`); });
  for (const c of CHALLENGES) ok(trackById(c.track), `${c.id}: no such track`);
}
{ // The pulse: aims, fires three, runs dry, comes back, breaks what it hits, and leaves rivals alone
  const r = new Race({ ...levelSetup(0, trackById), seed: 5, playerCar: 'pip' }), p = r.player; let hits = 0, fired = 0, dry = 0; const rivals = r.cars.filter((c) => !c.isPlayer); r.state = 'racing';
  for (let i = 0; i < 60 * 45 && r.state !== 'finished'; i++) { r.step(1 / 60, autopilot(p, r.track, 0.85)); if (r.pulse.lock && i % 20 === 0) r.pulse.fire(); ok(!r.pulse.list.some((t) => rivals.includes(t.ref)), 'aimed at a rival'); for (const e of r.events) { if (e.type === 'zap') hits++; if (e.type === 'fire') fired++; if (e.type === 'dry') dry++; } r.events.length = 0; ok(r.pulse.charge >= 0 && r.pulse.charge <= 3, 'charge stays between 0 and 3'); }
  ok(fired >= 5 && hits >= 4 && dry >= 1, `fired ${fired}, hit ${hits}, dry ${dry}`); ok(r.run.hits === hits, 'hits are counted');
}
{ // A race pays, objectives pay in full once, and a badge star is given once
  const save = cleanSave({}), play = () => { const r = new Race({ ...levelSetup(0, trackById), seed: 5, playerCar: 'yokai', goals: STORY_GOALS[0] }); r.state = 'racing'; for (const g of r.run.goals) g.shown = true; while (r.state !== 'finished' && r.time < 200) { r.step(1 / 60, autopilot(r.player, r.track, 0.95)); r.events.length = 0; } return r; };
  const m0 = save.money, a = play(), s = settle(save, a, { level: 0 }, true); ok(s.cash >= 0 && save.money - m0 === s.cash && save.xp === s.xp, 'what is shown is what is paid'); ok(save.career.races === 1 && save.career.wins === 1 && save.career.metres > 1000, 'career counts the race');
  const done = s.goals.filter((g) => g.done); ok(done.length > 0, 'a good drive meets an objective'); ok(storyStars(save, 0) === done.length, 'stars match'); const t = settle(save, play(), { level: 0 }, true); for (const g of t.goals) if (g.done && g.old) ok(g.paid < g.cash / 2, 'repeats pay less');
  const had = starsOf(save), n = bank(save, { run: { totals: () => ({}) } }).news.length; ok(n === 0 && starsOf(save) === had, 'stars are given once'); const flat = (o) => JSON.stringify(o, (k, v) => (v === 0 && !['xp', 'level'].includes(k) ? undefined : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v)), again = cleanSave(JSON.parse(JSON.stringify(save))); ok(flat(again) === flat(save), 'progress survives saving and loading');
}
{ // Saves from before this version keep everything, and nonsense is thrown out
  const old = { v: 1, money: 1234, cars: ['pip', 'wren'], car: 'wren', level: 7, hero: HEROES[1], settings: { quality: 'low' } }, s = cleanSave(old); ok(s.money === 1234 && s.cars.includes('wren') && s.car === 'wren' && s.level === 7 && s.settings.quality === 'low', 'an old save lost something'); ok(s.xp === 0 && s.career && s.badges && s.goals, 'an old save gets a career');
  const w = cleanSave({ xp: 'lots', career: 5, badges: { wins: 99, bogus: 2 }, goals: null, tune: { pip: { engine: 50 } } }); ok(w.xp === 0 && (w.badges.wins ?? 0) <= 3 && !('bogus' in w.badges), 'nonsense got into the save'); const c = CARS[0], full = tuned(c, { engine: 3, grip: 3, drift: 3 }); ok(full.top > c.top && full.top < c.top * 1.06, 'upgrades stay modest');
}
{ // Acting: moods and reactions that exist, for people who are in the scene
  for (const [i, sc] of [...before, ...after, caught].entries()) for (const b of sc.beats) { if (!Array.isArray(b)) continue; const [who, text, , mood, back] = b, r = reaction(back); ok(mood, `scene ${i}: no mood for “${text}”`); for (const m of (mood || '').split('>')) ok(MOODS[m] && HEARS[m], `scene ${i}: unknown mood ${m}`); ok((mood || '').split('>').length <= sentences(text).length, `scene ${i}: more moods than sentences in “${text}”`); ok(moodsOf(text, mood).length === sentences(text).length, 'a mood for each sentence'); if (r) ok(MOODS[r.mood] && (sc.cast[r.who] || r.who === 'vesperFace') && r.who !== who, `scene ${i}: odd reaction ${back}`); }
  for (const l of allLines(HEROES)) { ok(existsSync(new URL(`../public/assets/audio/${l.file}`, import.meta.url)), `no recording: ${l.text}`); const id = l.file.replace(/^voices\/|\.mp3$/g, ''), T = LIP_TIMES[id]; if (!Object.keys(LIP_TIMES).length) continue; ok(T, `no word times: ${l.text}`); if (!T) continue; ok(T.length === 2 * l.text.split(/\s+/).filter((w) => /[a-z0-9]/i.test(w)).length, `word count differs: ${l.text}`); ok(T.every((t, k) => t >= 0 && (k % 2 ? t >= T[k - 1] : !k || t >= T[k - 2])), `times out of order: ${l.text}`); ok(lipTrack(l.file, l.text)?.length, `no lips: ${l.text}`); }
}
console.log(bad ? `${bad} progress checks failed` : 'Directions, objectives, pulse, career, saves and acting: all good'); process.exit(bad ? 1 : 0);
