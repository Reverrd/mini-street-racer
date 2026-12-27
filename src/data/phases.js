// The long road after the story's twelve races, in phases of ten levels. Phase 1 is levels 1 to 10, phase 2 is 11 to 20, and so on.
// Levels in LEVELS (story.js) come first; every level after those is made here from its phase. To add a level, add a row to a phase.
// To add a phase, add an entry to PHASES. When PHASES runs out, more are made up for ever, each a little harder than the last.
import { BUSY } from './traffic.js';

export const PHASE_SIZE = 10;
export const phaseOf = (level) => Math.floor(level / PHASE_SIZE);

// name, tint (its colour in the menus), text (what it is about), rival (who you are up against, from PEOPLE), car and paint: theirs.
// skill: how well the headline rival drives at the start and end of the phase. heat: the same for how hard the police push. blocks: roadblocks per chase.
// tease: what the screen at the end of the phase before says about it. prize: credits, xp and maybe a car (cars.js) for finishing it.
// levels: [title, track (! = mirrored), kind, air, traffic, who, what they say]. Rows count from level 1 of the phase unless `from` says otherwise.
// kind: see KINDS. air: see AIR in src/render/looks.js. traffic: see BUSY in traffic.js. Only where there would be some.
export const PHASES = [
  { name: 'Nobody', tint: '#ffc21a', rival: 'vesper', text: 'Four places, one hatchback and a city that has never heard of you.', prize: { money: 2500, xp: 400 } },
  { name: 'The Night League', tint: '#33d0e8', rival: 'kestrel', car: 'apogee', paint: '#16202c', skill: [0.9, 0.935], heat: [0.5, 0.65], blocks: 1, from: 2,
    text: 'The story got out. Now there is a league, and Kestrel has never lost in it.', tease: 'Somebody read about you and built a league around it. Kestrel runs it. Kestrel wins it.', prize: { money: 5000, xp: 700, car: 'ram' },
    levels: [
      ['League night', 'harbour', 'race', 'night', 'none', 'kestrel', 'So you’re the one from the causeway. Get in line.'],
      ['Rush hour', 'city!', 'crowd', 'dusk', 'steady', 'static', 'Everyone’s driving home. Try not to take their mirrors.'],
      ['Against the clock', 'pass', 'trial', 'mist', 'none', 'sister', 'No rivals. Just the road. It’s worse.'],
      ['The new commander', 'desert', 'chase', 'dust', 'quiet', 'vane', 'Rourke let you go. I am not Rourke.'],
      ['Wet paint', 'causeway!', 'race', 'rain', 'none', 'dust', 'It never rains there. You must have annoyed someone.'],
      ['Loose change', 'harbour!', 'takedown', 'night', 'none', 'dock', 'They parked cruisers on my pier. Move one for me.'],
      ['Two’s company', 'pass!', 'duel', 'clear', 'none', 'kestrel', 'Just us this time. No crowd to blame.'],
      ['League final', 'city', 'final', 'rain', 'none', 'kestrel', 'Win this and the league is yours. You won’t.'],
    ] },
  { name: 'Red zone', tint: '#ff5533', rival: 'vane', car: 'brute', paint: '#10141d', skill: [0.925, 0.95], heat: [0.65, 0.85], blocks: 2,
    text: 'Commander Vane has shut the city down. Every road has eyes, and some have walls.', tease: 'Commander Vane has been given every car in the county, and permission to block any road.', prize: { money: 8000, xp: 1000, car: 'gale' },
    levels: [
      ['Curfew', 'city', 'chase', 'clear', 'light', 'vane', 'Nobody drives after ten. That includes you.'],
      ['Out of hours', 'harbour', 'race', 'mist', 'none', 'dock', 'Fog’s so thick the cranes got lost. Perfect.'],
      ['Checkpoint', 'desert!', 'chase', 'clear', 'quiet', 'dust', 'They’ve blocked the highway. There are other ways across a desert.'],
      ['Slip away', 'pass', 'hunted', 'rain', 'none', 'sister', 'Race first. Hide after.'],
      ['Clear the pier', 'causeway', 'takedown', 'dusk', 'quiet', 'marlo', 'Two cruisers between you and the bridge. Not for long.'],
      ['The long minute', 'harbour!', 'trial', 'night', 'none', 'marlo', 'New gearbox. If it falls out, keep going.'],
      ['Shift change', 'city!', 'hunted', 'rain', 'none', 'static', 'You get ninety quiet seconds while they swap cars.'],
      ['Dust trail', 'desert', 'race', 'dust', 'none', 'dust', 'You won’t see me. You’ll taste me.'],
      ['Cold ground', 'pass!', 'chase', 'mist', 'none', 'sister', 'Lights off is not a plan. Mostly.'],
      ['Shutdown', 'city', 'escape', 'storm', 'quiet', 'vane', 'Every car I have. Every road I own. Come on, then.'],
    ] },
  { name: 'Storm season', tint: '#7f9bff', rival: 'ox', car: 'brute', paint: '#3d4a2c', skill: [0.94, 0.96], heat: [0.7, 0.9], blocks: 2,
    text: 'The weather turned and the sensible people went home. Ox likes it better this way.', tease: 'A crew from up north races only in bad weather. Their driver is called Ox. You’ll see why.', prize: { money: 12000, xp: 1400, car: 'umbra' },
    levels: [
      ['First thunder', 'causeway', 'race', 'storm', 'none', 'ox', 'Sun’s for tourists.'],
      ['Sandblind', 'desert', 'trial', 'dust', 'none', 'dust', 'Count the poles. When they stop, turn.'],
      ['Storm drain', 'city!', 'hunted', 'storm', 'light', 'static', 'Half the lights are out. The wrong half.'],
      ['Landslip', 'pass', 'race', 'storm', 'none', 'sister', 'The mountain moved. Mind it.'],
      ['Sea wall', 'harbour', 'duel', 'storm', 'none', 'ox', 'One lap each side of the water. Don’t swim.'],
      ['Flood warning', 'causeway!', 'chase', 'rain', 'quiet', 'vane', 'You could stay home. I would.'],
      ['Nothing to see', 'pass!', 'trial', 'mist', 'none', 'marlo', 'I can’t see you. If I can’t, nobody can.'],
      ['Scrap value', 'harbour!', 'takedown', 'rain', 'none', 'dock', 'Two more for the crusher, please.'],
      ['Last light', 'desert!', 'race', 'dusk', 'none', 'dust', 'Beat the dark across. It’s quicker than you.'],
      ['Eye of it', 'causeway', 'final', 'storm', 'none', 'ox', 'Good night for it.'],
    ] },
  { name: 'The Crown', tint: '#ffd76a', rival: 'vesperFace', car: 'apogee', paint: '#ffc21a', skill: [0.95, 0.97], heat: [0.8, 1], blocks: 3,
    text: 'Everyone you ever beat, on every road you ever drove. Vesper wants the title back.', tease: 'Vesper called. Everybody is coming back for one more, and the helmet stays off.', prize: { money: 20000, xp: 2000 },
    levels: [
      ['Old friends', 'harbour', 'race', 'dusk', 'none', 'dock', 'I kept the snack van open for you.'],
      ['Every window', 'city', 'duel', 'rain', 'none', 'static', 'My streets. Still all corners.'],
      ['No words', 'pass', 'duel', 'mist', 'none', 'sister', '…'],
      ['One more photo', 'desert', 'trial', 'clear', 'none', 'dust', 'The camera’s still there. So’s my record.'],
      ['Old habits', 'city!', 'chase', 'clear', 'quiet', 'rourke', 'I’m retired. My driving isn’t.'],
      ['Both sides', 'causeway!', 'hunted', 'storm', 'none', 'kestrel', 'League rules. There are no rules.'],
      ['Everything they own', 'desert!', 'takedown', 'dust', 'few', 'vane', 'This ends on a straight road.'],
      ['Up the mountain', 'pass!', 'race', 'storm', 'none', 'ox', 'Carry chains. Or don’t.'],
      ['The last chase', 'harbour!', 'escape', 'night', 'none', 'vane', 'I cancelled everyone’s leave for this.'],
      ['The Crown', 'causeway', 'final', 'gold', 'none', 'vesperFace', 'Same road, same sunrise. Let’s see who we are now.'],
    ] },
];

// crowd: a race through traffic, where luck has a say, so second will do.
// What each kind of level asks, given how far through its phase it is (0 to 1) and which phase (1 is the second)
const LAP = { harbour: 34.5, city: 42, pass: 51, desert: 50, causeway: 57 }; // a good lap in a middling car
const heatAt = (P, k) => P.heat[0] + (P.heat[1] - P.heat[0]) * k;
const chase = (P, k, more = {}) => ({ cars: Math.min(5, 3 + Math.round(heatAt(P, k) * 2 - 0.6)), from: 240, heat: +heatAt(P, k).toFixed(2), blocks: P.blocks, ...more });
const KINDS = {
  race: () => ({ need: { place: 1 }, field: 4 }), crowd: () => ({ need: { place: 2 }, field: 3 }), duel: () => ({ need: { place: 1 }, field: 1 }), final: () => ({ need: { place: 1 }, field: 4, laps: 3, pay: 2 }),
  trial: (P, k, n, track) => ({ need: { time: Math.round(LAP[track] * 2 * Math.max(0.95, 1.05 - 0.02 * n)) }, field: 0 }),
  hunted: (P, k) => ({ need: { place: 1 }, field: 3, police: chase(P, k, { from: 1100, cars: 2 + (P.heat[0] > 0.6) }) }),
  chase: (P, k) => ({ need: {}, field: 0, police: chase(P, k) }), takedown: (P, k) => ({ need: { tips: P.heat[0] > 0.6 ? 2 : 1 }, field: 0, police: chase(P, k) }), escape: (P, k) => ({ need: {}, field: 0, laps: 3, pay: 2, police: chase(P, k, { cars: 5, blocks: P.blocks + 1 }) }),
};
const FIELD = [['Tully', 'wren', '#3fa3b8'], ['Bricks', 'brute', '#8a5a44'], ['Neon Jo', 'wren', '#ff4f9a'], ['Lantern', 'yokai', '#ff9a3c'], ['Fern', 'wren', '#6fc36a'], ['Odds', 'yokai', '#f4f1ea']];
const HOUR = { harbour: '19:10', city: '22:40', pass: '01:30', desert: '04:45', causeway: '06:05' }, HOURS = { night: '23:50', dusk: '20:15', storm: '21:30', gold: '06:21' };
const EVER = ['After hours', 'Open roads', 'Long shadows', 'No sleep', 'Second wind'], ROMAN = ['', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const TITLES = { race: ['Lights out', 'Elbows', 'First to the line', 'Close company'], duel: ['One on one', 'Settle it'], trial: ['Empty road', 'Clock watching'], hunted: ['Uninvited', 'Bad timing'], chase: ['Run', 'Blue mirrors', 'Not tonight'], takedown: ['Return to sender', 'Wheels up'], escape: ['Every last one'], final: ['Last one standing'] };
const SAY = { kestrel: 'Again? Fine. Again.', vane: 'I have all night. You have one tank.', ox: 'Bring a coat.', vesperFace: 'I was hoping you’d turn up.' };

// Phase n (0 is the first). Past the end of PHASES it makes one up, always the same one for the same number.
export function phaseAt(n) {
  if (PHASES[n]) return PHASES[n];
  const k = n - PHASES.length, lift = Math.min(1, (k + 1) / 8), who = ['kestrel', 'vane', 'ox', 'vesperFace'][k % 4], base = PHASES.find((p, i) => i && p.rival === who) || PHASES[1], turn = Math.floor(k / EVER.length), name = `${EVER[k % EVER.length]}${turn ? ` ${ROMAN[turn] ?? turn + 1}` : ''}`;
  const pick = (list, i) => list[(i * 7 + n * 5) % list.length], tracks = ['harbour', 'city', 'pass', 'desert', 'causeway'], order = ['race', 'trial', 'chase', 'duel', 'race', 'hunted', 'takedown', 'race', 'chase', k % 2 ? 'escape' : 'final'];
  return { name, tint: base.tint, rival: who, car: base.car, paint: base.paint, skill: [0.955 + 0.01 * lift, 0.965 + 0.01 * lift], heat: [0.85, 1], blocks: 3, text: 'The roads you know, at the hours you don’t.', tease: 'There is always another night, and somebody always wants to see if you still have it.', prize: { money: 20000 + 2000 * k, xp: 2000 },
    levels: order.map((kind, i) => { const track = tracks[(i * 2 + n) % 5], police = ['chase', 'takedown', 'escape', 'hunted'].includes(kind), talker = police ? 'vane' : who === 'vane' ? 'kestrel' : who; return [pick(TITLES[kind], i), track + ((i + n) % 2 ? '!' : ''), kind, pick(['clear', 'rain', 'mist', 'dusk', 'storm', 'night'], i), police && track === 'city' ? 'light' : 'none', talker, SAY[talker]]; }) };
}

const cache = new Map();
// Level i (0 is the first) when it isn't one of the story's own. Same shape as an entry of LEVELS.
export function madeLevel(i) {
  if (cache.has(i)) return cache.get(i);
  const n = phaseOf(i), P = phaseAt(n), at = i % PHASE_SIZE, row = P.levels[at - (P.from || 0)], k = at / (PHASE_SIZE - 1);
  const [title, place, kind, air, busy, who, text] = row, track = place.replace('!', ''), K = KINDS[kind](P, k, n, track), top = P.skill[0] + (P.skill[1] - P.skill[0]) * k;
  const lead = who === P.rival || kind !== 'duel' ? P.rival : who, own = LEAD[lead] || LEAD.kestrel, rivals = [];
  for (let j = 0; j < K.field - 1; j++) { const [name, car, paint] = FIELD[(i * 5 + j) % FIELD.length]; rivals.push([name, car, paint, +(top - 0.05 + 0.015 * j).toFixed(3)]); }
  if (K.field) rivals.push([own[0], own[1], own[2], +top.toFixed(3)]);
  const L = { phase: n, track, flip: place.endsWith('!'), kind, air, busy: BUSY[busy] === undefined ? 'none' : busy, title, clock: HOURS[air] || HOUR[track], reward: Math.round((3800 + i * 150) * (K.pay || 1) / 100) * 100, need: K.need, laps: K.laps, ease: Math.max(0.05, 0.25 - 0.04 * n), police: K.police, rivals, say: [who, text], win: null };
  cache.set(i, L); return L;
}
// Who turns up for the phase's rival, by person: name on the board, car, paint. Commander Vane sends a driver
const LEAD = { kestrel: ['Kestrel', 'apogee', '#16202c'], vane: ['Pursuit One', 'apogee', '#10141d'], ox: ['Ox', 'brute', '#3d4a2c'], vesperFace: ['Vesper', 'apogee', '#ffc21a'], static: ['Static', 'yokai', '#33d0e8'], sister: ['Hush', 'wren', '#5b7f8c'] };
