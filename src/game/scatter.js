// Distribuição determinística de vegetação e rochas por regras (relevo, caminho, rio, bosques). Pura.
import { mulberry32, fbm, smoothstep } from './math.js';
import { WORLD, pathX, riverDistance, sampleChannel } from './terrain-data.js';

export const SPAWN = Object.freeze({ x: pathX(WORLD.spawnZ) - 2.5, z: WORLD.spawnZ });

/**
 * Cada item recebe `r` em [0,1): só aparece se r < densidade do perfil de qualidade.
 * Assim os perfis mostram subconjuntos coerentes do mesmo mundo.
 */
export function scatterWorld(field, surf, seed = 2026) {
  const rng = mulberry32(seed);
  const half = WORLD.half - 6;
  const out = { trees: [], rocks: [], bushes: [], tufts: [] };
  const free = (x, z, riverMin, pathMin) => Math.hypot(x - SPAWN.x, z - SPAWN.z) > 8 && riverDistance(x, z) > riverMin && Math.abs(x - pathX(z)) > pathMin;

  for (let cz = -half; cz < half; cz += 6) {
    for (let cx = -half; cx < half; cx += 6) {
      const x = cx + rng() * 6, z = cz + rng() * 6;
      const slope = field.slope(x, z), rock = sampleChannel(field, surf.rock, x, z);
      if (!free(x, z, 8, 3.6) || slope > 0.5 || rock > 0.45) { rng(); rng(); rng(); continue; }
      const forest = smoothstep(0.42, 0.64, fbm(x * 0.022, z * 0.022, { octaves: 3, seed: 71 }));
      if (rng() < forest * 0.92 + 0.07) {
        const y = field.sample(x, z), conifer = y > 7 || rock > 0.2 || fbm(x * 0.03, z * 0.03, { seed: 83 }) > 0.62;
        out.trees.push({ x, z, y, species: conifer ? 'conifer' : 'broadleaf', variant: Math.floor(rng() * (conifer ? 2 : 3)), scale: 0.8 + rng() * 0.55, rot: rng() * 6.283, r: rng() });
      } else { rng(); rng(); rng(); rng(); }
    }
  }
  for (let cz = -half; cz < half; cz += 8) {
    for (let cx = -half; cx < half; cx += 8) {
      const x = cx + rng() * 8, z = cz + rng() * 8;
      const rock = sampleChannel(field, surf.rock, x, z), slope = field.slope(x, z);
      const chance = Math.min(0.4, 0.07 + rock * 0.3 + slope * 0.2);
      if (!free(x, z, 3.2, 2.2) || rng() > chance) { rng(); rng(); rng(); continue; }
      const big = rock > 0.35 && rng() < 0.4;
      // variantes 0-1: rochas grandes (mais detalhadas); 2-3: pedras pequenas (menos triângulos)
      out.rocks.push({ x, z, y: field.sample(x, z), variant: (big ? 0 : 2) + Math.floor(rng() * 2), scale: big ? 1.7 + rng() * 1.5 : 0.45 + rng() * 0.9, rot: rng() * 6.283, r: rng() });
    }
  }
  for (let cz = -half; cz < half; cz += 4.5) {
    for (let cx = -half; cx < half; cx += 4.5) {
      const x = cx + rng() * 4.5, z = cz + rng() * 4.5;
      const lush = sampleChannel(field, surf.lush, x, z), rock = sampleChannel(field, surf.rock, x, z);
      if (!free(x, z, 5.5, 2.6) || rock > 0.3 || field.slope(x, z) > 0.55 || rng() > 0.1 + lush * 0.22) { rng(); rng(); rng(); continue; }
      out.bushes.push({ x, z, y: field.sample(x, z), variant: Math.floor(rng() * 2), scale: 0.7 + rng() * 0.7, rot: rng() * 6.283, r: rng() });
    }
  }
  for (let cz = -half - 4; cz < half + 4; cz += 1.6) {
    for (let cx = -half - 4; cx < half + 4; cx += 1.6) {
      const x = cx + rng() * 1.6, z = cz + rng() * 1.6;
      if (Math.abs(x) > WORLD.half - 3 || Math.abs(z) > WORLD.half - 3) { rng(); rng(); rng(); continue; }
      const lush = sampleChannel(field, surf.lush, x, z), dirt = sampleChannel(field, surf.dirt, x, z), rock = sampleChannel(field, surf.rock, x, z);
      if (dirt > 0.55 || rock > 0.4 || riverDistance(x, z) < 4.6 || field.slope(x, z) > 0.7 || rng() > 0.5 + 0.4 * lush) { rng(); rng(); continue; }
      out.tufts.push({ x, z, y: field.sample(x, z), scale: 0.7 + rng() * 0.8, rot: rng() * 6.283, r: rng(), flower: lush > 0.4 && rng() < 0.08 });
    }
  }
  return out;
}
