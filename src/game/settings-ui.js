// Painel de configurações gerado a partir de um esquema (usado no lobby e no jogo). Alterações são aplicadas na hora e salvas.
import { sanitize, saveSettings } from './settings.js';

const opt = (v, t) => ({ v, t });
export const SCHEMA = [
  { tab: 'Gráficos', items: [
    { key: 'quality', type: 'select', label: 'Qualidade', options: [opt('auto', 'Automática (recomendada)'), opt('low', 'Baixa'), opt('medium', 'Média'), opt('high', 'Alta'), opt('ultra', 'Ultra')] },
    { key: 'fpsLimit', type: 'select', label: 'Limite de FPS', options: [opt('auto', 'Pelo perfil'), opt('30', '30'), opt('45', '45'), opt('60', '60'), opt('0', 'Sem limite')] },
    { key: 'resolution', type: 'select', label: 'Resolução de renderização', options: [opt('auto', 'Pelo perfil'), opt('50', '50%'), opt('67', '67%'), opt('75', '75%'), opt('100', '100%'), opt('125', '125%')] },
    { key: 'shadows', type: 'select', label: 'Sombras', options: [opt('auto', 'Pelo perfil'), opt('off', 'Desligadas'), opt('low', 'Leves'), opt('high', 'Suaves')] },
    { key: 'vegetation', type: 'select', label: 'Vegetação', options: [opt('auto', 'Pelo perfil'), opt('low', 'Pouca'), opt('medium', 'Média'), opt('high', 'Densa')] },
    { key: 'viewDistance', type: 'select', label: 'Distância de renderização', options: [opt('auto', 'Pelo perfil'), opt('near', 'Curta'), opt('medium', 'Média'), opt('far', 'Longa')] },
    { key: 'textures', type: 'select', label: 'Qualidade das texturas (recarregar)', options: [opt('auto', 'Pelo perfil'), opt('low', 'Normal'), opt('high', 'Alta')] },
    { key: 'reflections', type: 'select', label: 'Reflexos da água', options: [opt('off', 'Desligados'), opt('simple', 'Simples'), opt('planar', 'Espelhados (pesado)')] },
    { key: 'wind', type: 'check', label: 'Vento na vegetação' },
    { key: 'showFps', type: 'check', label: 'Mostrar FPS' },
  ] },
  { tab: 'Controles', items: [
    { key: 'sensitivity', type: 'range', label: 'Sensibilidade da câmera', min: 0.3, max: 2, step: 0.1 },
    { key: 'camDistance', type: 'range', label: 'Distância da câmera', min: 2.4, max: 6, step: 0.1 },
    { key: 'invertY', type: 'check', label: 'Inverter eixo vertical' },
    { key: 'autoSprint', type: 'check', label: 'Correr automaticamente com o joystick no limite' },
    { key: 'touchScale', type: 'range', label: 'Tamanho dos controles de toque', min: 0.8, max: 1.4, step: 0.05 },
    { key: 'ctlOffset', type: 'range', label: 'Altura dos controles (px)', min: 0, max: 90, step: 5 },
    { key: 'lefty', type: 'check', label: 'Inverter lados (joystick à direita)' },
    { key: 'joyMode', type: 'select', label: 'Joystick', options: [opt('floating', 'Flutuante'), opt('fixed', 'Fixo')] },
  ] },
  { tab: 'Áudio', items: [
    { key: 'volMaster', type: 'range', label: 'Volume geral', min: 0, max: 1, step: 0.05 },
    { key: 'volMusic', type: 'range', label: 'Música', min: 0, max: 1, step: 0.05 },
    { key: 'volSfx', type: 'range', label: 'Efeitos (passos, interação)', min: 0, max: 1, step: 0.05 },
    { key: 'volAmbient', type: 'range', label: 'Ambiente (vento, água)', min: 0, max: 1, step: 0.05 },
  ] },
];

/** store: { settings, storage, onChange(key, value, settings) }. Retorna o elemento raiz. */
export function buildSettingsPanel(doc, store) {
  const root = doc.createElement('div'); root.className = 'settings-ui';
  const tabs = doc.createElement('div'); tabs.className = 'tabs'; root.append(tabs);
  const bodies = [];
  SCHEMA.forEach((group, gi) => {
    const btn = doc.createElement('button'); btn.type = 'button'; btn.textContent = group.tab; btn.className = 'tab' + (gi === 0 ? ' on' : '');
    const body = doc.createElement('div'); body.className = 'tab-body'; body.hidden = gi !== 0; bodies.push([btn, body]);
    btn.onclick = () => bodies.forEach(([b, d]) => { b.classList.toggle('on', b === btn); d.hidden = b !== btn; });
    tabs.append(btn);
    for (const it of group.items) {
      const label = doc.createElement('label'); label.className = it.type === 'check' ? 'check' : '';
      const span = doc.createElement('span'); span.textContent = it.label;
      let input;
      if (it.type === 'select') { input = doc.createElement('select'); for (const o of it.options) { const op = doc.createElement('option'); op.value = o.v; op.textContent = o.t; input.append(op); } }
      else { input = doc.createElement('input'); input.type = it.type === 'check' ? 'checkbox' : 'range'; if (it.type === 'range') { input.min = it.min; input.max = it.max; input.step = it.step; } }
      const read = () => (it.type === 'check' ? input.checked : it.type === 'range' ? Number(input.value) : input.value);
      const write = () => { const v = store.settings[it.key]; if (it.type === 'check') input.checked = !!v; else input.value = String(v); };
      write(); input.dataset.key = it.key;
      input.addEventListener(it.type === 'range' ? 'input' : 'change', () => {
        store.settings = sanitize({ ...store.settings, [it.key]: read() });
        saveSettings(store.storage, store.settings); store.onChange(it.key, store.settings[it.key], store.settings);
      });
      label.append(span, input); body.append(label);
    }
    root.append(body);
  });
  return root;
}
