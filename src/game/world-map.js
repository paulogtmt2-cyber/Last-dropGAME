// Mapa geral de Nova Aurora (2.000 × 2.000 m): oceano, costa, praias, montanhas, rio, estradas, pontes/vaus, regiões, destino e jogador.
// Desenho 2D com transformação de visão (zoom/pan). Conceitual fora da Clareira; dentro dela rio e estrada vêm do terreno 3D.
import { REGIONS, ROADS, MAP_RIVER, MAP_SIZE, COAST, MOUNTAINS, BEACH_REGIONS, CROSSINGS, CLAREIRA_ORIGIN, localToGlobal } from './regions.js';
import { WORLD } from './terrain-data.js';
import { clamp } from './math.js';

export const MIN_SCALE = (size) => size / MAP_SIZE;
export const MAX_SCALE = (size) => size / 160;
export const fitView = () => ({ cx: MAP_SIZE / 2, cz: MAP_SIZE / 2, scale: 0 }); // scale 0 = "ajustar à tela"

export function normalizeView(v, size) {
  const min = MIN_SCALE(size), scale = clamp(v.scale || min, min, MAX_SCALE(size)), half = size / 2 / scale;
  const cx = half >= MAP_SIZE / 2 ? MAP_SIZE / 2 : clamp(v.cx, half, MAP_SIZE - half), cz = half >= MAP_SIZE / 2 ? MAP_SIZE / 2 : clamp(v.cz, half, MAP_SIZE - half);
  return { cx, cz, scale };
}
export const worldToScreen = (v, size, x, z) => [(x - v.cx) * v.scale + size / 2, size / 2 - (z - v.cz) * v.scale];
export const screenToWorld = (v, size, sx, sy) => [(sx - size / 2) / v.scale + v.cx, (size / 2 - sy) / v.scale + v.cz];
/** Zoom mantendo o ponto sob o dedo/cursor fixo. */
export function zoomAt(v, size, sx, sy, factor) {
  const [wx, wz] = screenToWorld(v, size, sx, sy), scale = clamp(v.scale * factor, MIN_SCALE(size), MAX_SCALE(size));
  return normalizeView({ scale, cx: wx - (sx - size / 2) / scale, cz: wz + (sy - size / 2) / scale }, size);
}

export function drawWorldMap(ctx, size, { view = null, player = null, yaw = 0, dest = null } = {}) {
  const v = normalizeView(view || fitView(), size), P = (x, z) => worldToScreen(v, size, x, z), k = v.scale;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = '#1a2a1e'; ctx.fillRect(0, 0, size, size);
  // terra com leve variação
  const land = ctx.createLinearGradient(0, 0, size, size); land.addColorStop(0, '#1e3323'); land.addColorStop(1, '#27391f');
  ctx.fillStyle = land; ctx.fillRect(0, 0, size, size);
  // oceano (polígono costa → borda leste)
  ctx.beginPath(); COAST.forEach(([x, z], i) => { const [sx, sy] = P(x, z); if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy); });
  const e1 = P(MAP_SIZE + 400, 0), e2 = P(MAP_SIZE + 400, MAP_SIZE); ctx.lineTo(e1[0], e1[1]); ctx.lineTo(e2[0], e2[1]); ctx.closePath();
  ctx.fillStyle = '#17374a'; ctx.fill(); ctx.strokeStyle = '#4aa3c9'; ctx.lineWidth = 2; ctx.stroke();
  // praias (faixas de areia na costa, junto às regiões litorâneas)
  ctx.strokeStyle = '#d9c38a'; ctx.lineWidth = Math.max(3, 14 * k); ctx.lineCap = 'round';
  for (const id of BEACH_REGIONS) {
    const r = REGIONS.find((x) => x.id === id), z0 = r.center[1] + r.diameter / 2, z1 = r.center[1] - r.diameter / 2;
    ctx.beginPath(); let first = true;
    for (let i = 0; i < COAST.length - 1; i++) { const a = COAST[i], b = COAST[i + 1]; if (b[1] > z0 || a[1] < z1) continue; const [sx, sy] = P(a[0] - 8, a[1]); const [tx, ty] = P(b[0] - 8, b[1]); if (first) { ctx.moveTo(sx, sy); first = false; } ctx.lineTo(tx, ty); }
    ctx.stroke();
  }
  // regiões
  for (const r of REGIONS) {
    const built = r.status !== 'planejada', [sx, sy] = P(r.center[0], r.center[1]);
    ctx.beginPath(); ctx.arc(sx, sy, (r.diameter / 2) * k, 0, Math.PI * 2);
    ctx.fillStyle = built ? 'rgba(225,194,119,0.2)' : 'rgba(255,255,255,0.05)'; ctx.fill();
    ctx.strokeStyle = built ? '#e1c277' : 'rgba(255,255,255,0.25)'; ctx.lineWidth = built ? 2 : 1; ctx.setLineDash(built ? [] : [5, 5]); ctx.stroke(); ctx.setLineDash([]);
  }
  // montanhas
  for (const m of MOUNTAINS) {
    const [sx, sy] = P(m.x, m.z), w = m.r * k, h = m.r * k * 0.85;
    ctx.fillStyle = '#586166'; ctx.beginPath(); ctx.moveTo(sx - w, sy + h * 0.4); ctx.lineTo(sx - w * 0.2, sy - h); ctx.lineTo(sx + w * 0.25, sy - h * 0.55); ctx.lineTo(sx + w * 0.55, sy - h * 0.85); ctx.lineTo(sx + w, sy + h * 0.4); ctx.closePath(); ctx.fill();
    if (m.h > 250) { ctx.fillStyle = '#eef3f5'; ctx.beginPath(); ctx.moveTo(sx - w * 0.2, sy - h); ctx.lineTo(sx - w * 0.4, sy - h * 0.55); ctx.lineTo(sx, sy - h * 0.62); ctx.lineTo(sx + w * 0.25, sy - h * 0.55); ctx.closePath(); ctx.fill(); }
  }
  // rio
  ctx.strokeStyle = '#4aa3c9'; ctx.lineWidth = Math.max(2, 9 * k); ctx.lineJoin = 'round'; ctx.beginPath();
  MAP_RIVER.forEach(([x, z], i) => { const [sx, sy] = P(x, z); if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy); }); ctx.stroke();
  // estradas
  for (const road of ROADS) {
    ctx.strokeStyle = road.type === 'terra' ? '#b08a56' : '#e4dfcd'; ctx.lineWidth = Math.max(1.5, (road.type === 'terra' ? 5 : 8) * k); ctx.setLineDash(road.type === 'terra' ? [6, 5] : []);
    ctx.beginPath(); road.points.forEach(([x, z], i) => { const [sx, sy] = P(x, z); if (i) ctx.lineTo(sx, sy); else ctx.moveTo(sx, sy); }); ctx.stroke();
  }
  ctx.setLineDash([]);
  // pontes e vaus
  for (const c of CROSSINGS) {
    const [sx, sy] = P(c.x, c.z); ctx.fillStyle = c.kind === 'ponte' ? '#f1d58a' : '#7fd0ff'; ctx.strokeStyle = '#0a0f0c'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.rect(sx - 5, sy - 5, 10, 10); ctx.fill(); ctx.stroke();
  }
  // recorte jogável (Clareira)
  { const [ax, ay] = P(CLAREIRA_ORIGIN.x - WORLD.playHalf, CLAREIRA_ORIGIN.z + WORLD.playHalf); ctx.strokeStyle = '#f6e3a8'; ctx.lineWidth = 1.5; ctx.strokeRect(ax, ay, WORLD.playHalf * 2 * k, WORLD.playHalf * 2 * k); }
  // nomes e cidades
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const r of REGIONS) {
    const [sx, sy] = P(r.center[0], r.center[1]), big = r.buildingsTarget >= 14, built = r.status !== 'planejada';
    ctx.fillStyle = built ? '#f6e3a8' : '#e9e5d3'; ctx.strokeStyle = 'rgba(0,0,0,.65)';
    ctx.beginPath(); ctx.arc(sx, sy - 12, big ? 5 : 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.font = `${built ? 'bold ' : ''}${Math.round(clamp(size * 0.024, 10, 15))}px system-ui, sans-serif`; ctx.lineWidth = 3; ctx.strokeText(r.name, sx, sy + 2); ctx.fillText(r.name, sx, sy + 2);
  }
  // destino
  if (dest) { const [sx, sy] = P(dest.x, dest.z); ctx.fillStyle = '#ff6b4a'; ctx.strokeStyle = '#2b0f09'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - 8, sy - 20); ctx.lineTo(sx + 8, sy - 20); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(sx, sy - 24, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  // jogador em tempo real
  if (player) {
    const g = localToGlobal(player.x, player.z), [sx, sy] = P(g.x, g.z);
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(yaw); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#111'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(8, 9); ctx.lineTo(0, 4); ctx.lineTo(-8, 9); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  // escala e norte
  const meters = k > 0.6 ? 100 : k > 0.25 ? 250 : 500, len = meters * k;
  ctx.strokeStyle = '#f1efe6'; ctx.fillStyle = '#f1efe6'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(14, size - 16); ctx.lineTo(14 + len, size - 16); ctx.moveTo(14, size - 21); ctx.lineTo(14, size - 11); ctx.moveTo(14 + len, size - 21); ctx.lineTo(14 + len, size - 11); ctx.stroke();
  ctx.font = '11px system-ui'; ctx.textAlign = 'left'; ctx.fillText(`${meters} m`, 18 + len, size - 17);
  ctx.textAlign = 'center'; ctx.font = 'bold 13px system-ui'; ctx.fillText('N ▲', size - 24, 18);
}
