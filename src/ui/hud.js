// In-race overlay. Only touches the DOM when a value actually changes.
import { formatTime } from '../game/race.js';
import { trackMap, ICON, TURN } from './art.js';
import { POWERS } from '../data/powers.js';
import { WORDS } from '../data/goals.js';
import { GATES } from '../game/run.js';
import { KINDS, damage } from '../game/smash.js';
import { PULSE } from '../game/pulse.js';

const ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
const ARC = 2 * Math.PI * 52 * (240 / 360), RED = 7000, MAX = 8000; // rev dial: 240 degrees, 0 to 8,000
const at = (rpm, r) => { const a = ((150 + (rpm / MAX) * 240) * Math.PI) / 180; return [60 + Math.cos(a) * r, 60 + Math.sin(a) * r].map((n) => n.toFixed(1)); };
const DIAL = Array.from({ length: 17 }, (_, i) => { const v = i * 500, big = i % 2 === 0, [a, b] = at(v, big ? 42 : 44.5), [c, d] = at(v, 47.5), [x, y] = at(v, 36.5); return `<path d="M${a} ${b}L${c} ${d}" class="${v >= RED ? 'tk red' : 'tk'}${big ? ' lg' : ''}"/>${big ? `<text x="${x}" y="${y}">${i / 2}</text>` : ''}`; }).join('');

const num = (n) => Math.round(n).toLocaleString('en');
// What the race itself asks for, and how far along that is: [so far, words]
const NEED = {
  drift: (r, n) => [r.player.driftScore, `Drift ${num(r.player.driftScore)} / ${num(n)}`], tips: (r, n) => [r.police.tips, `Tipped ${Math.min(n, r.police.tips)} of ${n}`], smash: (r, n) => [r.player.smashed || 0, `Smashed ${num(r.player.smashed || 0)} / ${num(n)}`], hits: (r, n) => [r.run.hits, `Hit ${Math.min(n, r.run.hits)} of ${n}`], air: (r, n) => [r.player.longest || 0, `Longest jump ${(r.player.longest || 0).toFixed(1)} / ${n.toFixed(1)} s`], speed: (r, n, kmh) => [r.run.top, `Fastest ${kmh(r.run.top)} / ${kmh(n)}`],
};
const CAR = '<svg class="h-car" viewBox="0 0 40 72" aria-hidden="true">' + ['M20 4C13 4 8 6 7 12L6 34H20Z', 'M20 4C27 4 32 6 33 12L34 34H20Z', 'M20 36H6L7 62C8 67 13 68 20 68Z', 'M20 36H34L33 62C32 67 27 68 20 68Z'].map((d) => `<path d="${d}"/>`).join('') + '<path class="cab" d="M11 25h18l-2 24H13z"/></svg>';

export class Hud {
  constructor(root, input) {
    this.root = root;
    root.innerHTML = `
      <div class="h-pos"><b data-k="place"></b><span data-k="of"></span><span class="h-lap"><span data-k="lap"></span><i class="h-gates" aria-hidden="true">${'<i></i>'.repeat(GATES)}</i><span class="h-coins">${ICON.coin}<b data-k="coins"></b></span></span></div>
      <div class="h-powers"></div>
      <div class="h-dmg" role="img" aria-label="Car damage">${CAR}<b data-k="dmg"></b></div>
      <ul class="h-goals" aria-label="Objectives"></ul>
      <div class="h-nav"><i></i><span><b data-k="turn"></b><em data-k="dist"></em></span></div>
      <div class="h-toast" aria-live="polite"><small></small><b></b><span></span></div>
      <div class="h-time"><b data-k="time"></b><span data-k="goal"></span></div>
      <div class="h-side"><button class="h-pause" data-key="Esc" data-act="pause" aria-label="Pause">${ICON.pause}</button>
        <button class="h-pause" data-key="C" data-act="camera" aria-label="Change camera">${ICON.camera}</button><svg class="h-map" viewBox="-60 -60 120 120" aria-hidden="true"><path class="m-road"/><g class="m-shut"></g><g class="m-dots"></g></svg></div>
      <div class="h-speed"><svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="52" class="arc-bg" stroke-dasharray="${ARC} 999" transform="rotate(150 60 60)"/>
          <circle cx="60" cy="60" r="52" class="arc-red" stroke-dasharray="${ARC / 8} 999" transform="rotate(${150 + 210} 60 60)"/>
          <circle cx="60" cy="60" r="52" class="arc" transform="rotate(150 60 60)"/>${DIAL}</svg>
        <i class="gear" data-k="gear" aria-label="Gear"></i><b data-k="speed"></b><span data-k="unit"></span></div>
      <div class="h-boost"><i></i><span>Boost</span></div>
      <button class="h-pulse" aria-label="Next target" tabindex="-1"><span data-k="aim"></span><i>${'<i><u></u></i>'.repeat(PULSE.shots)}</i><kbd>F</kbd></button>
      <div class="h-chase" hidden><span data-k="cops"></span><i><b></b></i><em>Busted</em></div>
      <div class="h-drift" data-k="drift"></div>
      <div class="h-msg" aria-live="polite"></div>
      <div class="h-big"></div>
      <div class="h-teach" aria-live="polite"><p></p><ol aria-hidden="true"></ol></div>
      <svg class="h-wheel" viewBox="-50 -50 100 100" aria-hidden="true"><g><circle r="42"/><path d="M-42 -3H-13M42 -3H13M0 13V42"/><circle r="13" class="hub"/><path d="M-7 -42H7" class="top"/></g></svg>
      <div class="controls">
        <div class="pad" role="group" aria-label="Steering"><span>${ICON.left}</span><i class="knob"></i><span>${ICON.right}</span></div>
        <div class="pedals">
          <button class="pedal fire">Pulse</button>
          <button class="pedal boost" data-p="boost">Boost</button>
          <button class="pedal brake" data-p="brake">Brake</button>
          <button class="pedal gas" data-p="gas">Gas</button>
        </div>
      </div>`;
    this.el = {}; this.last = {};
    root.querySelectorAll('[data-k]').forEach((n) => { this.el[n.dataset.k] = n; });
    this.arc = root.querySelector('.arc'); this.dial = root.querySelector('.h-speed'); this.boost = root.querySelector('.h-boost'); this.fill = this.boost.querySelector('i');
    this.msg = root.querySelector('.h-msg'); this.big = root.querySelector('.h-big');
    this.shut = root.querySelector('.m-shut'); this.dots = root.querySelector('.m-dots'); this.path = root.querySelector('.m-road');
    this.wheel = root.querySelector('.h-wheel g');
    this.chase = root.querySelector('.h-chase'); this.bust = this.chase.querySelector('b');
    this.panel = root.querySelector('.h-teach');
    this.boostBtn = root.querySelector('.pedal.boost');
    input.bindPad(root.querySelector('.pad'));
    root.querySelectorAll('.pedal[data-p]').forEach((b) => input.bindPedal(b, b.dataset.p)); input.bindTap(root.querySelector('.pedal.fire'), 'fire'); input.bindTap(root.querySelector('.h-pulse'), 'swap');
    const $ = (s) => root.querySelector(s); this.goals = $('.h-goals'); this.nav = $('.h-nav'); this.turn = $('.h-nav > i'); this.card = $('.h-toast'); this.pulse = $('.h-pulse'); this.cells = [...root.querySelectorAll('.h-pulse u')]; this.fireBtn = $('.pedal.fire'); this.ticks = [...root.querySelectorAll('.h-gates i')]; this.zones = [...root.querySelectorAll('.h-car path')]; this.dmg = $('.h-dmg'); this.powers = $('.h-powers'); this.purse = $('.h-coins'); this.queue = [];
  }

  // Lesson panel: what to do now, how far along, and which control to look at
  teach(lesson, steps, mode) {
    const s = lesson.step, cheer = lesson.cheer > 0, html = cheer ? `<b>${s.praise}</b>` : s.say(mode), key = html + lesson.i;
    if (this.last.teach === key) return;
    this.last.teach = key;
    this.panel.querySelector('p').innerHTML = `<span>${html}</span>`; this.panel.classList.toggle('yes', cheer);
    this.panel.querySelector('ol').innerHTML = steps.map((_, i) => `<li class="${i < lesson.i || (cheer && i === lesson.i) ? 'on' : i === lesson.i ? 'now' : ''}"></li>`).join('');
    this.root.dataset.teach = cheer ? '' : s.id;
  }

  start(race, units, autoGas) {
    this.root.classList.toggle('lesson', !!race.opts.lesson); this.root.dataset.teach = '';
    this.last = {}; this.units = units; this.map = trackMap(race.track.def);
    this.path.setAttribute('d', this.map.d);
    this.dots.innerHTML = race.cars.map((c) => `<circle r="${c.isPlayer ? 6.5 : 4.5}" ${c.cop ? 'class="m-cop"' : ''} fill="${c.isPlayer ? '#ffc21a' : c.paint}" stroke="#0c0e12" stroke-width="1.6"/>`).join('');
    this.dot = [...this.dots.children];
    this.msg.className = 'h-msg'; this.big.className = 'h-big'; this.big.textContent = '';
    this.root.classList.toggle('autogas', autoGas);
    this.queue = []; clearTimeout(this.ct); this.busy = false; this.card.className = 'h-toast'; this.root.classList.remove('toasting');
    const n = race.need;
    this.goal = !n.place ? (race.police ? 'Get away' : n.time ? `Limit ${formatTime(n.time, 0)}` : '') : n.time ? `Limit ${formatTime(n.time, 0)}` : n.drift ? null : n.place === 1 ? 'Win' : `Top ${n.place}`; this.chase.hidden = true;
    if (race.opts.quick) this.goal = '';
    this.root.hidden = false;
    this.update(race);
  }

  set(k, v) { if (this.last[k] !== v) { this.last[k] = v; this.el[k].textContent = v; } }

  update(race, box, guide) {
    const p = race.player, mph = this.units === 'mph';
    const n = race.order.length; this.set('place', n > 1 ? ORD[p.place] : race.police ? 'Escape' : 'Solo'); this.set('of', n > 1 ? `of ${n}` : '');
    this.set('lap', `Lap ${p.lap}/${race.laps}`);
    this.set('time', formatTime(Math.max(0, p.finish ?? race.time), 1));
    const need = race.need;
    const speed = (v) => `${Math.round(v * (mph ? 2.237 : 3.6))}${mph ? ' mph' : ' km/h'}`; let goal = null; for (const k in NEED) if (need[k]) { const [v, text] = NEED[k](race, need[k], speed); goal = goal && goal.met < 1 ? goal : { met: v / need[k], text }; }
    if (need.knocks != null && !goal) goal = { text: `Crashes ${race.run.knocks} of ${need.knocks} allowed` }; this.set('goal', goal?.text ?? this.goal);
    this.police(race); if (race.pulse) this.extras(race, p, mph, guide);
    const late = !!need.time && race.time > need.time - 10;
    if (this.last.late !== late) { this.last.late = late; this.el.time.parentNode.classList.toggle('late', late); }
    const v = Math.abs(p.speed);
    this.set('speed', String(Math.round(v * (mph ? 2.237 : 3.6)))); this.set('unit', mph ? 'mph' : 'km/h');
    const rpm = box?.rpm ?? 900, a = Math.round(Math.min(1, rpm / MAX) * ARC * 2) / 2;
    if (this.last.arc !== a) { this.last.arc = a; this.arc.setAttribute('stroke-dasharray', `${a} 999`); this.dial.style.setProperty('--rpm', (rpm / MAX).toFixed(2)); }
    this.set('gear', String(box?.gear ?? 'N'));
    const hot = rpm > RED; if (this.last.hot !== hot) { this.last.hot = hot; this.root.classList.toggle('hot', hot); }
    const b = Math.round(p.boost * 100);
    if (this.last.b !== b) { this.last.b = b; this.fill.style.transform = `scaleX(${b / 100})`; this.boostBtn.style.setProperty('--fill', `${b}%`); }
    if (this.last.bo !== p.boosting) { this.last.bo = p.boosting; this.root.classList.toggle('boosting', p.boosting); }
    const run = p.drifting ? Math.round(p.driftRun / 10) * 10 : 0;
    this.set('drift', run >= 50 ? `Drift ${run}` : '');
    const ver = race.track.forks.map((f) => `${f.ver}${f.smashed}`).join();
    if (this.last.ver !== ver) { this.last.ver = ver; this.shut.innerHTML = race.track.forks.filter((f) => f.blocked && !f.smashed).map((f) => { const p = race.track.route(f.mid, f.blocked === 'side'), [x, y] = this.map.map(p.x, p.z); return `<path d="M${(x - 5).toFixed(1)} ${(y - 5).toFixed(1)}l10 10m0 -10l-10 10"/>`; }).join(''); }
    if ((this.beat = (this.beat || 0) + 1) % 4 === 0) race.cars.forEach((c, i) => { const [x, y] = c.parked ? [900, 900] : this.map.map(c.x, c.z); this.dot[i].setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`); });
    const wrong = p.wrongWay > 1.2;
    if (this.last.ww !== wrong) { this.last.ww = wrong; if (wrong) this.say('Wrong way', true); else this.msg.classList.remove('show'); }
  }

  // Objectives, checkpoints, damage, the pulse and the next turn
  extras(race, p, mph, guide) {
    const R = race.run, L = this.last;
    const key = R.goals.map((g) => (g.shown ? `${g.done}${g.failed}${this.far(g, mph)}` : '')).join('|'); if (L.goals !== key) { L.goals = key; const now = R.goals.map((g) => (g.done ? 2 : g.failed ? 1 : 0)); this.goals.innerHTML = R.goals.map((g, i) => (g.shown ? `<li class="${g.done ? 'ok' : g.failed ? 'no' : ''}${this.was && this.was[i] !== now[i] ? ' new' : ''}"><i>${g.done ? ICON.tick : g.failed ? ICON.cross : ''}</i><span>${WORDS[g.kind].say(g.n, mph)}</span>${g.done || g.failed ? '' : `<b>${this.far(g, mph)}</b>`}</li>` : '')).join(''); this.was = now; }
    const at = p.finish != null ? GATES : R.gate % GATES, tick = `${at}${R.streak}`; if (L.tick !== tick) { L.tick = tick; this.ticks.forEach((t, i) => { t.className = i < at ? 'on' : i === at ? 'now' : ''; }); }
    if ((this.dm = (this.dm || 0) + 1) % 6 === 0) { const Z = p.dmg.zones, all = Math.round(damage(p) * 100), k = Z.map((z) => Math.round(z * 10)).join() + all; if (L.dmgK !== k) { L.dmgK = k; [0, 1, 2, 3].forEach((i) => { const z = Math.max(Z[i], Z[4 + (i % 2)] * 0.7); this.zones[i].style.fill = z < 0.06 ? '' : `hsl(${Math.round(48 - Math.min(1, z) * 46)} 95% ${Math.round(62 - z * 8)}%)`; }); this.set('dmg', all ? `${all}%` : ''); this.dmg.classList.toggle('bad', all > 60); } }
    const P = race.pulse, t = P.lock, name = p.finish != null ? '' : !t ? '' : t.type === 'cop' ? 'Police car' : t.type === 'block' ? 'Roadblock' : KINDS[t.ref.kind].name; this.set('aim', name); const c = Math.round(P.charge * 20); if (L.charge !== c) { L.charge = c; this.cells.forEach((u, i) => { u.style.transform = `scaleX(${Math.max(0, Math.min(1, c / 20 - i))})`; }); this.pulse.classList.toggle('dry', c < 20); this.fireBtn.classList.toggle('dry', c < 20); this.fireBtn.style.setProperty('--fill', `${(c / 20 / PULSE.shots) * 100}%`); }
    if (L.aimed !== !!t) { L.aimed = !!t; this.pulse.classList.toggle('aimed', !!t); this.fireBtn.classList.toggle('aimed', !!t); }
    const K = race.pickups, live = Object.keys(K.on).filter((k) => K.on[k] > 0), names = live.join(); this.set('coins', String(K.coins)); if (L.powers !== names) { L.powers = names; this.powers.innerHTML = live.map((k) => `<div style="--c:${POWERS[k].color}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${POWERS[k].icon}" fill="currentColor"/></svg><span>${POWERS[k].name}</span><i></i></div>`).join(''); this.drains = [...this.powers.querySelectorAll('i')]; } live.forEach((k, i) => { this.drains[i].style.transform = `scaleX(${(K.on[k] / POWERS[k].time).toFixed(2)})`; });
    this.call(race, guide, mph);
  }
  coin() { const c = this.purse; c.classList.remove('hop'); void c.offsetWidth; c.classList.add('hop'); }
  far(g, mph) { const w = WORDS[g.kind]; return w.end ? (g.kind === 'quick' ? '' : 'So far') : w.show ? `${w.show(g.value, g.n, mph)}` : `${Math.min(g.n, Math.floor(g.value))}/${g.n}`; }

  // The turn call: which way, how hard and how far off
  call(race, n, mph) {
    const L = this.last, v = Math.max(0, race.player.speed), on = !!n && race.state === 'racing' && race.player.finish == null && !(race.player.wrongWay > 1.2); if (L.nav !== on) { L.nav = on; this.nav.classList.toggle('on', on); } if (!on) return;
    const near = n.kind !== 'ahead' && (n.kind !== 'bend' || n.now || n.dist < 45 + v * 4), kind = !near ? 'ahead' : n.kind, right = n.dir > 0, icon = kind === 'bend' ? n.hard + 1 : kind === 'split' ? 1 : 0;
    const text = kind === 'ahead' ? 'Straight on' : kind === 'finish' ? 'Finish' : kind === 'split' ? `Keep ${right ? 'right' : 'left'}` : n.fast && !n.now ? 'Brake' : `${['Easy ', '', 'Sharp '][n.hard]}${right ? 'right' : 'left'}`; this.set('turn', text[0].toUpperCase() + text.slice(1));
    const u = mph ? 1.0936 : 1, d = n.dist * u, step = d > 100 ? 10 : 5; this.set('dist', n.now || d < 5 || (n.kind === 'ahead' && n.dist > 320) ? '' : `${Math.round(d / step) * step} ${mph ? 'yd' : 'm'}`);
    const look = `${icon}${icon && !right ? ' left' : ''}${kind === 'bend' && n.fast ? ' fast' : ''}${kind === 'ahead' ? ' calm' : ''}${kind === 'finish' ? ' end' : ''}`; if (L.look !== look) { L.look = look; this.turn.innerHTML = TURN[icon]; this.nav.className = `h-nav on${look.slice(1)}`; }
  }

  // Achievement cards, one after another. small: a quick one that gives way when others are waiting
  toast(o) { if (this.queue.length > 1) this.queue = this.queue.filter((x) => !x.small); if (o.small && (this.busy || this.queue.length)) return; this.queue.push(o); if (!this.busy) this.deal(); }
  deal() {
    const o = this.queue.shift(), c = this.card; this.root.classList.toggle('toasting', !!o); this.root.classList.toggle('grand', o?.kind === 'star'); if (!o) { this.busy = false; return; } this.busy = true; o.sound?.();
    const [k, b, s] = c.children; k.textContent = o.kick; b.textContent = o.title; s.textContent = o.pay || ''; s.hidden = !o.pay; c.className = `h-toast ${o.kind || ''}`; void c.offsetWidth; c.classList.add('show');
    clearTimeout(this.ct); this.ct = setTimeout(() => { c.classList.remove('show'); this.ct = setTimeout(() => this.deal(), 240); }, o.small ? 1300 : this.queue.length ? 1900 : 2500);
  }

  // Police: how far behind they are, and how close they are to stopping you
  police(race) {
    const P = race.police, on = !!P?.on && race.player.finish == null; if (this.last.chase !== on) { this.last.chase = on; this.chase.hidden = !on; }
    if (!on) return;
    const d = Math.round(P.gap / 5) * 5, mph = this.units === 'mph', b = Math.round(P.bust * 40) / 40; this.set('cops', d > 300 ? 'Police lost you' : d < 12 ? 'Police on you' : `Police ${mph ? `${Math.round(d * 1.09)} yd` : `${d} m`}`);
    if (this.last.bust !== b) { this.last.bust = b; this.bust.style.transform = `scaleX(${b})`; this.chase.classList.toggle('near', b > 0); }
  }

  // The on-screen steering wheel, for mouse and tilt
  steer(input) {
    const mode = input.mouseOn ? 'mousing' : input.tiltOn ? 'tilting' : '';
    if (this.mode !== mode) { this.mode = mode; for (const k of ['mousing', 'tilting']) this.root.classList.toggle(k, k === mode); }
    const a = Math.round(input.wheel * 95);
    if (mode && this.last.wheel !== a) { this.last.wheel = a; this.wheel.setAttribute('transform', `rotate(${a})`); }
  }

  say(text, hold, sec = 1.5, kind = '') {
    this.msg.textContent = text; this.msg.className = `h-msg ${kind}`; void this.msg.offsetWidth;
    this.msg.classList.add('show');
    clearTimeout(this.t);
    if (!hold) this.t = setTimeout(() => this.msg.classList.remove('show'), sec * 1000);
  }

  shout(text) { this.big.textContent = text; this.big.className = 'h-big'; void this.big.offsetWidth; this.big.classList.add('pop'); }

  hide() { this.root.hidden = true; clearTimeout(this.t); clearTimeout(this.ct); this.queue = []; this.busy = false; }
}
