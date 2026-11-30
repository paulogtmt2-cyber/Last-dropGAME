// Monta a cena 3D da Clareira Rubi a partir dos dados puros. Cada bloco é isolado por try/catch:
// uma falha em um recurso (ex.: pós-processamento) não derruba o resto.
import { HeightField, buildSurfaceGrid, WORLD, riverX, waterLevel } from './terrain-data.js';
import { scatterWorld, SPAWN } from './scatter.js';
import { ObstacleHash } from './spatial-hash.js';
import * as G from './geometry.js';
import * as P from './textures-paint.js';
import { qualityFor } from './quality.js';
import { clamp } from './math.js';
import { attachWind } from './wind-plugin.js';
import { materialFromSet } from './pbr-materials.js';

const nextFrame = P.yieldFrame;

function makeTexture(B, scene, name, size, paint, { alpha = false, wrap = true, mipmaps = true, aniso = 4 } = {}) {
  const tex = new B.DynamicTexture(name, { width: size, height: size }, scene, mipmaps);
  paint(tex.getContext(), size);
  tex.update();
  tex.hasAlpha = alpha;
  tex.wrapU = tex.wrapV = wrap ? B.Texture.WRAP_ADDRESSMODE : B.Texture.CLAMP_ADDRESSMODE;
  tex.anisotropicFilteringLevel = aniso;
  return tex;
}

function applyGeo(B, mesh, geo) {
  const vd = new B.VertexData();
  vd.positions = geo.positions; vd.normals = geo.normals; vd.uvs = geo.uvs;
  if (geo.colors) vd.colors = geo.colors;
  vd.indices = geo.vertexCount < 65000 ? Uint16Array.from(geo.indices) : geo.indices;
  vd.applyToMesh(mesh, false);
  return mesh;
}

/** Escreve uma matriz de instância (escala, rotação em Y, translação) no formato do Babylon (linhas, vetor-linha). */
function writeInstance(arr, o, x, y, z, rotY, sx, sy, sz) {
  const c = Math.cos(rotY), s = Math.sin(rotY);
  arr[o] = sx * c; arr[o + 1] = 0; arr[o + 2] = -sx * s; arr[o + 3] = 0;
  arr[o + 4] = 0; arr[o + 5] = sy; arr[o + 6] = 0; arr[o + 7] = 0;
  arr[o + 8] = sz * s; arr[o + 9] = 0; arr[o + 10] = sz * c; arr[o + 11] = 0;
  arr[o + 12] = x; arr[o + 13] = y; arr[o + 14] = z; arr[o + 15] = 1;
}

function setInstances(mesh, items, scaleFn = (it) => [it.scale, it.scale, it.scale]) {
  const arr = new Float32Array(Math.max(1, items.length) * 16);
  items.forEach((it, k) => { const [sx, sy, sz] = scaleFn(it); writeInstance(arr, k * 16, it.x, it.y, it.z, it.rot, sx, sy, sz); });
  if (!items.length) { mesh.setEnabled(false); return; }
  mesh.setEnabled(true);
  mesh.thinInstanceSetBuffer('matrix', arr, 16, true);
  mesh.thinInstanceRefreshBoundingInfo(true);
}

export async function buildWorld({ B, engine, quality, onProgress = () => {}, log = () => {}, textureSets = [], rootUrl = (x) => x }) {
  const stats = { terrainTriangles: 0, trees: 0, rocks: 0, bushes: 0, tufts: 0, failures: [] };
  const safe = (label, fn) => { try { return fn(); } catch (e) { stats.failures.push(label + ': ' + (e && e.message)); log('world', label, e); return null; } };
  const step = (f, text) => onProgress(f, text);

  const scene = new B.Scene(engine);
  scene.skipPointerMovePicking = true;
  const camera = new B.FreeCamera('playerCamera', new B.Vector3(0, 5, 0), scene);
  camera.minZ = 0.15; camera.fov = 0.95; camera.inputs.clear();
  scene.activeCamera = camera;

  // ---------- relevo ----------
  step(0.02, 'Calculando relevo');
  const field = new HeightField();
  await nextFrame();
  const surf = buildSurfaceGrid(field);
  await nextFrame();
  const heightAt = (x, z) => field.sample(x, z);
  const obstacles = new ObstacleHash(4);

  // ---------- atmosfera, luzes, tonalidade ----------
  const fogColor = new B.Color3(0.69, 0.83, 0.93);
  scene.clearColor = new B.Color4(fogColor.r, fogColor.g, fogColor.b, 1);
  scene.fogMode = B.Scene.FOGMODE_LINEAR; scene.fogColor = fogColor; scene.fogStart = 35;
  safe('tonemap', () => {
    const ip = scene.imageProcessingConfiguration;
    ip.toneMappingEnabled = true; ip.toneMappingType = B.ImageProcessingConfiguration.TONEMAPPING_ACES;
    ip.exposure = 1.12; ip.contrast = 1.02;
  });
  const hemi = new B.HemisphericLight('sky', new B.Vector3(0, 1, 0), scene);
  hemi.intensity = 0.95; hemi.diffuse = new B.Color3(0.82, 0.9, 1); hemi.groundColor = new B.Color3(0.50, 0.49, 0.39); hemi.specular = B.Color3.Black();
  const sunDir = new B.Vector3(-0.55, -0.62, 0.42).normalize();
  const sun = new B.DirectionalLight('sun', sunDir, scene);
  sun.intensity = 1.18; sun.diffuse = new B.Color3(1, 0.93, 0.8); sun.specular = new B.Color3(0.35, 0.33, 0.28);
  sun.autoUpdateExtends = false; sun.shadowMinZ = 1; sun.shadowMaxZ = 150;

  // ---------- terreno ----------
  step(0.1, 'Gerando textura do terreno');
  const ground = new B.Mesh('terrain', scene);
  const tgeo = G.buildTerrainGeometry(field, WORLD.size, WORLD.half, quality.meshStep);
  applyGeo(B, ground, tgeo);
  stats.terrainTriangles = tgeo.triangleCount;
  const terrainMat = new B.StandardMaterial('terrainMat', scene);
  terrainMat.specularColor = new B.Color3(0.03, 0.03, 0.03); terrainMat.backFaceCulling = false;
  const pixels = await P.bakeTerrainColor(field, surf, quality.bakeSize, (f) => step(0.1 + 0.4 * f, 'Gerando textura do terreno'));
  safe('terrain-texture', () => {
    const tex = new B.DynamicTexture('terrainColor', { width: quality.bakeSize, height: quality.bakeSize }, scene, true);
    tex.getContext().putImageData(new ImageData(pixels, quality.bakeSize, quality.bakeSize), 0, 0);
    // ?flipv=1 inverte a orientação norte-sul da textura caso, no navegador real, ela apareça espelhada em relação ao relevo.
    tex.update(!(typeof location !== 'undefined' && /[?&]flipv=1/.test(location.search)));
    tex.wrapU = tex.wrapV = B.Texture.CLAMP_ADDRESSMODE; tex.anisotropicFilteringLevel = 8;
    terrainMat.diffuseTexture = tex;
  });
  ground.material = terrainMat; ground.isPickable = false; ground.receiveShadows = true;
  await nextFrame();

  // ---------- céu ----------
  step(0.52, 'Céu e atmosfera');
  const sky = B.MeshBuilder.CreateSphere('skyDome', { diameter: 100, segments: 24, sideOrientation: B.Mesh.BACKSIDE }, scene);
  sky.metadata = { sky: true }; sky.infiniteDistance = true; sky.isPickable = false; sky.renderingGroupId = 0;
  const skyMat = new B.StandardMaterial('skyMat', scene);
  skyMat.disableLighting = true; skyMat.backFaceCulling = false; skyMat.fogEnabled = false; skyMat.disableDepthWrite = true;
  skyMat.diffuseColor = B.Color3.Black(); skyMat.specularColor = B.Color3.Black();
  skyMat.emissiveTexture = makeTexture(B, scene, 'skyTex', 512, (c, s) => P.paintSky(c, s, s), { wrap: false, mipmaps: false, aniso: 1 });
  sky.material = skyMat;
  const glow = B.MeshBuilder.CreatePlane('sunGlow', { size: 1 }, scene);
  glow.metadata = { sky: true }; glow.billboardMode = B.Mesh.BILLBOARDMODE_ALL; glow.infiniteDistance = true; glow.isPickable = false; glow.renderingGroupId = 0;
  const glowMat = new B.StandardMaterial('sunGlowMat', scene);
  const glowTex = makeTexture(B, scene, 'sunGlowTex', 128, (c, s) => P.paintSunGlow(c, s), { alpha: true, wrap: false, mipmaps: false, aniso: 1 });
  glowMat.emissiveTexture = glowTex; glowMat.opacityTexture = glowTex; glowMat.disableLighting = true; glowMat.backFaceCulling = false;
  glowMat.fogEnabled = false; glowMat.disableDepthWrite = true; glowMat.alphaMode = B.Engine.ALPHA_ADD;
  glowMat.diffuseColor = B.Color3.Black(); glowMat.specularColor = B.Color3.Black();
  glow.material = glowMat;
  // tudo que for criado a partir daqui desenha depois do céu
  scene.onNewMeshAddedObservable.add((m) => { if (!m.metadata || !m.metadata.sky) m.renderingGroupId = 1; });
  ground.renderingGroupId = 1;
  await nextFrame();

  // ---------- materiais de vegetação e rochas ----------
  step(0.58, 'Texturas de vegetação');
  const leafTex = makeTexture(B, scene, 'leafTex', 512, (c, s) => P.paintLeafCluster(c, s, 11, 105), { alpha: true, aniso: 4 });
  const bushTex = makeTexture(B, scene, 'bushTex', 512, (c, s) => P.paintLeafCluster(c, s, 29, 92), { alpha: true, aniso: 4 });
  const frondTex = makeTexture(B, scene, 'frondTex', 512, (c, s) => P.paintFrond(c, s, 5), { alpha: true, aniso: 4 });
  const grassTex = makeTexture(B, scene, 'grassTex', 256, (c, s) => P.paintGrassBlades(c, s, 3, false), { alpha: true, aniso: 4 });
  const flowerTex = makeTexture(B, scene, 'flowerTex', 256, (c, s) => P.paintGrassBlades(c, s, 8, true), { alpha: true, aniso: 4 });
  const barkTex = makeTexture(B, scene, 'barkTex', 256, (c, s) => P.paintBark(c, s, 4));
  const rockTex = makeTexture(B, scene, 'rockTex', 256, (c, s) => P.paintRock(c, s, 6));
  const cutout = (name, tex, spec = 0) => {
    const m = new B.StandardMaterial(name, scene);
    m.diffuseTexture = tex; m.useAlphaFromDiffuseTexture = true; m.opacityTexture = tex; m.transparencyMode = B.Material.MATERIAL_ALPHATEST; m.alphaCutOff = 0.42;
    m.backFaceCulling = false; m.twoSidedLighting = true; m.emissiveColor = new B.Color3(0.035, 0.045, 0.025); m.specularColor = new B.Color3(spec, spec, spec);
    return m;
  };
  const solid = (name, tex, spec = 0) => { const m = new B.StandardMaterial(name, scene); m.diffuseTexture = tex; m.specularColor = new B.Color3(spec, spec, spec); return m; };
  const canopy = (name) => { const m = new B.StandardMaterial(name, scene); m.diffuseColor = B.Color3.White(); m.specularColor = B.Color3.Black(); m.emissiveColor = new B.Color3(.035,.045,.025); m.backFaceCulling = false; return m; };
  const mats = {
    leaf: canopy('leafMat'), bush: canopy('bushMat'), frond: cutout('frondMat', frondTex),
    grass: cutout('grassMat', grassTex), flower: cutout('flowerMat', flowerTex), bark: solid('barkMat', barkTex), rock: solid('rockMat', rockTex, 0.05),
  };
  // texturas PBR licenciadas (quando registradas) substituem as procedurais de casca e rocha
  stats.pbrSets = [];
  for (const setName of ['bark', 'rock']) {
    const entry = textureSets.find((e) => e.set === setName);
    const pbr = entry && safe('pbr-' + setName, () => materialFromSet(B, scene, entry, rootUrl, { tiling: setName === 'rock' ? 1.5 : 1 }));
    if (pbr) { mats[setName] = pbr; stats.pbrSets.push(setName); }
  }
  // vento (plugin de material; falha isolada, com desligamento automático)
  const windPlugins = [];
  const noWind = typeof location !== 'undefined' && /[?&]nowind=1/.test(location.search);
  if (!noWind) {
    for (const [m, h, a] of [[mats.leaf, 10, 0.1], [mats.frond, 11, 0.07], [mats.bush, 1.4, 0.05], [mats.grass, 0.7, 0.06], [mats.flower, 0.7, 0.06]]) {
      const pl = safe('vento', () => attachWind(B, m, { height: h, amount: a, onFail: (msg) => stats.failures.push('vento(shader): ' + msg) }));
      if (pl) windPlugins.push(pl);
    }
  }
  stats.windPlugins = windPlugins.length;
  await nextFrame();

  // ---------- geometria procedural de vegetação ----------
  step(0.68, 'Modelando árvores, rochas e arbustos');
  const mk = (name, geo, mat) => { const m = new B.Mesh(name, scene); applyGeo(B, m, geo); m.material = mat; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; return m; };
  const treeDefs = { broadleaf: [11, 23, 37].map((s) => G.buildBroadleaf(s)), conifer: [5, 9].map((s) => G.buildConifer(s)) };
  const treeMeshes = {};
  for (const [species, defs] of Object.entries(treeDefs)) {
    treeMeshes[species] = defs.map((d, v) => ({ def: d, wood: mk(`${species}${v}_wood`, d.wood, mats.bark), leaves: mk(`${species}${v}_leaves`, d.leaves, species === 'conifer' ? mats.frond : mats.leaf) }));
  }
  const rockDefs = [[101, 3], [202, 3], [303, 2], [404, 2]].map(([s, sub]) => G.buildRock(s, sub));
  const rockMeshes = rockDefs.map((d, v) => { const m = mk('rock' + v, d, mats.rock); m.receiveShadows = true; return m; });
  const bushDefs = [G.buildBush(7), G.buildBush(8)];
  const bushMeshes = bushDefs.map((d, v) => mk('bush' + v, d.leaves, mats.bush));
  const tuftProto = mk('tuftProto', G.buildTuft(1), mats.grass), flowerProto = mk('flowerProto', G.buildTuft(2, 0.9, 0.7), mats.flower);
  await nextFrame();

  // ---------- distribuição ----------
  step(0.78, 'Distribuindo vegetação');
  const items = scatterWorld(field, surf);
  // pedaços de grama para descarte por distância
  const CH = 55, chunks = [];
  const chunkOf = (x, z) => Math.floor((x + WORLD.half) / CH) + 4 * Math.floor((z + WORLD.half) / CH);
  for (let k = 0; k < 16; k++) {
    chunks.push({ cx: -WORLD.half + (k % 4) * CH + CH / 2, cz: -WORLD.half + Math.floor(k / 4) * CH + CH / 2, grass: [], flower: [], gMesh: null, fMesh: null });
  }
  for (const t of items.tufts) { const c = chunks[clamp(chunkOf(t.x, t.z), 0, 15)]; (t.flower ? c.flower : c.grass).push(t); }
  chunks.forEach((c, k) => { c.gMesh = tuftProto.clone('grass' + k); c.fMesh = flowerProto.clone('flowers' + k); c.gMesh.alwaysSelectAsActiveMesh = true; c.fMesh.alwaysSelectAsActiveMesh = true; });
  tuftProto.setEnabled(false); flowerProto.setEnabled(false);

  // ---------- sombras e pós-processamento (reconfiguráveis) ----------
  let shadow = null, pipeline = null, current = quality;
  const casters = [];
  const registerCasters = () => { if (shadow) casters.forEach((m) => { try { shadow.addShadowCaster(m, false); } catch (_) { /* malha descartada */ } }); };
  for (const list of Object.values(treeMeshes)) list.forEach((t) => { casters.push(t.wood, t.leaves); });
  rockMeshes.forEach((m) => casters.push(m));

  function applyShadows(q) {
    if (!q.shadows) { if (shadow) { shadow.dispose(); shadow = null; } ground.receiveShadows = false; return; }
    if (shadow && shadow.getShadowMap().getSize().width !== q.shadowSize) { shadow.dispose(); shadow = null; }
    if (!shadow) {
      shadow = new B.ShadowGenerator(q.shadowSize, sun);
      shadow.usePercentageCloserFiltering = true; shadow.filteringQuality = B.ShadowGenerator.QUALITY_LOW;
      shadow.bias = 0.0007; shadow.normalBias = 0.02; shadow.setDarkness(0.28);
      registerCasters();
    }
    sun.orthoLeft = -q.shadowRange; sun.orthoRight = q.shadowRange; sun.orthoTop = q.shadowRange; sun.orthoBottom = -q.shadowRange;
    ground.receiveShadows = true;
  }

  function applyPost(q) {
    if (pipeline) { pipeline.dispose(); pipeline = null; }
    if (q.post === 'none') return;
    safe('pós-processamento', () => {
      pipeline = new B.DefaultRenderingPipeline('post', false, scene, [camera]);
      pipeline.imageProcessingEnabled = false;
      pipeline.fxaaEnabled = true;
      if (q.post === 'fxaa+bloom') { pipeline.bloomEnabled = true; pipeline.bloomThreshold = 0.88; pipeline.bloomWeight = 0.22; pipeline.bloomKernel = 48; pipeline.bloomScale = 0.5; }
    });
  }

  function layoutSky(q) {
    const radius = q.maxZ * 0.8;
    sky.scaling.setAll(radius / 50);
    glow.position.copyFromFloats(-sunDir.x * radius * 0.9, -sunDir.y * radius * 0.9, -sunDir.z * radius * 0.9);
    glow.scaling.setAll(radius * 0.55);
  }

  function applyDensity(q) {
    obstacles.clear();
    const shown = (it, d) => it.r < d;
    let nTrees = 0, nRocks = 0, nBush = 0, nTufts = 0;
    for (const species of Object.keys(treeMeshes)) {
      treeMeshes[species].forEach((tm, v) => {
        const list = items.trees.filter((t) => t.species === species && t.variant === v && shown(t, q.treeDensity));
        setInstances(tm.wood, list); setInstances(tm.leaves, list);
        list.forEach((t) => obstacles.add(t.x, t.z, tm.def.trunkRadius * t.scale * 1.15 + 0.12));
        nTrees += list.length;
      });
    }
    rockMeshes.forEach((m, v) => {
      const list = items.rocks.filter((r) => r.variant === v && shown(r, q.rockDensity));
      setInstances(m, list, (r) => [r.scale, r.scale, r.scale]);
      list.forEach((r) => obstacles.add(r.x, r.z, rockDefs[v].radius * r.scale * 0.72));
      nRocks += list.length;
    });
    bushMeshes.forEach((m, v) => { const list = items.bushes.filter((b) => b.variant === v && shown(b, q.treeDensity)); setInstances(m, list); nBush += list.length; });
    for (const c of chunks) {
      const g = c.grass.filter((t) => shown(t, q.grassDensity)), f = c.flower.filter((t) => shown(t, q.grassDensity));
      setInstances(c.gMesh, g, (t) => [t.scale, t.scale * (0.85 + (t.rot % 1) * 0.5), t.scale]); setInstances(c.fMesh, f, (t) => [t.scale, t.scale, t.scale]);
      c.gShown = g.length; c.fShown = f.length;
      nTufts += g.length + f.length;
    }
    Object.assign(stats, { trees: nTrees, rocks: nRocks, bushes: nBush, tufts: nTufts });
  }

  // ---------- água ----------
  step(0.88, 'Rio e água');
  let waterBump = null, waterColor = null, waterMat = null, mirror = null, waterY = 0;
  safe('água', () => {
    const pts = [];
    for (let z = WORLD.riverZMin; z <= WORLD.riverZMax; z += 3) pts.push([riverX(z), waterLevel(z), z]);
    const water = new B.Mesh('river', scene);
    applyGeo(B, water, G.buildRibbon(pts, WORLD.waterHalfWidth, 0.12));
    const wm = new B.StandardMaterial('waterMat', scene);
    waterColor = makeTexture(B, scene, 'waterColor', 128, (c, s) => P.paintWaterColor(c, s), { alpha: true, aniso: 2 });
    waterBump = makeTexture(B, scene, 'waterBump', 128, (c, s) => { c.putImageData(new ImageData(P.waterNormalPixels(s), s, s), 0, 0); }, { aniso: 2 });
    waterColor.uScale = 1; waterBump.uScale = 3; waterBump.vScale = 3;
    wm.diffuseTexture = waterColor; wm.useAlphaFromDiffuseTexture = true; wm.bumpTexture = waterBump;
    wm.specularColor = new B.Color3(0.95, 0.95, 0.9); wm.specularPower = 120; wm.backFaceCulling = false;
    water.material = wm; water.isPickable = false; water.receiveShadows = false; waterMat = wm;
    waterY = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  });

  function applyWater(q) {
    if (!waterMat) return;
    waterMat.specularPower = q.reflections === 'off' ? 24 : 120;
    waterMat.specularColor = q.reflections === 'off' ? new B.Color3(0.15, 0.15, 0.15) : new B.Color3(0.95, 0.95, 0.9);
    if (q.reflections === 'planar' && !mirror && B.MirrorTexture) {
      safe('reflexo-planar', () => {
        mirror = new B.MirrorTexture('waterMirror', 512, scene, true);
        mirror.mirrorPlane = B.Plane.FromPositionAndNormal(new B.Vector3(0, waterY, 0), new B.Vector3(0, -1, 0));
        mirror.renderList = [ground, sky, ...casters.filter((m) => m !== ground)];
        mirror.level = 0.35; waterMat.reflectionTexture = mirror;
      });
    }
    if (q.reflections !== 'planar' && mirror) { waterMat.reflectionTexture = null; mirror.dispose(); mirror = null; }
  }

  // ---------- aplicação final ----------
  step(0.94, 'Aplicando qualidade gráfica');
  function setQuality(q) {
    current = q;
    scene.fogStart = Math.max(30, q.fogEnd * 0.35); scene.fogEnd = q.fogEnd; camera.maxZ = q.maxZ;
    layoutSky(q); applyShadows(q); applyPost(q); applyDensity(q); applyWater(q);
    windPlugins.forEach((pl) => pl.setOn(q.wind !== false));
  }
  setQuality(quality);

  let chunkTimer = 0;
  let clock = 0;
  function update(dt, player) {
    clock += dt; for (const pl of windPlugins) pl.time = clock;
    // luz/sombra acompanham o jogador
    sun.position.copyFromFloats(player.x - sunDir.x * 70, player.y - sunDir.y * 70, player.z - sunDir.z * 70);
    if (waterBump) { waterBump.vOffset -= dt * 0.11; waterBump.uOffset += dt * 0.02; waterColor.vOffset -= dt * 0.035; }
    chunkTimer -= dt;
    if (chunkTimer <= 0) {
      chunkTimer = 0.4;
      const range = current.fogEnd + 40;
      for (const c of chunks) {
        const near = Math.hypot(c.cx - player.x, c.cz - player.z) < range + CH * 0.7;
        const wantG = near && c.gShown > 0, wantF = near && c.fShown > 0;
        if (c.gMesh.isEnabled() !== wantG) c.gMesh.setEnabled(wantG);
        if (c.fMesh.isEnabled() !== wantF) c.fMesh.setEnabled(wantF);
      }
    }
  }

  step(1, 'Mundo pronto');
  return {
    scene, camera, field, surf, obstacles, heightAt, spawn: SPAWN, sun, stats, update, setQuality,
    get quality() { return current; },
    addShadowCaster(mesh) { casters.push(mesh); if (shadow) shadow.addShadowCaster(mesh, true); },
    dispose() { if (pipeline) pipeline.dispose(); scene.dispose(); },
  };
}
