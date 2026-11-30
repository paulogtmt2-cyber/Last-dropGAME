// Escolha inicial e ajuste automático do perfil gráfico (puro). Heurísticas NÃO validadas em aparelhos reais.
export const LADDER = ['ultra', 'high', 'medium', 'low'];
export const nextLower = (id) => { const i = LADDER.indexOf(id); return i < 0 || i === LADDER.length - 1 ? null : LADDER[i + 1]; };

export function chooseInitialProfile(d) {
  const { mobile = false, deviceMemory = 0, cores = 0, renderer = '' } = d || {};
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer)) return 'low';
  if (deviceMemory && deviceMemory <= 4) return 'low';
  if (mobile) return cores && cores <= 6 ? 'low' : 'medium';
  if (cores && cores <= 4) return 'low';
  if (cores >= 8 && (!deviceMemory || deviceMemory >= 8)) return 'high';
  return 'medium';
}

/** Observa o FPS por janelas; se ficar abaixo de 82% da meta em janelas seguidas, pede para baixar um nível. */
export class AutoQuality {
  constructor({ windowMs = 5000, strikes = 2, cooldownMs = 8000, ratio = 0.82 } = {}) {
    Object.assign(this, { windowMs, strikes, cooldownMs, ratio });
    this.reset(0);
  }
  reset(now) { this.frames = 0; this.start = now; this.bad = 0; this.mute = now + this.cooldownMs; }
  /** Chamar a cada quadro renderizado. Retorna 'down' quando deve reduzir. */
  frame(now, targetFps) {
    if (now < this.mute) { this.start = now; this.frames = 0; return null; }
    this.frames++;
    if (now - this.start < this.windowMs) return null;
    const fps = (this.frames * 1000) / (now - this.start);
    this.frames = 0; this.start = now;
    this.bad = fps < targetFps * this.ratio ? this.bad + 1 : 0;
    if (this.bad >= this.strikes) { this.reset(now); return 'down'; }
    return null;
  }
}
