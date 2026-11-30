// Perfil local do jogador (v2): ID, avatar, nível/XP, estatísticas reais, histórico de explorações e conquistas.
// Salvo no navegador. NÃO há conta nem servidor: o ID identifica o perfil neste aparelho e serve de base para amigos no futuro.
export const PROFILE_KEY = 'ld-profile-data';
export const xpForLevel = (level) => 100 * level;
export const AVATAR_ICONS = Object.freeze(['gota', 'bussola', 'montanha', 'folha', 'estrela', 'onda']);
export const AVATAR_COLORS = Object.freeze(['#e1c277', '#7fd0ff', '#e8605a', '#7bbf62', '#c79bff', '#f0efe6']);
const ID_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ID_RE = /^LD-[A-Z2-9]{6}$/;
export const newPlayerId = (rng = Math.random) => 'LD-' + Array.from({ length: 6 }, () => ID_CHARS[Math.floor(rng() * ID_CHARS.length)]).join('');
const nat = (v, d = 0) => (Number.isFinite(v) && v >= 0 ? v : d);

export function sanitizeProfile(raw, rng = Math.random) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const name = typeof r.name === 'string' && r.name.trim() ? r.name.trim().slice(0, 16) : 'Explorador';
  const level = Number.isInteger(r.level) && r.level >= 1 ? Math.min(r.level, 99) : 1;
  const xp = Number.isFinite(r.xp) && r.xp >= 0 ? Math.min(Math.floor(r.xp), xpForLevel(level) - 1) : 0;
  const st = r.stats && typeof r.stats === 'object' ? r.stats : {};
  return {
    id: typeof r.id === 'string' && ID_RE.test(r.id) ? r.id : newPlayerId(rng), name, level, xp,
    avatar: { icon: AVATAR_ICONS.includes(r.avatar?.icon) ? r.avatar.icon : AVATAR_ICONS[0], color: AVATAR_COLORS.includes(r.avatar?.color) ? r.avatar.color : AVATAR_COLORS[0] },
    character: typeof r.character === 'string' ? r.character : null, mode: typeof r.mode === 'string' ? r.mode : 'explore',
    outfits: r.outfits && typeof r.outfits === 'object' ? Object.fromEntries(Object.entries(r.outfits).filter(([k, v]) => typeof v === 'string')) : {},
    stats: { pickups: nat(st.pickups), meters: nat(st.meters), seconds: nat(st.seconds), sessions: nat(st.sessions), itemsUsed: nat(st.itemsUsed), poisVisited: Array.isArray(st.poisVisited) ? st.poisVisited.filter((x) => typeof x === 'string').slice(0, 20) : [] },
    history: (Array.isArray(r.history) ? r.history : []).filter((h) => h && Number.isFinite(h.start)).slice(-20).map((h) => ({ start: h.start, seconds: nat(h.seconds), meters: nat(h.meters), pickups: nat(h.pickups), xp: nat(h.xp), region: typeof h.region === 'string' ? h.region : 'Vale Rubi' })),
    achievements: r.achievements && typeof r.achievements === 'object' ? Object.fromEntries(Object.entries(r.achievements).filter(([, v]) => Number.isFinite(v))) : {},
    dest: r.dest && Number.isFinite(r.dest.x) && Number.isFinite(r.dest.z) ? { x: r.dest.x, z: r.dest.z } : null,
  };
}

export function addXp(profile, amount) {
  profile.xp += Math.max(0, Math.floor(amount));
  let leveled = 0;
  while (profile.xp >= xpForLevel(profile.level) && profile.level < 99) { profile.xp -= xpForLevel(profile.level); profile.level++; leveled++; }
  return leveled;
}

export const ACHIEVEMENTS = Object.freeze([
  { id: 'primeiros-passos', name: 'Primeiros passos', desc: 'Percorra 100 m.', test: (p) => p.stats.meters >= 100 },
  { id: 'caminhante', name: 'Caminhante', desc: 'Percorra 2 km.', test: (p) => p.stats.meters >= 2000 },
  { id: 'desbravador', name: 'Desbravador', desc: 'Percorra 10 km.', test: (p) => p.stats.meters >= 10000 },
  { id: 'coletor', name: 'Coletor', desc: 'Pegue 10 itens.', test: (p) => p.stats.pickups >= 10 },
  { id: 'despensa', name: 'Despensa cheia', desc: 'Pegue 25 itens.', test: (p) => p.stats.pickups >= 25 },
  { id: 'cartografo', name: 'Cartógrafo', desc: 'Visite os 3 pontos de interesse da Clareira.', test: (p) => ['chegada', 'vau', 'mirante'].every((id) => p.stats.poisVisited.includes(id)) },
  { id: 'hidratado', name: 'Hidratado', desc: 'Use 3 itens da mochila.', test: (p) => p.stats.itemsUsed >= 3 },
  { id: 'veterano', name: 'Veterano', desc: 'Complete 5 explorações.', test: (p) => p.stats.sessions >= 5 },
  { id: 'maratona', name: 'Maratona', desc: 'Jogue por 1 hora no total.', test: (p) => p.stats.seconds >= 3600 },
  { id: 'nivel-5', name: 'Nível 5', desc: 'Alcance o nível 5.', test: (p) => p.level >= 5 },
]);
/** Marca conquistas recém-cumpridas e devolve a lista delas. */
export function evaluateAchievements(profile, now = Date.now()) {
  const fresh = [];
  for (const a of ACHIEVEMENTS) if (!profile.achievements[a.id] && a.test(profile)) { profile.achievements[a.id] = now; fresh.push(a); }
  return fresh;
}

/** Registra uma exploração no histórico (descarta sessões menores que 10 s). Retorna true se registrou. */
export function recordSession(profile, s) {
  profile.stats.seconds += s.seconds;
  if (s.seconds < 10) return false;
  profile.stats.sessions++;
  profile.history.push({ start: s.start, seconds: Math.round(s.seconds), meters: Math.round(s.meters), pickups: s.pickups, xp: s.xp, region: s.region });
  if (profile.history.length > 20) profile.history.shift();
  return true;
}

export function loadProfile(storage) { try { return sanitizeProfile(JSON.parse(storage.getItem(PROFILE_KEY))); } catch { return sanitizeProfile(null); } }
export function saveProfile(storage, p) { try { storage.setItem(PROFILE_KEY, JSON.stringify(p)); } catch { /* sem armazenamento */ } }
