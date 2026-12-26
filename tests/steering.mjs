// Tilt must read the same however the phone is held, and mouse and tilt must reach both full locks.
import assert from 'node:assert';
globalThis.matchMedia = () => ({ matches: false }); globalThis.document = { documentElement: { classList: { toggle() {} } }, addEventListener() {}, querySelectorAll: () => [] };
const L = {}; globalThis.addEventListener = (n, f) => { (L[n] ||= []).push(f); }; globalThis.window = globalThis; globalThis.innerWidth = 1600; globalThis.innerHeight = 900;
const { Input, tiltAngle } = await import('../src/core/input.js');
const r = Math.PI / 180, mul = (A, B) => A.map((q) => B[0].map((_, j) => q.reduce((s, v, k) => s + v * B[k][j], 0)));
const X = (a) => [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]], Y = (a) => [[Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]], Z = (a) => [[Math.cos(a), -Math.sin(a), 0], [Math.sin(a), Math.cos(a), 0], [0, 0, 1]];
// A phone whose screen is rotated by `turn`, leaned back by `lean`, then turned right like a wheel by `wheel`.
// Build its real attitude, read off the beta and gamma a browser would report, and check the answer.
for (const turn of [0, 90, 180, 270, -90]) for (const lean of [25, 50, 75, 89]) for (const wheel of [-30, -12, 0, 12, 30]) {
  const R = mul(mul(X(lean * r), Z(-wheel * r)), Z(turn * r)); // device to world, facing the player
  const [m31, m32, m33] = R[2], beta0 = Math.asin(m32); let b = beta0, g = Math.atan2(-m31, m33); // W3C Z-X'-Y'' angles
  if (Math.abs(g) > Math.PI / 2) { b = Math.sign(b || 1) * Math.PI - b; g = Math.atan2(m31, -m33); }
  const got = tiltAngle(b / r, g / r, turn), want = Math.asin(Math.sin(wheel * r) * Math.sin(lean * r)) / r;
  assert(Math.abs(got - want) < 0.01, `turn ${turn} lean ${lean} wheel ${wheel}: ${got} not ${want}`);
}
const S = { steer: 1, mouse: true, tilt: false, autoGas: false }, i = new Input(); i.enabled = true;
const fire = (n, e) => L[n].forEach((f) => f({ preventDefault() {}, target: {}, ...e }));
i.read(S);
fire('mousemove', { clientX: 800 }); assert.equal(i.read(S).steer, 0);
fire('mousemove', { clientX: 1500 }); assert.equal(i.read(S).steer, 1);
fire('mousemove', { clientX: 100 }); assert.equal(i.read(S).steer, -1);
fire('mousemove', { clientX: 1000 }); const half = i.read(S).steer; assert(half > 0.05 && half < 0.5);
fire('keydown', { code: 'ArrowLeft' }); assert.equal(i.read(S).steer, -1, 'keys win over the mouse'); fire('keyup', { code: 'ArrowLeft' });
fire('mousedown', { button: 0 }); fire('mousedown', { button: 2 }); let c = i.read(S); assert(c.throttle && c.brake && !c.boost);
fire('mouseup', { button: 2 }); fire('mousedown', { button: 1 }); c = i.read(S); assert(c.throttle && !c.brake && c.boost);
i.clear(); c = i.read(S); assert(!c.throttle && !c.boost);
fire('mousedown', { button: 0, target: { closest: () => true } }); assert(!i.read(S).throttle, 'clicking Pause is not the gas');
assert.equal(i.read({ ...S, mouse: false }).steer, 0, 'mouse off does nothing');
i.isTouch = true; i.touch.steer = 0.5; const T = { ...S, tilt: true };
assert.equal(i.read(T).steer, 0.5, 'the pad works until the sensor answers');
i.touch.steer = 0; for (const [deg, want] of [[0, 0], [1.5, 0], [27, 1], [-40, -1]]) { i.tilt.live = true; i.tilt.deg = deg; assert.equal(Math.abs(i.read(T).steer - want) < 1e-9, true, `tilt ${deg}`); }
console.log('Mouse and tilt steering are right');
