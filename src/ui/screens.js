// Every menu screen as a function returning HTML. Behaviour lives in main.js via data-act.
import { save, storageOk } from '../core/save.js';
import { CARS, carById, carStats } from '../data/cars.js';
import { TRACKS, trackById } from '../data/tracks.js';
import { LEVELS, NIGHTS, PEOPLE, HEROES, DIFFICULTY, describeNeed } from '../data/story.js';
import { before } from '../data/scenes.js';
import { install, HOWTO, DEVICES, DOWNLOADS } from '../core/install.js';
import { offline } from '../core/offline.js';
import { formatTime } from '../game/race.js';
import { portrait, trackCard, ICON } from './art.js';

const money = (n) => `${ICON.coin}<b>${n.toLocaleString('en')}</b>`;
const wallet = () => `<div class="wallet" aria-label="${save.money} credits">${money(save.money)}</div>`;
const head = (title) => `<header class="bar"><button class="back" data-act="back" aria-label="Back">${ICON.back}</button><h1>${title}</h1>${wallet()}</header>`;
const seg = (name, opts, val) => `<div class="seg" role="group">${opts.map(([v, t]) => `<button data-act="set" data-k="${name}" data-v="${v}" aria-pressed="${String(v) === String(val)}">${t}</button>`).join('')}</div>`;

// Steering choice for the device in hand: shown in Settings and on the pause sheet
const isTouch = () => document.documentElement.classList.contains('touch');
const steering = (note) => { const s = save.settings, t = isTouch();
  return `<div class="row steering"><label>Steer with</label>${t ? seg('tilt', [[false, 'Thumb pad'], [true, 'Tilting']], s.tilt) : seg('mouse', [[false, 'Keyboard'], [true, 'Mouse']], s.mouse)}</div>
    ${note ? `<p class="hint" role="status">${note}</p>` : t && s.tilt ? '<p class="hint">Hold the phone sideways and turn it like a steering wheel.</p>' : !t && s.mouse ? '<p class="hint">Move the mouse left or right of the middle to steer. Left button for gas, right button to brake, wheel button or Space to boost.</p>' : ''}`; };

const fullRow = () => (document.fullscreenEnabled ? `<div class="row steering"><label>Fill the screen in races</label>${seg('full', [[false, 'Off'], [true, 'On']], save.settings.full)}</div>` : '');

export const menu = () => {
  const done = save.level >= LEVELS.length, next = LEVELS[save.level];
  return `<section class="menu">
    ${wallet()}
    ${offline.update ? '<button class="btn main fresh" data-act="reload">Update ready, tap to load</button>' : ''}
    <h1 class="logo"><span>Mini</span><span>Street</span><span>Racer</span></h1>
    <nav>
      <button class="big" data-act="go" data-to="story"><b>Story mode</b><small>${done ? 'Every race won' : `Race ${save.level + 1} of ${LEVELS.length}, ${next.title}`}</small></button>
      <button class="big" data-act="go" data-to="quick"><b>Quick play</b></button>
      <button class="big" data-act="go" data-to="garage"><b>Garage</b></button>
      <button class="big" data-act="go" data-to="settings"><b>Settings</b></button>
      <div class="extra"><button class="big" data-act="lesson"><b>How to play</b></button>${install.installed ? '' : '<button class="big" data-act="go" data-to="app"><b>Get the app</b></button>'}</div>
    </nav>
  </section>`;
};

// Going back to race 1: only the story starts over
const startOver = (ask) => (!save.level ? '' : `<li class="chapter over-again">${ask ? '<p>Go back to the first race and choose who you are again? You keep your cars and credits.</p><button class="btn main" data-act="again-yes">Start again</button><button class="btn" data-act="again-no">Keep my place</button>' : '<button class="btn" data-act="again">Start the story again</button>'}</li>`);

export const story = ({ again } = {}) => `<section class="page">${head('Story mode')}
  <ol class="night">${startOver(again)}${LEVELS.map((L, i) => {
    const t = trackById(L.track, L.flip), locked = i > save.level, done = i < save.level, first = L.night !== LEVELS[i - 1]?.night;
    return `${first ? `<li class="chapter"><h2>${NIGHTS[L.night]}</h2></li>` : ''}<li><button class="stop ${done ? 'done' : ''} ${i === save.level ? 'next' : ''}" data-act="level" data-i="${i}" ${locked ? 'disabled' : ''}>
      ${trackCard(t)}
      <span class="clock">${L.clock}</span>
      <span class="info"><b>${L.title}</b><span>${L.police ? '<i class="blue"></i>' : ''}${t.name}</span><span class="need">${locked ? `Clear race ${i} to unlock` : describeNeed(L.need, L.police)}</span></span>
      <span class="tag">${locked ? ICON.lock : done ? ICON.tick : money(L.reward)}</span>
    </button></li>`;
  }).join('')}</ol></section>`;

// Who's in this race's opening scene, and what winning takes
export const brief = ({ level }) => {
  const L = LEVELS[level], t = trackById(L.track, L.flip), cast = Object.keys(before[level].cast).filter((w) => w !== 'you').map((w) => PEOPLE[w]);
  return `<section class="page ahead">${head(L.title)}
    <div class="card">${trackCard(t)}<span class="clock">${L.clock}</span></div>
    <div class="plan"><p class="where">${NIGHTS[L.night]}<b>${t.name}</b></p><p class="goal">${describeNeed(L.need, L.police)}</p>
      <ul class="faces">${[PEOPLE[save.hero || HEROES[0]], ...cast].map((p) => `<li>${portrait(p, 96)}<b>${p.name}</b></li>`).join('')}</ul>
      <button class="btn main" data-act="start-story">${L.need.place ? 'Start race' : 'Start driving'}</button></div>
  </section>`;
};

// Asked once, before the first story race. Settings can change it.
export const who = () => `<section class="page">${head('Who are you?')}
  <div class="heroes">${HEROES.map((h, i) => `<button class="card" data-act="hero" data-id="${h}">${portrait(PEOPLE[h], 384)}<b>Play as ${i ? 'her' : 'him'}</b></button>`).join('')}</div></section>`;

// Story scene: the picture is the game itself, this is only the words and the way out
export const scene = () => `<section class="film" data-act="scene-next"><div class="caption" aria-live="polite"></div><button class="btn skip" data-act="scene-skip">Skip</button></section>`;
export const caption = (p, text, phone) => (!text ? '' : p ? `${phone ? portrait(p, 64) : ''}<p><b>${p.name}${phone ? ', on the radio' : ''}</b>${text}</p>` : `<p class="place">${text}</p>`);

export const quick = () => {
  const q = save.quick, t = trackById(q.track), c = carById(q.car), own = save.cars.includes(q.car);
  return `<section class="page quick">${head('Quick play')}
    <div class="setup">
      <button class="pick track" data-act="go" data-to="tracks">${trackCard(t)}<span class="info"><small>Track</small><b>${t.name}</b><span>Change track</span></span></button>
      <button class="pick" data-act="go" data-to="pick"><i class="chip" style="background:${c.color}"></i><span class="info"><small>Car</small><b>${c.name}</b><span>${own ? 'Change car' : 'On loan, so no prize money'}</span></span></button>
      <div class="row"><label>Rivals</label>${seg('difficulty', Object.entries(DIFFICULTY).map(([k, d]) => [k, d.name]), q.difficulty)}</div>
      <div class="row"><label>Police</label>${seg('police', [[false, 'Off'], [true, 'On']], q.police)}</div>
      <div class="row"><label>Laps</label>${seg('laps', [1, 2, 3, 5].map((n) => [n, n]), q.laps)}</div>
      <button class="btn main wide" data-act="start-quick">Start race</button>
    </div></section>`;
};

export const tracks = () => `<section class="page">${head('Choose a track')}
  <div class="tracks">${TRACKS.map((t) => `<button class="card ${t.id === save.quick.track ? 'on' : ''}" data-act="track" data-id="${t.id}">
    ${trackCard(t)}<span class="info"><b>${t.name}</b><span>${t.place}, ${t.time}</span><span>${save.best[t.id] ? `Best lap ${formatTime(save.best[t.id])}` : 'No lap time yet'}</span></span></button>`).join('')}</div></section>`;

// Shared by the garage (buy and select) and Quick Play's car picker.
export const garage = ({ view, picking }) => {
  const c = carById(view), own = save.cars.includes(c.id), sel = (picking ? save.quick.car : save.car) === c.id;
  let action;
  if (picking) action = `<button class="btn main" data-act="pick-car">${own ? 'Race this car' : 'Borrow this car'}</button>`;
  else if (own) action = `<button class="btn main" data-act="select-car" ${sel ? 'disabled' : ''}>${sel ? 'Selected' : 'Select car'}</button>`;
  else if (save.money >= c.price) action = `<button class="btn main" data-act="buy">Unlock for ${money(c.price)}</button>`;
  else action = `<button class="btn main" data-act="deny" aria-disabled="true">${money(c.price)}</button><p class="hint">Win ${(c.price - save.money).toLocaleString('en')} more to unlock.</p>`;
  return `<section class="page garage">${head(picking ? 'Choose a car' : 'Garage')}
    <div class="spec"><h2>${c.name}</h2><p class="kind">${c.kind}</p><p class="blurb">${c.blurb}</p>
      <dl>${carStats(c).map(([n, v]) => `<div><dt>${n}</dt><dd><i style="transform:scaleX(${v.toFixed(2)})"></i></dd></div>`).join('')}</dl>
      <div class="act">${action}</div></div>
    <div class="cars" role="group" aria-label="Cars">${CARS.map((k) => `<button data-act="view-car" data-id="${k.id}" aria-pressed="${k.id === c.id}"><i class="chip" style="background:${k.color}"></i><b>${k.name}</b>${save.cars.includes(k.id) ? '' : ICON.lock}</button>`).join('')}</div>
  </section>`;
};

export const loading = ({ track, tip }) => `<section class="loading">${trackCard(track)}<div><h1>${track.name}</h1><p>${tip}</p><div class="loadbar"><i></i></div></div></section>`;

export const app = ({ on = install.device }) => `<section class="page">${head('Get the app')}
  <div class="get"><p>Give the game its own icon and window. It opens without the browser bar and works with no internet.</p>
    ${install.done ? '<p class="good">Installed. Open it from its new icon.</p>' : install.prompt ? '<button class="btn main" data-act="install">Install now</button>' : ''}
    <div class="seg" role="group" aria-label="Your device">${Object.entries(DEVICES).map(([k, t]) => `<button data-act="app-on" data-id="${k}" aria-pressed="${k === on}">${t}</button>`).join('')}</div>
    ${on === 'computer' ? `<div class="ways">${DOWNLOADS.map(([n, url, need, steps]) => `<div><a class="btn main" href="${url}">Download for ${n}</a><p class="hint">${need}</p><ol>${steps.map((x) => `<li><span>${x}</span></li>`).join('')}</ol></div>`).join('')}</div><h2 class="or">Or install it from your browser</h2>` : ''}
    <div class="ways">${HOWTO[on].map(([b, steps]) => `<div><h2>${b}</h2><ol>${steps.map((x) => `<li><span>${x}</span></li>`).join('')}</ol></div>`).join('')}</div>
    <p class="hint">Open the app once while you’re online so it can save itself. On iPhone and in Safari, the app may keep its own progress, so install it before you start the story.</p>
  </div></section>`;

// Asked once, the first time someone heads for a race.
export const welcome = ({ to }) => `<section class="page">${head('New here?')}
  <div class="ask"><p>Take a short driving lesson first. You’ll learn to steer, brake, slide, boost and pass, by doing each one.</p>
    <button class="btn main" data-act="lesson">Start the lesson</button><button class="btn" data-act="skip-lesson" data-to="${to}">Skip, I can drive</button></div></section>`;

export const taught = () => `<section class="over"><div class="sheet"><h1>You’re ready</h1><p>Slide through corners to fill your boost, and save it for the straights. Easy rivals make room, so start there.</p>
  <button class="btn main wide" data-act="go" data-to="story">Start the story</button><button class="btn wide" data-act="go" data-to="quick">Quick play</button><button class="btn quiet wide" data-act="go" data-to="menu">Menu</button></div></section>`;

export const pause = (lesson, note) => `<section class="over"><div class="sheet"><h1>Paused</h1>
  <button class="btn main wide" data-act="resume">Resume</button><button class="btn wide" data-act="restart">Restart ${lesson ? 'lesson' : 'race'}</button><button class="btn wide" data-act="quit">${lesson ? 'Leave lesson' : 'Quit to menu'}</button>
  ${steering(note)}${isTouch() ? '' : fullRow()}
  <p class="keys">Arrows or WASD to drive, Down or S to brake, Space to boost, C to change camera, Esc or P to pause, R to get back on track</p></div></section>`;

export const rotate = () => `<section class="over rotate"><div>${ICON.phone}<h1>Turn your phone sideways</h1><p>Racing needs the wide view.</p><button class="btn quiet" data-act="upright">Play upright anyway</button></div></section>`;

const NTH = ['', '1st', '2nd', '3rd', '4th', '5th', '6th'];
export const results = ({ r, pay, level, note, quote, finale }) => {
  const st = level != null, person = quote && PEOPLE[quote[0]];
  return `<section class="results ${r.won ? 'won' : 'lost'}">
    <div class="verdict"><h1>${r.busted ? 'Busted' : r.chase ? (r.won ? 'Away' : 'Not yet') : NTH[r.place]}</h1><p class="sum">${st ? (r.won ? (finale ? 'The road is yours.' : r.chase ? 'They lost you.' : 'You’re through to the next race.') : r.busted ? 'The police boxed you in. Keep your speed up.' : 'Not enough to move on.') : r.busted ? 'No prize money tonight.' : r.place === 1 ? 'Clean win.' : 'Across the line.'}</p>
      ${st ? `<ul class="checks">${r.checks.map(([t, ok]) => `<li class="${ok ? 'ok' : 'no'}">${ok ? ICON.tick : ICON.cross}${t}</li>`).join('')}</ul>` : ''}
      <p class="pay">${money(pay)}<span>${note}</span></p>
      ${person && r.won ? `<div class="quote">${portrait(person, 52)}<p>${quote[1]}</p></div>` : ''}
    </div>
    <div class="board"><table><tbody>${r.rows.map((x, i) => `<tr class="${x.isPlayer ? 'me' : ''}"><td>${i + 1}</td><td><i class="chip" style="background:${x.paint}"></i>${x.name}</td><td class="c-car">${x.car}</td><td>${formatTime(x.time)}</td></tr>`).join('')}</tbody></table>
      <p class="laps">Best lap ${formatTime(r.bestLap)}${r.smashed ? `<span>Smashed ${r.smashed.toLocaleString('en')}${r.smashPay ? `, +${r.smashPay} credits` : ''}</span>` : ''}<span>Drift ${r.driftScore.toLocaleString('en')}</span></p>
      <div class="acts">
        ${st && r.won ? `<button class="btn main" data-act="${finale ? 'ending' : 'next-level'}">${finale ? 'See the ending' : 'Next race'}</button><button class="btn" data-act="restart">Race again</button>` : `<button class="btn main" data-act="restart">${st ? 'Try again' : 'Race again'}</button>`}
        <button class="btn" data-act="go" data-to="${st ? 'garage' : 'quick'}">${st ? 'Garage' : 'Change setup'}</button>
        <button class="btn" data-act="go" data-to="menu">Menu</button>
      </div></div></section>`;
};

export const ending = () => `<section class="brief ending"><div class="scene">06:21<span>Sunrise Causeway</span></div>
  <div class="talk us">${portrait(PEOPLE[save.hero || HEROES[0]], 120)}<div class="words"><h2>You<small>Everyone knows the name</small></h2><p>Three nights, twelve races, and one very long breakfast. Rourke’s parked up by the lighthouse with coffee and no siren. The road is open.</p></div></div>
  <footer><p class="goal">Story complete. Every race stays open to run again.</p><button class="btn main" data-act="go" data-to="menu">Back to menu</button></footer></section>`;

const GRAPHICS = {
  auto: 'Picks a level for this device, then sharpens or softens the picture to keep it smooth.',
  low: 'No shadows or reflections. For older phones and laptops.',
  medium: 'Shadows, glowing lights and glossy paint. For most phones and laptops.',
  high: 'Adds wet-road reflections, contact shading and motion blur. For a real graphics card.',
  ultra: 'Sharpest picture, longest view, finest reflections. For a strong graphics card.',
};
export const settings = ({ confirm, note }) => {
  const s = save.settings, slide = (k, label, min, max) => `<div class="row"><label for="s-${k}">${label}</label><input id="s-${k}" type="range" min="${min}" max="${max}" step="0.05" value="${s[k]}" data-range="${k}"></div>`;
  return `<section class="page settings">${head('Settings')}<div class="rows">
    ${slide('music', 'Music', 0, 1)}${slide('engine', 'Engine and tyres', 0, 1)}${slide('environment', 'Surroundings', 0, 1)}${slide('effects', 'Effects and buttons', 0, 1)}${slide('voices', 'Voices', 0, 1)}
    <div class="row"><label>All sound</label>${seg('muted', [[false, 'On'], [true, 'Muted']], s.muted)}</div>
    ${steering(note)}${fullRow()}
    ${slide('steer', 'Steering strength', 0.6, 1.4)}
    <div class="row"><label>Graphics</label>${seg('quality', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']], s.quality)}</div>
    <p class="hint level">${GRAPHICS[s.quality]}</p>
    <div class="row"><label>Camera</label>${seg('camera', [['chase', 'Chase'], ['close', 'Close'], ['bonnet', 'Bonnet']], s.camera)}</div>
    <div class="row"><label>Speed in</label>${seg('units', [['kmh', 'km/h'], ['mph', 'mph']], s.units)}</div>
    <div class="row"><label>Automatic gas on touch</label>${seg('autoGas', [[false, 'Off'], [true, 'On']], s.autoGas)}</div>
    <div class="row"><label>Camera shake</label>${seg('shake', [[false, 'Off'], [true, 'On']], s.shake)}</div>
    <div class="row"><label>Story scenes</label>${seg('scenes', [[false, 'Off'], [true, 'On']], s.scenes)}</div>
    <div class="row"><label>You are</label>${seg('hero', [['driverA', 'Him'], ['driverB', 'Her']], save.hero || HEROES[0])}</div>
    <div class="row"><label>Slow-motion crashes</label>${seg('slowmo', [[false, 'Off'], [true, 'On']], s.slowmo)}</div>
    <div class="row"><label>Saved progress</label>${confirm ? '<div class="seg"><button data-act="reset-yes" class="danger">Erase everything</button><button data-act="reset-no">Keep it</button></div>' : '<div class="seg"><button data-act="reset">Reset progress</button></div>'}</div>
    <div class="row"><label>Play without internet</label><span class="state">${offline.ready ? 'Ready on this device' : 'Not saved yet'}</span></div>
    ${storageOk ? '' : '<p class="hint">This browser is blocking storage, so progress will be lost when you close the tab.</p>'}
  </div></section>`;
};

export const fatal = (msg) => `<section class="over"><div class="sheet"><h1>The game can’t start</h1><p>${msg}</p><button class="btn main wide" data-act="reload">Reload</button></div></section>`;
