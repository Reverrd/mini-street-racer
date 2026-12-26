// Who talks, and the five races of the night.
export const PEOPLE = {
  marlo: { name: 'Marlo', role: 'Your mechanic', shell: '#f7f3e8', band: '#15a88f', visor: '#1c1b3a' },
  dock: { name: 'Dockside', role: 'Harbour regular', shell: '#ff7a3c', band: '#f7f3e8', visor: '#2a2148' },
  static: { name: 'Static', role: 'Downtown', shell: '#33d0e8', band: '#ff4f9a', visor: '#141a4a' },
  sister: { name: 'Hush', role: 'Fog Pass', shell: '#5b7f8c', band: '#c8f0e0', visor: '#0f2430' },
  dust: { name: 'Mesa', role: 'Desert crew', shell: '#d9694a', band: '#ffc21a', visor: '#3a1c28' },
  vesper: { name: 'Vesper', role: 'Undefeated', shell: '#1c1b3a', band: '#ffc21a', visor: '#ff5533' },
};

// need.place: finish at least here. need.drift: drift points. need.time: seconds.
// rivals: [person or name, car id, paint, skill]. The last one is the headline rival.
export const LEVELS = [
  {
    track: 'harbour', title: 'Nobody', reward: 800, need: { place: 3 }, ease: 1,
    lines: [
      ['marlo', 'Sun’s going down, the port’s closed, and nobody here knows your name. Good. Nobody blocks a nobody.'],
      ['dock', 'That a hatchback? Cute. The snack van’s the other way.'],
      ['marlo', 'Finish top three and they have to let you in the next one. Tap the brake in a corner to slide it.'],
    ],
    win: ['dock', 'All right. Who’s the hatchback?'],
    rivals: [['Tully', 'pip', '#3fa3b8', 0.640], ['Odds', 'wren', '#f4f1ea', 0.690], ['Dockside', 'brute', '#ff7a3c', 0.740]],
  },
  {
    track: 'city', title: 'Word gets round', reward: 1200, need: { place: 2 }, ease: 0.6,
    lines: [
      ['static', 'Heard about the harbour. Boats don’t turn corners, though. My streets are all corners.'],
      ['marlo', 'Static’s quick and knows it. Top two gets you up to the pass.'],
    ],
    win: ['static', 'Fine. I’ll tell them you’re real.'],
    rivals: [['Tully', 'pip', '#3fa3b8', 0.815], ['Neon Jo', 'wren', '#ff4f9a', 0.835], ['Bricks', 'brute', '#8a5a44', 0.825], ['Static', 'yokai', '#33d0e8', 0.835]],
  },
  {
    track: 'pass', title: 'Quiet roads', reward: 1600, need: { place: 2, drift: 6000 }, ease: 0.35,
    lines: [
      ['sister', '…'],
      ['marlo', 'That’s Hush. Doesn’t say much. Up here they only respect a car going sideways.'],
      ['marlo', 'So: top two, and 6,000 drift points. Slide long, slide often. It fills your boost too.'],
    ],
    win: ['sister', 'Good lines.'],
    rivals: [['Odds', 'wren', '#f4f1ea', 0.845], ['Fern', 'pip', '#6fc36a', 0.875], ['Lantern', 'yokai', '#ff9a3c', 0.835], ['Hush', 'wren', '#5b7f8c', 0.905]],
  },
  {
    track: 'desert', title: 'Flat out', reward: 2200, need: { place: 1, time: 100 }, ease: 0.2,
    lines: [
      ['dust', 'Out here there’s no traffic, no police and no excuses. Just the clock and me.'],
      ['marlo', 'It’s all top speed. Win it, and win it before the clock runs out, or Vesper won’t even look at you.'],
      ['dust', 'Sun’s up in an hour, rookie. Be somewhere by then.'],
    ],
    win: ['dust', 'Go on. The coast’s that way. Vesper’s waiting.'],
    rivals: [['Bricks', 'brute', '#8a5a44', 0.875], ['Neon Jo', 'wren', '#ff4f9a', 0.895], ['Lantern', 'yokai', '#ff9a3c', 0.865], ['Mesa', 'brute', '#d9694a', 0.925]],
  },
  {
    track: 'causeway', title: 'First light', reward: 4000, need: { place: 1 },
    lines: [
      ['vesper', 'You started tonight at the harbour in a borrowed spot. I was watching.'],
      ['vesper', 'I’ve owned this road every sunrise for six years. Three laps. Then we’ll both know.'],
      ['marlo', 'Whatever happens, they know your name now. Go and make them say it.'],
    ],
    win: ['vesper', 'Six years. …Same time tomorrow?'],
    rivals: [['Static', 'yokai', '#33d0e8', 0.875], ['Hush', 'wren', '#5b7f8c', 0.915], ['Mesa', 'brute', '#d9694a', 0.905], ['Dockside', 'brute', '#ff7a3c', 0.855], ['Vesper', 'apogee', '#2b2a55', 0.875]],
  },
];

export const DIFFICULTY = {
  easy: { name: 'Easy', skill: 0.68, ease: 1, pay: 0.7 },
  medium: { name: 'Medium', skill: 0.86, ease: 0.4, pay: 1 },
  hard: { name: 'Hard', skill: 0.98, ease: 0, pay: 1.5 },
};

export const QUICK_RIVALS = [
  ['Tully', 'pip', '#3fa3b8'], ['Bricks', 'brute', '#8a5a44'], ['Neon Jo', 'wren', '#ff4f9a'],
  ['Lantern', 'yokai', '#ff9a3c'], ['Fern', 'wren', '#6fc36a'],
];

export const PLAYER_START_MONEY = 0;

export function describeNeed(need) {
  const p = need.place === 1 ? 'Win the race' : `Finish in the top ${need.place}`;
  if (need.drift) return `${p} with ${need.drift.toLocaleString('en')} drift points`;
  if (need.time) return `${p} in under ${Math.floor(need.time / 60)}:${String(need.time % 60).padStart(2, '0')}`;
  return p;
}
