// Materiais PBR a partir de conjuntos de textura registrados no manifesto (kind "texture" com "set" e "maps").
// Sem conjunto registrado, o mundo usa as texturas procedurais próprias. NÃO testado com texturas reais.
export const SETS = Object.freeze(['grass', 'dirt', 'rock', 'bark', 'wood', 'concrete']);

export function validateTextureSet(a) {
  const p = [];
  if (!a || a.kind !== 'texture') return ['kind deve ser "texture"'];
  if (!SETS.includes(a.set)) p.push(`set deve ser um de: ${SETS.join(', ')}`);
  const m = a.maps || {};
  if (!m.albedo) p.push('maps.albedo obrigatório');
  for (const [k, v] of Object.entries(m)) if (typeof v !== 'string' || /^([a-z]+:)?\/\//i.test(v) || v.startsWith('/') || v.includes('..')) p.push(`maps.${k} deve ser caminho relativo`);
  return p;
}

/** maps: { albedo, normal?, orm? } (orm = R ambiente, G rugosidade, B metálico). rootUrl converte caminho em URL. */
export function materialFromSet(B, scene, entry, rootUrl, { tiling = 2 } = {}) {
  if (validateTextureSet(entry).length || !B.PBRMaterial) return null;
  const tex = (path) => { const t = new B.Texture(rootUrl(path), scene); t.uScale = t.vScale = tiling; return t; };
  const m = new B.PBRMaterial('pbr_' + entry.set, scene);
  m.albedoTexture = tex(entry.maps.albedo);
  if (entry.maps.normal) m.bumpTexture = tex(entry.maps.normal);
  if (entry.maps.orm) { m.metallicTexture = tex(entry.maps.orm); m.useRoughnessFromMetallicTextureGreen = true; m.useMetallnessFromMetallicTextureBlue = true; m.useAmbientOcclusionFromMetallicTextureRed = true; }
  else { m.roughness = entry.roughness ?? 0.9; m.metallic = 0; }
  m.environmentIntensity = 0.6; m.directIntensity = 1.2;
  return m;
}
