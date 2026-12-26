// The driving lesson: one skill at a time, each finished by actually doing it.
// Pure logic, so it runs in Node too. The words are chosen by how the player is driving (keys or touch).
const kbd = (...k) => k.map((n) => `<kbd>${n}</kbd>`).join(' or ');

export const STEPS = [
  { id: 'gas', praise: 'You’re moving', say: (m) => m.autoGas ? 'The gas is automatic on this phone. Let the car pick up speed.' : m.touch ? 'Hold the Gas button to speed up.' : m.mouse ? 'Hold the left mouse button to speed up.' : `Hold ${kbd('Up', 'W')} to speed up.`,
    done: (L, p) => p.speed > 17 },
  { id: 'steer', praise: 'That’s steering', say: (m) => m.tilt ? 'Turn your phone like a steering wheel, left, then right.' : m.mouse ? 'Keep the gas held. Move the mouse left, then right, to steer.' : m.touch ? 'Put your left thumb on the arrows and slide it left, then right.' : `Keep the gas held. Press ${kbd('Left')}, then ${kbd('Right')}, to steer.`,
    done: (L, p, c, dt) => { if (p.speed > 5) { if (c.steer < -0.3) L.a += dt; if (c.steer > 0.3) L.b += dt; } return L.a > 0.25 && L.b > 0.25; } },
  { id: 'brake', praise: 'Good stopping', say: (m) => `${m.touch ? 'Hold the red Brake button' : m.mouse ? 'Hold the right mouse button' : `Hold ${kbd('Down', 'S')}`} to slow down. Do this before a sharp corner.`,
    done: (L, p, c, dt) => { if (c.brake && p.speed > 3) L.a += dt; return L.a > 0.45; } },
  { id: 'drift', praise: 'What a slide', say: (m) => `Get above ${m.mph ? '45 mph' : '70 km/h'}. In a corner, steer and tap ${m.touch ? 'Brake' : m.mouse ? 'the right button' : kbd('Down')} to slide. Keep steering and stay on the gas.`,
    done: (L, p) => p.drifting && p.driftRun >= 60 },
  { id: 'boost', praise: 'Quick, isn’t it', say: (m) => `${m.touch ? 'Hold the blue Boost button' : `Hold ${kbd('Space')}`} on a straight road to boost. It refills as you drive, and faster when you slide.`,
    start: (L, p) => { p.boost = Math.max(p.boost, 0.7); },
    done: (L, p, c, dt) => { if (p.boosting) L.a += dt; else if (p.boost < 0.15) p.boost = 0.5; return L.a > 0.6; } },
  { id: 'pass', praise: 'Clean pass', say: () => 'There’s a car ahead. Catch it, steer into the open side of the road and go past.',
    start: (L, p) => L.race.place(L.other, p.progress + 45),
    done: (L, p) => p.progress > L.other.progress + 4 },
];

export class Lesson {
  constructor(race) {
    this.race = race; this.other = race.cars.find((c) => !c.isPlayer);
    this.other.parked = true; this.other.cap = 16;
    race.state = 'racing'; race.time = 0; // no countdown
    this.i = -1; this.cheer = 0; this.finished = false;
    this.next();
  }

  get step() { return STEPS[this.i]; }

  next() {
    this.i++; this.a = this.b = 0;
    if (this.i >= STEPS.length) { this.finished = true; this.i = STEPS.length - 1; } else this.step.start?.(this, this.race.player);
  }

  // Returns true on the frame a step is completed.
  update(dt, controls) {
    if (this.finished) return false;
    if (this.cheer > 0) { if ((this.cheer -= dt) <= 0) this.next(); return false; }
    if (!this.step.done(this, this.race.player, controls, dt)) return false;
    this.cheer = 1.5;
    return true;
  }
}
