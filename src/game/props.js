// Coloca construções/props em GLB (licenciados, via manifesto) conforme data/clareira.json, com colisores
// (círculo/caixa/parede) e portas interativas. Sem GLB registrado nada é colocado: não há construções geométricas provisórias.
import { loadModel } from '../assets/loader.js';
import { Door, transformCollider, addColliderTo } from './doors.js';

function findNode(roots, name) {
  for (const r of roots) {
    const all = [r, ...(r.getChildTransformNodes ? r.getChildTransformNodes(false) : [])];
    const hit = all.find((n) => n.name === name || n.name.endsWith('_' + name));
    if (hit) return hit;
  }
  return null;
}

/** placements: [{ asset, x, z, yawDeg, scale }]. Retorna { placed, skipped:[{asset,reason}], doors:Door[] }. */
export async function placeProps({ scene, registry, placements, world, monitor }) {
  const out = { placed: 0, skipped: [], doors: [] };
  const containers = new Map();
  let idx = 0;
  for (const p of placements || []) {
    const entry = registry.usable.get(p.asset);
    if (!entry || !['building', 'prop', 'vegetation'].includes(entry.kind)) { out.skipped.push({ asset: p.asset, reason: 'não registrado/autorizado no manifesto' }); continue; }
    try {
      if (!containers.has(entry.id)) containers.set(entry.id, await loadModel(scene, { path: entry.path, license: entry.license }));
      const n = idx++, inst = containers.get(entry.id).instantiateModelsToScene((nm) => `${entry.id}_${n}_${nm}`, false);
      const y = world.heightAt(p.x, p.z), s = p.scale || entry.scale || 1, yaw = ((p.yawDeg || 0) * Math.PI) / 180;
      for (const node of inst.rootNodes) {
        node.position.set(p.x, y + (entry.groundOffset || 0), p.z);
        node.scaling.scaleInPlace(s);
        if (node.rotationQuaternion) node.rotationQuaternion = null;
        node.rotation.y = yaw;
        node.getChildMeshes(false).forEach((m) => { m.isPickable = false; m.renderingGroupId = 1; m.receiveShadows = true; world.addShadowCaster(m); });
      }
      for (const c of entry.colliders || []) {
        const t = transformCollider({ ...c, group: c.group ? `${n}:${c.group}` : null }, p, s);
        addColliderTo(world.obstacles, t);
      }
      for (const d of entry.doors || []) {
        const pos = transformCollider({ type: 'circle', x: d.x, z: d.z, r: d.r || 2 }, p, s);
        const node = d.node ? findNode(inst.rootNodes, d.node) : null;
        if (d.node && !node) monitor.record('props-warn', `porta ${d.id}: nó "${d.node}" não encontrado no modelo`);
        out.doors.push(new Door({ id: `${n}:${d.id}`, x: pos.x, z: pos.z, r: pos.r, openYawDeg: d.openYawDeg, group: `${n}:${d.group || d.id}` }, node, world.obstacles));
      }
      out.placed++;
    } catch (e) { out.skipped.push({ asset: p.asset, reason: e.message }); monitor.record('props-error', p.asset + ': ' + e.message); }
  }
  return out;
}
