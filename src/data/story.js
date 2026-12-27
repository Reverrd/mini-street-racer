import { BUSY } from './traffic.js';
import { madeLevel, phaseOf } from './phases.js';
// Who's who, and the races of the story, over three nights. What they say is in scenes.js.
// cast: which of the people in public/assets/models/people plays them. Portraits: public/assets/images/people/<face>.webp
import { STORY_GOALS, madeGoals } from './goals.js';

export const PEOPLE = {
  driverA: { name: 'You', role: 'The new driver', face: 'driver-a', cast: 'm027' },
  driverB: { name: 'You', role: 'The new driver', face: 'driver-b', cast: 'f019' },
  marlo: { name: 'Marlo', role: 'Your mechanic', face: 'marlo', cast: 'm006' },
  dock: { name: 'Dockside', role: 'Harbour regular', face: 'dockside', cast: 'm024' },
  static: { name: 'Static', role: 'Downtown', face: 'static', cast: 'm022' },
  sister: { name: 'Hush', role: 'Fog Pass', face: 'hush', cast: 'f003' },
  dust: { name: 'Mesa', role: 'Desert crew', face: 'mesa', cast: 'f004' },
  rourke: { name: 'Captain Rourke', role: 'Night Unit, city police', face: 'rourke', cast: 'm172' },
  vesper: { name: 'Vesper', role: 'Undefeated', shell: '#1c1b3a', band: '#ffc21a', visor: '#ff5533', cast: 'f009' }, // never takes the helmet off, until the last race
  vesperFace: { name: 'Vesper', role: 'Helmet off', face: 'vesper', cast: 'f009' },
  // Later phases (phases.js). They keep their helmets on
  kestrel: { name: 'Kestrel', role: 'The Night League', shell: '#16202c', band: '#33d0e8', visor: '#bff3ff' },
  vane: { name: 'Commander Vane', role: 'Highway Division', shell: '#e9ecf2', band: '#ff5533', visor: '#1a2030' },
  ox: { name: 'Ox', role: 'Storm crew', shell: '#3d4a2c', band: '#f4f1ea', visor: '#ffb45c' },
};
export const HEROES = ['driverA', 'driverB'];

export const NIGHTS = ['First night: nobody', 'Second night: wanted', 'Third night: the way out'];

// night: which of NIGHTS it belongs to. clock: shown on the card, and matches the sky of that place.
// need.place: finish at least here. Without it the job is to get away: reach the end without being caught.
// need.drift: drift points. need.time: seconds. need.tips: police cars rolled over.
// flip: the track mirrored. laps: if not the track's usual number.
// police: { cars, from: metres driven before they join, heat: 0 to 1, how quick and rough they are, blocks: how many roadblocks they may set }
// rivals: [person or name, car id, paint, skill]. The last one is the headline rival.
export const LEVELS = [
  {
    night: 0, track: 'harbour', busy: 'none', title: 'Nobody', clock: '18:52', reward: 800, need: { place: 3 }, ease: 1,
    win: ['dock', 'All right. Who’s the hatchback?'],
    rivals: [['Tully', 'pip', '#3fa3b8', 0.640], ['Odds', 'wren', '#f4f1ea', 0.690], ['Dockside', 'brute', '#ff7a3c', 0.740]],
  },
  {
    night: 0, track: 'city', busy: 'quiet', title: 'Word gets round', clock: '22:30', reward: 1200, need: { place: 2 }, ease: 0.6,
    win: ['static', 'Fine. I’ll tell them you’re real.'],
    rivals: [['Tully', 'pip', '#3fa3b8', 0.815], ['Neon Jo', 'wren', '#ff4f9a', 0.835], ['Bricks', 'brute', '#8a5a44', 0.825], ['Static', 'yokai', '#33d0e8', 0.835]],
  },
  {
    night: 0, track: 'city', flip: true, busy: 'few', title: 'Blue lights', clock: '23:10', reward: 1300, need: {}, police: { cars: 2, from: 220, heat: 0.12 },
    win: ['rourke', 'Fast. Good. I was getting bored.'],
    rivals: [],
  },
  {
    night: 0, track: 'pass', busy: 'none', title: 'Quiet roads', clock: '01:15', reward: 1600, need: { place: 2 }, ease: 0.35,
    win: ['sister', 'Good lines. Someone called the police on you tonight. Someone who races.'],
    rivals: [['Odds', 'wren', '#f4f1ea', 0.845], ['Fern', 'pip', '#6fc36a', 0.875], ['Lantern', 'yokai', '#ff9a3c', 0.835], ['Hush', 'wren', '#5b7f8c', 0.905]],
  },
  {
    night: 0, track: 'desert', busy: 'none', title: 'Flat out', clock: '04:40', reward: 2200, need: { place: 1, time: 100 }, ease: 0.2,
    win: ['dust', 'Go home and sleep, rookie. Tomorrow everyone will be looking for you.'],
    rivals: [['Bricks', 'brute', '#8a5a44', 0.875], ['Neon Jo', 'wren', '#ff4f9a', 0.895], ['Lantern', 'yokai', '#ff9a3c', 0.865], ['Mesa', 'brute', '#d9694a', 0.925]],
  },
  {
    night: 1, track: 'harbour', flip: true, busy: 'none', title: 'Sirens at the docks', clock: '19:05', reward: 2400, need: { place: 2 }, ease: 0.35, police: { cars: 2, from: 700, heat: 0.4 },
    win: ['dock', 'You raced us and them at the same time. Remind me not to owe you money.'],
    rivals: [['Fern', 'pip', '#6fc36a', 0.86], ['Static', 'yokai', '#33d0e8', 0.855], ['Dockside', 'brute', '#ff7a3c', 0.875]],
  },
  {
    night: 1, track: 'pass', flip: true, busy: 'few', title: 'One road down', clock: '02:20', reward: 2800, need: { tips: 1 }, police: { cars: 3, from: 260, heat: 0.45, blocks: 1 },
    win: ['rourke', 'You stopped to see if my driver climbed out. Noted.'],
    rivals: [],
  },
  {
    night: 1, track: 'desert', flip: true, busy: 'none', title: 'Long way round', clock: '04:05', reward: 3200, need: { place: 1 }, ease: 0.2, police: { cars: 2, from: 1300, heat: 0.5, blocks: 1 },
    win: ['dust', 'Right. I’m with you now. So is Dockside, and Dockside hates everyone.'],
    rivals: [['Bricks', 'brute', '#8a5a44', 0.9], ['Lantern', 'yokai', '#ff9a3c', 0.88], ['Mesa', 'apogee', '#d9694a', 0.84]],
  },
  {
    night: 1, track: 'causeway', busy: 'none', title: 'Salt road', clock: '05:55', reward: 3400, need: { place: 1 }, laps: 2, ease: 0.25,
    win: ['sister', 'Here. This is Vesper’s road.'],
    rivals: [['Dockside', 'brute', '#ff7a3c', 0.86], ['Odds', 'wren', '#f4f1ea', 0.88], ['Neon Jo', 'wren', '#ff4f9a', 0.89], ['Hush', 'wren', '#5b7f8c', 0.91]],
  },
  {
    night: 2, track: 'harbour', busy: 'none', title: 'The yard', clock: '19:20', reward: 3600, need: { place: 1, drift: 4000 }, ease: 0.15,
    win: ['dock', 'Good chairs, these.'],
    rivals: [['Quill', 'wren', '#c9c4ff', 0.9], ['Ash', 'yokai', '#6b6f7a', 0.885], ['Sable', 'apogee', '#23242e', 0.83]],
  },
  {
    night: 2, track: 'city', busy: 'few', title: 'Every car they have', clock: '23:15', reward: 4500, need: { tips: 2 }, police: { cars: 4, from: 200, heat: 0.7, blocks: 2 },
    win: ['rourke', 'I’ve just listened to a very interesting tape. One race. The causeway, at dawn. I’ll look the other way. For a while.'],
    rivals: [],
  },
  {
    night: 2, track: 'causeway', busy: 'none', title: 'First light', clock: '06:08', reward: 6000, need: { place: 1 }, police: { cars: 2, from: 6000, heat: 0.55 },
    win: ['vesperFace', 'Six years in that helmet. …It’s a nice morning. I’d forgotten.'],
    rivals: [['Static', 'yokai', '#33d0e8', 0.895], ['Hush', 'wren', '#5b7f8c', 0.92], ['Mesa', 'brute', '#d9694a', 0.915], ['Vesper', 'apogee', '#2b2a55', 0.885]],
  },
];

export const DIFFICULTY = {
  easy: { name: 'Easy', skill: 0.68, ease: 1, pay: 0.7, heat: 0.15, blocks: 0 },
  medium: { name: 'Medium', skill: 0.86, ease: 0.4, pay: 1, heat: 0.45, blocks: 1 },
  hard: { name: 'Hard', skill: 0.98, ease: 0, pay: 1.5, heat: 0.8, blocks: 2 },
};

export const QUICK_RIVALS = [
  ['Tully', 'pip', '#3fa3b8'], ['Bricks', 'brute', '#8a5a44'], ['Neon Jo', 'wren', '#ff4f9a'],
  ['Lantern', 'yokai', '#ff9a3c'], ['Fern', 'wren', '#6fc36a'],
];

export const PLAYER_START_MONEY = 0;

export function describeNeed(need, police) {
  const jobs = [need.smash && `smash ${need.smash.toLocaleString('en')} points’ worth`, need.hits && `hit ${need.hits} targets with the pulse`, need.air && `stay in the air for ${need.air.toFixed(1)} s`, need.speed && `reach ${Math.round(need.speed * 3.6)} km/h`, need.knocks != null && `crash no more than ${need.knocks === 1 ? 'once' : `${need.knocks} times`}`].filter(Boolean);
  if (!need.place && need.drift) jobs.push(`score ${need.drift.toLocaleString('en')} drift points`);
  if (jobs.length) { if (need.place) jobs.unshift(need.place === 1 ? 'win' : `finish in the top ${need.place}`); if (police) jobs.push('don’t get caught'); if (need.time) jobs.push(`finish in under ${Math.floor(need.time / 60)}:${String(need.time % 60).padStart(2, '0')}`); const p = jobs.length > 1 ? `${jobs.slice(0, -1).join(', ')} and ${jobs.at(-1)}` : jobs[0]; return p[0].toUpperCase() + p.slice(1); }
  if (!need.place && !police && need.time) return `Finish in under ${Math.floor(need.time / 60)}:${String(need.time % 60).padStart(2, '0')}`;
  if (!need.place) return `Get away from the police${need.tips ? ` and tip over ${need.tips === 1 ? 'one of their cars' : `${need.tips} of their cars`}` : ''}`;
  let p = need.place === 1 ? 'Win the race' : `Finish in the top ${need.place}`;
  if (need.drift) p += ` with ${need.drift.toLocaleString('en')} drift points`;
  if (need.time) p += ` in under ${Math.floor(need.time / 60)}:${String(need.time % 60).padStart(2, '0')}`;
  return police ? `${p}, and don’t get caught` : p;
}

// Level i, whether it is one of the story's own or made from its phase. There is no last one.
export const levelAt = (i) => LEVELS[i] || madeLevel(i);
export const goalsAt = (i) => STORY_GOALS[i] || madeGoals(i, phaseOf(i), madeLevel(i));

// Everything the race needs to know about one story level
export function levelSetup(i, trackById) {
  const L = levelAt(i), track = trackById(L.track, L.flip, L.air);
  return { level: i, goals: goalsAt(i), track, laps: L.laps || track.laps, rivals: L.rivals, need: L.need, ease: Math.min(1, (L.ease || 0) + (BUSY[L.busy]?.n || 0) * 0.02), police: L.police, traffic: BUSY[L.busy] };
}
