# CHANGELOG

## [0.0.4] - 2026-11-29
### Adicionado
- **Lobby de jogo** (`index.html`): cenário 3D animado, personagem no centro, perfil (ID, avatar, nível/XP, estatísticas, conquistas, histórico), seleção de personagem e guarda-roupa, modos de jogo, amigos (lista local), mapa interativo e configurações; transições e tela de entrada.
- **Mapa-múndi interativo** (zoom, arrastar, pinça, destino) com 18 regiões, estradas, rio, pontes/vaus, montanhas, praias e posição em tempo real; rio e estrada da Clareira idênticos ao terreno 3D.
- **Áudio procedural** (passos por superfície, vento, água espacial, interações, música de menu), 4 volumes.
- **Vento** na vegetação (plugin de material, com desligamento automático), reflexos de água (desligado/simples/espelhado), suporte a texturas PBR registradas.
- **Colisores precisos** (paredes e caixas orientadas, grupos) e **portas interativas**; interação contextual; **mochila** e itens coletáveis; **vida** (dano de queda) e **energia**; agachar e aterrissagem; animações crouch/land e velocidade de referência (anti-deslizamento).
- Menu de pausa, destino no HUD/bússola/minimapa, minimapa com zoom, controles personalizáveis (tamanho, altura, lados, joystick fixo/flutuante).
- Configurações persistentes: FPS, resolução, sombras, vegetação, distância, texturas, reflexos, vento, volumes.
- Arquitetura de regiões (`RegionManager`), pontos de interesse derivados do terreno, `docs/EXTERNAL_ASSETS.md`, `docs/REGIONS.md`.
- Testes: `game2.test.mjs` (15 grupos) e teste de navegador real para o GitHub Actions (`tests/browser/smoke.mjs`, `browser.yml`).
### Alterado
- `explore.html`, `explore.js`, `explore.css`, `input.js`, `controller.js`, `settings.js`, `profile.js` evoluídos (perfil v2 migra o perfil anterior).
### Pendente
- Personagem, construções com interior, móveis, vegetação/rochas em GLB e texturas PBR licenciados (**A**); streaming das demais regiões, LOD, KTX2 (**P**); combate/bots (Fase 4); servidor, amigos online e multiplayer (**S**).

## [0.0.3] - 2026-11-29
### Adicionado
- Cena jogável em terceira pessoa (`explore.html`) modularizada em `src/game/`: terreno com rio, textura gerada, céu, sombras, vegetação procedural variada, rochas, grama e flores.
- Câmera com colisão (terreno, troncos, rochas); controle analógico com andar/correr/sprint, pulo, colisões e limite de inclinação.
- Joystick flutuante + olhar + botões simultâneos; HUD com minimapa e bússola; configurações com qualidade automática.
- Carregador de personagem GLB com mistura suave de animações; registro de recursos licenciados (`assets/manifest.json`) e colocação de construções (`data/clareira.json`).
- Lobby com identidade visual (preto e dourado) e botão real para entrar na Clareira Rubi.
- 19 grupos de testes em Node (`tests/game.test.mjs`) com dublê do Babylon.
### Alterado
- `explore.js`/`explore.html`/`explore.css` reescritos (legíveis, sem linhas compactadas), preservando joystick, corrida, sensibilidade, qualidade, colisões e diagnóstico.
- Perfis de qualidade passam a compartilhar a chave `ld-profile` com o lobby.
### Pendente
- Personagem humano, construções com interior e texturas PBR licenciados; streaming do mapa completo.

## [0.0.2.1] — versão anterior (ChatGPT): fundação, DevTools e protótipo de exploração.
