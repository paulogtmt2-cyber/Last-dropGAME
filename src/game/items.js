// Definições de itens coletáveis, pintura dos ícones (planos 2D, não são modelos 3D) e posicionamento determinístico.
import { mulberry32, fbm } from './math.js';
import { WORLD, pathX, riverDistance } from './terrain-data.js';
import { SPAWN } from './scatter.js';

export const ITEMS = Object.freeze({
  water: { id: 'water', name: 'Água', weight: 0.5, stack: 5, icon: 'drop', color: '#6cc3e8', use: { stamina: 35 }, desc: 'Recupera energia.' },
  ration: { id: 'ration', name: 'Ração', weight: 0.4, stack: 5, icon: 'grain', color: '#e3b45c', use: { stamina: 55 }, desc: 'Recupera bastante energia.' },
  fruit: { id: 'fruit', name: 'Fruta', weight: 0.2, stack: 8, icon: 'fruit', color: '#e8605a', use: { stamina: 20 }, desc: 'Um pouco de energia.' },
  bandage: { id: 'bandage', name: 'Bandagem', weight: 0.2, stack: 5, icon: 'cross', color: '#f0efe6', use: { health: 40 }, desc: 'Recupera vida.' },
  rope: { id: 'rope', name: 'Corda', weight: 1.2, stack: 2, icon: 'rope', color: '#c9a87a', use: null, desc: 'Útil para construções futuras.' },
  flint: { id: 'flint', name: 'Pederneira', weight: 0.3, stack: 3, icon: 'spark', color: '#c6d0d8', use: null, desc: 'Gera faíscas.' },
});

export function paintItemIcon(ctx, size, kind, color) {
  const c = size / 2;
  ctx.clearRect(0, 0, size, size);
  const g = ctx.createRadialGradient(c, c, 0, c, c, c);
  g.addColorStop(0, 'rgba(255,240,190,0.55)'); g.addColorStop(0.6, 'rgba(225,194,119,0.18)'); g.addColorStop(1, 'rgba(225,194,119,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = 'rgba(11,16,13,0.82)'; ctx.beginPath(); ctx.arc(c, c, size * 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = size * 0.025; ctx.strokeStyle = '#e1c277'; ctx.stroke();
  ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineCap = 'round';
  if (kind === 'drop') { ctx.beginPath(); ctx.moveTo(c, c - size * 0.17); ctx.quadraticCurveTo(c + size * 0.17, c + size * 0.02, c, c + size * 0.15); ctx.quadraticCurveTo(c - size * 0.17, c + size * 0.02, c, c - size * 0.17); ctx.fill(); }
  else if (kind === 'grain') { for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.ellipse(c + i * size * 0.07, c, size * 0.03, size * 0.12, i * 0.3, 0, Math.PI * 2); ctx.fill(); } }
  else if (kind === 'fruit') { ctx.beginPath(); ctx.arc(c, c + size * 0.02, size * 0.13, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#7bbf62'; ctx.lineWidth = size * 0.03; ctx.beginPath(); ctx.moveTo(c, c - size * 0.1); ctx.lineTo(c + size * 0.05, c - size * 0.17); ctx.stroke(); }
  else if (kind === 'cross') { ctx.lineWidth = size * 0.06; ctx.beginPath(); ctx.moveTo(c - size * 0.11, c); ctx.lineTo(c + size * 0.11, c); ctx.moveTo(c, c - size * 0.11); ctx.lineTo(c, c + size * 0.11); ctx.stroke(); }
  else if (kind === 'rope') { ctx.lineWidth = size * 0.035; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(c, c, size * (0.07 + i * 0.045), size * (0.05 + i * 0.03), 0.3, 0, Math.PI * 2); ctx.stroke(); } }
  else { ctx.lineWidth = size * 0.03; for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI; ctx.beginPath(); ctx.moveTo(c - Math.cos(a) * size * 0.14, c - Math.sin(a) * size * 0.14); ctx.lineTo(c + Math.cos(a) * size * 0.14, c + Math.sin(a) * size * 0.14); ctx.stroke(); } }
}

/** Posiciona itens em terreno firme (fora de água, caminho, obstáculos e do ponto de chegada). */
export function placeItems(field, obstacles, { count = 30, seed = 4242 } = {}) {
  const rng = mulberry32(seed), kinds = Object.keys(ITEMS), out = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 60) {
    const x = (rng() * 2 - 1) * 80, z = (rng() * 2 - 1) * 80;
    if (riverDistance(x, z) < 6 || field.slope(x, z) > 0.45) continue;
    if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 6) continue;
    if (obstacles.resolve(x, z, 0.9).x !== x || obstacles.resolve(x, z, 0.9).z !== z) continue; // colado em tronco/rocha
    if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 7)) continue;
    const nearPath = Math.abs(x - pathX(z)) < 6;
    const kind = kinds[Math.floor((nearPath ? rng() * 3 : fbm(x * 0.05, z * 0.05, { seed: 5 }) * kinds.length + rng()) % kinds.length)];
    out.push({ uid: `it${out.length}`, kind, x, z, y: field.sample(x, z) + 0.9 });
  }
  return out;
}
