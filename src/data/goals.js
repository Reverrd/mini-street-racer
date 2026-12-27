// Objectives, challenges, badges, driver levels and upgrades. Numbers here are safe to change.
// kind: what is measured, from src/game/run.js. n: how much. cash: credits the first time (a third after that). xp: towards your driver level.
const g = (kind, n, cash = 80, xp = 60) => ({ kind, n, cash, xp });
const num = (n) => n.toLocaleString('en');
export const kmh = (v, mph) => (mph ? `${Math.round(v * 2.237)} mph` : `${Math.round(v * 3.6)} km/h`);
// How each kind reads. show: how far along you are
export const WORDS = {
  speed: { say: (n, m) => `Reach ${kmh(n, m)}`, done: 'Speed challenge completed', show: (v, n, m) => `${kmh(v, m)}` }, passes: { say: (n) => `Overtake ${n} ${n > 1 ? 'rivals' : 'rival'}`, done: 'Overtakes completed' }, smash: { say: (n) => `Destroy ${n} roadside objects`, done: 'Destruction bonus' }, stations: { say: (n) => (n > 1 ? `Blow up ${n} fuel stops` : 'Blow up a fuel stop'), done: 'Destruction bonus' }, billboards: { say: (n) => (n > 1 ? `Bring down ${n} billboards` : 'Bring down a billboard'), done: 'Destruction bonus' }, points: { say: (n) => `Smash ${num(n)} points’ worth`, done: 'Destruction bonus', show: (v) => num(v) },
  hits: { say: (n) => `Hit ${n} targets with the pulse`, done: 'Sharpshooter' }, air: { say: (n) => `Stay in the air for ${n.toFixed(1)} s`, done: 'Big air', show: (v) => `${v.toFixed(1)} s` }, slide: { say: (n) => `One slide worth ${num(n)}`, done: 'Perfect slide', show: (v) => num(Math.round(v / 10) * 10) }, drift: { say: (n) => `${num(n)} drift points in all`, done: 'Drift target reached', show: (v) => num(v) },
  lead: { say: (n) => `Lead for ${n} seconds`, done: 'Out in front', show: (v) => `${Math.floor(v)} s` }, tips: { say: (n) => `Tip over ${n} police ${n > 1 ? 'cars' : 'car'}`, done: 'Police down' }, gates: { say: (n) => `${n} clean checkpoints in a row`, done: 'Clean run' }, escape: { say: () => 'Shake off the police', done: 'You lost them' }, nitro: { say: (n) => `Boost for ${n} s without letting go`, done: 'Full burn', show: (v) => `${v.toFixed(1)} s` }, faster: { say: (n) => `Beat your own checkpoint time ${n > 1 ? 'twice' : 'once'}`, done: 'Faster than yourself' },
  coins: { say: (n) => `Collect ${n} coins`, done: 'Pockets full' }, powers: { say: (n) => (n > 1 ? `Pick up ${n} power-ups` : 'Pick up a power-up'), done: 'Powered up' },
  flawless: { say: (n) => (n ? `Finish with no more than ${n} crashes` : 'Finish without a crash'), done: 'Clean finish', end: true }, tidy: { say: (n) => `Finish with less than ${n}% damage`, done: 'Barely a scratch', end: true }, quick: { say: (n) => `Finish in under ${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`, done: 'Beat the clock', end: true },
};

// Three for every story race, on top of what the race itself asks. The third is given out once one of the others is done.
export const STORY_GOALS = [
  [g('passes', 2), g('smash', 3), g('air', 0.8)],
  [g('hits', 3, 90), g('speed', 61.12, 90), g('flawless', 3, 110)],
  [g('gates', 3, 100), g('escape', 1, 120), g('stations', 1, 100)],
  [g('drift', 2500, 120), g('tidy', 35, 120), g('faster', 1, 120)],
  [g('speed', 62.5, 130), g('lead', 20, 140), g('nitro', 3, 120)],
  [g('billboards', 2, 130), g('passes', 2, 140), g('escape', 1, 150)],
  [g('smash', 6, 150), g('hits', 4, 150), g('gates', 4, 170)],
  [g('air', 1.2, 160), g('lead', 25, 170), g('flawless', 4, 180)],
  [g('passes', 3, 170), g('speed', 63.9, 180), g('drift', 2500, 180)],
  [g('slide', 1200, 190), g('smash', 7, 190), g('tidy', 40, 200)],
  [g('hits', 6, 210), g('stations', 2, 220), g('gates', 4, 220)],
  [g('lead', 20, 260), g('speed', 65.28, 250), g('flawless', 4, 300)],
];
// Quick play draws three of these, never the same kind twice. [easy, medium, hard]
const POOL = { passes: [2, 3, 4], smash: [3, 5, 8], hits: [3, 5, 7], speed: [55.56, 61.12, 65.28], air: [0.7, 1, 1.3], slide: [500, 900, 1400], drift: [1200, 2500, 4500], lead: [10, 20, 30], gates: [3, 4, 6], nitro: [2, 2.8, 3.4], stations: [1, 1, 2], billboards: [1, 2, 3], coins: [15, 25, 40], powers: [1, 2, 3], flawless: [5, 3, 1], tidy: [60, 40, 20] };
export function quickGoals(difficulty, police, seed) {
  const k = { easy: 0, medium: 1, hard: 2 }[difficulty] ?? 1, names = Object.keys(POOL), out = []; let r = seed >>> 0; const rand = () => { r = (Math.imul(r, 1664525) + 1013904223) >>> 0; return r / 4294967296; };
  if (police && rand() < 0.6) out.push(g('escape', 1, 60 + 30 * k, 40 + 20 * k)); while (out.length < 3) { const n = names[Math.floor(rand() * names.length)]; if (!out.some((x) => x.kind === n)) out.push(g(n, POOL[n][k], 40 + 30 * k, 35 + 20 * k)); } return out;
}

// Objectives for a level that phases.js makes: three that suit it, always the same three
export function madeGoals(level, phase, L) {
  const P = Math.min(phase, 6), all = { smash: 5 + P, hits: 4 + (P >> 1), speed: [61.12, 62.5, 63.9, 65.28][Math.min(3, P >> 1)], air: 1, slide: 800 + 100 * P, drift: 2500, gates: 4, nitro: 3, stations: 2, billboards: 2, coins: 25, powers: 2, tidy: 40, flawless: 4 }, cash = 150 + 40 * P, xp = 70 + 10 * P;
  if (L.rivals.length > 1) Object.assign(all, { passes: Math.min(3, L.rivals.length), lead: 25 }); const names = Object.keys(all), out = L.police ? [g('escape', 1, cash, xp)] : [];
  for (let r = level * 7 + 3; out.length < 3; r += 5) { const n = names[r % names.length]; if (!out.some((x) => x.kind === n)) out.push(g(n, all[n], cash, xp)); else r++; } return out;
}

// One-off jobs, opened by your driver level. need is what winning takes; goals are extra.
const QUIET = [];
export const CHALLENGES = [
  { id: 'clearout', title: 'Clear-out', level: 1, track: 'harbour', laps: 2, need: { smash: 2500, time: 130 }, rivals: QUIET, reward: 500, xp: 120, who: 'dock', text: 'The harbour wants its old junk gone. Nobody said how.', goals: [g('stations', 1), g('air', 0.8), g('hits', 5)] },
  { id: 'targets', title: 'Target practice', level: 2, track: 'city', laps: 1, need: { hits: 8, time: 95 }, rivals: QUIET, reward: 600, xp: 140, who: 'marlo', text: 'I fitted the pulse. Show me you can aim it.', goals: [g('billboards', 2), g('flawless', 3), g('speed', 58.34)] },
  { id: 'gloves', title: 'Kid gloves', level: 2, track: 'causeway', laps: 1, need: { knocks: 1, time: 85 }, rivals: QUIET, reward: 700, xp: 160, who: 'sister', text: 'One touch. That’s all you get.', goals: [g('gates', 3), g('slide', 400), g('nitro', 2.5)] },
  { id: 'trap', title: 'Speed trap', level: 3, track: 'desert', laps: 2, need: { place: 2, speed: 61.12 }, ease: 0.3, rivals: [['Fern', 'pip', '#6fc36a', 0.84], ['Neon Jo', 'wren', '#ff4f9a', 0.86], ['Mesa', 'brute', '#d9694a', 0.88]], reward: 900, xp: 180, who: 'dust', text: 'There’s a camera on the lake bed. Give it something to photograph.', goals: [g('lead', 15), g('passes', 3), g('nitro', 3)] },
  { id: 'sideways', title: 'Sideways', level: 3, track: 'pass', laps: 2, need: { drift: 7000 }, rivals: QUIET, reward: 1000, xp: 200, who: 'sister', text: 'Don’t race it. Slide it.', goals: [g('slide', 1200), g('gates', 3), g('faster', 1)] },
  { id: 'heat', title: 'Turn up the heat', level: 4, track: 'city', flip: true, laps: 2, need: { hits: 5 }, police: { cars: 3, from: 150, heat: 0.5, blocks: 2 }, rivals: QUIET, reward: 1300, xp: 240, who: 'static', text: 'They want a chase, so give them one. Then vanish.', goals: [g('escape', 1), g('stations', 1), g('tips', 1)] },
  { id: 'flight', title: 'Flight school', level: 5, track: 'harbour', flip: true, laps: 2, need: { air: 1.2, smash: 1500 }, rivals: QUIET, reward: 1400, xp: 260, who: 'dock', text: 'I put a bet on you reaching the other crane. Don’t ask how much.', goals: [g('speed', 61.12), g('billboards', 3), g('flawless', 4)] },
  { id: 'everyone', title: 'Everyone at once', level: 6, track: 'causeway', laps: 2, need: { place: 1 }, ease: 0.1, police: { cars: 2, from: 900, heat: 0.55, blocks: 1 }, rivals: [['Dockside', 'brute', '#ff7a3c', 0.89], ['Static', 'yokai', '#33d0e8', 0.89], ['Mesa', 'brute', '#d9694a', 0.9], ['Hush', 'wren', '#5b7f8c', 0.91]], reward: 2200, xp: 400, who: 'marlo', text: 'All of them, one road, and Rourke’s awake. I packed sandwiches.', goals: [g('lead', 25, 200), g('passes', 4, 200), g('escape', 1, 200)] },
];

// Driver level: how far your name has travelled. Total XP needed for each.
export const RANKS = [['Nobody', 0], ['Known plate', 300], ['Street name', 800], ['Regular', 1600], ['Contender', 2800], ['Headliner', 4500], ['Talk of the city', 7000], ['Legend', 10000]];
export const rankOf = (xp) => { let i = 0; while (RANKS[i + 1] && xp >= RANKS[i + 1][1]) i++; const from = RANKS[i][1], to = RANKS[i + 1]?.[1]; return { level: i + 1, name: RANKS[i][0], from, to, share: to ? (xp - from) / (to - from) : 1 }; };

// Badges count over your whole career. Each has three stars. best: a record instead of a total
export const BADGES = [
  { id: 'wins', name: 'Front of the pack', text: (n) => `Win ${n} races`, at: [3, 12, 40] }, { id: 'metres', name: 'Mileage', text: (n) => `Drive ${n / 1000} km`, at: [25000, 100000, 300000] }, { id: 'passes', name: 'Coming through', text: (n) => `Overtake ${n} times`, at: [15, 60, 200] },
  { id: 'broke', name: 'Wrecking crew', text: (n) => `Destroy ${n} roadside objects`, at: [25, 100, 300] }, { id: 'stations', name: 'Short fuse', text: (n) => `Blow up ${n} fuel stops`, at: [4, 16, 50] }, { id: 'hits', name: 'Sharpshooter', text: (n) => `Land ${n} pulse shots`, at: [15, 60, 200] },
  { id: 'drift', name: 'Sideways', text: (n) => `Score ${num(n)} drift points`, at: [10000, 50000, 200000] }, { id: 'cleanGates', name: 'Steady hands', text: (n) => `Pass ${n} checkpoints without a crash`, at: [20, 80, 250] }, { id: 'escapes', name: 'Now you see me', text: (n) => `Shake off the police ${n} times`, at: [2, 8, 25] }, { id: 'tips', name: 'Wheels up', text: (n) => `Tip over ${n} police cars`, at: [2, 8, 25] },
  { id: 'coins', name: 'Loose change', text: (n) => `Collect ${num(n)} coins`, at: [100, 600, 2500] },
  { id: 'goals', name: 'Job done', text: (n) => `Complete ${n} objectives`, at: [6, 25, 80] }, { id: 'air', name: 'Weather report', text: (n) => `Stay in the air for ${n} s`, at: [1, 1.4, 1.8], best: true }, { id: 'top', name: 'Flat out', text: (n, m) => `Reach ${kmh(n, m)}`, at: [61.12, 69.45, 77.78], best: true },
];
export const STAR = { cash: [150, 400, 1000], xp: [60, 150, 300] };

// Bought in the garage for one car at a time. level: driver level needed for each step. add: what a full set of three does
export const UPGRADES = {
  engine: { name: 'Engine', text: 'Higher top speed and harder acceleration', add: { top: 0.05, accel: 0.12 } },
  grip: { name: 'Tyres', text: 'Sharper turning and shorter braking', add: { handling: 0.07, brake: 0.12 } },
  drift: { name: 'Boost', text: 'Slides fill the tank faster', add: { drift: 0.3 } },
};
export const STEPS_UP = [{ price: 400, level: 2 }, { price: 900, level: 4 }, { price: 1800, level: 6 }];
export const tuned = (spec, t) => { if (!t) return spec; const out = { ...spec }; for (const [k, u] of Object.entries(UPGRADES)) for (const [s, n] of Object.entries(u.add)) out[s] = spec[s] * (1 + (n * (t[k] || 0)) / 3); return out; };
