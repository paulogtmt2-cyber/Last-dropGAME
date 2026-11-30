// Portas interativas e transformação de colisores de construções (puros; o nó 3D é injetado).
export function transformCollider(c, placement, scale = 1) {
  const yaw = ((placement.yawDeg || 0) * Math.PI) / 180, cos = Math.cos(yaw), sin = Math.sin(yaw);
  const tx = (x, z) => [placement.x + (x * cos + z * sin) * scale, placement.z + (-x * sin + z * cos) * scale];
  if (c.type === 'wall') { const [x1, z1] = tx(c.x1, c.z1), [x2, z2] = tx(c.x2, c.z2); return { type: 'wall', x1, z1, x2, z2, t: (c.t || 0.25) * scale, group: c.group || null }; }
  if (c.type === 'box') { const [x, z] = tx(c.x, c.z); return { type: 'box', x, z, hw: (c.w / 2) * scale, hd: (c.d / 2) * scale, yaw: yaw + ((c.yawDeg || 0) * Math.PI) / 180, group: c.group || null }; }
  const [x, z] = tx(c.x, c.z); return { type: 'circle', x, z, r: c.r * scale, group: c.group || null };
}

export function addColliderTo(obstacles, c) {
  if (c.type === 'wall') obstacles.addWall(c.x1, c.z1, c.x2, c.z2, c.t, c.group);
  else if (c.type === 'box') obstacles.addBox(c.x, c.z, c.hw, c.hd, c.yaw, c.group);
  else obstacles.add(c.x, c.z, c.r, c.group);
}

export class Door {
  /** def: { id, x, z, r, openYawDeg, group } já em coordenadas do mundo; node: TransformNode da folha (opcional). */
  constructor(def, node, obstacles) {
    Object.assign(this, { id: def.id, x: def.x, z: def.z, r: def.r || 2, group: def.group || def.id, node, obstacles });
    this.baseYaw = node ? node.rotation.y : 0; this.openYaw = ((def.openYawDeg ?? 95) * Math.PI) / 180;
    this.open = false; this.t = 0; this.blocked = false;
    obstacles.setGroupEnabled(this.group, true);
  }
  /** Fechar é recusado se o jogador estiver no vão. Retorna true se mudou de estado. */
  toggle(player) {
    if (this.open && player && Math.hypot(player.x - this.x, player.z - this.z) < 0.9) { this.blocked = true; return false; }
    this.blocked = false; this.open = !this.open;
    if (this.open) this.obstacles.setGroupEnabled(this.group, false); // passagem livre assim que começa a abrir
    return true;
  }
  update(dt) {
    const goal = this.open ? 1 : 0; this.t += Math.sign(goal - this.t) * Math.min(Math.abs(goal - this.t), dt * 2.2);
    if (this.node) this.node.rotation.y = this.baseYaw + this.openYaw * (this.t * this.t * (3 - 2 * this.t));
    if (!this.open && this.t < 0.02) this.obstacles.setGroupEnabled(this.group, true);
  }
}
