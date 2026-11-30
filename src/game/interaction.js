// Interação contextual: acha o interagível mais próximo e executa a ação (puro; objetos injetados).
const ITEM_RANGE = 1.9;

/** doors: Door[]; items: [{uid,kind,x,z}] ainda no chão; inventory/itemDefs para validar espaço. */
export function findInteractable(player, { doors = [], items = [], inventory, itemDefs }) {
  let best = null;
  const consider = (cand) => { if (!best || cand.dist < best.dist) best = cand; };
  for (const d of doors) {
    const dist = Math.hypot(player.x - d.x, player.z - d.z);
    if (dist <= d.r) consider({ kind: 'door', target: d, dist, prompt: d.open ? 'Fechar porta' : 'Abrir porta' });
  }
  for (const it of items) {
    const dist = Math.hypot(player.x - it.x, player.z - it.z);
    if (dist <= ITEM_RANGE) {
      const fits = inventory.capacityFor(it.kind, 1) > 0;
      consider({ kind: 'item', target: it, dist, prompt: fits ? `Pegar ${itemDefs[it.kind].name}` : 'Mochila cheia', disabled: !fits });
    }
  }
  return best;
}

/** Executa. Retorna { type, ... } descrevendo o que aconteceu (para áudio/HUD/XP). */
export function interact(cand, player, { inventory }) {
  if (!cand || cand.disabled) return { type: cand ? 'blocked' : 'none' };
  if (cand.kind === 'door') { const changed = cand.target.toggle(player); return { type: changed ? (cand.target.open ? 'door-open' : 'door-close') : 'door-blocked' }; }
  const left = inventory.add(cand.target.kind, 1);
  return left === 0 ? { type: 'pickup', uid: cand.target.uid, kind: cand.target.kind } : { type: 'blocked' };
}
