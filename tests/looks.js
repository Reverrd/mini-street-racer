// Browser helper: stills of every place with the colour grading off and on, to judge it. `await __looks([0, 3])`
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), m = window.__msr;
window.__looks = async (levels, { grades = [false, true], secs = 7, size = [640, 340], cols = 2, boost } = {}) => {
  document.getElementById('sheet')?.remove(); const out = document.createElement('div'); out.id = 'sheet'; out.style.cssText = `position:fixed;inset:0;z-index:99;background:#000;color:#fff;display:grid;grid-template-columns:repeat(${cols},1fr);align-content:start;gap:3px;font:12px/1.2 sans-serif;overflow:auto`;
  for (const i of levels) {
    m.save.settings.scenes = false; const s = m.storySetup(i); s.scenes = false; m.startRace(s, true); for (let k = 0; k < 300 && !(m.race?.opts.level === i && m.screen !== 'loading' && m.view?.race === m.race); k++) await wait(100); await wait(300); m.bot = 0.9; for (let k = 0; k < 600 && m.race.state !== 'racing'; k++) m.tick(1 / 30, 16, false); for (let k = 0; k < secs * 30; k++) m.tick(1 / 30, 16, false);
    const r = m.renderer, cam = m.view.camera, [w, h] = size, old = r.getSize(new m.THREE.Vector2()), pr = r.getPixelRatio();
    for (const g of grades) { const fx = { ...m.view.frameInfo(), ...(boost != null && { boost }) }; if (!g) fx.grade = null; r.setPixelRatio(1); r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); if (m.post) m.post.render(r, m.view.scene, cam, fx); else { r.setRenderTarget(null); r.render(m.view.scene, cam); } const im = new Image(); im.src = r.domElement.toDataURL('image/jpeg', 0.88); im.style.width = '100%'; out.append(im); }
    r.setPixelRatio(pr); r.setSize(old.x, old.y, false);
  }
  document.body.append(out); return out.children.length;
};
