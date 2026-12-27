// Car roster. Speeds are metres/second, accelerations m/s². weight: how hard it is to tip over (1 is normal).
// `shape` places the wheels on the 3D model in public/assets/models/vehicles/<id>.glb:
//   wheelR radius, wheelZ [front, rear] distance from the middle, hubX [front, rear] half the track width,
//   eye [forward, up] where the bonnet camera sits, wheel [left, up, forward] the middle of the steering wheel
export const CARS = [
  {
    id: 'pip', name: 'Pip', kind: 'Hot hatch', price: 0, color: '#ffc21a', stripe: '#1c1b3a',
    blurb: 'Small, eager and paid for. Everyone starts somewhere.',
    top: 56, weight: 0.95, accel: 15.5, handling: 1.02, brake: 34, drift: 1.0,
    shape: { wheelR: 0.345, wheelZ: [1.28, -1.27], hubX: [0.816, 0.816], eye: [1.0, 1.1], wheel: [0.36, 0.865, 0.28] },
  },
  {
    id: 'brute', name: 'Brute', kind: 'Muscle', price: 1200, color: '#e8362e', stripe: '#f7f3e8',
    blurb: 'All engine. Brake early, then hold on.',
    top: 63, weight: 1.35, accel: 19, handling: 0.94, brake: 30, drift: 1.05,
    shape: { wheelR: 0.375, wheelZ: [1.42, -1.33], hubX: [0.858, 0.863], eye: [0.85, 1.12], wheel: [0.36, 0.915, 0.1] },
  },
  {
    id: 'wren', name: 'Wren', kind: 'Lightweight', price: 2200, color: '#15a88f', stripe: '#f7f3e8',
    blurb: 'Changes direction before you finish the thought.',
    top: 60, weight: 0.85, accel: 17.5, handling: 1.2, brake: 40, drift: 1.0,
    shape: { wheelR: 0.335, wheelZ: [1.22, -1.23], hubX: [0.816, 0.826], eye: [0.8, 1.02], wheel: [0.36, 0.72, 0.05] },
  },
  {
    id: 'yokai', name: 'Yokai', kind: 'Drift coupe', price: 3600, color: '#7a4be0', stripe: '#ffc21a',
    blurb: 'Fills the boost tank faster than anything else on the street.',
    top: 65, weight: 1, accel: 20, handling: 1.1, brake: 37, drift: 1.4,
    shape: { wheelR: 0.35, wheelZ: [1.32, -1.26], hubX: [0.851, 0.86], eye: [0.85, 1.04], wheel: [0.36, 0.84, 0.12] },
  },
  {
    id: 'apogee', name: 'Apogee', kind: 'Hypercar', price: 6500, color: '#f4f1ea', stripe: '#ff5533',
    blurb: 'One was built. Nobody is asking how it got here.',
    top: 72, weight: 1.05, accel: 24, handling: 1.17, brake: 44, drift: 1.15,
    shape: { wheelR: 0.365, wheelZ: [1.4, -1.3], hubX: [0.891, 0.901], eye: [1.05, 0.98], wheel: [0.36, 0.62, 0.1] },
  },
  // Prize cars: not for sale. stars: how many badge stars win it. body: whose 3D model it wears
  {
    id: 'zero', body: 'pip', name: 'Pip Zero', kind: 'Works special', price: 0, stars: 8, color: '#1d2230', stripe: '#33d0e8',
    blurb: 'Marlo’s own Pip, from the bay nobody asks about. Much quicker than it looks.',
    top: 63, weight: 1.05, accel: 21, handling: 1.12, brake: 39, drift: 1.15,
    shape: { wheelR: 0.345, wheelZ: [1.28, -1.27], hubX: [0.816, 0.816], eye: [1.0, 1.1], wheel: [0.36, 0.865, 0.28] },
  },
  {
    id: 'oni', body: 'yokai', name: 'Yokai Oni', kind: 'Midnight tune', price: 0, stars: 20, color: '#b3122e', stripe: '#14151c',
    blurb: 'Built for people whose name already got there first.',
    top: 71, weight: 1.05, accel: 23.5, handling: 1.18, brake: 43, drift: 1.6,
    shape: { wheelR: 0.35, wheelZ: [1.32, -1.26], hubX: [0.851, 0.86], eye: [0.85, 1.04], wheel: [0.36, 0.84, 0.12] },
  },
  // Won by finishing a phase (phases.js). phase: its number as players see it
  {
    id: 'ram', body: 'brute', name: 'Brute Ram', kind: 'League special', price: 0, phase: 2, color: '#16202c', stripe: '#33d0e8',
    blurb: 'The league’s own muscle. Police cars move, this doesn’t.',
    top: 73, weight: 1.45, accel: 24.5, handling: 1.05, brake: 43, drift: 1.2,
    shape: { wheelR: 0.375, wheelZ: [1.42, -1.33], hubX: [0.858, 0.863], eye: [0.85, 1.12], wheel: [0.36, 0.915, 0.1] },
  },
  {
    id: 'gale', body: 'wren', name: 'Wren Gale', kind: 'Stripped racer', price: 0, phase: 3, color: '#f4f1ea', stripe: '#ff5533',
    blurb: 'Everything that wasn’t speed was left on the workshop floor.',
    top: 74, weight: 0.8, accel: 26, handling: 1.24, brake: 47, drift: 1.2,
    shape: { wheelR: 0.335, wheelZ: [1.22, -1.23], hubX: [0.816, 0.826], eye: [0.8, 1.02], wheel: [0.36, 0.72, 0.05] },
  },
  {
    id: 'umbra', body: 'apogee', name: 'Apogee Umbra', kind: 'One of one', price: 0, phase: 4, color: '#14151c', stripe: '#7f9bff',
    blurb: 'Built for weather nobody else would drive in.',
    top: 79, weight: 1, accel: 28, handling: 1.24, brake: 50, drift: 1.35,
    shape: { wheelR: 0.365, wheelZ: [1.4, -1.3], hubX: [0.891, 0.901], eye: [1.05, 0.98], wheel: [0.36, 0.62, 0.1] },
  },
];

export const carById = (id) => CARS.find((c) => c.id === id) || CARS[0];

// 0..1 values for the garage bars.
export function carStats(c) {
  const n = (v, lo, hi) => Math.max(0.08, Math.min(1, (v - lo) / (hi - lo)));
  return [
    ['Top speed', n(c.top, 48, 73)],
    ['Acceleration', n(c.accel, 10, 25)],
    ['Handling', n(c.handling, 0.8, 1.23)],
    ['Braking', n(c.brake, 22, 45)],
  ];
}
