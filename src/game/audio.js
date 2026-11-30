// Sistema de áudio 100% procedural (Web Audio): sem arquivos, sem licenças. Volumes independentes, áudio espacial (PannerNode).
import { clamp } from './math.js';

export const VOLUME_KEYS = Object.freeze(['master', 'music', 'sfx', 'ambient']);
export const gainFromVolume = (v) => clamp(v, 0, 1) ** 2; // curva perceptual simples

/** Tipo de superfície sob o jogador (consome canais do terreno). */
export function surfaceKind(x, z, { inWater, field, surf, sampleChannel }) {
  if (inWater(x, z)) return 'water';
  if (sampleChannel(field, surf.rock, x, z) > 0.5) return 'rock';
  if (sampleChannel(field, surf.dirt, x, z) > 0.5) return 'dirt';
  if (sampleChannel(field, surf.bank, x, z) > 0.6) return 'dirt';
  return 'grass';
}

const FOOT = {
  grass: { type: 'lowpass', freq: 900, q: 0.7, dur: 0.1, gain: 0.2 },
  dirt: { type: 'bandpass', freq: 1500, q: 0.9, dur: 0.085, gain: 0.24 },
  rock: { type: 'bandpass', freq: 2800, q: 3, dur: 0.055, gain: 0.26 },
  water: { type: 'bandpass', freq: 850, q: 0.5, dur: 0.24, gain: 0.32 },
};
export function footstepProfile(surface, { sprinting = false, crouching = false } = {}) {
  const b = FOOT[surface] || FOOT.grass;
  return { ...b, gain: b.gain * (sprinting ? 1.35 : crouching ? 0.45 : 1), dur: b.dur * (sprinting ? 0.85 : 1) };
}
/** Distância entre passos (m) conforme o modo de deslocamento. */
export const strideLength = (speed, crouching) => (crouching ? 1.1 : speed > 5 ? 2.3 : speed > 3 ? 1.9 : 1.4);

const CHORDS = [[220, 261.63, 329.63, 392], [174.61, 220, 261.63, 349.23], [196, 246.94, 293.66, 392], [164.81, 220, 246.94, 329.63]]; // Am9 · Fmaj7 · G6 · Em7 (composição própria)

export class AudioSystem {
  constructor({ Ctor = globalThis.AudioContext || globalThis.webkitAudioContext, volumes = {}, random = Math.random } = {}) {
    this.Ctor = Ctor; this.rand = random; this.ctx = null; this.available = !!Ctor; this.enabled = false;
    this.vol = { master: 0.8, music: 0.5, sfx: 0.8, ambient: 0.7, ...volumes };
    this.stats = { oneShots: 0, musicNotes: 0 }; this._musicTimer = null; this._chord = 0; this._musicOn = false; this._nodes = [];
  }

  /** Deve ser chamado dentro de um gesto do usuário (toque/tecla): políticas de autoplay. */
  async unlock() {
    if (!this.available) return false;
    if (!this.ctx) { try { this._build(); } catch (e) { this.available = false; this.error = String(e.message || e); return false; } }
    if (this.ctx.state === 'suspended') { try { await this.ctx.resume(); } catch (e) { this.error = String(e.message || e); return false; } }
    this.enabled = true; return true;
  }

  _build() {
    const c = this.ctx = new this.Ctor();
    this.master = c.createGain(); this.master.connect(c.destination);
    this.bus = {};
    for (const k of ['music', 'sfx', 'ambient']) { this.bus[k] = c.createGain(); this.bus[k].connect(this.master); }
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = this.rand() * 2 - 1;
    this.applyVolumes(this.vol);
    this._startWind(); this._startWater();
  }

  setVolume(key, v) { this.vol[key] = clamp(v, 0, 1); this.applyVolumes(this.vol); }
  applyVolumes(v) {
    this.vol = { ...this.vol, ...v };
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(gainFromVolume(this.vol.master), t, 0.03);
    for (const k of ['music', 'sfx', 'ambient']) this.bus[k].gain.setTargetAtTime(gainFromVolume(this.vol[k]), t, 0.03);
  }

  _loopNoise(dest) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true; s.start(); this._nodes.push(s); return s;
  }
  _startWind() {
    const c = this.ctx, src = this._loopNoise(), bp = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lfoG = c.createGain(), lfo2 = c.createOscillator(), lfo2G = c.createGain();
    bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.6; g.gain.value = 0.16;
    lfo.frequency.value = 0.09; lfoG.gain.value = 0.11; lfo2.frequency.value = 0.23; lfo2G.gain.value = 120;
    lfo.connect(lfoG); lfoG.connect(g.gain); lfo2.connect(lfo2G); lfo2G.connect(bp.frequency); lfo.start(); lfo2.start();
    src.connect(bp); bp.connect(g); g.connect(this.bus.ambient); this._nodes.push(lfo, lfo2);
  }
  _startWater() {
    const c = this.ctx, src = this._loopNoise(), bp = c.createBiquadFilter(), hp = c.createBiquadFilter(), g = c.createGain();
    bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.7; hp.type = 'highpass'; hp.frequency.value = 220; g.gain.value = 0.5;
    this.waterPanner = c.createPanner(); this.waterPanner.panningModel = 'HRTF'; this.waterPanner.distanceModel = 'inverse';
    this.waterPanner.refDistance = 4; this.waterPanner.rolloffFactor = 1.5; this.waterPanner.maxDistance = 90;
    src.connect(bp); bp.connect(hp); hp.connect(g); g.connect(this.waterPanner); this.waterPanner.connect(this.bus.ambient);
  }

  _setPos(node, x, y, z) { if (node.positionX) { node.positionX.value = x; node.positionY.value = y; node.positionZ.value = z; } else if (node.setPosition) node.setPosition(x, y, z); }
  /** Posição/orientação do ouvinte (câmera) e da fonte de água mais próxima. */
  setListener(x, y, z, yaw) {
    if (!this.ctx) return; const l = this.ctx.listener;
    this._setPos(l, x, y, z);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    if (l.forwardX) { l.forwardX.value = fx; l.forwardY.value = 0; l.forwardZ.value = fz; l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0; }
    else if (l.setOrientation) l.setOrientation(fx, 0, fz, 0, 1, 0);
  }
  setWaterPosition(x, y, z) { if (this.waterPanner) this._setPos(this.waterPanner, x, y, z); }

  _env(gainNode, gain, dur, attack = 0.004) {
    const t = this.ctx.currentTime, p = gainNode.gain;
    p.setValueAtTime(0.0001, t); p.linearRampToValueAtTime(gain, t + attack); p.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  _noiseHit({ type, freq, q, dur, gain }, detune = 0.08) {
    if (!this.enabled) return false;
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.value = freq * (1 + (this.rand() - 0.5) * 2 * detune); f.Q.value = q;
    this._env(g, gain, dur); s.connect(f); f.connect(g); g.connect(this.bus.sfx);
    s.start(0, this.rand() * 1.5, dur + 0.05); s.stop(c.currentTime + dur + 0.06); this.stats.oneShots++; return true;
  }
  _tone(freq, dur, gain, type = 'sine', delay = 0, glideTo = null) {
    if (!this.enabled) return false;
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + delay;
    o.type = type; o.frequency.setValueAtTime(freq, t); if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.bus.sfx); o.start(t); o.stop(t + dur + 0.02); this.stats.oneShots++; return true;
  }

  footstep(surface, opts) { return this._noiseHit(footstepProfile(surface, opts)); }
  landing(impact = 4) { const k = clamp(impact / 8, 0.4, 1.4); this._noiseHit({ type: 'lowpass', freq: 220, q: 0.6, dur: 0.22, gain: 0.5 * k }, 0.03); return this._tone(95, 0.18, 0.3 * k, 'sine', 0, 55); }
  uiClick() { return this._tone(880, 0.07, 0.12, 'triangle', 0, 660); }
  pickup() { this._tone(660, 0.1, 0.14, 'triangle'); return this._tone(990, 0.16, 0.14, 'triangle', 0.08); }
  doorOpen() { return this._noiseHit({ type: 'bandpass', freq: 380, q: 6, dur: 0.5, gain: 0.22 }, 0.25); }
  doorClose() { this._noiseHit({ type: 'bandpass', freq: 300, q: 4, dur: 0.3, gain: 0.2 }, 0.2); return this._tone(110, 0.14, 0.3, 'sine', 0.28, 70); }
  denied() { return this._tone(220, 0.12, 0.12, 'square', 0, 180); }

  // ---- música ambiente generativa (lobby) ----
  startMusic() {
    if (this._musicOn || !this.enabled) return; this._musicOn = true;
    const c = this.ctx; this.reverb = c.createConvolver(); const len = c.sampleRate * 3, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (this.rand() * 2 - 1) * (1 - i / len) ** 2.6; }
    this.reverb.buffer = ir; const wet = c.createGain(); wet.gain.value = 0.9; this.reverb.connect(wet); wet.connect(this.bus.music);
    this._scheduleChord(); this._musicTimer = setInterval(() => this._scheduleChord(), 8000);
  }
  _scheduleChord() {
    if (!this.enabled) return;
    const c = this.ctx, t = c.currentTime + 0.05, chord = CHORDS[this._chord++ % CHORDS.length];
    chord.forEach((f, i) => {
      const o = c.createOscillator(), g = c.createGain(), o2 = c.createOscillator();
      o.type = i === 0 ? 'sine' : 'triangle'; o2.type = 'sine'; o.frequency.value = f; o2.frequency.value = f * 1.004; o2.detune.value = (i - 1.5) * 4;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(i === 0 ? 0.16 : 0.07, t + 2.4); g.gain.linearRampToValueAtTime(0.0001, t + 8.6);
      o.connect(g); o2.connect(g); g.connect(this.bus.music); g.connect(this.reverb); o.start(t); o2.start(t); o.stop(t + 8.8); o2.stop(t + 8.8); this.stats.musicNotes++;
    });
  }
  stopMusic() { this._musicOn = false; clearInterval(this._musicTimer); this._musicTimer = null; }

  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }
  resume() { if (this.ctx && this.ctx.state === 'suspended' && this.enabled) this.ctx.resume(); }
  dispose() { this.stopMusic(); this._nodes.forEach((n) => { try { n.stop(); } catch { /* já parado */ } }); if (this.ctx) this.ctx.close(); this.ctx = null; this.enabled = false; }
}
