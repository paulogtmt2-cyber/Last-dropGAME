// Lobby: cenário 3D de fundo (a própria Clareira Rubi), personagem no centro, perfil, personalização, mapa e configurações.
import { boot } from '../core/engine.js';
import { monitor } from '../diag/monitor.js';
import { buildWorld } from '../game/world.js';
import { Character } from '../game/character.js';
import { loadRegistry } from '../game/assets-registry.js';
import { loadSettings, effectiveQuality } from '../game/settings.js';
import { buildSettingsPanel } from '../game/settings-ui.js';
import { chooseInitialProfile } from '../game/auto-quality.js';
import { AudioSystem } from '../game/audio.js';
import { MapView } from '../game/map-view.js';
import { localToGlobal } from '../game/regions.js';
import { loadProfile, saveProfile, xpForLevel, evaluateAchievements } from '../game/profile.js';
import { buildProfileCard, paintAvatar } from '../game/profile-ui.js';
import { MODES, modeById, selectableMode } from '../game/modes.js';
import { LocalFriends, FRIENDS_BACKEND } from '../game/friends.js';

const $ = (id) => document.getElementById(id);
const rootUrl = (p) => new URL('../../' + p, import.meta.url).href;
const storage = { getItem: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, setItem: (k, v) => { try { localStorage.setItem(k, v); } catch { /* sem armazenamento */ } } };
const store = { settings: loadSettings(storage), storage, onChange: () => {} };

function setProgress(f, text) {
  const pct = Math.round(Math.max(0, Math.min(1, f)) * 100);
  $('loadBar').style.transform = `scaleX(${pct / 100})`; $('loadPct').textContent = pct + '%';
  if (text) $('loadText').textContent = text;
  document.querySelector('#loading .bar').setAttribute('aria-valuenow', String(pct));
}

try {
  setProgress(0.02, 'Baixando o motor gráfico');
  const engine = await boot((n) => setProgress((n / 3) * 0.3, `Motor gráfico (${n}/3)`));
  const B = BABYLON;
  const glInfo = (() => { try { return engine.getGlInfo(); } catch { return {}; } })();
  const device = { mobile: /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent), deviceMemory: navigator.deviceMemory || 0, cores: navigator.hardwareConcurrency || 0, renderer: glInfo.renderer || '' };
  const id = store.settings.quality === 'auto' ? chooseInitialProfile(device) : store.settings.quality;
  // o lobby usa uma versão leve do mundo (o jogo reconstrói com a qualidade completa)
  const eff = effectiveQuality(id, store.settings);
  const quality = { ...eff, bakeSize: 1024, meshStep: Math.max(2, eff.meshStep), grassDensity: Math.min(0.3, eff.grassDensity), fps: eff.fps && eff.fps < 60 ? eff.fps : 30, reflections: 'simple' };
  engine.setHardwareScalingLevel(quality.scale);
  const registry = await loadRegistry(rootUrl('assets/manifest.json'));
  const world = await buildWorld({ B, engine, quality, textureSets: [...registry.usable.values()].filter((a) => a.kind === 'texture' && a.set), rootUrl, onProgress: (f, t) => setProgress(0.3 + f * 0.55, t), log: (a, l, e) => monitor.record('lobby', l + ': ' + (e && e.message)) });

  setProgress(0.88, 'Personagem');
  const profile = loadProfile(storage);
  profile.mode = selectableMode(profile.mode);
  const friends = new LocalFriends(storage, profile.id);
  const copy = (t) => { try { navigator.clipboard.writeText(t); } catch { /* sem permissão */ } };
  const chars = [...registry.usable.values()].filter((a) => a.kind === 'character');
  const stage = { x: world.spawn.x, z: world.spawn.z, y: world.heightAt(world.spawn.x, world.spawn.z) };
  let character = new Character(B, world.scene, monitor);
  async function selectCharacter(entry) {
    if (character.ready) character.dispose();
    character = new Character(B, world.scene, monitor);
    if (entry && await character.load(entry)) { character.meshes.forEach((m) => world.addShadowCaster(m)); const o = (entry.outfits || []).find((x) => x.id === profile.outfits[entry.id]); if (o) character.applyOutfit(o); }
    $('stageNote').textContent = character.ready ? '' : 'Personagem 3D aguardando modelo GLB licenciado (docs/EXTERNAL_ASSETS.md)';
  }
  await selectCharacter(chars.find((c) => c.id === profile.character) || chars[0]);

  const audio = new AudioSystem({ volumes: { master: store.settings.volMaster, music: store.settings.volMusic, sfx: store.settings.volSfx, ambient: store.settings.volAmbient } });
  store.onChange = (key) => { if (key.startsWith('vol')) audio.applyVolumes({ master: store.settings.volMaster, music: store.settings.volMusic, sfx: store.settings.volSfx, ambient: store.settings.volAmbient }); };
  $('settingsHost').append(buildSettingsPanel(document, store));
  const hint = document.createElement('p'); hint.className = 'hint'; hint.textContent = 'Ajustes gráficos valem ao entrar no jogo.'; $('settingsHost').append(hint);

  // ---------- perfil ----------
  const renderProfile = () => {
    $('pname').value = profile.name; paintAvatar($('avatar').getContext('2d'), 96, profile.avatar.icon, profile.avatar.color);
    $('plevel').textContent = `Nível ${profile.level}`; $('pxp').style.transform = `scaleX(${profile.xp / xpForLevel(profile.level)})`;
    $('playSub').textContent = `${modeById(profile.mode).name.toUpperCase()} · CLAREIRA RUBI`;
  };
  evaluateAchievements(profile); saveProfile(storage, profile); renderProfile();
  $('pname').onchange = (e) => { profile.name = e.target.value.trim().slice(0, 16) || 'Explorador'; saveProfile(storage, profile); renderProfile(); };
  const renderProfileDrawer = () => { const host = $('profileHost'); host.textContent = ''; host.append(buildProfileCard(document, profile, { editable: true, copy, onChange: () => { saveProfile(storage, profile); renderProfile(); renderProfileDrawer(); audio.uiClick(); } })); };

  // ---------- modos de jogo ----------
  function renderModes() {
    const list = $('modeList'); list.textContent = '';
    for (const m of MODES) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'mode' + (profile.mode === m.id ? ' on' : ''); b.disabled = !m.available;
      const t = document.createElement('b'); t.textContent = m.name; const d = document.createElement('small'); d.textContent = m.desc; b.append(t, d);
      if (!m.available) { const n = document.createElement('span'); n.className = 'need'; n.textContent = 'Indisponível · requer: ' + m.needs; b.append(n); }
      b.onclick = () => { profile.mode = m.id; saveProfile(storage, profile); renderProfile(); renderModes(); audio.uiClick(); };
      list.append(b);
    }
  }

  // ---------- amigos (lista local; online exige servidor) ----------
  function renderFriends() {
    $('friendsNote').textContent = FRIENDS_BACKEND.reason + ' Por enquanto a lista fica salva só neste aparelho.'; $('myId').textContent = profile.id;
    const ul = $('fList'); ul.textContent = '';
    if (!friends.list().length) { const li = document.createElement('li'); li.textContent = 'Nenhum amigo adicionado.'; ul.append(li); }
    for (const f of friends.list()) {
      const li = document.createElement('li'), info = document.createElement('span'), st = document.createElement('small'); info.textContent = `${f.nick || 'Sem apelido'} · ${f.id}`; st.textContent = friends.presence(f.id).label;
      const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'chip'; rm.textContent = 'Remover'; rm.onclick = () => { friends.remove(f.id); renderFriends(); };
      const left = document.createElement('div'); left.append(info, document.createElement('br'), st); li.append(left, rm); ul.append(li);
    }
  }
  $('fAdd').onclick = () => { const r = friends.add($('fId').value, $('fNick').value); $('fMsg').textContent = r.ok ? 'Amigo adicionado (offline).' : r.error; if (r.ok) { $('fId').value = ''; $('fNick').value = ''; audio.pickup(); } else audio.denied(); renderFriends(); };

  // ---------- mapa ----------
  const mapView = new MapView($('bigmap'), { getPlayer: () => null, getYaw: () => 0, getDest: () => profile.dest, setDest: (d) => { profile.dest = d; saveProfile(storage, profile); audio.uiClick(); updateMapInfo(); }, toGlobal: localToGlobal });
  const updateMapInfo = () => { $('mapInfo').textContent = mapView.describeDest(profile.dest); };
  $('mapIn').onclick = () => mapView.zoomBy(1.6); $('mapOut').onclick = () => mapView.zoomBy(0.62); $('mapFit').onclick = () => mapView.fit();
  $('mapClear').onclick = () => { profile.dest = null; saveProfile(storage, profile); updateMapInfo(); };

  // ---------- gavetas ----------
  const chip = (text, on, fn, disabled) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip' + (on ? ' on' : ''); b.textContent = text; b.disabled = !!disabled; b.onclick = fn; return b; };
  function renderChars() {
    const list = $('charList'), outs = $('outfitList'); list.textContent = ''; outs.textContent = '';
    if (!chars.length) { list.append(chip('Aguardando modelo licenciado', false, () => {}, true)); outs.append(chip('Sem roupas disponíveis', false, () => {}, true)); $('charNote').textContent = 'Nenhum personagem GLB registrado em assets/manifest.json. Veja docs/EXTERNAL_ASSETS.md.'; return; }
    const cur = character.entry || chars[0];
    chars.forEach((c) => list.append(chip(c.label || c.id, c.id === cur.id, async () => { profile.character = c.id; saveProfile(storage, profile); audio.uiClick(); await selectCharacter(c); renderChars(); })));
    const outfits = cur.outfits || [];
    if (!outfits.length) outs.append(chip('Roupa padrão', true, () => {}, true));
    outfits.forEach((o) => outs.append(chip(o.label || o.id, profile.outfits[cur.id] === o.id, () => { profile.outfits[cur.id] = o.id; saveProfile(storage, profile); audio.uiClick(); character.applyOutfit(o); renderChars(); })));
    $('charNote').textContent = '';
  }
  const PANES = [['profile', 'dProfile'], ['char', 'dChar'], ['modes', 'dModes'], ['friends', 'dFriends'], ['map', 'dMap'], ['settings', 'dSettings']];
  const openDrawer = (name) => {
    for (const [k, el] of PANES) $(el).hidden = k !== name;
    $('drawer').hidden = !name; audio.uiClick();
    if (name === 'profile') renderProfileDrawer(); if (name === 'char') renderChars(); if (name === 'modes') renderModes(); if (name === 'friends') renderFriends();
    if (name === 'map') { mapView.start(); updateMapInfo(); } else mapView.stop();
  };
  document.querySelectorAll('[data-open]').forEach((b) => { b.onclick = () => openDrawer(b.dataset.open); });
  $('drawerClose').onclick = () => openDrawer(null);
  $('play').onclick = () => { audio.uiClick(); $('fade').classList.add('on'); saveProfile(storage, profile); setTimeout(() => { location.href = 'explore.html'; }, 700); };

  // ---------- laço: câmera suave em volta do personagem ----------
  let t = 0, last = performance.now();
  engine.runRenderLoop(() => {
    const now = performance.now(), cap = quality.fps;
    if (cap && now - last < 1000 / cap - 2) return;
    const dt = Math.min((now - last) / 1000, 0.05); last = now; t += dt;
    const ang = 0.55 + Math.sin(t * 0.14) * 0.38, dist = 4.4, cx = stage.x + Math.sin(ang) * dist, cz = stage.z + Math.cos(ang) * dist, cy = stage.y + 1.55;
    const tx = stage.x, ty = stage.y + 1.15, tz = stage.z, vx = tx - cx, vy = ty - cy, vz = tz - cz, l = Math.hypot(vx, vy, vz);
    world.camera.position.copyFromFloats(cx, cy, cz); world.camera.rotation.set(Math.asin(-vy / l), Math.atan2(vx, vz), 0);
    character.update(dt, { x: stage.x, y: stage.y, z: stage.z, faceYaw: Math.atan2(cx - stage.x, cz - stage.z), speed: 0, grounded: true, crouching: false, justLanded: false });
    world.update(dt, stage);
    world.scene.render(); monitor.frame(dt * 1000);
    if (audio.enabled) audio.setListener(cx, cy, cz, Math.atan2(vx, vz));
  });

  window.addEventListener('resize', () => engine.resize());
  setProgress(1, 'Pronto');
  setTimeout(() => $('loading').classList.add('done'), 300);
  const gate = $('gate'); gate.hidden = false;
  gate.onclick = async () => {
    await audio.unlock(); audio.startMusic(); audio.uiClick();
    gate.style.transition = 'opacity .5s'; gate.style.opacity = '0'; setTimeout(() => { gate.hidden = true; }, 500);
    $('lobby').hidden = false;
  };
  window.addEventListener('pagehide', () => saveProfile(storage, profile));
  window.__lastdrop = { ready: true, lobby: true, world, character, audio, profile };
} catch (e) {
  monitor.record('boot', e.message);
  const el = $('loadError'); el.hidden = false; el.textContent = 'Falha ao iniciar: ' + e.message + '. Verifique a conexão e recarregue. Detalhes: devtools.html'; $('loadText').textContent = 'Erro';
  window.__lastdrop = { ready: false, error: e.message };
}
