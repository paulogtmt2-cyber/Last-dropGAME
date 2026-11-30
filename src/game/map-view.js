// Mapa interativo (DOM): arrastar para mover, pinça/roda para zoom, toque curto marca destino, jogador em tempo real.
import { drawWorldMap, normalizeView, fitView, screenToWorld, zoomAt, worldToScreen, MAX_SCALE } from './world-map.js';
import { MAP_SIZE, nearestRegion } from './regions.js';

export class MapView {
  /** opts: { getPlayer():{x,z}|null (local), getYaw(), getDest(), setDest({x,z}|null), onDestChange?() } */
  constructor(canvas, opts) {
    this.c = canvas; this.ctx = canvas.getContext('2d'); this.size = canvas.width; this.o = opts;
    this.view = normalizeView(fitView(), this.size); this.pointers = new Map(); this.raf = 0; this.open = false; this.moved = false; this.pinch = null;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', (e) => this._down(e)); canvas.addEventListener('pointermove', (e) => this._move(e));
    const up = (e) => this._up(e); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', (e) => { this.pointers.delete(e.pointerId); this.pinch = null; });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); const [x, y] = this._pos(e); this.view = zoomAt(this.view, this.size, x, y, e.deltaY < 0 ? 1.25 : 0.8); }, { passive: false });
    canvas.addEventListener('dblclick', (e) => { const [x, y] = this._pos(e); this.view = zoomAt(this.view, this.size, x, y, 2); });
  }
  _pos(e) { const r = this.c.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * this.size, ((e.clientY - r.top) / r.height) * this.size]; }
  _down(e) { this.c.setPointerCapture(e.pointerId); this.pointers.set(e.pointerId, this._pos(e)); this.moved = false; this.downAt = this._pos(e); if (this.pointers.size === 2) this.pinch = this._pinchState(); }
  _pinchState() { const [a, b] = [...this.pointers.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2 }; }
  _move(e) {
    if (!this.pointers.has(e.pointerId)) return;
    const prev = this.pointers.get(e.pointerId), cur = this._pos(e); this.pointers.set(e.pointerId, cur);
    if (this.pointers.size === 2 && this.pinch) {
      const s = this._pinchState(); this.view = zoomAt(this.view, this.size, s.mx, s.my, s.d / (this.pinch.d || 1)); this.pinch = s; this.moved = true; return;
    }
    if (this.pointers.size === 1) {
      const dx = cur[0] - prev[0], dy = cur[1] - prev[1];
      if (Math.hypot(cur[0] - this.downAt[0], cur[1] - this.downAt[1]) > 6) this.moved = true;
      if (this.moved) this.view = normalizeView({ ...this.view, cx: this.view.cx - dx / this.view.scale, cz: this.view.cz + dy / this.view.scale }, this.size);
    }
  }
  _up(e) {
    const wasSingle = this.pointers.size === 1; this.pointers.delete(e.pointerId); this.pinch = null;
    if (wasSingle && !this.moved) { const [x, y] = this._pos(e), [wx, wz] = screenToWorld(this.view, this.size, x, y); if (wx >= 0 && wx <= MAP_SIZE && wz >= 0 && wz <= MAP_SIZE) this.o.setDest({ x: wx, z: wz }); }
  }
  zoomBy(f) { this.view = zoomAt(this.view, this.size, this.size / 2, this.size / 2, f); }
  fit() { this.view = normalizeView(fitView(), this.size); }
  centerOnPlayer(zoom = 6) {
    const p = this.o.getPlayer(); if (!p) return; const g = this.o.toGlobal(p.x, p.z);
    this.view = normalizeView({ cx: g.x, cz: g.z, scale: Math.min(MAX_SCALE(this.size), (this.size / 2000) * zoom) }, this.size);
  }
  start() { this.open = true; const tick = () => { if (!this.open) return; this.draw(); this.raf = requestAnimationFrame(tick); }; tick(); }
  stop() { this.open = false; cancelAnimationFrame(this.raf); }
  draw() { drawWorldMap(this.ctx, this.size, { view: this.view, player: this.o.getPlayer(), yaw: this.o.getYaw(), dest: this.o.getDest() }); }
  /** Texto com região mais próxima do destino. */
  describeDest(dest) { if (!dest) return 'Toque no mapa para marcar um destino.'; const n = nearestRegion(dest.x, dest.z); return `Destino a ${Math.round(n.distance)} m do centro de ${n.region.name}`; }
}
export { worldToScreen };
