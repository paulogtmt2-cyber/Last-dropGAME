// Controle do jogador (puro): movimento analógico, agachar, energia (stamina), pulo/aterrissagem, colisão e água.
import { clamp, lerp, damp, dampAngle } from './math.js';
import { WORLD, inWater } from './terrain-data.js';

export const MOVE = Object.freeze({
  walk: 2.4, run: 4.6, sprint: 7.2, crouch: 1.5, accel: 14, decel: 18, radius: 0.38, jumpV: 5.2, gravity: 15, maxSlope: 0.85, turnRate: 12, waterFactor: 0.6,
  healthMax: 100, fallSafe: 9, fallDamage: 12, staminaMax: 100, sprintDrain: 16, regen: 14, regenDelay: 0.7, exhaustedUntil: 30, landMin: 3.2,
});

export function createPlayer(x, z, world) {
  return { x, z, y: world.heightAt(x, z), vy: 0, vx: 0, vz: 0, grounded: true, speed: 0, faceYaw: 0, wading: false, sprinting: false,
    crouching: false, health: MOVE.healthMax, damageTaken: 0, stamina: MOVE.staminaMax, exhausted: false, regenTimer: 0, justLanded: false, landImpact: 0, distance: 0 };
}

/** Velocidade-alvo pela intensidade do analógico: 0–55% = andar, 55–100% = correr (ou sprint). */
export function targetSpeed(mag, sprinting) {
  const top = sprinting ? MOVE.sprint : MOVE.run;
  return mag <= 0.55 ? lerp(0, MOVE.walk, mag / 0.55) : lerp(MOVE.walk, top, (mag - 0.55) / 0.45);
}

/**
 * input: { moveX, moveY (frente positivo), sprint, jump, crouch }. camYaw: direção da câmera.
 * world: { heightAt(x,z), obstacles: ObstacleHash }
 */
export function stepPlayer(p, input, camYaw, dt, world) {
  const mag = Math.min(1, Math.hypot(input.moveX, input.moveY));
  p.crouching = !!input.crouch && p.grounded;
  if (p.exhausted && p.stamina >= MOVE.exhaustedUntil) p.exhausted = false;
  p.sprinting = !!input.sprint && mag > 0.5 && !p.crouching && !p.exhausted;
  p.wading = inWater(p.x, p.z);
  let target = mag > 0.001 ? targetSpeed(mag, p.sprinting) : 0;
  if (p.crouching) target = Math.min(target, MOVE.crouch * (mag > 0.55 ? 1 : mag / 0.55));
  if (p.wading) target *= MOVE.waterFactor;
  const s = Math.sin(camYaw), c = Math.cos(camYaw);
  const norm = Math.hypot(input.moveX, input.moveY) || 1;
  const dx = mag > 0 ? (input.moveX * c + input.moveY * s) / norm : 0;
  const dz = mag > 0 ? (input.moveY * c - input.moveX * s) / norm : 0;
  const rate = target > Math.hypot(p.vx, p.vz) ? MOVE.accel : MOVE.decel;
  const k = 1 - Math.exp(-rate * dt);
  p.vx += (dx * target - p.vx) * k;
  p.vz += (dz * target - p.vz) * k;

  const ox = p.x, oz = p.z, g0 = world.heightAt(ox, oz);
  const attempt = (nx, nz) => {
    nx = clamp(nx, -WORLD.playHalf, WORLD.playHalf); nz = clamp(nz, -WORLD.playHalf, WORLD.playHalf);
    const r = world.obstacles.resolve(nx, nz, MOVE.radius);
    const step = Math.hypot(r.x - ox, r.z - oz);
    if (step > 1e-5 && p.grounded && (world.heightAt(r.x, r.z) - g0) / step > MOVE.maxSlope) return null; // íngreme demais
    return r;
  };
  let pos = attempt(ox + p.vx * dt, oz + p.vz * dt);
  if (!pos) pos = attempt(ox + p.vx * dt, oz) || attempt(ox, oz + p.vz * dt);
  if (pos) { p.x = pos.x; p.z = pos.z; } else { p.vx = 0; p.vz = 0; }
  p.distance += Math.hypot(p.x - ox, p.z - oz);

  p.justLanded = false; p.landImpact = 0;
  if (input.jump && p.grounded && !p.crouching && !p.exhausted) { p.vy = MOVE.jumpV; p.grounded = false; p.stamina = Math.max(0, p.stamina - 6); }
  const ground = world.heightAt(p.x, p.z);
  if (p.grounded) { p.y = damp(p.y, ground, 30, dt); if (Math.abs(p.y - ground) < 0.002) p.y = ground; p.vy = 0; if (p.y - ground > 0.4) p.grounded = false; }
  if (!p.grounded) {
    p.vy -= MOVE.gravity * dt; p.y += p.vy * dt;
    if (p.y <= ground) {
      const impact = -p.vy; p.y = ground; p.vy = 0; p.grounded = true;
      if (impact >= MOVE.landMin) { p.justLanded = true; p.landImpact = impact; }
      if (impact > MOVE.fallSafe) { const dmg = (impact - MOVE.fallSafe) * MOVE.fallDamage; p.health = Math.max(0, p.health - dmg); p.damageTaken += dmg; }
    }
  }
  p.speed = Math.hypot(p.vx, p.vz);
  if (p.speed > 0.3) p.faceYaw = dampAngle(p.faceYaw, Math.atan2(p.vx, p.vz), MOVE.turnRate, dt);

  // energia: sprint consome; descanso recupera após um instante
  if (p.sprinting && p.speed > 1) { p.stamina = Math.max(0, p.stamina - MOVE.sprintDrain * dt); p.regenTimer = MOVE.regenDelay; if (p.stamina <= 0) p.exhausted = true; }
  else if (p.regenTimer > 0) p.regenTimer -= dt;
  else p.stamina = Math.min(MOVE.staminaMax, p.stamina + MOVE.regen * dt * (p.speed < 0.5 ? 1.4 : 1));
  return p;
}
