// HUD: bússola, minimapa (rotaciona com a câmera) e utilidades. Desenho em canvas 2D, sem dependências.
import { bakeTerrainColor } from './textures-paint.js';
import { WORLD } from './terrain-data.js';

const TAU = Math.PI * 2;
const norm360 = (d) => ((d % 360) + 360) % 360;

export class Compass {
  constructor(canvas) { this.c = canvas; this.ctx = canvas.getContext('2d'); this.w = canvas.width; this.h = canvas.height; }
  /** pins: [{ bearing (graus, 0 = norte), color }] pontos de interesse mostrados na faixa. */
  draw(yaw, pins = []) {
    const { ctx, w, h } = this, heading = norm360((yaw * 180) / Math.PI), ppd = 3.4;
    ctx.clearRect(0, 0, w, h);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let a = Math.floor((heading - 55) / 5) * 5; a <= heading + 55; a += 5) {
      const x = w / 2 + (a - heading) * ppd, deg = norm360(a), major = deg % 90 === 0, mid = deg % 30 === 0;
      const edge = 1 - Math.min(1, Math.abs(a - heading) / 55);
      ctx.globalAlpha = 0.25 + 0.75 * edge;
      ctx.strokeStyle = major ? '#f1d58a' : '#cfc7b0'; ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath(); ctx.moveTo(x, h - 4); ctx.lineTo(x, h - (major ? 14 : mid ? 11 : 7)); ctx.stroke();
      if (major || mid) {
        ctx.fillStyle = major ? '#f1d58a' : '#cfc7b0'; ctx.font = (major ? 'bold 13px' : '10px') + ' system-ui, sans-serif';
        ctx.fillText(major ? ({ 0: 'N', 90: 'L', 180: 'S', 270: 'O' })[deg] : String(deg), x, h - 22);
      }
    }
    for (const pin of pins) {
      let d = norm360(pin.bearing - heading); if (d > 180) d -= 360;
      if (Math.abs(d) > 55) continue;
      const x = w / 2 + d * ppd; ctx.fillStyle = pin.color || '#7fd0ff';
      ctx.beginPath(); ctx.moveTo(x, h - 30); ctx.lineTo(x + 5, h - 24); ctx.lineTo(x, h - 18); ctx.lineTo(x - 5, h - 24); ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1; ctx.fillStyle = '#f1d58a';
    ctx.beginPath(); ctx.moveTo(w / 2 - 5, 3); ctx.lineTo(w / 2 + 5, 3); ctx.lineTo(w / 2, 11); ctx.closePath(); ctx.fill();
  }
}

export class Minimap {
  constructor(canvas, field, surf) { this.c = canvas; this.ctx = canvas.getContext('2d'); this.field = field; this.surf = surf; this.src = null; this.size = 160; this.radiusM = 55; this.zooms = [35, 55, 90]; }
  cycleZoom() { this.radiusM = this.zooms[(this.zooms.indexOf(this.radiusM) + 1) % this.zooms.length]; return this.radiusM; }
  async build() {
    const px = await bakeTerrainColor(this.field, this.surf, this.size);
    const off = document.createElement('canvas'); off.width = off.height = this.size;
    off.getContext('2d').putImageData(new ImageData(px, this.size, this.size), 0, 0);
    this.src = off;
  }
  draw(player, yaw, pois = []) {
    const { ctx } = this, W = this.c.width, R = W / 2 - 3;
    ctx.clearRect(0, 0, W, W);
    if (!this.src) return;
    const kSrc = this.size / WORLD.size, sx = (player.x + WORLD.half) * kSrc, sy = (1 - (player.z + WORLD.half) / WORLD.size) * this.size, k = R / this.radiusM / kSrc;
    ctx.save();
    ctx.beginPath(); ctx.arc(W / 2, W / 2, R, 0, TAU); ctx.clip();
    ctx.fillStyle = '#0b130f'; ctx.fillRect(0, 0, W, W);
    ctx.translate(W / 2, W / 2); ctx.rotate(-yaw); ctx.scale(k, k);
    ctx.imageSmoothingEnabled = true; ctx.drawImage(this.src, -sx, -sy);
    ctx.restore();
    // pontos de interesse (dentro do raio do minimapa; fora dele ficam presos na borda)
    for (const poi of pois) {
      const dx = (poi.x - player.x) * (R / this.radiusM), dz = (poi.z - player.z) * (R / this.radiusM);
      const c = Math.cos(-yaw), sn = Math.sin(-yaw), rx = dx * c + dz * sn, ry = -(-dx * sn + dz * c); // gira como o mapa
      const l = Math.hypot(rx, ry), k2 = l > R - 8 ? (R - 8) / l : 1;
      ctx.fillStyle = poi.color || '#7fd0ff'; ctx.strokeStyle = '#08131a'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(W / 2 + rx * k2, W / 2 + ry * k2, 4.5, 0, TAU); ctx.fill(); ctx.stroke();
    }
    ctx.strokeStyle = '#d7b76a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(W / 2, W / 2, R, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#f5e2a8'; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('N', W / 2 - (R - 9) * Math.sin(yaw), W / 2 - (R - 9) * Math.cos(yaw));
    ctx.save(); ctx.translate(W / 2, W / 2);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#1b1608'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6.5, 7); ctx.lineTo(0, 3.5); ctx.lineTo(-6.5, 7); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}
