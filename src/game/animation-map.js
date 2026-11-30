// Mapeamento de animações de um GLB para estados de locomoção (puro).
import { clamp, smoothstep } from './math.js';

export const STATES = Object.freeze(['idle', 'walk', 'run', 'jump', 'crouch', 'land']);
export const ANIM_PATTERNS = Object.freeze({
  idle: /idle|stand|breath|wait|rest/i,
  walk: /walk/i,
  run: /run|jog|sprint/i,
  jump: /jump|leap|air|fall/i,
  crouch: /crouch|sneak|duck/i,
  land: /land|impact/i,
});

/** names: nomes dos AnimationGroups. overrides: { idle:'NomeExato', ... } vindos do manifesto. */
export function mapAnimations(names, overrides = {}) {
  const map = {};
  for (const state of STATES) {
    if (overrides[state] && names.includes(overrides[state])) map[state] = overrides[state];
    else {
      // "crouch walk" não deve ser tomado como "walk"
      const found = names.find((n) => ANIM_PATTERNS[state].test(n) && (state === 'crouch' || !ANIM_PATTERNS.crouch.test(n)));
      map[state] = found || null;
    }
  }
  if (!map.walk) map.walk = map.run;
  if (!map.run) map.run = map.walk;
  if (!map.idle) map.idle = names[0] || null;
  return map; // crouch/land ficam null se o modelo não os tiver (o personagem usa substitutos)
}

/**
 * Pesos de mistura entre estados. `has` informa quais estados existem no modelo.
 * Agachado sem animação própria usa idle/walk (mais lento via playbackRatio).
 */
export function locomotionWeights(speed, grounded, crouching = false, has = { crouch: true }) {
  const w = { idle: 0, walk: 0, run: 0, jump: 0, crouch: 0 };
  if (!grounded) { w.jump = 1; return w; }
  const toWalk = smoothstep(0.1, 1.6, speed), toRun = smoothstep(2.8, 4.4, speed);
  if (crouching && has.crouch) { w.crouch = 1; return w; }
  w.idle = 1 - toWalk; w.walk = toWalk * (1 - toRun); w.run = toWalk * toRun;
  return w;
}

const DEFAULT_REF = Object.freeze({ walk: 1.5, run: 4.2, crouch: 1.1 });

/**
 * Razão de reprodução = velocidade real / velocidade do clipe (anula deslizamento dos pés).
 * ref vem do manifesto (referenceSpeeds, em m/s medidos no próprio clipe).
 */
export function playbackRatio(state, speed, ref = DEFAULT_REF, crouching = false) {
  const r = { ...DEFAULT_REF, ...ref };
  if (state === 'walk') return clamp(speed / (crouching ? r.crouch : r.walk), 0.5, 1.8);
  if (state === 'run') return clamp(speed / r.run, 0.6, 1.8);
  if (state === 'crouch') return clamp(speed / r.crouch, 0.5, 1.6);
  return 1;
}
