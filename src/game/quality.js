// Perfis de qualidade (ids compatíveis com src/core/config.js: low/medium/high/ultra).
export const QUALITY = Object.freeze({
  low:    { id: 'low',    label: 'Baixa', scale: 2,    fps: 30, shadows: false, shadowSize: 0,    shadowRange: 0,  treeDensity: 0.45, rockDensity: 0.7, grassDensity: 0.18, bakeSize: 1024, meshStep: 2,    fogEnd: 95,  maxZ: 140, post: 'none' },
  medium: { id: 'medium', label: 'Média', scale: 1.5,  fps: 30, shadows: true,  shadowSize: 1024, shadowRange: 30, treeDensity: 0.7,  rockDensity: 0.85, grassDensity: 0.4, bakeSize: 1024, meshStep: 1.5,  fogEnd: 120, maxZ: 170, post: 'none' },
  high:   { id: 'high',   label: 'Alta',  scale: 1,    fps: 60, shadows: true,  shadowSize: 2048, shadowRange: 38, treeDensity: 0.9,  rockDensity: 1,    grassDensity: 0.7, bakeSize: 2048, meshStep: 1.25, fogEnd: 150, maxZ: 200, post: 'fxaa' },
  ultra:  { id: 'ultra',  label: 'Ultra', scale: 0.75, fps: 0,  shadows: true,  shadowSize: 2048, shadowRange: 42, treeDensity: 1,    rockDensity: 1,    grassDensity: 1,   bakeSize: 2048, meshStep: 1,    fogEnd: 180, maxZ: 220, post: 'fxaa+bloom' },
});

export const qualityFor = (id) => QUALITY[id] || QUALITY.low;
export const QUALITY_IDS = Object.keys(QUALITY);
