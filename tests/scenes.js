// Browser helper: load it in a dev page, then `await __scenes(i, 'before', beats)` returns after jumping to that beat.
// Builds a contact sheet of a whole scene: `await __sheet(i, 'before')` covers the page with one picture per beat.
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), m = window.__msr;
window.__sheet = async (i, kind = 'before', cols = 3, [w, h] = [420, 200], add = false) => {
  if (m.race?.opts.level !== i) { m.cut?.dispose(); if (m.cut) m.cut.update = () => {}; for (let k = 0; k < 400 && !(m.screen === 'scene' && m.cut && m.race?.opts.level === i); k++) { if (k % 20 === 0 && m.race?.opts.level !== i && m.screen !== 'loading') m.startRace(m.storySetup(i), true); await wait(100); } await wait(1200); }
  const script = kind === 'caught' ? m.scenes.caught : m.scenes[kind][i]; m.cut?.dispose(); m.rollScene(script, () => {}); const c = m.cut, out = document.createElement('div'); out.id = 'sheet'; if (!add) document.getElementById('sheet')?.remove();
  out.style.cssText = `position:fixed;inset:0;z-index:99;background:#000;color:#fff;display:grid;grid-template-columns:repeat(${cols},1fr);align-content:start;gap:4px;font:11px/1.2 sans-serif;overflow:auto`; const real = c.update.bind(c); c.update = () => {};
  const cam = m.view.camera, a = cam.aspect; m.view.portrait = false;
  for (let b = 0; b < script.beats.length; b++) {
    const t = c.now.t; const n = Math.ceil(t * 0.7 * 40); for (let k = 0; k < n; k++) real((t * 0.7) / n); cam.aspect = w / h; cam.updateProjectionMatrix(); const size = m.renderer.getSize(new m.THREE.Vector2()), pr = m.renderer.getPixelRatio(); m.renderer.setPixelRatio(1); m.renderer.setSize(w * 2, h * 2, false); m.renderer.setRenderTarget(null); m.renderer.render(m.view.scene, cam);
    const im = new Image(); im.src = m.renderer.domElement.toDataURL('image/jpeg', 0.8); im.style.width = '100%'; const d = document.createElement('div'), x = script.beats[b]; d.append(im, Array.isArray(x) ? `${x[0]}: ${x[1]}` : `[shot] ${x.text || ''}`); out.append(d); m.renderer.setPixelRatio(pr); m.renderer.setSize(size.x, size.y, false); c.next();
  }
  cam.aspect = a; if (add && document.getElementById('sheet')) document.getElementById('sheet').append(...out.children); else document.body.append(out); return script.beats.length;
};
