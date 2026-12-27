// Dev-only: opens the real app in a phone-sized frame and lists anything that is cut off or overlapping.
// const t = await import('/tests/layout.js'); await t.audit();
// Sizes are what is left of the screen after the browser's own bars. [name, width, height, notch side, bottom, top]
export const SIZES = [
  ['small, Safari bars', 568, 232, 0, 0, 0], ['iPhone SE, bars', 667, 291, 0, 0, 0], ['Android, bars', 740, 286, 0, 0, 0], ['Android tall, bars', 915, 325, 28, 0, 0],
  ['iPhone, bars', 844, 304, 47, 21, 0], ['iPhone, no bars', 844, 390, 47, 21, 0], ['iPhone Pro, bars', 874, 316, 62, 21, 0], ['iPhone Max, bars', 932, 344, 59, 21, 0], ['tablet', 1024, 690, 0, 0, 0], ['laptop window', 1366, 620, 0, 0, 0], ['desktop', 1280, 720, 0, 0, 0],
  ['portrait small', 320, 480, 0, 0, 0], ['portrait SE', 375, 553, 0, 0, 0], ['portrait iPhone', 390, 664, 0, 0, 0], ['portrait full', 390, 844, 0, 34, 47],
];
const w = (ms) => new Promise((r) => setTimeout(r, ms));
let f;
export async function open() {
  document.querySelector('#audit')?.remove();
  f = document.createElement('iframe'); f.id = 'audit'; f.src = '/';
  f.style.cssText = 'position:fixed;left:0;top:0;border:0;z-index:99;width:844px;height:390px'; document.body.append(f);
  for (let i = 0; i < 100 && !f.contentWindow.__msr; i++) await w(100);
  await w(300);
  return f.contentWindow;
}
export async function size([, W, H, side, bottom, top]) {
  f.style.width = W + 'px'; f.style.height = H + 'px';
  const s = f.contentDocument.documentElement.style;
  for (const [k, v] of [['--sl', side], ['--sr', side], ['--sb', bottom], ['--st', top]]) s.setProperty(k, v + 'px');
  await w(50);
}
// Text and buttons outside the safe screen (unless they can be scrolled to), and buttons on top of each other
export function problems([, W, H, side, bottom, top]) {
  const d = f.contentDocument, out = [], seen = [], cs = (n) => f.contentWindow.getComputedStyle(n);
  const name = (n) => (n.dataset.act || n.className?.baseVal || n.className || n.tagName) + ':' + n.textContent.trim().slice(0, 18);
  for (const n of d.querySelectorAll(d.querySelector('#overlay') ? '#overlay *' : '#ui *, #hud *')) {
    const leaf = [...n.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()), ctl = n.matches('button, input, .pad, .h-map, .helmet');
    if (!leaf && !ctl) continue;
    let r = n.getBoundingClientRect();
    if (leaf && !ctl) { const g = d.createRange(); g.selectNodeContents(n); r = g.getBoundingClientRect(); }
    if (!r.width || !r.height || n.closest('.h-big, .h-msg, .logo')) continue;
    let sx = false, sy = false, clip = null;
    for (let p = n.parentElement; p; p = p.parentElement) {
      const c = cs(p), b = p.getBoundingClientRect();
      if (/auto|scroll/.test(c.overflowY) && p.scrollHeight > p.clientHeight) sy = true;
      if (/auto|scroll/.test(c.overflowX) && p.scrollWidth > p.clientWidth) sx = true;
      if (!sx && !sy && c.overflow === 'hidden' && p.id !== 'ui' && p.tagName !== 'BODY' && p.tagName !== 'HTML' && (r.top < b.top - 1 || r.bottom > b.bottom + 1 || r.left < b.left - 1 || r.right > b.right + 1)) clip = p;
    }
    if (clip) out.push('clipped ' + name(n));
    if (!sx && (r.left < side - 1 || r.right > W - side + 1)) out.push(`side ${name(n)} ${Math.round(r.left)}..${Math.round(r.right)}`);
    if (!sy && (r.top < top - 1 || r.bottom > H - bottom + 1)) out.push(`end ${name(n)} ${Math.round(r.top)}..${Math.round(r.bottom)}`);
    if (!sx && !sy) seen.push([n, r]);
  }
  for (let i = 0; i < seen.length; i++) for (let j = i + 1; j < seen.length; j++) {
    const [a, p] = seen[i], [b, q] = seen[j];
    if (a.contains(b) || b.contains(a)) continue;
    if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 3 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 3) out.push(`overlap ${name(a)} / ${name(b)}`);
  }
  for (const n of d.querySelectorAll('.get, .night, .tracks, .rows, .setup, .results, .over, .spec, .menu, .brief')) if (n.scrollHeight > n.clientHeight + 1) out.push(`(scrolls ${n.className} ${n.scrollHeight}/${n.clientHeight})`);
  return out;
}
export async function audit(sizes = SIZES) {
  const win = await open(), g = win.__msr, d = f.contentDocument, res = {};
  const hit = async (s) => { const n = d.querySelector(s); if (!n) throw new Error('missing ' + s); n.click(); await w(60); };
  const check = async (label) => { await w(400); for (const s of sizes) { await size(s); for (const p of problems(s)) ((res[label] ||= {})[p.replace(/ -?\d+\.\.-?\d+$/, '')] ||= []).push(s[0]); } };
  const back = '[data-act=back]';
  await check('menu');
  g.save.taught = false; await hit('[data-act=go][data-to=story]'); await check('welcome'); await hit(back); g.save.taught = true;
  await hit('[data-act=go][data-to=app]'); for (const k of ['iphone', 'computer']) { await hit(`[data-id=${k}]`); await check('app ' + k); } await hit(back);
  for (const p of ['story', 'challenges', 'career', 'garage', 'settings', 'quick']) {
    await hit(`[data-act=go][data-to=${p}]`); await check(p);
    if (p === 'story') { const at = g.save.level; g.save.level = 3; await hit(back); await hit('[data-act=go][data-to=story]'); await check('story, part way'); await hit('[data-act=again]'); await check('story, start again?'); await hit('[data-act=again-no]'); g.save.level = at; await hit('[data-act=level]'); await check('brief'); win.dispatchEvent(new win.KeyboardEvent('keydown', { code: 'Escape' })); await w(60); /* the briefing has no back button */ }
    if (p === 'challenges') { await hit('[data-act=challenge]'); await check('challenge'); await hit(back); }
    if (p === 'quick') { await hit('[data-to=tracks]'); await check('tracks'); await hit(back); }
    await hit(back);
  }
  await size(sizes[0]); const was = g.save.settings.quality; g.save.settings.quality = 'low'; // same layout, faster to load
  d.body.classList.add('touch'); d.documentElement.classList.add('touch'); g.input.isTouch = true;
  await g.startRace(g.storySetup(0)); await w(500); await check('race');
  if (d.querySelector('#overlay [data-act=resume]')) await hit('#overlay [data-act=resume]');
  await size(SIZES[12]); await w(200); await hit('[data-act=upright]'); await check('race, upright allowed');
  await size(SIZES[5]); await w(100);
  g.save.settings.tilt = g.input.tilt.live = true; g.input.read(g.save.settings); g.tick(1 / 60); await check('race, tilting');
  if (!d.querySelector('#overlay')) await hit('[data-act=pause]'); await check('pause');
  g.save.settings.tilt = g.input.tilt.live = false;
  await size(SIZES[5]); if (d.querySelector('#overlay [data-act=resume]')) await hit('#overlay [data-act=resume]');
  const draw = g.renderer.render; g.renderer.render = () => {}; // the bot's race needs no pictures
  g.bot = 1; for (let i = 0; i < 16000 && g.screen === 'race'; i++) { g.tick(1 / 30); if (i % 600 === 0) await w(0); }
  g.renderer.render = draw;
  await check('results ' + g.screen);
  await size(SIZES[5]); g.bot = 0; await g.startRace(g.lessonSetup()); await w(300);
  for (let i = 0; i < 6; i++) { g.lesson.i = i; g.tick(1 / 60); await check('lesson ' + i); if (d.querySelector('#overlay [data-act=resume]')) await hit('#overlay [data-act=resume]'); }
  await size(SIZES[5]); await w(100); g.lesson.finished = true; g.tick(1 / 60); await check('lesson over ' + g.screen);
  g.save.settings.quality = was;
  return res;
}
