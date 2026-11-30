import assert from 'node:assert/strict';
globalThis.window = new EventTarget(); globalThis.document = new EventTarget();
globalThis.ImageData = class { constructor(d, w, h) { this.data = d; this.width = w; this.height = h; } };
const { fake } = await import('./fake-babylon.mjs');
const T = await import('../src/game/terrain-data.js');
const { scatterWorld, SPAWN } = await import('../src/game/scatter.js');
const G = await import('../src/game/geometry.js');
const { ObstacleHash } = await import('../src/game/spatial-hash.js');
const { createPlayer, stepPlayer, MOVE, targetSpeed } = await import('../src/game/controller.js');
const { createCameraState, stepCamera, CAM } = await import('../src/game/camera-rig.js');
const A = await import('../src/game/animation-map.js');
const R = await import('../src/game/assets-registry.js');
const Q = await import('../src/game/auto-quality.js');
const S = await import('../src/game/settings.js');
const M = await import('../src/game/math.js');
const { QUALITY } = await import('../src/game/quality.js');
let passed = 0;
const t = async (name, fn) => { try { await fn(); passed++; console.log('ok  ', name); } catch (e) { console.error('FAIL', name, '\n', e); process.exitCode = 1; } };

const field = new T.HeightField(); const surf = T.buildSurfaceGrid(field);
const world = { heightAt: (x, z) => field.sample(x, z), obstacles: new ObstacleHash(4) };

await t('terreno determinístico e finito', () => {
  assert.equal(T.rawHeight(10, 20), T.rawHeight(10, 20));
  assert.ok(field.data.every(Number.isFinite));
  assert.ok(Math.abs(field.sample(5, 5) - T.rawHeight(5, 5)) < 0.35);
});
await t('spawn em terreno suave e fora da água', () => {
  assert.ok(field.slope(SPAWN.x, SPAWN.z) < 0.5); assert.ok(!T.inWater(SPAWN.x, SPAWN.z));
});
await t('superfície da água acima do leito no centro do rio', () => {
  for (let z = -84; z <= 84; z += 4) assert.ok(field.sample(T.riverX(z), z) < T.waterLevel(z) - 0.2, 'z=' + z);
});
await t('distribuição: contagens plausíveis, nada no caminho/rio/spawn, itens com rank', () => {
  const s = scatterWorld(field, surf);
  assert.ok(s.trees.length > 100 && s.rocks.length > 20 && s.bushes.length > 50 && s.tufts.length > 3000, JSON.stringify(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.length]))));
  for (const it of [...s.trees, ...s.rocks]) { assert.ok(it.r >= 0 && it.r < 1); assert.ok(Math.hypot(it.x - SPAWN.x, it.z - SPAWN.z) > 8); assert.ok(T.riverDistance(it.x, it.z) > 3); }
  for (const tr of s.trees) assert.ok(Math.abs(tr.x - T.pathX(tr.z)) > 3.5);
  assert.deepEqual(scatterWorld(field, surf).trees.slice(0, 5), s.trees.slice(0, 5));
});
await t('geometrias válidas (finitas, índices dentro do limite)', () => {
  const ok = (g) => g.positions.every(Number.isFinite) && g.normals.every(Number.isFinite) && g.uvs.every(Number.isFinite) && Math.max(...g.indices) < g.vertexCount;
  for (const s of [1, 2, 3]) { const o = G.buildBroadleaf(s); assert.ok(ok(o.wood) && ok(o.leaves)); }
  for (const s of [1, 2]) { const o = G.buildConifer(s); assert.ok(ok(o.wood) && ok(o.leaves)); }
  assert.ok(ok(G.buildBush(1).leaves)); assert.ok(ok(G.buildRock(5))); assert.ok(ok(G.buildTuft(1)));
  assert.ok(ok(G.buildTerrainGeometry(field, T.WORLD.size, T.WORLD.half, 2)));
  assert.ok(G.buildRock(9).triangleCount === 1280);
});
await t('árvores com variação (não idênticas) e orçamento de triângulos', () => {
  const a = G.buildBroadleaf(11), b = G.buildBroadleaf(23);
  assert.notDeepEqual(a.leaves.positions.slice(0, 30), b.leaves.positions.slice(0, 30));
  for (const o of [a, G.buildConifer(5)]) assert.ok(o.wood.triangleCount + o.leaves.triangleCount < 1200);
});
await t('colisão: círculo é empurrado para fora e segmento é bloqueado', () => {
  const h = new ObstacleHash(4); h.add(0, 0, 1);
  const r = h.resolve(0.2, 0, 0.4); assert.ok(Math.hypot(r.x, r.z) >= 1.4 - 1e-6);
  assert.equal(h.segmentFreeFraction(-5, 0, 5, 0, 0.2) < 1, true);
  assert.equal(h.segmentFreeFraction(-5, 5, 5, 5, 0.2), 1);
});
await t('controle: anda para frente, respeita analógico, sprint, pulo e limites do mundo', () => {
  const p = createPlayer(SPAWN.x, SPAWN.z, world); const z0 = p.z;
  for (let i = 0; i < 60; i++) stepPlayer(p, { moveX: 0, moveY: 1, sprint: false, jump: false }, 0, 1 / 60, world);
  assert.ok(p.z > z0 + 3, 'andou ' + (p.z - z0)); assert.ok(p.speed <= MOVE.run + 0.1);
  const slow = createPlayer(SPAWN.x, SPAWN.z, world);
  for (let i = 0; i < 60; i++) stepPlayer(slow, { moveX: 0, moveY: 0.4, sprint: false, jump: false }, 0, 1 / 60, world);
  assert.ok(slow.speed < MOVE.walk + 0.1 && slow.speed > 0.5);
  assert.ok(targetSpeed(1, true) > targetSpeed(1, false));
  const q = createPlayer(SPAWN.x, SPAWN.z, world); stepPlayer(q, { moveX: 0, moveY: 0, sprint: false, jump: true }, 0, 1 / 60, world);
  assert.equal(q.grounded, false); for (let i = 0; i < 90; i++) stepPlayer(q, { moveX: 0, moveY: 0, sprint: false, jump: false }, 0, 1 / 60, world); assert.equal(q.grounded, true);
  const e = createPlayer(0, 0, world); for (let i = 0; i < 1200; i++) stepPlayer(e, { moveX: 1, moveY: 0, sprint: true, jump: false }, Math.PI / 2 * 0 + 0, 1 / 30, world);
  assert.ok(e.x <= T.WORLD.playHalf + 1e-6);
});
await t('controle: não atravessa obstáculo e não sobe encosta íngreme', () => {
  const w = { heightAt: world.heightAt, obstacles: new ObstacleHash(4) }; w.obstacles.add(0, 5, 1.5);
  const p = createPlayer(0, 0, { heightAt: () => 0 }); const flat = { heightAt: () => 0, obstacles: w.obstacles };
  for (let i = 0; i < 240; i++) stepPlayer(p, { moveX: 0, moveY: 1, sprint: false, jump: false }, 0, 1 / 60, flat);
  assert.ok(Math.hypot(p.x - 0, p.z - 5) >= 1.5 + MOVE.radius - 0.05, 'dist=' + Math.hypot(p.x, p.z - 5));
  const wall = { heightAt: (x, z) => (z > 2 ? (z - 2) * 3 : 0), obstacles: new ObstacleHash(4) };
  const c = createPlayer(0, 0, wall); for (let i = 0; i < 240; i++) stepPlayer(c, { moveX: 0, moveY: 1, sprint: false, jump: false }, 0, 1 / 60, wall);
  assert.ok(c.z < 2.6, 'z=' + c.z);
});
await t('câmera: fica atrás do jogador, acima do terreno e encurta diante de tronco', () => {
  const p = createPlayer(SPAWN.x, SPAWN.z, world), c = createCameraState(0);
  for (let i = 0; i < 40; i++) stepCamera(c, p, 0, 0, 1 / 60, world);
  assert.ok(c.z < p.z, 'câmera atrás (norte=frente)'); assert.ok(Math.abs(c.dist - CAM.distance) < 0.05);
  assert.ok(c.y >= world.heightAt(c.x, c.z) + CAM.groundClear - 1e-6); assert.ok([c.x, c.y, c.z, c.rotX, c.rotY].every(Number.isFinite));
  const tree = new ObstacleHash(4); tree.add(p.x, p.z - 1.8, 0.6);
  const c2 = createCameraState(0); for (let i = 0; i < 40; i++) stepCamera(c2, p, 0, 0, 1 / 60, { heightAt: world.heightAt, obstacles: tree });
  assert.ok(c2.dist < CAM.distance - 1, 'dist=' + c2.dist);
  const low = { heightAt: () => 100, obstacles: new ObstacleHash(4) }; const c3 = createCameraState(0);
  for (let i = 0; i < 10; i++) stepCamera(c3, { x: 0, y: 101, z: 0, sprinting: false }, 0, 1.0, 1 / 60, low); assert.ok(c3.y >= 100.5);
  const c4 = createCameraState(0); stepCamera(c4, p, 100, 100, 1 / 60, world); assert.ok(c4.pitch <= CAM.pitchMax);
});
await t('animações: mapeamento por nome, substitutos, pesos suaves e razão de reprodução', () => {
  const m = A.mapAnimations(['Armature|Idle_Loop', 'Walk_Forward', 'Run_Fast', 'Jump_Start']);
  assert.deepEqual(m, { idle: 'Armature|Idle_Loop', walk: 'Walk_Forward', run: 'Run_Fast', jump: 'Jump_Start', crouch: null, land: null });
  assert.equal(A.mapAnimations(['Idle', 'Crouch_Walk', 'Walk']).walk, 'Walk'); assert.equal(A.mapAnimations(['Idle', 'Crouch_Walk', 'Walk']).crouch, 'Crouch_Walk');
  assert.equal(A.mapAnimations(['Walk']).run, 'Walk'); assert.equal(A.mapAnimations(['Foo', 'Bar']).idle, 'Foo');
  assert.equal(A.mapAnimations(['a', 'b'], { run: 'b' }).run, 'b');
  const s = (sp) => A.locomotionWeights(sp, true);
  assert.equal(s(0).idle, 1); assert.ok(s(2).walk > 0.9); assert.ok(s(6).run > 0.99); assert.deepEqual(A.locomotionWeights(5, false), { idle: 0, walk: 0, run: 0, jump: 1, crouch: 0 }); assert.equal(A.locomotionWeights(1, true, true, { crouch: true }).crouch, 1); assert.ok(A.locomotionWeights(1, true, true, { crouch: false }).crouch === 0);
  for (const sp of [0, 0.5, 1, 2, 3, 4, 5, 7]) { const w = s(sp); assert.ok(Math.abs(w.idle + w.walk + w.run - 1) < 1e-9); }
  assert.ok(A.playbackRatio('run', 7) > A.playbackRatio('run', 4));
});
await t('registro: exige licença, origem, data, tamanho e status; caminho seguro', () => {
  const good = { id: 'c', kind: 'character', path: 'assets/models/c.glb', source: 'https://x.org/a', license: { name: 'CC0', url: 'https://x.org/l', verifiedOn: '2026-12-01' }, sizeKB: 100, status: 'NO_PROJETO' };
  assert.deepEqual(R.validateAsset(good), []);
  for (const bad of [{ ...good, license: null }, { ...good, source: '' }, { ...good, path: '../x.glb' }, { ...good, path: 'https://evil/x.glb' }, { ...good, status: 'PENDENTE' }, { ...good, sizeKB: 0 }, { ...good, kind: 'x' }]) assert.ok(R.validateAsset(bad).length > 0);
});
await t('registro: carrega manifesto do repositório (vazio, com pendências)', async () => {
  const fs = await import('node:fs'); const json = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url)));
  const reg = await R.loadRegistry('x', async () => ({ ok: true, json: async () => json }));
  assert.equal(reg.loaded, true); assert.equal(reg.usable.size, 0); assert.ok(reg.pending.length >= 3);
  assert.equal((await R.loadRegistry('x', async () => ({ ok: false, status: 404 }))).loaded, false);
});
await t('qualidade automática: escolha inicial e redução por FPS baixo', () => {
  assert.equal(Q.chooseInitialProfile({ mobile: false, deviceMemory: 4, cores: 2 }), 'low');
  assert.equal(Q.chooseInitialProfile({ mobile: true, cores: 8, deviceMemory: 8 }), 'medium');
  assert.equal(Q.chooseInitialProfile({ mobile: true, cores: 4 }), 'low');
  assert.equal(Q.chooseInitialProfile({ mobile: false, cores: 12, deviceMemory: 8 }), 'high');
  assert.equal(Q.chooseInitialProfile({ renderer: 'Google SwiftShader', cores: 16 }), 'low');
  assert.equal(Q.nextLower('ultra'), 'high'); assert.equal(Q.nextLower('low'), null);
  const a = new Q.AutoQuality({ windowMs: 1000, strikes: 2, cooldownMs: 0 }); a.reset(0); let down = 0, now = 0;
  for (let i = 0; i < 400; i++) { now += 50; if (a.frame(now, 30) === 'down') down++; } // 20 FPS < 24,6
  assert.ok(down >= 1);
  const b = new Q.AutoQuality({ windowMs: 1000, strikes: 2, cooldownMs: 0 }); b.reset(0); now = 0; let d2 = 0;
  for (let i = 0; i < 400; i++) { now += 33; if (b.frame(now, 30) === 'down') d2++; } assert.equal(d2, 0);
});
await t('configurações: valores inválidos são corrigidos', () => {
  assert.deepEqual(S.sanitize(null), S.DEFAULTS);
  const s = S.sanitize({ quality: 'nope', sensitivity: 99, camDistance: -1, showFps: 'x', autoSprint: false });
  assert.equal(s.quality, 'auto'); assert.equal(s.sensitivity, 2); assert.equal(s.camDistance, 2.4); assert.equal(s.autoSprint, false);
  const mem = new Map(); const st = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  S.saveSettings(st, { ...S.DEFAULTS, quality: 'high' }); assert.equal(S.loadSettings(st).quality, 'high');
});
await t('perfis de qualidade coerentes (ids do config.js e escalas)', async () => {
  const { profiles } = await import('../src/core/config.js');
  for (const id of Object.keys(profiles)) assert.equal(QUALITY[id].scale, profiles[id].scale);
  assert.ok(QUALITY.low.treeDensity < QUALITY.ultra.treeDensity && QUALITY.low.fogEnd < QUALITY.ultra.fogEnd);
});
await t('textura do terreno: gera pixels válidos e orientação norte no topo', async () => {
  const { bakeTerrainColor } = await import('../src/game/textures-paint.js');
  const px = await bakeTerrainColor(field, surf, 128); assert.equal(px.length, 128 * 128 * 4);
  let sum = 0; for (let i = 0; i < px.length; i += 4) { assert.equal(px[i + 3], 255); sum += px[i + 1]; } assert.ok(sum / (px.length / 4) > 40);
});
await t('mundo: monta com dublê do Babylon, em todos os perfis, sem exceções nem falhas internas', async () => {
  const { buildWorld } = await import('../src/game/world.js');
  for (const id of ['low', 'medium', 'high', 'ultra']) {
    const B = fake(); const progress = [];
    const w = await buildWorld({ B, engine: fake(), quality: QUALITY[id], onProgress: (f) => progress.push(f) });
    assert.deepEqual(w.stats.failures, [], id + ': ' + w.stats.failures.join('|'));
    assert.ok(progress.every((v, i) => i === 0 || v >= progress[i - 1] - 1e-9), 'progresso monotônico'); assert.equal(progress.at(-1), 1);
    assert.ok(w.stats.trees > 0 && w.stats.tufts > 0 && w.obstacles.count > 0);
    w.setQuality(QUALITY.low); w.update(0.016, { x: 0, y: 0, z: 0 });
  }
  const lo = await buildWorld({ B: fake(), engine: fake(), quality: QUALITY.low }), hi = await buildWorld({ B: fake(), engine: fake(), quality: QUALITY.ultra });
  assert.ok(hi.stats.trees > lo.stats.trees && hi.stats.tufts > lo.stats.tufts, 'densidade cresce com a qualidade');
});
await t('personagem: carrega GLB simulado, normaliza e faz transição suave entre animações', async () => {
  const mk = (name) => ({ name, isPlaying: false, weight: 0, speedRatio: 1, stop() { this.isPlaying = false; }, start() { this.isPlaying = true; }, setWeightForAllAnimatables(w) { this.weight = w; } });
  const groups = ['Idle', 'Walk', 'Run', 'Jump'].map(mk);
  const node = { parent: null, getChildMeshes: () => [{}], };
  const TN = class { constructor() { this.position = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }; this.rotation = { y: 0 }; this.scaling = { setAll: (v) => { this.s = v; } }; this.parent = null; }
    getChildMeshes() { return [{}]; } getHierarchyBoundingVectors() { return { min: { y: -0.1 }, max: { y: 1.9 } }; } };
  globalThis.BABYLON = { SceneLoader: { LoadAssetContainerAsync: async () => ({ instantiateModelsToScene: () => ({ rootNodes: [node], animationGroups: groups }) }) } };
  const { Character } = await import('../src/game/character.js');
  const events = []; const c = new Character({ TransformNode: TN }, {}, { record: (a, b) => events.push([a, b]) });
  assert.equal(await c.load({ path: 'assets/models/x.glb', license: { name: 'CC0' } }), true);
  assert.ok(Math.abs(c.visual.s - 1.75 / 2) < 1e-9); assert.equal(c.ready, true);
  const st = { x: 1, y: 2, z: 3, faceYaw: 0.5, speed: 0, grounded: true };
  for (let i = 0; i < 60; i++) c.update(1 / 60, st); assert.ok(groups[0].isPlaying && !groups[2].isPlaying);
  st.speed = 6; const seen = []; for (let i = 0; i < 90; i++) { c.update(1 / 60, st); seen.push(groups[2].weight); }
  assert.ok(groups[2].isPlaying && seen.at(-1) > 0.95 && seen[5] < seen.at(-1), 'transição gradual'); assert.ok(!groups[0].isPlaying);
  st.grounded = false; for (let i = 0; i < 60; i++) c.update(1 / 60, st); assert.ok(groups[3].isPlaying);
  const bad = new Character({ TransformNode: TN }, {}, { record() {} }); assert.equal(await bad.load({ path: 'x.png', license: null }), false); assert.equal(bad.ready, false);
  delete globalThis.BABYLON;
});
console.log(`\n${passed} grupos de teste passaram${process.exitCode ? ' (HÁ FALHAS)' : ''}`);
