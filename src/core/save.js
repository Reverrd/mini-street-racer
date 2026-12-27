// Progress lives in localStorage. If storage is blocked the game still runs for the session.
import { CARS } from '../data/cars.js';
import { DIFFICULTY, HEROES } from '../data/story.js';
import { TRACKS } from '../data/tracks.js';
import { BADGES, CHALLENGES, UPGRADES } from '../data/goals.js';

const KEY = 'mini-street-racer.v1';

const DEFAULTS = {
  money: 0,
  cars: ['pip'],
  car: 'pip',
  phases: 0, // phases whose prize has been handed over, see phases.js
  level: 0, // number of story levels completed; level index `level` is the next one
  hero: null, // who the player is in the story: driverA or driverB; asked before the first race
  learned: null, // a lower graphics level this device turned out to need, and for how many more races
  taught: false, // has done, or skipped, the driving lesson
  xp: 0, // towards the driver level, see RANKS in src/data/goals.js
  goals: {}, // which objectives have been done: 's3' (story race 4) or 'ctrap' (a challenge) -> one bit for each
  badges: {}, // badge id -> stars, 0 to 3
  career: {}, // totals the badges count
  done: [], // challenges won
  tune: {}, // car id -> { engine, grip, drift }, 0 to 3 each
  best: {}, // track id -> best lap in seconds
  quick: { track: 'harbour', car: 'pip', difficulty: 'easy', laps: 2, police: false, traffic: 'none' },
  settings: { music: 0.55, engine: 0.7, environment: 0.6, effects: 0.8, voices: 1, muted: false, quality: 'auto', camera: 'chase', units: 'kmh', steer: 1, mouse: false, tilt: false, autoGas: false, shake: true, slowmo: true, scenes: true, full: true },
};

const num = (v, lo, hi, d) => (typeof v === 'number' && isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
const pick = (v, list, d) => (list.includes(v) ? v : d);

// Accepts anything and returns a valid save.
export function cleanSave(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}, d = DEFAULTS;
  const ids = CARS.map((c) => c.id), q = r.quick || {}, s = r.settings || {};
  const cars = ids.filter((id) => id === 'pip' || (Array.isArray(r.cars) && r.cars.includes(id)));
  const best = {};
  for (const t of TRACKS) if (num(r.best?.[t.id], 1, 9999, null)) best[t.id] = r.best[t.id];
  const goals = {}, badges = {}, career = {}, tune = {}, count = (v) => num(v, 0, 1e9, 0), names = CHALLENGES.map((c) => c.id), stats = [...BADGES.map((b) => b.id), 'races'];
  for (const k of [...Object.keys(r.goals && typeof r.goals === 'object' ? r.goals : {}).filter((k) => /^s\d{1,4}$/.test(k)), ...names.map((n) => `c${n}`)]) { const v = Math.round(num(r.goals?.[k], 0, 7, 0)); if (v) goals[k] = v; }
  for (const b of BADGES) { const v = Math.round(num(r.badges?.[b.id], 0, 3, 0)); if (v) badges[b.id] = v; } for (const k of stats) { const v = count(r.career?.[k]); if (v) career[k] = v; }
  for (const id of cars) { const t = {}; for (const k of Object.keys(UPGRADES)) { const v = Math.round(num(r.tune?.[id]?.[k], 0, 3, 0)); if (v) t[k] = v; } if (Object.keys(t).length) tune[id] = t; }
  return {
    xp: Math.round(count(r.xp)), goals, badges, career, tune, done: names.filter((n) => Array.isArray(r.done) && r.done.includes(n)),
    money: Math.round(num(r.money, 0, 1e9, 0)),
    cars,
    car: pick(r.car, cars, 'pip'),
    level: Math.round(num(r.level, 0, 9999, 0)), phases: Math.round(num(r.phases, 0, 999, 0)),
    best,
    hero: pick(r.hero, HEROES, null),
    learned: pick(r.learned?.level, ['low', 'medium', 'high'], null) && { level: r.learned.level, races: Math.round(num(r.learned.races, 0, 10, 0)) },
    taught: r.taught === true || num(r.level, 0, 99, 0) > 0 || Object.keys(best).length > 0,
    quick: {
      track: pick(q.track, TRACKS.map((t) => t.id), d.quick.track),
      car: pick(q.car, ids, d.quick.car),
      difficulty: pick(q.difficulty, Object.keys(DIFFICULTY), d.quick.difficulty),
      laps: pick(q.laps, [1, 2, 3, 5], d.quick.laps),
      police: q.police === true,
      traffic: pick(q.traffic, ['none', 'light', 'steady', 'rush'], d.quick.traffic),
    },
    settings: {
      music: num(s.music, 0, 1, d.settings.music),
      // Older saves had one level for every sound except music
      engine: num(s.engine ?? s.sfx, 0, 1, d.settings.engine),
      environment: num(s.environment ?? s.sfx, 0, 1, d.settings.environment),
      effects: num(s.effects ?? s.sfx, 0, 1, d.settings.effects), voices: num(s.voices, 0, 1, d.settings.voices),
      muted: s.muted === true, full: s.full !== false,
      quality: pick(s.quality, ['auto', 'low', 'medium', 'high', 'ultra'], 'auto'),
      camera: pick(s.camera, ['chase', 'close', 'cockpit', 'bonnet'], 'chase'),
      units: pick(s.units, ['kmh', 'mph'], 'kmh'),
      steer: num(s.steer, 0.6, 1.4, 1),
      mouse: s.mouse === true,
      tilt: s.tilt === true,
      autoGas: s.autoGas === true,
      shake: s.shake !== false,
      slowmo: s.slowmo !== false,
      scenes: s.scenes !== false,
    },
  };
}

function load() {
  try { return cleanSave(JSON.parse(localStorage.getItem(KEY))); } catch { return cleanSave(null); }
}

export const save = load();
export let storageOk = true;

export function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(save)); storageOk = true; } catch { storageOk = false; }
}

export function resetProgress() {
  const settings = save.settings;
  Object.assign(save, cleanSave(null), { settings, hero: null });
  persist();
}
