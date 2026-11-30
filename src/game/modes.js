// Modos de jogo do lobby. Só o que existe pode ser selecionado; o restante informa o que falta.
export const MODES = Object.freeze([
  { id: 'explore', name: 'Exploração livre', desc: 'Percorra a Clareira Rubi, colete itens e descubra pontos de interesse.', available: true, needs: null },
  { id: 'training', name: 'Treino', desc: 'Área de prática com alvos.', available: false, needs: 'Combate e armas (Fase 4)' },
  { id: 'solo', name: 'Solo contra bots', desc: 'Partida completa com zona e bots.', available: false, needs: 'Bots, zona e combate (Fase 4)' },
  { id: 'squad', name: 'Esquadrão online', desc: 'Jogue com amigos.', available: false, needs: 'Servidor multiplayer (Fase 7)' },
]);
export const modeById = (id) => MODES.find((m) => m.id === id) || MODES[0];
export const selectableMode = (id) => { const m = MODES.find((x) => x.id === id); return m && m.available ? m.id : 'explore'; };
