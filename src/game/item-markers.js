// Marcadores de itens coletáveis: ícones 2D em billboard (instâncias de um plano por tipo). Não são modelos 3D.
import { ITEMS, paintItemIcon } from './items.js';

export class ItemMarkers {
  constructor(B, scene, items) {
    this.B = B; this.scene = scene; this.byUid = new Map(); this.time = 0;
    const protos = {};
    for (const kind of Object.keys(ITEMS)) {
      const tex = new B.DynamicTexture('icon_' + kind, { width: 128, height: 128 }, scene, true);
      paintItemIcon(tex.getContext(), 128, ITEMS[kind].icon, ITEMS[kind].color); tex.update(); tex.hasAlpha = true;
      const mat = new B.StandardMaterial('iconMat_' + kind, scene);
      mat.emissiveTexture = tex; mat.opacityTexture = tex; mat.disableLighting = true; mat.backFaceCulling = false;
      mat.diffuseColor = B.Color3.Black(); mat.specularColor = B.Color3.Black(); mat.disableDepthWrite = true;
      const plane = B.MeshBuilder.CreatePlane('marker_' + kind, { size: 1 }, scene);
      plane.material = mat; plane.billboardMode = B.Mesh.BILLBOARDMODE_ALL; plane.isPickable = false; plane.setEnabled(false);
      protos[kind] = plane;
    }
    for (const it of items) {
      const m = protos[it.kind].createInstance(it.uid);
      m.position.set(it.x, it.y, it.z); m.isPickable = false;
      this.byUid.set(it.uid, { mesh: m, baseY: it.y, phase: (it.x * 12.9898 + it.z * 78.233) % 6.28 });
    }
  }
  remove(uid) { const e = this.byUid.get(uid); if (e) { e.mesh.dispose(); this.byUid.delete(uid); } }
  update(dt) {
    this.time += dt;
    for (const e of this.byUid.values()) e.mesh.position.y = e.baseY + Math.sin(this.time * 2 + e.phase) * 0.07;
  }
}
