// Dados do terreno da Clareira Rubi (puros). Convenção do mapa Nova Aurora: X = leste, Z = norte, Y = altura (metros).
import { fbm, smoothstep, lerp, clamp } from './math.js';

export const WORLD = Object.freeze({
  size: 220, half: 110, playHalf: 96, gridStep: 0.75, waterHalfWidth: 6.5, riverZMin: -84, riverZMax: 84, spawnZ: -70,
});

export const riverX = (z) => -24 + 17 * Math.sin(z * 0.026) + 6 * Math.sin(z * 0.071 + 1.3);
export const pathX = (z) => 20 + 11 * Math.sin(z * 0.038 + 0.6);

function baseHeight(x, z) {
  const hills = (fbm(x * 0.011, z * 0.011, { octaves: 4, seed: 7 }) - 0.5) * 2;
  const ridge = (fbm(x * 0.03 + 40, z * 0.03 - 17, { octaves: 3, seed: 13 }) - 0.5) * 2;
  const micro = fbm(x * 0.25, z * 0.25, { octaves: 2, seed: 23 }) * 0.35;
  return hills * 7.5 + ridge * 1.6 + micro;
}

/** Altura analítica (sem cache). O leito do rio é escavado em torno da linha central. */
export function rawHeight(x, z) {
  const base = baseHeight(x, z);
  const rx = riverX(z);
  const d = Math.abs(x - rx);
  const hc = baseHeight(rx, z);
  const valley = hc - 1.4 + 1.7 * smoothstep(3.1, 9, d);
  let h = lerp(valley, base, smoothstep(6, 26, d));
  const edge = smoothstep(86, 108, Math.max(Math.abs(x), Math.abs(z)));
  h += edge * (22 + 14 * fbm(x * 0.05, z * 0.05, { octaves: 2, seed: 31 }));
  return h;
}

/** Altura da superfície da água em z (acompanha o leito). */
export const waterLevel = (z) => baseHeight(riverX(z), z) - 0.85;

export const riverDistance = (x, z) => Math.abs(x - riverX(z));
export const inWater = (x, z) => z > WORLD.riverZMin && z < WORLD.riverZMax && riverDistance(x, z) < 4.6;

/** Grade de alturas pré-calculada com amostragem bilinear (consultas por quadro rápidas). */
export class HeightField {
  constructor(step = WORLD.gridStep, fn = rawHeight) {
    this.step = step;
    this.half = WORLD.half;
    this.n = Math.round(WORLD.size / step) + 1;
    this.data = new Float32Array(this.n * this.n);
    for (let j = 0; j < this.n; j++) {
      const z = -this.half + j * step;
      for (let i = 0; i < this.n; i++) this.data[j * this.n + i] = fn(-this.half + i * step, z);
    }
  }
  sample(x, z) {
    const fx = clamp((x + this.half) / this.step, 0, this.n - 1.001);
    const fz = clamp((z + this.half) / this.step, 0, this.n - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, n = this.n, d = this.data;
    const a = d[j * n + i], b = d[j * n + i + 1], c = d[(j + 1) * n + i], e = d[(j + 1) * n + i + 1];
    return lerp(lerp(a, b, u), lerp(c, e, u), v);
  }
  /** Normal unitária por diferenças centrais. */
  normal(x, z, eps = 0.6) {
    const dx = (this.sample(x + eps, z) - this.sample(x - eps, z)) / (2 * eps);
    const dz = (this.sample(x, z + eps) - this.sample(x, z - eps)) / (2 * eps);
    const l = Math.hypot(dx, 1, dz);
    return [-dx / l, 1 / l, -dz / l];
  }
  /** Inclinação como tangente (0 = plano, 1 = 45°). */
  slope(x, z, eps = 0.6) {
    const dx = (this.sample(x + eps, z) - this.sample(x - eps, z)) / (2 * eps);
    const dz = (this.sample(x, z + eps) - this.sample(x, z - eps)) / (2 * eps);
    return Math.hypot(dx, dz);
  }
}

/**
 * Pesos de superfície por célula da grade: terra (caminho), rocha, margem do rio, vigor da grama e oclusão.
 * Retorna canais Float32Array alinhados à grade do HeightField.
 */
export function buildSurfaceGrid(field) {
  const n = field.n, N = n * n;
  const ch = { dirt: new Float32Array(N), rock: new Float32Array(N), bank: new Float32Array(N), lush: new Float32Array(N), ao: new Float32Array(N) };
  for (let j = 0; j < n; j++) {
    const z = -field.half + j * field.step;
    for (let i = 0; i < n; i++) {
      const x = -field.half + i * field.step, k = j * n + i;
      const slope = field.slope(x, z);
      const dPath = Math.abs(x - pathX(z));
      const dRiver = riverDistance(x, z);
      const wob = fbm(x * 0.4, z * 0.4, { octaves: 2, seed: 41 });
      ch.dirt[k] = (1 - smoothstep(1.3 + wob * 0.8, 2.9 + wob * 1.2, dPath)) * 0.95 + smoothstep(0.62, 0.8, fbm(x * 0.09, z * 0.09, { seed: 53 })) * 0.35;
      ch.rock[k] = clamp(smoothstep(0.42, 0.78, slope) + smoothstep(88, 106, Math.max(Math.abs(x), Math.abs(z))) * 0.9, 0, 1);
      ch.bank[k] = 1 - smoothstep(4.2, 9.5, dRiver);
      ch.lush[k] = clamp(fbm(x * 0.035, z * 0.035, { octaves: 3, seed: 61 }) * 1.25 + (1 - smoothstep(4, 30, dRiver)) * 0.25, 0, 1);
      const avg = (field.sample(x + 1.5, z) + field.sample(x - 1.5, z) + field.sample(x, z + 1.5) + field.sample(x, z - 1.5)) / 4;
      ch.ao[k] = clamp(1 + (avg - field.data[k]) * 0.28, 0.6, 1.15);
    }
  }
  return ch;
}

/** Amostra bilinear de um canal da grade de superfície. */
export function sampleChannel(field, channel, x, z) {
  const n = field.n;
  const fx = clamp((x + field.half) / field.step, 0, n - 1.001), fz = clamp((z + field.half) / field.step, 0, n - 1.001);
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
  return lerp(lerp(channel[j * n + i], channel[j * n + i + 1], u), lerp(channel[(j + 1) * n + i], channel[(j + 1) * n + i + 1], u), v);
}
