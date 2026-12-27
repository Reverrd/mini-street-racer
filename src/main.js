// App shell: screen flow, main loop, rewards.
import { ramPace } from './render/roadblock.js';
import '@fontsource-variable/anybody/wdth.css';
import './ui/style.css';
import * as THREE from 'three';
import { save, persist, resetProgress } from './core/save.js';
import { install, askInstall } from './core/install.js';
import { offline, startOffline } from './core/offline.js';
import { audio, MENU_MUSIC } from './core/audio.js';
import { Gearbox } from './core/gearbox.js';
import { Input } from './core/input.js';
import { Race, autopilot, formatTime } from './game/race.js';
import { flightTime } from './game/ramps.js';
import { carById } from './data/cars.js';
import { trackById } from './data/tracks.js';
import { BUSY } from './data/traffic.js';
import { LEVELS, levelAt, DIFFICULTY, QUICK_RIVALS, PEOPLE, HEROES, levelSetup, describeNeed } from './data/story.js';
import { CHALLENGES, STEPS_UP, WORDS, quickGoals, rankOf } from './data/goals.js';
import { POWERS } from './data/powers.js';
import { settle, settlePhases, bank, reached } from './game/career.js';
import * as scenes from './data/scenes.js';
import { voiceFile, linesOf } from './data/voices.js';
import { CutScene, loadCast } from './render/cutscene.js';
import { lipTrack, sentenceStarts } from './data/lipShapes.js';
import { sentences } from './data/acting.js';
import { Studio } from './render/studio.js';
import { RaceView, loadRace, CAMERAS } from './render/raceView.js';
import { Post } from './render/post.js';
import { release } from './render/assets.js';
import { LEVELS as QUALITY, ORDER, probe, levelFor } from './render/quality.js';
import { Lesson, STEPS } from './game/lesson.js';
import { Hud } from './ui/hud.js';
import * as screens from './ui/screens.js';

const $ = (s) => document.querySelector(s);
const ui = $('#ui'), wipe = $('#wipe');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const TIPS = ['Brake while turning to start a drift.', 'Boost refills as you drive. Drifting fills it faster.', 'Save boost for the long straights.', 'The inside line is shorter. Clip the kerb.', 'A long slide beats three short ones.', 'Watch the signs where the road splits. A red cross means that way is closed.', 'One hit only rocks a rival. Hit it again before it settles to roll it over.', 'Hit a ramp fast and straight. A long jump fills your boost.', 'In a chase, never let them stop you. The Busted bar fills when you’re slow.', 'Tip a police car over and the rest hang back for a while.', 'You can smash through a roadblock, but it costs you most of your speed.', 'The pulse breaks things from a distance. Sliding charges it faster.', 'Hit a police car with the pulse and it drops back for a few seconds.', 'A pulse shot opens a roadblock, so you can drive through at full speed.', 'Glowing gems float over what your objective wants broken.', 'Four checkpoints a lap. Pass them without a crash to build a streak.', 'Finish one objective and you’re given another.', 'Coins are money: five credits each, even in a loan car.', 'Coins and power-ups move to new places every lap.', 'Some coins hang in the air behind a ramp. Jump for them.', 'Two power-ups side by side? You can only reach one.'];
const BACK = { story: 'menu', quick: 'menu', garage: 'menu', settings: 'menu', tracks: 'quick', pick: 'quick', brief: 'story', who: 'story', welcome: 'menu', app: 'menu', taught: 'menu', challenges: 'menu', career: 'menu', challenge: 'challenges' };

let renderer, studio, hud, input;
let screen = 'menu', data = {}, view = null, race = null, setup = null;
let lesson = null, paused = false, busy = false, upright = false, finishing = 0, resultsShown = false;
let cut = null, cast = null; // the story scene on screen, and the people in this race's scenes
let told = new Set(), slowed = 0, lastSlow = -99; // milestones already announced this race, and seconds of slow motion left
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
  if (race && !race.settled && !lesson && race.state === 'racing' && race.time > 1) { bank(save, race); save.money += race.pickups?.earned || 0; persist(); } // leaving early: what you did still counts towards badges
  audio.scene(false);
  cut?.dispose(); for (const f of Object.values(cast?.files || {})) f.g.dispose(); cut = cast = null;
  view?.dispose(); view = null; race = null; lesson = null; paused = false;
  input.enabled = false; input.clear(); hud.hide(); audio.stopEngine(); audio.ambience(null); closeOverlay();
}

function overlay(html) { closeOverlay(); const d = document.createElement('div'); d.id = 'overlay'; d.innerHTML = html; d.firstElementChild.style.cssText = 'position:fixed;inset:0'; document.body.append(d); d.querySelector('.btn.main')?.focus({ preventScroll: true }); }
function closeOverlay() { $('#overlay')?.remove(); }

// ---------- races ----------
function storySetup(level) {
  return { ...levelSetup(level, trackById), playerCar: save.car, tune: save.tune[save.car] };
}
function quickSetup() {
  const q = save.quick, d = DIFFICULTY[q.difficulty];
  return {
    quick: true, goals: quickGoals(q.difficulty, q.police, Date.now()), tune: save.cars.includes(q.car) ? save.tune[q.car] : undefined, track: trackById(q.track), laps: q.laps, playerCar: q.car, need: { place: 1 }, ease: d.ease, police: q.police ? { cars: 2, from: 500, heat: d.heat, blocks: d.blocks * Math.ceil(q.laps / 2) } : null, traffic: BUSY[q.traffic],
    rivals: QUICK_RIVALS.map((r, i) => [...r, d.skill - 0.05 + i * 0.018]),
  };
}

function challengeSetup(id) {
  const c = CHALLENGES.find((x) => x.id === id), track = trackById(c.track, c.flip);
  return { challenge: c, goals: c.goals, track, laps: c.laps, playerCar: save.car, tune: save.tune[save.car], need: c.need, ease: c.ease ?? 1, police: c.police, rivals: c.rivals, traffic: BUSY[c.busy || 'none'] };
}

// A quiet track, one slow car, no clock
function lessonSetup() {
  return { lesson: true, track: trackById('harbour'), laps: 99, playerCar: save.car, need: { place: 1 }, rivals: [['Marlo', 'brute', '#8a5a44', 0.6]], ease: 1 };
}
function learned() { if (!save.taught) { save.taught = true; persist(); } }

// ---------- story scenes ----------
const scenesOf = (s) => (!LEVELS[s.level] || !save.settings.scenes ? [] : [scenes.before[s.level], scenes.after[s.level], ...(s.police ? [scenes.caught] : [])]);
function makeScene(script) {
  return new CutScene(view, script, cast, { calm: calm.matches, siren: (n) => audio.siren(n), feel: (mood) => screen === 'scene' && audio.feel?.(mood), say: (who, text, phone, started) => { const me = who === 'you' ? save.hero || HEROES[0] : who; const file = who && voiceFile(me, text); if (who && started && screen === 'scene') {
    const lips = lipTrack(file, text), begin = (v) => started({ ...v, lips, starts: sentenceStarts(file, sentences(text)) });
    // With the sound off, lips still follow the words, and the line stays up long enough to read
    if (!audio.speak(file, begin) && lips) { const from = view.t, at = () => view.t - from; setTimeout(() => begin({ length: Math.max(lips.at(-1)[1], text.length * 0.052), at, loud: () => (lips.some((l) => at() >= l[0] && at() < l[1]) ? 0.6 : 0) })); }
  } else audio.hush(); const n = $('#ui .caption'); if (n) n.innerHTML = screens.caption(who && PEOPLE[who === 'you' ? save.hero : who], text, phone); } });
}
let afterCut = null;
function rollScene(script, then) { ui.innerHTML = screens.scene(); screen = 'scene'; hud.hide(); audio.scene(true); cut = makeScene(script); view.still = true; afterCut = then; }
function sceneOver(quiet) {
  if (!cut || busy) return; const then = afterCut; busy = true; const close = () => { audio.scene(false); cut?.dispose(); cut = null; view.still = false; then(); };
  (quiet ? Promise.resolve(close()) : transition(close)).then(() => { busy = false; });
}

function beginRace() {
  ui.innerHTML = ''; screen = 'race';
  paused = false; finishing = 0; stopShot(); lastShot = lastSlow = lastRam = -99; slowed = 0; told = new Set(); resultsShown = false; slow = frames = 0;
  document.activeElement?.blur();
  input.clear(); input.enabled = true;
  hud.start(race, save.settings.units, save.settings.autoGas);
  box.reset(); audio.startEngine(1.25 - race.player.spec.top / 200, race.player.spec.kind);
  audio.ambience(setup.track.theme.kind); audio.playMusic({ id: 'race', track: setup.track.id }); if (!lesson) audio.muffle(900, 0.01); // the music opens up on Go
  checkOrientation();
}

async function startRace(s, opening = false) {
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
    release(s.track.theme.kind); trimmed = 0; capped = false; before = 0;
    const q = QUALITY[level()], bar = (n) => { const b = $('.loadbar i'); if (b) b.style.transform = `scaleX(${n})`; };
    const acts = scenesOf(s), [files, folk] = await Promise.all([loadRace(race, q, (n) => bar(n * 0.7), save.hero || HEROES[0]), acts.length ? loadCast(acts, save.hero || HEROES[0], q.lite) : null]);
    const spoken = acts.length && folk ? linesOf(opening ? acts : acts.slice(1), save.hero || HEROES[0]).map((l) => l.file) : [], voices = audio.voices(spoken); // only this race's lines are kept
    await wait(30);
    view = new RaceView(race, files, renderer, { q, shake: save.settings.shake && !calm.matches, camera: save.settings.camera });
    renderer.toneMappingExposure = view.look.exposure;
    resize(); await view.prepare(); bar(0.9);
    view.update(0.001);
    draw(view.scene, view.camera, view.frameInfo()); // first frame uploads the pictures while the loading screen still covers it
    cast = folk; const first = opening && cast && scenes.before[s.level];
    if (first) { cut = makeScene(first); cut.update(0.001); draw(view.scene, view.camera, view.frameInfo()); cut.dispose(); cut = null; } // the actors' pictures too
    bar(1); await sounds; if (first) await Promise.race([voices, wait(5000)]);
    await wait(Math.max(0, 1200 - (performance.now() - t0)));
    await transition(() => { if (!first) return beginRace(); audio.ambience(s.track.theme.kind); audio.playMusic(MENU_MUSIC); rollScene(first, beginRace); });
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
  if (on) { overlay(screens.pause(!!lesson)); audio.mute(true); } else { closeOverlay(); audio.mute(false); last = performance.now(); input.onResume(); }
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
  if (!save.settings.full || document.fullscreenElement) return;
  const p = document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
  p?.then(() => input.isTouch && window.screen.orientation?.lock?.('landscape')).catch(() => {}); // unsupported on iPhone: the rotate prompt covers it
}

// The mouse pointer is out of the way unless there is something to click: gone the whole time you drive, and in story
// scenes once it has been still for a moment. While it is out of sight its clicks do nothing (see bindUI).
let mouseGone = false, mouseMoved = 0;
// A gamepad in the menus: the pad or stick moves, A chooses, B goes back
let stick = 0;
function padMenus(now) {
  if (input.enabled || busy) return; const g = input.pad(); if (!g) return; const key = (code) => document.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true })), push = Math.abs(g.steer) > 0.6 && now - stick > 260;
  if (push) { stick = now; key(g.steer > 0 ? 'ArrowRight' : 'ArrowLeft'); } else if (g.hit.down) key('ArrowDown'); else if (g.hit.up) key('ArrowUp');
  if (g.hit.reset || g.hit.pause) key('Escape'); else if (g.hit.boost) { if (screen === 'scene') key('Space'); else document.activeElement?.closest?.('button')?.click(); }
}
function hidePointer(now) {
  const gone = !input.isTouch && !$('#overlay') && (screen === 'race' ? !paused : ['scene', 'loading'].includes(screen) && now - mouseMoved > 1500);
  if (gone !== mouseGone) { mouseGone = gone; document.documentElement.classList.toggle('nomouse', gone); }
}

function checkOrientation() {
  const need = screen === 'race' && !upright && input.isTouch && isTall() && race?.state !== 'finished', shown = $('#overlay .rotate');
  if (need && !shown) { paused = true; input.enabled = false; input.clear(); audio.mute(true); overlay(screens.rotate()); }
  else if (!need && shown) { closeOverlay(); setPaused(false); }
}

// Slow motion while a rival rolls over. The race itself slows down, so the shot costs no time, and
// the car steers itself until the view is back behind it.
const SHOT = 3.3, JUMP = 0.38; let shot = null, lastShot = -99, lastRam = -99;
function stopShot() { if (shot) { if (shot.jump || shot.ram) audio.muffle(0, 0.3); shot = null; view?.endShot(); } $('#hud').classList.remove('cine'); }
// Off a ramp: the car hangs in the air at about a third of the speed while the camera swings round beside it, and
// time is nearly back to normal when it lands
function takeOff(car) {
  audio.gear(false); view.launch(car); const time = flightTime(car); if (!save.settings.slowmo || calm.matches || screen !== 'race' || shot || lesson || time < 0.8) return;
  shot = { t: 0, jump: time, car }; slowed = 0; view.jumpShot(car, time); audio.muffle(800, 0.06); audio.transition(); $('#hud').classList.add('cine');
}
function hang(car, time) { const u = car.airT / time, a = Math.min(1, u / 0.08), b = Math.max(0, (u - 0.8) / 0.2); return 1 + (JUMP - 1) * a + (0.85 - JUMP) * Math.min(1, b); }
// Half a second of slow motion for the biggest moments, seen from where you are
function linger(sec) { if (!save.settings.slowmo || calm.matches || shot || slowed > 0 || race.time - lastSlow < 7) return; slowed = sec; lastSlow = race.time; audio.muffle(700, 0.05); }
// Into a roadblock: time all but stops for the blow while the camera sweeps out, then both ease back together
function ramming(e) {
  if (!save.settings.slowmo || calm.matches || screen !== 'race' || shot || lesson || e.force < 13 || race.time - lastRam < 6) return false;
  lastRam = race.time; slowed = 0; shot = { t: 0, ram: view.ramShot(e) }; audio.muffle(650, 0.04); $('#hud').classList.add('cine'); return true;
}
function pace(dt) {
  if (!shot && slowed > 0) { slowed -= dt; if (slowed <= 0) audio.muffle(0, 0.2); return dt * 0.34; }
  if (!shot) return dt;
  if (shot.jump) { if ((shot.t += dt) > 6) stopShot(); return shot ? dt * hang(shot.car, shot.jump) : dt; }
  if (shot.ram) { if ((shot.t += dt) >= shot.ram) { stopShot(); return dt; } return dt * ramPace(shot.t, shot.ram); }
  if ((shot.t += dt) >= SHOT) { stopShot(); return dt; }
  return dt * (shot.t < 1.7 ? 0.3 : 0.58); // the roll itself slowest, then the landing
}

// Everything the race hands out along the way: checkpoints, objectives and milestones
const mph = () => save.settings.units === 'mph', saying = (g) => WORDS[g.kind].say(g.n, mph());
let sinceLook = 0;
function milestones(dt) {
  if (lesson || !race.run || race.state !== 'racing' || (sinceLook += dt) < 0.4) return; sinceLook = 0;
  for (const m of reached(save, race)) if (!told.has(m.key)) { told.add(m.key); hud.toast({ kick: 'Milestone unlocked', title: m.name, pay: `${m.text(m.n, mph())}. +${m.cash} credits`, kind: 'star', sound: () => { audio.milestone(); view.punch(1); } }); }
}

function handleEvents() {
  const E = race.events;
  for (const e of E) {
    switch (e.type) {
      case 'count': hud.shout(e.n); audio.count(); view.world.setStart(4 - e.n); break;
      case 'go': hud.shout('Go'); audio.go(); audio.muffle(0, 0.25); view.world.setStart('go'); break;
      case 'lap': if (lesson) break; hud.say(e.final ? 'Final lap' : `Lap ${e.lap}`); audio.lap(); break;
      case 'drift': hud.say(`Drift +${e.pts.toLocaleString('en')}`); audio.drift(); break;
      case 'empty': if (!lesson) hud.say('Boost empty. Slide to refill'); audio.deny(); break;
      case 'wall': audio.hit(e.force); view.wallHit(e.car, e.force); buzz(e.force); break;
      case 'bump': if (race.time - (view.lastBump || -1) > 0.15) { audio.hit(e.force * 0.7); view.kick(e.force * 0.03); } view.lastBump = race.time; break;
      case 'fork': { const { f } = e, open = f.blocked && ((f.blocked === 'main') === (f.side > 0) ? 'right' : 'left'); if (open) audio.deny(); break; }
      case 'smash': audio.hit(Math.min(20, e.force * 0.45)); view.smash(e.f, e.car, e.force, e.pulse); if (e.pulse) { audio.wreckage('billboard'); hud.say('Roadblock down', false, 1.6); } else buzz(12); break;
      case 'break': { const near = e.car.isPlayer ? 1 : 1 - Math.hypot(e.car.x - race.player.x, e.car.z - race.player.z) / 90; if (near > 0) view.wreckage(e.p, e.car, e.force, e.pulse); if (!e.car.isPlayer) break; if (e.p.kind === 'station' && Math.hypot(...['x', 'z'].map((k) => view.things.list[e.p.k].at[k] - e.car[k])) < 75) linger(0.75); audio.wreckage(e.p.kind); buzz(e.p.kind === 'station' ? 20 : 8); if (e.pts && !shot) hud.say(`${e.name} +${e.pts.toLocaleString('en')}`, false, 1.3); break; }
      case 'coin': audio.coinUp(e.streak); view.pickups.take(e.o); hud.coin(); break;
      case 'power': { const P = POWERS[e.kind]; audio.power(); view.pickups.take(e.o); view.punch(0.5); if (!shot) hud.say(`${P.name}. ${P.text}`, false, 1.7, 'power'); hud.msg.style.setProperty('--c', P.color); break; }
      case 'powerEnd': if (e.kind === 'shield' && !shot) hud.say('Shield gone', false, 1); break;
      case 'fire': audio.fire(); view.fired(e.shot); break;
      case 'dry': audio.deny(); if (!shot) hud.say('Pulse recharging. Slide to speed it up', false, 1.3); break;
      case 'lock': audio.lock(); break;
      case 'zap': audio.zap(Math.max(0.35, 1 - Math.hypot(e.x - race.player.x, e.z - race.player.z) / 170)); view.zapped(e); if (e.kind === 'cop') hud.say('Police car stunned', false, 1.4); break;
      case 'pass': if (!shot && race.player.place > 1) hud.say(`Passed ${e.car.name}`, false, 1.1); else if (!shot) hud.say(`Passed ${e.car.name}. You’re leading`, false, 1.5); break;
      case 'gate': {
        view.guide.gate(e.i, e.clean); if (e.n >= e.of) break; if (e.i < 3) audio.checkpoint(e.clean);
        const gap = e.delta == null ? '' : `${e.delta < 0 ? '−' : '+'}${Math.abs(e.delta).toFixed(2)} s`, run = e.streak >= 3 ? `${e.streak} clean in a row` : e.clean ? 'Clean' : ''; if (e.i < 3) hud.toast({ small: true, kick: 'Checkpoint reached', title: gap || formatTime(race.time, 1), pay: run, kind: 'gate' }); break; }
      case 'goal': { const g = e.goal; hud.toast({ kick: WORDS[g.kind].done, title: saying(g), pay: `+${g.cash} credits, +${g.xp} XP`.replace(/\+(\d+) credits, \+(\d+) XP/, (m) => (repeatGoal(g) ? 'Done again' : m)), kind: 'goal', sound: () => { audio.objective(); view.punch(0.6); } }); break; }
      case 'newGoal': hud.toast({ kick: 'New objective', title: saying(e.goal), kind: 'new', sound: () => audio.objective(false) }); break;
      case 'goalLost': hud.toast({ small: true, kick: 'Objective missed', title: saying(e.goal), kind: 'lost' }); break;
      case 'glass': { const near = 1 - Math.hypot(e.car.x - race.player.x, e.car.z - race.player.z) / 70; if (near <= 0) break; view.glass(e.car, e.pane, e.gone); audio.glass(near * (e.gone ? 1 : 0.45)); break; }
      case 'rock': audio.hit(12); view.bits(e.car, 4 + e.k * 4, Math.sign(e.car.lat - race.player.lat) * -1); view.kick(0.25); view.wallHit(e.car, 7); if (!shot) hud.say(e.k > 0.55 ? 'Nearly over. Hit it again' : 'It’s rocking. Hit it again', false, 1.3); break;
      case 'horn': { const d = Math.hypot(e.v.x - race.player.x, e.v.z - race.player.z), near = 1 - d / 90; if (near > 0) audio.horn(near, e.v.mass > 2); break; }
      case 'close': audio.whoosh(1, e.v.mass > 2); if (!shot && race.time - (view.lastClose ?? -9) > 2.5) { view.lastClose = race.time; hud.say('Close one! Boost +7%', false, 1); } break;
      case 'crash': audio.hit(e.force); if (e.force > 14) audio.glass(0.7); view.crash(e); buzz(e.force); break;
      case 'clatter': { const near = 1 - Math.hypot(e.v.x - race.player.x, e.v.z - race.player.z) / 90; if (near > 0) audio.hit(e.force * near); if (e.car) view.crash(e); break; }
      case 'launch': takeOff(e.car); break;
      case 'land': if (shot?.jump) { stopShot(); view.punch(0.6); } audio.land(e.force); view.land(e.car, e.force); buzz(e.force * 1.5); if (e.air > 0.8 && !lesson && !shot) hud.say(`${e.air.toFixed(1)} s in the air`, false, 1.2); break;
      case 'roadblock': { const way = e.fork ? (e.fork.side > 0 ? 'right' : 'left') : e.style === 'line' ? (e.side > 0 ? 'right' : 'left') : ''; hud.say(e.fork ? `Roadblock ahead. Take ${e.fork.name || `the road on the ${way}`}` : e.style === 'line' ? `Roadblock ahead. Gap on the ${way}` : e.style === 'vee' ? 'Roadblock ahead. Go round either side' : 'Roadblock ahead. Weave through', false, 3.4, `wall ${way}`); audio.roadblock(); break; }
      case 'radio': audio.radio(); if (!shot) hud.say({ box: 'They’re boxing you in. Brake or break out', cut: 'One is cutting round to meet you', ahead: 'Police waiting ahead' }[e.kind], false, 2); break;
      case 'ram': { audio.crash(e.k); view.rammed(e); buzz(e.force); const film = ramming(e); if (!film && !shot) hud.say(e.k > 0.6 ? 'Straight through' : 'Clipped the roadblock', false, 1.4); break; }
      case 'thud': { const near = 1 - Math.hypot(e.car.x - race.player.x, e.car.z - race.player.z) / 90; if (near > 0) { audio.hit(e.force * near); view.thud(e); } break; }
      case 'police': hud.say(race.need.place ? 'Police! Don’t let them stop you' : 'Here they come', false, 2.6); audio.deny(); break;
      case 'busted': stopShot(); audio.siren(0); hud.shout('Busted'); input.enabled = false; finishing = 2.6; audio.lose(); audio.playMusic(null); break;
      case 'flip': audio.hit(18); view.bits(e.car, 9); view.kick(0.5); buzz(12); hud.say(e.blast ? 'Police caught in the blast' : `${e.car.name} rolled over. Boost +25%`, false, 2.4); if (save.settings.slowmo && !calm.matches && screen === 'race' && !shot && race.time - lastShot > 8) { shot = { t: 0 }; lastShot = race.time; view.tipShot(e.car, e.dir); $('#hud').classList.add('cine'); } break;
      case 'finish': stopShot(); slowed = 0; if (race.results().won) { linger(0.9); if (!lesson && !setup.quick) hud.toast({ kick: 'Mission completed', title: setup.challenge?.title || levelAt(setup.level).title, pay: describeNeed(race.need, race.opts.police), kind: 'star' }); } audio.siren(0); hud.shout('Finish'); input.enabled = false; finishing = 2.8; race.results().won ? audio.win() : audio.lose(); audio.playMusic(null); break;
    }
  }
  E.length = 0;
}
const buzz = (f) => { if (input.isTouch && f > 5) try { navigator.vibrate?.(Math.min(60, f * 4)); } catch { /* not allowed */ } };

const repeatGoal = (g) => { const key = setup.level != null ? `s${setup.level}` : setup.challenge ? `c${setup.challenge.id}` : null; return !!(key && ((save.goals[key] || 0) >> race.run.goals.indexOf(g)) & 1); };

function endLesson() {
  learned();
  hud.hide(); audio.stopEngine(); audio.win();
  input.enabled = false; input.clear();
  screen = 'taught';
  ui.innerHTML = screens.taught();
  ui.querySelector('.btn.main')?.focus({ preventScroll: true });
}

// A win, or being caught, plays its scene before the results
function wrapUp() {
  const r = race.results(), s = setup, script = !LEVELS[s.level] || !cast ? null : r.busted ? scenes.caught : r.won ? scenes.after[s.level] : null;
  if (!script || busy) return finishRace();
  resultsShown = true; busy = true; transition(() => { audio.stopEngine(); audio.playMusic(MENU_MUSIC); rollScene(script, finishRace); }).then(() => { busy = false; });
}

function finishRace() {
  resultsShown = true;
  const r = race.results(), s = setup;
  let pay = 0, note, quote, finale = false, won = [];
  if (r.bestLap && !s.track.flip && (!save.best[s.track.id] || r.bestLap < save.best[s.track.id])) save.best[s.track.id] = r.bestLap;
  if (s.quick) {
    const owned = save.cars.includes(s.playerCar), base = [0, 300, 200, 140, 90, 60, 40][r.place];
    pay = owned && !r.busted ? Math.round((base * DIFFICULTY[save.quick.difficulty].pay * s.laps) / 2 / 10) * 10 : 0;
    note = r.busted ? 'caught, so no prize money' : owned ? 'prize money' : 'no prize money in a loan car';
  } else if (s.challenge) {
    const c = s.challenge, first = !save.done.includes(c.id); if (r.won) { pay = first ? c.reward : Math.round((c.reward * 0.35) / 10) * 10; note = first ? 'first win' : 'repeat win'; if (first) save.done.push(c.id); } else { pay = 40; note = 'for trying'; }
  } else {
    const L = levelAt(s.level), first = s.level === save.level;
    if (r.won) {
      pay = first ? L.reward : Math.round((L.reward * 0.35) / 10) * 10;
      note = first ? 'first win' : 'repeat win';
      quote = L.win; finale = s.level === LEVELS.length - 1;
      if (first) { save.level++; won = settlePhases(save); }
    } else { pay = Math.max(40, 140 - r.place * 20); note = 'for finishing'; if (r.busted) { pay = 40; note = 'for trying'; } }
  }
  if (r.smashed && !r.busted && !(s.quick && !save.cars.includes(s.playerCar))) pay += r.smashPay; else r.smashPay = 0; pay += r.busted ? (r.coinPay = 0) : r.coinPay;
  save.money += pay; race.settled = true; const gain = settle(save, race, s, r.won); if (r.won && s.challenge && gain) { const first = note === 'first win', x = first ? s.challenge.xp : Math.round(s.challenge.xp * 0.3); save.xp += x; gain.xp += x; gain.rank = rankOf(save.xp); }
  if (save.learned && --save.learned.races <= 0) save.learned = null;
  persist();
  if (pay || gain.cash) audio.coin(); if (gain.news.length) setTimeout(() => audio.milestone(), 700);
  hud.hide(); audio.stopEngine();
  screen = 'results'; audio.playMusic(r.won ? 'victory' : 'defeat');
  ui.innerHTML = screens.results({ r, pay, gain, challenge: s.challenge, level: s.level, note, quote, finale, phase: won.at(-1) });
  ui.querySelector('.btn.main')?.focus({ preventScroll: true });
}

// ---------- actions ----------
const ACTS = {
  go: (d) => go(d.to),
  back: () => go(BACK[screen] || 'menu'),
  level: (d) => show(save.hero ? 'brief' : 'who', { level: +d.i }),
  phase: (d) => show('story', { phase: +d.n }), 'phase-end': (d) => leaveRace(() => { show('phaseEnd', { phase: +d.n }); audio.milestone(); }),
  hero: (d) => { save.hero = d.id; persist(); show('brief', { level: data.level }); },
  'scene-next': () => cut?.next(),
  'scene-skip': () => sceneOver(),
  'start-story': () => startRace(storySetup(data.level), save.settings.scenes),
  challenge: (d) => show('challenge', { id: d.id }),
  'start-challenge': () => startRace(challengeSetup(data.id)),
  tune: (d) => { const id = data.view, t = (save.tune[id] ||= {}), step = STEPS_UP[t[d.k] || 0]; if (!step || !save.cars.includes(id) || save.money < step.price || rankOf(save.xp).level < step.level) return audio.deny(); save.money -= step.price; t[d.k] = (t[d.k] || 0) + 1; persist(); audio.unlockCar(); studio.drop = 0.35; refresh(); },
  'start-quick': () => startRace(quickSetup()),
  lesson: () => startRace(lessonSetup()),
  'skip-lesson': (d) => { learned(); go(d.to); },
  'next-level': () => { const n = setup.level + 1; leaveRace(() => show('brief', { level: n })); },
  ending: () => leaveRace(() => show('ending')),
  track: (d) => { save.quick.track = d.id; persist(); show('quick'); },
  'view-car': (d) => refresh({ view: d.id }),
  'pick-car': () => { save.quick.car = data.view; persist(); show('quick'); },
  'select-car': () => { save.car = save.quick.car = data.view; persist(); refresh(); },
  buy: () => {
    const c = carById(data.view);
    if (c.stars || c.phase || save.cars.includes(c.id) || save.money < c.price) return;
    save.money -= c.price; save.cars.push(c.id); save.car = save.quick.car = c.id; persist();
    audio.unlockCar(); studio.drop = 1; refresh();
  },
  deny: () => audio.deny(),
  set: (d) => {
    const q = screen === 'quick', target = q ? save.quick : d.k === 'hero' ? save : save.settings;
    target[d.k] = d.k === 'laps' ? +d.v : d.v === 'true' ? true : d.v === 'false' ? false : d.v;
    persist();
    if (d.k === 'tilt') useTilt();
    if (d.k === 'full') { if (d.v === 'true') goFullscreen(); else if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
    if ($('#overlay .sheet')) { overlay(screens.pause(!!lesson)); return $(`#overlay [data-k=${d.k}][data-v="${d.v}"]`)?.focus({ preventScroll: true }); }
    if (d.k === 'quality') { if (d.v === 'auto') { save.learned = null; persist(); autoLevel = guessed; } setLevel(); }
    if (d.k === 'muted') audio.setVolumes(save.settings);
    refresh();
  },
  camera: () => { const i = CAMERAS.findIndex(([k]) => k === save.settings.camera), [k, name] = CAMERAS[(i + 1) % CAMERAS.length]; save.settings.camera = k; persist(); view?.setCamera(k); hud.say(`${name} camera`); },
  again: () => refresh({ again: true }),
  'again-no': () => refresh({ again: false }),
  'again-yes': () => { save.level = 0; save.hero = null; persist(); show('story', {}); }, // cars, credits and lap times stay
  reset: () => refresh({ confirm: true }),
  'reset-no': () => refresh({}),
  'reset-yes': () => { resetProgress(); refresh({}); },
  pause: () => setPaused(true),
  resume: () => { goFullscreen(); setPaused(false); checkOrientation(); },
  restart: () => { closeOverlay(); audio.mute(false); startRace(setup.quick || setup.lesson || setup.challenge ? setup : storySetup(setup.level)); },
  quit: () => { if (lesson) learned(); audio.mute(false); go('menu'); },
  upright: () => { upright = true; checkOrientation(); },
  install: () => askInstall(),
  'app-on': (d) => refresh({ on: d.id }),
  reload: () => location.reload(),
};

function bindUI() {
  addEventListener('mousemove', (e) => { if (e.movementX || e.movementY) mouseMoved = performance.now(); }, { passive: true });
  // A real click with the pointer out of sight is an accident, such as a palm on the trackpad (keyboard "clicks" have detail 0)
  addEventListener('click', (e) => { if (mouseGone && e.detail) { e.preventDefault(); e.stopPropagation(); mouseMoved = performance.now(); } }, true);
  addEventListener('wheel', (e) => { if (mouseGone) e.preventDefault(); }, { passive: false }); // no zooming or swiping back a page mid-race
  // Boost still held down at the finish must not press the button that has just appeared
  addEventListener('keydown', (e) => { if (e.repeat && !input.enabled && ['Space', 'Enter'].includes(e.code)) e.preventDefault(); }, true);
  // Browsers leave full screen on Esc without telling the game which key it was: pause, as Esc does
  let resumed = 0; input.onResume = () => { resumed = performance.now(); };
  document.addEventListener('fullscreenchange', () => { resized = true; if (!document.fullscreenElement && !input.isTouch && screen === 'race' && !paused && performance.now() - resumed > 600) setPaused(true); });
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
    if (screen === 'scene') { if (e.code === 'Escape') sceneOver(); else if (['Space', 'Enter', 'ArrowRight'].includes(e.code) && !e.repeat) { e.preventDefault(); cut?.next(); } return; }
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
  built = level(); const q = QUALITY[built]; document.documentElement.classList.toggle('lite', !!q.lite); post?.dispose(); post = q.post ? new Post({ ...q }) : null; renderer.shadowMap.enabled = q.shadow > 0;
  studio = new Studio(renderer, q);
}
function setLevel() { scale = 1; capped = false; before = 0; const car = studio.spec; makeStudio(); studio.setCar(car); resize(); frameStudio(); }
let lastScene = null;
function draw(scene, camera, fx = {}) {
  if (!race) renderer.toneMappingExposure = 1;
  if (scene !== lastScene || fx.cut) { post?.cut(); lastScene = scene; }
  if (post) post.render(renderer, scene, camera, fx); else { renderer.setRenderTarget(null); renderer.render(scene, camera); }
}

// Auto quality: about every second and a half, look at how long frames take. If too long, first soften the
// picture, then draw less scenery, then use a lower level from the next race on (remembered for a few races).
// If nothing helps and frames are steady, the device is holding speed down itself (battery saver): put it back.
let before = 0, capped = false, trimmed = 0, guessed = 'medium';
function watchSpeed(ms) {
  if (save.settings.quality !== 'auto' || capped) return;
  slow += Math.min(ms, 250); frames++; // one long hiccup should not decide, but a device that is always slow must
  if (slow < 1500 || frames < 6) return;
  const avg = slow / frames, helped = !before || avg < before * 0.93; slow = frames = before = 0;
  if (avg <= 22) return;
  if (scale > 0.6 && helped) { before = avg; scale = avg > 45 ? 0.6 : Math.max(0.6, scale * 0.84); if (avg > 45) view.trim(trimmed = 1); return resize(); }
  if (trimmed < 2) { before = avg; return view.trim(++trimmed); }
  if (!helped && avg < 36) { capped = true; scale = 1; view.trim(0); return resize(); }
  capped = true; const i = ORDER.indexOf(autoLevel);
  if (avg > 27 && i > 0) { autoLevel = ORDER[i - 1]; scale = 1; save.learned = { level: autoLevel, races: 10 }; persist(); }
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame); hidePointer(now); padMenus(now);
  if (!race && built === 'low' && now - last < 30) return; // menus need no more than 30 pictures a second
  if (resized) resize();
  const ms = now - last; last = now;
  tick(Math.min(0.05, Math.max(0, ms / 1000)), ms);
}

function tick(dt, ms = 16, show = true) {
  if (cut && screen === 'scene') {
    cut.update(dt); if (cut.done) sceneOver(); if (show) draw(view.scene, view.camera, view.frameInfo());
  } else if (race && view && screen !== 'loading') {
    if (!paused) {
      dt = pace(dt); const film = shot && !shot.jump, controls = screen === 'taught' || film ? autopilot(race.player, race.track, film ? 0.9 : 0.5) : dbg?.bot ? autopilot(race.player, race.track, dbg.bot) : input.read(save.settings);
      const n = Math.ceil(dt / 0.0125);
      for (let i = 0; i < n; i++) { race.step(dt / n, controls); controls.fire = controls.swap = false; }
      milestones(dt); handleEvents();
      view.update(dt);
      const gears = box.update(race.player, dt); audio.engine(race.player, gears); audio.tunnel(view.world.indoors);
      if (lesson && screen === 'race') {
        if (lesson.update(dt, controls)) audio.coin();
        hud.teach(lesson, STEPS, { touch: input.isTouch, mouse: input.mouseOn, tilt: input.tiltOn, autoGas: input.isTouch && save.settings.autoGas, mph: save.settings.units === 'mph' });
        if (lesson.finished) endLesson();
      }
      if (race.police?.on && race.state === 'racing') audio.siren(Math.max(0.12, 1 - race.police.gap / 160));
      if (screen === 'race') { hud.steer(input); hud.update(race, gears, view.guide.now); watchSpeed(ms); }
      if (finishing > 0 && !resultsShown && (finishing -= dt) <= 0) wrapUp();
    }
    if (show) draw(view.scene, view.camera, view.frameInfo());
  } else if (screen !== 'loading') {
    studio.update(dt);
    draw(studio.scene, studio.camera);
  }
}

async function boot() {
  const touch = matchMedia('(pointer: coarse)').matches;
  autoLevel = guessed = probe(touch);
  if (save.learned?.races > 0 && ORDER.indexOf(save.learned.level) < ORDER.indexOf(guessed)) autoLevel = save.learned.level;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: guessed === 'low' && touch, powerPreference: 'high-performance' });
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
  makeStudio();
  audio.setVolumes(save.settings); audio.playMusic(MENU_MUSIC);
  bindUI(); resize(); show('menu');
  offline.onprogress = () => { if (screen !== 'menu') return; const el = ui.querySelector('.loading'); if (el) el.innerHTML = screens.updateText(); else refresh(); };
  offline.onchange = () => { if (screen === 'menu' || screen === 'settings') refresh(); };
  install.onchange = () => { if (screen === 'app') refresh(); };
  startOffline();
  if (import.meta.env.DEV) {
    dbg = window.__msr = { bot: 0, audio, tick, save, input, renderer, get studio() { return studio; }, get race() { return race; }, get view() { return view; }, get screen() { return screen; }, get scale() { return scale; }, get level() { return level(); }, get post() { return post; }, THREE, startRace, storySetup, quickSetup, lessonSetup, challengeSetup, hud, get data() { return data; }, show,  rollScene, scenes, get cut() { return cut; }, get lesson() { return lesson; } };
  }
  requestAnimationFrame(frame);
}
boot();
