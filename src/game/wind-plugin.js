// Vento na vegetação via plugin de material do Babylon (injeção de código no vertex shader do StandardMaterial).
// NÃO VERIFICADO no Babylon real. Se o shader falhar, material.onError desliga o plugin; também há o botão "Vento" nas
// configurações e o interruptor ?nowind=1. Sem MaterialPluginBase disponível, retorna null (vegetação fica parada).
export function attachWind(B, material, { height = 9, amount = 0.1, onFail = () => {} } = {}) {
  if (!B.MaterialPluginBase) return null;
  try {
    class LDWindPlugin extends B.MaterialPluginBase {
      constructor(mat) { super(mat, 'LDWind', 250, { LD_WIND: false }); this.time = 0; this.on = true; this.height = height; this.amount = amount; this._enable(true); }
      getClassName() { return 'LDWindPlugin'; }
      prepareDefines(defines) { defines.LD_WIND = this.on; }
      getUniforms() { return { ubo: [{ name: 'ldWind', size: 4, type: 'vec4' }], vertex: 'uniform vec4 ldWind;' }; }
      bindForSubMesh(ub) { if (this.on) ub.updateFloat4('ldWind', this.time, this.height, this.amount, 0); }
      getCustomCode(shaderType) {
        if (shaderType !== 'vertex') return null;
        return { CUSTOM_VERTEX_UPDATE_WORLDPOS: `#ifdef LD_WIND
float ldW = clamp(positionUpdated.y / ldWind.y, 0., 1.); ldW = ldW * ldW;
worldPos.x += sin(ldWind.x * 1.7 + worldPos.x * 0.31 + worldPos.z * 0.23) * ldW * ldWind.z;
worldPos.z += cos(ldWind.x * 1.3 + worldPos.z * 0.29 + worldPos.x * 0.19) * ldW * ldWind.z * 0.7;
#endif` };
      }
      setOn(v) { if (this.on !== v) { this.on = v; this.markAllDefinesAsDirty(); } }
    }
    const plugin = new LDWindPlugin(material);
    const prev = material.onError;
    material.onError = (effect, errors) => { plugin.setOn(false); onFail(String(errors).slice(0, 300)); if (prev) prev(effect, errors); };
    return plugin;
  } catch (e) { onFail(String(e && e.message)); return null; }
}
