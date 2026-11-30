// Câmera em terceira pessoa (pura): órbita, ombro, suavização e colisão (terreno + troncos/rochas).
import { clamp, damp } from './math.js';

export const CAM = Object.freeze({ distance: 3.8, minDistance: 1.1, shoulder: 0.45, height: 1.55, pitchMin: -0.38, pitchMax: 1.1, follow: 14, groundClear: 0.5 });

export function createCameraState(yaw = 0) {
  return { yaw, pitch: 0.3, dist: CAM.distance, tx: 0, ty: 0, tz: 0, init: false, x: 0, y: 0, z: 0, rotX: 0, rotY: 0 };
}

/** lookX/lookY em radianos. Retorna o próprio estado c com x,y,z,rotX,rotY prontos para a câmera do Babylon. */
export function stepCamera(c, player, lookX, lookY, dt, world, distance = CAM.distance) {
  c.yaw += lookX;
  c.pitch = clamp(c.pitch + lookY, CAM.pitchMin, CAM.pitchMax);
  const gx = player.x + Math.cos(c.yaw) * CAM.shoulder, gz = player.z - Math.sin(c.yaw) * CAM.shoulder, gy = player.y + CAM.height;
  if (!c.init) { c.tx = gx; c.ty = gy; c.tz = gz; c.init = true; }
  else { c.tx = damp(c.tx, gx, CAM.follow, dt); c.ty = damp(c.ty, gy, CAM.follow, dt); c.tz = damp(c.tz, gz, CAM.follow, dt); }

  const want = distance * (player.sprinting ? 1.1 : 1);
  const cp = Math.cos(c.pitch), dirX = Math.sin(c.yaw) * cp, dirY = -Math.sin(c.pitch), dirZ = Math.cos(c.yaw) * cp;
  let d = want;
  // troncos e rochas entre o alvo e a câmera
  const bx = c.tx - dirX * d, bz = c.tz - dirZ * d;
  d *= world.obstacles.segmentFreeFraction(c.tx, c.tz, bx, bz, 0.25);
  // terreno entre o alvo e a câmera
  for (let s = 1; s <= 6; s++) {
    const t = (s / 6) * d, px = c.tx - dirX * t, pz = c.tz - dirZ * t, py = c.ty - dirY * t;
    if (py < world.heightAt(px, pz) + 0.3) { d = Math.max(CAM.minDistance, t - 0.35); break; }
  }
  d = Math.max(CAM.minDistance, d);
  c.dist = d < c.dist ? d : damp(c.dist, d, 8, dt);
  c.x = c.tx - dirX * c.dist; c.y = c.ty - dirY * c.dist; c.z = c.tz - dirZ * c.dist;
  const floor = world.heightAt(c.x, c.z) + CAM.groundClear;
  if (c.y < floor) c.y = floor;
  const vx = c.tx - c.x, vy = c.ty - c.y, vz = c.tz - c.z, l = Math.hypot(vx, vy, vz) || 1;
  c.rotY = Math.atan2(vx, vz);
  c.rotX = Math.asin(clamp(-vy / l, -1, 1));
  return c;
}
