// App shell: screen flow, main loop, rewards.
import '@fontsource-variable/anybody/wdth.css';
import './ui/style.css';
import * as THREE from 'three';
import { save, persist, resetProgress } from './core/save.js';
import { install, askInstall } from './core/install.js';
import { offline, startOffline } from './core/offline.js';
import { audio, MENU_MUSIC } from './core/audio.js';
import { Gearbox } from './core/gearbox.js';
import { Input } from './core/input.js';
import { Race, autopilot } from './game/race.js';
import { carById } from './data/cars.js';
import { trackById } from './data/tracks.js';
import { LEVELS, DIFFICULTY, QUICK_RIVALS } from './data/story.js';
import { Studio } from './render/studio.js';
import { RaceView, loadRace, CAMERAS } from './render/raceView.js';
import { Post } from './render/post.js';
import { LEVELS as QUALITY, ORDER, guess, levelFor } from './render/quality.js';
import { Lesson, STEPS } from './game/lesson.js';
import { Hud } from './ui/hud.js';
import * as screens from './ui/screens.js';

const $ = (s) => document.querySelector(s);
const ui = $('#ui'), wipe = $('#wipe');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const TIPS = ['Brake while turning to start a drift.', 'Boost refills as you drive. Drifting fills it faster.', 'Save boost for the long straights.', 'The inside line is shorter. Clip the kerb.', 'A long slide beats three short ones.', 'Watch the signs where the road splits. A red cross means that way is closed.', 'Swerve hard into a rival at speed to roll it over.', 'You can smash through a roadblock, but it costs you most of your speed.'];
const BACK = { story: 'menu', quick: 'menu', garage: 'menu', settings: 'menu', tracks: 'quick', pick: 'quick', brief: 'story', welcome: 'menu', app: 'menu', taught: 'menu' };

let renderer, studio, hud, input;
let screen = 'menu', data = {}, view = null, race = null, setup = null;
let lesson = null, paused = false, busy = false, upright = false, finishing = 0, resultsShown = false;
let post = null, built = null, box = new Gearbox(), autoLevel = 'medium';
let scale = 1, slow = 0, frames = 0, dbg = null;

// ---------- screens ----------
function show(name, d = {}) {
  screen = name; data = d;
  const picking = name === 'pick';
  ui.innerHTML = (picking || name === 'garage' ? screens.garage({ view: d.view, picking }) : screens[name](d));
  if (!race) {
    studio.setCar(carById(d.view || (['quick', 'tracks'].includes(name) ? save.quick.car : save.car)));
    frameStudio();
  }
}

// Swap content without replaying the entry animation.
function refresh(d = data) {
  const y = ui.querySelector('.rows, .setup, .night, .tracks, .get')?.scrollTop || 0, f = document.activeElement, key = f?.dataset ? { ...f.dataset } : null;
  show(screen, d);
  ui.firstElementChild.style.animation = 'none';
  const s = ui.querySelector('.rows, .setup, .night, .tracks, .get');
  if (s) s.scrollTop = y;
  if (key?.act) [...ui.querySelectorAll(`[data-act="${key.act}"]`)].find((n) => n.dataset.id === key.id && n.dataset.k === key.k && n.dataset.v === key.v)?.focus({ preventScroll: true });
}

function go(to) {
  if (to === 'garage') return leaveRace(() => show('garage', { view: save.car }));
  if (to === 'pick') return show('pick', { view: save.quick.car });
  if (!save.taught && (to === 'story' || to === 'quick') && !race) return show('welcome', { to });
  leaveRace(() => show(to));
}

function frameStudio() {
  const wide = !isTall();
  if (screen === 'garage' || screen === 'pick') wide ? studio.frame(0.2, 0, 8.6) : studio.frame(0, -0.2, 16);
  else if (screen === 'quick' && wide) studio.frame(0.22, -0.13, 13);
  else wide ? studio.frame(0.2, 0.06, 8.8) : studio.frame(0, 0.0, 19.5);
}

async function transition(mid) {
  if (calm.matches) return mid();
  wipe.classList.remove('go'); void wipe.offsetWidth; wipe.classList.add('go');
  await wait(470);
  await mid();
}

async function leaveRace(then) {
  if (!race) return then();
  if (busy) return;
  busy = true;
  await transition(() => { endRace(); then(); audio.playMusic(MENU_MUSIC); });
  busy = false;
}

function endRace() {
  view?.dispose(); view = null; race = null; lesson = null; paused = false;
  input.enabled = false; input.clear(); hud.hide(); audio.stopEngine(); audio.ambience(null); closeOverlay();
}

function overlay(html) { closeOverlay(); const d = document.createElement('div'); d.id = 'overlay'; d.innerHTML = html; d.firstElementChild.style.cssText = 'position:fixed;inset:0'; document.body.append(d); d.querySelector('.btn.main')?.focus({ preventScroll: true }); }
function closeOverlay() { $('#overlay')?.remove(); }

// ---------- races ----------
function storySetup(level) {
  const L = LEVELS[level], track = trackById(L.track);
  return { level, track, laps: track.laps, playerCar: save.car, rivals: L.rivals, need: L.need, ease: L.ease };
}
function quickSetup() {
  const q = save.quick, d = DIFFICULTY[q.difficulty];
  return {
    quick: true, track: trackById(q.track), laps: q.laps, playerCar: q.car, need: { place: 1 }, ease: d.ease,
    rivals: QUICK_RIVALS.map((r, i) => [...r, d.skill - 0.05 + i * 0.018]),
  };
}

// A quiet track, one slow car, no clock
function lessonSetup() {
  return { lesson: true, track: trackById('harbour'), laps: 99, playerCar: save.car, need: { place: 1 }, rivals: [['Marlo', 'brute', '#8a5a44', 0.6]], ease: 1 };
}
function learned() { if (!save.taught) { save.taught = true; persist(); } }

async function startRace(s) {
  if (busy) return;
  busy = true; setup = s;
  audio.transition(); audio.playMusic(null);
  const sounds = audio.preload('race', { track: s.track.id, kind: s.track.theme.kind });
  goFullscreen(); if (save.settings.tilt && input.isTouch) useTilt();
  try {
    await transition(async () => {
      if (race) endRace();
      ui.innerHTML = screens.loading({ track: s.track, tip: TIPS[Math.floor(Math.random() * TIPS.length)] });
      screen = 'loading';
    });
    const t0 = performance.now();
    await wait(80); // let the loading screen paint before the heavy work
    if (built !== level()) setLevel(); // Auto may have changed level since the effects were built
    race = new Race(s);
    lesson = s.lesson ? new Lesson(race) : null;
    const q = QUALITY[level()], bar = (n) => { const b = $('.loadbar i'); if (b) b.style.transform = `scaleX(${n})`; };
    const files = await loadRace(race, q, (n) => bar(n * 0.7));
    await wait(30);
    view = new RaceView(race, files, renderer, { q, shake: save.settings.shake && !calm.matches, camera: save.settings.camera });
    renderer.toneMappingExposure = view.look.exposure;
    resize(); await view.prepare(); bar(0.9);
    view.update(0.001);
    draw(view.scene, view.camera, view.frameInfo()); // first frame uploads the pictures while the loading screen still covers it
    bar(1); await sounds;
    await wait(Math.max(0, 1200 - (performance.now() - t0)));
    await transition(() => {
      ui.innerHTML = ''; screen = 'race';
      paused = false; finishing = 0; stopShot(); lastShot = -99; resultsShown = false; slow = frames = 0;
      document.activeElement?.blur();
      input.clear(); input.enabled = true;
      hud.start(race, save.settings.units, save.settings.autoGas);
      box.reset(); audio.startEngine(1.25 - race.player.spec.top / 200, race.player.spec.kind);
      audio.ambience(s.track.theme.kind); audio.playMusic({ id: 'race', track: s.track.id });
      checkOrientation();
    });
  } catch (e) {
    console.error(e);
    endRace(); show('menu');
    overlay(screens.fatal('This track could not be loaded. Lower the graphics setting or reload the page.'));
  }
  busy = false;
}

function setPaused(on) {
  if (!race || screen !== 'race' || race.state === 'finished') return;
  paused = on;
  input.enabled = !on; input.clear();
  if (on) { overlay(screens.pause(!!lesson)); audio.mute(true); } else { closeOverlay(); audio.mute(false); last = performance.now(); }
}

// Starts the phone's motion sensor. If it can't be used, says why and goes back to the thumb pad
async function useTilt() {
  const r = await input.setTilt(save.settings.tilt);
  if (r === 'ok') return;
  save.settings.tilt = false; persist(); input.setTilt(false);
  const note = r === 'denied' ? 'Motion access was refused, so you’re back on the thumb pad. Close the game fully and open it again to be asked once more.' : 'This phone or browser isn’t sharing its motion sensor, so you’re back on the thumb pad.';
  if (screen === 'settings') refresh({ note }); else if ($('#overlay .sheet') && paused) overlay(screens.pause(!!lesson, note)); else if (screen === 'race') hud.say('Tilt isn’t available. Use the pad', false, 3);
}

function goFullscreen() {
  if (!input.isTouch || document.fullscreenElement) return;
  const p = document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
  p?.then(() => window.screen.orientation?.lock?.('landscape')).catch(() => {}); // unsupported on iPhone: the rotate prompt covers it
}

function checkOrientation() {
  const need = screen === 'race' && !upright && input.isTouch && isTall() && race?.state !== 'finished', shown = $('#overlay .rotate');
  if (need && !shown) { paused = true; input.enabled = false; input.clear(); audio.mute(true); overlay(screens.rotate()); }
  else if (!need && shown) { closeOverlay(); setPaused(false); }
}

// Slow motion while a rival rolls over. The race itself slows down, so the shot costs no time, and
// the car steers itself until the view is back behind it.
const SHOT = 3.3; let shot = null, lastShot = -99;
function stopShot() { if (shot) { shot = null; view?.endShot(); } $('#hud').classList.remove('cine'); }
function pace(dt) {
  if (!shot) return dt;
  if ((shot.t += dt) >= SHOT) { stopShot(); return dt; }
  return dt * (shot.t < 1.7 ? 0.3 : 0.58); // the roll itself slowest, then the landing
}

function handleEvents() {
  const E = race.events;
  for (const e of E) {
    switch (e.type) {
      case 'count': hud.shout(e.n); audio.count(); view.world.setStart(4 - e.n); break;
      case 'go': hud.shout('Go'); audio.go(); view.world.setStart('go'); break;
      case 'lap': if (lesson) break; hud.say(e.final ? 'Final lap' : `Lap ${e.lap}`); audio.lap(); break;
      case 'drift': hud.say(`Drift +${e.pts.toLocaleString('en')}`); audio.drift(); break;
      case 'empty': if (!lesson) hud.say('Boost empty. Slide to refill'); audio.deny(); break;
      case 'wall': audio.hit(e.force); view.wallHit(e.car, e.force); buzz(e.force); break;
      case 'bump': if (race.time - (view.lastBump || -1) > 0.15) { audio.hit(e.force * 0.7); view.kick(e.force * 0.03); } view.lastBump = race.time; break;
      case 'fork': { const { f } = e, open = f.blocked && ((f.blocked === 'main') === (f.side > 0) ? 'right' : 'left'); open ? (hud.say(`Road closed. Keep ${open}`, false, 2.6, open), audio.deny()) : hud.say('Both roads open. Take your pick', false, 2.2); break; }
      case 'smash': audio.hit(Math.min(20, e.force * 0.45)); view.smash(e.f, e.car, e.force); buzz(12); break;
      case 'flip': audio.hit(18); view.kick(0.5); buzz(12); hud.say(`${e.car.name} rolled over. Boost +25%`, false, 2.4); if (save.settings.slowmo && !calm.matches && screen === 'race' && !shot && race.time - lastShot > 8) { shot = { t: 0 }; lastShot = race.time; view.tipShot(e.car, e.dir); $('#hud').classList.add('cine'); } break;
      case 'finish': stopShot(); hud.shout('Finish'); input.enabled = false; finishing = 2.8; race.results().won ? audio.win() : audio.lose(); audio.playMusic(null); break;
    }
  }
  E.length = 0;
}
const buzz = (f) => { if (input.isTouch && f > 5) try { navigator.vibrate?.(Math.min(60, f * 4)); } catch { /* not allowed */ } };

function endLesson() {
  learned();
  hud.hide(); audio.stopEngine(); audio.win();
  input.enabled = false; input.clear();
  screen = 'taught';
  ui.innerHTML = screens.taught();
  ui.querySelector('.btn.main')?.focus({ preventScroll: true });
}

function finishRace() {
  resultsShown = true;
  const r = race.results(), s = setup;
  let pay = 0, note, quote, finale = false;
  if (r.bestLap && (!save.best[s.track.id] || r.bestLap < save.best[s.track.id])) save.best[s.track.id] = r.bestLap;
  if (s.quick) {
    const owned = save.cars.includes(s.playerCar), base = [0, 300, 200, 140, 90, 60, 40][r.place];
    pay = owned ? Math.round((base * DIFFICULTY[save.quick.difficulty].pay * s.laps) / 2 / 10) * 10 : 0;
    note = owned ? 'prize money' : 'no prize money in a loan car';
  } else {
    const L = LEVELS[s.level], first = s.level === save.level;
    if (r.won) {
      pay = first ? L.reward : Math.round((L.reward * 0.35) / 10) * 10;
      note = first ? 'first win' : 'repeat win';
      quote = L.win; finale = s.level === LEVELS.length - 1;
      if (first) save.level++;
    } else { pay = Math.max(40, 140 - r.place * 20); note = 'for finishing'; }
  }
  save.money += pay;
  persist();
  if (pay) audio.coin();
  hud.hide(); audio.stopEngine();
  screen = 'results'; audio.playMusic(r.won ? 'victory' : 'defeat');
  ui.innerHTML = screens.results({ r, pay, level: s.level, note, quote, finale });
  ui.querySelector('.btn.main')?.focus({ preventScroll: true });
}

// ---------- actions ----------
const ACTS = {
  go: (d) => go(d.to),
  back: () => go(BACK[screen] || 'menu'),
  level: (d) => show('brief', { level: +d.i, line: 0 }),
  line: () => { const L = LEVELS[data.level]; if (screen === 'brief' && data.line < L.lines.length - 1) show('brief', { level: data.level, line: data.line + 1 }); },
  'start-story': () => startRace(storySetup(data.level)),
  'start-quick': () => startRace(quickSetup()),
  lesson: () => startRace(lessonSetup()),
  'skip-lesson': (d) => { learned(); go(d.to); },
  'next-level': () => { const n = setup.level + 1; leaveRace(() => show('brief', { level: n, line: 0 })); },
  ending: () => leaveRace(() => show('ending')),
  track: (d) => { save.quick.track = d.id; persist(); show('quick'); },
  'view-car': (d) => refresh({ view: d.id }),
  'pick-car': () => { save.quick.car = data.view; persist(); show('quick'); },
  'select-car': () => { save.car = save.quick.car = data.view; persist(); refresh(); },
  buy: () => {
    const c = carById(data.view);
    if (save.cars.includes(c.id) || save.money < c.price) return;
    save.money -= c.price; save.cars.push(c.id); save.car = save.quick.car = c.id; persist();
    audio.unlockCar(); studio.drop = 1; refresh();
  },
  deny: () => audio.deny(),
  set: (d) => {
    const q = screen === 'quick', target = q ? save.quick : save.settings;
    target[d.k] = d.k === 'laps' ? +d.v : d.v === 'true' ? true : d.v === 'false' ? false : d.v;
    persist();
    if (d.k === 'tilt') useTilt();
    if ($('#overlay .sheet')) { overlay(screens.pause(!!lesson)); return $(`#overlay [data-k=${d.k}][data-v="${d.v}"]`)?.focus({ preventScroll: true }); }
    if (d.k === 'quality') setLevel();
    if (d.k === 'muted') audio.setVolumes(save.settings);
    refresh();
  },
  camera: () => { const i = CAMERAS.findIndex(([k]) => k === save.settings.camera), [k, name] = CAMERAS[(i + 1) % CAMERAS.length]; save.settings.camera = k; persist(); view?.setCamera(k); hud.say(`${name} camera`); },
  reset: () => refresh({ confirm: true }),
  'reset-no': () => refresh({}),
  'reset-yes': () => { resetProgress(); refresh({}); },
  pause: () => setPaused(true),
  resume: () => { setPaused(false); checkOrientation(); },
  restart: () => { closeOverlay(); audio.mute(false); startRace(setup.quick || setup.lesson ? setup : storySetup(setup.level)); },
  quit: () => { if (lesson) learned(); audio.mute(false); go('menu'); },
  upright: () => { upright = true; checkOrientation(); },
  install: () => askInstall(),
  'app-on': (d) => refresh({ on: d.id }),
  reload: () => location.reload(),
};

function bindUI() {
  document.addEventListener('click', (e) => {
    const n = e.target.closest('[data-act]');
    if (!n || n.disabled || busy) return;
    audio.unlock();
    const a = n.dataset.act;
    if (a !== 'deny' && a !== 'buy') a === 'back' ? audio.back() : audio.click();
    ACTS[a]?.(n.dataset);
  });
  document.addEventListener('input', (e) => {
    const k = e.target.dataset?.range;
    if (!k) return;
    save.settings[k] = +e.target.value; persist(); audio.setVolumes(save.settings);
  });
  // Phones only allow sound to start when a touch ends, desktops on press: listen for both
  for (const n of ['pointerdown', 'pointerup', 'touchend', 'keydown']) addEventListener(n, () => audio.unlock(), { passive: true, capture: true });
  addEventListener('keydown', (e) => {
    // defaultPrevented: the race already used this key, e.g. Escape to pause
    if (e.defaultPrevented || input.enabled || busy) return;
    if (e.code === 'Escape') {
      if ($('#overlay .sheet') && race && paused) setPaused(false);
      else if (BACK[screen]) go(BACK[screen]);
      return;
    }
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.code];
    if (!step || e.target.type === 'range') return;
    const list = [...($('#overlay') || ui).querySelectorAll('button:not(:disabled), input')];
    if (!list.length) return;
    const i = list.indexOf(document.activeElement);
    list[i < 0 ? (list.findIndex((n) => !n.classList.contains('back'))) : (i + step + list.length) % list.length].focus();
    e.preventDefault();
  });
  input.onAction = (a) => { if (a === 'pause') setPaused(true); if (a === 'camera') ACTS.camera(); if (a === 'reset' && race?.state === 'racing') race.reset(); };
  // Measure the page itself: during a rotation, phones report the old window size for a moment
  new ResizeObserver(() => { resized = true; scrollTo(0, 0); }).observe(ui);
  for (const n of ['resize', 'orientationchange']) addEventListener(n, () => { resized = true; });
  document.addEventListener('gesturestart', (e) => e.preventDefault()); // iPhone pinch zoom would push the edges off screen
  addEventListener('touchmode', checkOrientation);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { last = performance.now(); if (!paused) audio.mute(false); return; }
    if (screen === 'race' && !paused) setPaused(true); else audio.mute(true);
  });
}

// ---------- rendering ----------
const isTall = () => ui.clientHeight > ui.clientWidth;
let resized = false; // applied just before the next frame is drawn, so the picture never blanks
function resize() {
  resized = false;
  const w = ui.clientWidth || innerWidth, h = ui.clientHeight || innerHeight, q = save.settings.quality, dpr = devicePixelRatio || 1, Q = QUALITY[level()], base = Math.min(dpr, Q.dpr, Math.sqrt(Q.pixels / (w * h)));
  renderer.setPixelRatio(base * (q === 'auto' ? scale : 1));
  renderer.setSize(w, h, false);
  studio.resize(w, h); view?.resize(w, h, renderer.getPixelRatio());
  if (!race) frameStudio();
  checkOrientation();
}

const level = () => levelFor(save.settings.quality, autoLevel);
function makeStudio() {
  built = level(); const q = QUALITY[built]; post?.dispose(); post = q.post ? new Post({ ...q }) : null; renderer.shadowMap.enabled = q.shadow > 0;
  studio = new Studio(renderer, q);
}
function setLevel() { scale = 1; capped = false; before = 0; const car = studio.spec; makeStudio(); studio.setCar(car); resize(); frameStudio(); }
let lastScene = null;
function draw(scene, camera, fx = {}) {
  if (!race) renderer.toneMappingExposure = 1;
  if (scene !== lastScene || fx.cut) { post?.cut(); lastScene = scene; }
  if (post) post.render(renderer, scene, camera, fx); else { renderer.setRenderTarget(null); renderer.render(scene, camera); }
}

// Auto quality: if frames run long, drop resolution a step at a time. If a drop doesn't make
// frames faster, the device is capped (battery saver, say), so restore it and stop trying.
let before = 0, capped = false;
function watchSpeed(ms) {
  if (save.settings.quality !== 'auto' || capped || ms > 200) return;
  slow += ms; frames++;
  if (frames < 60) return;
  const avg = slow / frames; slow = frames = 0;
  if (before && avg > before * 0.93) { capped = true; scale = Math.min(1, scale / 0.84); resize(); return; }
  before = 0;
  if (avg > 22 && scale > 0.6) { before = avg; scale = Math.max(0.6, scale * 0.84); resize(); }
  else if (avg > 30 && scale <= 0.6 && ORDER.indexOf(autoLevel) > 0) autoLevel = ORDER[ORDER.indexOf(autoLevel) - 1]; // the next race loads one level lower
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  if (resized) resize();
  const ms = now - last; last = now;
  tick(Math.min(0.05, Math.max(0, ms / 1000)), ms);
}

function tick(dt, ms = 16, show = true) {
  if (race && view && screen !== 'loading') {
    if (!paused) {
      dt = pace(dt); const controls = screen === 'taught' || shot ? autopilot(race.player, race.track, shot ? 0.9 : 0.5) : dbg?.bot ? autopilot(race.player, race.track, dbg.bot) : input.read(save.settings);
      const n = Math.ceil(dt / 0.0125);
      for (let i = 0; i < n; i++) race.step(dt / n, controls);
      handleEvents();
      view.update(dt);
      const gears = box.update(race.player, dt); audio.engine(race.player, gears);
      if (lesson && screen === 'race') {
        if (lesson.update(dt, controls)) audio.coin();
        hud.teach(lesson, STEPS, { touch: input.isTouch, mouse: input.mouseOn, tilt: input.tiltOn, autoGas: input.isTouch && save.settings.autoGas, mph: save.settings.units === 'mph' });
        if (lesson.finished) endLesson();
      }
      if (screen === 'race') { hud.steer(input); hud.update(race, gears); watchSpeed(ms); }
      if (finishing > 0 && !resultsShown && (finishing -= dt) <= 0) finishRace();
    }
    if (show) draw(view.scene, view.camera, view.frameInfo());
  } else if (screen !== 'loading') {
    studio.update(dt);
    draw(studio.scene, studio.camera);
  }
}

async function boot() {
  try {
    renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: true, powerPreference: 'high-performance' });
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  } catch {
    ui.innerHTML = screens.fatal('This browser has 3D graphics (WebGL) turned off. Turn it on or try another browser, then reload.');
    document.addEventListener('click', (e) => { if (e.target.closest('[data-act=reload]')) location.reload(); });
    return;
  }
  $('#view').addEventListener('webglcontextlost', (e) => { e.preventDefault(); overlay(screens.fatal('The graphics driver reset. Your progress is saved.')); });
  // Painted signs use the font, so give it a moment to arrive
  await Promise.race([document.fonts.load('900 40px "Anybody Variable"').catch(() => {}), wait(1500)]);
  input = new Input();
  hud = new Hud($('#hud'), input);
  autoLevel = guess(renderer.getContext(), input.isTouch); makeStudio();
  audio.setVolumes(save.settings); audio.playMusic(MENU_MUSIC);
  bindUI(); resize(); show('menu');
  offline.onchange = () => { if (screen === 'menu' || screen === 'settings') refresh(); };
  install.onchange = () => { if (screen === 'app') refresh(); };
  startOffline();
  if (import.meta.env.DEV) {
    dbg = window.__msr = { bot: 0, audio, tick, save, input, renderer, get studio() { return studio; }, get race() { return race; }, get view() { return view; }, get screen() { return screen; }, get scale() { return scale; }, get level() { return level(); }, get post() { return post; }, THREE, startRace, storySetup, quickSetup, lessonSetup, get lesson() { return lesson; } };
  }
  requestAnimationFrame(frame);
}
boot();
