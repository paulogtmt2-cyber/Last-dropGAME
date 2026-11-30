// Configurações persistentes (puras; armazenamento injetável). Compartilhadas entre lobby e jogo.
import { QUALITY, QUALITY_IDS, qualityFor } from './quality.js';
import { clamp } from './math.js';

export const SETTINGS_KEY = 'ld-game-settings';
const pick = (v, list, d) => (list.includes(String(v)) ? String(v) : d);
const num = (v, lo, hi, d) => (Number.isFinite(v) ? clamp(v, lo, hi) : d);
const bool = (v, d) => (typeof v === 'boolean' ? v : d);

export const DEFAULTS = Object.freeze({
  quality: 'auto', fpsLimit: 'auto', resolution: 'auto', shadows: 'auto', vegetation: 'auto', viewDistance: 'auto', textures: 'auto',
  reflections: 'simple', wind: true,
  sensitivity: 1, camDistance: 3.8, invertY: false, autoSprint: true, showFps: false,
  touchScale: 1, ctlOffset: 0, lefty: false, joyMode: 'floating',
  volMaster: 0.8, volMusic: 0.5, volSfx: 0.8, volAmbient: 0.7,
});

export function sanitize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}, d = DEFAULTS;
  return {
    quality: r.quality === 'auto' || QUALITY_IDS.includes(r.quality) ? r.quality : d.quality,
    fpsLimit: pick(r.fpsLimit, ['auto', '30', '45', '60', '0'], d.fpsLimit),
    resolution: pick(r.resolution, ['auto', '50', '67', '75', '100', '125'], d.resolution),
    shadows: pick(r.shadows, ['auto', 'off', 'low', 'high'], d.shadows),
    vegetation: pick(r.vegetation, ['auto', 'low', 'medium', 'high'], d.vegetation),
    viewDistance: pick(r.viewDistance, ['auto', 'near', 'medium', 'far'], d.viewDistance),
    textures: pick(r.textures, ['auto', 'low', 'high'], d.textures),
    reflections: pick(r.reflections, ['off', 'simple', 'planar'], d.reflections),
    wind: bool(r.wind, d.wind),
    sensitivity: num(r.sensitivity, 0.3, 2, d.sensitivity), camDistance: num(r.camDistance, 2.4, 6, d.camDistance),
    invertY: bool(r.invertY, d.invertY), autoSprint: bool(r.autoSprint, d.autoSprint), showFps: bool(r.showFps, d.showFps),
    touchScale: num(r.touchScale, 0.8, 1.4, d.touchScale), ctlOffset: num(r.ctlOffset, 0, 90, d.ctlOffset), lefty: bool(r.lefty, d.lefty), joyMode: pick(r.joyMode, ['floating', 'fixed'], d.joyMode),
    volMaster: num(r.volMaster, 0, 1, d.volMaster), volMusic: num(r.volMusic, 0, 1, d.volMusic), volSfx: num(r.volSfx, 0, 1, d.volSfx), volAmbient: num(r.volAmbient, 0, 1, d.volAmbient),
  };
}

export function loadSettings(storage) { try { return sanitize(JSON.parse(storage.getItem(SETTINGS_KEY))); } catch { return sanitize(null); } }
export function saveSettings(storage, s) { try { storage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* armazenamento indisponível: valem só nesta sessão */ } }

const VEG = { low: { treeDensity: 0.45, rockDensity: 0.7, grassDensity: 0.18 }, medium: { treeDensity: 0.7, rockDensity: 0.85, grassDensity: 0.4 }, high: { treeDensity: 1, rockDensity: 1, grassDensity: 1 } };
const DIST = { near: { fogEnd: 100, maxZ: 140 }, medium: { fogEnd: 140, maxZ: 180 }, far: { fogEnd: 190, maxZ: 230 } };

/** Combina o perfil (já resolvido: low/medium/high/ultra) com os ajustes manuais. */
export function effectiveQuality(profileId, s) {
  const q = { ...qualityFor(profileId) };
  let custom = false;
  const mark = () => { custom = true; };
  if (s.fpsLimit !== 'auto') { q.fps = Number(s.fpsLimit); mark(); }
  if (s.resolution !== 'auto') { q.scale = 100 / Number(s.resolution); mark(); }
  if (s.shadows !== 'auto') { mark(); if (s.shadows === 'off') { q.shadows = false; q.shadowSize = 0; } else { q.shadows = true; q.shadowSize = s.shadows === 'low' ? 1024 : 2048; q.shadowRange = s.shadows === 'low' ? 28 : 40; } }
  if (s.vegetation !== 'auto') { Object.assign(q, VEG[s.vegetation]); mark(); }
  if (s.viewDistance !== 'auto') { Object.assign(q, DIST[s.viewDistance]); mark(); }
  if (s.textures !== 'auto') { q.bakeSize = s.textures === 'low' ? 1024 : 2048; mark(); }
  q.reflections = s.reflections; q.wind = s.wind; q.custom = custom;
  return q;
}
export { QUALITY };
