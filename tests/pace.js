// Browser helper: how smoothly a race really runs. Works on older versions of the game too, for before-and-after checks.
//   const p = await import('/tests/pace.js'); await p.pace('pass', 'low')
// gpu: ms to draw one frame flat out. fps and the long-frame counts come from 8 s of ordinary play.
export async function pace(track, quality, sec = 8) {
  const M = window.__msr, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  M.save.settings.quality = quality; Object.assign(M.save.quick, { track, car: 'pip', laps: 2 }); M.bot = 1;
  const t0 = performance.now(); await M.startRace(M.quickSetup()); const load = performance.now() - t0; document.querySelector('#overlay')?.remove(); await wait(4200);
  const d = []; let last = performance.now(); await new Promise((ok) => { const end = last + sec * 1000; const f = (n) => { d.push(n - last); last = n; n < end ? requestAnimationFrame(f) : ok(); }; requestAnimationFrame((n) => { last = n; requestAnimationFrame(f); }); });
  const R = M.renderer, V = M.view, gl = R.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), draw = () => { if (M.post) M.post.render(R, V.scene, V.camera, { wet: 0, blur: 0 }); else { R.setRenderTarget(null); R.render(V.scene, V.camera); } };
  draw(); sync(); const times = []; for (let k = 0; k < 5; k++) { const a = performance.now(); for (let i = 0; i < 12; i++) draw(); sync(); times.push((performance.now() - a) / 12); } times.sort((a, b) => a - b);
  R.info.autoReset = false; R.info.reset(); draw(); const i = { ...R.info.render }; R.info.autoReset = true;
  return `${track} ${quality}: load ${Math.round(load)} fps ${(1000 * d.length / d.reduce((a, b) => a + b, 0)).toFixed(0)} worst ${Math.round(Math.max(...d))} over34ms ${d.filter((x) => x > 34).length} over60ms ${d.filter((x) => x > 60).length} | gpu ${times[2].toFixed(1)} | tris ${i.triangles} calls ${i.calls} geo ${R.info.memory.geometries} tex ${R.info.memory.textures} | ${R.domElement.width}x${R.domElement.height}`;
}
// Several in a row, without holding up the caller: poll window.__pace
export function queue(list) { const out = (window.__pace = []); (async () => { for (const x of list) { try { out.push(await pace(...x)); } catch (e) { out.push(String(e?.stack || e)); } } out.push('done'); })(); }
