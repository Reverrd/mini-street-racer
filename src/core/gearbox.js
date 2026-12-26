// A pretend six-speed gearbox: turns speed and pedals into a gear and engine revs.
// Pure maths, no sound and no drawing, so the audio and the speedometer can share one.
export const RPM_IDLE = 900, RPM_MAX = 7800, GEARS = 6;

const REV_AT_TOP = 7400;                                  // revs when a gear reaches its speed below
const REACH = [0.2, 0.34, 0.5, 0.68, 0.87, 1.14];         // that speed, as a share of the car's top speed
const UP = 0.96, DOWN = 0.8, DOWN_BRAKING = 0.88;         // shift points; the gap between them stops hunting
const LAUNCH = 3400;                                      // clutch slips at these revs when pulling away

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class Gearbox {
  constructor() { this.state = { gear: 'N', rpm: RPM_IDLE, shift: 0 }; this.reset(); }

  reset() {
    this.n = 0;          // 0 standing, -1 reverse, 1..6
    this.rest = 0;       // time until the next shift is allowed
    this.blip = 0;
    this.state.gear = 'N'; this.state.rpm = RPM_IDLE; this.state.shift = 0;
    return this.state;
  }

  // Returns { gear: 'R' | 'N' | 1..6, rpm, shift: 1 up, -1 down, 0 none }. The same object is reused every call.
  update(car, dt) {
    const s = this.state, top = car.spec?.top || 60, gas = clamp(+car.throttle || 0, 0, 1);
    const speed = Number.isFinite(car.speed) ? car.speed : 0, v = Math.abs(speed), x = v / top;
    dt = clamp(dt || 0, 0, 0.1);
    this.rest = Math.max(0, this.rest - dt);
    s.shift = 0;

    if (v < (this.n === 0 ? 0.6 : 0.3)) this.n = 0;
    else if (speed < 0) this.n = -1;
    else if (this.n < 1) this.n = 1;
    else if (this.rest === 0) {
      if (this.n < GEARS && x > REACH[this.n - 1] * UP) { this.n++; s.shift = 1; this.rest = 0.25; }
      else if (this.n > 1 && x < REACH[this.n - 2] * (car.braking ? DOWN_BRAKING : DOWN)) { this.n--; s.shift = -1; this.rest = 0.14; }
    }

    let want, quick = 16;
    if (this.n === 0) {
      // Standing on the gas, as on the start line: the driver blips the throttle
      this.blip = gas ? (this.blip + dt / 0.62) % 1 : 0;
      const up = this.blip < 0.45;
      want = gas ? RPM_IDLE + gas * (up ? 4700 : 1300) : RPM_IDLE; quick = up ? 9 : 5;
    } else {
      this.blip = 0;
      const wheels = (x / REACH[Math.max(0, this.n - 1)]) * REV_AT_TOP;
      want = Math.max(wheels, RPM_IDLE, Math.abs(this.n) === 1 ? LAUNCH * gas : 0);
    }
    s.rpm = clamp(s.rpm + (want - s.rpm) * (1 - Math.exp(-quick * dt)), RPM_IDLE, RPM_MAX);
    s.gear = this.n === 0 ? 'N' : this.n < 0 ? 'R' : this.n;
    return s;
  }
}
