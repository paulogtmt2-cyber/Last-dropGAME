// Cartão de perfil (avatar, ID, nível, estatísticas, conquistas, histórico). Usado no lobby e no menu de pausa do jogo.
import { ACHIEVEMENTS, AVATAR_ICONS, AVATAR_COLORS, xpForLevel } from './profile.js';

export function paintAvatar(ctx, size, icon, color) {
  const c = size / 2; ctx.clearRect(0, 0, size, size);
  const g = ctx.createLinearGradient(0, 0, 0, size); g.addColorStop(0, '#1d2a21'); g.addColorStop(1, '#0b100d');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c, c, c - 1, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = size * 0.045; ctx.strokeStyle = color; ctx.stroke();
  ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = size * 0.05; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const u = size / 100;
  if (icon === 'gota') { ctx.beginPath(); ctx.moveTo(c, 24 * u); ctx.quadraticCurveTo(70 * u, 52 * u, c, 74 * u); ctx.quadraticCurveTo(30 * u, 52 * u, c, 24 * u); ctx.fill(); }
  else if (icon === 'bussola') { ctx.beginPath(); ctx.arc(c, c, 24 * u, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.moveTo(c, 32 * u); ctx.lineTo(57 * u, c); ctx.lineTo(c, 68 * u); ctx.lineTo(43 * u, c); ctx.closePath(); ctx.fill(); }
  else if (icon === 'montanha') { ctx.beginPath(); ctx.moveTo(22 * u, 70 * u); ctx.lineTo(42 * u, 36 * u); ctx.lineTo(54 * u, 54 * u); ctx.lineTo(64 * u, 42 * u); ctx.lineTo(80 * u, 70 * u); ctx.closePath(); ctx.fill(); }
  else if (icon === 'folha') { ctx.beginPath(); ctx.moveTo(30 * u, 70 * u); ctx.quadraticCurveTo(26 * u, 30 * u, 72 * u, 28 * u); ctx.quadraticCurveTo(76 * u, 70 * u, 30 * u, 70 * u); ctx.fill(); }
  else if (icon === 'estrela') { ctx.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 12 * u : 27 * u, a = -Math.PI / 2 + (i * Math.PI) / 5; ctx.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r); } ctx.closePath(); ctx.fill(); }
  else { ctx.beginPath(); for (let i = 0; i < 3; i++) { const y = (40 + i * 14) * u; ctx.moveTo(26 * u, y); ctx.quadraticCurveTo(38 * u, y - 10 * u, 50 * u, y); ctx.quadraticCurveTo(62 * u, y + 10 * u, 74 * u, y); } ctx.stroke(); }
}

const el = (doc, tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const dur = (s) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min` : s >= 60 ? `${Math.floor(s / 60)} min` : `${Math.round(s)} s`);
const when = (t) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** opts: { editable, onChange(profile), copy(text) }. Retorna o elemento raiz (reconstruir ao mudar). */
export function buildProfileCard(doc, profile, { editable = false, onChange = () => {}, copy = () => {} } = {}) {
  const root = el(doc, 'div', 'pcard');
  const head = el(doc, 'div', 'phead'); const cv = doc.createElement('canvas'); cv.width = cv.height = 96; cv.className = 'pavatar'; paintAvatar(cv.getContext('2d'), 96, profile.avatar.icon, profile.avatar.color);
  const who = el(doc, 'div', 'pwho'); who.append(el(doc, 'b', '', profile.name), el(doc, 'span', 'pid', profile.id));
  const cp = el(doc, 'button', 'chip', 'Copiar ID'); cp.type = 'button'; cp.onclick = () => { copy(profile.id); cp.textContent = 'Copiado'; };
  who.append(cp); head.append(cv, who); root.append(head);
  const lvl = el(doc, 'div', 'plevel'); lvl.append(el(doc, 'span', '', `Nível ${profile.level} · ${profile.xp} / ${xpForLevel(profile.level)} XP`));
  const bar = el(doc, 'div', 'xpbar'), fill = el(doc, 'i'); fill.style.transform = `scaleX(${profile.xp / xpForLevel(profile.level)})`; bar.append(fill); lvl.append(bar); root.append(lvl);
  if (editable) {
    root.append(el(doc, 'h3', '', 'AVATAR'));
    const icons = el(doc, 'div', 'chips'), cols = el(doc, 'div', 'chips');
    AVATAR_ICONS.forEach((i) => { const b = el(doc, 'button', 'chip' + (profile.avatar.icon === i ? ' on' : ''), i); b.type = 'button'; b.onclick = () => { profile.avatar.icon = i; onChange(profile); }; icons.append(b); });
    AVATAR_COLORS.forEach((c) => { const b = el(doc, 'button', 'chip swatch' + (profile.avatar.color === c ? ' on' : ''), ''); b.type = 'button'; b.style.background = c; b.setAttribute('aria-label', 'Cor ' + c); b.onclick = () => { profile.avatar.color = c; onChange(profile); }; cols.append(b); });
    root.append(icons, cols);
  }
  root.append(el(doc, 'h3', '', 'ESTATÍSTICAS (reais, deste aparelho)'));
  const grid = el(doc, 'div', 'stats'), s = profile.stats;
  for (const [k, v] of [['Distância', `${(s.meters / 1000).toFixed(2)} km`], ['Tempo de jogo', dur(s.seconds)], ['Explorações', s.sessions], ['Itens coletados', s.pickups], ['Itens usados', s.itemsUsed], ['Pontos visitados', `${s.poisVisited.length} / 3`]]) { const d = el(doc, 'div', 'stat'); d.append(el(doc, 'b', '', String(v)), el(doc, 'small', '', k)); grid.append(d); }
  root.append(grid);
  const got = Object.keys(profile.achievements).length;
  root.append(el(doc, 'h3', '', `CONQUISTAS (${got} / ${ACHIEVEMENTS.length})`));
  const list = el(doc, 'ul', 'ach');
  for (const a of ACHIEVEMENTS) { const li = el(doc, 'li', profile.achievements[a.id] ? 'on' : ''); li.append(el(doc, 'b', '', (profile.achievements[a.id] ? '✔ ' : '🔒 ') + a.name), el(doc, 'small', '', a.desc)); list.append(li); }
  root.append(list);
  root.append(el(doc, 'h3', '', 'HISTÓRICO DE EXPLORAÇÕES'));
  const hist = el(doc, 'ul', 'hist');
  if (!profile.history.length) hist.append(el(doc, 'li', '', 'Nenhuma exploração registrada ainda (sessões com menos de 10 s não contam). Partidas competitivas dependem dos modos da Fase 4.'));
  [...profile.history].reverse().slice(0, 8).forEach((h) => hist.append(el(doc, 'li', '', `${when(h.start)} · ${h.region} · ${dur(h.seconds)} · ${Math.round(h.meters)} m · ${h.pickups} itens · +${h.xp} XP`)));
  root.append(hist);
  return root;
}
