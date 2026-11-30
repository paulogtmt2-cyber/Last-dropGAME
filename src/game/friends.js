// Amigos: interface preparada para um servidor futuro + implementação LOCAL (lista salva no aparelho).
// Presença online, convites e chat exigem servidor, que NÃO existe nesta versão.
import { ID_RE } from './profile.js';

export const FRIENDS_KEY = 'ld-friends';
export const FRIENDS_BACKEND = Object.freeze({ online: false, reason: 'Status online, convites e partidas em grupo exigem um servidor (previsto na Fase 7).' });

/** Contrato que um provedor online precisará cumprir: list(), add(id, nick), remove(id), presence(id) e invite(id, mode). */
export class LocalFriends {
  constructor(storage, selfId) {
    this.storage = storage; this.selfId = selfId; this.friends = [];
    try { const raw = JSON.parse(storage.getItem(FRIENDS_KEY)); if (Array.isArray(raw)) this.friends = raw.filter((f) => f && ID_RE.test(f.id) && f.id !== selfId).map((f) => ({ id: f.id, nick: String(f.nick || '').slice(0, 16), addedAt: Number(f.addedAt) || 0 })).slice(0, 50); } catch { this.friends = []; }
  }
  _save() { try { this.storage.setItem(FRIENDS_KEY, JSON.stringify(this.friends)); } catch { /* sem armazenamento */ } }
  list() { return this.friends.slice(); }
  add(rawId, nick = '', now = Date.now()) {
    const id = String(rawId || '').trim().toUpperCase();
    if (!ID_RE.test(id)) return { ok: false, error: 'ID inválido. Formato: LD-XXXXXX.' };
    if (id === this.selfId) return { ok: false, error: 'Este é o seu próprio ID.' };
    if (this.friends.some((f) => f.id === id)) return { ok: false, error: 'Este ID já está na lista.' };
    if (this.friends.length >= 50) return { ok: false, error: 'Limite de 50 amigos.' };
    this.friends.push({ id, nick: String(nick).trim().slice(0, 16), addedAt: now }); this._save(); return { ok: true };
  }
  remove(id) { const n = this.friends.length; this.friends = this.friends.filter((f) => f.id !== id); this._save(); return this.friends.length < n; }
  presence() { return { online: false, label: 'offline (sem servidor)' }; }
  invite() { return { ok: false, error: FRIENDS_BACKEND.reason }; }
}
