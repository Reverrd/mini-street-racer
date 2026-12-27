// Tracks: a loose loop of [x, z] control points (smoothed and resampled in game/track.js),
// hills as [amplitude, cycles per lap, phase], and a theme that drives the renderer.
// forks: places where the road splits. `at` is how far round the lap (0 to 1), `len` metres until the roads
// join again, `side` 1 for right or -1 for left. A branch inside a bend is a shortcut, outside it is longer.
// kind: what it is made of (road, alley, works, gravel, dirt, forest or sand, see GROUND in game/track.js), wide: how far away it runs,
// rise: metres it climbs (or drops) in the middle, name: what it is called when you reach it.
// works: tunnels, bridges and signs to look at, drawn by render/structures.js. `at` and `len` are metres from the start; keep them off forks and ramps.
// ramps: jumps on one half of the road. `at` as above, `lat` metres right of the middle. mirror: its name when driven mirrored.
export const TRACKS = [
  {
    id: 'harbour', name: 'Container Row', place: 'Harbour', time: '18:52', scale: 1.15, laps: 2,
    points: [[0, 0], [0, 220], [40, 330], [150, 360], [240, 300], [260, 180], [340, 100], [350, -40], [290, -150], [180, -170], [110, -90], [40, -130]],
    baseY: 2.4, hills: [],
    forks: [{ at: 0.251, len: 320, side: -1 }, { at: 0.517, len: 310, side: 1, kind: 'works', name: 'Scrapyard lane' }],
    ramps: [{ at: 0.154, lat: -4.2 }, { at: 0.8, lat: -4.2 }], mirror: 'Container Row, outbound',
    works: [{ kind: 'flyover', at: 178, name: 'Port Road' }, { kind: 'sign', at: 402, left: [['Loading sheds', '←'], ['Quayside', '↑']] }, { kind: 'sign', at: 1290, left: [['Glass Mile', '9 km'], ['Fog Pass', '31 km']], right: [['Ferry', '↑']] }],
    theme: {
      kind: 'harbour', skyTop: '#39307a', skyMid: '#e0607a', skyLow: '#ffb45c', fog: '#e88a6d', fogNear: 120, fogFar: 640,
      sun: { dir: [-0.5, 0.1, 0.9], color: '#fff0c0', size: 0.05 }, stars: 0,
      hemi: ['#ffc7b0', '#5a4a78', 2.1], key: ['#ffb070', 2.3],
      road: '#4b4763', line: '#fff2d6', ground: ['#85708a', '#77637f'], shoulder: '#6a5b7a', barrier: ['#f7f3e8', '#ff5533'],
      water: '#6a5fa8', hillsFar: '#8f5a8e', lamp: '#ffd27a',
    },
    music: { bpm: 112, root: 45, prog: [0, -4, 3, -2] },
  },
  {
    id: 'city', name: 'Glass Mile', place: 'Downtown', time: '22:30', scale: 1.1, laps: 2,
    points: [[0, 0], [0, 260], [60, 330], [200, 330], [262, 260], [262, 160], [325, 100], [460, 100], [525, 35], [525, -120], [460, -185], [310, -185], [235, -100], [150, -100], [80, -165], [15, -120]],
    baseY: 1, hills: [[2.2, 2, 0.4]],
    forks: [{ at: 0.1, len: 200, side: -1, wide: 26, ease: 90, kind: 'alley', name: 'Kitchen Alley' }, { at: 0.217, len: 320, side: -1 }, { at: 0.504, len: 310, side: 1 }, { at: 0.67, len: 280, side: -1, wide: 32, ease: 126, kind: 'works', name: 'The dig' }],
    ramps: [{ at: 0.413, lat: 4.2 }, { at: 0.847, lat: 4.2 }], mirror: 'Glass Mile, uptown',
    works: [{ kind: 'underpass', at: 922, len: 92, name: 'Station Square' }, { kind: 'sign', at: 118, left: [['Downtown', '↑'], ['Harbour', '9 km']], right: [['Station Sq.', '↑']] }, { kind: 'sign', at: 1030, left: [['Old Town', '↑'], ['Riverside', '→']] }],
    theme: {
      kind: 'city', skyTop: '#0c1036', skyMid: '#27337e', skyLow: '#8f4bb0', fog: '#303180', fogNear: 90, fogFar: 520,
      sun: null, stars: 120, rain: true,
      hemi: ['#b4bcff', '#5a4a90', 2.9], key: ['#d0d4ff', 1.8],
      road: '#40406a', line: '#dfe6ff', ground: ['#34356a', '#2c2d5c'], shoulder: '#4a4a80', barrier: ['#5a5ca0', '#ff4f9a'],
      hillsFar: null, lamp: '#7fe8ff',
    },
    music: { bpm: 124, root: 41, prog: [0, 3, -2, 5] },
  },
  {
    id: 'pass', name: 'Fog Pass', place: 'Mountain road', time: '01:15', scale: 1.12, laps: 2,
    points: [[0, 0], [5, 180], [85, 275], [65, 390], [140, 490], [260, 450], [280, 325], [365, 255], [480, 290], [570, 200], [510, 85], [385, 105], [300, 35], [340, -80], [255, -170], [130, -120], [30, -130]],
    baseY: 16, hills: [[11, 1, -1.2], [4, 3, 0.5]],
    forks: [{ at: 0.19, len: 280, side: -1, wide: 38, ease: 140, kind: 'forest', rise: 5, name: 'Logging road' }, { at: 0.329, len: 320, side: 1 }, { at: 0.48, len: 280, side: -1, wide: 38, ease: 140, kind: 'gravel', rise: -4, name: 'Old quarry' }, { at: 0.65, len: 240, side: 1, wide: 32, ease: 108, kind: 'dirt', rise: 3, name: 'Hunters’ path' }, { at: 0.814, len: 310, side: 1 }],
    ramps: [{ at: 0.148, lat: 4.2 }, { at: 0.613, lat: -4.2 }], mirror: 'Fog Pass, downhill',
    works: [{ kind: 'tunnel', at: 168, len: 96, name: 'Raven Tunnel  96 m' }, { kind: 'sign', at: 412, left: [['Summit', '4 km'], ['Dry Lake', '58 km']] }, { kind: 'tunnel', at: 1842, len: 74, name: 'Old Mill Tunnel' }],
    theme: {
      kind: 'pass', skyTop: '#0b2140', skyMid: '#23507a', skyLow: '#7fb3bd', fog: '#4f8096', fogNear: 40, fogFar: 400,
      sun: { dir: [0.35, 0.42, 0.8], color: '#f2fbff', size: 0.045 }, stars: 260,
      hemi: ['#b5e0ee', '#28505a', 2.2], key: ['#d8f2ff', 1.6],
      road: '#3b4a5c', line: '#ffe28a', ground: ['#2f6158', '#28544f'], shoulder: '#57707a', barrier: ['#c3d3d8', '#c3d3d8'],
      hillsFar: '#3b6c84', lamp: '#ffe6a8',
    },
    music: { bpm: 118, root: 38, prog: [0, -2, -4, 3] },
  },
  {
    id: 'desert', name: 'Dry Lake', place: 'Desert highway', time: '04:40', scale: 1.0, laps: 2,
    points: [[0, 0], [0, 300], [90, 450], [260, 480], [390, 370], [540, 340], [680, 420], [815, 340], [805, 165], [650, 80], [565, -70], [390, -140], [240, -70], [110, -140], [20, -115]],
    baseY: 4, hills: [[4.5, 2, 1], [1.6, 5, 0]],
    forks: [{ at: 0.14, len: 280, side: -1, wide: 26, ease: 126, kind: 'gravel', rise: 3, name: 'Survey track' }, { at: 0.277, len: 380, side: 1 }, { at: 0.45, len: 340, side: -1, wide: 50, ease: 170, kind: 'sand', rise: 5, name: 'Dune run' }, { at: 0.692, len: 310, side: 1 }, { at: 0.84, len: 200, side: 1, wide: 26, ease: 90, kind: 'dirt', name: 'Cattle track' }],
    ramps: [{ at: 0.104, lat: -4.2 }, { at: 0.592, lat: -4.2 }], mirror: 'Dry Lake, westbound',
    works: [{ kind: 'sign', at: 150, left: [['Dry Lake', '12 km'], ['Fuel', '3 km']] }, { kind: 'railway', at: 1655 }, { kind: 'sign', at: 2410, left: [['Coast', '94 km'], ['Fog Pass', '58 km']] }],
    theme: {
      kind: 'desert', skyTop: '#1f3a78', skyMid: '#4fa0a8', skyLow: '#ffc9a0', fog: '#c79a98', fogNear: 160, fogFar: 820,
      sun: null, stars: 80,
      hemi: ['#d8ecf2', '#a0604c', 2.2], key: ['#ffd2b0', 1.7],
      road: '#5c5260', line: '#fff3dd', ground: ['#cc7f5e', '#bd7254'], shoulder: '#d59a72', barrier: ['#f7f3e8', '#1f8f96'],
      hillsFar: '#a86672', lamp: '#ffd9a0',
    },
    music: { bpm: 128, root: 43, prog: [0, 0, -4, -2] },
  },
  {
    id: 'causeway', name: 'Sunrise Causeway', place: 'Coast', time: '06:08', scale: 1.0, laps: 3,
    points: [[0, 0], [0, 240], [-70, 360], [-35, 500], [100, 540], [220, 460], [220, 325], [310, 230], [440, 255], [560, 350], [700, 315], [735, 175], [640, 65], [490, 55], [390, -40], [415, -180], [320, -280], [185, -250], [125, -140], [30, -125]],
    baseY: 5, hills: [[2.6, 2, 0]],
    forks: [{ at: 0.13, len: 340, side: -1, wide: 50, ease: 170, kind: 'dirt', rise: 3, name: 'Farm track' }, { at: 0.359, len: 310, side: -1 }, { at: 0.48, len: 340, side: -1, wide: 50, ease: 170, kind: 'gravel', rise: 4, name: 'Cliff path' }, { at: 0.635, len: 380, side: 1 }, { at: 0.78, len: 280, side: -1, wide: 38, ease: 140, kind: 'dirt', rise: -2, name: 'Orchard track' }],
    ramps: [{ at: 0.092, lat: 4.2 }, { at: 0.29, lat: -4.2 }, { at: 0.884, lat: -4.2 }], mirror: 'Causeway, homebound',
    works: [{ kind: 'cable', at: 118, len: 118 }, { kind: 'sign', at: 940, left: [['Lighthouse', '↑'], ['Villas', '→']], right: [['Harbour', '27 km']] }, { kind: 'flyover', at: 2640, turn: 0.2, name: 'Coast Road' }],
    theme: {
      kind: 'coast', skyTop: '#3d8fd0', skyMid: '#ffb0a0', skyLow: '#ffe6a0', fog: '#ffcaa8', fogNear: 180, fogFar: 900,
      sun: { dir: [0.25, 0.13, 0.95], color: '#fffbe6', size: 0.07 }, stars: 0,
      hemi: ['#ffeedd', '#7a90a8', 2.4], key: ['#ffe0a8', 2.4],
      road: '#5f6478', line: '#ffffff', ground: ['#8fb06a', '#7fa462'], shoulder: '#e2cfa8', barrier: ['#ffffff', '#ff7a5c'],
      water: '#3fa3b8', hillsFar: '#c98fa0', lamp: '#fff0c0',
    },
    music: { bpm: 134, root: 40, prog: [0, 5, 3, 7] },
  },
];

// air: the weather or hour, a key of AIR in render/looks.js. Rain and dust also take a little grip (see AIRGRIP)
export const AIRGRIP = { rain: 0.95, storm: 0.92, dust: 0.96 };
export const trackById = (id, flip = false, air) => { const f = TRACKS.find((x) => x.id === id) || TRACKS[0], t = flip ? mirrored(f) : f; return air && air !== 'clear' ? { ...t, air, theme: { ...t.theme, rain: t.theme.rain || air === 'rain' || air === 'storm' } } : t; };

// The same place driven as a mirror image: every left is a right. Story levels use it for fresh roads at no cost.
const flips = {};
export function mirrored(t) {
  return (flips[t.id] ||= { ...t, flip: true, name: t.mirror || `${t.name}, reversed`, points: t.points.map(([x, z]) => [-x, z]), forks: t.forks.map((f) => ({ ...f, side: -f.side })), ramps: (t.ramps || []).map((r) => ({ ...r, lat: -r.lat })) });
}
