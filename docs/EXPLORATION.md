# LAST DROP v0.0.4 — estado do jogo

Páginas: `index.html` (lobby) → `explore.html` (Clareira Rubi, 3ª pessoa) · `devtools.html` (diagnóstico original).
Legenda: **T** = testado em Node (ver `docs/TESTES.md`) · **N** = implementado, **não verificado em navegador real** (o teste de navegador do GitHub Actions foi preparado, mas não foi executado pelo Claude) · **S** = depende de servidor · **A** = depende de recursos externos (`docs/EXTERNAL_ASSETS.md`) · **P** = pendente.

## Lobby (`index.html`)
| Função | Estado |
|---|---|
| Cenário 3D (a própria Clareira: relevo, rio animado, vento, céu) com câmera suave e tela "toque para entrar" (libera o áudio) | N |
| Personagem humano no centro, seleção de personagens e guarda-roupa (cor de materiais) | T (lógica com GLB simulado) · **A** (sem modelo, aparece o aviso) |
| Perfil: nome, avatar (6 ícones × 6 cores), ID `LD-XXXXXX`, nível/XP, estatísticas, conquistas, histórico | T · N |
| Modos de jogo: só "Exploração livre" é selecionável; Treino, Solo e Esquadrão mostram o que falta | T · **P/S** |
| Amigos: lista **local** por ID (validação, remoção); status online, convites e partidas em grupo | T (lista) · **S** (online) |
| Mapa interativo (zoom, arrastar, destino que vale também no jogo) | T · N |
| Configurações (gráficos, controles, áudio) e botão JOGAR com transição | T (valores) · N |
| Música de menu: gerada em código (composição própria, sem licença) | T (agendamento) · N (som real) |

## Jogo (`explore.html`)
| Função | Estado |
|---|---|
| Terreno 220×220 m, rio com água animada, céu, neblina, sombras, FXAA/bloom por perfil | T (dados) · N |
| Vegetação procedural variada + vento (plugin de material com desligamento automático e `?nowind=1`) | T (geometria) · N (shader **não verificado**) |
| Câmera 3ª pessoa com colisão (terreno, troncos, rochas, paredes) | T · N |
| Movimento analógico, correr/sprint com **energia**, agachar, pulo, aterrissagem, **vida** com dano de queda (único dano existente; combate vem na Fase 4) | T · N |
| Colisores precisos: círculos + paredes/caixas orientadas + grupos (portas) | T |
| Portas interativas e contextual "Abrir/Pegar" | T (lógica) · **A** (sem modelo de casa não há porta) |
| Itens coletáveis (30, ícones 2D em billboard), **mochila** (peso, espaços, usar item), bandagem cura vida | T · N |
| Áudio procedural: passos por superfície, aterrissagem, vento, água espacial (HRTF), interações; 4 volumes | T (grafo de áudio simulado) · N (som real) |
| HUD: minimapa (toque alterna zoom), bússola com pontos de interesse e destino, barras de vida e energia, região atual, FPS | N |
| Mapa-múndi interativo com 18 regiões, estradas, rio, pontes/vaus, montanhas, praias, **posição em tempo real** e destino | T (matemática, interação simulada) · N |
| Menu de pausa (continuar, mochila, mapa, perfil, configurações, sair ao lobby) sem sair da partida | N |
| Controles personalizáveis: tamanho, altura, lados invertidos, joystick fixo/flutuante, sensibilidade, eixo vertical | T (valores) · N |
| Configurações: qualidade auto/baixa/média/alta/ultra + FPS, resolução, sombras, vegetação, distância, texturas, reflexos, vento | T · N |
| Qualidade adaptativa por FPS e escolha inicial por aparelho | T (lógica) · N (heurística não validada) |
| Perfil: estatísticas reais, histórico de explorações, conquistas (10), XP por distância/itens/descobertas | T · N |

## Pendente
- **A** Personagem, construções com interior, móveis, vegetação/rochas em GLB e texturas PBR licenciadas.
- **P** Streaming e terreno das 17 regiões restantes; LOD de malhas; texturas comprimidas (KTX2); escadas navegáveis; animação dos pés com IK.
- **P/S** Combate, bots, zona (Fase 4); multiplayer, amigos online, conta (Fase 7).
