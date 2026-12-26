// Keyboard and touch, merged into one analogue state for the race.
const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', Space: 'brake',
  ShiftLeft: 'boost', ShiftRight: 'boost', KeyE: 'boost',
};

export class Input {
  constructor() {
    this.keys = {};
    this.touch = { steer: 0, gas: false, brake: false, boost: false };
    this.enabled = false;
    this.onAction = () => {};
    this.isTouch = matchMedia('(pointer: coarse)').matches;
    document.documentElement.classList.toggle('touch', this.isTouch);

    addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      const k = KEYS[e.code];
      if (k === 'left' || k === 'right') { if (!e.repeat) this.lastTurn = k; }
      if (k) { this.keys[k] = true; e.preventDefault(); if (this.isTouch) this.setTouch(false); }
      if (e.repeat) return;
      if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); this.onAction('pause'); }
      if (e.code === 'KeyR') this.onAction('reset');
    });
    addEventListener('keyup', (e) => { const k = KEYS[e.code]; if (k) this.keys[k] = false; });
    addEventListener('blur', () => this.clear());
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !this.isTouch) this.setTouch(true); }, true);
    // Stop long-press menus and pinch zoom from interrupting a race
    addEventListener('contextmenu', (e) => { if (this.enabled) e.preventDefault(); });
    document.addEventListener('touchmove', (e) => { if (this.enabled) e.preventDefault(); }, { passive: false });
  }

  setTouch(on) {
    this.isTouch = on;
    document.documentElement.classList.toggle('touch', on);
    dispatchEvent(new Event('touchmode'));
  }

  clear() {
    this.keys = {};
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

  bindPedal(el, name) {
    const set = (on) => { this.touch[name] = on; el.classList.toggle('on', on); };
    el.addEventListener('pointerdown', (e) => { try { el.setPointerCapture(e.pointerId); } catch { /* synthetic event */ } set(true); e.preventDefault(); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, () => set(false));
  }

  read(settings) {
    const k = this.keys, t = this.touch;
    // With both held, the newest press wins, so a quick change of direction never goes dead
    const turn = k.left && k.right ? this.lastTurn : k.left ? 'left' : k.right ? 'right' : '';
    const steer = turn === 'left' ? -1 : turn === 'right' ? 1 : t.steer;
    const brake = k.brake || t.brake ? 1 : 0;
    const auto = this.isTouch && settings.autoGas && !t.brake;
    return {
      steer: Math.max(-1, Math.min(1, steer * settings.steer)),
      throttle: k.gas || t.gas || auto ? 1 : 0,
      brake, boost: !!(k.boost || t.boost),
    };
  }
}
