// Civilian vehicles. len and wid in metres, mass 1 = a normal car. pace: usual speed range in metres/second.
// brake: hardest it can stop. shy: how quickly it moves over for a fast car behind (0 to 1).
// model: file in public/assets/models/traffic/<model>.glb. paints: colours it may have.
const CIVIL = ['#c9ced4', '#8d959e', '#2a2f36', '#eef0f0', '#7d1f22', '#27466b', '#5c6650', '#b8a98a', '#3b3f46', '#a8482c'];
export const VEHICLES = {
  sedan: { model: 'sedan', len: 4.7, wid: 1.84, mass: 1, pace: [17, 25], accel: 3, brake: 9, shy: 0.6, paints: CIVIL },
  taxi: { model: 'sedan', len: 4.7, wid: 1.84, mass: 1, pace: [18, 27], accel: 3.4, brake: 9, shy: 0.25, paints: ['#e5ad12'], sign: true },
  hatch: { model: 'hatch', len: 4.0, wid: 1.76, mass: 0.85, pace: [17, 26], accel: 3, brake: 9, shy: 0.7, paints: CIVIL },
  suv: { model: 'suv', len: 4.8, wid: 1.96, mass: 1.4, pace: [16, 24], accel: 2.6, brake: 8, shy: 0.45, paints: CIVIL },
  pickup: { model: 'pickup', len: 5.4, wid: 1.98, mass: 1.5, pace: [15, 23], accel: 2.4, brake: 8, shy: 0.4, paints: CIVIL },
  van: { model: 'van', len: 5.3, wid: 2.0, mass: 1.7, pace: [15, 22], accel: 2.2, brake: 7.5, shy: 0.4, paints: ['#e9ebec', '#d7dadc', '#31404f', '#b9402c', '#e0e2dd'] },
  truck: { model: 'truck', len: 8.2, wid: 2.45, mass: 4, pace: [12, 18], accel: 1.3, brake: 6, shy: 0.1, paints: ['#e6e8e8', '#2d5a86', '#a53a2a', '#d8a324', '#3d6b4c'] },
  dumper: { model: 'dumper', len: 7.4, wid: 2.5, mass: 4.5, pace: [11, 16], accel: 1.1, brake: 6, shy: 0.1, paints: ['#d98e16', '#c9ced4', '#7a3323'] },
  bus: { model: 'bus', len: 11.2, wid: 2.52, mass: 5, pace: [12, 17], accel: 1.2, brake: 5.5, shy: 0.05, paints: ['#b3261f', '#1e5f8c', '#e8e6df', '#2f7a55'], stops: true },
};

// Where the wheels sit on each model: radius, distance from the middle [front, rear], half the track width [front, rear]
export const WHEELS = {
  sedan: [0.335, [1.42, -1.38], [0.813, 0.823]], hatch: [0.32, [1.22, -1.22], [0.788, 0.793]], suv: [0.385, [1.42, -1.4], [0.863, 0.863]], pickup: [0.4, [1.72, -1.62], [0.873, 0.873]],
  van: [0.345, [1.62, -1.55], [0.863, 0.883]], truck: [0.5, [2.95, -2.35], [1.04, 1.04]], dumper: [0.52, [2.55, -1.95], [1.05, 1.05]], bus: [0.48, [3.25, -3.05], [1.085, 1.085]],
};

// Which vehicles belong in which place, by track theme (weights)
export const MIX = {
  harbour: { truck: 5, van: 3, pickup: 2, sedan: 2, dumper: 2, hatch: 1, suv: 1 },
  city: { sedan: 5, taxi: 5, hatch: 3, suv: 3, bus: 2.4, van: 2, truck: 0.8 },
  pass: { suv: 4, pickup: 3, hatch: 3, sedan: 2, bus: 1, truck: 1, van: 1 },
  desert: { pickup: 5, truck: 4, suv: 3, sedan: 2, dumper: 1.5, van: 1 },
  coast: { sedan: 4, suv: 4, hatch: 4, van: 2, bus: 1.6, truck: 1, pickup: 1 },
};

// How busy the road is. n: vehicles near the player at once. oncoming: share driving the other way.
// events: how often somebody does something unexpected (per minute).
export const BUSY = {
  none: null,
  few: { n: 3, oncoming: 0, events: 0 },    // the first police chases: enough to steer round, never enough to be trapped by
  quiet: { n: 5, oncoming: 0, events: 1 },
  light: { n: 8, oncoming: 0.12, events: 2 },
  steady: { n: 12, oncoming: 0.22, events: 3 },
  heavy: { n: 15, oncoming: 0.28, events: 5 },
  rush: { n: 19, oncoming: 0.32, events: 7 },
};
