// Testes da v0.0.4: colisores com paredes/portas, regiões/mapa, inventário, interação, áudio, configurações, perfil, amigos, mapa interativo.
import assert from 'node:assert/strict';
globalThis.window = new EventTarget(); globalThis.document = new EventTarget(); globalThis.ImageData = class { constructor(d, w, h) { this.data = d; this.width = w; this.height = h; } };
const T = await import('../src/game/terrain-data.js');
const { ObstacleHash } = await import('../src/game/spatial-hash.js');
const C = await import('../src/game/controller.js');
const D = await import('../src/game/doors.js');
const R = await import('../src/game/regions.js');
const Inv = await import('../src/game/inventory.js');
const It = await import('../src/game/items.js');
const X = await import('../src/game/interaction.js');
const Au = await import('../src/game/audio.js');
const S = await import('../src/game/settings.js');
const P = await import('../src/game/profile.js');
const F = await import('../src/game/friends.js');
const M = await import('../src/game/modes.js');
const WM = await import('../src/game/world-map.js');
const { scatterWorld, SPAWN } = await import('../src/game/scatter.js');
let passed = 0;
const t = async (name, fn) => { try { await fn(); passed++; console.log('ok  ', name); } catch (e) { console.error('FAIL', name, '\n', e); process.exitCode = 1; } };
const field = new T.HeightField(); const surf = T.buildSurfaceGrid(field);
const flat = { heightAt: () => 0 };
const walk = (p, w, steps, inp = { moveX: 0, moveY: 1, sprint: false, jump: false }, yaw = 0) => { for (let i = 0; i < steps; i++) C.stepPlayer(p, inp, yaw, 1 / 60, w); };

await t('colisão: parede bloqueia e porta aberta libera a passagem', () => {
  const obs = new ObstacleHash(4), w = { ...flat, obstacles: obs };
  // casa 6×6 com porta de 1,2 m na parede norte (z=3), parede norte em dois trechos + grupo "porta" fechado
  obs.addWall(-3, -3, 3, -3, 0.3); obs.addWall(-3, -3, -3, 3, 0.3); obs.addWall(3, -3, 3, 3, 0.3);
  obs.addWall(-3, 3, -0.6, 3, 0.3); obs.addWall(0.6, 3, 3, 3, 0.3); obs.addWall(-0.6, 3, 0.6, 3, 0.3, 'porta');
  obs.setGroupEnabled('porta', true);
  const p = C.createPlayer(0, 0, w); walk(p, w, 240); assert.ok(p.z < 3 - 0.15 + 1e-6 && p.z > 2, 'bloqueado pela porta fechada, z=' + p.z);
  obs.setGroupEnabled('porta', false);
  walk(p, w, 120); assert.ok(p.z > 3.5, 'passou pela porta aberta, z=' + p.z);
  const q = C.createPlayer(2, 0, w); walk(q, w, 240); assert.ok(q.z < 2.9, 'parede lateral do vão bloqueia, z=' + q.z);
});
await t('colisão: parede inclinada, caixa girada e segmento da câmera', () => {
  const obs = new ObstacleHash(4); obs.addWall(-4, 4, 4, 4 + 0.0, 0.3); obs.addBox(10, 0, 1, 2, Math.PI / 4);
  const r = obs.resolve(10.2, 0.1, 0.4); assert.ok(Math.hypot(r.x - 10, r.z - 0) > 0.4);
  assert.ok(obs.segmentFreeFraction(0, 0, 0, 8, 0.2) < 1); assert.equal(obs.segmentFreeFraction(0, 0, 0, 3, 0.2), 1);
  obs.setGroupEnabled('x', false); assert.equal(obs.groupEnabled('x'), false); assert.equal(obs.groupEnabled(null), true);
});
await t('controle: agachar reduz velocidade; energia gasta no sprint, esgota e recupera; aterrissagem e dano de queda', () => {
  const obs = new ObstacleHash(4), w = { ...flat, obstacles: obs };
  const a = C.createPlayer(0, 0, w); walk(a, w, 90, { moveX: 0, moveY: 1, sprint: false, jump: false, crouch: true }); assert.ok(a.speed <= C.MOVE.crouch + 0.05 && a.crouching);
  const b = C.createPlayer(0, 0, w); walk(b, w, 60, { moveX: 0, moveY: 1, sprint: true, jump: false }); assert.ok(b.stamina < 100 && b.sprinting);
  walk(b, w, 600, { moveX: 0, moveY: 1, sprint: true, jump: false }, 0); assert.ok(b.exhausted || b.stamina < 30); const s0 = b.stamina;
  for (let i = 0; i < 240; i++) C.stepPlayer(b, { moveX: 0, moveY: 0, sprint: false, jump: false }, 0, 1 / 60, w); assert.ok(b.stamina > s0 + 10);
  const c = C.createPlayer(0, 0, w); c.grounded = false; c.y = 6; c.vy = -2; let landed = false;
  for (let i = 0; i < 90; i++) { C.stepPlayer(c, { moveX: 0, moveY: 0, sprint: false, jump: false }, 0, 1 / 60, w); landed ||= c.justLanded; }
  assert.ok(landed && c.health < C.MOVE.healthMax && c.damageTaken > 0, 'queda de 6 m causa dano, vida=' + c.health);
  const d = C.createPlayer(0, 0, w); d.grounded = false; d.y = 0.8; for (let i = 0; i < 60; i++) C.stepPlayer(d, { moveX: 0, moveY: 0, sprint: false, jump: false }, 0, 1 / 60, w); assert.equal(d.health, C.MOVE.healthMax);
});
await t('mapa × terreno 3D: rio e estrada da Clareira coincidem; todo centro está em terra; pontes e vaus calculados', () => {
  for (const z of [-80, -40, 0, 40, 80]) {
    const rv = R.MAP_RIVER.reduce((best, p) => (Math.abs(p[1] - (R.CLAREIRA_ORIGIN.z + z)) < Math.abs(best[1] - (R.CLAREIRA_ORIGIN.z + z)) ? p : best));
    assert.ok(Math.abs(rv[0] - (R.CLAREIRA_ORIGIN.x + T.riverX(rv[1] - R.CLAREIRA_ORIGIN.z))) < 1e-6, 'rio z=' + z);
  }
  const road = R.ROADS.find((r) => r.name === 'Estrada do Vale');
  const inside = road.points.filter((p) => Math.abs(p[1] - R.CLAREIRA_ORIGIN.z) <= 84 && Math.abs(p[0] - R.CLAREIRA_ORIGIN.x) < 100);
  assert.ok(inside.length >= 6); for (const p of inside) assert.ok(Math.abs(p[0] - (R.CLAREIRA_ORIGIN.x + T.pathX(p[1] - R.CLAREIRA_ORIGIN.z))) < 1e-6);
  for (const r of R.REGIONS) assert.ok(r.center[0] < R.coastX(r.center[1]) - r.diameter / 2 * 0.5, r.id + ' em terra');
  assert.ok(R.CROSSINGS.some((c) => c.kind === 'ponte') && R.CROSSINGS.some((c) => c.kind === 'vau'));
  assert.equal(R.REGIONS.length, 18); assert.equal(new Set(R.REGIONS.map((r) => r.id)).size, 18);
  const g = R.localToGlobal(3, 4); const l = R.globalToLocal(g.x, g.z); assert.deepEqual([l.x, l.z], [3, 4]);
  assert.equal(R.regionAt(850, 1350).id, 'vale-rubi'); assert.equal(R.regionAt(10, 10), null);
  for (const z of [-100, 100]) for (const x of [-100, 0, 100]) assert.ok(T.rawHeight(x, z) > T.rawHeight(0, 0) + 8, 'colinas cercam a Clareira (montanhas ao redor)');
});
await t('regiões: pontos de interesse e carregamento com histerese', async () => {
  const pois = R.computePOIs(field); assert.deepEqual(pois.map((p) => p.id), ['chegada', 'vau', 'mirante']);
  for (const p of pois) assert.ok(Math.abs(p.x) < 100 && Math.abs(p.z) < 100 && !Number.isNaN(p.x));
  const log = []; const m = new R.RegionManager({ builders: { 'vale-rubi': { load: async () => log.push('load'), unload: () => log.push('unload') } } });
  assert.equal(m.stateOf('vale-rubi'), 'descarregada'); assert.equal(m.stateOf('pico-tita'), 'sem-conteudo');
  m.update(0, 0); assert.equal(m.stateOf('vale-rubi'), 'descarregada'); m.update(850, 1100); assert.equal(m.stateOf('vale-rubi'), 'carregando');
  await new Promise((r) => setTimeout(r, 5)); assert.equal(m.stateOf('vale-rubi'), 'carregada');
  m.update(850, 1100 - 60); assert.equal(m.stateOf('vale-rubi'), 'carregada'); m.update(850, 0); assert.equal(m.stateOf('vale-rubi'), 'descarregada'); assert.deepEqual(log, ['load', 'unload']);
});
await t('inventário: empilha, respeita peso/espaços, usa itens, persiste com validação', () => {
  const inv = new Inv.Inventory(); assert.equal(inv.add('water', 7), 0); assert.equal(inv.count('water'), 7); assert.equal(inv.items[0].qty, 5);
  assert.ok(inv.add('rope', 20) > 0, 'peso máximo'); assert.ok(inv.weight <= inv.maxWeight + 1e-9);
  let eff = null; const i = inv.items.findIndex((s) => s && s.id === 'water'); assert.deepEqual(inv.use(i, (e) => { eff = e; }), { stamina: 35 }); assert.equal(eff.stamina, 35); assert.equal(inv.count('water'), 6);
  assert.equal(inv.use(inv.items.findIndex((s) => s && s.id === 'rope'), () => {}), null);
  const copy = Inv.Inventory.fromJSON(JSON.parse(JSON.stringify(inv))); assert.equal(copy.count('water'), 6);
  const bad = Inv.Inventory.fromJSON({ items: [{ id: 'x', qty: 3 }, { id: 'water', qty: 999 }, null] }); assert.equal(bad.count('x'), 0); assert.equal(bad.count('water'), 5);
  const full = new Inv.Inventory({ slots: 1, maxWeight: 100 }); full.add('water', 5); assert.equal(full.capacityFor('ration', 1), 0);
  const heal = new Inv.Inventory(); heal.add('bandage', 1); assert.deepEqual(heal.use(0, () => {}), { health: 40 });
});
await t('itens no mapa: posições válidas, determinísticas e fora de colisores/água/spawn', () => {
  const obs = new ObstacleHash(4); const sc = scatterWorld(field, surf);
  for (const tr of sc.trees) obs.add(tr.x, tr.z, 0.5);
  const a = It.placeItems(field, obs, { count: 30 }), b = It.placeItems(field, obs, { count: 30 });
  assert.equal(a.length, 30); assert.deepEqual(a.slice(0, 3), b.slice(0, 3));
  for (const it of a) { assert.ok(T.riverDistance(it.x, it.z) >= 6 && Math.hypot(it.x - SPAWN.x, it.z - SPAWN.z) >= 6); const r = obs.resolve(it.x, it.z, 0.9); assert.ok(r.x === it.x && r.z === it.z); assert.ok(It.ITEMS[it.kind]); }
  const ctx = new Proxy({}, { get: (_, k) => (k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
  for (const k of ['drop', 'grain', 'fruit', 'cross', 'rope', 'spark']) It.paintItemIcon(ctx, 128, k, '#fff');
});
await t('interação: porta abre/fecha (recusa fechar no vão), pegar item respeita mochila', () => {
  const obs = new ObstacleHash(4); obs.addWall(-1, 0, 1, 0, 0.2, 'p');
  const node = { rotation: { y: 0 } }; const door = new D.Door({ id: 'p', x: 0, z: 0, r: 2, openYawDeg: 90, group: 'p' }, node, obs);
  const player = { x: 0, z: 1.2 }; const inv = new Inv.Inventory(); const items = [{ uid: 'a', kind: 'water', x: 0.5, z: 1.4 }];
  let cand = X.findInteractable(player, { doors: [door], items, inventory: inv, itemDefs: It.ITEMS }); assert.ok(cand && /Abrir|Pegar/.test(cand.prompt));
  assert.equal(X.interact(cand, player, { inventory: inv }).type, cand.kind === 'door' ? 'door-open' : 'pickup');
  const open = X.interact({ kind: 'door', target: door }, player, { inventory: inv }); assert.ok(['door-open', 'door-close'].includes(open.type));
  if (!door.open) door.toggle(player); for (let i = 0; i < 60; i++) door.update(1 / 60); assert.ok(node.rotation.y > 1.4 && obs.groupEnabled('p') === false);
  assert.equal(door.toggle({ x: 0, z: 0.3 }), false, 'não fecha com alguém no vão'); assert.ok(door.blocked);
  assert.equal(door.toggle({ x: 5, z: 5 }), true); for (let i = 0; i < 90; i++) door.update(1 / 60); assert.equal(obs.groupEnabled('p'), true);
  const full = new Inv.Inventory({ slots: 1, maxWeight: 100 }); full.add('rope', 2); const c2 = X.findInteractable(player, { doors: [], items: [{ uid: 'b', kind: 'water', x: 0, z: 1.2 }], inventory: full, itemDefs: It.ITEMS });
  assert.equal(c2.disabled, true); assert.equal(X.interact(c2, player, { inventory: full }).type, 'blocked');
  assert.deepEqual(D.transformCollider({ type: 'circle', x: 1, z: 0, r: 1 }, { x: 10, z: 10, yawDeg: 90 }, 2), { type: 'circle', x: 10, z: 8, r: 2, group: null });
});
await t('áudio: volumes independentes, passos por superfície, ambiente, música, espacial e descarte (AudioContext simulado)', async () => {
  const log = { osc: 0, src: 0, panner: 0 };
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime(v) { this.value = v; } });
  const node = () => ({ connect() {}, start() {}, stop() {}, gain: param(), frequency: param(), detune: param(), Q: param() });
  class Ctx { constructor() { this.currentTime = 0; this.sampleRate = 8000; this.state = 'suspended'; this.destination = {}; this.listener = { positionX: param(), positionY: param(), positionZ: param(), forwardX: param(), forwardY: param(), forwardZ: param(), upX: param(), upY: param(), upZ: param() }; }
    resume() { this.state = 'running'; return Promise.resolve(); } suspend() { this.state = 'suspended'; } close() { this.closed = true; }
    createGain() { return node(); } createBiquadFilter() { return node(); } createOscillator() { log.osc++; return node(); } createBufferSource() { log.src++; return node(); }
    createPanner() { log.panner++; return { ...node(), positionX: param(), positionY: param(), positionZ: param() }; } createConvolver() { return node(); }
    createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; } }
  const a = new Au.AudioSystem({ Ctor: Ctx, random: () => 0.5 });
  assert.equal(a.footstep('grass'), false, 'sem desbloqueio não toca'); assert.equal(await a.unlock(), true); assert.ok(log.panner >= 1 && log.src >= 2);
  a.setVolume('music', 0); a.setVolume('sfx', 1); assert.equal(a.vol.music, 0); assert.equal(a.vol.sfx, 1); assert.equal(Au.gainFromVolume(0.5), 0.25);
  const before = a.stats.oneShots; for (const s of ['grass', 'dirt', 'rock', 'water']) assert.equal(a.footstep(s, { sprinting: true }), true); assert.equal(a.stats.oneShots, before + 4);
  assert.notEqual(Au.footstepProfile('rock').type, Au.footstepProfile('grass').type); assert.ok(Au.footstepProfile('grass', { crouching: true }).gain < Au.footstepProfile('grass').gain);
  assert.ok(Au.strideLength(6, false) > Au.strideLength(1, false) && Au.strideLength(1, true) < Au.strideLength(1, false));
  a.landing(5); a.pickup(); a.doorOpen(); a.doorClose(); a.denied(); a.uiClick(); a.setListener(1, 2, 3, 0.5); a.setWaterPosition(4, 5, 6);
  a.startMusic(); assert.ok(a.stats.musicNotes >= 4, 'acorde inicial'); a.stopMusic(); a.dispose(); assert.equal(a.enabled, false);
  assert.equal(new Au.AudioSystem({ Ctor: null }).available, false);
  const surface = (x, z, ch) => Au.surfaceKind(x, z, { inWater: () => ch === 'water', field: {}, surf: { rock: 1, dirt: 2, bank: 3 }, sampleChannel: (f, c) => (ch === 'rock' && c === 1 ? 1 : ch === 'dirt' && c === 2 ? 1 : 0) });
  assert.deepEqual(['water', 'rock', 'dirt', 'grass'].map((c) => surface(0, 0, c)), ['water', 'rock', 'dirt', 'grass']);
});
await t('configurações: ajustes manuais combinam com o perfil; valores inválidos são corrigidos', () => {
  const d = S.sanitize(null); assert.deepEqual(d, S.DEFAULTS);
  const q0 = S.effectiveQuality('low', d); assert.equal(q0.custom, false); assert.equal(q0.fps, 30);
  const q = S.effectiveQuality('low', S.sanitize({ fpsLimit: '60', resolution: '100', shadows: 'high', vegetation: 'high', viewDistance: 'far', textures: 'high', reflections: 'planar', wind: false }));
  assert.deepEqual([q.fps, q.scale, q.shadows, q.shadowSize, q.treeDensity, q.grassDensity, q.fogEnd, q.bakeSize, q.reflections, q.wind, q.custom], [60, 1, true, 2048, 1, 1, 190, 2048, 'planar', false, true]);
  assert.equal(S.effectiveQuality('ultra', S.sanitize({ shadows: 'off' })).shadows, false);
  const bad = S.sanitize({ fpsLimit: '999', resolution: 'x', shadows: 7, volMaster: 9, touchScale: 0, ctlOffset: 999, lefty: 'sim', joyMode: 'x' });
  assert.deepEqual([bad.fpsLimit, bad.resolution, bad.volMaster, bad.touchScale, bad.ctlOffset, bad.lefty, bad.joyMode], ['auto', 'auto', 1, 0.8, 90, false, 'floating']);
  const mem = new Map(); const st = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) }; S.saveSettings(st, S.sanitize({ volMusic: 0.1, lefty: true })); const back = S.loadSettings(st); assert.equal(back.volMusic, 0.1); assert.equal(back.lefty, true);
});
await t('perfil v2: ID estável, estatísticas, histórico, conquistas, XP e migração', () => {
  const p = P.sanitizeProfile(null, () => 0.1); assert.match(p.id, P.ID_RE); const p2 = P.sanitizeProfile({ ...p }); assert.equal(p2.id, p.id);
  assert.equal(P.sanitizeProfile({ id: 'abc' }).id.startsWith('LD-'), true);
  const old = P.sanitizeProfile({ name: '  Ana  ', level: 3, xp: 50, stats: { pickups: 4, meters: 120 } }); assert.equal(old.name, 'Ana'); assert.equal(old.stats.pickups, 4); assert.deepEqual(old.avatar, { icon: 'gota', color: '#e1c277' });
  assert.equal(P.addXp(p, 350), 2); assert.equal(p.level, 3); assert.equal(p.xp, 50);
  p.stats.meters = 150; p.stats.pickups = 10; let fresh = P.evaluateAchievements(p, 5); assert.deepEqual(fresh.map((a) => a.id).sort(), ['coletor', 'primeiros-passos']); assert.equal(P.evaluateAchievements(p, 6).length, 0);
  p.stats.poisVisited = ['chegada', 'vau', 'mirante']; assert.ok(P.evaluateAchievements(p).some((a) => a.id === 'cartografo'));
  assert.equal(P.recordSession(p, { start: 1, seconds: 5, meters: 3, pickups: 0, xp: 0, region: 'Vale Rubi' }), false); assert.equal(p.history.length, 0); assert.equal(p.stats.seconds, 5);
  for (let i = 0; i < 25; i++) P.recordSession(p, { start: i + 1, seconds: 60, meters: 100, pickups: 1, xp: 3, region: 'Vale Rubi' }); assert.equal(p.history.length, 20); assert.equal(p.stats.sessions, 25);
  assert.ok(P.evaluateAchievements(p).some((a) => a.id === 'veterano'));
  const mem = new Map(); const st = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) }; P.saveProfile(st, p); assert.deepEqual(P.loadProfile(st).achievements, p.achievements);
  assert.equal(P.newPlayerId(() => 0.99).length, 9);
});
await t('amigos (lista local), modos de jogo e limites declarados', () => {
  const mem = new Map(); const st = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) }; const f = new F.LocalFriends(st, 'LD-AAAAAA');
  assert.equal(f.add('xx').ok, false); assert.equal(f.add('LD-AAAAAA').ok, false); assert.equal(f.add('ld-bbbbbb', 'Bia').ok, true); assert.equal(f.add('LD-BBBBBB').ok, false);
  assert.equal(new F.LocalFriends(st, 'LD-AAAAAA').list().length, 1); assert.equal(f.presence().online, false); assert.equal(f.invite().ok, false); assert.equal(f.remove('LD-BBBBBB'), true);
  assert.equal(M.selectableMode('solo'), 'explore'); assert.equal(M.selectableMode('explore'), 'explore'); assert.ok(M.MODES.filter((m) => !m.available).every((m) => m.needs));
  assert.equal(F.FRIENDS_BACKEND.online, false);
});
await t('mapa interativo: zoom mantém o ponto fixo, limites, desenho sem erro e interação por ponteiros', async () => {
  const size = 640, v0 = WM.normalizeView(WM.fitView(), size); assert.equal(v0.cx, 1000); assert.ok(Math.abs(v0.scale - size / 2000) < 1e-9);
  const [wx, wz] = WM.screenToWorld(v0, size, 500, 200); const v1 = WM.zoomAt(v0, size, 500, 200, 3); const [sx, sy] = WM.worldToScreen(v1, size, wx, wz); assert.ok(Math.abs(sx - 500) < 1e-6 && Math.abs(sy - 200) < 1e-6);
  const v2 = WM.zoomAt(v1, size, 320, 320, 1e6); assert.ok(v2.scale <= WM.MAX_SCALE(size) + 1e-9); assert.ok(WM.zoomAt(v0, size, 0, 0, 1e-6).scale >= WM.MIN_SCALE(size) - 1e-9);
  const far = WM.normalizeView({ cx: -5000, cz: 99999, scale: 1 }, size); assert.ok(far.cx >= size / 2 / far.scale - 1e-6 && far.cz <= 2000 - size / 2 / far.scale + 1e-6);
  const calls = []; const ctx = new Proxy({}, { get: (_, k) => (k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : (...a) => { calls.push(k); }), set: () => true });
  for (const view of [null, v1, v2]) WM.drawWorldMap(ctx, size, { view, player: { x: 0, z: 0 }, yaw: 1, dest: { x: 1500, z: 800 } }); assert.ok(calls.length > 400);
  const { MapView } = await import('../src/game/map-view.js'); const h = {}; let dest = null;
  const canvas = { width: size, style: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: size, height: size }), addEventListener: (t, f) => { h[t] = f; }, setPointerCapture() {}, getContext: () => ctx };
  const mv = new MapView(canvas, { getPlayer: () => ({ x: 0, z: 0 }), getYaw: () => 0, getDest: () => dest, setDest: (d) => { dest = d; }, toGlobal: R.localToGlobal });
  const ev = (id, x, y) => ({ pointerId: id, clientX: x, clientY: y, preventDefault() {} });
  h.pointerdown(ev(1, 300, 300)); h.pointerup(ev(1, 300, 300)); assert.ok(dest && Math.abs(dest.x - 937.5) < 1 && Math.abs(dest.z - 1062.5) < 1, 'toque curto marca destino ' + JSON.stringify(dest));
  dest = null; mv.view = WM.zoomAt(mv.view, size, 320, 320, 4); const c0 = { ...mv.view }; h.pointerdown(ev(1, 300, 300)); h.pointermove(ev(1, 340, 300)); h.pointerup(ev(1, 340, 300)); assert.ok(mv.view.cx < c0.cx, 'arrastar move o mapa'); assert.equal(dest, null, 'arrastar não marca destino');
  const s0 = mv.view.scale; h.pointerdown(ev(1, 250, 320)); h.pointerdown(ev(2, 390, 320)); h.pointermove(ev(2, 530, 320)); assert.ok(mv.view.scale > s0, 'pinça aproxima'); h.pointerup(ev(2, 530, 320)); h.pointerup(ev(1, 250, 320));
  mv.fit(); assert.ok(Math.abs(mv.view.scale - size / 2000) < 1e-9); mv.centerOnPlayer(6); assert.ok(Math.abs(mv.view.cx - 850) < 1);
});
await t('mundo com reflexos espelhados, vento ligado/desligado e interruptor de qualidade (dublê do Babylon)', async () => {
  const { fake } = await import('./fake-babylon.mjs'); const { buildWorld } = await import('../src/game/world.js');
  for (const cfg of [{ reflections: 'planar', wind: true }, { reflections: 'off', wind: false }, { reflections: 'simple', wind: true }]) {
    const w = await buildWorld({ B: fake(), engine: fake(), quality: S.effectiveQuality('high', S.sanitize(cfg)) });
    assert.deepEqual(w.stats.failures, [], JSON.stringify(cfg) + w.stats.failures.join('|')); assert.ok(w.stats.windPlugins >= 0);
    w.setQuality(S.effectiveQuality('low', S.sanitize({ reflections: 'off', wind: false }))); w.setQuality(S.effectiveQuality('ultra', S.sanitize({ reflections: 'planar' }))); w.update(0.016, { x: 1, y: 2, z: 3 });
  }
  const ItemMarkers = (await import('../src/game/item-markers.js')).ItemMarkers; const mk = new ItemMarkers(fake(), fake(), [{ uid: 'a', kind: 'water', x: 1, y: 1, z: 1 }]); mk.update(0.1); mk.remove('a'); assert.equal(mk.byUid.size, 0);
});
await t('texturas PBR: validação do conjunto e material criado quando registrado', async () => {
  const PB = await import('../src/game/pbr-materials.js'); const { fake } = await import('./fake-babylon.mjs'); const { buildWorld } = await import('../src/game/world.js');
  const ok = { kind: 'texture', set: 'rock', maps: { albedo: 'assets/textures/rock/a.jpg', normal: 'assets/textures/rock/n.jpg', orm: 'assets/textures/rock/orm.jpg' } };
  assert.deepEqual(PB.validateTextureSet(ok), []); assert.ok(PB.validateTextureSet({ ...ok, set: 'lava' }).length); assert.ok(PB.validateTextureSet({ ...ok, maps: { albedo: '../x.jpg' } }).length); assert.ok(PB.validateTextureSet({ kind: 'texture', set: 'rock', maps: {} }).length);
  assert.ok(PB.materialFromSet(fake(), fake(), ok, (x) => x)); assert.equal(PB.materialFromSet(fake(), fake(), { ...ok, set: 'lava' }, (x) => x), null);
  const w = await buildWorld({ B: fake(), engine: fake(), quality: S.effectiveQuality('low', S.sanitize(null)), textureSets: [ok, { ...ok, set: 'bark' }], rootUrl: (x) => x });
  assert.deepEqual(w.stats.pbrSets.sort(), ['bark', 'rock']); assert.deepEqual(w.stats.failures, []);
});
console.log(`\n${passed} grupos de teste (v0.0.4) passaram${process.exitCode ? ' (HÁ FALHAS)' : ''}`);
