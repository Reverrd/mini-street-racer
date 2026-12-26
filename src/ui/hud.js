// In-race overlay. Only touches the DOM when a value actually changes.
import { formatTime } from '../game/race.js';
import { trackMap, ICON } from './art.js';

const ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
const CIRC = 2 * Math.PI * 52 * 0.75;

export class Hud {
  constructor(root, input) {
    this.root = root;
    root.innerHTML = `
      <div class="h-pos"><b data-k="place"></b><span data-k="of"></span><span class="h-lap" data-k="lap"></span></div>
      <div class="h-time"><b data-k="time"></b><span data-k="goal"></span></div>
      <div class="h-side"><button class="h-pause" data-act="pause" aria-label="Pause">${ICON.pause}</button>
        <svg class="h-map" viewBox="-60 -60 120 120" aria-hidden="true"><path class="m-road"/><g class="m-dots"></g></svg></div>
      <div class="h-speed"><svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="52" class="arc-bg" stroke-dasharray="${CIRC} 999" transform="rotate(135 60 60)"/>
          <circle cx="60" cy="60" r="52" class="arc" transform="rotate(135 60 60)"/></svg>
        <b data-k="speed"></b><span data-k="unit"></span></div>
      <div class="h-boost"><i></i><span>Boost</span></div>
      <div class="h-drift" data-k="drift"></div>
      <div class="h-msg" aria-live="polite"></div>
      <div class="h-big"></div>
      <div class="h-teach" aria-live="polite"><p></p><ol aria-hidden="true"></ol></div>
      <div class="controls">
        <div class="pad" role="group" aria-label="Steering"><span>${ICON.left}</span><i class="knob"></i><span>${ICON.right}</span></div>
        <div class="pedals">
          <button class="pedal boost" data-p="boost">Boost</button>
          <button class="pedal brake" data-p="brake">Brake</button>
          <button class="pedal gas" data-p="gas">Gas</button>
        </div>
      </div>`;
    this.el = {}; this.last = {};
    root.querySelectorAll('[data-k]').forEach((n) => { this.el[n.dataset.k] = n; });
    this.arc = root.querySelector('.arc'); this.boost = root.querySelector('.h-boost'); this.fill = this.boost.querySelector('i');
    this.msg = root.querySelector('.h-msg'); this.big = root.querySelector('.h-big');
    this.dots = root.querySelector('.m-dots'); this.path = root.querySelector('.m-road');
    this.panel = root.querySelector('.h-teach');
    this.boostBtn = root.querySelector('.pedal.boost');
    input.bindPad(root.querySelector('.pad'));
    root.querySelectorAll('.pedal').forEach((b) => input.bindPedal(b, b.dataset.p));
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
    this.last = {}; this.units = units; this.top = 82; this.map = trackMap(race.track.def);
    this.path.setAttribute('d', this.map.d);
    this.dots.innerHTML = race.cars.map((c) => `<circle r="${c.isPlayer ? 6.5 : 4.5}" fill="${c.isPlayer ? '#ffc21a' : c.paint}" stroke="#1c1b3a" stroke-width="1.6"/>`).join('');
    this.dot = [...this.dots.children];
    this.msg.className = 'h-msg'; this.big.className = 'h-big'; this.big.textContent = '';
    this.root.classList.toggle('autogas', autoGas);
    const n = race.need;
    this.goal = n.time ? `Limit ${formatTime(n.time, 0)}` : n.drift ? null : n.place === 1 ? 'Win' : `Top ${n.place}`;
    if (race.opts.quick) this.goal = '';
    this.root.hidden = false;
    this.update(race);
  }

  set(k, v) { if (this.last[k] !== v) { this.last[k] = v; this.el[k].textContent = v; } }

  update(race) {
    const p = race.player, mph = this.units === 'mph';
    this.set('place', ORD[p.place]); this.set('of', `of ${race.cars.length}`);
    this.set('lap', `Lap ${p.lap}/${race.laps}`);
    this.set('time', formatTime(Math.max(0, p.finish ?? race.time), 1));
    const need = race.need;
    this.set('goal', need.drift ? `Drift ${p.driftScore.toLocaleString('en')} / ${need.drift.toLocaleString('en')}` : this.goal);
    const late = !!need.time && race.time > need.time - 10;
    if (this.last.late !== late) { this.last.late = late; this.el.time.parentNode.classList.toggle('late', late); }
    const v = Math.abs(p.speed);
    this.set('speed', String(Math.round(v * (mph ? 2.237 : 3.6)))); this.set('unit', mph ? 'mph' : 'km/h');
    const a = Math.round(Math.min(1, v / this.top) * CIRC);
    if (this.last.arc !== a) { this.last.arc = a; this.arc.setAttribute('stroke-dasharray', `${a} 999`); }
    const b = Math.round(p.boost * 100);
    if (this.last.b !== b) { this.last.b = b; this.fill.style.transform = `scaleX(${b / 100})`; this.boostBtn.style.setProperty('--fill', `${b}%`); }
    if (this.last.bo !== p.boosting) { this.last.bo = p.boosting; this.root.classList.toggle('boosting', p.boosting); }
    const run = p.drifting ? Math.round(p.driftRun / 10) * 10 : 0;
    this.set('drift', run >= 50 ? `Drift ${run}` : '');
    race.cars.forEach((c, i) => { const [x, y] = this.map.map(c.x, c.z); this.dot[i].setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`); });
    const wrong = p.wrongWay > 1.2;
    if (this.last.ww !== wrong) { this.last.ww = wrong; if (wrong) this.say('Wrong way', true); else this.msg.classList.remove('show'); }
  }

  say(text, hold) {
    this.msg.textContent = text; this.msg.className = 'h-msg'; void this.msg.offsetWidth;
    this.msg.classList.add('show');
    clearTimeout(this.t);
    if (!hold) this.t = setTimeout(() => this.msg.classList.remove('show'), 1500);
  }

  shout(text) { this.big.textContent = text; this.big.className = 'h-big'; void this.big.offsetWidth; this.big.classList.add('pop'); }

  hide() { this.root.hidden = true; clearTimeout(this.t); }
}
