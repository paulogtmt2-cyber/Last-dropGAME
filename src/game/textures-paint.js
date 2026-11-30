// Pintores de textura procedurais (originais, sem licença externa). Recebem um contexto 2D de canvas.
import { mulberry32, valueNoise, fbm, lerp, clamp, smoothstep } from './math.js';
import { WORLD, riverDistance, sampleChannel } from './terrain-data.js';

const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;
export const yieldFrame = () => new Promise((r) => setTimeout(r, 0));

/** Aglomerado de folhas (alfa recortado nas bordas). */
export function paintLeafCluster(ctx, size, seed, hueBase = 105) {
  const rng = mulberry32(seed);
  ctx.clearRect(0, 0, size, size);
  const draw = (count, lMin, lMax, scale) => {
    for (let i = 0; i < count; i++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * size * 0.43, x = size / 2 + Math.cos(a) * r, y = size / 2 + Math.sin(a) * r * 0.92;
      const rx = size * (0.035 + rng() * 0.04) * scale, ry = rx * (0.42 + rng() * 0.18);
      ctx.fillStyle = hsl(hueBase + rng() * 28 - 8, 38 + rng() * 22, lMin + rng() * (lMax - lMin));
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rng() * Math.PI, 0, Math.PI * 2); ctx.fill();
    }
  };
  draw(120, 22, 32, 1.15); // camada interna escura
  draw(150, 32, 45, 1);
  draw(90, 43, 57, 0.9); // luzes
}

/** Ramo de conífera: haste central + agulhas. */
export function paintFrond(ctx, size, seed) {
  const rng = mulberry32(seed);
  ctx.clearRect(0, 0, size, size);
  ctx.lineCap = 'round';
  ctx.strokeStyle = hsl(28, 30, 18); ctx.lineWidth = size * 0.012;
  ctx.beginPath(); ctx.moveTo(size / 2, size); ctx.lineTo(size / 2, size * 0.04); ctx.stroke();
  for (let k = 0; k < 150; k++) {
    const t = rng(), y = size * (0.97 - t * 0.9), side = rng() < 0.5 ? -1 : 1, len = size * (0.46 - t * 0.3) * (0.55 + rng() * 0.45);
    ctx.strokeStyle = hsl(128 + rng() * 14, 34 + rng() * 14, 28 + rng() * 18);
    ctx.lineWidth = size * (0.006 + rng() * 0.006);
    ctx.beginPath(); ctx.moveTo(size / 2, y); ctx.lineTo(size / 2 + side * len, y - len * (0.25 + rng() * 0.25)); ctx.stroke();
  }
}

/** Tufo de lâminas de grama (base opaca para cima transparente). */
export function paintGrassBlades(ctx, size, seed, flowers = false) {
  const rng = mulberry32(seed);
  ctx.clearRect(0, 0, size, size);
  ctx.lineCap = 'round';
  for (let b = 0; b < 46; b++) {
    const x0 = size * (0.1 + rng() * 0.8), h = size * (0.45 + rng() * 0.5), lean = (rng() - 0.5) * size * 0.4;
    const g = ctx.createLinearGradient(0, size, 0, size - h);
    g.addColorStop(0, hsl(100, 43, 28)); g.addColorStop(0.6, hsl(94 + rng() * 14, 50, 43)); g.addColorStop(1, hsl(76 + rng() * 20, 55, 56));
    ctx.strokeStyle = g; ctx.lineWidth = size * (0.012 + rng() * 0.016);
    ctx.beginPath(); ctx.moveTo(x0, size); ctx.quadraticCurveTo(x0 + lean * 0.3, size - h * 0.6, x0 + lean, size - h); ctx.stroke();
  }
  if (flowers) {
    const palette = [[48, 95, 62], [335, 70, 66], [275, 55, 68], [0, 0, 94]];
    for (let f = 0; f < 9; f++) {
      const c = palette[Math.floor(rng() * palette.length)], x = size * (0.15 + rng() * 0.7), y = size * (0.12 + rng() * 0.5);
      ctx.strokeStyle = hsl(100, 40, 24); ctx.lineWidth = size * 0.01;
      ctx.beginPath(); ctx.moveTo(x, size); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = hsl(c[0], c[1], c[2]); ctx.beginPath(); ctx.arc(x, y, size * 0.034, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = hsl(46, 90, 52); ctx.beginPath(); ctx.arc(x, y, size * 0.012, 0, Math.PI * 2); ctx.fill();
    }
  }
}

/** Casca: estrias verticais marrons. */
export function paintBark(ctx, size, seed) {
  const rng = mulberry32(seed);
  ctx.fillStyle = hsl(28, 24, 20); ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 380; i++) {
    const x = rng() * size, w = size * (0.004 + rng() * 0.014), y = rng() * size, h = size * (0.08 + rng() * 0.35);
    ctx.fillStyle = hsl(24 + rng() * 14, 18 + rng() * 14, 9 + rng() * 22, 0.55 + rng() * 0.4);
    ctx.fillRect(x, y, w, h);
    if (y + h > size) ctx.fillRect(x, y - size, w, h);
  }
}

/** Pedra: manchas, rachaduras e grão. */
export function paintRock(ctx, size, seed) {
  const rng = mulberry32(seed);
  ctx.fillStyle = hsl(40, 5, 52); ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 700; i++) {
    ctx.fillStyle = hsl(35 + rng() * 25, 4 + rng() * 8, 30 + rng() * 40, 0.25 + rng() * 0.35);
    ctx.beginPath(); ctx.ellipse(rng() * size, rng() * size, size * (0.01 + rng() * 0.06), size * (0.01 + rng() * 0.04), rng() * 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = hsl(30, 8, 20, 0.55); ctx.lineWidth = size * 0.004;
  for (let c = 0; c < 14; c++) {
    let x = rng() * size, y = rng() * size;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let s = 0; s < 7; s++) { x += (rng() - 0.5) * size * 0.14; y += (rng() - 0.3) * size * 0.1; ctx.lineTo(x, y); }
    ctx.stroke();
  }
}

/** Cor da água: azul-esverdeado translúcido com variação suave. */
export function paintWaterColor(ctx, size, seed = 5) {
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const n = fbm(x / size * 6, y / size * 6, { octaves: 3, seed });
    const k = (y * size + x) * 4;
    img.data[k] = 28 + n * 40; img.data[k + 1] = 82 + n * 60; img.data[k + 2] = 96 + n * 54; img.data[k + 3] = 205 + n * 40;
  }
  ctx.putImageData(img, 0, 0);
}

/** Mapa normal de ondulação periódico (repete sem emendas). Retorna RGBA. */
export function waterNormalPixels(size) {
  const waves = [[3, 2, 1, 0.5], [5, -3, 2.1, 0.35], [-4, 6, 3.7, 0.25], [9, 5, 0.6, 0.15], [7, -8, 4.4, 0.12]];
  const out = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    let dhu = 0, dhv = 0;
    for (const [fx, fy, ph, amp] of waves) {
      const c = Math.cos(2 * Math.PI * (fx * u + fy * v) + ph) * amp * 2 * Math.PI;
      dhu += c * fx; dhv += c * fy;
    }
    const s = 0.045, nx = -dhu * s, ny = -dhv * s, l = Math.hypot(nx, ny, 1), k = (y * size + x) * 4;
    out[k] = (nx / l * 0.5 + 0.5) * 255; out[k + 1] = (ny / l * 0.5 + 0.5) * 255; out[k + 2] = (1 / l * 0.5 + 0.5) * 255; out[k + 3] = 255;
  }
  return out;
}

/** Degradê do domo do céu (topo do canvas = zênite). */
export function paintSky(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#2789dc'); g.addColorStop(0.28, '#69b6ee'); g.addColorStop(0.46, '#b8e2fa'); g.addColorStop(0.5, '#e0f1fa'); g.addColorStop(0.58, '#e0f1fa'); g.addColorStop(1, '#b7cdd6');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  // nuvens suaves nas faixas altas do céu
  const rng = mulberry32(77);
  for (let i = 0; i < 38; i++) {
    const x = rng() * w, y = h * (0.18 + rng() * 0.26), rx = w * (0.04 + rng() * 0.08), ry = rx * (0.22 + rng() * 0.12);
    const rg = ctx.createRadialGradient(x, y, 0, x, y, rx);
    rg.addColorStop(0, 'rgba(255,255,255,0.72)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg; ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx); ctx.translate(-x, -y); ctx.beginPath(); ctx.arc(x, y, rx, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
}

export function paintSunGlow(ctx, size) {
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,250,230,1)'); g.addColorStop(0.08, 'rgba(255,240,200,0.95)'); g.addColorStop(0.2, 'rgba(255,225,160,0.35)'); g.addColorStop(1, 'rgba(255,210,130,0)');
  ctx.clearRect(0, 0, size, size); ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
}

/**
 * Textura de cor do terreno (RGBA). Pixel (px,py): x = -half + (px+.5)/W*size ; z = -half + (1-(py+.5)/H)*size
 * (topo da imagem = norte), compatível com DynamicTexture invertY padrão e UV (u=x, v=z).
 */
export async function bakeTerrainColor(field, surf, texSize, onProgress) {
  const W = texSize, H = texSize, out = new Uint8ClampedArray(W * H * 4), half = WORLD.half, span = WORLD.size;
  const sunX = -0.55, sunZ = 0.4;
  for (let py = 0; py < H; py++) {
    const z = -half + (1 - (py + 0.5) / H) * span;
    for (let px = 0; px < W; px++) {
      const x = -half + ((px + 0.5) / W) * span, k = (py * W + px) * 4;
      const lush = sampleChannel(field, surf.lush, x, z), dirt = clamp(sampleChannel(field, surf.dirt, x, z), 0, 1);
      const rock = sampleChannel(field, surf.rock, x, z), bank = sampleChannel(field, surf.bank, x, z), ao = sampleChannel(field, surf.ao, x, z);
      const n1 = valueNoise(x * 1.7, z * 1.7, 3), n2 = valueNoise(x * 8.5, z * 8.5, 5), n3 = valueNoise(x * 31, z * 31, 9);
      const mott = 0.8 + 0.34 * n1 + 0.2 * (n2 - 0.5) + 0.12 * (n3 - 0.5);
      let r = lerp(0.40, 0.25, lush) * mott, g = lerp(0.58, 0.53, lush) * mott, b = lerp(0.24, 0.16, lush) * mott;
      const mix = (cr, cg, cb, w) => { r = lerp(r, cr, w); g = lerp(g, cg, w); b = lerp(b, cb, w); };
      mix(0.4 * (0.9 + 0.2 * n2), 0.33 * (0.9 + 0.2 * n2), 0.24, bank * 0.75);
      mix(0.48 * (0.82 + 0.3 * n2), 0.36 * (0.82 + 0.3 * n2), 0.23 * (0.85 + 0.25 * n2), dirt);
      mix(0.52 * (0.78 + 0.45 * n3), 0.5 * (0.78 + 0.45 * n3), 0.47 * (0.78 + 0.45 * n3), rock);
      const dr = riverDistance(x, z);
      if (z > WORLD.riverZMin - 12 && z < WORLD.riverZMax + 12) mix(0.16, 0.19, 0.16, 1 - smoothstep(2.2, 4.8, dr));
      // relevo falso: derivada da altura na direção do sol
      const hx = field.sample(x + 0.35, z + 0.35 * (sunZ / Math.abs(sunX))) - field.sample(x - 0.35, z - 0.35 * (sunZ / Math.abs(sunX)));
      const shade = clamp(ao * (1 - hx * 0.55) * (0.98 + 0.08 * n3), 0.72, 1.18);
      out[k] = clamp(r * shade * 255, 0, 255); out[k + 1] = clamp(g * shade * 255, 0, 255); out[k + 2] = clamp(b * shade * 255, 0, 255); out[k + 3] = 255;
    }
    if (py % 48 === 47) { if (onProgress) onProgress((py + 1) / H); await yieldFrame(); }
  }
  return out;
}
