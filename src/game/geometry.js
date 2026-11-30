// Geradores de malha puros (arrays tipados). Nenhuma chamada ao Babylon: tudo testável em Node.
import { mulberry32, fbm, clamp, lerp } from './math.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Geometria em listas simples; convertida em Float32Array/Uint32Array por finalize(). */
export class Geo {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  get vertexCount() { return this.p.length / 3; }
  vert(pos, nrm, uv, col = [1, 1, 1, 1]) { this.p.push(pos[0], pos[1], pos[2]); this.n.push(nrm[0], nrm[1], nrm[2]); this.uv.push(uv[0], uv[1]); this.c.push(col[0], col[1], col[2], col[3]); return this.vertexCount - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  append(g) {
    const off = this.vertexCount;
    for (const v of g.p) this.p.push(v); for (const v of g.n) this.n.push(v); for (const v of g.uv) this.uv.push(v); for (const v of g.c) this.c.push(v);
    for (const idx of g.i) this.i.push(idx + off);
    return this;
  }
  finalize() {
    return { positions: new Float32Array(this.p), normals: new Float32Array(this.n), uvs: new Float32Array(this.uv), colors: new Float32Array(this.c), indices: new Uint32Array(this.i), vertexCount: this.vertexCount, triangleCount: this.i.length / 3 };
  }
}

/** Normais suaves por vértice (média ponderada pela área). */
export function computeNormals(positions, indices) {
  const nrm = new Float32Array(positions.length);
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3, b = indices[t + 1] * 3, c = indices[t + 2] * 3;
    const e1 = [positions[b] - positions[a], positions[b + 1] - positions[a + 1], positions[b + 2] - positions[a + 2]];
    const e2 = [positions[c] - positions[a], positions[c + 1] - positions[a + 1], positions[c + 2] - positions[a + 2]];
    const f = cross(e1, e2);
    for (const k of [a, b, c]) { nrm[k] += f[0]; nrm[k + 1] += f[1]; nrm[k + 2] += f[2]; }
  }
  for (let v = 0; v < nrm.length; v += 3) {
    const l = Math.hypot(nrm[v], nrm[v + 1], nrm[v + 2]) || 1;
    nrm[v] /= l; nrm[v + 1] /= l; nrm[v + 2] /= l;
  }
  return nrm;
}

/** Terreno: grade regular com normais analíticas do HeightField. */
export function buildTerrainGeometry(field, size, half, step) {
  const n = Math.round(size / step) + 1;
  const positions = new Float32Array(n * n * 3), normals = new Float32Array(n * n * 3), uvs = new Float32Array(n * n * 2);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = -half + i * step, z = -half + j * step, k = j * n + i;
      positions[k * 3] = x; positions[k * 3 + 1] = field.sample(x, z); positions[k * 3 + 2] = z;
      const nn = field.normal(x, z, Math.max(0.6, step * 0.6));
      normals[k * 3] = nn[0]; normals[k * 3 + 1] = nn[1]; normals[k * 3 + 2] = nn[2];
      uvs[k * 2] = i / (n - 1); uvs[k * 2 + 1] = j / (n - 1);
    }
  }
  const indices = new Uint32Array((n - 1) * (n - 1) * 6);
  let t = 0;
  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      indices[t++] = a; indices[t++] = c; indices[t++] = b;
      indices[t++] = b; indices[t++] = c; indices[t++] = d;
    }
  }
  return { positions, normals, uvs, indices, vertexCount: n * n, triangleCount: indices.length / 3, n };
}

/** Tubo ao longo de um caminho com raios variáveis (transporte paralelo do referencial). */
export function tube(path, radii, sides = 7, vRepeat = 1, color = [1, 1, 1, 1]) {
  const g = new Geo();
  let u = null, dist = 0;
  for (let i = 0; i < path.length; i++) {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
    const t = norm(sub(b, a));
    if (!u) { const ref = Math.abs(t[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0]; u = norm(cross(ref, t)); }
    else u = norm(sub(u, mul(t, dot(u, t))));
    const v = cross(t, u);
    if (i > 0) dist += len(sub(path[i], path[i - 1]));
    for (let s = 0; s <= sides; s++) {
      const ang = (s / sides) * Math.PI * 2, nx = add(mul(u, Math.cos(ang)), mul(v, Math.sin(ang)));
      g.vert(add(path[i], mul(nx, radii[i])), nx, [s / sides, dist * vRepeat], color);
    }
  }
  const ring = sides + 1;
  for (let i = 0; i < path.length - 1; i++) {
    for (let s = 0; s < sides; s++) {
      const a = i * ring + s, b = a + 1, c = a + ring, d = c + 1;
      g.tri(a, c, b); g.tri(b, c, d);
    }
  }
  return g;
}

/** Cartão (quad) orientado. right/up são vetores de meia largura/altura. normal define o sombreamento. */
export function quad(g, center, right, up, normalFn, color) {
  const corners = [sub(sub(center, right), up), sub(add(center, right), up), add(add(center, right), up), add(sub(center, right), up)];
  const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const ids = corners.map((p, k) => g.vert(p, normalFn(p), uvs[k], color));
  g.tri(ids[0], ids[1], ids[2]); g.tri(ids[0], ids[2], ids[3]);
}


// Organic, closed canopy surface: asymmetric silhouette and smooth radial normals.
// Uses opaque vertex colors rather than intersecting alpha cards.
function canopyLobe(g, center, radius, rng, color, rings = 5, sides = 8) {
  const first = g.vertexCount, phase = rng() * Math.PI * 2;
  for (let j = 0; j <= rings; j++) {
    const phi = Math.PI * j / rings, y = Math.cos(phi), s = Math.sin(phi);
    for (let k = 0; k <= sides; k++) {
      const a = 2 * Math.PI * k / sides, x = s * Math.cos(a), z = s * Math.sin(a);
      const irregular = 1 + 0.12 * Math.sin(a * 3 + phase) * s + 0.07 * Math.cos(phi * 5 + a * 2 + phase) * s;
      const pos = [center[0] + x * radius[0] * irregular, center[1] + y * radius[1] * irregular, center[2] + z * radius[2] * irregular];
      const n = norm([x / radius[0], y / radius[1], z / radius[2]]);
      const shade = 0.84 + 0.16 * (y + 1) / 2 + 0.035 * Math.sin(a * 3 + phase) * s;
      g.vert(pos, n, [k / sides, j / rings], [color[0] * shade, color[1] * shade, color[2] * shade, 1]);
    }
  }
  for (let j = 0; j < rings; j++) for (let k = 0; k < sides; k++) {
    const a = first + j * (sides + 1) + k, b = a + sides + 1;
    if (j !== 0) g.tri(a, b, a + 1);
    if (j !== rings - 1) g.tri(a + 1, b, b + 1);
  }
}

function crownNormal(center, up = 0.45) {
  return (p) => norm(add(norm(sub(p, center)), [0, up, 0]));
}

/** Árvore de folhas largas: tronco e galhos (casca) + cartões de folhagem. */
export function buildBroadleaf(seed) {
  const rng = mulberry32(seed);
  const trunkH = 4 + rng() * 1.6, bend = (rng() - 0.5) * 0.9, r0 = 0.26 + rng() * 0.08;
  const wood = new Geo();
  const trunkPath = [], radii = [];
  const segs = 9;
  for (let k = 0; k <= segs; k++) {
    const t = k / segs;
    trunkPath.push([Math.sin(t * 2.2) * bend * t, t * trunkH, Math.cos(t * 1.7) * bend * 0.5 * t]);
    radii.push(r0 * (1 - t * 0.72) * (1 + (k === 0 ? 0.35 : 0)));
  }
  wood.append(tube(trunkPath, radii, 8, 0.28, [0.92, 0.88, 0.84, 1]));

  const crownC = [trunkPath[segs][0], trunkH + 1.3, trunkPath[segs][2]];
  const crownR = 2.5 + rng() * 0.9;
  const tips = [];
  const nb = 4 + Math.floor(rng() * 3);
  for (let b = 0; b < nb; b++) {
    const at = trunkPath[Math.floor(segs * (0.5 + rng() * 0.45))];
    const yaw = rng() * Math.PI * 2, up = 0.55 + rng() * 0.5, l = 1.6 + rng() * 1.5;
    const dir = norm([Math.cos(yaw), up, Math.sin(yaw)]);
    const bp = [], br = [];
    for (let k = 0; k <= 4; k++) { const t = k / 4; bp.push(add(at, mul(dir, l * t + 0.0))); bp[k][1] += Math.sin(t * 2) * 0.2; br.push(0.11 * (1 - t * 0.8)); }
    wood.append(tube(bp, br, 5, 0.3, [0.92, 0.88, 0.84, 1]));
    tips.push(bp[4]);
  }

  const leaves = new Geo();
  canopyLobe(leaves, crownC, [crownR * .78, crownR * .74, crownR * .78], rng, [.42,.73,.25]);
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3 + rng() * .35;
    const center = add(crownC, [Math.cos(angle) * crownR * .59, (rng() - .5) * crownR * .55, Math.sin(angle) * crownR * .59]);
    const s = crownR * (.51 + rng() * .13);
    canopyLobe(leaves, center, [s, s * (.78 + rng() * .27), s], rng, [.34 + rng()*.12, .59 + rng()*.13, .17 + rng()*.08]);
  }
  return { wood: wood.finalize(), leaves: leaves.finalize(), height: trunkH + crownR * 1.4, trunkRadius: r0 };
}

/** Conífera: tronco reto + camadas de ramos (cartões de agulhas) inclinados para baixo. */
export function buildConifer(seed) {
  const rng = mulberry32(seed);
  const h = 7.5 + rng() * 3.5, r0 = 0.22 + rng() * 0.06;
  const wood = new Geo();
  const path = [], radii = [];
  for (let k = 0; k <= 8; k++) { const t = k / 8; path.push([Math.sin(t * 3) * 0.1, t * h, 0]); radii.push(r0 * (1 - t * 0.9) + 0.015); }
  wood.append(tube(path, radii, 7, 0.28, [0.8, 0.78, 0.76, 1]));
  const leaves = new Geo();
  const layers = 9;
  for (let L = 0; L < layers; L++) {
    const t = L / (layers - 1), y = h * (0.2 + 0.78 * t), reach = (1 - t * 0.85) * 2.1 + 0.25;
    const fronds = 9 - Math.floor(t * 3), off = rng() * Math.PI;
    for (let f = 0; f < fronds; f++) {
      const ang = off + (f / fronds) * Math.PI * 2 + (rng() - 0.5) * 0.25;
      const dx = Math.cos(ang), dz = Math.sin(ang), drop = 0.35 + 0.1 * rng();
      const c = [dx * reach * 0.5, y - drop * reach * 0.5, dz * reach * 0.5];
      const right = [-dz * reach * 0.55, 0, dx * reach * 0.55];
      const up = [dx * reach * 0.5, -drop * reach * 0.5, dz * reach * 0.5];
      const shade = 0.62 + 0.38 * (1 - Math.abs(f / fronds - 0.5)) * rng() + 0.15 * t;
      quad(leaves, c, right, up, (p) => norm(add(norm([p[0], 0.2, p[2]]), [0, 0.5, 0])), [shade, shade, shade * 0.95, 1]);
    }
  }
  return { wood: wood.finalize(), leaves: leaves.finalize(), height: h, trunkRadius: r0 };
}

/** Arbusto baixo: só folhagem. */
export function buildBush(seed) {
  const rng = mulberry32(seed);
  const g = new Geo(), R = .85 + rng() * .3;
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5, s = R * (.58 + rng() * .17);
    canopyLobe(g, [Math.cos(a)*R*.43, .5+rng()*.22, Math.sin(a)*R*.43], [s,s*.8,s], rng, [.30+rng()*.10,.58+rng()*.12,.19+rng()*.06],4,7);
  }
  return { leaves: g.finalize(), height: 1.3 };
}

/** Rocha: icosfera subdividida, deslocada por ruído, base achatada e cor por inclinação (musgo no topo). */
export function buildRock(seed, subdivisions = 3) {
  const rng = mulberry32(seed);
  const t = (1 + Math.sqrt(5)) / 2;
  let verts = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm);
  let faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let s = 0; s < subdivisions; s++) {
    const cache = new Map(), next = [];
    const mid = (a, b) => {
      const key = a < b ? a * 100000 + b : b * 100000 + a;
      if (cache.has(key)) return cache.get(key);
      verts.push(norm(mul(add(verts[a], verts[b]), 0.5)));
      cache.set(key, verts.length - 1);
      return verts.length - 1;
    };
    for (const [a, b, c] of faces) { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
    faces = next;
  }
  const sx = 1 + rng() * 0.35, sy = 0.62 + rng() * 0.25, sz = 0.85 + rng() * 0.3, off = rng() * 50;
  const positions = new Float32Array(verts.length * 3);
  verts.forEach((v, k) => {
    const n1 = fbm(v[0] * 1.6 + off, v[2] * 1.6 + v[1] * 1.1, { octaves: 3, seed: seed + 3 });
    const n2 = fbm(v[0] * 4.5 + off, v[1] * 4.5 + v[2] * 3, { octaves: 2, seed: seed + 9 });
    const r = 1 + (n1 - 0.5) * 0.7 + (n2 - 0.5) * 0.16;
    positions[k * 3] = v[0] * r * sx; positions[k * 3 + 1] = Math.max(v[1] * r * sy, -0.32); positions[k * 3 + 2] = v[2] * r * sz;
  });
  const indices = new Uint32Array(faces.length * 3);
  faces.forEach((f, k) => { indices[k * 3] = f[0]; indices[k * 3 + 1] = f[1]; indices[k * 3 + 2] = f[2]; });
  const normals = computeNormals(positions, indices);
  const colors = new Float32Array(verts.length * 4), uvs = new Float32Array(verts.length * 2);
  for (let k = 0; k < verts.length; k++) {
    const ny = normals[k * 3 + 1], px = positions[k * 3], py = positions[k * 3 + 1], pz = positions[k * 3 + 2];
    const grain = 0.82 + 0.3 * fbm(px * 5, pz * 5 + py * 3, { octaves: 3, seed: seed + 17 });
    const moss = clamp((ny - 0.55) * 2.2, 0, 1) * fbm(px * 3 + 9, pz * 3, { octaves: 2, seed: seed + 21 });
    colors[k * 4] = lerp(grain, 0.42, moss); colors[k * 4 + 1] = lerp(grain, 0.55, moss); colors[k * 4 + 2] = lerp(grain * 0.97, 0.25, moss); colors[k * 4 + 3] = 1;
    uvs[k * 2] = px * 0.5 + 0.5 + py * 0.15; uvs[k * 2 + 1] = pz * 0.5 + 0.5 + py * 0.15;
  }
  let maxR = 0;
  for (let k = 0; k < verts.length; k++) maxR = Math.max(maxR, Math.hypot(positions[k * 3], positions[k * 3 + 2]));
  return { positions, normals, uvs, colors, indices, vertexCount: verts.length, triangleCount: faces.length, radius: maxR };
}

/** Tufo de grama/flores: 3 cartões cruzados com base escura (oclusão) e topo claro. */
export function buildTuft(seed, width = 0.8, height = 0.6) {
  const rng = mulberry32(seed), g = new Geo();
  for (let q = 0; q < 3; q++) {
    const ang = (q / 3) * Math.PI + rng() * 0.3, cx = Math.cos(ang) * width * 0.5, cz = Math.sin(ang) * width * 0.5;
    const nrm = [0, 1, 0];
    const bl = [-cx, 0, -cz], br = [cx, 0, cz], tl = [-cx * 0.9, height, -cz * 0.9], tr = [cx * 0.9, height, cz * 0.9];
    const a = g.vert(bl, nrm, [0, 0], [0.55, 0.55, 0.55, 1]), b = g.vert(br, nrm, [1, 0], [0.55, 0.55, 0.55, 1]);
    const c = g.vert(tr, nrm, [1, 1], [1, 1, 1, 1]), d = g.vert(tl, nrm, [0, 1], [1, 1, 1, 1]);
    g.tri(a, b, c); g.tri(a, c, d);
  }
  return g.finalize();
}

/** Fita de água seguindo uma polilinha central (largura total = 2*halfWidth). */
export function buildRibbon(points, halfWidth, vScale = 0.12) {
  const g = new Geo();
  let dist = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
    const tx = b[0] - a[0], tz = b[2] - a[2], l = Math.hypot(tx, tz) || 1;
    const nx = -tz / l, nz = tx / l;
    if (i > 0) dist += Math.hypot(points[i][0] - points[i - 1][0], points[i][2] - points[i - 1][2]);
    g.vert([points[i][0] - nx * halfWidth, points[i][1], points[i][2] - nz * halfWidth], [0, 1, 0], [0, dist * vScale]);
    g.vert([points[i][0] + nx * halfWidth, points[i][1], points[i][2] + nz * halfWidth], [0, 1, 0], [1, dist * vScale]);
  }
  for (let i = 0; i < points.length - 1; i++) { const a = i * 2; g.tri(a, a + 1, a + 2); g.tri(a + 1, a + 3, a + 2); }
  return g.finalize();
}
