// Mochila (pura): espaços, empilhamento, peso máximo, uso de itens. Persistência com validação.
import { ITEMS } from './items.js';

export const INVENTORY_KEY = 'ld-inventory';

export class Inventory {
  constructor({ slots = 8, maxWeight = 12 } = {}) { this.slots = slots; this.maxWeight = maxWeight; this.items = new Array(slots).fill(null); this.listeners = new Set(); }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  _emit() { for (const fn of this.listeners) fn(this); }
  get weight() { return this.items.reduce((a, s) => a + (s ? ITEMS[s.id].weight * s.qty : 0), 0); }
  count(id) { return this.items.reduce((a, s) => a + (s && s.id === id ? s.qty : 0), 0); }
  /** Quanto cabe de `qty` unidades (por peso e por espaço). */
  capacityFor(id, qty = 1) {
    const def = ITEMS[id]; if (!def) return 0;
    let fit = 0, free = this.maxWeight - this.weight;
    const room = (u) => Math.min(u, Math.floor((free + 1e-9) / def.weight));
    let remaining = qty;
    for (const s of this.items) if (s && s.id === id && remaining > 0) { const n = Math.min(def.stack - s.qty, remaining, room(remaining)); fit += n; free -= n * def.weight; remaining -= n; }
    for (const s of this.items) if (!s && remaining > 0) { const n = Math.min(def.stack, remaining, room(remaining)); fit += n; free -= n * def.weight; remaining -= n; }
    return fit;
  }
  /** Retorna quantas unidades NÃO couberam. */
  add(id, qty = 1) {
    const def = ITEMS[id]; if (!def) throw new Error('Item desconhecido: ' + id);
    let n = this.capacityFor(id, qty), left = qty - n, added = n;
    for (const s of this.items) { if (n <= 0) break; if (s && s.id === id && s.qty < def.stack) { const k = Math.min(def.stack - s.qty, n); s.qty += k; n -= k; } }
    for (let i = 0; i < this.items.length && n > 0; i++) if (!this.items[i]) { const k = Math.min(def.stack, n); this.items[i] = { id, qty: k }; n -= k; }
    if (added) this._emit();
    return left;
  }
  remove(index, qty = 1) {
    const s = this.items[index]; if (!s) return false;
    s.qty -= qty; if (s.qty <= 0) this.items[index] = null;
    this._emit(); return true;
  }
  /** Usa um item da posição; aplica efeito via callback. Retorna o efeito aplicado ou null. */
  use(index, apply) {
    const s = this.items[index]; if (!s) return null;
    const def = ITEMS[s.id]; if (!def.use) return null;
    apply(def.use); this.remove(index, 1); return def.use;
  }
  toJSON() { return { slots: this.slots, maxWeight: this.maxWeight, items: this.items }; }
  static fromJSON(raw) {
    const inv = new Inventory();
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.items)) return inv;
    inv.items = new Array(inv.slots).fill(null);
    raw.items.slice(0, inv.slots).forEach((s, i) => { if (s && ITEMS[s.id] && Number.isInteger(s.qty) && s.qty > 0) inv.items[i] = { id: s.id, qty: Math.min(s.qty, ITEMS[s.id].stack) }; });
    return inv;
  }
}
