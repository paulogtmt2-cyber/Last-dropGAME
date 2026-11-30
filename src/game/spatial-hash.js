import { clamp } from './math.js';

/**
 * Colisores em grade espacial: círculos (troncos, rochas) e caixas orientadas (paredes) com grupos
 * liga/desliga (portas). A API de círculos da v0.0.4 foi preservada (add/resolve/segmentFreeFraction).
 */
export class ObstacleHash {
  constructor(cell = 4) { this.cell = cell; this.map = new Map(); this.count = 0; this.groups = new Map(); }
  _key(cx, cz) { return (cx + 4096) * 8192 + (cz + 4096); }
  clear() { this.map.clear(); this.count = 0; }

  setGroupEnabled(name, on) { this.groups.set(name, !!on); }
  groupEnabled(name) { return !name || this.groups.get(name) !== false; }

  _insert(o, minX, minZ, maxX, maxZ) {
    const c = this.cell;
    for (let cx = Math.floor(minX / c); cx <= Math.floor(maxX / c); cx++) {
      for (let cz = Math.floor(minZ / c); cz <= Math.floor(maxZ / c); cz++) {
        const k = this._key(cx, cz);
        let list = this.map.get(k);
        if (!list) { list = []; this.map.set(k, list); }
        list.push(o);
      }
    }
    this.count++;
  }

  add(x, z, r, group = null) { this._insert({ type: 'circle', x, z, r, group }, x - r, z - r, x + r, z + r); }

  /** Caixa orientada: centro (x,z), meia-largura hw (eixo local u), meia-profundidade hd (eixo v), rotação yaw em radianos. */
  addBox(x, z, hw, hd, yaw = 0, group = null) {
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const ex = Math.abs(cos) * hw + Math.abs(sin) * hd, ez = Math.abs(sin) * hw + Math.abs(cos) * hd;
    this._insert({ type: 'box', x, z, hw, hd, cos, sin, group }, x - ex, z - ez, x + ex, z + ez);
  }

  /** Parede entre dois pontos com espessura (m). Uma casa = várias paredes com vãos nas portas. */
  addWall(x1, z1, x2, z2, thickness = 0.25, group = null) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 1e-4) return;
    this.addBox((x1 + x2) / 2, (z1 + z2) / 2, len / 2, thickness / 2, Math.atan2(z2 - z1, x2 - x1), group);
  }

  _pushOut(o, px, pz, radius) {
    if (o.type === 'circle') {
      const dx = px - o.x, dz = pz - o.z, min = o.r + radius, d2 = dx * dx + dz * dz;
      if (d2 >= min * min) return null;
      const d = Math.sqrt(d2) || 1e-4, push = min - d;
      return [(dx / d) * push, (dz / d) * push];
    }
    const dx = px - o.x, dz = pz - o.z;
    const lx = dx * o.cos + dz * o.sin, lz = -dx * o.sin + dz * o.cos;
    const qx = clamp(lx, -o.hw, o.hw), qz = clamp(lz, -o.hd, o.hd);
    const ex = lx - qx, ez = lz - qz, d2 = ex * ex + ez * ez;
    let pxl, pzl;
    if (d2 > 1e-10) {
      if (d2 >= radius * radius) return null;
      const d = Math.sqrt(d2), push = radius - d;
      pxl = (ex / d) * push; pzl = (ez / d) * push;
    } else { // centro dentro da caixa: sai pelo eixo de menor penetração
      const penX = o.hw + radius - Math.abs(lx), penZ = o.hd + radius - Math.abs(lz);
      if (penX < penZ) { pxl = Math.sign(lx || 1) * penX; pzl = 0; } else { pxl = 0; pzl = Math.sign(lz || 1) * penZ; }
    }
    return [pxl * o.cos - pzl * o.sin, pxl * o.sin + pzl * o.cos];
  }

  /** Empurra um círculo (x,z,raio) para fora de todos os obstáculos ativos. */
  resolve(x, z, radius) {
    let px = x, pz = z;
    const c = this.cell;
    for (let pass = 0; pass < 4; pass++) {
      let moved = false;
      const cx0 = Math.floor((px - radius) / c), cx1 = Math.floor((px + radius) / c);
      const cz0 = Math.floor((pz - radius) / c), cz1 = Math.floor((pz + radius) / c);
      for (let cx = cx0; cx <= cx1; cx++) {
        for (let cz = cz0; cz <= cz1; cz++) {
          const list = this.map.get(this._key(cx, cz));
          if (!list) continue;
          for (const o of list) {
            if (!this.groupEnabled(o.group)) continue;
            const push = this._pushOut(o, px, pz, radius);
            if (push) { px += push[0]; pz += push[1]; moved = true; }
          }
        }
      }
      if (!moved) break;
    }
    return { x: px, z: pz };
  }

  _blockedAt(x, z, pad) {
    const list = this.map.get(this._key(Math.floor(x / this.cell), Math.floor(z / this.cell)));
    if (!list) return false;
    for (const o of list) {
      if (!this.groupEnabled(o.group)) continue;
      if (o.type === 'circle') { const dx = x - o.x, dz = z - o.z, m = o.r + pad; if (dx * dx + dz * dz < m * m) return true; }
      else {
        const dx = x - o.x, dz = z - o.z, lx = dx * o.cos + dz * o.sin, lz = -dx * o.sin + dz * o.cos;
        if (Math.abs(lx) < o.hw + pad && Math.abs(lz) < o.hd + pad) return true;
      }
    }
    return false;
  }

  /** Fração [0,1] do segmento A→B livre de obstáculos (1 = livre). */
  segmentFreeFraction(ax, az, bx, bz, pad = 0.2) {
    const len = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(1, Math.ceil(len / 0.3));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      if (this._blockedAt(ax + (bx - ax) * t, az + (bz - az) * t, pad)) return clamp((s - 1) / steps, 0, 1);
    }
    return 1;
  }
}
