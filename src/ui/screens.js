// Every menu screen as a function returning HTML. Behaviour lives in main.js via data-act.
import { save, storageOk } from '../core/save.js';
import { CARS, carById, carStats } from '../data/cars.js';
import { TRACKS, trackById } from '../data/tracks.js';
import { LEVELS, levelAt, goalsAt, NIGHTS, PEOPLE, HEROES, DIFFICULTY, describeNeed } from '../data/story.js';
import { before } from '../data/scenes.js';
import { PHASE_SIZE, phaseOf, phaseAt } from '../data/phases.js';
import { WORDS, CHALLENGES, BADGES, UPGRADES, STEPS_UP, rankOf, tuned } from '../data/goals.js';
import { starsOf, phaseScore } from '../game/career.js';
import { install, HOWTO, DEVICES, DOWNLOADS } from '../core/install.js';
import { offline } from '../core/offline.js';
import { formatTime } from '../game/race.js';
import { portrait, trackCard, ICON } from './art.js';

const money = (n) => `${ICON.coin}<b>${n.toLocaleString('en')}</b>`;
const wallet = () => `<div class="wallet" aria-label="${save.money} credits">${money(save.money)}</div>`;
const head = (title) => `<header class="bar"><button class="back" data-act="back" aria-label="Back">${ICON.back}</button><h1>${title}</h1>${wallet()}</header>`;
const seg = (name, opts, val) => `<div class="seg" role="group">${opts.map(([v, t]) => `<button data-act="set" data-k="${name}" data-v="${v}" aria-pressed="${String(v) === String(val)}">${t}</button>`).join('')}</div>`;

// ---- objectives, stars and driver level ----
const mph = () => save.settings.units === 'mph', saying = (g) => WORDS[g.kind].say(g.n, mph());
const pips = (n, of = 3) => `<span class="pips" aria-label="${n} of ${of}">${Array.from({ length: of }, (_, i) => `<i class="${i < n ? 'on' : ''}">${ICON.star}</i>`).join('')}</span>`;
const bits = (mask) => [0, 1, 2].filter((i) => (mask >> i) & 1).length;
const goalList = (goals, mask = 0) => `<ul class="extras"><li class="head">Objectives</li>${goals.map((g, i) => { const old = (mask >> i) & 1; return `<li class="${old ? 'ok' : ''}"><i>${old ? ICON.tick : ''}</i><span>${saying(g)}</span><b>${old ? 'Done' : `+${g.cash}`}</b></li>`; }).join('')}</ul>`;
const rankBar = (r = rankOf(save.xp)) => `<div class="rank"><b>${r.level}</b><div><span>${r.name}</span><i><u style="transform:scaleX(${r.share.toFixed(3)})"></u></i><small>${r.to ? `${(r.to - save.xp).toLocaleString('en')} XP to the next level` : 'Top level'}</small></div></div>`;

// Steering choice for the device in hand: shown in Settings and on the pause sheet
const isTouch = () => document.documentElement.classList.contains('touch');
const steering = (note) => { const s = save.settings, t = isTouch();
  return `<div class="row steering"><label>Steer with</label>${t ? seg('tilt', [[false, 'Thumb pad'], [true, 'Tilting']], s.tilt) : seg('mouse', [[false, 'Keyboard'], [true, 'Mouse']], s.mouse)}</div>
    ${note ? `<p class="hint" role="status">${note}</p>` : t && s.tilt ? '<p class="hint">Hold the phone sideways and turn it like a steering wheel.</p>' : !t && s.mouse ? '<p class="hint">Move the mouse left or right of the middle to steer. Left button for gas, right button to brake, wheel button or Space to boost.</p>' : ''}`; };

const fullRow = () => (document.fullscreenEnabled ? `<div class="row steering"><label>Fill the screen in races</label>${seg('full', [[false, 'Off'], [true, 'On']], save.settings.full)}</div>` : '');

// The desktop app fetching a new version.
export const updateText = () => { const { done, total, stuck } = offline.progress, mb = (n) => (n / 1e6).toFixed(1); return `<i style="width:${Math.round(100 * done / total)}%"></i><b>${stuck ? 'Update paused, waiting for the internet' : `Downloading update, ${Math.floor(100 * done / total)}%`}</b><small>${mb(done)} of ${mb(total)} MB. You can play or quit: it carries on where it stopped.</small>`; };

export const menu = () => {
  const next = levelAt(save.level), n = phaseOf(save.level);
  return `<section class="menu">
    ${wallet()}
    ${offline.update ? '<button class="btn main fresh" data-act="reload">Update ready, tap to load</button>' : offline.progress ? `<div class="fresh loading" role="status">${updateText()}</div>` : ''}
    <h1 class="logo"><span>Mini</span><span>Street</span><span>Racer</span></h1>
    <nav>
      <button class="big" data-act="go" data-to="story"><b>Story mode</b><small>Phase ${n + 1}, level ${save.level + 1}. ${next.title}</small></button>
      <button class="big" data-act="go" data-to="quick"><b>Quick play</b></button>
      <button class="big" data-act="go" data-to="challenges"><b>Challenges</b></button>
      <button class="big" data-act="go" data-to="garage"><b>Garage</b></button>
      <button class="big" data-act="go" data-to="settings"><b>Settings</b></button>
      <div class="extra"><button class="big" data-act="go" data-to="career"><b>Level ${rankOf(save.xp).level}</b></button><button class="big" data-act="lesson"><b>How to play</b></button>${install.installed ? '' : '<button class="big" data-act="go" data-to="app"><b>Get the app</b></button>'}</div>
    </nav>
  </section>`;
};

// Going back to race 1: only the story starts over
const startOver = (ask) => (!save.level ? '' : `<li class="chapter over-again">${ask ? '<p>Go back to the first race and choose who you are again? You keep your cars and credits.</p><button class="btn main" data-act="again-yes">Start again</button><button class="btn" data-act="again-no">Keep my place</button>' : '<button class="btn" data-act="again">Start the story again</button>'}</li>`);

// One phase of ten levels at a time, with tabs for the ones you have reached and a look at the next
export const story = ({ again, phase = phaseOf(save.level) } = {}) => { const here = phaseOf(save.level), P = phaseAt(phase), S = phaseScore(save, phase), list = Array.from({ length: PHASE_SIZE }, (_, k) => phase * PHASE_SIZE + k);
  return `<section class="page" style="--tint:${P.tint}">${head('Story mode')}
  <nav class="phases" aria-label="Phases">${Array.from({ length: here + 2 }, (_, n) => n).slice(Math.max(0, Math.min(here, phase) - 4)).map((n) => `<button data-act="phase" data-n="${n}" aria-pressed="${n === phase}" style="--tint:${phaseAt(n).tint}"><small>Phase ${n + 1}</small><b>${phaseAt(n).name}</b>${n > here ? ICON.lock : n < here ? ICON.tick : ''}</button>`).join('')}</nav>
  <ol class="night">${phase ? '' : startOver(again)}<li class="chapter about"><p>${P.text}</p><p class="score"><b>${S.won} of ${S.of}</b> won <b>${S.stars} of ${S.ofStars}</b> objectives</p></li>${list.map((i) => {
    const L = levelAt(i), t = trackById(L.track, L.flip, L.air), locked = i > save.level, done = i < save.level, chapter = NIGHTS[L.night], first = i % PHASE_SIZE ? chapter !== NIGHTS[levelAt(i - 1).night] : chapter;
    return `${first ? `<li class="chapter"><h2>${chapter || P.name}</h2></li>` : ''}<li><button class="stop ${done ? 'done' : ''} ${i === save.level ? 'next' : ''}" data-act="level" data-i="${i}" ${locked ? 'disabled' : ''}>
      ${trackCard(t)}
      <span class="clock">${L.clock}</span>
      <span class="info"><b>${L.title}</b><span>${L.police ? '<i class="blue"></i>' : ''}${t.name}</span><span class="need">${locked ? `Clear race ${i} to unlock` : describeNeed(L.need, L.police)}</span>${locked ? '' : pips(bits(save.goals[`s${i}`] || 0))}</span>
      <span class="tag">${locked ? ICON.lock : done ? ICON.tick : money(L.reward)}</span>
    </button></li>`;
  }).join('')}</ol></section>`; };

const AIRS = { rain: 'Wet road, longer braking', storm: 'Storm. Little grip and less to see', mist: 'Thick mist', dust: 'Blowing dust', dusk: 'Getting dark', night: 'After dark' };

// Who's in this race's opening scene, and what winning takes
export const brief = ({ level }) => {
  const L = levelAt(level), t = trackById(L.track, L.flip, L.air), cast = L.say ? [] : Object.keys(before[level].cast).filter((w) => w !== 'you').map((w) => PEOPLE[w]), who = L.say && PEOPLE[L.say[0]];
  return `<section class="page ahead">${head(L.title)}
    <div class="card">${trackCard(t)}<span class="clock">${L.clock}</span></div>
    <div class="plan"><p class="where">${NIGHTS[L.night] || `Phase ${L.phase + 1}, level ${level + 1}`}<b>${t.name}</b></p><p class="goal">${describeNeed(L.need, L.police)}</p>${AIRS[L.air] || L.police?.blocks ? `<p class="hint">${[AIRS[L.air], L.police?.blocks && 'Expect roadblocks. Watch for a way round'].filter(Boolean).join('. ')}.</p>` : ''}
      ${goalList(goalsAt(level), save.goals[`s${level}`])}
      ${who ? `<div class="quote">${portrait(who, 52)}<p><b>${who.name}.</b> ${L.say[1]}</p></div>` : `<ul class="faces">${[PEOPLE[save.hero || HEROES[0]], ...cast].map((p) => `<li>${portrait(p, 96)}<b>${p.name}</b></li>`).join('')}</ul>`}
      <button class="btn main" data-act="start-story">${L.need.place ? 'Start race' : 'Start driving'}</button></div>
  </section>`;
};

// One-off jobs, opened by driver level
export const challenges = () => { const lv = rankOf(save.xp).level; return `<section class="page">${head('Challenges')}
  <ol class="night jobs">${CHALLENGES.map((c) => { const t = trackById(c.track, c.flip), locked = c.level > lv, done = save.done.includes(c.id);
    return `<li><button class="stop ${done ? 'done' : ''}" data-act="challenge" data-id="${c.id}" ${locked ? 'disabled' : ''}>${trackCard(t)}<span class="info"><b>${c.title}</b><span>${c.police ? '<i class="blue"></i>' : ''}${t.name}</span><span class="need">${locked ? `Opens at driver level ${c.level}` : describeNeed(c.need, c.police)}</span>${locked ? '' : pips(bits(save.goals[`c${c.id}`] || 0))}</span><span class="tag">${locked ? ICON.lock : done ? ICON.tick : money(c.reward)}</span></button></li>`; }).join('')}</ol></section>`; };
export const challenge = ({ id }) => { const c = CHALLENGES.find((x) => x.id === id), t = trackById(c.track, c.flip), p = PEOPLE[c.who], own = CARS.find((k) => k.id === save.car);
  return `<section class="page ahead">${head(c.title)}<div class="card">${trackCard(t)}</div>
    <div class="plan"><p class="where">Challenge<b>${t.name}</b></p><p class="goal">${describeNeed(c.need, c.police)}</p>${goalList(c.goals, save.goals[`c${id}`])}
      <div class="quote">${portrait(p, 52)}<p>${c.text}</p></div><p class="hint">${c.laps} ${c.laps > 1 ? 'laps' : 'lap'} in your ${own.name}. ${save.done.includes(id) ? 'Already won, so it pays a third.' : `Pays ${c.reward.toLocaleString('en')} credits.`}</p><button class="btn main" data-act="start-challenge">Start</button></div></section>`; };

// Driver level and badges
export const career = () => { const s = starsOf(save), next = CARS.filter((c) => c.stars && !save.cars.includes(c.id)).sort((a, b) => a.stars - b.stars)[0], full = BADGES.length * 3;
  return `<section class="page">${head('Your career')}<div class="get career"><div class="top">${rankBar()}<p><b>${s} of ${full} stars</b>${next ? `${next.name} is yours at ${next.stars}` : 'Both prize cars won'}</p></div>
    <ul class="badges">${BADGES.map((b) => { const have = save.badges[b.id] || 0, at = b.at[Math.min(2, have)], v = save.career[b.id] || 0; return `<li class="${have ? 'on' : ''}">${pips(have)}<b>${b.name}</b><span>${b.text(at, mph())}</span><i><u style="transform:scaleX(${Math.min(1, v / at).toFixed(3)})"></u></i></li>`; }).join('')}</ul></div></section>`; };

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
      <div class="row"><label>Traffic</label>${seg('traffic', [['none', 'None'], ['light', 'Light'], ['steady', 'Busy'], ['rush', 'Rush hour']], q.traffic)}</div>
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
  let action; const t = save.tune[c.id] || {}, lv = rankOf(save.xp).level;
  if (picking) action = `<button class="btn main" data-act="pick-car">${own ? 'Race this car' : 'Borrow this car'}</button>`;
  else if (own) action = `<button class="btn main" data-act="select-car" ${sel ? 'disabled' : ''}>${sel ? 'Selected' : 'Select car'}</button>`;
  else if (c.stars) action = `<button class="btn main" data-act="go" data-to="career">${ICON.star}See your stars</button><p class="hint">A prize car. Win ${c.stars - starsOf(save)} more badge stars and it’s yours.</p>`;
  else if (c.phase) action = `<button class="btn main" data-act="go" data-to="story">Go to the story</button><p class="hint">Finish phase ${c.phase}, ${phaseAt(c.phase - 1).name}, and it’s yours.</p>`;
  else if (save.money >= c.price) action = `<button class="btn main" data-act="buy">Unlock for ${money(c.price)}</button>`;
  else action = `<button class="btn main" data-act="deny" aria-disabled="true">${money(c.price)}</button><p class="hint">Win ${(c.price - save.money).toLocaleString('en')} more to unlock.</p>`;
  return `<section class="page garage">${head(picking ? 'Choose a car' : 'Garage')}
    <div class="spec"><h2>${c.name}</h2><p class="kind">${c.kind}</p><p class="blurb">${c.blurb}</p>
      <dl>${carStats(tuned(c, save.tune[c.id])).map(([n, v]) => `<div><dt>${n}</dt><dd><i style="transform:scaleX(${v.toFixed(2)})"></i></dd></div>`).join('')}</dl>
      ${own && !picking ? `<div class="tune" role="group" aria-label="Upgrades">${Object.entries(UPGRADES).map(([k, u]) => { const n = t[k] || 0, s = STEPS_UP[n], low = s && lv < s.level, can = s && !low && save.money >= s.price; return `<button data-act="${can ? 'tune' : 'deny'}" data-k="${k}" title="${u.text}" ${can ? '' : 'aria-disabled="true"'}><b>${u.name}</b><span class="steps">${[0, 1, 2].map((i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span><small>${!s ? 'Full' : low ? `Level ${s.level}` : money(s.price)}</small></button>`; }).join('')}</div>` : ''}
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
  <p class="keys">Arrows or WASD to drive, Down or S to brake, Space to boost, F to fire the pulse, Q for the next target, C to change camera, Esc or P to pause, R to get back on track. A gamepad works too.</p></div></section>`;

export const rotate = () => `<section class="over rotate"><div>${ICON.phone}<h1>Turn your phone sideways</h1><p>Racing needs the wide view.</p><button class="btn quiet" data-act="upright">Play upright anyway</button></div></section>`;

const NTH = ['', '1st', '2nd', '3rd', '4th', '5th', '6th'];
export const results = ({ r, pay, gain, challenge, level, note, quote, finale, phase }) => {
  const st = level != null, job = !!challenge, person = quote && PEOPLE[quote[0]];
  return `<section class="results ${r.won ? 'won' : 'lost'}">
    <div class="verdict"><h1>${r.busted ? 'Busted' : r.solo || (job && !r.chase) ? (r.won ? 'Done' : 'Not yet') : r.chase ? (r.won ? 'Away' : 'Not yet') : NTH[r.place]}</h1><p class="sum">${st ? (r.won ? (finale ? 'The road is yours.' : r.chase ? 'They lost you.' : 'You’re through to the next race.') : r.busted ? 'The police boxed you in. Keep your speed up.' : 'Not enough to move on.') : job ? (r.won ? 'Challenge won.' : r.busted ? 'The police boxed you in.' : 'So close. Go again.') : r.busted ? 'No prize money tonight.' : r.place === 1 ? 'Clean win.' : 'Across the line.'}</p>
      ${st || job ? `<ul class="checks">${r.checks.map(([t, ok]) => `<li class="${ok ? 'ok' : 'no'}">${ok ? ICON.tick : ICON.cross}${t}</li>`).join('')}</ul>` : ''}
      <p class="pay">${money(pay)}<span>${note}</span></p>
      ${gain ? `${rankBar(gain.rank)}${gain.news.map((n) => `<p class="news">${ICON.star}<span>${n.type === 'badge' ? `<b>${n.name}</b> ${['', 'One star', 'Two stars', 'Three stars'][n.star]}, +${n.cash} credits` : n.type === 'car' ? `<b>${n.name}</b> is waiting in your garage` : `<b>Driver level ${n.level}</b> ${n.name}`}</span></p>`).join('')}` : ''}
      ${person && r.won ? `<div class="quote">${portrait(person, 52)}<p>${quote[1]}</p></div>` : ''}
    </div>
    <div class="board">${gain?.goals.length ? `<ul class="extras">${gain.goals.map((g) => `<li class="${g.done ? 'ok' : 'no'}"><i>${g.done ? ICON.tick : ICON.cross}</i><span>${saying(g)}</span><b>${g.done ? `+${g.paid}` : ''}</b></li>`).join('')}</ul>` : ''}<table><tbody>${r.rows.map((x, i) => `<tr class="${x.isPlayer ? 'me' : ''}"><td>${i + 1}</td><td><i class="chip" style="background:${x.paint}"></i>${x.name}</td><td class="c-car">${x.car}</td><td>${formatTime(x.time)}</td></tr>`).join('')}</tbody></table>
      <p class="laps">Best lap ${formatTime(r.bestLap)}${r.smashed ? `<span>Smashed ${r.smashed.toLocaleString('en')}${r.smashPay ? `, +${r.smashPay} credits` : ''}</span>` : ''}${r.coins ? `<span>${r.coins} coins, +${r.coinPay} credits</span>` : ''}<span>Drift ${r.driftScore.toLocaleString('en')}</span></p>
      <div class="acts">
        ${st && r.won ? `<button class="btn main" data-act="${finale ? 'ending' : phase != null ? 'phase-end' : 'next-level'}" data-n="${phase ?? ''}">${finale ? 'See the ending' : phase != null ? `Phase ${phase + 1} complete` : 'Next race'}</button><button class="btn" data-act="restart">Race again</button>` : `<button class="btn main" data-act="restart">${st || (job && !r.won) ? 'Try again' : 'Race again'}</button>`}
        <button class="btn" data-act="go" data-to="${st ? 'garage' : job ? 'challenges' : 'quick'}">${st ? 'Garage' : job ? 'Challenges' : 'Change setup'}</button>
        <button class="btn" data-act="go" data-to="menu">Menu</button>
      </div></div></section>`;
};

export const ending = () => `<section class="brief ending"><div class="scene">06:21<span>Sunrise Causeway</span></div>
  <div class="talk us">${portrait(PEOPLE[save.hero || HEROES[0]], 120)}<div class="words"><h2>You<small>Everyone knows the name</small></h2><p>Three nights, twelve races, and one very long breakfast. Rourke’s parked up by the lighthouse with coffee and no siren. Marlo’s phone won’t stop. Somebody has started a league.</p></div></div>
  <footer><p class="goal">The first story is done. The road isn’t.</p><button class="btn main" data-act="go" data-to="story">Keep driving</button><button class="btn" data-act="go" data-to="menu">Menu</button></footer></section>`;

// The end of ten levels: what you did, what you get, and who is next
export const phaseEnd = ({ phase }) => { const P = phaseAt(phase), N = phaseAt(phase + 1), S = phaseScore(save, phase), car = P.prize.car && carById(P.prize.car), who = PEOPLE[N.rival], first = levelAt((phase + 1) * PHASE_SIZE), feats = [
    ['Every race won', true], ['Half the objectives', S.stars * 2 >= S.ofStars], ['Every objective', S.stars === S.ofStars], ['Two badge stars for every phase', starsOf(save) >= 2 * (phase + 1)]];
  return `<section class="page phase-end" style="--tint:${P.tint}"><div class="done"><p class="where">Phase ${phase + 1} complete</p><h1>${P.name}</h1><p class="score"><b>${S.stars} of ${S.ofStars}</b> objectives done</p>
      <ul class="extras">${feats.map(([t, ok]) => `<li class="${ok ? 'ok' : ''}"><i>${ok ? ICON.tick : ''}</i><span>${t}</span></li>`).join('')}</ul>
      <p class="pay">${money(P.prize.money)}<span>and ${P.prize.xp.toLocaleString('en')} XP</span></p>${car ? `<p class="news">${ICON.star}<span><b>${car.name}</b> is waiting in your garage</span></p>` : ''}${rankBar()}</div>
    <div class="ahead-of-you" style="--tint:${N.tint}">${trackCard(trackById(first.track, first.flip, first.air))}<div><p class="where">Next, phase ${phase + 2}</p><h2>${N.name}</h2><p>${N.tease || N.text}</p><div class="quote">${portrait(who, 64)}<p><b>${who.name}.</b> ${who.role}</p></div>
      <div class="acts"><button class="btn main" data-act="level" data-i="${save.level}">Start phase ${phase + 2}</button><button class="btn" data-act="go" data-to="garage">Garage</button><button class="btn" data-act="go" data-to="menu">Menu</button></div></div></div></section>`; };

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
    <div class="row"><label>Camera</label>${seg('camera', [['chase', 'Chase'], ['close', 'Close'], ['cockpit', 'Cockpit'], ['bonnet', 'Bonnet']], s.camera)}</div>
    <div class="row"><label>Speed in</label>${seg('units', [['kmh', 'km/h'], ['mph', 'mph']], s.units)}</div>
    <div class="row"><label>Automatic gas on touch</label>${seg('autoGas', [[false, 'Off'], [true, 'On']], s.autoGas)}</div>
    <div class="row"><label>Camera shake</label>${seg('shake', [[false, 'Off'], [true, 'On']], s.shake)}</div>
    <div class="row"><label>Story scenes</label>${seg('scenes', [[false, 'Off'], [true, 'On']], s.scenes)}</div>
    <div class="row"><label>You are</label>${seg('hero', [['driverA', 'Him'], ['driverB', 'Her']], save.hero || HEROES[0])}</div>
    <div class="row"><label>Slow-motion crashes and jumps</label>${seg('slowmo', [[false, 'Off'], [true, 'On']], s.slowmo)}</div>
    <div class="row"><label>Saved progress</label>${confirm ? '<div class="seg"><button data-act="reset-yes" class="danger">Erase everything</button><button data-act="reset-no">Keep it</button></div>' : '<div class="seg"><button data-act="reset">Reset progress</button></div>'}</div>
    <div class="row"><label>Play without internet</label><span class="state">${offline.ready ? 'Ready on this device' : 'Not saved yet'}</span></div>
    ${storageOk ? '' : '<p class="hint">This browser is blocking storage, so progress will be lost when you close the tab.</p>'}
  </div></section>`;
};

export const fatal = (msg) => `<section class="over"><div class="sheet"><h1>The game can’t start</h1><p>${msg}</p><button class="btn main wide" data-act="reload">Reload</button></div></section>`;
