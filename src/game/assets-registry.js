// Registro de recursos externos (GLB etc.). Só entra o que tem licença e origem registradas.
export const USABLE = new Set(['NO_PROJETO', 'SELECIONADO']);
export const KINDS = ['character', 'prop', 'vegetation', 'building', 'texture', 'audio'];

export function validateAsset(a) {
  const p = [];
  if (!a || typeof a !== 'object') return ['entrada inválida'];
  if (!a.id) p.push('sem id');
  if (!KINDS.includes(a.kind)) p.push('kind inválido');
  if (!a.path || /^([a-z]+:)?\/\//i.test(a.path) || a.path.startsWith('/') || a.path.includes('..')) p.push('path deve ser relativo ao projeto');
  if (!a.license || !a.license.name || !a.license.url) p.push('licença sem nome ou url');
  if (!a.source || !/^https?:\/\//.test(a.source)) p.push('source (URL da página de origem) ausente');
  if (!a.license || !a.license.verifiedOn) p.push('license.verifiedOn (data da conferência) ausente');
  if (!(a.sizeKB > 0)) p.push('sizeKB ausente');
  if (!USABLE.has(a.status)) p.push(`status ${a.status} não autoriza uso`);
  return p;
}

export async function loadRegistry(url, fetchImpl = fetch) {
  const reg = { usable: new Map(), invalid: [], pending: [], loaded: false, error: '' };
  try {
    const res = await fetchImpl(url, { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const json = await res.json();
    for (const a of json.assets || []) {
      const problems = validateAsset(a);
      if (problems.length) reg.invalid.push({ id: a && a.id, problems }); else reg.usable.set(a.id, a);
    }
    reg.pending = Array.isArray(json.pending) ? json.pending : [];
    reg.loaded = true;
  } catch (e) { reg.error = String(e.message || e); }
  return reg;
}
