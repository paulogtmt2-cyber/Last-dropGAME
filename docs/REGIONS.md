# Arquitetura das regiões (v0.0.4)

- **Dados:** `src/game/regions.js` — 18 regiões (centro, diâmetro, bioma, construções-alvo, estado), 7 estradas, rio, costa, montanhas, praias, pontes/vaus (calculados no cruzamento estrada × rio). Coordenadas globais: X leste, Z norte, 0–2.000 m. Só **Vale Rubi** tem conteúdo (recorte jogável de ±96 m, a Clareira).
- **Coerência mapa × terreno:** dentro da Clareira, a linha do rio e a estrada do mapa são amostradas de `riverX`/`pathX` do terreno 3D (testado). Colinas de até ~35 m cercam a Clareira (montanhas ao redor). Fora dela o mapa é conceitual.
- **Carregamento:** `RegionManager` carrega/descarrega por distância com histerese; cada região registra um *builder* `{load, unload}`. Regiões sem builder aparecem como "sem conteúdo".
- **Como adicionar uma região:** (1) gerar/colocar terreno e dados em `data/regions/<id>.json` (a definir na Fase 5), (2) registrar o builder no `RegionManager`, (3) construir com o padrão de qualidade do Vale Rubi, (4) marcar `status` e medir o custo.
- **Colisão:** círculos (árvores/rochas) + caixas/paredes orientadas com grupos (portas), em grade espacial de 4 m.
- **Pendente:** terreno das demais regiões, streaming real de terreno 2×2 km, LOD de malhas, texturas comprimidas (KTX2), descarregamento de texturas distantes.
