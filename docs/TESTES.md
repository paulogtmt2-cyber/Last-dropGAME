# Testes — v0.0.4

## 1. Executados pelo Claude nesta entrega (Node 22, sandbox)
`npm test` → `monitor.test.mjs` + `game.test.mjs` (19 grupos) + `game2.test.mjs` (15 grupos). **Resultado: tudo passou, saída 0.** Também: `node --check` em todos os arquivos de `src/` e `tests/`, grafo de imports e IDs dos HTML conferidos por script.

Cobertura (lógica pura e módulos com dublês):
- terreno, vegetação, geometrias, colisão por círculos, **paredes, caixas orientadas e portas**, controle (analógico, sprint, **energia**, **agachar**, pulo, **aterrissagem e dano de queda**), câmera (colisão com troncos e terreno);
- **coerência mapa × terreno** (rio e estrada da Clareira idênticos aos do 3D, centros em terra, pontes e vaus calculados, colinas ao redor), regiões, pontos de interesse, carregamento por região com histerese;
- inventário, itens, interação (portas, pegar item, mochila cheia), **áudio** (AudioContext simulado: volumes, passos por superfície, música, espacial, descarte), configurações efetivas, **perfil v2/conquistas/histórico**, amigos locais, modos;
- **mapa interativo**: zoom mantém o ponto sob o dedo, limites, desenho, toque curto marca destino, arrastar não marca, pinça aproxima (eventos de ponteiro simulados);
- montagem do mundo com dublê do Babylon nos 4 perfis e com reflexos/vento/PBR; personagem com GLB simulado (mistura suave de animações).

**Limite importante:** dublê do Babylon só prova que **nosso código** executa; não prova que a API real foi usada corretamente, nem que a imagem aparece certa.

## 2. Preparado, ainda NÃO executado: teste de navegador real
`.github/workflows/browser.yml` roda `tests/browser/smoke.mjs` no GitHub Actions (Chromium + WebGL por software, Playwright instalado só no CI — nada local). Ele verifica: carregamento do jogo e do lobby, ausência de erros de shader/WebGL, imagem renderizada (não preta/uniforme), vento aplicado, movimento por teclado, **joystick e câmera por multitoque simultâneo (CDP)**, menus (pausa, perfil, mapa, configurações), toque no mapa marcando destino, amigos, modos, botão JOGAR, perfis Baixa e Ultra, e registra FPS/memória. Gera capturas e um resumo na aba **Actions → browser-tests**. Falhas esperadas na primeira execução são normais: copie o resumo e envie ao Claude.
O FPS medido no CI é de software e **não representa o celular nem o Compaq**.

## 3. Checklist manual (celular)
1. `index.html`: toque para entrar, música toca, personagem/aviso, abrir cada gaveta (Perfil, Personagem, Modos, Amigos, Mapa, Configurações), JOGAR.
2. `explore.html`: joystick + olhar ao mesmo tempo; CORRER/PULAR/AGACHAR; barras de vida/energia; pegar um item (botão "Pegar"); mochila; mapa (zoom/arrastar/marcar); pausa → configurações; sair ao lobby.
3. Terreno espelhado norte-sul? Abrir `explore.html?flipv=1`. Vegetação sumiu/vento quebrado? `?nowind=1` e avisar.
4. Configurações → Copiar diagnóstico e colar no Claude.
