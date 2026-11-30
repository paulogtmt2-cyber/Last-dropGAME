// Personagem humano: carrega um GLB com animações incorporadas (registrado em assets/manifest.json).
// Sem modelo registrado NÃO existe personagem substituto geométrico: a câmera segue um ponto-pivô invisível.
// NÃO testado com um GLB real nesta versão (apenas com GLB simulado em Node).
import { loadModel } from '../assets/loader.js';
import { STATES, mapAnimations, locomotionWeights, playbackRatio } from './animation-map.js';
import { damp, clamp } from './math.js';

const TARGET_HEIGHT = 1.75;
const LAND_TIME = 0.45;

export class Character {
  constructor(B, scene, monitor) {
    this.B = B; this.scene = scene; this.monitor = monitor;
    this.root = new B.TransformNode('playerRoot', scene);
    this.visual = null; this.groups = {}; this.weights = Object.fromEntries(STATES.map((s) => [s, 0])); this.weights.idle = 1;
    this.ready = false; this.info = 'aguardando modelo GLB'; this.meshes = []; this.map = {}; this.ref = {}; this.landTimer = 0; this.entry = null;
  }

  /** entry: item do manifesto (kind 'character'). Retorna true se o modelo carregou. */
  async load(entry) {
    const B = this.B;
    try {
      const container = await loadModel(this.scene, { path: entry.path, license: entry.license });
      const inst = container.instantiateModelsToScene((n) => 'player_' + n, false);
      const holder = new B.TransformNode('playerVisual', this.scene);
      inst.rootNodes.forEach((n) => { n.parent = holder; });
      holder.parent = this.root;
      this.meshes = holder.getChildMeshes();
      this.meshes.forEach((m) => { m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.renderingGroupId = 1; });
      this._normalize(holder, entry);
      // Convenção do glTF no Babylon: a frente do modelo costuma apontar para -Z, daí o padrão de 180°. Use yawOffsetDeg: 0 se andar de costas.
      holder.rotation.y = ((entry.yawOffsetDeg ?? 180) * Math.PI) / 180;
      const names = inst.animationGroups.map((g) => g.name);
      this.map = mapAnimations(names, entry.animations || {});
      this.ref = entry.referenceSpeeds || {};
      inst.animationGroups.forEach((g) => g.stop());
      for (const state of STATES) this.groups[state] = this.map[state] ? inst.animationGroups.find((g) => g.name === this.map[state]) : null;
      this.visual = holder; this.ready = true; this.entry = entry;
      const missing = STATES.filter((s) => !this.map[s]);
      this.info = `${entry.id} · ${names.length} animação(ões): ${names.join(', ') || 'nenhuma'}${missing.length ? ' · sem: ' + missing.join(',') : ''}`;
      this.monitor.record('character', this.info);
      return true;
    } catch (e) {
      this.info = 'falha ao carregar: ' + e.message;
      this.monitor.record('character-error', e.message);
      return false;
    }
  }

  /** Ajusta escala (altura de 1,75 m) e apoia os pés em y=0, a menos que o manifesto force a escala. */
  _normalize(holder, entry) {
    const b = holder.getHierarchyBoundingVectors(true);
    const h = b.max.y - b.min.y;
    const scale = entry.scale || (h > 0.01 ? TARGET_HEIGHT / h : 1);
    holder.scaling.setAll(scale);
    holder.position.y = -b.min.y * scale;
  }

  /** Roupas por variação de cor de materiais: outfit = { id, label, materials: { NomeMaterial: [r,g,b] } } (valores 0–1). */
  applyOutfit(outfit) {
    if (!this.ready || !outfit) return 0;
    let n = 0;
    for (const m of this.meshes) {
      const mat = m.material, c = mat && outfit.materials[mat.name];
      if (!c) continue;
      const color = new this.B.Color3(c[0], c[1], c[2]);
      if ('albedoColor' in mat) mat.albedoColor = color; else mat.diffuseColor = color;
      n++;
    }
    return n;
  }

  dispose() { for (const g of Object.values(this.groups)) { if (g) g.stop(); } this.root.dispose(false, true); this.ready = false; }

  _ensure(state, w, speed, crouching) {
    const g = this.groups[state];
    if (!g) return;
    if (w > 0.01) {
      if (!g.isPlaying) g.start(state !== 'land', 1);
      g.setWeightForAllAnimatables(w);
      g.speedRatio = playbackRatio(state, speed, this.ref, crouching);
    } else if (g.isPlaying) g.stop();
  }

  update(dt, p) {
    this.root.position.set(p.x, p.y, p.z);
    this.root.rotation.y = p.faceYaw;
    if (!this.ready) return;
    if (p.justLanded && this.groups.land) { this.landTimer = LAND_TIME; this.groups.land.stop(); }
    this.landTimer = Math.max(0, this.landTimer - dt);
    const has = { crouch: !!this.groups.crouch };
    const target = locomotionWeights(p.speed, p.grounded, p.crouching, has);
    target.land = this.landTimer > 0 && this.groups.land ? 1 : 0;
    if (target.land) for (const k of ['idle', 'walk', 'run', 'jump', 'crouch']) target[k] *= 0.15;
    for (const k of STATES) this.weights[k] = damp(this.weights[k] ?? 0, target[k] ?? 0, k === 'land' ? 22 : 12, dt);
    const total = STATES.reduce((a, k) => a + this.weights[k], 0) || 1;
    for (const k of STATES) this._ensure(k, clamp(this.weights[k] / total, 0, 1), p.speed, p.crouching);
  }
}
