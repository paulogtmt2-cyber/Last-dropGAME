// Entrada do jogo: joystick analógico (flutuante ou fixo), olhar por arrasto, botões, teclado e mouse. Multitoque por ponteiro.
import { clamp } from './math.js';

const DEAD = 0.1;

export class GameInput {
  /**
   * zoneMove/zoneLook: camadas de captura. stick/knob/hint: visual do joystick. buttons: { run, jump, crouch } (segurar).
   * actions: { interact, inventory, map } chamadas ao tocar botão ou pressionar E / I / M. get: () => settings.
   */
  constructor({ zoneMove, zoneLook, stick, knob, hint, buttons = {}, actions = {}, get = () => ({ sensitivity: 1, invertY: false, joyMode: 'floating' }) }) {
    Object.assign(this, { zoneMove, zoneLook, stick, knob, hint, actions, get });
    this.keys = new Set(); this.joy = { x: 0, y: 0 }; this.held = { run: false, jump: false, crouch: false }; this.look = { x: 0, y: 0 };
    this.enabled = true; this._joyId = null; this._joyOrigin = null; this._lookId = null; this._lookLast = null;
    this._bindStick(); this._bindLook(zoneLook, true); this._bindLook(zoneMove, false);
    for (const k of ['run', 'jump', 'crouch']) this._bindHold(buttons[k], (v) => { this.held[k] = v; });
    for (const [a, btn] of Object.entries(buttons.tap || {})) this._bindTap(btn, a);
    window.addEventListener('keydown', (e) => {
      if (this._typing(e)) return;
      if (!e.repeat) { if (e.code === 'KeyE') this._fire('interact'); else if (e.code === 'KeyI') this._fire('inventory'); else if (e.code === 'KeyM') this._fire('map'); }
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.reset());
    for (const z of [zoneMove, zoneLook]) z.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  _typing(e) { const t = e.target && e.target.tagName; return t === 'INPUT' || t === 'SELECT' || t === 'TEXTAREA'; }
  _fire(a) { if (this.enabled && this.actions[a]) this.actions[a](); }
  _radius() { return Math.max(46, Math.min(72, Math.min(innerWidth, innerHeight) * 0.11)) * (this.get().touchScale || 1); }

  _bindStick() {
    const z = this.zoneMove;
    z.addEventListener('pointerdown', (e) => {
      if (!this.enabled || e.pointerType === 'mouse' || this._joyId !== null) return;
      this._joyId = e.pointerId; z.setPointerCapture(e.pointerId);
      const r = z.getBoundingClientRect(), rad = this._radius();
      let ox, oy;
      if (this.get().joyMode === 'fixed' && this.hint) { const h = this.hint.getBoundingClientRect(); ox = h.left + h.width / 2; oy = h.top + h.height / 2; }
      else { ox = clamp(e.clientX, r.left + rad + 8, r.right - rad - 8); oy = clamp(e.clientY, r.top + rad + 8, r.bottom - rad - 8); }
      this._joyOrigin = { x: ox, y: oy, r: rad };
      this.stick.style.setProperty('--r', rad + 'px'); this.stick.style.left = ox + 'px'; this.stick.style.top = oy + 'px';
      this.stick.classList.add('active'); this._moveStick(e);
    });
    z.addEventListener('pointermove', (e) => { if (e.pointerId === this._joyId) this._moveStick(e); });
    const end = (e) => { if (e.pointerId === this._joyId) this._endStick(); };
    z.addEventListener('pointerup', end); z.addEventListener('pointercancel', end); z.addEventListener('lostpointercapture', end);
  }

  _moveStick(e) {
    const o = this._joyOrigin; if (!o) return;
    let dx = e.clientX - o.x, dy = e.clientY - o.y;
    const len = Math.hypot(dx, dy), k = len > o.r ? o.r / len : 1;
    dx *= k; dy *= k;
    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const mag = Math.hypot(dx, dy) / o.r;
    if (mag < DEAD) { this.joy.x = 0; this.joy.y = 0; return; }
    const m = (mag - DEAD) / (1 - DEAD), l = Math.hypot(dx, dy) || 1;
    this.joy.x = (dx / l) * m; this.joy.y = -(dy / l) * m;
  }

  _endStick() {
    this._joyId = null; this._joyOrigin = null; this.joy.x = 0; this.joy.y = 0;
    this.stick.classList.remove('active'); this.knob.style.transform = '';
  }

  _bindLook(zone, touchToo) {
    zone.addEventListener('pointerdown', (e) => {
      if (!this.enabled || this._lookId !== null) return;
      if (!touchToo && e.pointerType !== 'mouse') return; // na zona de movimento o toque é do joystick
      this._lookId = e.pointerId; this._lookLast = { x: e.clientX, y: e.clientY }; zone.setPointerCapture(e.pointerId);
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this._lookId) return;
      const s = this.get(), k = 0.0042 * s.sensitivity;
      this.look.x += (e.clientX - this._lookLast.x) * k; this.look.y += (e.clientY - this._lookLast.y) * k * (s.invertY ? -1 : 1);
      this._lookLast = { x: e.clientX, y: e.clientY };
    });
    const end = (e) => { if (e.pointerId === this._lookId) { this._lookId = null; this._lookLast = null; } };
    zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end); zone.addEventListener('lostpointercapture', end);
  }

  _bindHold(btn, set) {
    if (!btn) return;
    btn.addEventListener('pointerdown', (e) => { if (!this.enabled) return; btn.setPointerCapture(e.pointerId); btn.classList.add('down'); set(true); e.preventDefault(); });
    const up = () => { btn.classList.remove('down'); set(false); };
    btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up); btn.addEventListener('lostpointercapture', up);
  }
  _bindTap(btn, action) { if (btn) btn.addEventListener('click', () => this._fire(action)); }

  /** Estado lido por quadro. Joystick + teclado somados e limitados a 1. */
  read() {
    const k = (c) => (this.keys.has(c) ? 1 : 0);
    let kx = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft'), ky = k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown');
    const kl = Math.hypot(kx, ky); if (kl > 1) { kx /= kl; ky /= kl; }
    let x = this.joy.x + kx, y = this.joy.y + ky; const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    const lk = this.look; this.look = { x: 0, y: 0 };
    return {
      moveX: x, moveY: y, lookX: lk.x, lookY: lk.y,
      sprint: this.held.run || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
      jump: this.held.jump || this.keys.has('Space'), crouch: this.held.crouch || this.keys.has('KeyC') || this.keys.has('ControlLeft'),
    };
  }

  reset() { this.keys.clear(); this._endStick(); this.held = { run: false, jump: false, crouch: false }; this.look = { x: 0, y: 0 }; this._lookId = null; }
}
