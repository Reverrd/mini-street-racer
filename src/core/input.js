// Keyboard, mouse, touch, phone tilt and gamepad, merged into one analogue state for the race.
const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake',
  Space: 'boost', ShiftLeft: 'boost', ShiftRight: 'boost', KeyE: 'boost',
};

// Pressed once rather than held: fire the pulse, and move to the next target
const TAPS = { KeyF: 'fire', Enter: 'fire', KeyQ: 'swap', Tab: 'swap' };
// Buttons of a standard gamepad: triggers for the pedals, A to boost, X or the right shoulder to fire
const PAD = { boost: [0], fire: [2, 5], swap: [3, 4], camera: [8], pause: [9], reset: [1] };

const clamp = (v) => Math.max(-1, Math.min(1, v));
// Small movements do nothing, and the middle is gentler than the ends. `full` is where the wheel is at full lock.
export const curve = (v, dead, full, bend) => Math.sign(v) * Math.min(1, Math.max(0, (Math.abs(v) - dead) / (full - dead))) ** bend;

// How far a phone is turned like a steering wheel, in degrees, right positive. Works out which edge of the screen
// is lower, so it is the same whether the phone is held upright or leaned back. `turn` is the screen's rotation.
export function tiltAngle(beta, gamma, turn) {
  const r = Math.PI / 180, b = beta * r, g = gamma * r, t = turn * r;
  const upX = -Math.cos(b) * Math.sin(g), upY = Math.sin(b); // where up is, measured along the phone's own edges
  return Math.asin(clamp(-(upX * Math.cos(t) - upY * Math.sin(t)))) / r;
}

export class Input {
  constructor() {
    this.keys = {}; this.taps = {}; this.padWas = {};
    this.touch = { steer: 0, gas: false, brake: false, boost: false };
    this.mouse = { x: 0, gas: false, brake: false, boost: false }; // x: -1 left edge, 1 right edge
    this.tilt = { on: false, live: false, deg: 0 };
    this.wheel = 0; // what the on-screen wheel shows
    this.enabled = false;
    this.onAction = () => {}; this.onResume = () => {};
    this.isTouch = matchMedia('(pointer: coarse)').matches;
    document.documentElement.classList.toggle('touch', this.isTouch);

    addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      const k = KEYS[e.code];
      if (k === 'left' || k === 'right') { if (!e.repeat) this.lastTurn = k; }
      if (k) { this.keys[k] = true; e.preventDefault(); if (this.isTouch) this.setTouch(false); }
      if (TAPS[e.code]) { e.preventDefault(); if (!e.repeat) this.taps[TAPS[e.code]] = true; }
      if (e.repeat) return;
      if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); this.onAction('pause'); }
      if (e.code === 'KeyR') this.onAction('reset');
      if (e.code === 'KeyC') this.onAction('camera');
    });
    addEventListener('keyup', (e) => { const k = KEYS[e.code]; if (k) this.keys[k] = false; });
    addEventListener('blur', () => this.clear());
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !this.isTouch) this.setTouch(true); }, true);
    // Mouse: across the window to steer, buttons for the pedals. Clicks on buttons stay clicks
    const BUTTON = ['gas', 'boost', 'brake'];
    addEventListener('mousemove', (e) => { if (!this.isTouch) this.mouse.x = clamp((e.clientX - innerWidth / 2) / Math.min(innerWidth / 2, innerHeight * 0.9)); });
    addEventListener('mousedown', (e) => { if (!this.enabled || !this.mouseOn || !BUTTON[e.button] || e.target.closest?.('button')) return; this.mouse[BUTTON[e.button]] = true; e.preventDefault(); });
    addEventListener('mouseup', (e) => { if (BUTTON[e.button]) this.mouse[BUTTON[e.button]] = false; });
    this.onTilt = (e) => {
      if (e.beta == null || e.gamma == null) return;
      this.tilt.deg = tiltAngle(e.beta, e.gamma, window.orientation ?? screen.orientation?.angle ?? 0); this.tilt.live = true;
    };
    // Stop long-press menus and pinch zoom from interrupting a race
    addEventListener('contextmenu', (e) => { if (this.enabled) e.preventDefault(); });
    document.addEventListener('touchmove', (e) => { if (this.enabled) e.preventDefault(); }, { passive: false });
  }

  setTouch(on) {
    this.isTouch = on;
    document.documentElement.classList.toggle('touch', on);
    dispatchEvent(new Event('touchmode'));
  }

  // Turns the phone's motion sensor on or off. iPhones ask the player first, and only right after a tap.
  // Answers 'ok', 'denied' or 'none' (no sensor, or the page is not on a secure address).
  async setTilt(on) {
    const D = window.DeviceOrientationEvent, t = this.tilt;
    if (!on || !D) { removeEventListener('deviceorientation', this.onTilt); t.on = t.live = false; return on ? 'none' : 'ok'; }
    if (D.requestPermission) { try { if (await D.requestPermission() !== 'granted') return this.setTilt(false).then(() => 'denied'); } catch { return t.on ? 'ok' : 'denied'; } }
    if (!t.on) { t.on = true; addEventListener('deviceorientation', this.onTilt); }
    for (let i = 0; i < 15 && !t.live; i++) await new Promise((r) => setTimeout(r, 100));
    return t.live ? 'ok' : 'none';
  }

  clear() {
    this.keys = {}; this.taps = {};
    this.mouse.gas = this.mouse.brake = this.mouse.boost = false;
    this.touch.steer = 0; this.touch.gas = this.touch.brake = this.touch.boost = false;
    document.querySelectorAll('.pad.on, .pedal.on').forEach((n) => n.classList.remove('on'));
  }

  // Steering pad: the further the thumb is from the middle, the harder the turn.
  bindPad(el) {
    let id = null;
    const knob = el.querySelector('.knob');
    const move = (e) => {
      const r = el.getBoundingClientRect(), v = ((e.clientX - r.left) / r.width) * 2 - 1;
      const a = Math.max(0, Math.min(1, (Math.abs(v) - 0.08) / 0.62));
      this.touch.steer = Math.sign(v) * a ** 1.15;
      knob.style.transform = `translateX(${Math.max(-1, Math.min(1, v)) * r.width * 0.36}px)`;
    };
    const end = (e) => { if (e.pointerId !== id) return; id = null; this.touch.steer = 0; knob.style.transform = ''; el.classList.remove('on'); };
    el.addEventListener('pointerdown', (e) => { id = e.pointerId; try { el.setPointerCapture(id); } catch { /* synthetic event */ } el.classList.add('on'); move(e); e.preventDefault(); });
    el.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, end);
  }

  // A button that does something once each time it is touched
  bindTap(el, name) { el.addEventListener('pointerdown', (e) => { if (this.enabled) this.taps[name] = true; el.classList.add('on'); setTimeout(() => el.classList.remove('on'), 120); e.preventDefault(); }); }

  // The first gamepad that is plugged in, or null. `hit` holds what has been pressed since the last look
  pad() {
    let g = null; try { for (const x of navigator.getGamepads?.() || []) if (x?.connected && x.mapping === 'standard') { g = x; break; } } catch { /* not allowed on this page */ } if (!g) return null;
    const down = (i) => g.buttons[i]?.pressed, hit = {}, is = {}; for (const [k, list] of Object.entries({ ...PAD, up: [12], down: [13], left: [14], right: [15] })) { is[k] = list.some(down); hit[k] = is[k] && !this.padWas[k]; } this.padWas = is;
    return { steer: is.left ? -1 : is.right ? 1 : curve(g.axes[0] || 0, 0.12, 0.95, 1.5), gas: g.buttons[7]?.value || 0, brake: g.buttons[6]?.value || 0, boost: is.boost, hit };
  }

  bindPedal(el, name) {
    const set = (on) => { this.touch[name] = on; el.classList.toggle('on', on); };
    el.addEventListener('pointerdown', (e) => { try { el.setPointerCapture(e.pointerId); } catch { /* synthetic event */ } set(true); e.preventDefault(); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, () => set(false));
  }

  read(settings) {
    const k = this.keys, t = this.touch, m = this.mouse, g = this.enabled ? this.pad() : null, taps = this.taps; this.taps = {};
    if (g) { for (const a of ['pause', 'camera', 'reset']) if (g.hit[a]) this.onAction(a); if (g.hit.fire) taps.fire = true; if (g.hit.swap) taps.swap = true; }
    this.mouseOn = settings.mouse && !this.isTouch;
    this.tiltOn = settings.tilt && this.isTouch && this.tilt.live;
    // With both held, the newest press wins, so a quick change of direction never goes dead
    const turn = k.left && k.right ? this.lastTurn : k.left ? 'left' : k.right ? 'right' : '';
    // The mouse and tilt reach full lock sooner or later with the strength setting; keys and the pad turn harder or softer
    const free = this.mouseOn ? curve(m.x * settings.steer, 0.03, 0.6, 1.35) : this.tiltOn ? curve(this.tilt.deg * settings.steer, 2, 27, 1.2) : 0;
    const steer = turn ? (turn === 'left' ? -1 : 1) * settings.steer : free || t.steer * settings.steer || (g ? g.steer * settings.steer : 0);
    this.wheel = clamp(steer);
    const brake = k.brake || t.brake || m.brake || g?.brake > 0.15 ? 1 : 0;
    const auto = this.isTouch && settings.autoGas && !t.brake;
    return {
      steer: this.wheel,
      throttle: k.gas || t.gas || m.gas || g?.gas > 0.15 || auto ? 1 : 0,
      brake, boost: !!(k.boost || t.boost || m.boost || g?.boost), fire: !!taps.fire, swap: !!taps.swap,
    };
  }
}
