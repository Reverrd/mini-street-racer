// Car roster. Speeds are metres/second, accelerations m/s². weight: how hard it is to tip over (1 is normal).
// `shape` places the wheels on the 3D model in public/assets/models/vehicles/<id>.glb:
//   wheelR radius, wheelZ [front, rear] distance from the middle, hubX [front, rear] half the track width,
//   eye [forward, up] where the bonnet camera sits
export const CARS = [
  {
    id: 'pip', name: 'Pip', kind: 'Hot hatch', price: 0, color: '#ffc21a', stripe: '#1c1b3a',
    blurb: 'Small, eager and paid for. Everyone starts somewhere.',
    top: 56, weight: 0.95, accel: 15.5, handling: 1.02, brake: 34, drift: 1.0,
    shape: { wheelR: 0.335, wheelZ: [1.28, -1.27], hubX: [0.823, 0.823], eye: [1.0, 1.1] },
  },
  {
    id: 'brute', name: 'Brute', kind: 'Muscle', price: 1200, color: '#e8362e', stripe: '#f7f3e8',
    blurb: 'All engine. Brake early, then hold on.',
    top: 63, weight: 1.35, accel: 19, handling: 0.94, brake: 30, drift: 1.05,
    shape: { wheelR: 0.36, wheelZ: [1.42, -1.33], hubX: [0.868, 0.873], eye: [0.85, 1.12] },
  },
  {
    id: 'wren', name: 'Wren', kind: 'Lightweight', price: 2200, color: '#15a88f', stripe: '#f7f3e8',
    blurb: 'Changes direction before you finish the thought.',
    top: 60, weight: 0.85, accel: 17.5, handling: 1.2, brake: 40, drift: 1.0,
    shape: { wheelR: 0.325, wheelZ: [1.22, -1.23], hubX: [0.823, 0.833], eye: [0.8, 1.02] },
  },
  {
    id: 'yokai', name: 'Yokai', kind: 'Drift coupe', price: 3600, color: '#7a4be0', stripe: '#ffc21a',
    blurb: 'Fills the boost tank faster than anything else on the street.',
    top: 65, weight: 1, accel: 20, handling: 1.1, brake: 37, drift: 1.4,
    shape: { wheelR: 0.34, wheelZ: [1.32, -1.26], hubX: [0.835, 0.866], eye: [0.85, 1.04] },
  },
  {
    id: 'apogee', name: 'Apogee', kind: 'Hypercar', price: 6500, color: '#f4f1ea', stripe: '#ff5533',
    blurb: 'One was built. Nobody is asking how it got here.',
    top: 72, weight: 1.05, accel: 24, handling: 1.17, brake: 44, drift: 1.15,
    shape: { wheelR: 0.355, wheelZ: [1.4, -1.3], hubX: [0.848, 0.898], eye: [1.05, 0.98] },
  },
  // Prize cars: not for sale. stars: how many badge stars win it. body: whose 3D model it wears
  {
    id: 'zero', body: 'pip', name: 'Pip Zero', kind: 'Works special', price: 0, stars: 8, color: '#1d2230', stripe: '#33d0e8',
    blurb: 'Marlo’s own Pip, from the bay nobody asks about. Much quicker than it looks.',
    top: 63, weight: 1.05, accel: 21, handling: 1.12, brake: 39, drift: 1.15,
    shape: { wheelR: 0.335, wheelZ: [1.28, -1.27], hubX: [0.823, 0.823], eye: [1.0, 1.1] },
  },
  {
    id: 'oni', body: 'yokai', name: 'Yokai Oni', kind: 'Midnight tune', price: 0, stars: 20, color: '#b3122e', stripe: '#14151c',
    blurb: 'Built for people whose name already got there first.',
    top: 71, weight: 1.05, accel: 23.5, handling: 1.18, brake: 43, drift: 1.6,
    shape: { wheelR: 0.34, wheelZ: [1.32, -1.26], hubX: [0.835, 0.866], eye: [0.85, 1.04] },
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
