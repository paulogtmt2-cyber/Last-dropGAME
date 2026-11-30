// Arquitetura das 18 regiões de Nova Aurora (2.000 × 2.000 m): dados, estradas, rio, pontos de interesse e carregamento por região.
// Coordenadas globais: X = leste, Z = norte, origem no canto sudoeste (docs/MAP_DESIGN.md). Só Vale Rubi tem conteúdo (recorte "Clareira").
import { WORLD, pathX, riverX, riverDistance } from './terrain-data.js';

export const MAP_SIZE = 2000;
const R = (id, name, x, z, d, biome, buildings, status = 'planejada') => ({ id, name, center: [x, z], diameter: d, biome, buildingsTarget: buildings, status });
export const REGIONS = Object.freeze([
  R('porto-atlantico', 'Porto Atlântico', 1650, 700, 380, 'porto', 18), R('pico-tita', 'Pico Titã', 900, 1800, 350, 'montanha', 5),
  R('serra-nevada', 'Serra Nevada', 350, 1750, 450, 'neve', 6), R('aeroporto-horizon', 'Aeroporto Horizon', 1150, 330, 420, 'planicie', 10),
  R('praia-dourada', 'Praia Dourada', 1700, 1450, 350, 'praia', 8), R('vale-rubi', 'Vale Rubi', 850, 1350, 450, 'vale', 16, 'recorte jogável (Clareira Rubi)'),
  R('vila-aurora', 'Vila Aurora', 1300, 1300, 300, 'vila', 14), R('costa-azul', 'Costa Azul', 1650, 1100, 350, 'litoral', 14),
  R('cidade-nexus', 'Cidade Nexus', 1350, 850, 450, 'metropole', 30), R('distrito-central', 'Distrito Central', 1000, 1000, 400, 'historico', 25),
  R('vila-esmeralda', 'Vila Esmeralda', 300, 800, 320, 'lago', 10), R('floresta-sombria', 'Floresta Sombria', 300, 1250, 450, 'floresta', 6),
  R('fazenda-imperial', 'Fazenda Imperial', 1350, 1700, 420, 'campo', 10), R('complexo-industrial', 'Complexo Industrial', 800, 650, 400, 'industrial', 18),
  R('vila-esperanca', 'Vila Esperança', 400, 400, 320, 'comunidade', 12), R('cidade-solaris', 'Cidade Solaris', 700, 200, 400, 'solar', 22),
  R('baia-perdida', 'Baía Perdida', 1650, 200, 350, 'baia', 8), R('vila-do-farol', 'Vila do Farol', 1750, 1850, 300, 'cabo', 6),
]);
export const regionById = (id) => REGIONS.find((r) => r.id === id) || null;
const C = (id) => regionById(id).center;

// Trechos dentro da Clareira (±84 m) vêm do próprio terreno 3D: o mapa e o terreno usam a mesma linha de rio e de estrada.
const CL = { x: C('vale-rubi')[0], z: C('vale-rubi')[1] };
const clSamples = (fn, from, to, step) => { const out = []; for (let z = from; (step < 0 ? z >= to : z <= to); z += step) out.push([CL.x + fn(z), CL.z + z]); return out; };
const CLAREIRA_ROAD = clSamples(pathX, 84, -84, -21), CLAREIRA_RIVER = clSamples(riverX, 84, -84, -12);

export const ROADS = Object.freeze([
  { name: 'Rodovia Atlântica', type: 'asfalto', points: [C('vila-do-farol'), C('praia-dourada'), C('costa-azul'), C('porto-atlantico'), C('baia-perdida')] },
  { name: 'Rodovia Central', type: 'asfalto', points: [C('vila-esperanca'), C('vila-esmeralda'), [650, 950], C('distrito-central'), C('cidade-nexus'), C('porto-atlantico')] },
  { name: 'Estrada do Vale', type: 'asfalto', points: [C('pico-tita'), [885, 1580], ...CLAREIRA_ROAD, C('distrito-central'), C('complexo-industrial'), C('cidade-solaris')] },
  { name: 'Estrada Aurora', type: 'asfalto', points: [CLAREIRA_ROAD[0], [1050, 1420], C('vila-aurora'), C('fazenda-imperial')] },
  { name: 'Ramal Costa', type: 'asfalto', points: [C('vila-aurora'), C('costa-azul')] },
  { name: 'Via Sul', type: 'asfalto', points: [C('cidade-solaris'), C('aeroporto-horizon'), C('baia-perdida')] },
  { name: 'Trilha da Serra', type: 'terra', points: [C('serra-nevada'), C('floresta-sombria'), C('vila-esmeralda')] },
]);
export const MAP_RIVER = Object.freeze([[900, 1700], [890, 1560], ...CLAREIRA_RIVER, [1100, 1250], [1300, 1250], [1500, 1150], [1700, 1100], [1890, 1080]]);
/** Linha de costa (oceano a leste). Todo centro de região fica em terra (testado). */
export const COAST = Object.freeze([[1975, 2000], [1960, 1850], [1935, 1650], [1925, 1450], [1920, 1250], [1915, 1050], [1905, 850], [1915, 650], [1885, 450], [1870, 250], [1885, 100], [1900, 0]]);
export const coastX = (z) => { for (let i = 0; i < COAST.length - 1; i++) { const a = COAST[i], b = COAST[i + 1]; if (z <= a[1] && z >= b[1]) return a[0] + ((b[0] - a[0]) * (a[1] - z)) / (a[1] - b[1]); } return COAST[COAST.length - 1][0]; };
export const MOUNTAINS = Object.freeze([
  { name: 'Pico Titã', x: 900, z: 1830, r: 120, h: 420 }, { name: 'Serra Nevada', x: 330, z: 1800, r: 190, h: 380 }, { name: 'Serra Nevada (leste)', x: 560, z: 1740, r: 110, h: 300 },
  { name: 'Colinas do Farol', x: 1700, z: 1900, r: 70, h: 160 },
]);
/** Trechos de praia (ids de região costeira). */
export const BEACH_REGIONS = Object.freeze(['praia-dourada', 'costa-azul', 'baia-perdida', 'vila-do-farol']);

function segHit(a, b, c, d) {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + t * r[0], a[1] + t * r[1]] : null;
}
/** Pontes (asfalto) e vaus (terra ou dentro da Clareira) onde estradas cruzam o rio. Calculado, não desenhado à mão. */
export function computeCrossings(roads = ROADS, river = MAP_RIVER) {
  const out = [];
  for (const road of roads) for (let i = 0; i < road.points.length - 1; i++) for (let j = 0; j < river.length - 1; j++) {
    const h = segHit(road.points[i], road.points[i + 1], river[j], river[j + 1]); if (!h) continue;
    if (out.some((o) => Math.hypot(o.x - h[0], o.z - h[1]) < 40)) continue;
    const inClareira = Math.abs(h[0] - CL.x) < 110 && Math.abs(h[1] - CL.z) < 110;
    out.push({ x: h[0], z: h[1], road: road.name, kind: road.type === 'terra' || inClareira ? 'vau' : 'ponte' });
  }
  return out;
}
export const CROSSINGS = Object.freeze(computeCrossings());

// ---- Conversão entre o espaço local da Clareira (±110 m) e o espaço global de Nova Aurora ----
export const CLAREIRA_ORIGIN = Object.freeze({ x: C('vale-rubi')[0], z: C('vale-rubi')[1] });
export const localToGlobal = (x, z) => ({ x: CLAREIRA_ORIGIN.x + x, z: CLAREIRA_ORIGIN.z + z });
export const globalToLocal = (x, z) => ({ x: x - CLAREIRA_ORIGIN.x, z: z - CLAREIRA_ORIGIN.z });

/** Região que contém o ponto global (a de menor distância relativa ao raio), ou null. */
export function regionAt(gx, gz) {
  let best = null, bestK = 1;
  for (const r of REGIONS) {
    const k = Math.hypot(gx - r.center[0], gz - r.center[1]) / (r.diameter / 2);
    if (k < bestK) { bestK = k; best = r; }
  }
  return best;
}
export function nearestRegion(gx, gz) {
  let best = null, bd = Infinity;
  for (const r of REGIONS) { const d = Math.hypot(gx - r.center[0], gz - r.center[1]); if (d < bd) { bd = d; best = r; } }
  return { region: best, distance: bd };
}

/**
 * Pontos de interesse derivados do próprio terreno (coordenadas locais da Clareira).
 * Vau = onde o caminho cruza o rio; Mirante = ponto mais alto de inclinação suave dentro da área jogável.
 */
export function computePOIs(field) {
  let ford = { z: 0, d: Infinity };
  for (let z = -80; z <= 80; z += 1) { const d = Math.abs(pathX(z) - riverX(z)); if (d < ford.d) ford = { z, d }; }
  let top = { x: 0, z: 0, h: -Infinity };
  for (let x = -70; x <= 70; x += 3) for (let z = -70; z <= 70; z += 3) {
    if (riverDistance(x, z) < 12 || Math.abs(x - pathX(z)) < 4 || field.slope(x, z) > 0.4) continue;
    const h = field.sample(x, z); if (h > top.h) top = { x, z, h };
  }
  return [
    { id: 'chegada', name: 'Ponto de chegada', x: pathX(WORLD.spawnZ) - 2.5, z: WORLD.spawnZ, icon: 'flag' },
    { id: 'vau', name: 'Vau do rio', x: (pathX(ford.z) + riverX(ford.z)) / 2, z: ford.z, icon: 'water' },
    { id: 'mirante', name: 'Mirante', x: top.x, z: top.z, icon: 'eye' },
  ];
}

/**
 * Carregamento por região com histerese. builders: { [regionId]: { load():Promise, unload():void } }.
 * Regiões sem builder ficam em 'sem-conteudo' (não existem ainda). Pura: não toca no Babylon.
 */
export class RegionManager {
  constructor({ regions = REGIONS, builders = {}, loadMargin = 150, unloadMargin = 260, onChange = () => {} } = {}) {
    this.regions = regions; this.builders = builders; this.loadMargin = loadMargin; this.unloadMargin = unloadMargin; this.onChange = onChange;
    this.state = new Map(regions.map((r) => [r.id, builders[r.id] ? 'descarregada' : 'sem-conteudo']));
  }
  stateOf(id) { return this.state.get(id); }
  _set(id, s) { this.state.set(id, s); this.onChange(id, s); }
  /** Chamar com a posição global do jogador. Retorna ids que mudaram de estado neste passo. */
  update(gx, gz) {
    const changed = [];
    for (const r of this.regions) {
      const b = this.builders[r.id]; if (!b) continue;
      const d = Math.hypot(gx - r.center[0], gz - r.center[1]), st = this.state.get(r.id), rad = r.diameter / 2;
      if (st === 'descarregada' && d < rad + this.loadMargin) {
        this._set(r.id, 'carregando'); changed.push(r.id);
        Promise.resolve(b.load()).then(() => this._set(r.id, 'carregada'), () => this._set(r.id, 'erro'));
      } else if (st === 'carregada' && d > rad + this.unloadMargin) {
        b.unload(); this._set(r.id, 'descarregada'); changed.push(r.id);
      }
    }
    return changed;
  }
}
