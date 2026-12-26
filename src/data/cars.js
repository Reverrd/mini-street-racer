// Car roster. Speeds are metres/second, accelerations m/s².
// `shape` drives the procedural model in render/carModel.js:
//   body:  [z, yBottom, yShoulder, yTop, halfBottom, halfShoulder, halfTop] from tail to nose
//   cabin: [z, yBase, yRoof, halfBase, halfRoof] from tail to nose
export const CARS = [
  {
    id: 'pip', name: 'Pip', kind: 'Hot hatch', price: 0, color: '#ffc21a', stripe: '#1c1b3a',
    blurb: 'Small, eager and paid for. Everyone starts somewhere.',
    top: 56, accel: 15.5, handling: 1.02, brake: 34, drift: 1.0,
    shape: {
      wheelR: 0.37, wheelZ: [1.14, -1.14],
      body: [[-1.78, .36, .74, .96, .74, .86, .74], [-1.55, .24, .80, 1.02, .86, .95, .82], [-.4, .22, .78, .98, .9, .96, .83], [.7, .22, .76, .94, .9, .96, .8], [1.5, .24, .66, .82, .86, .93, .76], [1.82, .34, .56, .67, .74, .85, .68]],
      cabin: [[-1.66, .98, 1.06, .76, .7], [-1.36, .98, 1.5, .8, .66], [.1, .96, 1.54, .82, .68], [.92, .92, .95, .8, .74]],
      wing: 'lip', scoop: false,
    },
  },
  {
    id: 'brute', name: 'Brute', kind: 'Muscle', price: 1200, color: '#e8362e', stripe: '#f7f3e8',
    blurb: 'All engine. Brake early, then hold on.',
    top: 63, accel: 19, handling: 0.94, brake: 30, drift: 1.05,
    shape: {
      wheelR: 0.42, wheelZ: [1.38, -1.32],
      body: [[-2.2, .42, .78, .96, .82, .92, .8], [-1.95, .28, .84, 1.02, .92, 1.02, .88], [-.8, .24, .84, 1.0, .94, 1.0, .86], [.6, .24, .82, .97, .94, 1.0, .88], [1.9, .26, .78, .92, .92, 1.02, .88], [2.2, .36, .74, .86, .84, .94, .82]],
      cabin: [[-1.7, .99, 1.04, .74, .66], [-.85, .99, 1.4, .8, .62], [.05, .97, 1.42, .82, .64], [.7, .95, .98, .82, .76]],
      wing: 'duck', scoop: true,
    },
  },
  {
    id: 'wren', name: 'Wren', kind: 'Lightweight', price: 2200, color: '#15a88f', stripe: '#f7f3e8',
    blurb: 'Changes direction before you finish the thought.',
    top: 60, accel: 17.5, handling: 1.2, brake: 40, drift: 1.0,
    shape: {
      wheelR: 0.36, wheelZ: [1.2, -1.14],
      body: [[-1.86, .4, .66, .8, .7, .84, .7], [-1.6, .24, .74, .9, .84, .95, .82], [-.9, .2, .74, .92, .88, .96, .82], [.4, .2, .66, .8, .88, .92, .78], [1.35, .22, .62, .76, .86, .95, .74], [1.9, .3, .44, .52, .66, .78, .58]],
      cabin: [[-1.35, .88, .92, .68, .56], [-.55, .88, 1.22, .74, .54], [.05, .84, 1.24, .76, .56], [.85, .78, .8, .74, .66]],
      wing: 'lip', scoop: false,
    },
  },
  {
    id: 'yokai', name: 'Yokai', kind: 'Drift coupe', price: 3600, color: '#7a4be0', stripe: '#ffc21a',
    blurb: 'Fills the boost tank faster than anything else on the street.',
    top: 65, accel: 20, handling: 1.1, brake: 37, drift: 1.4,
    shape: {
      wheelR: 0.39, wheelZ: [1.32, -1.28],
      body: [[-2.08, .42, .76, .94, .8, .9, .76], [-1.85, .22, .82, .98, .94, 1.04, .84], [-.7, .18, .76, .92, .94, .97, .82], [.6, .18, .72, .87, .94, .98, .82], [1.6, .2, .64, .76, .94, 1.03, .78], [2.12, .22, .5, .58, .82, .9, .68]],
      cabin: [[-1.6, .95, .99, .7, .6], [-.75, .93, 1.31, .76, .58], [.0, .9, 1.33, .78, .6], [.85, .86, .88, .78, .7]],
      wing: 'gt', scoop: true,
    },
  },
  {
    id: 'apogee', name: 'Apogee', kind: 'Hypercar', price: 6500, color: '#f4f1ea', stripe: '#ff5533',
    blurb: 'One was built. Nobody is asking how it got here.',
    top: 72, accel: 24, handling: 1.17, brake: 44, drift: 1.15,
    shape: {
      wheelR: 0.4, wheelZ: [1.4, -1.3],
      body: [[-2.15, .4, .7, .86, .84, .92, .74], [-1.8, .2, .8, .94, .96, 1.06, .8], [-.8, .16, .7, .9, .94, .98, .76], [.4, .16, .58, .72, .94, .94, .74], [1.5, .16, .58, .68, .96, 1.05, .7], [2.3, .2, .34, .4, .8, .86, .6]],
      cabin: [[-1.75, .88, .93, .5, .4], [-.55, .86, 1.14, .68, .5], [.15, .76, 1.16, .72, .52], [1.2, .66, .69, .68, .56]],
      wing: 'split', scoop: false,
    },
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
