// Clareira Rubi — cena jogável (terceira pessoa). Orquestra mundo, personagem, câmera, entrada, áudio, inventário, HUD e configurações.
import { boot } from '../core/engine.js';
import { monitor } from '../diag/monitor.js';
import { saveProfile as saveLobbyProfile } from '../core/config.js';
import { buildWorld } from '../game/world.js';
import { WORLD, inWater, riverX, waterLevel, sampleChannel } from '../game/terrain-data.js';
import { createPlayer, stepPlayer, MOVE } from '../game/controller.js';
import { createCameraState, stepCamera } from '../game/camera-rig.js';
import { GameInput } from '../game/input.js';
import { Character } from '../game/character.js';
import { Compass, Minimap } from '../game/hud.js';
import { loadRegistry } from '../game/assets-registry.js';
import { placeProps } from '../game/props.js';
import { loadSettings, effectiveQuality } from '../game/settings.js';
import { buildSettingsPanel } from '../game/settings-ui.js';
import { chooseInitialProfile, AutoQuality, nextLower } from '../game/auto-quality.js';
import { AudioSystem, surfaceKind, strideLength } from '../game/audio.js';
import { ITEMS, placeItems } from '../game/items.js';
import { Inventory, INVENTORY_KEY } from '../game/inventory.js';
import { ItemMarkers } from '../game/item-markers.js';
import { findInteractable, interact } from '../game/interaction.js';
import { REGIONS, RegionManager, regionAt, nearestRegion, localToGlobal, globalToLocal, computePOIs } from '../game/regions.js';
import { MapView } from '../game/map-view.js';
import { loadProfile, saveProfile, addXp, evaluateAchievements, recordSession } from '../game/profile.js';
import { buildProfileCard } from '../game/profile-ui.js';
import { selectableMode } from '../game/modes.js';

const VERSION = '0.0.4';
const $ = (id) => document.getElementById(id);
const rootUrl = (p) => new URL('../../' + p, import.meta.url).href;
const storage = { getItem: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, setItem: (k, v) => { try { localStorage.setItem(k, v); } catch { /* sem armazenamento */ } } };
const store = { settings: loadSettings(storage), storage, onChange: () => {} };
const errCount = {};
const guard = (name, fn) => { try { fn(); } catch (e) { errCount[name] = (errCount[name] || 0) + 1; if (errCount[name] <= 3) monitor.record('erro-' + name, e.message); } };

function setProgress(f, text) {
  const pct = Math.round(Math.max(0, Math.min(1, f)) * 100);
  $('loadBar').style.transform = `scaleX(${pct / 100})`; $('loadPct').textContent = pct + '%';
  if (text) $('loadText').textContent = text;
  document.querySelector('#loading .bar').setAttribute('aria-valuenow', String(pct));
}
let toastTimer = 0;
function toast(msg, ms = 3200) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms); }

try {
  setProgress(0.01, 'Baixando o motor gráfico');
  const engine = await boot((n) => setProgress((n / 3) * 0.25, ['Babylon.js carregado (1/3)', 'Carregadores GLB/GLTF prontos (2/3)', 'Motor gráfico inicializado (3/3)'][n - 1]));
  const B = BABYLON;
  const glInfo = (() => { try { return engine.getGlInfo(); } catch { return {}; } })();
  const device = {
    mobile: /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && matchMedia('(pointer:coarse)').matches),
    deviceMemory: navigator.deviceMemory || 0, cores: navigator.hardwareConcurrency || 0, renderer: glInfo.renderer || '',
  };
  let autoProfile = chooseInitialProfile(device);
  const profileId = () => (store.settings.quality === 'auto' ? autoProfile : store.settings.quality);
  let quality = effectiveQuality(profileId(), store.settings);
  const builtQuality = quality;
  engine.setHardwareScalingLevel(quality.scale);

  const registry = await loadRegistry(rootUrl('assets/manifest.json'));
  const world = await buildWorld({
    B, engine, quality, textureSets: [...registry.usable.values()].filter((a) => a.kind === 'texture' && a.set), rootUrl, onProgress: (f, t) => setProgress(0.25 + f * 0.5, t),
    log: (a, label, e) => monitor.record('mundo', label + ': ' + (e && e.message)),
  });

  setProgress(0.78, 'Verificando recursos licenciados');
  const profile = loadProfile(storage);
  profile.mode = selectableMode(profile.mode);
  let dest = profile.dest;
  const character = new Character(B, world.scene, monitor);
  const chars = [...registry.usable.values()].filter((a) => a.kind === 'character');
  const charEntry = chars.find((c) => c.id === profile.character) || chars[0];
  if (charEntry) {
    setProgress(0.8, 'Carregando personagem');
    if (await character.load(charEntry)) {
      character.meshes.forEach((m) => world.addShadowCaster(m));
      const outfit = (charEntry.outfits || []).find((o) => o.id === profile.outfits[charEntry.id]);
      if (outfit) character.applyOutfit(outfit);
    }
  }
  let placements = [];
  try { const r = await fetch(rootUrl('data/clareira.json'), { cache: 'no-cache' }); if (r.ok) placements = (await r.json()).placements || []; } catch (e) { monitor.record('placements', e.message); }
  const props = await placeProps({ scene: world.scene, registry, placements, world, monitor });

  setProgress(0.86, 'Itens, minimapa e pontos de interesse');
  const inventory = (() => { try { return Inventory.fromJSON(JSON.parse(storage.getItem(INVENTORY_KEY))); } catch { return new Inventory(); } })();
  const itemsOnGround = placeItems(world.field, world.obstacles, { count: 30 });
  const markers = new ItemMarkers(B, world.scene, itemsOnGround);
  const pois = computePOIs(world.field);
  const minimap = new Minimap($('minimap'), world.field, world.surf); await minimap.build();
  const compass = new Compass($('compass'));
  const regions = new RegionManager({ builders: { 'vale-rubi': { load: async () => {}, unload() {} } } }); regions.state.set('vale-rubi', 'carregada');

  const audio = new AudioSystem({ volumes: { master: store.settings.volMaster, music: store.settings.volMusic, sfx: store.settings.volSfx, ambient: store.settings.volAmbient } });
  const unlockAudio = () => { audio.unlock().then((ok) => { if (ok) { window.removeEventListener('pointerdown', unlockAudio); window.removeEventListener('keydown', unlockAudio); } }); };
  window.addEventListener('pointerdown', unlockAudio); window.addEventListener('keydown', unlockAudio);
  document.addEventListener('visibilitychange', () => (document.hidden ? audio.suspend() : audio.resume()));

  // ---------- entrada, modais, configurações ----------
  let paused = false, modal = null;
  const doors = props.doors;
  const input = new GameInput({
    zoneMove: $('zoneMove'), zoneLook: $('zoneLook'), stick: $('stick'), knob: $('knob'), hint: $('stickHint'),
    buttons: { run: $('btnRun'), jump: $('btnJump'), crouch: $('btnCrouch'), tap: { map: $('btnMap'), inventory: $('btnBag') } },
    actions: { interact: () => doInteract(), inventory: () => openModal(modal === 'bag' ? null : 'bag'), map: () => openModal(modal === 'map' ? null : 'map') },
    get: () => store.settings,
  });
  window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') document.body.classList.add('touching'); }, { passive: true });
  const MODALS = ['pause', 'panel', 'bag', 'map', 'profileModal'];
  function openModal(name) {
    modal = name; paused = !!name; input.enabled = !name; input.reset();
    for (const id of MODALS) $(id).hidden = id !== name;
    if (name === 'map') { mapView.centerOnPlayer(4); mapView.start(); updateMapInfo(); } else mapView.stop();
    if (name === 'bag') renderBag();
    if (name === 'profileModal') renderProfileModal();
    if (name) audio.uiClick();
  }
  const toPause = () => openModal('pause');
  $('settings').onclick = toPause; $('close').onclick = toPause; $('profileClose').onclick = toPause;
  $('bagClose').onclick = () => openModal(null); $('mapClose').onclick = () => openModal(null);
  $('pResume').onclick = () => openModal(null); $('pBag').onclick = () => openModal('bag'); $('pMap').onclick = () => openModal('map');
  $('pProfile').onclick = () => openModal('profileModal'); $('pSettings').onclick = () => openModal('panel');
  $('pLobby').onclick = () => { endSession(); persistAll(); location.href = 'index.html'; };
  window.addEventListener('keydown', (e) => { if (e.code === 'Escape') openModal(modal ? (modal === 'pause' ? null : 'pause') : 'pause'); });
  const renderProfileModal = () => { const host = $('profileHost'); host.textContent = ''; host.append(buildProfileCard(document, profile, { copy: (t) => navigator.clipboard && navigator.clipboard.writeText(t) })); };

  // ---------- mapa interativo e destino ----------
  const setDest = (d) => { dest = d; profile.dest = d; audio.uiClick(); updateMapInfo(); updateDestHud(); };
  const mapView = new MapView($('bigmap'), { getPlayer: () => player, getYaw: () => cam.rotY, getDest: () => dest, setDest: (d) => { setDest(d); toast('Destino marcado'); }, toGlobal: localToGlobal });
  const destVector = () => { if (!dest) return null; const l = globalToLocal(dest.x, dest.z), dx = l.x - player.x, dz = l.z - player.z; return { x: l.x, z: l.z, dist: Math.hypot(dx, dz), bearing: (Math.atan2(dx, dz) * 180) / Math.PI }; };
  function updateMapInfo() { const v = destVector(); $('mapInfo').textContent = v ? `${mapView.describeDest(dest)} · você está a ${Math.round(v.dist)} m dele` : mapView.describeDest(null); }
  function updateDestHud() { const v = destVector(), b = $('destInfo'); b.hidden = !v; if (v) b.textContent = `Destino · ${Math.round(v.dist)} m`; }
  $('mapIn').onclick = () => mapView.zoomBy(1.6); $('mapOut').onclick = () => mapView.zoomBy(0.62); $('mapFit').onclick = () => mapView.fit(); $('mapMe').onclick = () => mapView.centerOnPlayer(5);
  $('mapClear').onclick = () => { setDest(null); toast('Destino removido'); };
  $('destInfo').onclick = () => openModal('map');
  $('minimap').parentElement.onclick = () => { minimap.cycleZoom(); audio.uiClick(); };

  const applyUi = () => { document.body.classList.toggle('lefty', store.settings.lefty); document.body.style.setProperty('--ctl', store.settings.touchScale); $('metrics').hidden = !store.settings.showFps; };
  const qualityInfo = () => { const q = quality; $('qualityInfo').textContent = `Em uso: perfil ${profileId()}${q.custom ? ' + ajustes manuais' : ''} · resolução ${Math.round(100 / q.scale)}% · ${q.fps ? q.fps + ' FPS máx.' : 'sem limite'} · sombras ${q.shadows ? 'sim' : 'não'}` + (q.bakeSize !== builtQuality.bakeSize || q.meshStep !== builtQuality.meshStep ? ' · textura/malha do terreno só mudam ao recarregar' : ''); };
  function applyQuality(auto = false) {
    quality = effectiveQuality(profileId(), store.settings);
    engine.setHardwareScalingLevel(quality.scale); engine.resize(); world.setQuality(quality);
    saveLobbyProfile(profileId()); qualityInfo();
    if (auto) toast(`Desempenho baixo: perfil ajustado para ${profileId()}`);
  }
  const autoQ = new AutoQuality(); autoQ.reset(performance.now());
  store.onChange = (key, value) => {
    if (['lefty', 'touchScale', 'showFps'].includes(key)) applyUi();
    else if (key.startsWith('vol')) audio.applyVolumes({ master: store.settings.volMaster, music: store.settings.volMusic, sfx: store.settings.volSfx, ambient: store.settings.volAmbient });
    else if (['sensitivity', 'camDistance', 'invertY', 'autoSprint', 'joyMode'].includes(key)) { /* lidos a cada quadro */ }
    else { if (key === 'quality') { autoProfile = chooseInitialProfile(device); autoQ.reset(performance.now()); } applyQuality(); }
  };
  $('settingsHost').append(buildSettingsPanel(document, store));
  applyUi(); qualityInfo();

  // ---------- mochila e interação ----------
  let regionLabel = '';
  const session = { start: Date.now(), meters: 0, pickups: 0, xp: 0, ended: false };
  const profileXp = (n) => { session.xp += n; const up = addXp(profile, n); if (up) toast(`Nível ${profile.level}!`); };
  const persistAll = () => { saveProfile(storage, profile); storage.setItem(INVENTORY_KEY, JSON.stringify(inventory)); };
  function endSession() { if (session.ended) return; session.ended = true; recordSession(profile, { start: session.start, seconds: (Date.now() - session.start) / 1000, meters: session.meters, pickups: session.pickups, xp: session.xp, region: regionLabel || 'Vale Rubi' }); evaluateAchievements(profile); }
  const checkAch = () => { for (const a of evaluateAchievements(profile)) { toast(`Conquista: ${a.name}`, 4200); audio.pickup(); } };
  function renderBag() {
    const grid = $('bagGrid'); grid.textContent = '';
    inventory.items.forEach((s, i) => {
      const b = document.createElement('button'); b.className = 'slot' + (s ? '' : ' empty'); b.type = 'button';
      b.textContent = s ? ITEMS[s.id].name : '—'; if (s) { const q = document.createElement('b'); q.textContent = '×' + s.qty; b.append(q); }
      b.onclick = () => { if (!s) return; const def = ITEMS[s.id]; $('bagDesc').textContent = `${def.name}: ${def.desc}`; const used = inventory.use(i, (eff) => { player.stamina = Math.min(MOVE.staminaMax, player.stamina + (eff.stamina || 0)); player.health = Math.min(MOVE.healthMax, player.health + (eff.health || 0)); }); if (used) { profile.stats.itemsUsed++; checkAch(); audio.pickup(); renderBag(); toast(`${def.name} usada`); } else audio.denied(); };
      grid.append(b);
    });
    $('bagInfo').textContent = `Peso ${inventory.weight.toFixed(1)} / ${inventory.maxWeight} kg · ${inventory.items.filter(Boolean).length} / ${inventory.slots} espaços`;
  }
  inventory.on(() => { const n = inventory.items.filter(Boolean).length; $('bagBadge').hidden = !n; $('bagBadge').textContent = String(n); persistAll(); });
  { const n = inventory.items.filter(Boolean).length; $('bagBadge').hidden = !n; $('bagBadge').textContent = String(n); }
  let candidate = null;
  function doInteract() {
    if (!candidate) return;
    const res = interact(candidate, player, { inventory });
    if (res.type === 'door-open') audio.doorOpen(); else if (res.type === 'door-close') audio.doorClose(); else if (res.type === 'door-blocked' || res.type === 'blocked') { audio.denied(); if (res.type === 'blocked') toast('Mochila cheia'); }
    else if (res.type === 'pickup') {
      markers.remove(res.uid); const i = itemsOnGround.findIndex((x) => x.uid === res.uid); if (i >= 0) itemsOnGround.splice(i, 1);
      audio.pickup(); toast(`Pegou ${ITEMS[res.kind].name}`); profile.stats.pickups++; session.pickups++; profileXp(5); checkAch();
    }
  }
  $('prompt').onclick = doInteract;

  const notices = [];
  if (!character.ready) notices.push('Personagem 3D aguardando modelo GLB licenciado');
  if (!props.placed) notices.push('construções aguardando modelos');
  $('notice').textContent = notices.length ? notices.join(' · ') + ' · câmera em 3ª pessoa ativa' : '';

  const diagnostics = () => {
    const s = world.scene;
    const texMB = Math.round(s.textures.reduce((a, t) => { try { const sz = t.getSize(); return a + sz.width * sz.height * 4 * 1.33; } catch { return a; } }, 0) / 1048576);
    return {
      version: VERSION, profile: profileId(), qualityCustom: quality.custom, settings: store.settings, device, glRenderer: glInfo.renderer || null, fps: Math.round(engine.getFps()),
      resolution: [engine.getRenderWidth(), engine.getRenderHeight()], meshes: s.meshes.length, activeMeshes: s.getActiveMeshes().length, triangles: Math.round(s.getActiveIndices() / 3),
      textureMemoryEstimateMB: texMB, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
      world: world.stats, character: character.info, props: { placed: props.placed, skipped: props.skipped, doors: doors.length },
      registry: { loaded: registry.loaded, error: registry.error, usable: registry.usable.size, invalid: registry.invalid, pending: registry.pending },
      audio: { available: audio.available, enabled: audio.enabled, error: audio.error || null, ...audio.stats }, inventory: inventory.toJSON(), itemsOnGround: itemsOnGround.length,
      regions: Object.fromEntries(REGIONS.map((r) => [r.id, regions.stateOf(r.id)])), errors: errCount, player: { x: player.x, z: player.z, health: Math.round(player.health), stamina: Math.round(player.stamina) }, session: { ...session }, dest, achievements: Object.keys(profile.achievements).length,
      ...monitor.snapshot(),
    };
  };
  $('copy').onclick = async () => { try { await navigator.clipboard.writeText(JSON.stringify(diagnostics(), null, 2)); $('copy').textContent = 'Copiado'; } catch { $('copy').textContent = 'Falha ao copiar'; } setTimeout(() => { $('copy').textContent = 'Copiar diagnóstico'; }, 2200); };

  // ---------- laço principal ----------
  const player = createPlayer(world.spawn.x, world.spawn.z, world), cam = createCameraState(0);
  let last = performance.now(), hudT = 0, fpsT = last, strideAcc = 0, saveT = 0, metersAcc = 0, prevDist = 0, poiT = 0, achT = 0;
  engine.runRenderLoop(() => {
    const now = performance.now(), cap = quality.fps;
    if (cap && now - last < 1000 / cap - 2) return;
    const real = now - last, dt = Math.min(real / 1000, 0.05);
    last = now;
    if (!paused) {
      const inp = input.read();
      if (store.settings.autoSprint && Math.hypot(inp.moveX, inp.moveY) > 0.93) inp.sprint = true;
      guard('jogador', () => stepPlayer(player, inp, cam.yaw + inp.lookX, dt, world));
      guard('camera', () => { stepCamera(cam, player, inp.lookX, inp.lookY, dt, world, store.settings.camDistance); world.camera.position.copyFromFloats(cam.x, cam.y, cam.z); world.camera.rotation.set(cam.rotX, cam.rotY, 0); });
      guard('personagem', () => character.update(dt, player));
      guard('mundo', () => world.update(dt, player));
      guard('portas', () => doors.forEach((d) => d.update(dt)));
      guard('marcadores', () => markers.update(dt));
      guard('audio', () => {
        if (audio.enabled) {
          strideAcc += player.distance - prevDist;
          if (player.grounded && player.speed > 0.6 && strideAcc >= strideLength(player.speed, player.crouching)) { strideAcc = 0; audio.footstep(surfaceKind(player.x, player.z, { inWater, field: world.field, surf: world.surf, sampleChannel }), { sprinting: player.sprinting, crouching: player.crouching }); }
          if (player.justLanded) audio.landing(player.landImpact);
          audio.setListener(cam.x, cam.y, cam.z, cam.rotY);
          const wz = Math.max(WORLD.riverZMin, Math.min(WORLD.riverZMax, player.z)); audio.setWaterPosition(riverX(wz), waterLevel(wz), wz);
        }
        const dd = player.distance - prevDist; prevDist = player.distance; metersAcc += dd; session.meters += dd; profile.stats.meters += dd; if (metersAcc >= 100) { profileXp(Math.floor(metersAcc / 100)); metersAcc -= Math.floor(metersAcc / 100) * 100; }
      });
      guard('saude', () => { if (player.health <= 0) { player.x = world.spawn.x; player.z = world.spawn.z; player.y = world.heightAt(player.x, player.z); player.vx = player.vz = player.vy = 0; player.health = 50; player.stamina = MOVE.staminaMax; toast('Você desmaiou e acordou no ponto de chegada'); audio.denied(); } });
      guard('descobertas', () => { poiT += dt; if (poiT > 0.5) { poiT = 0; for (const p of pois) if (!profile.stats.poisVisited.includes(p.id) && Math.hypot(player.x - p.x, player.z - p.z) < 7) { profile.stats.poisVisited.push(p.id); toast(`Ponto descoberto: ${p.name}`, 3800); audio.pickup(); profileXp(10); } achT += 0.5; if (achT >= 2) { achT = 0; checkAch(); } } });
      guard('interacao', () => {
        candidate = findInteractable(player, { doors, items: itemsOnGround, inventory, itemDefs: ITEMS });
        const p = $('prompt'); p.hidden = !candidate; if (candidate) { p.textContent = candidate.prompt; p.classList.toggle('disabled', !!candidate.disabled); }
      });
    }
    world.scene.render();
    monitor.frame(real);
    const g = localToGlobal(player.x, player.z);
    hudT += dt;
    guard('hud', () => {
      const dv = destVector();
      compass.draw(cam.rotY, [...pois.map((p) => ({ bearing: (Math.atan2(p.x - player.x, p.z - player.z) * 180) / Math.PI })), ...(dv ? [{ bearing: dv.bearing, color: '#ff6b4a' }] : [])]);
      if (hudT > 0.08) {
        hudT = 0; minimap.draw(player, cam.rotY, [...pois, ...(dest ? [{ ...globalToLocal(dest.x, dest.z), color: '#ff6b4a' }] : [])]); updateDestHud();
        const hb = $('healthBar'); hb.style.transform = `scaleX(${Math.max(0, player.health / MOVE.healthMax)})`; hb.classList.toggle('low', player.health < 30);
        const bar = $('energyBar'); bar.style.transform = `scaleX(${Math.max(0, player.stamina / MOVE.staminaMax)})`; bar.classList.toggle('low', player.exhausted || player.stamina < 25);
        regions.update(g.x, g.z);
        const r = regionAt(g.x, g.z) || nearestRegion(g.x, g.z).region;
        if (r && r.name !== regionLabel) { regionLabel = r.name; $('regionName').textContent = r.name.toUpperCase(); }
      }
    });
    if (now - fpsT > 500) { fpsT = now; if (store.settings.showFps) $('metrics').textContent = Math.round(engine.getFps()) + ' FPS'; }
    saveT += dt; if (saveT > 10) { saveT = 0; persistAll(); }
    if (!paused && store.settings.quality === 'auto' && autoQ.frame(now, Math.min(quality.fps || 60, 60)) === 'down') { const lower = nextLower(autoProfile); if (lower) { autoProfile = lower; applyQuality(true); } }
  });
  window.addEventListener('pagehide', () => { endSession(); persistAll(); });

  $('view').addEventListener('webglcontextlost', () => { monitor.record('gpu', 'Contexto WebGL perdido'); toast('A GPU reiniciou; aguarde a cena voltar'); });
  $('view').addEventListener('webglcontextrestored', () => monitor.record('gpu', 'Contexto WebGL restaurado'));
  window.addEventListener('resize', () => engine.resize());
  window.addEventListener('orientationchange', () => setTimeout(() => engine.resize(), 250));
  monitor.bootMs = Math.round(performance.now() - monitor.start);

  setProgress(1, 'Pronto');
  $('hud').hidden = false;
  setTimeout(() => $('loading').classList.add('done'), 350);
  window.__lastdrop = { ready: true, version: VERSION, openModal, mapView, session, engine, world, player, cam, character, inventory, audio, doors, input, markers, regions, profile, diagnostics };
} catch (e) {
  monitor.record('boot', e.message);
  const el = $('loadError');
  el.hidden = false;
  el.textContent = 'Falha ao iniciar: ' + e.message + '. Verifique a conexão e recarregue. Detalhes: devtools.html';
  $('loadText').textContent = 'Erro';
  window.__lastdrop = { ready: false, error: e.message };
}
