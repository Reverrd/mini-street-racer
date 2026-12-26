// Dev-only: drives the real app from the browser console.
// const t = await import('/tests/playtest.js'); await t.controls();
const g = () => window.__msr, q = (s) => document.querySelector(s);
export const w = (ms) => new Promise((r) => setTimeout(r, ms));
export const click = async (s, ms = 120) => { const n = q(s); if (!n) throw new Error('missing ' + s); n.click(); await w(ms); };
export const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c, cancelable: true }));
export const unpause = () => q('#overlay [data-act=resume]')?.click();
export const run = (s) => { unpause(); for (let i = 0; i < s * 60; i++) g().tick(1 / 60); };
export const inRace = async () => { for (let i = 0; i < 200 && g().screen !== 'race'; i++) await w(50); await w(600); unpause(); };

export async function controls() {
  const a = {}; g().bot = 0;
  run(4); key('keydown', 'KeyW'); run(4);
  const p = g().race.player;
  a.kmh = Math.round(p.speed * 3.6);
  key('keydown', 'ShiftLeft'); run(0.6); a.boosting = p.boosting; key('keyup', 'ShiftLeft');
  const h = p.h; key('keydown', 'ArrowRight'); run(0.25); a.rightTurnsRight = Math.sin(h - p.h) > 0;
  key('keydown', 'Space'); run(0.3); key('keyup', 'Space'); a.drifting = p.drifting; run(0.35); a.slip = +p.slip.toFixed(2); a.driftRun = Math.round(p.driftRun);
  return a;
}
export function release() { for (const c of ['KeyW', 'ArrowRight', 'ArrowLeft', 'Space', 'ShiftLeft']) key('keyup', c); }

// Let the bot finish the race; returns time per simulated + rendered frame.
export async function finish(skill = 1) {
  release(); g().bot = skill;
  const t0 = performance.now(); let n = 0;
  while (g().screen === 'race' && n < 16000) { if (n % 40 === 0) unpause(); g().tick(1 / 30); n++; if (n % 600 === 0) await w(0); }
  const ms = (performance.now() - t0) / n;
  await w(400);
  return { msPerFrame: +ms.toFixed(2), screen: g().screen, text: q('#ui').innerText.replace(/\n+/g, ' | '), saved: JSON.parse(localStorage.getItem('mini-street-racer.v1')) };
}

// Frame pacing vs real cost. gpuMs forces the GPU to finish each frame, so it is an upper bound.
export async function perf() {
  const raf = (n) => new Promise((r) => { let i = 0; const t0 = performance.now(); const f = () => (++i >= n ? r(+(1000 / ((performance.now() - t0) / n)).toFixed(0)) : requestAnimationFrame(f)); requestAnimationFrame(f); });
  const R = g().renderer, gl = R.getContext(), px = new Uint8Array(4);
  const live = await raf(60);
  const real = R.render; R.render = () => {}; const noDraw = await raf(60); R.render = real;
  const cost = (sync) => { const t0 = performance.now(); for (let i = 0; i < 40; i++) { g().tick(1 / 60); if (sync) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return +((performance.now() - t0) / 40).toFixed(2); };
  return { track: g().race?.track.def.id, live, noDraw, cpuMs: cost(false), gpuMs: cost(true), calls: R.info.render.calls, tris: R.info.render.triangles, px: R.domElement.width + 'x' + R.domElement.height };
}

// Every race control must be the topmost thing under a finger. Run during a race in touch mode.
export const covered = () => ['.pedal.gas', '.pedal.brake', '.pedal.boost', '.pad', '.h-pause'].filter((s) => {
  const n = q(s), r = n.getBoundingClientRect();
  return !n.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
});
